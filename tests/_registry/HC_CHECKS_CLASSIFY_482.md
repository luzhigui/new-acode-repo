# 非门禁 CHECKS 32 项归类表（看板 #482 · HEALTH_TIERS 线 C）

> 口径：实测 `node tests/health-tier-budget.mjs` → `硬门禁 15/15 达标`、`CHECKS 里非门禁（只显形不拦）：32`、`观测层 OBSERVES：96`、`审计候选 0`。
> `tests/_registry/HEALTH_TIERS.json` V1.2.0 `retired`（2026-12-27）已把「CHECKS 数组里每一项都计退码」退役：`run-all` 只按 `gateSet` 计退码，白名单外 CHECKS 项打 `⚠ 非门禁`、照跑照显形但不拦 push。
> 因此下表**不改变 gateSet 与退码面**，只回答「这 32 项在挂载位置上该归哪一层」；凡涉及实际挪动 CHECKS/OBSERVES 数组的均标 **待确认**，本轮仅出归类与影响面，不动 `tests/run-all.mjs`（工作树带他人 WIP）与 `HEALTH_TIERS.json`（带他人 WIP）。

## 归类口径（线 C 三档）
- **迁 OBSERVES（建议，待确认）**：回放/大样本/普查/环境依赖型，耗时长或易受并行 WIP 与样本窗口影响；已不拦 push，挂在 OBSERVES 更贴合「观测层出报表不拦 push」，且能去掉 `⚠ 非门禁` 噪声。
- **保留 CHECKS（理由）**：确定性静态/离线自检，耗时低、咬牙明确、判据根地位清晰；留在 CHECKS 显形带便于人工扫红，不增加 gateSet 退码。
- **一次性审计归档候选（待确认）**：单机制一次性对账已完成、结论可写文档、回归由现行通用规则覆盖；归档须同步移出打包清单/静态扫描/信号通道名单（参照 #478 五件归档流程），不得直接删文件。

## 逐条归类（32 项）

