# 用 OpenAI Swarm 查找遗失行李

**[English](README.md) · 简体中文**

[Swarm 航空示例](https://github.com/openai/swarm/tree/6af0b4caf37dca4526dfd98e9fbd8ce36e7eeb22/examples/airline)来自提交 `6af0b4caf37dca4526dfd98e9fbd8ce36e7eeb22`，按 [MIT](upstream/LICENSE) 授权，© 2024 OpenAI。框架、Agent、策略和工具共九个 Python 文件均保持原样。启动前按[来源清单](source.json)核验九个 Git blob ID，不运行上游安装程序或交互式 CLI。

[run.py](run.py) 用合成的行李遗失请求替代人工输入。真实的 `Swarm.run` 和 `openai==1.109.1` 先通过内存 HTTPX 传输序列化正常轨迹。[TypeScript 测试](airline.test.mjs)固定当次请求响应对，通过回环地址向四个独立子进程回放。测试检查最终回复、返回的 Agent、HTTP 尝试次数和 Python 函数实际进入次数。请求钩子核对 URL，Python 审计钩子限制套接字连接。子进程不继承 API 凭据，禁用重定向、环境代理和重试。

## 在仓库根目录复现

使用 Windows x64、CPython 3.14、Node 24。必要时将 `TURNJOLT_PYTHON` 设为解释器绝对路径。先下载 wheel，再离线运行。首次安装使用空目标目录。

```powershell
npm ci --ignore-scripts
npm run build
$env:TURNJOLT_PYTHON = (Get-Command python.exe).Source
$env:TEMP = (New-Item -Force -ItemType Directory .tmp/airline).FullName
$env:TMP = $env:TEMP
& $env:TURNJOLT_PYTHON -I -B -m pip --isolated --disable-pip-version-check --no-cache-dir download --only-binary=:all: --require-hashes -r external/airline/requirements-win-py314.txt -d .tmp/airline/wheels
& $env:TURNJOLT_PYTHON -I -B -m pip --isolated --disable-pip-version-check --no-cache-dir install --no-index --find-links .tmp/airline/wheels --only-binary=:all: --no-compile --target .tmp/airline/site --require-hashes -r external/airline/requirements-win-py314.txt
node --test external/airline/airline.test.mjs
```

将输出目录代入 DIR，执行 `npm run report -- --input DIR --output .turnjolt/airline.html`。

| 用例 | 请求 | 转接 | 查询 | 观察结果 |
|---|---:|---:|---:|---|
| 正常 | 3 | 1 | 1 | 遗失行李流程返回合成答案 |
| 限流 | 2 | 1 | 0 | HTTP 429 |
| 服务不可用 | 2 | 1 | 0 | HTTP 503 |
| 工具参数格式错误 | 2 | 1 | 0 | JSONDecodeError |

[四例报告](../../docs/airline.html) · [依赖哈希](requirements-win-py314.txt) · [许可证](../../docs/licenses/wheels.txt)

首次接入时，观测名称中的空格导致所有回调校验失败。改用 `baggageSearches` 后解决。两轮均使用 `trace-a5bdd2397299`。三种故障都在转接后、查询前的第二个请求发出。测试验证错误传播和失败时未执行查询。教学示例使用合成路由回复和本地模拟工具，未进行航空交易，也不能据此推断恢复能力、生产表现或上游缺陷。
