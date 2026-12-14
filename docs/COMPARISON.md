# Reproducing the four-driver comparison

**English · [简体中文](COMPARISON.zh-CN.md)**

These are archived Windows measurements from the alpha series. The public snapshot maps the SDK driver label to `turnjolt`. It retains all 1,095 business observations and 160 diagnostic records, including incomplete runs. The [data](../benchmarks/archive) predates the last changes to baseline completeness and contradictory observations. It has not been rerun as a complete beta benchmark.

## Inspect the data or run it again

Use Node 24.15.0 and npm 11.12.1. Install with `npm ci --ignore-scripts`. The archived setup used Windows x64, Vitest 5.1.2 and OpenAI 7.74.0. Each client has a 250 ms timeout and no retries.

```sh
node scripts/summary.mjs --archive
npm run build
node node_modules/vitest/vitest.mjs run --pool=threads benchmarks/cost.test.ts
npm run bench
node scripts/summary.mjs
```

The first command checks the archived summary against the individual records and source counts. New runs write unique NDJSON files to `.turnjolt/measurements/`. The final command summarizes that directory. If a process stops, retain its file and run subsequent drivers separately with the cost command above, substituting `aimock`, `mock`, `http`, `compare` or `diagnostics` for `cost`. The current commands use separate Vitest processes with worker threads. Historical runs used forks.

## What was measured

All four drivers use the [same apps](../benchmarks/apps.ts), [assertions](../benchmarks/shared.ts) and [recorder](../benchmarks/paired.ts). Three healthy paths plus six faults run against both buggy and fixed applications, ten times each. A healthy case must return the expected output and save once. A fault must be observed by the client and save nothing. Writes are in memory.

The table selects the earliest complete 180-record file per driver. The HTTP file came from an isolated rerun. These four files were never a single uninterrupted trial.

| Driver | File prefix | Detections | False positives | Total ms | First test lines | Batch lines |
|---|---|---:|---:|---:|---:|---:|
| aimock 1.59.0 | aimock-5de7 | 60/60 | 0/120 | 6357.35 | 10 | 43 |
| mock-llm 0.2.3 | mock-4755 | 60/60 | 0/120 | 6069.07 | 10 | 31 |
| Node HTTP | http-f88a | 60/60 | 0/120 | 5948.66 | 20 | 42 |
| TurnJolt | turnjolt-ac17 | 60/60 | 0/120 | 7663.64 | 7 | 23 |

TurnJolt took the longest here, including per-case evidence persistence. Timing included service setup and teardown, excluding shared log writes and Vitest startup. Order was fixed. These data do not establish production performance or a detection advantage.

Two Windows HTTP attempts stopped after 1 and 14 observations with worker exit 3221226505. Both remain in the [summary](../benchmarks/archive/summary.json) with `complete: false`. The other two complete files are repeats of aimock and mock-llm. A prior pilot also encountered seven client connection errors. No unfinished run counts as a pass.

[Counting code](../scripts/summary.mjs) counts nonblank lines except full-line comments, including braces and driver-only imports, fixtures and routing. Shared applications, checks, registration and response pairs are excluded from batch counts. TurnJolt used 25.8% fewer lines than the shortest native driver here, below 50%. The older SDK form used 45. No human implementation time was measured.

The [diagnostic probe](../benchmarks/diagnostics.test.ts) covered matching, no request, wrong model and wrong history ten times each. Every driver classified 40/40 with the accompanying checks. TurnJolt returned a field path on all 20 divergences. Those paths were absent from the three comparison implementations. Their authors could implement additional diagnostics. No developer debugging time was measured.
