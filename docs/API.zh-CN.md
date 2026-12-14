# SDK 接口约定

**[English](API.md) · 简体中文**

完整源码构建后可从 `turnjolt` 导入，也可以在仓库内测试中使用 `../src/index.js`。包尚未发布。语言选择见[快速入门](QUICKSTART.zh-CN.md)。语言只影响提示和界面，机器字段及裁决不变。

## 快捷接口

- `trace([request, reply, optionalStepId], …)` 从 JSON 对生成经过校验的轨迹。回复数组代表 SSE 事件，默认步骤名为 `turn-1`、`turn-2` 等。输入会被克隆，不访问外部服务。
- `inject(fixture, kind, callback, options?)` 执行一个用例。传入 null 表示正常对照。多个位置适用时请指定 `options.step`。不适用时会抛出带类型的错误。FT03 需要 `clientTimeoutMs`。
- `matrix(fixture, options?)` 为 `test.each` 返回可执行数组，每项含 `kind`、`stepId`、`id` 和 `run(callback)`。先排除不适用位置再应用上限。检查 `excluded` 与 `truncated`。`faultCases` 仍按计划顺序返回候选。
- `lab.observe(name, expected, actual)` 记录短标识和两个有限数值或布尔值，最多 32 项。业务断言仍需执行。观察值与通过标记矛盾时证据不足。原始断言文本不会写入结果。
- 恢复分支设 `required: true` 后，故障触发后必须走完恢复路径。默认可选。正常对照提前停止为 INCONCLUSIVE。未要求恢复的故障用例可在注入后安全终止。

参阅[单次和批量示例](../examples/quick.test.ts)。

## 生成计划

同步函数 `faultCases(fixture, { kinds?, steps?, maxCases?, clientTimeoutMs? })` 校验 [v1 格式](../src/fixture.schema.json)，计算 SHA-256，按步骤和故障目录顺序返回数组。默认上限 50，最大 320。序列化前检查 `truncated`，需要时提高上限或收窄筛选。保留带 `applicabilityReason` 的条目用于审阅，可跳过其测试注册。执行不适用项会抛出裁决为 UNSUPPORTED 的 `CaseError`。

`stepId` 必须唯一，`matcher` 包含实际发送的完整 JSON 请求体。对象键顺序无关，数组顺序、ID、null 和字段省略均影响匹配。每个步骤只消费一次。正常回复为 `json.choices[].message` 或 `events[].choices[].delta`，完整流会自动补 DONE 帧。参见[样本](../examples/fixtures.ts)。

恢复分支取代指定故障步骤之后的剩余路径，例如使用样本中的 `chat`。

```ts
import type { Fixture } from '../src/index.js'
import { chat } from './fixtures.js'
const retry: Fixture = {
  ...chat,
  recoveryBranches: [{
    after: 'answer', kind: 'http.rateLimit',
    steps: [{ ...chat.steps[0], stepId: 'retry' }],
  }],
}
```

每个步骤和故障组合只能配置一条分支。应用自行重试。可选分支允许提前停止。恢复为必需时还要断言请求次数和业务结果。

## 执行与裁决

`withFault({ fixture, scenario?, testName?, output?, adapter?, deadlineMs?, maxRequests? }, async lab => …)` 为每个用例启动独立服务。省略 scenario 为正常对照。lab 提供以 /v1 结尾的 `baseURL`、`caseId`、`requestCount`、快照 `journal`、中止信号 `signal`、`expectTriggered()` 和 `markAssertionsPassed()`。断言在回调内执行。超时用例由最终裁决检查发送证据，同步检查可能早于对端关闭事件。

默认输出到当前目录的 `.turnjolt/`，每轮宜指定新目录。稳定用例 ID 可被两个应用版本复用，文件名另带唯一后缀。SDK 返回或抛错前会写入[结果](../src/result.schema.json)。输入无效时会在会话开始前抛错。持久化失败抛出 ERROR，内存中保留结果。`CaseError.cause` 尽量保留原始异常。回调意外异常也计入失败，判断业务缺陷前须核查原因。

服务启动前判断 UNSUPPORTED。执行优先级依次为 ERROR、REPLAY_MISMATCH、NOT_TRIGGERED、FAIL、INCONCLUSIVE、PASS。正常对照必须完成所有回复，故障用例必须有真实发送事件。两者都要求明确标记成功且无更高优先级问题。服务端证据不能代替客户端行为断言。

## 报告

`npm run report -- --input .turnjolt --output .turnjolt/rebuilt.html` 聚合同一目录下的用例。拒绝错误版本、非 HTML 输出和项目外路径。标签经 HTML 转义，请事先脱敏。报告命令不执行测试。见 [CLI](../src/cli.ts)。

## 界面语言

默认英文。`TURNJOLT_LANG=zh-CN` 为 SDK 错误附加中文解释，保留原始标识。CLI 的 `--lang en` 或 `--lang zh-CN` 优先于环境变量。报告可离线切换。程序判断请使用结构化结果，避免解析提示文字。断言、原始响应、事件与第三方错误保持原样。参阅[快速入门](QUICKSTART.zh-CN.md)。
