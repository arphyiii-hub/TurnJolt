# Local test boundary

**English · [简体中文](SECURITY.zh-CN.md)**

Run trusted code and synthetic fixtures in an isolated checkout. Supply no model credentials. Keep install and test phases separate. The examples use the explicit loopback URL, a fake key, a fixed POST path, no HTTP redirects and zero client retries. The default adapter uses a separate local aimock per case. No upstream record mode, replay downloads, telemetry or real tool side effects are needed.

The gateway rejects nonmatching host, path, method, browser origins and request bodies. It never forwards request headers or an application URL. Socket monitoring in `scripts/probe.mjs` covers Node TCP calls in that probe only. Test callbacks, custom adapters and third-party packages remain executable code. Use an OS sandbox blocking egress if your environment requires a hard network boundary.

Evidence contains IDs, labels, metadata, timings and hashes. Do not include secrets in step IDs, test names, custom adapter names or filesystem paths. Original errors can appear in the test runner. Inspect output before sharing. Keep input and output directories under a trusted project root without untrusted symlinks or concurrent filesystem modifications.

No public reporting channel has been configured. Share a minimal, sanitized reproducer privately with the project owner. Do not post production prompts, credentials or private traces.

Treat observation names as public. Use short non-sensitive identifiers. Diagnostic values are limited to finite numbers or booleans. Field differences retain approved key names and indices only. The separately locked Vercel check accepts exactly the current replay URL. See [limitations](docs/KNOWN_LIMITATIONS.md) for the verified scope.

There is no recording or remote import command. Validate synthetic JSON against the fixture contract before use. Never import executable samples from an untrusted source. The report builder validates version and size, escapes labels, uses an inline script and needs no CDN. Only open reports built locally from trusted inputs. Do not rely on report hashes to authenticate evidence.

The SDK closes listeners and aborts work on its deadline. Synchronous callbacks and custom adapters can outlive it. Handle the abort signal, cap retries and release application resources in a finally block. The Swarm example has additional process-local guards. No test establishes machine-wide egress isolation.
