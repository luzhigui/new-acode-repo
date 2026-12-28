# tests/_archive/ — 一次性审计归档（线 C 三层分层之 audit 层）

本目录存放**已结案的一次性取证 / 审计探针**：结论已写进文档或看板，脚本只作证据留档。

- **不进 run-all**（不在 CHECKS / OBSERVES / gateSet），**不进打包清单**，**不参与退码**。
- `tests/orphan-selftest-sweep.mjs` 的 `classify()` 对 `tests/_archive/` 前缀判 `archived`（免跑但点名，不静默跳过）。
- `tests/_registry/HEALTH_TIERS.json` · `layers.audit` 为唯一口径真源；归档动作同步登记在 `retired` 数组。
- 需要复跑某件：在仓库根执行 `node tests/_archive/<文件名>.mjs`（内部相对导入已按 `tests/_archive/` 层级修好）。

## 2026-12-28 归档（原 `forensic:true` 常驻 run-all OBSERVES 的 5 件）

由头：看板 #477（`claw-hit-shield-split` 反向棘轮锚点过期判红）+ 线 C「一次性审计跑完归档，不进常驻清单」。
`run-all.mjs` 同步退役 `--forensic` 开关与 `forensic:true` 过滤口径（V1.86.0）；`tools/8007-ai-pack-config.js` 移出 5 条打包路径（V6.2.24）；`tests/9004static-scan.js` 的 `SCAN_FILES` 移出 1 条（V1.9.10）；`tests/signal-channel-guard.mjs` 的 SCANNERS 名单移出 3 条（V1.3.0）。

| 文件 | 立件由头 / 查什么 | 结案结论（留档口径） |
|---|---|---|
| `xinhun-death-targeted-case.mjs` | `XIN_HUN_DEATH`（宋青书·新婚致死）定向最小触发用例 | 该发射点属**条件稀有，不是死代码**；定向通道可打出 fact。另含 `isDead` 死字段对撞（血量已扣到 ≤0 却报未死）。fact 采集走公共件 `_lib/fact-collect.mjs`（顶层 + entries + phantomFact）。默认写 `tests/.mut/` 运行快照，只有 `--write-baseline` 才动 `tests/baselines/xinhun-death-case.json` |
| `spider-dead-target-case.mjs` | `SPIDER_DEAD_TARGET`（蛛袭时目标已死 · 收尾帧竞态）定向取证 | 先证「发射点被走到」（进入落地蛛袭目标池的次数可数），再看发没发：**338 进池 / 0 命中** ⇒ 可达但稀有，**非死代码**；不许拿「自然流零命中」当死代码结论 |
| `phantom-confuse-brother-case.mjs` | `PHANTOM_CONFUSE` 的「小昭·兄」分支定向取证 | `PHANTOM_CONFUSE` 有**两个**发射点（成昆那条 + 小昭·兄永久惑心那条，fact 带 `deceiverIsSpider`）；兄分支走 `forceXiaoZhao='brother'` 通道，**不需要 `forceChengKun`** ⇒ 不能按死代码核销 |
| `xiaozhao-horse-carry-case.mjs` | `xiaoZhaoHorse` / `xiaoZhaoCarryApply` 两条定向取证 | 两个发射点都在 `modules/323-elite-mingjiao-xiaozhao-brother.js`（读兄自己的 `_permanentBuffs` 永久表）；**不需要小昭·妹在队**，`forceXiaoZhao='brother'` 通道直接适用 |
| `claw-hit-shield-split.mjs` | 九阴白骨爪「护盾抵挡」三值同源（fact = 账本 = 实际掉血） | 当时定性：上游只改结算与账本、未同步 fact ⇒ 三值不同源；后续结算已迁 `core/225-damage-settlement.js`（本件反向棘轮锚点 `RE_SHIELD_ABSORB` 在 `core/217` 数 0 处 ⇒ 看板 #477），护盾抵挡回归现由 `tests/health-rules/` 的 9150/9185 规则覆盖；本件随批归档，不再判红 |

> 归档件不改判据、不改阈值、不重录基线；文件内 `VER` 常量路径已改写为 `tests/_archive/…`（`ver-drift` 断言⑦ 要求 VER 路径 == 实际路径）。
> 只归档了脚本，**没有删**：结论已在这张表与看板里，复跑随时可用。

## 2026-12-28 加一退一归档（两条只读普查）
：V1.87.1 并行新增两条 Bug 回放 OBSERVES 未同步退役，OBSERVES 97/95 超编；按「加一退一」把两份已完成普查结论的只读报表归档，抵补 2 格使总量回到 95。

| 文件 | 原登记 | 结案口径 |
|---|---|---|
| `source-anchor-census.mjs` | #435/#441 源码文本锚点只读普查 | 已摸清 tests/ 对主代码 file:line / 旧编号 / 易变源码文本 needle 的依赖面；后续新增锚点由仍常驻 OBSERVES 的 health-rule-anchor-census.mjs 盯守。复跑：`node tests/_archive/source-anchor-census.mjs` |
| `health-rule-type-census.mjs` | #438 体检规则判定类型只读普查 | 已给出 health-rules 与 run-all 条目的运行时/静态/元守卫/覆盖率分桶基线。复跑：`node tests/_archive/health-rule-type-census.mjs` |
