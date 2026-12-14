# Run the framework examples

**English · [简体中文](INTEGRATIONS.zh-CN.md)**

## Vercel AI SDK

From the repository root with Node 24, install the two dependency trees separately. The first two commands may access the registry.

```sh
npm ci --ignore-scripts
npm --prefix external ci --ignore-scripts
npm run build
node --test external/vercel.test.mjs
```

The [integration](../external/vercel.test.mjs) drives `@ai-sdk/openai-compatible@1.0.22` through the public provider API with a loopback URL and dummy credentials. The five checks cover JSON success, HTTP 429 and 503, normal streaming and an interrupted stream. The interruption yielded one token and an unknown finish reason. The normal stream yielded two tokens and a stop marker. This observation belongs to this pinned provider and synthetic fixture.

## OpenAI Swarm

The [airline walkthrough](../external/airline/README.md) exercises an actual handoff and a simulated tool using a separate Python application. The test harness and fault injection use the TypeScript package. Open the [four-case report](airline.html) locally. Only the model replies and customer details are synthetic, and the original airline tools are stubs. Neither example calls a production model or verifies a production deployment.
