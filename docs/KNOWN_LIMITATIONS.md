# Known limitations

**English · [简体中文](KNOWN_LIMITATIONS.zh-CN.md)**

- Only OpenAI Chat Completions POST with ordered JSON or SSE responses is covered. No live fallback, production recording, dynamic matching, streamed tool mutation or general agent orchestration.
- Every complete request body must match. Omitting a field differs from sending false or null. Sequential requests are recommended within one session. A fault can terminate the run safely unless a required recovery tail was declared.
- Timeout includes a small scheduling tolerance and depends on the configured client deadline. Connection resets have platform-dependent errors. The disconnect case ends after one SSE event, without DONE. Tool mutations affect the first call of the first choice. The loop mutation repeats one previous tool response once.
- Defaults include 32 requests, 128 KiB per request, a 512 KiB fixture, 1 MiB for replies and a ten-second session deadline. Reports accept up to 2,000 case files of at most 512 KiB each, 32 MiB total.
- Predicates and business assertions belong to the application. A callback exception can also be a test bug. Server emission alone cannot establish client behavior. Only the demo pairs the two application versions automatically.
- Windows x64, Node 24.15.0 and npm 11.12.1 were used for the local checks. There have been Windows worker exits with code 3221226505 in forked benchmarks and a demo. A single threaded-pool regression invocation also stopped after 70 tests with signed exit -1073740791. Running SDK and example suites in separate Vitest processes completed 67 and 8 checks respectively. Another local grouped run with localization tests stopped early. Running each file separately completed the suite. The Windows cause remains unknown. Hosted Windows 2025 and Ubuntu 24.04 passed a replay run after a timeout test adjustment. This does not establish repeatability across hosts.
- Applications in the [examples](INTEGRATIONS.md) use synthetic model output. There is no assessment of model quality, live recovery, customer systems or machine-wide egress isolation. See [security](../SECURITY.md) and [dependency review](LICENSES.md).
- Use a full checkout for the demo, documentation and tests. npm distribution has not been authorized.
