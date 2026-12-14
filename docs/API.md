# SDK contract

**English · [简体中文](API.zh-CN.md)**

Use `turnjolt` from this built checkout or `../src/index.js` from its Vitest examples. The package is private and unpublished.

## Quick API

- `trace([request, reply, optionalStepId], …)` builds a validated fixture from JSON pairs. Reply arrays represent SSE events. Omitted step names become `turn-1`, `turn-2` and so on. Inputs are cloned. This function never contacts a service.
- `inject(fixture, kind, callback, options?)` runs one case. Pass null for a baseline. When several steps qualify, set `options.step` explicitly. Unsupported positions produce a typed error. Use `clientTimeoutMs` for FT03.
- `matrix(fixture, options?)` returns an array of runnable cases for `test.each`. Each provides `kind`, `stepId`, `id` and `run(callback)`. It filters inapplicable positions before applying the cap. Inspect `excluded` and `truncated`. The original `faultCases` continues to return all candidates in plan order.
- `lab.observe(name, expected, actual)` records a short safe identifier and two finite numbers or booleans. Use at most 32 observations. It never replaces a business assertion. A pass marker conflicting with explicit observations is inconclusive. Raw assertion text is omitted.
- `required: true` on a recovery branch makes reaching and completing its tail mandatory after emission. Omitting it preserves optional recovery. A baseline that stops partway through a fixture now returns INCONCLUSIVE. A fault case can still stop safely after injection.

See the [single and batch examples](../examples/quick.test.ts).

## Planning

`faultCases(fixture, { kinds?, steps?, maxCases?, clientTimeoutMs? })` is synchronous. It validates [schema v1](../src/fixture.schema.json), computes a SHA-256 digest and returns an array ordered by step then catalogue position. The array also exposes `truncated`. The default limit is 50 and the maximum is 320. Check the count before serializing. Increase the cap explicitly or narrow the filters. Keep entries with non-null `applicabilityReason` in a plan review and exclude them from test registration if desired. Running one raises `CaseError` with `UNSUPPORTED`.

Every step has a unique `stepId`. Its `matcher` is the complete JSON request body, including any optional fields sent. Object order is irrelevant. Array order, IDs, null values and omitted fields matter. Each step is consumed once. A normal response holds `json.choices[].message` or `events[].choices[].delta`. The engine appends the final DONE frame for full streams. See [complete samples](../examples/fixtures.ts).

A recovery entry replaces the remaining path for one step and fault. Example for use with `chat` from the fixtures module follows.

```ts
import type { Fixture } from '../src/index.js'
import { chat } from './fixtures.js'
const retry: Fixture = {
  ...chat,
  recoveryBranches: [{
    after: 'answer', kind: 'http.rateLimit',
    steps: [{ ...chat.steps[0], stepId: 'retry' }],
  }],
}
```

Only one branch per pair is permitted. The test must actually retry. A stop before the recovery step is allowed. Assert the application outcome and request count if recovery is mandatory.

## Execution

`withFault({ fixture, scenario?, testName?, output?, adapter?, deadlineMs?, maxRequests? }, async lab => …)` starts a per-case service. Omit scenario for a baseline. The lab exposes `baseURL` ending in /v1, `caseId`, `requestCount`, a snapshot `journal`, an abort `signal`, `expectTriggered()` and `markAssertionsPassed()`. Keep assertions inside the callback. For a timeout, let finalization check emission after the peer close event. A synchronous trigger check can precede that event.

Default output is `.turnjolt/` under the working directory. Use a fresh folder per run. Case IDs are stable across repeated runs and may be shared by the two app versions. Each file adds a unique execution suffix. The SDK writes a [result](../src/result.schema.json) before returning or throwing. Invalid inputs throw before the session. Persistence failure throws ERROR with the result in memory. `CaseError.cause` retains the original exception where available. Callback exceptions are counted as failed observations, including unexpected exceptions. Inspect the cause before interpreting them as a business defect.

Execution priority is ERROR, REPLAY_MISMATCH, NOT_TRIGGERED, FAIL, INCONCLUSIVE, PASS. UNSUPPORTED is decided before serving. A baseline needs all declared replies to complete. A fault case needs actual emission. Both require an explicit pass marker and no higher-priority issue. Emission is evidence at the server. The client must independently check its outcome.

## Reports

`npm run report -- --input .turnjolt --output .turnjolt/rebuilt.html` aggregates one directory of case files. It rejects invalid schema versions, non-HTML output paths and paths outside the checkout. Reports display submitted test labels literally after HTML escaping. Use sanitized labels and IDs. No test is run by the report command. See [the CLI](../src/cli.ts) for demo delegation.

## Interface language

English is the default. `TURNJOLT_LANG=zh-CN` adds Chinese explanations to SDK errors and keeps the original identifier. CLI `--lang en` or `--lang zh-CN` overrides the environment. Switch reports offline. Use structured results for program logic and avoid parsing display text. Assertions, raw replies, events and third-party errors stay intact. See the [quickstart](QUICKSTART.md).
