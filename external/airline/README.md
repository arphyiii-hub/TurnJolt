# Lost baggage with OpenAI Swarm

**English · [简体中文](README.zh-CN.md)**

This is the [Swarm airline sample](https://github.com/openai/swarm/tree/6af0b4caf37dca4526dfd98e9fbd8ce36e7eeb22/examples/airline) at commit `6af0b4caf37dca4526dfd98e9fbd8ce36e7eeb22`. [MIT](upstream/LICENSE) © 2024 OpenAI. The nine Python files are unmodified framework, agent, policy and tool sources. The [source manifest](source.json) lists the original blob IDs. The test verifies the nine Git blob IDs before launching the sample. No upstream installer or interactive CLI is run.

[run.py](run.py) replaces interactive input with a synthetic lost-bag request. Real `Swarm.run` and `openai==1.109.1` first serialize a normal trace through an in-memory HTTPX transport. The [TypeScript SDK consumer](airline.test.mjs) freezes those pairs for the run and serves them over loopback to four fresh child processes. The test checks the final response, returned agent, HTTP attempt count and actual Python function entries. A request hook checks the URL and a Python audit hook restricts socket connections. Children receive no inherited API credentials. Redirects, environment proxies and retries are disabled.

## Reproduce from the repository root

Windows x64, CPython 3.14, Node 24. Set `TURNJOLT_PYTHON` to the absolute interpreter path if needed. Keep wheel download separate from the offline run. Use an empty target directory on first install.

```powershell
npm ci --ignore-scripts
npm run build
$env:TURNJOLT_PYTHON = (Get-Command python.exe).Source
$env:TEMP = (New-Item -Force -ItemType Directory .tmp/airline).FullName
$env:TMP = $env:TEMP
& $env:TURNJOLT_PYTHON -I -B -m pip --isolated --disable-pip-version-check --no-cache-dir download --only-binary=:all: --require-hashes -r external/airline/requirements-win-py314.txt -d .tmp/airline/wheels
& $env:TURNJOLT_PYTHON -I -B -m pip --isolated --disable-pip-version-check --no-cache-dir install --no-index --find-links .tmp/airline/wheels --only-binary=:all: --no-compile --target .tmp/airline/site --require-hashes -r external/airline/requirements-win-py314.txt
node --test external/airline/airline.test.mjs
```

Use the printed output directory as DIR in `npm run report -- --input DIR --output .turnjolt/airline.html`.

| Run | Requests | Handoffs | Searches | Observed outcome |
|---|---:|---:|---:|---|
| Normal | 3 | 1 | 1 | Lost baggage traversal returned the synthetic answer |
| Rate limit | 2 | 1 | 0 | HTTP 429 |
| Unavailable | 2 | 1 | 0 | HTTP 503 |
| Malformed tool arguments | 2 | 1 | 0 | JSONDecodeError |

[Four-case report](../../docs/airline.html) · [Dependency hashes](requirements-win-py314.txt) · [Licenses](../../docs/licenses/wheels.txt)

During initial integration the first harness used a space in an observation name. All callbacks failed validation. Changing it to `baggageSearches` fixed the harness. Both runs used `trace-a5bdd2397299`. Each fault was emitted at the second request, after handoff and before the search. The checks confirm error propagation and no search on failure. The sample is educational. Routing replies are synthetic, tools are local stubs, and no airline transaction, recovery guarantee, production behavior or upstream defect is claimed.
