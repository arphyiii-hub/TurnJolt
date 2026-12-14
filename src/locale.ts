// Presentation only. Keep protocol fields, event details and user text unchanged.
export type Language = 'en' | 'zh-CN'
export function language(value = process.env.TURNJOLT_LANG): Language {
  return value === 'zh-CN' ? value : 'en'
}

const messages: Record<string, string> = {
  'invalid test name': '测试名称无效',
  'stale scenario': '故障方案与当前轨迹不一致，请重新生成',
  'invalid limits': '会话限制参数无效',
  NOT_TRIGGERED: '故障未触发',
  bind: '无法绑定本地服务',
  'invalid observation': '观测名称、数量或值无效',
  cleanup: '资源清理超时',
  'project paths only': '只能使用项目内允许的路径',
  'invalid directory': '目录无效',
  'expected JSON': '需要可序列化的 JSON 数据',
  'invalid fixture': '轨迹样本无效',
  'invalid step': '步骤标识重复或流式配置不一致',
  'invalid calls': '工具调用列表无效或标识重复',
  'invalid call': '工具调用格式无效',
  'invalid recovery': '恢复分支无效',
  'invalid timeout': '客户端超时参数无效',
  'unknown filter': '未知的故障或步骤筛选条件',
  'invalid maxCases': 'maxCases 必须是 1 到 320 的整数',
  'ambiguous target: specify step or use matrix': '多个步骤适用，请指定 step 或使用 matrix',
  'expected .html': '输出文件应使用 .html 扩展名',
  'expected 1–2000 case files': '输入目录中需要 1 到 2000 个用例文件',
  'report size limit': '报告输入超过大小限制',
  'invalid case JSON': '用例 JSON 不符合结果格式',
  'nonlocal engine': '回放服务必须使用本地地址',
  'engine limit': '回放响应过大',
  'engine response': '回放服务返回异常状态',
  'SSE drift': 'SSE 回放与正常事件不一致',
  'JSON drift': 'JSON 回放与正常响应不一致',
  'deadline exceeded, callback may still run': '会话超时，回调可能仍在运行',
  'request limit': '请求次数超限',
  'request size': '请求体过大',
  'response size': '响应体过大',
  'handler error': '请求处理出错',
  FAIL: '业务断言失败或回调抛出异常',
  ERROR: '测试基础设施异常',
  REPLAY_MISMATCH: '请求与回放轨迹不符',
  INCONCLUSIVE: '证据不足，无法判定',
  UNSUPPORTED: '该位置不支持所选故障',
  SKIPPED: '已跳过',
  PASS: '通过',
  method: '请求方法不匹配',
  path: '请求路径不匹配',
  headers: '请求头不匹配',
  body: '请求体字段不匹配',
  'historical step': '匹配到已经用过的历史步骤',
  'out of order': '请求步骤顺序错误',
  'undeclared recovery or extra request': '未声明的恢复分支或额外请求',
  'unexpected extra request': '出现未预期的额外请求',
  'invalid request JSON': '请求体不是有效的 JSON',
  'required recovery incomplete': '必需的恢复步骤未完成',
  'baseline trace incomplete': '正常对照轨迹未执行完毕',
  'cleanup failed': '资源清理失败',
  'observations conflict with pass marker': '观测值与通过标记矛盾',
  'could not persist JSON': '无法保存 JSON 证据',
  'set clientTimeoutMs': '请设置 clientTimeoutMs',
  'need two SSE events': '至少需要两个 SSE 事件',
  'requires JSON': '需要 JSON 响应',
  'requires nonstream tool call': '需要非流式工具调用',
  'requires a known tool in the original request': '原始请求中必须声明该工具',
  'requires tool result then final JSON': '需要工具结果和随后的最终 JSON 响应',
  'adapter does not support this fault': '适配器不支持此故障',
  'incomplete demo': '演示记录不完整',
}

export function explanation(key: string) {
  return Object.hasOwn(messages, key) ? messages[key] : ''
}
export function describe(key: string) {
  return language() === 'zh-CN' && Object.hasOwn(messages, key) ? key + ' · ' + messages[key] : key
}
export function localError(key: string) {
  return new Error(describe(key))
}
