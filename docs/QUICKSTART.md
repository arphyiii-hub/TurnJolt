# First replay

**English · [简体中文](QUICKSTART.zh-CN.md)**

Use Node.js 24 and npm from a complete checkout. No model account is needed. Download dependencies once. The demo builds the SDK and exercises a local OpenAI client against synthetic replies.

```sh
npm ci --ignore-scripts
npm run demo
npm test
```

Open `.turnjolt/report.html` directly. Start with `stream.disconnect`. Compare the one unsafe write with zero after the fix. All 18 demo tests should pass while the report preserves six expected FAIL verdicts. A server event proves emission. Check your own client assertion separately.

## Language

Use the English or 简体中文 button in the report, even offline. English is the default. For the CLI, `--lang` overrides `TURNJOLT_LANG`. The selected language determines the opening view. The SDK reads the environment variable for its error explanations. Keep it stable during a test run.

```sh
npm run demo -- --lang zh-CN
npm run report -- --input DIR --output .turnjolt/rebuilt.html --lang en
```

Replace DIR with the printed case directory. The second command renders the general report without rerunning tests. In PowerShell use `$env:TURNJOLT_LANG = 'zh-CN'`. In a POSIX shell use `TURNJOLT_LANG=zh-CN npm run demo`. Valid values are `en` and `zh-CN`. The CLI rejects an invalid value. SDK errors fall back to English. Test names, wire data, user values, assertions, event details and verdict codes stay unchanged.

## Your first case

Open [the quick test](../examples/quick.test.ts). Replace the [synthetic pair](../examples/fixtures.ts) with an authorized sanitized request and reply. Use `inject(chat, null, callback)` to establish a normal control. Set the client URL to `lab.baseURL` and disable retries and real side effects. Register `matrix` rows with Vitest, assert the business outcome and call `lab.markAssertionsPassed()` last. Review [matching and recovery](API.md) and [limits](KNOWN_LIMITATIONS.md).

The [original demo](archive/demo.html) and [original airline report](archive/airline.html) are English snapshots. Use the bilingual [demo](demo.html) and [airline report](airline.html) for language switching.
