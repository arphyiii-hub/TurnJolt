# TurnJolt

**Turn one healthy AI trace into reproducible failure tests.**

**[English](README.md) · 简体中文** · [快速入门](docs/QUICKSTART.zh-CN.md) · [SDK 接口](docs/API.zh-CN.md) · [演示报告](docs/demo.html)

如果流式回复只到了一半，应用会把它当成完整答案保存吗？TurnJolt 用一条正常的 OpenAI Chat Completions 轨迹生成故障矩阵，在 Vitest 里验证你的应用实际收到了什么、做了什么。无需真实模型或密钥。

## 运行示例

准备 Node.js 24 和 npm，在完整源码目录执行。第一次安装下载锁定依赖，演示自动编译 TypeScript SDK，随后只在本地回放。`turnjolt` 目前是此源码包的名称，尚未发布到 npm。

```sh
npm ci --ignore-scripts
npm run demo
```

直接打开 **`.turnjolt/report.html`**，点击任意裁决查看正常与异常轨迹、触发步骤、请求序号、发送事件与业务断言。每轮原始 JSON 位于 `.turnjolt/demo/` 的独立子目录。

报告可离线切换 English 和简体中文。用 `npm run demo -- --lang zh-CN` 以中文打开，用 `--lang en` 恢复默认英文。命令行选项优先于 `TURNJOLT_LANG`。切换仅改变界面文字，裁决码、断言和原始事件保持不变。

![真实的 TurnJolt 演示，六种异常写入在修复后都降为零](docs/turnjolt.zh-CN.png)

[示例应用](benchmarks/apps.ts)收到首个 token 后断流。缺陷版把半截回复保存了一次，修复版等到完成标记才保存。工具流程则在模拟写入前检查函数名和参数。[演示测试](demo/demo.test.ts)执行两版应用、三条正常轨迹和六类适用故障。**6 个 FAIL** 都是预置缺陷，**12 个 PASS** 包含六次正常对照和六次修复后复测。

## 用代码接入

下方代码来自 [可运行的 Vitest 示例](examples/quick.test.ts)。`text` 和 `answer` 是[正常请求和响应](examples/fixtures.ts)，[官方 OpenAI 客户端](examples/client.ts)使用假密钥和回环地址。运行 `npm test` 可验证此示例。把请求和响应换成你自己的脱敏数据，保留原有业务断言。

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

## 自动矩阵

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

矩阵按轨迹选择适用步骤。用 `excluded` 和 `truncated` 检查覆盖缺口。`inject(chat, null, …)` 可做正常对照。断言放在回调内，最后确认通过。

- **触发证据** 来自服务端事件。客户端行为要用断言验证。未触发、缺少确认或回放分歧均不能通过。
- **严格匹配** 按顺序核对完整请求体。即使最后一条消息相同，历史变化也会报告首个差异字段，例如 `$.messages[0].content`。报告省略原始内容。
- **实际接入** 包括 [Vercel AI SDK](docs/INTEGRATIONS.zh-CN.md) 和 [Swarm 航空行李查询](external/airline/README.zh-CN.md)。前者覆盖 JSON 和 SSE，后者以真实框架执行转接与模拟查询，模型回复为合成数据。
- **适用范围** 为 Chat Completions POST、JSON、SSE 和非流式工具调用的[十种故障](src/plan.ts)。不做模型质量评估、生产录制或系统级网络隔离。GitHub Actions 已在 Windows 2025 和 Ubuntu 24.04 完成回放测试。本机 Windows 工作进程偶有中断。

少量手写响应可直接使用 [aimock](https://github.com/CopilotKit/aimock) 或 [mock-llm](https://github.com/AndrewFooteQA/mock-llm)。TurnJolt 在 aimock 回放上增加严格多轮匹配、矩阵和裁决证据。[历史对照](docs/COMPARISON.zh-CN.md)的四组检出相同预置缺陷，所选样本中 TurnJolt 用时最长。

[已知限制](docs/KNOWN_LIMITATIONS.zh-CN.md) · [安全](SECURITY.zh-CN.md) · [贡献](CONTRIBUTING.zh-CN.md) · [路线图](ROADMAP.zh-CN.md) · [更新日志](CHANGELOG.zh-CN.md) · [Apache-2.0](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES)
