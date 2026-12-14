# Source and dependencies

**English · [简体中文](LICENSES.zh-CN.md)**

TurnJolt code is distributed under [Apache-2.0](../LICENSE). [Notices](../THIRD_PARTY_NOTICES) include the six runtime dependency licenses and separate source attributions. The bundled example inputs and synthetic model replies are original. The offline reports use inline styles, a CSS mark and system fonts. The screenshots are local renderings of the demo.

- [Root inventory](licenses/licenses.json) covers 93 locked entries, including optional platform packages. The Windows check inspected 48 installed entries. Uninstalled platform entries have declaration-only review.
- For std-env 4.3.0 the [upstream LICENCE](https://github.com/unjs/std-env/blob/v4.3.0/LICENCE) is preserved [here](licenses/std-LICENSE.txt). The Windows Rolldown binding shares the [1.4.0 project license](https://github.com/rolldown/rolldown/blob/v1.4.0/LICENSE), also [archived](licenses/rolldown-LICENSE.txt). Both are development dependencies.
- [Vercel dependency inventory](licenses/vercel-licenses.json) covers the seven separately installed packages. The [airline files](../external/airline/source.json) come from [OpenAI Swarm](https://github.com/openai/swarm/tree/6af0b4caf37dca4526dfd98e9fbd8ce36e7eeb22) under its [MIT license](../external/airline/upstream/LICENSE). Copyright © 2024 OpenAI. [Wheel metadata](licenses/wheels.txt) and [hashes](../external/airline/requirements-win-py314.txt) describe local dependencies. The wheels and external examples are excluded from npm packaging.
- After both npm installs, `node scripts/licenses.mjs` regenerates inventories and notices. Inspect changes before redistribution. This review does not include an independent legal assessment or a vulnerability audit.
