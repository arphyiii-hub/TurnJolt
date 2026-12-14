# TurnJolt

**Turn one healthy AI trace into reproducible failure tests.**

**English · [简体中文](README.zh-CN.md)** · [Quickstart](docs/QUICKSTART.md) · [SDK reference](docs/API.md) · [Sample report](docs/demo.html)

When the stream stops after one token, does your app save it as a complete answer? TurnJolt turns a successful OpenAI Chat Completions exchange into a fault matrix and lets you check the outcome in Vitest. No live model or API key required.

## See a bug and its fix

From a full checkout with Node.js 24 and npm, install the locked dependencies, then run the local demo. It compiles the TypeScript SDK automatically. The package name `turnjolt` resolves inside the built checkout and is unpublished.

```sh
npm ci --ignore-scripts
npm run demo
```

Open **`.turnjolt/report.html`** directly in a browser. Select a verdict to compare the normal and faulted paths, request number, server event and application assertion. Each run saves JSON in a fresh directory under `.turnjolt/demo/`.

Switch between English and 简体中文 offline. Run `npm run demo -- --lang zh-CN` to start in Chinese. `--lang en` restores English and takes priority over `TURNJOLT_LANG`. Only interface text changes. Verdict codes, assertions and raw events stay intact.

![TurnJolt recorded one unsafe save before each fix and zero after](docs/turnjolt.png)

The [sample app](benchmarks/apps.ts) saves a partial response when an SSE stream ends early. The fix waits for a completion marker. The tool workflow checks the function name and arguments before a simulated write. The [demo test](demo/demo.test.ts) runs three healthy traces and six applicable mutations against both versions. **6 FAIL** are expected detections. **12 PASS** cover six controls and six successful retests.

## Write a test in TypeScript

The [runnable Vitest example](examples/quick.test.ts) uses a [healthy request and response](examples/fixtures.ts) and the [official OpenAI client](examples/client.ts) with a fake key and loopback transport. Run `npm test` to exercise it. Replace the synthetic pair with your own sanitized inputs and keep your business assertions.

```ts
import { expect, test } from 'vitest'
import { trace, inject, matrix } from 'turnjolt'
import { text, answer } from './fixtures.js'
import { client } from './client.js'

const chat = trace([text, answer])
test('single rate limit', async () => {
  await inject(chat, 'http.rateLimit', async (lab) => {
    await expect(client(lab.baseURL).chat.completions.create(text)).rejects.toMatchObject({
      status: 429,
    })
    lab.markAssertionsPassed()
  })
})
```

## Generate a fault matrix

```ts
test.each(matrix(chat, { kinds: ['http.rateLimit', 'http.unavailable'] }))(
  '$stepId / $kind',
  async (row) => {
    await row.run(async (lab) => {
      const status = row.kind === 'http.rateLimit' ? 429 : 503
      await expect(client(lab.baseURL).chat.completions.create(text)).rejects.toMatchObject({
        status,
      })
      lab.markAssertionsPassed()
    })
  },
)
```

The planner picks eligible steps. Check `excluded` and `truncated` for gaps. Run `inject(chat, null, …)` for a healthy control. Make your own assertions inside the callback and mark success last.

- **Prove the fault fired.** An emission event identifies the request and mutation. Your assertion checks what the client did. An unreached target, missing confirmation or replay divergence cannot pass.
- **Find a changed request.** Ordered matching compares the entire body. Identical final prompts with different histories can diverge at `$.messages[0].content`. Diagnostics show the field path without the message text.
- **Try a real framework.** The [Vercel AI SDK example](docs/INTEGRATIONS.md) exercises JSON and SSE. The [Swarm airline example](external/airline/README.md) runs a real agent handoff and a simulated baggage search with synthetic replies.

## Scope and trade-offs

[Ten faults](src/plan.ts) cover Chat Completions POST, JSON, SSE and non-streaming tool calls. No production recording, semantic scoring or machine-wide network isolation. GitHub Actions has completed the replay suite on Windows 2025 and Ubuntu 24.04. Local Windows workers have occasionally exited early.

For a few hand-written responses, direct [aimock](https://github.com/CopilotKit/aimock) or [mock-llm](https://github.com/AndrewFooteQA/mock-llm) may suffice. TurnJolt builds on aimock with strict multi-turn matching, matrices and verdict evidence. All four drivers caught the same seeded failures in our [historical comparison](docs/COMPARISON.md). TurnJolt took the longest in the selected runs.

[Limitations](docs/KNOWN_LIMITATIONS.md) · [Security](SECURITY.md) · [Contribute](CONTRIBUTING.md) · [Roadmap](ROADMAP.md) · [Changelog](CHANGELOG.md) · [Apache-2.0](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES)
