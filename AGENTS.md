# AGENTS.md — 光明顶 5v5 对战 · 仓库入口

本仓是 5v5 对战模拟器；日常协作是共享体检迭代。本文件只做指路，规则真源见下列文件。

- 本地 Agent 总纲：`文件汇总20260730/12 协议与准则/05 IDE协议.md`（配套薄壳、架构铁律、并行协议见同目录 `00 总览.md`）
- 体检专项协议 + 可复制协议块 V3.1：`文件汇总20260730/12 协议与准则/06 体检协议.md`
- 体检跑法手册：`.workbuddy/skills/guangmingding-health-run/SKILL.md`
- 共享任务看板：`tests/_registry/HEALTH_BOARD.md`

体检红线：主代码零触碰（只改 `tests/` 与打包清单），只 `git add` 具体文件，不改阈值/基线/断言，保持看板 ≥3 个 `open`，改完立即 commit + 双推 `gh-ssh` 与 `origin`（gitee）。

## 任务执行节奏（2026-12-25 用户拍板，所有会话必须遵守）

- **先看全貌再做**：接到问题先查清真实范围（相关模块、同类调用点、同模式隐患、体量与分层），不要只挑边缘小文件改两分钟就交差。
- **一次性做完再汇报**：能一次做完的必须一次做完——拆大文件、清同类耦合、补登记、跑门禁、commit、双推全部收口后再汇报；禁止改一小批就停手问「下一步要不要做」。
- **该快快、该慢慢**：小修小补可以快；结构性重构、全仓普查、架构评审必须花足够时间深入分析并覆盖完整范围，不能为了快只蹭边角。
- **「继续 / 全做 / 按照分析处理」= 连续执行授权**：用户说这些时视为授权把已分析出的剩余项全部做完，不得再反问确认或分小批等催。
- **真正的阻塞才停**：只有信息缺失到无法判断、用户口径互相冲突、权限/外部依赖不可用时才停手提问，一次问清；不得拿「风险高 / 闭包共享 / 预计人天」当留尾理由。
- **如实汇报**：报清实际改了什么、门禁结果、推送状态；有真实未完成项必须列明；没做完不许说做完，也不许虚报耗时。
- **冲突处理**：本段与仓库内旧版「只按清单停手 / 不做验证」等协议冲突时，以用户当前任务指令和本段为准；本段同样适用于架构评审与体检迭代。

硬门禁（所有会话必须执行）：任何改动（尤其拆文件/移变量/删定义/改 import 后）提交前必须让 `node tests/undef-import-audit.mjs` 为绿（覆盖跨模块漏 import + 模块级 `_` 局部量跨文件漏传，约 0.5s；已挂 pre-commit、CI push 硬门禁与 `run-all` OBSERVES/hard）。该审计红了不得提交、不得推送、不得用 `--no-verify` 绕过；`node --check` 绿灯不代表运行期不炸。提交前同时过 ESM 语法/模块链接门禁 `.githooks/esm-syntax-check.mjs`（pre-commit 查 staged 改动 + `--link` 主代码 7 目录；CI 全量 `git ls-files '*.js' '*.mjs'` + `--link`，覆盖拆文件漏 export、导入不存在的导出名、导入目标缺失），语法/链接错同样不得提交/推送。

English: This is the 光明顶 5v5 repo. For the shared health-check workflow, read `06 体检协议.md` (includes the copy-paste agent protocol), `.workbuddy/skills/guangmingding-health-run/SKILL.md`, and `tests/_registry/HEALTH_BOARD.md`.
