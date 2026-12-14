# 源码与依赖许可

**[English](LICENSES.md) · 简体中文**

TurnJolt 采用 [Apache-2.0](../LICENSE)。[第三方声明](../THIRD_PARTY_NOTICES)包含六个运行时依赖的许可和独立源码署名。示例输入和合成模型回复由项目编写。离线报告使用内联样式、CSS 图形和系统字体，截图为本地演示实际渲染结果。许可条款以原文为准。

- [主锁清单](licenses/licenses.json)共 93 项，包含可选平台包。Windows 检查了 48 个已安装项，其他平台项仅核对声明。
- std-env 4.3.0 的[上游 LICENCE](https://github.com/unjs/std-env/blob/v4.3.0/LICENCE)已[归档](licenses/std-LICENSE.txt)。Windows Rolldown binding 使用 [1.4.0 项目许可](https://github.com/rolldown/rolldown/blob/v1.4.0/LICENSE)，也已[归档](licenses/rolldown-LICENSE.txt)。两者均为开发依赖。
- [Vercel 清单](licenses/vercel-licenses.json)涵盖七个独立安装的包。[航空示例源文件](../external/airline/source.json)来自 [OpenAI Swarm](https://github.com/openai/swarm/tree/6af0b4caf37dca4526dfd98e9fbd8ce36e7eeb22)，使用 [MIT](../external/airline/upstream/LICENSE)，版权 © 2024 OpenAI。[Wheel 元数据](licenses/wheels.txt)与[哈希](../external/airline/requirements-win-py314.txt)记录本地依赖。npm 包不包含 wheel 或外部示例。
- 两套 npm 依赖安装后，可运行 `node scripts/licenses.mjs` 重新生成许可清单和声明，分发前检查变化。未进行独立法律审查或漏洞审计。