| # | script | 名称 | 归类 | 依据 | 影响面 / 备注 |
|---|---|---|---|---|---|
| 1 | `tests/9004static-scan.js` | 静态扫描(import/枚举) | 保留 CHECKS | 纯静态、单次 455 文件/77 类 issue，判据根；并行环境噪声只显形不拦 | 低耗时；改挂载会丢「静态快检」主入口显形 |
| 2 | `node_modules/typescript/bin/tsc` | TypeScript静态类型检查(tsc) | 迁 OBSERVES（待确认） | 外部依赖 `typescript` 未在依赖清单稳定存在，实测常因 `Cannot find module` 报环境红（#464 已补归因），不是机器事实判据 | 去掉环境缺件在 CHECKS 段的显形红噪声；需确认是否保留 `--noEmit` 到 OBSERVES |
| 3 | `tests/main-number-guard.mjs` | 主代码编号守门 | 保留 CHECKS | 确定性文件编号唯一性，#414 类主代码重编号风险的主防线 | 低耗时；判据根 |
| 4 | `tests/comment-ref-scan.mjs` | 主代码陈旧引用扫描 | 保留 CHECKS | 确定性陈旧编号引用扫描，存量冻结基线内 | 低耗时；纯注释类依 V3.3 不新立 open，但守门仍应显形 |
| 5 | `tests/forced-case-reset-selftest.mjs` | 强制开关复位形态自检 | 保留 CHECKS | 离线确定性自检，防强制开关污染后续场次（#26/#407 同族） | 低耗时；判据根 |
| 6 | `tests/contract-consistency.mjs` | 静态契约一致性(门槛/翻译器) | 保留 CHECKS | 静态契约一致性，#412 已补兼容转口跟随，确定性 | 低耗时；防契约文本与实现分叉 |
| 7 | `tests/hit-shapes-consistency.mjs` | 蓄意轰拳数值口径对账 | 一次性审计归档候选（待确认） | 单机制（蓄意轰拳）数值口径一次性对账，结论已收敛；与 15 项 gateSet 无重叠 | 归档可省 CHECKS 一行；须先确认该数值口径是否已有常驻规则覆盖，否则保留 |
| 8 | `tests/ver-bump-selftest.mjs` | 版本号遗忘抬升绊线 | 保留 CHECKS | 确定性版本日志↔`VER` 绊线，当前实测 5 处漂移中 4 条属他会话 WIP（#484 范围） | 低耗时；版本维护纪律主防线 |
| 9 | `tests/rules-replay.mjs` | 规则回放(20seed×7关) | 迁 OBSERVES（待确认） | 引擎回放型，样本窗口敏感；`rules-replay` 已在 `HEALTH_TIERS.deferred` 登记「fuzz-invariants」，回放族另有 `worktree-guard` 脏树守卫 | 耗时占比高；挪 OBSERVES 不改结论可见性（仍出报表） |
| 10 | `tests/stat-decl-vs-actual-check.mjs` | 账本对照(声明vs实际) | 迁 OBSERVES（待确认） | 回放账本对照，对样本场次/阵容敏感（#11/#18/#21/#23 均为单场次取证），非全量机器事实 | 降低样本覆盖不足带来的显形红；真契约回归由 gateSet 中的账本/契约守门覆盖 |
| 11 | `tests/silent-relocate-judge-selftest.mjs` | 静默位移判据自检(离线断言) | 保留 CHECKS | 离线合成断言、确定性、零引擎依赖 | 低耗时；守「静默位移」假绿家族 |
| 12 | `tests/wei-leech-quota-selftest.mjs` | 韦一笑吸血额度判据自检(离线断言) | 保留 CHECKS | 离线合成断言，确定性 | 低耗时；单机制判据根 |
| 13 | `tests/hex-active-heal-dmg-selftest.mjs` | 圣火令主动数值与斩杀落账自检(离线断言) | 保留 CHECKS | 离线合成断言，确定性 | 低耗时；单机制判据根 |
| 14 | `tests/heal-settlement-hp-selftest.mjs` | 治疗吸血结算HP对账自检(离线断言) | 保留 CHECKS | 离线合成断言，确定性 | 低耗时；结算口径判据根 |
| 15 | `tests/dead-field-constprop-selftest.mjs` | 死字段静态常量传播判据自检(离线断言) | 保留 CHECKS | 离线合成断言，确定性 | 低耗时；防静态常量传播假绿 |
| 16 | `tests/meteor-growth-render-selftest.mjs` | 流星成长渲染判据自检(离线断言) | 保留 CHECKS | 离线合成断言，确定性 | 低耗时；渲染侧判据根 |
| 17 | `tests/contract-guard-selftest.mjs` | 对照器守卫自检(离线断言) | 保留 CHECKS | 离线合成断言，确定性（#21/#23 闭环证据 10/10） | 低耗时；对照器自身可信度根 |
| 18 | `tests/contract-binding-drift-selftest.mjs` | 契约绑定键漂移自检(离线断言) | 保留 CHECKS | 离线合成断言，确定性 | 低耗时；防键漂移假绿 |
| 19 | `tests/rule-binding-drift-selftest.mjs` | 规则绑定键漂移自检(离线断言) | 保留 CHECKS | 离线合成断言，确定性（§6.6 判据键文案跟随案例） | 低耗时；规则绑定根 |
| 20 | `tests/rule-idle-selftest.mjs` | 规则恒空转自检(离线断言) | 保留 CHECKS | 离线断言 + 脏树守卫，确定性 | 低耗时；§3 覆盖口径主防线 |
| 21 | `tests/rule-branch-idle-selftest.mjs` | 判据分支级空转自检(离线断言) | 保留 CHECKS | 离线断言，确定性 | 低耗时；分支级假绿防线 |
| 22 | `tests/rule-teeth-evidence-selftest.mjs` | 牙口证据链对账(离线断言) | 保留 CHECKS | 离线断言，确定性 | 低耗时；牙口证据链根 |
| 23 | `tests/xiaozhao-brother-leech-case.mjs` | 蝶血分支定向用例(妹永久嗜血) | 迁 OBSERVES（待确认） | `tier:'heavy'` 定向回放用例，单机制单分支，样本窗口固定 | 省 CHECKS 重放时长；仍可在 OBSERVES 出取证 |
| 24 | `tests/ver-drift-selftest.mjs` | 版本常量漂移自检(离线断言) | 保留 CHECKS | 离线确定性，当前红项为并行 WIP 环境噪声，非判据坏 | 低耗时；与 #8 形成双向版本纪律 |
| 25 | `tests/isdead-fix-guard.mjs` | isDead修复回归护栏(蛛袭/寒毒) | 保留 CHECKS | `tier:'heavy'` 但属真 bug 修复回归护栏（#474/#475 同族），防已修缺陷回归 | 耗时较高但属回归根；若需省预算可改 OBSERVES + hard，标待确认 |
| 26 | `tests/fact-emission-census.mjs` | fact 发射普查(契约腐烂守门) | 迁 OBSERVES（待确认） | 普查型读数，非二值判据；与 gateSet 中 `fact-render-audit` 互补 | 降 CHECKS 噪声；普查结果仍出报表 |
| 27 | `tests/fuzz-invariants.mjs` | 大样本fuzz(300seed×7关) | 迁 OBSERVES（待确认） | `tier:'heavy'` 大样本回放，已在 `HEALTH_TIERS.deferred` 明确列 deferred（`rules-replay / fuzz-invariants`） | 耗时最大项之一；与 deferred 现状一致，标待确认 |
| 28 | `tests/translate-golden.mjs` | 翻译层golden对照 | 一次性审计归档候选（待确认） | `tier:'heavy'` golden 对照，基线型快照比对；若翻译层已稳定可归档结论 | 归档前须确认 golden 基线仍需防回归；否则退而迁 OBSERVES |
| 29 | `tests/d12-selfcheck-case.mjs` | D12规则自检与假绿域(295/296) | 保留 CHECKS | #24 已判定「确定性自检 ⇒ CHECKS」，带 13 夹具精确集合与 acorn 守卫真反向样本 | 低耗时；D12 判据根，不动 |
| 30 | `tests/d12v2-scan-case.mjs` | D12扫描器定向用例(13夹具+acorn守卫) | 保留 CHECKS | 同 #29，#24 已定档 CHECKS | 依赖 `acorn`（`package.json` 已显式声明，#25）；不动 |
| 31 | `tests/buff-ttl-contract.mjs` | 妹继承资格×整局时长轴对账 | 一次性审计归档候选（待确认） | 单机制（妹继承资格）整局时长轴一次性对账，结论已收敛 | 归档须先确认无现行规则覆盖该时长轴，否则保留 |
| 32 | `tests/old-code-ref-guard.mjs` | 主代码注释旧短编号守门 | 保留 CHECKS | 确定性旧短编号引用守门；V3.3 规定纯注释不新立 open，但批量守卫仍可常驻显形 | 低耗时；与 #4 互补（短编号 vs 全编号） |

