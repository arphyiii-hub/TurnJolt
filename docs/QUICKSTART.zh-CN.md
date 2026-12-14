# 第一次回放

**[English](QUICKSTART.md) · 简体中文**

在完整源码目录使用 Node.js 24 和 npm。无需模型账户。先下载依赖，演示会构建 SDK，并用真实 OpenAI 客户端在本机访问合成回复。

```sh
npm ci --ignore-scripts
npm run demo
npm test
```

直接打开 `.turnjolt/report.html`，从 `stream.disconnect` 开始。缺陷版误写一次，修复版写入零次。18 项演示测试应全部通过，报告保留 6 个预期的 FAIL 裁决。服务端事件证明故障发出，客户端行为仍需单独断言。

## 语言

报告右上角的 English 和简体中文按钮可离线切换，默认英文。CLI 的 `--lang` 优先于 `TURNJOLT_LANG`，决定报告初始语言。SDK 通过环境变量选择错误解释的语言。测试期间保持该变量不变。

```sh
npm run demo -- --lang zh-CN
npm run report -- --input DIR --output .turnjolt/rebuilt.html --lang en
```

将 DIR 替换为终端输出的用例目录。第二条命令生成通用报告，不重新运行测试。在 PowerShell 中可使用 `$env:TURNJOLT_LANG = 'zh-CN'`，在 POSIX shell 中可使用 `TURNJOLT_LANG=zh-CN npm run demo`。有效值为 `en` 和 `zh-CN`。CLI 拒绝无效值，SDK 错误解释回退到英文。测试名、传输数据、用户值、断言、事件详情和裁决码保持原样。

## 接入自己的用例

打开[快捷示例](../examples/quick.test.ts)，把[合成数据](../examples/fixtures.ts)替换成已获授权并脱敏的请求和回复。用 `inject(chat, null, callback)` 建立正常对照，客户端指向 `lab.baseURL`，关闭重试与真实副作用。用 Vitest 注册 `matrix` 返回的用例，验证业务结果后再调用 `lab.markAssertionsPassed()`。参阅[匹配与恢复](API.zh-CN.md)和[限制](KNOWN_LIMITATIONS.zh-CN.md)。

[原演示](archive/demo.html)和[原航空报告](archive/airline.html)是只读英文存档。当前[演示](demo.html)与[航空报告](airline.html)支持双语。
