# AGENTS.md — 光明顶 5v5 对战 · 仓库入口

本仓是 5v5 对战模拟器；日常协作是共享体检迭代。本文件只做指路，规则真源见下列文件。

- 本地 Agent 总纲：`文件汇总20260730/12 协议与准则/05 IDE协议.md`（配套薄壳、架构铁律、并行协议见同目录 `00 总览.md`）
- 体检专项协议 + 可复制协议块 V3.1：`文件汇总20260730/12 协议与准则/06 体检协议.md`
- 体检跑法手册：`.workbuddy/skills/guangmingding-health-run/SKILL.md`
- 共享任务看板：`tests/_registry/HEALTH_BOARD.md`

体检红线：主代码零触碰（只改 `tests/` 与打包清单），只 `git add` 具体文件，不改阈值/基线/断言，保持看板 ≥3 个 `open`，改完立即 commit + 双推 `gh-ssh` 与 `origin`（gitee）。

硬门禁（所有会话必须执行）：任何改动（尤其拆文件/移变量/删定义/改 import 后）提交前必须让 `node tests/undef-import-audit.mjs` 为绿（覆盖跨模块漏 import + 模块级 `_` 局部量跨文件漏传，约 0.5s；已挂 pre-commit、CI push 硬门禁与 `run-all` OBSERVES/hard）。该审计红了不得提交、不得推送、不得用 `--no-verify` 绕过；`node --check` 绿灯不代表运行期不炸。提交前同时过 ESM 语法/模块链接门禁 `.githooks/esm-syntax-check.mjs`（pre-commit 查 staged 改动 + `--link` 主代码 7 目录；CI 全量 `git ls-files '*.js' '*.mjs'` + `--link`，覆盖拆文件漏 export、导入不存在的导出名、导入目标缺失），语法/链接错同样不得提交/推送。

English: This is the 光明顶 5v5 repo. For the shared health-check workflow, read `06 体检协议.md` (includes the copy-paste agent protocol), `.workbuddy/skills/guangmingding-health-run/SKILL.md`, and `tests/_registry/HEALTH_BOARD.md`.
