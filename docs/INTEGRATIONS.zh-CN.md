# 运行外部框架示例

**[English](INTEGRATIONS.md) · 简体中文**

## Vercel AI SDK

使用 Node 24，在仓库根目录分别安装两套依赖。前两条命令可能访问包仓库。

```sh
npm ci --ignore-scripts
npm --prefix external ci --ignore-scripts
npm run build
node --test external/vercel.test.mjs
```

[接入示例](../external/vercel.test.mjs)通过 `@ai-sdk/openai-compatible@1.0.22` 的公开接口，配合回环地址与假凭证，验证 JSON 成功、HTTP 429、HTTP 503、正常流和中断流。中断时观察到一个 token 和 unknown 结束原因，正常时有两个 token 和 stop 标记。结论仅对应锁定版本及合成样本。

## OpenAI Swarm

[航空示例](../external/airline/README.zh-CN.md)运行独立 Python 应用，执行真实 Agent 转接和模拟工具。测试驱动和注入仍使用 TypeScript 包。可在本地打开[四个用例的报告](airline.html)。客户信息与模型回复均为合成，原始航空工具为本地桩函数。两个示例都未调用生产模型，也未验证生产系统。
