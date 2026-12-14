# 参与 TurnJolt

**[English](CONTRIBUTING.md) · 简体中文**

使用 Node 24 和 npm。依次运行 `npm ci --ignore-scripts`、`npm run build`、`npm test` 和 `npm run demo`。用 `node scripts/smoke.mjs` 验证构建后的包入口。参阅[对照实验说明](docs/COMPARISON.zh-CN.md)，保持归档不变，保留每次尝试的 NDJSON，包括未完成的文件，按格式化后的源码核对计数。先单独执行 `npm --prefix external ci --ignore-scripts`，再用 `node --test external/vercel.test.mjs` 验证 Vercel 接入。

测试使用合成数据，控制时间和次数，让结果可复现。改动故障行为时加入正常对照、服务端实际发送证明和未命中对照。记录依赖版本、命令和退出码。不提交真实请求，不触发真实工具操作。装好外部依赖后，用 `node scripts/licenses.mjs` 复核许可和声明。分发改动需要附上打包预检清单。

## 修改故障模板

十种现有故障以外的提案请先提交故障模板 Issue。提供最小正常 JSON 请求响应对或 SSE 序列、确切的适用步骤、单次变异、超时上限和预期服务端证据。说明恢复是否必需。覆盖正常对照、含客户端断言的故障用例、故意错过目标和必须拒绝的错误历史。验证失败时的资源清理。保持标识符稳定，同步更新 SDK 约定和变更记录。使用常规 Vitest 断言和本地计数器模拟副作用。
