# Contributing to TurnJolt

**English · [简体中文](CONTRIBUTING.zh-CN.md)**

Use Node 24 and npm. Run `npm ci --ignore-scripts`, `npm run build`, `npm test` and `npm run demo`. Run `node scripts/smoke.mjs` to exercise the built package entry. For transport comparisons use the [benchmark instructions](docs/COMPARISON.md). Keep archived results intact. Keep per-attempt NDJSON, including incomplete files. Verify the counts against formatted sources. Run `node --test external/vercel.test.mjs` after a separate `npm --prefix external ci --ignore-scripts` for the Vercel provider check.

Keep tests synthetic, deterministic and bounded. Add a baseline, a positive wire observation and a missed-target control for any change in fault behavior. Record the exact dependency versions, commands and exit status. Do not submit captured requests or real tool effects. Install the separate external dependencies first. Review license and notice changes with `node scripts/licenses.mjs`. Include a dry-run package listing for distribution changes.

## Fault template changes

For proposals outside the ten existing kinds, open a fault issue first. Include a minimal normal JSON pair or SSE sequence, the exact eligible step, one mutation, a bounded timeout and the expected server evidence. State whether recovery is optional or required. Define a normal control, an injected run with a client assertion, a deliberately missed target and a mismatched history that must fail closed. Exercise cleanup on failure. Keep IDs stable and document changed behavior in the SDK contract and changelog. Use ordinary Vitest assertions and local counters for simulated side effects.
