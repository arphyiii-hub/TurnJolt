"""Drive the unmodified airline sample on synthetic replies only."""
import json
import re
import sys
from pathlib import Path

here = Path(__file__).resolve().parent
sys.path[:0] = [str(here.parents[1] / ".tmp/airline/site"), str(here / "upstream"),
                str(here / "upstream/examples/airline")]
capture = sys.argv[1] == "--fixture"
base = "http://127.0.0.1:1/v1" if capture else sys.argv[1]
match = re.fullmatch(r"http://127\.0\.0\.1:(\d+)/v1", base)
if not match:
    raise ValueError("loopback only")


def guard(event, args):
    if event == "socket.connect" and (capture or args[1] != ("127.0.0.1", int(match[1]))):
        raise PermissionError("unexpected destination")


sys.addaudithook(guard)
import httpx
from openai import OpenAI, APIStatusError
from swarm import Swarm
from configs.agents import triage_agent, transfer_to_lost_baggage, initiate_baggage_search

pairs, calls, attempts = [], [], []


def synthetic(request):
    i = len(pairs)
    tool = ["transfer_to_lost_baggage", "initiate_baggage_search", None][i]
    message = {"role": "assistant", "content": None if tool else "Your bag was found."}
    if tool:
        message["tool_calls"] = [{"id": f"call_{i}", "type": "function",
                                  "function": {"name": tool, "arguments": "{}"}}]
    reply = {"id": f"demo-{i}", "created": 1, "model": "local", "object": "chat.completion",
             "choices": [{"index": 0, "message": message,
                          "finish_reason": "tool_calls" if tool else "stop"}]}
    pairs.append([json.loads(request.content), reply, ["transfer", "search", "answer"][i]])
    return httpx.Response(200, json=reply)


def check(request):
    if request.method != "POST" or str(request.url) != base + "/chat/completions":
        raise PermissionError("unexpected request")
    attempts.append(request.method)


def profile(frame, event, arg):
    if event == "call" and frame.f_code in (transfer_to_lost_baggage.__code__,
                                           initiate_baggage_search.__code__):
        calls.append(frame.f_code.co_name)


with httpx.Client(transport=httpx.MockTransport(synthetic) if capture else None,
                  trust_env=False, follow_redirects=False, event_hooks={"request": [check]}) as http:
    app = Swarm(client=OpenAI(api_key="synthetic", base_url=base, http_client=http,
                              timeout=4, max_retries=0))
    sys.setprofile(profile)
    try:
        response = app.run(agent=triage_agent, model_override="local", max_turns=6,
                           messages=[{"role": "user", "content": "My bag is missing."}],
                           context_variables={"customer_context": "Synthetic", "flight_context": "demo"})
        result = {"agent": response.agent.name, "answer": response.messages[-1]["content"],
                  "found": any(m.get("content") == "Baggage was found!" for m in response.messages)}
    except APIStatusError as error:
        result = {"error": error.status_code}
    except json.JSONDecodeError:
        result = {"error": "JSONDecodeError"}
    finally:
        sys.setprofile(None)
if capture and not result.get("found"):
    raise RuntimeError("incomplete setup")
print(json.dumps(pairs if capture else dict(result, calls=calls, attempts=len(attempts))))