## 汇总与影响面
- **保留 CHECKS：23 项**（#1、#3–#6、#8、#11–#22、#24、#25、#29、#30、#32）——均为确定性静态/离线断言或真回归护栏，低耗时、咬牙明确。
- **建议迁 OBSERVES（待确认）：6 项**（#2 tsc、#9 rules-replay、#10 stat-decl、#23 xiaozhao-brother-leech、#26 fact-emission-census、#27 fuzz-invariants；#25 为可选备选未计入）——其中 #27 与 `HEALTH_TIERS.deferred` 现状一致，#2 可去掉环境缺件显形红噪声。
- **一次性审计归档候选（待确认）：3 项**（#7 hit-shapes-consistency、#28 translate-golden、#31 buff-ttl-contract）——须逐项确认现行规则是否已覆盖回归面，再按 #478 流程归档，不得直接删除。
- **退码面影响：0**。22/7/3 三档都在 `gateSet` 之外，迁 OBSERVES 或归档均不改 `run-all` 的 `gateFailed` 判定与 push 门禁；若真要挪挂载，须另开任务并实测改前/改后 CHECKS 分母、红项名字集合与耗时（本轮 `tests/run-all.mjs` 带他人 WIP，未改）。
- **耗时数字口径**：本表按执行形态（静态 / 离线合成 / 回放 / heavy / 外部依赖）分类，未编造秒数；实际节省需干净树 `run-all` 分项计时取证。
