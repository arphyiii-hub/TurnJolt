# 复现四组对照实验

**[English](COMPARISON.md) · 简体中文**

这些 Windows 数据来自 Alpha 阶段，公开版把 SDK 驱动名称映射为 `turnjolt`。[归档](../benchmarks/archive)保留全部 1,095 条业务记录和 160 条诊断记录，包含中断尝试。实验早于最后一次基线完整性和矛盾观测裁决调整，Beta 未重跑完整对照。

## 核对历史数据或重新运行

使用 Node 24.15.0 和 npm 11.12.1，先执行 `npm ci --ignore-scripts`。原环境是 Windows x64、Vitest 5.1.2、OpenAI 7.74.0。各客户端超时均为 250 毫秒，不重试。

```sh
node scripts/summary.mjs --archive
npm run build
node node_modules/vitest/vitest.mjs run --pool=threads benchmarks/cost.test.ts
npm run bench
node scripts/summary.mjs
```

第一条命令用逐条记录和源码计数核对原汇总。新结果写入 `.turnjolt/measurements/` 下的独立 NDJSON，最后一条命令汇总该目录。若中断，保存已有记录，把第三条命令的 `cost` 分别换为 `aimock`、`mock`、`http`、`compare` 或 `diagnostics` 继续后续组。现用独立 Vitest 进程与线程池，历史使用 forks。

## 方法与结果

四组共用[业务应用](../benchmarks/apps.ts)、[断言](../benchmarks/shared.ts)和[记录逻辑](../benchmarks/paired.ts)。三条正常路径和六种故障分别在缺陷版及修复版执行十次。正常结果须正确并保存一次，故障须由客户端观察到且不得写入。所有写入均在内存中。

每组取首个完成的 180 条样本。HTTP 组来自独立复跑，四个文件没有在单次连续执行中全部完成。

| 驱动 | 文件前缀 | 检出 | 误报 | 总计毫秒 | 首次行数 | 批量行数 |
|---|---|---:|---:|---:|---:|---:|
| aimock 1.59.0 | aimock-5de7 | 60/60 | 0/120 | 6357.35 | 10 | 43 |
| mock-llm 0.2.3 | mock-4755 | 60/60 | 0/120 | 6069.07 | 10 | 31 |
| Node HTTP | http-f88a | 60/60 | 0/120 | 5948.66 | 20 | 42 |
| TurnJolt | turnjolt-ac17 | 60/60 | 0/120 | 7663.64 | 7 | 23 |

TurnJolt 在所选样本中耗时最长，包含逐用例保存证据。计时包含服务启动和清理，排除公共日志写入和 Vitest 启动，顺序固定。没有证据证明生产性能或检出率领先。

Windows 的两次 HTTP 尝试分别在 1 条和 14 条后退出，退出码 3221226505。[汇总](../benchmarks/archive/summary.json)保留两次 `complete: false`。另两份完整文件是 aimock 和 mock-llm 复跑。早期试验还出现过七次客户端连接异常。未完成的轮次不计为通过。

[计数脚本](../scripts/summary.mjs)统计非空且非整行注释的代码，包含括号、专用导入、样本和路由，排除共享应用、断言、注册与原始响应对。TurnJolt 比最短的原生驱动少 25.8%，未达到 50%。旧版 SDK 接入为 45 行。没有测量人工耗时。

[诊断探针](../benchmarks/diagnostics.test.ts)分别对正确请求、未发请求、模型错误和历史错误重复十次。四组各正确分类 40/40。TurnJolt 的 20 条分歧都返回字段路径，本次另外三组实现未输出路径。它们可自行扩展诊断，未测量人工调试时间。
