// V1.87.1 | 2026-12-28 Bug 证据链/回归守门配套：OBSERVES 增挂「Bug证据链切片自检」tests/bug-evidence-selftest.mjs +「Bug定向回放覆盖」tests/bug-targeted-replay.mjs（只读离线/定向回放，不进 CHECKS，不改退码口径/判据/阈值/基线）。
// V1.87.0 | 2026-12-28 线C 收尾：默认档收口为「只跑硬门禁层」——不带参数只跑 gateSet 白名单（15 项，HEALTH_TIERS.json 唯一真源），不再默认跑全量；全量走 --full（CHECKS 38 + OBSERVES 95，可叠 --quick 跳 heavy）；观测层合并报表走 --observe（非门禁观测层跑完合成一张表，只读不拦 push EXIT=0）。判据/阈值/基线/退码口径（gateFailed）零改，run-all-integrity-selftest 7 条不变量锚点原样保留。
// V1.86.0 | 2026-12-28 线C 一次性审计归档：5 件 forensic 探针（xinhun-death-targeted-case / spider-dead-target-case / phantom-confuse-brother-case / xiaozhao-horse-carry-case / claw-hit-shield-split）迁入 tests/_archive/，run-all 的 5 条 OBSERVES 登记 + --forensic 开关一并退役；OBSERVES 直接全跑，CHECKS 分母/退码口径/判据/阈值/基线零改。
// V1.85.3 | 2026-12-27 看板 #470/#471：OBSERVES 增挂「体检三层分层预算(只读)」tests/health-tier-budget.mjs（读 CHECKS/OBSERVES + HEALTH_TIERS.json 归属表，出 gate≤15 迁移清单/观测/审计候选；不判红不拦 push）；按指导文件取消看板 open≥3 下限，board-state-count-guard V1.1.0 降为解析报表（不可解析才红），CHECKS 项名同步；判据/阈值/基线零改。
// V1.85.2 | 2026-12-26 看板 #462：OBSERVES 增挂 health-rules 静态锚点只读普查 tests/health-rule-anchor-census.mjs（只报不判红、不进 CHECKS、不改退码口径；判据/阈值/基线零改）。
// V1.85.1 | 2026-12-26 看板 #460：观察项（OBSERVES）非零汇总后逐项调用 health-red-attribution 纯分类器打印只读五类归因（不改 OBSERVES 退码/CHECKS 分母/判定/阈值/基线/既有输出顺序）。
// V1.85.0 | 2026-12-26 看板 #456/#457：失败摘要后对 CHECKS 红项关键输出调用 health-red-attribution 纯分类器打印只读五类归因（不改 CHECKS 分母/判定/退码/既有输出顺序）；OBSERVES 增挂覆盖率语义行为探针 tests/coverage-semantics-behavior-probe.mjs（hard:true，不进 CHECKS、不改退码；判据/阈值/基线零改）。
// V1.84.1 | 2026-12-26 能量机制后续优化：OBSERVES 增挂「能量机制回归自证」tests/energy-ult-case.mjs（22/22 PASS；覆盖回能差分审计 / 五专属+四通用奥义 / 满能待发 / 奥义醒目渲染 / --no-energy 开关，只加观察项、不改 CHECKS 分母与退码口径）。
// V1.84.0 | 2026-12-26 看板 #449：OBSERVES 增挂「体检红项归因分类器自检」tests/health-red-attribution.mjs --selftest（7/7 PASS，只读不判红、不进 CHECKS、不改退码口径；判据/阈值/基线零改）。
// V1.83.2 | 2026-12-25 看板 #444：OBSERVES 增挂两条只读普查——源码文本锚点普查 tests/source-anchor-census.mjs 与体检规则判定类型普查 tests/health-rule-type-census.mjs（均只报不判红、不进 CHECKS、不改退码口径；判据/阈值/基线零改）。
// V1.83.1 | 2026-12-25 看板 #432：注释回源——core/210:142 旧行号改指当前 `core/227-battle-round-prep.js:149` 的 `eventBus.clearAll()`（V1.3.3 协议锚点纪律）；不改检查项/阈值/断言。
// V1.83.0 | 2026-12-25 看板 #417：OBSERVES 增挂「注册面6条硬判据自测(静态)」tests/registry-audit.mjs --selftest（修 R03 契约真源与 R08/R03 锚点后 6/6 造红全过、1.4s、基线 0 硬违规 ⇒ OBSERVES + hard:true；不改 CHECKS 分母/退码口径，判据/阈值/基线零改）。
// V1.82.0 | 2026-12-25 看板 #399：OBSERVES 增挂「写死读数断言普查(只读)」tests/snapshot-readout-census.mjs V1.0.0（#211 写死读数普查仪，扫 tests/*-case.mjs 写死读数断言行 32 条，只读不判红；--selftest 6/6、主跑 0.1s ⇒ 挂 OBSERVES + hard:true；不改 CHECKS 分母/退码口径，判据/阈值/基线零改）。
// V1.81.1 | 2026-12-25 看板 #396：挂「未定义标识符/漏import审计(静态)」tests/undef-import-audit.mjs V2.0.0 → OBSERVES + hard:true（词法掩码单遍扫 214 文件 0.48s，实跑 EXIT=0：跨模块漏 import + 模块级 `_` 局部量跨文件漏传 0 处；不改 CHECKS 分母/退码口径，判据/阈值/基线零改）。
// V1.81.0 | 2026-12-25 看板 #393：挂「B2 窗口归属只读归类(静态)」tests/fact-triage-b2-window-owner-393-case.mjs → OBSERVES + hard:true（纯静态只读 8s，实跑 EXIT=0：7 条牙通过，真树 B2 21 条逐条分桶；不打 --enforce、不改 B 计数/阈值/基线/退码口径）。
// V1.80.9 | 2026-12-25 看板 #392：挂「加成词条来源闭环(静态)」tests/mod-source-closure.mjs → OBSERVES + hard:true（纯静态 0.1s，实跑 EXIT=0：177 文件 / addMod 167 处全齐备）；不改 CHECKS 分母/退码口径，判据/阈值/基线零改。
// V1.80.8 | 2026-12-24 #387：补回 06c6bbe0 误删的 386 case OBSERVES 挂载（读数随 main 树重录）；不改 CHECKS 分母/退码，判据/阈值/基线零改。
// V1.80.6 | 2026-12-22：工具对账自检扩到 8028+8029（登记表/抽卡池两类），entry 改名，不改 CHECKS 分母/退码。
// V1.80.5 | 2026-12-22：挂「抽卡池对账工具自检」tests/pool-reconcile-check.mjs（每轮跑 tools/8029 并断言 11/11）→ OBSERVES + hard:true；不改 CHECKS 分母/退码口径。
// V1.80.4 | 2026-12-22 #334：挂「死字段静态常量传播判据自检」tests/dead-field-constprop-selftest.mjs（V1.0.0，新算法：枚举/局部 const 静态传播 + 注释清洗 + A1/A2/A3/B1/B2/C 分级，合成 20 条正反自证）→ CHECKS（纯静态/确定性，无 tier）；既有 triageOne 判据/阈值/基线零改。
// V1.80.3 | 2026-12-22 看板 #330：挂「元数据四方逐导出对账」tests/health-meta-reconcile.mjs（V2.0.0，自证+实树）→ OBSERVES + hard:true（确定型守门，开红与否待拍板），不改 CHECKS 分母/退码口径；判据/阈值/基线零改。
// V1.80.2 | 2026-12-21 #254：挂「治疗吸血结算 HP 对账判据自检」tests/heal-settlement-hp-selftest.mjs（离线 18 条）→ CHECKS（纯静态/确定性，无 tier）；判据/阈值/基线零改。
// V1.80.1 | 2026-12-21 #251：挂「圣火令主动数值与斩杀落账判据自检」tests/hex-active-heal-dmg-selftest.mjs（离线定向注入 22 条）→ CHECKS（纯静态/确定性，无 tier）；判据/阈值/基线零改。
// V1.80.0 | 2026-12-19 新主线：挂「TypeScript 静态类型检查」tsc --noEmit（tsconfig include 白名单：枚举/FACT/CONFIG/Unit/MechanicDecl 五面 JSDoc）→ CHECKS（CHECKS 34→35，--quick 跑批分母 30→31）；
//   纯静态只读、确定性 ⇒ 计入退码；补 9004static-scan 的枚举成员引用/共享符号导入静态盲区。既有红项集合与判定行不动。
// V1.79.0 | 2026-12-19 挂「主代码注释旧短编号守门」tests/old-code-ref-guard.mjs V1.0.0 → CHECKS（CHECKS 33→34，--quick 跑批分母 29→30）。
//   由头：注释里 core/modules 老短编号已全量清账（279 处，68 文件）；本件只扫注释（跳过字符串/模板串/正则），命中即红，
//   迁移说明白名单（同注释带「迁/搬/原」）计豁免不判红；纯静态只读、基线 0、确定性 ⇒ 计入退码。既有红项集合与判定行不动。
// V1.78.0 | 2026-12-16 第195轮（看板 #201）：妹继承资格×整局时长轴两轴契约落地——判据①收窄（A′）：
//   tests/buff-ttl-contract.mjs V1.1.0（7 条假阳转绿，7 红→0 红、该脚本退码 1→0）挂 CHECKS（CHECKS 32→33，--quick 跑批分母 28→29）；
//   tests/buff-inherit-eligibility-case.mjs V1.1.0（两轴分档 4/7/16/12 + 三条真牙各自可独立变红）挂 OBSERVES+hard。
//   两轴：permanent:true = 整局时长轴（remaining=MAX_ROUND）；XIAO_ZHAO_PERMANENT_BUFFS = 妹继承资格轴（账本 remaining=Infinity）。
//   旧判据拿「整局生效」去要求「妹继承资格」⇒ 7 条假阳（英雄专属被动型海克斯，妹继承无语义）。既有红项集合与判定行不动。
// V1.77.0 | 2026-12-16 第202轮：体检做减法 —— 5 个一次性取证探针打 forensic:true，默认跑批跳过（--forensic 才单独跑，清单/分母/退码口径不变）；挂「B类精英相位表可校验模板」tests/elite-fsm-template-guard.mjs 到 OBSERVES+hard
// V1.76.0 | 2026-12-16 看板(夜间370-373融合)：挂 4 个观察桶 case 到 OBSERVES+hard + 同步 VER(V1.72→V1.76 修漂移)
// V1.75.0 | 2026-12-15 看板 #194：挂挂载决策普查 + 5 条此前从未跑过的守门（钩子顺序/回合顺序/商店真值/渲染骨架/hit迁移提醒）到 OBSERVES
// V1.74.0 | 2026-12-15 看板 #193：挂「一键报告人话翻译覆盖率普查」meaning-coverage-census.mjs 到 OBSERVES+hard
// V1.73.0 | 2026-12-15 看板 #192：挂「规则号段/归属双向对账」domain-ownership-census.mjs 到 OBSERVES+hard
// V1.72.0 | 2026-12-15 看板 #191：挂「文案/版本登记与实物漂移普查」doc-drift-census.mjs 到 OBSERVES+hard
//   （查头注版本/域数/规则数注记 vs 实物，只报不判红、不改分母；本行置顶即修「首行非最新」漂移）
// V1.69.0 | 2026-12-14 第153轮（看板 #184）：挂「读参漂移守卫·抽取器自证」tests/param-read-guard.mjs --selftest
// V1.71.0 | 2026-12-15 看板 #190：挂「顶层台词池键普查」taunt-key-audit.mjs 到 OBSERVES+hard
//   （45 键逐键分角色直键/·别名/职业池/引擎特殊键，只报不判红、不改分母；真树 0 孤儿）
// V1.70.0 | 2026-12-14 第366轮（看板 #177）：挂「具名精英登记点普查」tests/elite-onboard-checklist-guard.mjs 到 OBSERVES+hard
//   （只报不判红、不进 --enforce、不改 CHECKS 分母；按名字直接包含避免中文分词假阳，basename 判断兼容 Windows 反斜杠）。
//   到 OBSERVES+hard。起因：该脚本自第 146 轮起被记「红了却不在跑批清单里，红了多久无人知晓」，
//   至今仍只在人手动敲时才跑；先把它的抽取器夹具（3 正 3 负，旧扫描器实测 4/6 FAIL 有牙）纳入日常跑批，
//   脚本本身的漂移结论暂不判红（涉及 tools/8025 表同步，见看板 #186）。不改 CHECKS 分母/退码。
// V1.67.0 | 2026-12-14 第362轮：挂夜间360/361 两个观察桶分档自证到 OBSERVES+hard（不改 CHECKS 分母/退码）。
// V1.68.0 | 2026-12-14 第365轮：挂「共享布尔标志位撤销越界结构普查」到 OBSERVES+hard——把夜间362/363/364
//   三轮一次性探针反复量的多来源共写结构沉淀成常驻静态普查（只报不判红、不进 --enforce、不改 CHECKS 分母/退码）。
// V1.65.0 | 2026-12-12：挂「MECHANIC_META 覆盖守门」tests/mechanic-meta-coverage.mjs（新建 V1.0.0）。
//   由头：infra/106 刚加 MECHANIC_META（先填 5 条，其余未铺）——枚举值与契约档案之间没有任何机器断言在守，
//   「加了新机制类型却忘了补档案」不会红。本件纯静态读 infra/106，比 MECHANIC_TYPES 键集 vs MECHANIC_META 键集，
//   缺档差集减去基线（tests/mechanic-meta-baseline.json，冻结当前 31 条已知缺档）仍非空 ⇒ exit 1。
//   基线是棘轮：--update-baseline 首次建档、之后只许收缩不许把新缺档洗进基线。
//   --selfcheck 7 条正负牙（全缺红 / 全建绿 / 基线豁免绿 / 基线外新增红 / 注释掉的档案不算数 / 基线陈旧显形）。
//   确定性 PASS/FAIL ⇒ 挂 CHECKS，计入分母与退码口径；纯 tests/ 只读主代码，不碰主代码。
// V1.64.6 | 2026-12-04 第96轮 #144：修回归——pickKeyLine 两处结论正则补回 ⛔，与 orphan-selftest-sweep.mjs 逐字一致（orphan V1.3.1 日志证明 run-all V1.63.0 曾同步过，V1.63.1 回滚时带回旧版）；output-label-coupling-guard 段二该条转绿。只改挑证据行，退码/判据/CHECKS分母不动。
// V1.64.5 | 2026-12-04 第93轮 #137续：修并发池输出交错——原「先 write 预告无换行、后 log 结论」在 --jobs>1
//          下多 worker 行粘连 ⇒ A 的预告配 B 的结论（实测覆盖率语义自检显示了别项的输出）。改一次 log 整行原子输出。
//          纯呈现：done Map 归属/退码口径/汇总表一律不变；one-click 解析的是汇总表 key line，不受影响。
// V1.64.4 | 2026-12-04 第93轮 #137：挂 coverage 两类❌语义自证到 OBSERVES（--selfcheck 早退，不建树）。
//          挂载由翻译自检守卫钉住；不改 CHECKS 分母/退码口径。
// V1.64.3 | 2026-12-04 第92轮 #136：挂 one-click 的 selfcheck 到 OBSERVES——此前它全仓零调用，
//          只有脚本自己测自己、体检通道从不触发（#129 同款）。--selfcheck 早退不建树；挂载由翻译自检里的守卫钉住。
//          不改 CHECKS 分母、不改退码口径。
// V1.64.1 | 2026-12-02 第80轮 #121：挂两本账口径自检到 OBSERVES（无产物退2不可判，有产物只读汇总）。
// V1.64.0 | 2026-12-01 第76轮 #118：收尾加仓库内临时产物残留扫描（只读显形，不改退码/判据）。
//   背景：第73轮我把 _tmp_wt115.log 落在仓库内没删，让两个守门假脏树拒答。
// V1.63.1 | 2026-11-29 第66轮：回滚 #97（V1.63.0 的 undecidable 改造空转）——#104 端到端证实：变异锚点绊线挂在 OBSERVES（只显形不计 failed），其退码2本就不算 CHECKS 红；#97 的 verdictOf 只在 CHECKS 分支生效，而 CHECKS 无任何条目声明 undecidable，故整段空转。恢复 V1.62.0 逻辑，仅留 VER 抬升与日志痕迹。
// V1.62.0 | 2026-11-24 第50轮（#82）：挂「上游落地预演」到 OBSERVES（默认 quick 档约7秒，纯取证不改退码/CHECKS分母）。
//   夜间版此挂法在脏树上报 exit=3「不做预演对比」——OBSERVES 口径只显形不计退码，符合预期。
// V1.61.0 | 2026-11-18 第41轮：挂「看板 open 计数守门」tests/board-state-count-guard.mjs（新建 V1.0.0）。
//   由头（#39 验收落地件）：看板有些任务行跨两行写（标题行 + 说明行 + 状态行），按行解析会漏读
//   状态列 ⇒ 「永远 ≥3 个 open」这条纪律无法被机器校验。本件按「取该编号首次出现行的状态列」口径
//   解析看板，open<3 即退码 1（红线守门）。自证正负路径（5/5）：首次出现行口径 / 跨行不误判 /
//   边界 3 绿 / 2 红 / 0 绿不误报。挂 CHECKS 计入分母（确定性事实，非研判灰度）；纯 tests/ 只读看板。
// V1.59.0 | 2026-11-17 第37轮：挂「强制开关复位形态自检」tests/forced-case-reset-selftest.mjs（新建 V1.0.0）。
//   由头（本轮真踩出来的坑）：第37轮把 FORCE_KEYS 从 3 条补到 9 条后，resetForces 沿用
//   「一律设 false」的旧写法 ⇒ 3 个**带值**开关（forceMingUnit/forceSectUnit/forceWeakElite）
//   在 schema 里是 STRING 型，塞 boolean 被 GlobalStore.set 当场拒 ⇒ 消费方
//   stat-decl-vs-actual-check 直接崩（[GlobalStore.schema] key='forceWeakElite' 期望 string，实际 boolean）。
//   ★ 补登记前白名单只有 3 个 boolean 键 ⇒ 这个 bug **根本不显形** ⇒「复位值形态对不对」
//     此前没有任何机器断言在守。本件五条判据（键集双向相等 / 复位值类型合 schema /
//     schema 无漏声明 / 规模闸门 / 反向样本真咬住）把这道闸补上。
//   确定性 PASS/FAIL + exit 0/1 ⇒ 挂 CHECKS（CHECKS 31→32）；纯 tests/ 只读主代码 schema，不碰主代码。
// V1.58.0 | 2026-11-17 迭代：挂「主代码编号守门」tests/main-number-guard.mjs 与
//   「主代码陈旧引用扫描」tests/comment-ref-scan.mjs（两件均新建 V1.0.0）。
//   由头：既有 duplicate-number-guard 只守 tests/health-rules/ 的号，主代码七层撞号无人拦
//   （infra/107 两文件长期同号、靠人肉发现后由并行会话改名才消）；注释里 366 键旧短编号引用
//   （core/10、player/46、render/30…）也不在 123static-scan 射程。两件纯静态、零执行、只读。
//   不拦路：引用侧存量入基线 tests/comment-ref-baseline.json（键=文件::引用、不含行号，行号漂移零噪声），
//   只拦基线外新增；编号侧当前已核对为 0 冲突 ⇒ 只在新增撞号/新增未编号时退码 1。
//   牙：撞号 / 无编号 / 新陈旧引用三路在仓库外 detached worktree 实测均 EXIT=1，干净树两件 EXIT=0。
//   两件均为确定性事实（不是待研判灰度）⇒ 挂 CHECKS，计入分母与退码口径。判据阈值/主代码一字未动。
// V1.57.0 | 2026-11-17：挂「一键报告人话翻译覆盖度自检」tests/one-click-health-translation-selfcheck.mjs。
//   由头（#30）：one-click-health.mjs 用关键词表把红项翻成人话，表人工维护、新增检查项后又会
//   落"其他"而无人察觉。本件静态交叉核对 run-all 条目 vs MEANING keys（按子串匹配，指出会翻成
//   "其他"的条目）+ 动态段真跑一次统计报告"其他"标题数（>0 exit 1）。纯呈现自检，
//   挂 OBSERVES 不改 CHECKS 分母与退码口径；只读 tests/ 不碰主代码。
// V1.56.0 | 2026-11-17 迭代：把 D12 两个定向用例挂进 CHECKS（补漏——此前只在册 6 个 case 文件，这两条常驻闸门漏挂）。
//   tests/d12-selfcheck-case.mjs（295/296 自检假绿域：解析器/棘轮/真仓库普查，合成夹具硬判据）与
//   tests/d12v2-scan-case.mjs（13 夹具精确断言 + acorn 守卫真反向样本 + 2 变异体必须判红）都是确定性自检
//   （PASS/FAIL + exit 0/1，有硬判据）⇒ 按档位规则挂 CHECKS，计入分母与退码口径；不挂 OBSERVES（取证类）
//   是因为它们不是「结论供人工研判」，而是「判错即红」的机器断言。两件均不碰主代码。
// V1.55.0 | 2026-11-16 迭代：挂「转交块交付守门」tests/transfer-block-guard.mjs（新建 V1.0.0）。
//   由头：第14轮报告说「要主代码配合」却一块未交、看板三行写「只写转交块、等授权落地」= 空头支票；
//   skill §4.5 事后立了「说要配合⇒同轮必贴块」，但只是文字纪律，别的会话/软件不读 skill 照样犯。
//   本件把纪律固化成机器约束：只扫看板任务行，冻结存量(0条)进 baseline、只拦新增空头话与基线洗长；
//   自指行(标题含守门)与已交付行豁免；7 组离线自证 + 咬牙测试(注入→红/还原→绿)均通过。
//   挂 OBSERVES + hard:true，不改 CHECKS 分母与退码口径。只读 tests/ 文档，不碰主代码。
// V1.54.0 | 2026-11-13：新增 --jobs N 并发跑（默认 1=顺序，行为不变），各守门脚本独立安全可并行。
// V1.53.1 | 2026-11-12 合流 D12 二轮：挂规则假绿静态扫描
// V1.53.0 | 2026-11-12 迭代：挂「静态入口解耦守门」tests/static-entry-guard.mjs（新建 V1.0.0）。
//   由头：手机端实测「快速静态体检点了卡住」——按钮绑在 initMonitor() 里，而 121 顶层
//   await 160 个规则模块，静态扫描另需 fetch 175 个文件；动态跑 2-7 关只报 1 个问题，
//   但日志里能看出十几处不对 —— 报告只把 issues 当问题数，规则大面积 skip 不显形。
//   本轮把静态体检拆到独立模块 9180static-entry.js（不 import 121）、报告加 coverage 口径，
//   本守门把两条修法固化成机器约束。挂 OBSERVES + hard:true，不改 CHECKS 分母与退码口径。
// V1.50.0 | 2026-11-10 迭代：挂「多会话文件所有权守门」tests/session-scope-guard.mjs（新建 V1.0.0）。
//   多会话并行时最难的不是 AI 能力，而是「公共层由框架会话单写」只是文字约定、没有机器可验；
//   本仓已三次出事（改动被覆盖回退 / 全量入库扫入临时件 / 夜间合并冲突全落公共文件）。
//   所有权表 tests/_registry/session-scope.json 是唯一真值，守门与启动提示词脚本共用，不抄第二份。
//   ★ 未声明 HC_ROLE 时只跑「暂存区不得有 .tmp」通用红线 ⇒ 日常体检不因未设环境变量而变红。
//   挂 OBSERVES + hard: true，不改 CHECKS 分母与退码口径。
// V1.49.0 | 2026-11-09 迭代：挂「转交队列出口守门」tests/transfer-exit-guard.mjs（新建 V1.0.0）。
//   由头：known-transfers.md 实测 169 条表格行 / 31 条已销项 / 138 条待销项、带销项条件 0 条，
//   而 rules-replay 对转交规则不计退码 ⇒ 登记即长期免检。本件冻结存量、只拦基线被当调节阀，
//   新增条目只点名不判红（推广期不制造噪声），6 条纯内存负路径自证。挂 OBSERVES 不改 CHECKS 分母。
// V1.48.0 | 2026-11-09 合入夜间第 195–199 轮：新增两项离线断言（韦一笑吸血额度 / 流星成长渲染）
//   进 CHECKS，清单 63 条全唯一；顺手归位版本漂移——上一版头注已抬 V1.47.0、VER 仍停 V1.46.0
//   （ver-drift / ver-bump 会报红），本次两端同步抬到 V1.48.0。未改任何既有判据、未动 CHECKS 口径。
// V1.47.0 | 2026-11-08 迭代：挂「入口路径强制」tests/entry-path-guard.mjs（新建 V1.0.0）。
//   由头：现有闸门管的是「目录怎么依赖」「版本有没升」「字段有没有登记」，没有一条管
//   「公共出口已提供、代码却绕过它自己手写」。实测骨架铺开率极不均：findAlive 39/50、
//   requireSkillParams 48/65 尚可，pushFact 却只有 1/95、emitHpChange 14/42 —— 可选就等于没有。
//   本件按「规则 × 文件」冻结存量上限（146 处 113+33），只拦新增；14 条自证牙（注释/字符串/
//   entries 容器三路负路径）＋端到端实测（注入 1 处裸写 → EXIT=1 且精确指向新增行；还原 → 0）。
//   配套主代码：emitHpChange 实作从 modules/305 下移 core/214（否则 core 自身 22 处永远够不到，
//   规则会留 79% 活口），305 改转口，行为与 payload 逐字节不变。
//   挂 OBSERVES + hard: true，不改 CHECKS 分母、不改退码口径。
// V1.46.0 | 2026-11-08 迭代：挂「变异指纹换行等价自证」tests/mutation-fp-eol-selftest.mjs（新建 V1.0.0）。
//   配套 mutation-teeth.mjs V2.9.32：指纹生成侧改为逐文件统一 LF、比较侧认 raw/LF/CRLF 三态，
//   顺手修掉 VER 一刀切误报并给陈旧红加 git 归因。自证 23 条牙（双向换行互认、混合换行、
//   真实字节改动/文件增删改名必红），挂 OBSERVES + hard: true，不改 CHECKS 分母。
// V1.45.0 | 2026-11-08 合并轮：挂「夜间成果合入守门」tests/nightly-merge-guard.mjs（新建 V1.0.0）。
//   由头：夜间自动化每天 23/1/3/5/7 点推一轮 Gitee nightly 分支，成果不会自动进白天工作树；
//   今早实测本地 refs 还停 184、远端已有 185–189 五轮实质成果，白天却看不见、还误判「夜里没跑」。
//   新守门四路信号（日志夜间轮 / 合入登记 / 本地 refs / 远端实时）只点名不收口，
//   15 条自证牙（含防自命中）；挂 OBSERVES + hard: true，不改 CHECKS 分母、不改退码口径。
// V1.44.0 | 2026-11-07 迭代（并行接力第一棒）：挂「并行接力漂移守门」tests/relay-drift-guard.mjs（新建 V1.0.0）。
//   用户引入 MiniMax 同为体检方，两边接力改同一套 tests/：下午它提交 5 笔（含 150/151 回血判据、
//   121/122/141/142/148）并留有自己的未提交改动，我上一轮 16 个改动也未提交 ⇒ 两份成果混在
//   同一份工作树，而 25 项体检无一喊「有人改过但没交接」/「合并冲突没解干净」。
//   本守门两面：① 冲突标记残留、git 未解决冲突 → 硬红（确定性缺陷）；
//   ② 列出 tests/ 未提交改动并算一枚「工作树指纹」RELAY-xxxxxxxx → 显形不判红，交下一棒核对，
//      变了就说明有人动过同一批文件，须先对齐再动手。不抄 ver-bump/ver-drift/orphan 任何判据。
//   带 6 条 --selftest 正负路径。挂 OBSERVES + hard: true，不改 CHECKS 分母、不改退码口径。
//   ★ 本轮起工作方式：不直接改主仓，在独立 detached 副本里改完、比对基线 hash 无冲突再灌回。
// V1.43.0 | 2026-11-07 迭代：融合夜间第 180~184 轮成果 + 挂「变异锚点有效性绊线」。
//   ① 融合（只取夜间 tests/ 侧、本地未动过的文件）：9 条规则的报错聚合拆解（136/138/142/143/
//      151/158/159/166/171，夜间第184轮把「一条指纹装 12 种病因」拆成各归各位）、mutation-teeth
//      的 T17 第三次重锚 + T18 收紧锚（夜间第183轮）、体检迭代日志 180~184 轮正文。
//      ★ 不取夜间的「16 个文件各补一行 301 import」点修：本地已收口到 _lib 唯一来源 + 常驻守门，
//        两套修法只保留一套，避免同一处出现两个真相源。
//   ② 白天实跑取证：融合前 `node mutation-teeth.mjs --verify` 报 T17 0 处、EXIT=1（假绿制造机），
//      但 25 项 CHECKS + 全部 OBSERVES 无一跑它 ⇒ 锚点可静默失效若干轮无人喊（夜间潜伏 3 轮）。
//      挂 tests/mutation-anchor-tripwire.mjs（新建 V1.0.0）：每轮 0.1s 调一次 --verify，
//      不抄判据、只摊结论；stdout 零输出/无汇总/汇总 0 条一律判红（防「0 行当列名失配」旧坑）。
//      带 7 条 --selftest 正负路径。挂 OBSERVES + hard: true，不改 CHECKS 分母、不改退码口径。
// V1.42.0 | 2026-11-06 迭代：挂「机制装配收口守门」tests/mechanics-install-selftest.mjs（新建 V1.0.0）。
//   上游 4230eb9a 新增 333/334/335 + content 的 statAbsorb 后，tests/ 下 15 个宿主各自手抄
//   307/308/317/331 四行装配集体漏装 ⇒ 开局抛「未在 core/18 注册」、stdout 全 0 字节，
//   下游消费者解析 0 行（极易被误读成「列名失配、对齐正则就好」）。本轮全部收口到
//   tests/_lib/install-mechanics.mjs（→ 生产唯一总入口 modules/301-reg-mechanics.js），
//   并常驻守门：动态读 301 清单递归扫 tests/、覆盖逐行 import 与字符串表两种形态、
//   真装配验 handler 齐全、待迁移清单自收敛、负路径自证。守门首跑即抓出人工清单漏掉的
//   smoke-headless.mjs（字符串表驱动），已一并收口。
//   ★ 零主代码改动、零既有判据变化；rules-replay.mjs 属他人并行维护，登记待迁移不擅改。
//   挂 OBSERVES + hard: true，不改 CHECKS 分母、不改退码口径。
// V1.41.0 | 2026-11-06 迭代：挂「结论行挑选口径行为守门」tests/pick-key-line-selftest.mjs（新建 V1.0.0）。
//   V1.40.0 的修复只是「调用点多传一个 known-red 参数」，删掉就静默退回红说成绿；
//   线二只比三要素（正则/取行/截断），比不出参数在不在、行为对不对。本守门真身抽两处
//   pickKeyLine 喂合成输出（红 3 样本 / 绿 2 样本）+ 扫调用点实参数 + 负路径自证，
//   正负路径均已实测（删参→报第 462 行、删负向分支→报 4 条、恢复→绿）。
//   挂 OBSERVES + hard: true，不改 CHECKS 分母、不改退码口径。
// V1.40.0 | 2026-11-06 迭代：修 pickKeyLine「把变红的检查显示成通过」。
//   根因：调用方已算出 code（子进程退出码），却没告诉 pickKeyLine，它只取「最后一条命中词行」。
//   真实红脚本常先打 ❌ 明细行、末尾再打统计尾巴（「统计 100 项全过」/「exit=0」/「✅ 子项通过」），
//   而关键词表含 通过/全过/exit ⇒ 末条命中词行反倒是报喜行 ⇒ 夜间只看摘要行时红被说成绿。
//   真身负路径实测：喂「❌ 规则123 致命 + ✅ 子项通过 + exit=0」旧口径挑出「exit=0」。
//   修法：新增可选第二参 failed（=code!==0），为 true 时优先从命中词行里挑负向结论行；
//   绿路径（含一切不传参的旧调用）行为一字不变。★ 只改「显示哪一行」，不动 failed 计数 /
//   process.exit / CHECKS 分母 / 任何判据。两处实现（本件 + orphan-sweep）三要素保持同步，
//   供 output-label-coupling-guard 线二继续对账。
// V1.39.0 | 2026-11-06 迭代：挂「编排器自身完整性守门」tests/run-all-integrity-selftest.mjs（新建 V1.0.0）。
//   盲区（由 11-04/11-05 两晚夜间失败引出）：云端沙箱 /workspace/repo 被回收，任务连着两轮
//   在开头读日志就挂；任务书 11-06 实测「以 GitHub main 为基底只有 9/25、以 nightly/第179轮 为基底 22/25」
//   ⇒ 基底不对时体检会静默跑出一大片红，而整套体检没有任何一条守门检查「编排器自己还完不完整」。
//   本件三面：① 清单→磁盘断链（orphan-sweep 只盯反向）② V1.38.0 观察项显形不腐烂
//   ③ 拍板边界不被越（OBSERVES 段不许自增 failed）。★ 段内不变量必须在 OBSERVES 段内命中：
//   首版在全文里找 `typeof r.status` 被 CHECKS 段顶成假绿，真身负路径当场抓到并修，已固化为自证负路径 F。
//   挂 OBSERVES + hard: true（exit 1 = 体检域确定性缺陷），不改 CHECKS 分母，开红与否仍待拍板。
// V1.38.0 | 2026-11-05 迭代：修 run-all 观察项(OBSERVES)执行段的「假绿」——此前该段只 pickKeyLine
//   一行文字、把 r.status（退出码）整个丢掉，任一项 exit≠0 也统一打 🔎、汇总不点名，
//   等于「看得见但不拦」还看不清：确定型守门（如语法扫描 exit 1）被静默吞成噪声。
//   现补：读退出码 → 非 0 打 ❌ exit=N、收进 observeFails、末尾汇总点名；
//   确定型守门由条目自带 hard: true 声明（不另列名单，防第二份清单漂移），汇总时额外标注「建议升 CHECKS」。
//   ★ 边界：failed / process.exit / CHECKS 分母一律不动 —— 「拦不拦（计不计退码）」是拍板权，
//     本修复只补「看不看得见」，不擅自把观察项升红线、不改既有结论。
// V1.37.0 | 2026-11-05 迭代：挂「体检模块语法扫描守门」tests/health-rules-syntax-sweep.mjs（新建 V1.0.0）。
//   盲区：单个体检文件（尤其 health-rules/ 下 47 条浏览器运行时规则）若写出语法/解析错误，
//   整个 120/121 harness 会加载即崩、47 条规则全灭，而 registration-check 只核对登记不解析内容——
//   此前没有任何自检提前发现。本件 node --check 递归扫 tests/ 下所有 .js/.mjs（排除 .mut），零执行只解析，
//   负路径已实测（故意写坏文件→exit=1 报出）。挂 OBSERVES 不改分母，是否升 CHECKS 开红待拍板。
// V1.36.0 | 2026-11-05 迭代：补齐编排器漏接的三件真·node 自检（手写清单制盲区）。
//   程序化比对 run-all 登记清单(45) vs 磁盘 tests/*.mjs/*.js(54 候选) → 9 个在盘不在册；
//   其中 121/122/124 是浏览器 harness/工具、mutation-teeth 按注释故意单列、param-read-guard
//   历史上故意不接、run-all 自身——这 6 个排除合理；剩 3 个真·node 自检被漏在调度外：
//     · fact-coverage-selftest —— 引擎发射 factType ↔ 体检消费侧交叉覆盖（防新增机制静默瞎）
//     · manifest-fresh-selftest —— manifest.json 指纹新鲜度（防改代码忘跑 manifest-gen）
//     · registry-cross-check —— 三本中央登记簿交叉对账（只报不改）
//   三者 node 直跑均 exit=0（已验证），挂 OBSERVES 而非 CHECKS：不改分母（CHECKS 26 不变），
//   是否升 CHECKS 开红待拍板。本件让这三件守卫自此随体检秒级自动跑，不再靠人记得手动跑。
// V1.35.0 | 2026-11-02 夜间第 177 轮：OBSERVES 挂「强制开关登记漂移守门」
//     tests/force-switch-registry-drift-guard.mjs（新增 V1.0.0）。
//   ★ 立它的由头是同一份清单在 tools 侧已经漂移过三次、每次都靠人读注释时顺手发现：
//     tools/122-param-lab-core.js L47-49 注释自陈「原缺 forceHanLiSa / forceWeakElite /
//     forceSoloWeakElite（116 各补一项时这里没跟着同步）…暂不暴发」⇒ 不炸是因为当前没人走
//     那条通道，不是因为清单对。而 tests 侧这份（FORCE_KEYS）停在 3 条、主代码实读 8 条，
//     第 172 轮收口时就如实列为待办，挂了五轮仍是靠人翻日志才看得见。
//   ★ 四面：① 主代码读取面（剥注释后 GlobalStore.get / localStorage.getItem 双通道归一，8 条）
//     ② 轮盘抑制面 anyForce（6 条）③ tests 登记面 FORCE_KEYS（3 条，import 唯一来源不抄副本）
//     ④ 写入面 ui/701-main-utils.js（7 条，只报不判）。
//   ★ 两个差集只有一条判红：未登记（读而不认，5 条）= 能力缺口，逐条点名 + 棘轮上限 5 只许降；
//     幽灵（认而不读，0 条）= 拿 GlobalStore 当后门、喂进定向场次静默无效，判红。
//   ★ 本件不改 FORCE_KEYS 一个字（补登记=扩能力会改结论，须拍板），不抄第二份剥注释实现。
//     挂观察项不改分母（分母恒 25），理由同前几轮；是否升 CHECKS 开红待拍板。
// V1.34.0 | 2026-11-02 夜间第 176 轮：OBSERVES 挂「变异树新鲜度绊线」
//     tests/mutation-freshness-tripwire.mjs（新增 V1.0.0）。
//   ★ 立它的由头是第 174 轮那条备忘、第 175 轮原样沿用的：「变异树每四轮没跑就没人喊 —— 它是
//     观察项、不进分母、也不进体检调度，只有人记得才会跑。」
//   ★ 病根是 mutation-teeth 的 V2.9.0 新鲜度守卫**只在 --report 时才跑**：不跑变异树 ⇒ 不进那个
//     函数 ⇒ 陈旧结论静静躺着，体检 25 项一项不喊（第 170~173 轮连续四轮如此）。本件把「人记得
//     才跑」变成**每轮随体检秒级自动喊**。
//   ★ 分工刻意不重叠：守卫管「结果对不对」（指纹级，被动），本件管「多久没产出」（时间维度，
//     主动）。本件不抄一份指纹逻辑 —— 抄了就有两处判据，两处早晚分叉（第 173 轮第二份快照教训）。
//     挂观察项不改分母（分母恒 25），理由同前几轮；是否升 CHECKS 开红待拍板。
// V1.33.0 | 2026-11-01 专项：OBSERVES 挂「蓄意轰拳演出归属守门」tests/hls-playback-ownership-guard.mjs。
//   用户实报「玩家手动时 79 黑幕与 93 战场两个都演，回放/从机/自动只有 93 正好」。本件不判时长，
//   机械核对每条路径的演出者必须恰好 1：手动完整由 79 负责且 93 载荷短路，跳过/回放由 93 全套。
//   当前主代码仍是时间窗降级（79 全套 + 93 轻量 = 2），故本件如实报红；挂观察项不改分母。
// V1.32.0 | 2026-11-01 夜间第 172 轮：三份定向开关白名单收口为 tests/_lib/forced-case-normalize.mjs
//     唯一来源（fact-emission-census V1.4.0 / stat-decl-vs-actual-check V3.14.0 / rules-replay V6.11.0
//     三处内联副本消除；此前 rules-replay 那份缺 forceXieXun、两本账本那份缺 forceWei，三条挂账被这条
//     分叉卡住）。纯搬迁零行为变化，未动 CHECKS 一条判据、未放宽一项门槛。
// V1.31.0 | 2026-11-01 夜间第 170 轮：输出标签耦合守门 V3.0.0 → V3.1.0（段零解析侧地基换 scanRegexLiterals：
//     跳注释 + 跳字符串后抽真正则 ⇒ 剔除 153 条自产假正则、消掉第 169 轮那条「201hex 读取/解析失败」假候补；
//     自证牙 34 → 37 条）。仍然只为观察项，未动 CHECKS 一条判据、未放宽一项门槛。
// V1.30.0 | 2026-11-01 夜间第 169 轮：输出标签耦合守门 V2.0.0 → V3.0.0（段零配对口径由「逐字相同」升级为「骨架归一后子串包含」，据此认领线四「规则回放自检行场次标签 ⇄ coverage-report 正则」；自证牙 25 → 34 条）
//     tests/output-label-coupling-guard.mjs（见 OBSERVES 末项注释）。分母恒 25 不变：
//     新增为观察项，未动 CHECKS 一条判据、未放宽一项门槛。
//     ★ 起因是第 166 轮那条「只补标签不改判据」的备忘（账本对照里写「命中」的列其实是重复应用数），
//       本轮真去改才发现：**那一行是机械契约，不是给人看的文案** —— 两个脚本各写死一条正则解析它。
//       漏改一边，那一边**静默解析出 0 行**：不报错、不变红，只是悄悄没看见。
// V1.27.0 | 2026-10-31 夜间第 166 轮：OBSERVES 挂「小昭命名指称守门」tests/xiaozhao-naming-guard.mjs
//     ＋「九阴白骨爪三值同源取证」tests/claw-hit-shield-split.mjs（见 OBSERVES 末两项注释）。
//     分母恒 25 不变：新增均为观察项，未动 CHECKS 一条判据、未放宽一项门槛。
// V1.26.0 | 2026-10-31 夜间第 165 轮：OBSERVES 挂「巨马/carry 定向取证」
//     tests/xiaozhao-horse-carry-case.mjs（见 OBSERVES 末项注释）。分母恒 25 不变：
//     新增/订正均为观察项，未动 CHECKS 一条判据、未放宽一项门槛。
// V1.25.0 | 2026-10-31 夜间第 163 轮：OBSERVES 挂「信号通道守门（探针存活 + fact 藏匿点）」
//     tests/signal-channel-guard.mjs（见 OBSERVES 末项注释）。分母恒 25 不变：
//     新增/订正均为观察项，未动 CHECKS 一条判据、未放宽一项门槛。
// V1.24.0 | 2026-10-31 夜间第 162 轮：OBSERVES 挂「海克斯分库启动链守门」tests/hex-boot-chain-guard.mjs
//   （★ 上游把小昭.hexEnhance 从 content/200 整段迁到 content/201，并把 getSkillParams 改成
//     「只认 201、缺段即抛、不允许回落」，但**没给任何消费方补 loadHexEnhanceData** —— 本轮开场
//     25 项体检里 16 项以同一个 Error 崩掉（回放/基线/账本/fact普查/golden/fuzz…），红因一律写成
//     「201 缺 sister 段」，看着像数据文件丢了，实则是启动链没跟上迁移。本轮在 tests/ 与 tools/
//     共 20 个消费方补齐启动链，并立本件守门防复发：数据换了家、消费方没换钥匙这件事，从此有人点名。
//     挂观察项不改分母（同孤儿普查取舍）；是否升 CHECKS 开红待拍板）。
//     同轮一并挂「兄分支惑心定向取证」tests/phantom-confuse-brother-case.mjs（见 OBSERVES 末项注释）。
// V1.23.0 | 2026-10-31 夜间第 161 轮：OBSERVES 挂「蛛袭死目标定向取证」tests/spider-dead-target-case.mjs
//   （第 160 轮把稀有 spec 收口成 ⑤b-2「非样本缺口」6 条并点名 spiderDeadTarget / xinHunDeath
//     「最容易被误判成死代码」—— 而挂账一正等着拍板核销。★ 光有「自然流零命中」不能下结论：
//     零命中既可能是结构不可达，也可能是没喂样本，两者处置完全相反（一个可删、一个绝不能删）。
//     本件双向取证：① 静态自证目标池过滤式含 u.alive 且取值与判空之间无人改 alive；② 定向
//     扫描证明发射点真被走到（进入目标池次数可数，低于下限即红，不许拿零命中当结论）。
//     挂观察项不改分母，理由同前几轮）。
// V1.22.0 | 2026-10-29 夜间第 155 轮：OBSERVES 挂「守门人的守门人」tests/guard-presence-scan.mjs
//   （★ 第 154 轮给端到端断言补上了咬点（两通道 + 第三处 guardCheck），但那三处全在
//     commit-claim-audit.mjs 同一个文件里 —— 改这个文件的人顺手就能连 guardCheck 一起关掉，
//     关掉后本件自己也一起没了、谁也不报，正是第 153 轮牙K 那款病在上一层复发。本件把守门人的
//     守门人放到**另一个文件**：不调用它的函数、不读它的结果，只把它的源码当文本静态点名七条
//     不变量（定义 / 通道名单 / 两处登记 / 被调用 / 计进退码 / 结论行打印），且只在剥注释后的
//     真代码里认 ⇒ 注释里写一句兑不了声称。★ 它把第 154 轮牙C2 实证的"退码计入是承重件"
//     从挂账变成机械点名：维持现状口径不变，但谁也不许悄悄摘掉。挂观察项不改分母，理由同前几轮）。
// V1.21.0 | 2026-10-29 夜间第 153 轮：OBSERVES 挂「提交声称 vs 落盘对账」tests/commit-claim-audit.mjs
//   （★ 把第 152 轮人工发现的那款病 —— 第 151 轮声称"判据收紧为 RE_IMPORT_TRUTH"却没进提交、
//     验证态与交付态混淆 —— 变成机械点名：逐笔回溯夜间轮提交，把提交信息里点名的代码符号
//     与该笔 diff 的新增代码行对账。只点名不改退码，挂观察项不改分母，理由同前几轮）。
// V1.20.0 | 2026-10-28 夜间第 151 轮：OBSERVES 挂「第二份快照普查」tests/second-source-scan.mjs
//   （tests 下手写第二份剥注释实现的点名 + 棘轮；与第 147/148/149 轮同一取舍：挂观察项不改分母）。
// V1.19.0 | 2026-10-28 夜间第 149 轮：OBSERVES 挂「地基可携化」tests/foundation-portability.mjs。
//   第 148 轮只做到「地基缺失即报」，本件补上「缺失了能一键拿回来」：把地基分成有依赖方的可携化面
//   与无人认领的纯产物（后者实测 1.8GB，不分级就谈导出等于打包 1.8GB，那件事谁也不会去做）。
// V1.18.0 | 2026-10-28 夜间第 148 轮：OBSERVES 挂「沙箱易碎地基普查」tests/sandbox-fragility-scan.mjs。
//   由来见该脚本头注释：本轮开场沙箱工作区被整体重置，从 Gitee 重新克隆后体检由 13/24 变 12/24，
//   少的那一项是「牙口证据链对账」—— 不是代码退步，是它的证据地基 tests/.mut/teeth-results.txt
//   被 .gitignore 排除、不进 patch、换沙箱即归零。★ 挂它防的不是这一项红，而是「红得没有真因
//   却看起来像真因」：只看总数会读成夜间轮把体检搞退步了，于是去查一个不存在的代码回归。
//   与第 147 轮孤儿普查同一取舍：挂 OBSERVES 不改分母（24 不变），拍板开红再挪到 CHECKS。
// V1.17.0 | 2026-10-28 夜间第 147 轮：OBSERVES 挂「孤儿自检普查」tests/orphan-selftest-sweep.mjs。
//   由来见该脚本头注释：第 146 轮发现 tests/param-read-guard.mjs 今天是红的却不在本清单里
//   ⇒ 它红了多久无人知晓。★ 挂在 OBSERVES 而非 CHECKS 是刻意的：挂 CHECKS 会让体检分母由
//   24 变 25，属改既有结论须拍板（第 146 轮原话）；挂观察项则既不改分母、又天天在跑、结果可见。
//   哪天拍板要开红，把它从 OBSERVES 挪到 CHECKS 即可，该脚本逻辑一个字不用改。
// V1.16.1 | 2026-10-27 第143轮(续)：挂「打包清单完整性自检+自动补全」tests/pack-manifest-check.mjs（自动帮 106 补漏登的 tests 脚本，防包内套件缺文件）
// V1.16.0 | 2026-10-26 第 142 轮：退役规则 158（去锚定化后恒 skip 假绿），158 的 import/allRules/静态注册/打包清单四处摘除，由 123static-scan 的 deadFxAnchors 槽位代防回归；rule-teeth-evidence-selftest 吸收夜检138 增断言⑧结果新鲜度门（牙口证据停更即退码 1）
// V1.15.0 | 2026-10-26 第 140 轮：新增「版本号遗忘抬升绊线」tests/ver-bump-selftest.mjs（静态检查，防头注释与 VER 常量漂移，落下即退码 1）；fact 发射普查升为 CHECKS 守门项（第125轮）
// V1.13.0 | 2026-10-26 第 135 轮：CHECKS 新增第 20 项「版本常量漂移自检」（tests/ver-drift-selftest.mjs，
//   计退码）。动因：「头注释已写 Vx 而 VER 常量仍停在 Vy」这个漏改在本仓库已复发三次
//   （第 130 轮 V1.7.0/V1.6.0、第 132 轮顺手归位、第 134 轮点名留办），本轮实测又抓出两处真漏改
//   （本文件 V1.12.0 vs VER V1.10.0、translate-golden V1.0.1 vs VER V1.0.0）。
//   ★ 性质：VER 不是装饰 —— mutation-teeth 拿它当结果文件新鲜度键、多份自检对外自报版本，
//   数字说谎会让「我用的是哪一版判据」这个问题失去答案。故不再靠人眼，立自动绊线。
//   （本轮一并归位：VER 常量 V1.10.0 → V1.12.0 → V1.13.0。）
// V1.13.0 | 2026-10-25 第 125 轮：isDead 修复回归护栏（A 转交块落地闭环，heavy 采样项）
// V1.11.0 | 2026-10-25 第 123 轮：挂蝶血分支定向用例（第19项，计退码，带 MIN_HITS 棘轮）
// V1.10.0 | 2026-10-25 第 133 轮：CHECKS 新增第 15 项「牙口证据链对账」
//   （tests/rule-teeth-evidence-selftest.mjs），体检项 17 → 18。
//   动因：牙口矩阵是 154 条哨兵分支**唯一**的牙口证据来源，而这份证据正在悄悄腐烂且无人盯守
// tests/run-all.mjs | ~4400 bytes | V1.20.0 | 2026-10-31 CHECKS 新增「分层依赖方向(新增闸门)」
//   （tests/hit-shapes-consistency.mjs，新检查，放在静态契约一致性之后——秒级、纯静态对账）
// 一键全量体检：串行跑齐 node 侧全套红线（七项常规 + 大样本 fuzz），最后出一页「谁绿谁红」汇总，任一红则退出码 1。
// 背景：浏览器 9001test-runner.html 的「一键体检」只覆盖浏览器那一层（UI/规则/不变量）；
//       node 侧回放/账本/基线/覆盖率/fuzz 此前要手敲多条命令、没有总入口，本脚本补上这个总入口。
// 用法：node tests/run-all.mjs
//   不含变异牙齿（mutation-teeth 全量约 8 分钟、会生成 tests/.mut 临时树），需要时单独跑。
//   子脚本的环境变量可透传，例如 SEEDS=1,2 STAGES=2 node tests/run-all.mjs（影响回放）。
import { spawnSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { formatRedRows, formatObserveRows } from './health-red-attribution.mjs';

// 第 161 轮冲突裁决：上游 V1.20.0 与本线 V1.22.0 各自独立演进，取本地更高版本 V1.22.0；
//   上游新增的 CHECKS 项「分层依赖方向(新增闸门)」作为新红线**保留**（非放宽，不删上游闸门）。
// V1.52.0 | 2026-11-11 夜间第 207 轮：挂「飞天三档跨档判定守卫」tests/spider-tier-leap-guard.mjs（新建 V1.0.0）。
//   ★ 起因不是"想加一项"，是第 207 轮查 SPIDER_EGG 契约长期零触发时，沿着「结茧为什么不发生」一路查到
//     保命机制本身有结构性缺口（取证见该件头注与 tests/体检迭代日志.md 第 207 轮节）：
//       内容表 小昭.spiderFly.desc 写「受击**将跌破**{hpThresholds}**或致死**时化为小蜘蛛免疫伤害」，
//       即档位判定必须看**受击前**血量；而 modules/323 decideSpiderTier 只吃 hpAfter 且按升序判
//       （70 → 40 → death）⇒ 一击从 40% 线下一路打到 0 时，第一条就命中返回 '70'，
//       单位被这一击直接打死，40 档与致死档（结茧）都不执行。
//     实测（对照器同源主循环 seed 17 stage 4）：R8 21.7% → R9 70/378 → R9 末 hp=0 alive=false，
//       死亡时 _spiderTriggered40=false / _spiderTriggeredDeath=false / _spiderRemaining=2（还剩两次）。
//   ⇒ 同一根因也解释了 SPIDER_EGG 为什么 140 场零声明：结茧只走致死档，而致死档永远轮不到。
//     这不是"样本没覆盖"，按样本不足去补种子只会白跑（本轮已实测：不装配背水时结茧可达，但那是
//     一击致死被避开的分支，不是缺口消失）。
//   本件只做机械静态判定（读内容表阈值 + 读主代码判定序列 + 合成穷举），**不改主代码一行**，
//   判红与否属拍板权 ⇒ 挂 OBSERVES + hard: true（确定型守门），不改 CHECKS 分母、不改退码口径。
// V1.80.7 | 2026-12-23 看板 #369：挂「公共clean口径等价性对拍」取证脚本到 OBSERVES（不改 CHECKS 分母、不改退码口径）。
export const VER = 'tests/run-all.mjs V1.87.1';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
// V1.85.4 看板 #473：硬门禁白名单（唯一真源 tests/_registry/HEALTH_TIERS.json · gateSet）。
//   命中白名单（script+args 精确匹配）才计退码；未命中项照跑、照显形（⚠ 非门禁），不拦 push。
//   表损坏 = 门禁口径不可用 → 直接红（防静默退化成「谁都不拦」）。
const GATE_KEYS = (() => {
    try {
        const tiers = JSON.parse(readFileSync(path.join(root, 'tests/_registry/HEALTH_TIERS.json'), 'utf8'));
        const gates = Array.isArray(tiers.gateSet) ? tiers.gateSet : [];
        return new Set(gates.map(g => String(g.script || '').replace(/\\/g, '/') + '|' + JSON.stringify(Array.isArray(g.args) ? g.args : [])));
    } catch (e) {
        console.error('❌ 硬门禁白名单读取失败（tests/_registry/HEALTH_TIERS.json）：' + (e && e.message || e));
        process.exit(1);
    }
})();
const gateKey = c => String(c.script || '').replace(/\\/g, '/') + '|' + JSON.stringify(c.args || []);
const isGate = c => GATE_KEYS.has(gateKey(c));
const node = process.execPath;

// 十项红线（V1.1.0 起），顺序 = 从快到慢、从结构到数值
const CHECKS = [
    { name: '静态扫描(import/枚举)', script: 'tests/9004static-scan.js', args: [] },
    // V1.80.0 | 2026-12-19：TypeScript 静态类型检查（tsc --noEmit，tsconfig include 白名单 + JSDoc）。
    //   替掉 9004static-scan 的枚举导入/成员引用/共享符号导入静态盲区；纯静态只读、确定性 ⇒ 计入退码。
    { name: 'TypeScript静态类型检查(tsc)', script: 'node_modules/typescript/bin/tsc', args: ['--noEmit'] },
    // V1.58.0 | 2026-11-17：挂「主代码编号守门」+「主代码陈旧引用扫描」（两件均新建 V1.0.0）。
    //   由头：duplicate-number-guard 只守 tests/health-rules/，主代码七层撞号没人拦
    //   （infra/107 两文件长期同号、靠人肉发现）；注释里 366 键旧短编号引用（core/10、player/46…）
    //   也是 123static-scan 射程外。两件都纯静态/零执行；存量进基线（引用侧）或已核对为 0（编号侧），
    //   只拦新增 ⇒ 日常不制造噪声。牙：撞号/无编号/新陈旧引用三路均实测 EXIT=1，干净树 EXIT=0。
    { name: '主代码编号守门', script: 'tests/main-number-guard.mjs', args: [] },
    { name: '主代码陈旧引用扫描', script: 'tests/comment-ref-scan.mjs', args: [] },
    // V1.61.0 | 2026-11-18 第41轮：挂「看板 open 计数守门」tests/board-state-count-guard.mjs（新建 V1.0.0）。
//   由头（#39 验收落地件）：看板有些任务行跨两行写（标题行 + 说明行 + 状态行），按行解析会漏读
//   状态列 ⇒ 「永远 ≥3 个 open」这条纪律无法被机器校验。本件按「取该编号首次出现行的状态列」口径
//   解析看板，open<3 即退码 1（红线守门）。自证正负路径（5/5）：首次出现行口径 / 跨行不误判 /
//   边界 3 绿 / 2 红 / 0 绿不误报。挂 CHECKS 计入分母（确定性事实，非研判灰度）；纯 tests/ 只读看板。
// V1.59.0 | 2026-11-17 第37轮：挂「强制开关复位形态自检」tests/forced-case-reset-selftest.mjs（新建 V1.0.0）。
    //   由头（本轮真踩出来的坑）：第37轮把 FORCE_KEYS 从 3 条补到 9 条后，resetForces 沿用
    //   「一律设 false」的旧写法 ⇒ 3 个**带值**开关（forceMingUnit/forceSectUnit/forceWeakElite）
    //   在 schema 里是 STRING 型，塞 boolean 被 GlobalStore.set 当场拒 ⇒ 消费方
    //   stat-decl-vs-actual-check 直接崩（[GlobalStore.schema] key='forceWeakElite' 期望 string，实际 boolean）。
    //   ★ 补登记前白名单只有 3 个 boolean 键 ⇒ 这个 bug **根本不显形** ⇒「复位值形态对不对」
    //     此前没有任何机器断言在守。本件五条判据（键集双向相等 / 复位值类型合 schema /
    //     schema 无漏声明 / 规模闸门 / 反向样本真咬住）把这道闸补上。
    //   确定性 PASS/FAIL + exit 0/1 ⇒ 挂 CHECKS 计入分母；纯 tests/ 只读主代码 schema，不碰主代码。
    { name: '强制开关复位形态自检', script: 'tests/forced-case-reset-selftest.mjs', args: [] },
    { name: '分层依赖方向(新增闸门)', script: 'tests/layer-direction-scan.mjs', args: ['--enforce'] },
    { name: '静态契约一致性(门槛/翻译器)', script: 'tests/contract-consistency.mjs', args: [] },
    { name: '蓄意轰拳数值口径对账', script: 'tests/hit-shapes-consistency.mjs', args: [] },
    // V1.15.0 | 2026-10-26 第 140 轮：挂「版本号遗忘抬升绊线」tests/ver-bump-selftest.mjs。
    //   头注释 Vx 与 export const VER 的 Vx 不一致（只抬一头）是体检代码反复踩的坑（夜检 135 立线前已复发 ≥3 次，
    //   本轮初扫出 tests/ 下 16 处漂移）。此线静态扫全部 tests/*.mjs/*.js，两端声明不一致即退码 1，落下即咬。
    //   9021-baseline.js 因 VER 耦合入库基线 JSON（用户挂 hold 待拍板）被豁免，不拦门。
    { name: '版本号遗忘抬升绊线', script: 'tests/ver-bump-selftest.mjs', args: [] },
    { name: '精英注册一致性', script: 'tests/registration-check.mjs', args: [] },
    { name: '规则回放(20seed×7关)', script: 'tests/rules-replay.mjs', args: [] },
    { name: '胜负基线闸门(18场)', script: 'tests/9021-baseline.js', args: ['--check'] },
    { name: '无头冒烟', script: 'tests/smoke-headless.mjs', args: [] },
    { name: '账本对照(声明vs实际)', script: 'tests/stat-decl-vs-actual-check.mjs', args: [] },
    { name: '静默位移判据自检(离线断言)', script: 'tests/silent-relocate-judge-selftest.mjs', args: [] },
    // V1.39.0 | 2026-11-08 夜间第 195 轮：挂「韦一笑吸血额度判据自检」tests/wei-leech-quota-selftest.mjs。
    //   159 的判据 A2 本轮由「heal ≤ 出手快照缺口」改为「heal ≤ nominal ≤ actual」额度自洽链
    //   （快照 hp 是 fmtHp 取整值、且同帧前序吸血已抬 maxHp，快照缺口不是落账缺口）。
    //   ★ 放宽必须同时证明仍能咬住 —— 否则就是拿改判据换绿灯。回放里修前 fail=1 / 修后 fail=0，
    //     看不出「报大数」这类回归是否还被咬住，故离线补 12 条（正向 5 / 反向 7）。
    { name: '韦一笑吸血额度判据自检(离线断言)', script: 'tests/wei-leech-quota-selftest.mjs', args: [] },
    // V1.80.1 | 2026-12-21 #251：圣火令主动 HEX_ACTIVE_HEAL/DMG  facts 仅在 UI 拖拽入队时产出，回放恒 skip
    //   ⇒ 靠离线定向注入喂合成 fact 流证明判据可咬（正向 9 / skip 2 / 反向 11），非回放校准、不改阈值。
    { name: '圣火令主动数值与斩杀落账自检(离线断言)', script: 'tests/hex-active-heal-dmg-selftest.mjs', args: [] },
    // V1.80.2 | 2026-12-21 #254：core/226 统一结算后补「HEAL/吸血 hpAfter-hpBefore≈实落 heal」双向对账离线自检
    //   （正向 7 / skip 3 / 反向 8，回放 5731 条零命中不足以证明有牙，故离线喂样本）。不改阈值。
    { name: '治疗吸血结算HP对账自检(离线断言)', script: 'tests/heal-settlement-hp-selftest.mjs', args: [] },
    // V1.80.4 | 2026-12-22 #334：死字段 triage 静态常量传播新算法（枚举/局部 const 传播 + 剥注释 + A1/A2/A3/B1/B2/C）
    //   合成 20 条正反自证 + 抽取器 3 路反例；--report 抗漂移取证不进 --enforce。既有 triageOne 判据/阈值/基线零改。
    { name: '死字段静态常量传播判据自检(离线断言)', script: 'tests/dead-field-constprop-selftest.mjs', args: [] },
    // V1.39.0 | 2026-11-08 夜间第 195 轮：挂「流星成长渲染判据自检」tests/meteor-growth-render-selftest.mjs。
    //   155 曾因只认「攻击+N」而在 156 场里恒空转（主代码 negative 成长写「攻击-N」），
    //   而 153 头注称「单位名缺失/渲染两遍已拆到 155」、实现里却只剩成长量一条 ⇒ 两块覆盖双重失守。
    //   修正则后必须证明仍能咬住，故离线补 7 条（反向 3 / 正向 3 / skip 1）。
    { name: '流星成长渲染判据自检(离线断言)', script: 'tests/meteor-growth-render-selftest.mjs', args: [] },
    // V1.4.0 | 2026-10-24 第 127 轮：挂「对照器守卫自检」tests/contract-guard-selftest.mjs。
    //   18 颗 ATTR 变异牙的判定是「规则无牙·对照器兜住」——对照器是它们**唯一**的证据来源，
    //   却一直没配离线自检（第 125 轮立的通规：白名单型判据都是回放盲区，须逐个补自检）。
    //   自检五条：契约表可解析 / 干净树零命中 / 恒空转契约棘轮 / 牙→契约归属表存在 / 守卫非死契约。
    { name: '对照器守卫自检(离线断言)', script: 'tests/contract-guard-selftest.mjs', args: [] },
    // V1.5.0 | 2026-10-24 第 128 轮：挂「契约绑定键漂移自检」tests/contract-binding-drift-selftest.mjs。
    //   盯的是"契约跟主代码之间的接线"：绑定键字面量在主代码全库是否存在（防契约过期）、
    //   FACT_TYPES 引用是否仍在枚举里、契约绑定的账本 group 是否在标准样本里真的有词条。
    //   本轮就是靠这条口径挖出 HLS_JIUYANG_HEAL 的真·假绿（旧键零命中）。
    { name: '契约绑定键漂移自检(离线断言)', script: 'tests/contract-binding-drift-selftest.mjs', args: [] },
    // V1.6.0 | 2026-10-24 第 129 轮：挂「规则绑定键漂移自检」tests/rule-binding-drift-selftest.mjs。
    //   第 128 轮在契约侧立了"绑定键漂移"口径并留了下轮目标：把它横向铺到规则侧。本轮交的是
    //   低噪声抽取口径 —— 先剥注释，再只取**判据匹配位**（比较/包含/分支/正则片段）上的中文字面量，
    //   配三类免检（模板拼装 / 规则自身文案 / 反向哨兵白名单·棘轮），把 416 条原始字面量压到
    //   154 条真判据键、11 条留痕免检，避免误报刷屏。盯的是"规则跟主代码之间的接线"：
    //   规则靠哪个中文字面量认领战报，主代码改名而规则没跟上 ⇒ 判据恒不命中（恒空转或恒绿）。
    { name: '规则绑定键漂移自检(离线断言)', script: 'tests/rule-binding-drift-selftest.mjs', args: [] },
    // V1.7.0 | 2026-10-25 第 130 轮：挂「规则恒空转自检」tests/rule-idle-selftest.mjs。
    //   契约侧早有「恒空转契约」棘轮（contract-guard-selftest 第③条），规则侧一直没有同款 ⇒ 本项补上。
    //   口径：跑标准样本（20seed×7关=140 场）回放取逐条 pass/fail/skip，恒空转 = pass=0 且 fail=0；
    //   该集合必须**恰好等于**白名单（只许收缩：新增恒空转 ⇒ 红，白名单条目被激活 ⇒ 红），
    //   再加白名单名/文件在册两道腐烂检测与样本规模、规则条数两道闸门（防自检静默恒绿）。
    { name: '规则恒空转自检(离线断言)', script: 'tests/rule-idle-selftest.mjs', args: [] },
    // V1.8.0 | 2026-10-25 第 131 轮：挂「判据分支级空转自检」tests/rule-branch-idle-selftest.mjs。
    //   第 130 轮补的是**规则级**（整条规则判定过没有），本项补**分支级**（判据分支掉没掉牙）。
    //   为什么必须补：「规则 pass=140」不代表它的 fail 分支判据被验证过 —— 第 44 轮 136 号规则
    //   正是这一款（锚点行被主代码删了 ⚡，规则照样 pass=51，复发信号分支永久沉默）。而**掉牙是
    //   静默事件**：分支不再触发只会让回放从"有失败"变"无失败"，越变越绿，没有任何东西会报警。
    //   口径：静态抽取每个 fail 分支的 msg 静态前缀作指纹，跑真实回放落盘 fired msg 做前缀匹配；
    //   把**已咬过的分支钉成基线**（只许收缩），配规模闸门 / 无指纹白名单 / 基线在册 / 匹配率五条。
    //   V1.1.0 | 第 132 轮收紧：指纹抽取只取到 msg 语句结束（防变量 msg 误取后续字符串造假指纹），
    //   并新增断言⑥「同规则内指纹不得相同/互为前缀」——撞车会让分支级判定静默退化成规则级，
    //   报告却照样写"分支级自检通过"。配套把 158 条分支指纹全修成可区分，无指纹盲区 10 条清零。
    //   ★ 刻意不把 145 条未命中分支刷成噪声：它们绝大多数是回归哨兵本就不该触发的正确形态，
    //     要证明"哨兵有牙"靠的是变异树取证（牙口矩阵），不是本自检。
    { name: '判据分支级空转自检(离线断言)', script: 'tests/rule-branch-idle-selftest.mjs', args: [] },
    // V1.10.0 | 2026-10-25 第 133 轮：挂「牙口证据链对账」tests/rule-teeth-evidence-selftest.mjs。
    //   第 14 项只钉住**曾经咬过的分支**（158 条里只有 4 条在日常样本命中），其余 154 条哨兵
    //   "有牙还是没牙"靠的是**变异树取证**（46 颗牙，牙口矩阵）——那是整个分支级判定的证据地基。
    //   本项盯的就是**这份证据地基配不配得上当前代码**：
    //     · 证据文件是第 127 轮（HEAD=e93c6e7）的产物，之后 129/132 轮各改了 21 个规则文件；
    //     · 实测已有 3 条牙口结论对不上号（143 九阳、154 生生不息加攻属「文案被改型」，
    //       135 破防属「聚合外壳型」），而 mutation-teeth 自带的新鲜度守卫四项**一项都盯不到
    //       规则文件被改** ⇒ 牙口矩阵文档顶上至今写着「新鲜度守卫：通过」。
    //   做法：不做 mtime 比较（会被 touch / git checkout 刷新 ⇒ 假阳性，且说不出"哪条作废"），
    //   改做**实质对账**——拿证据里每条 msg 到当前规则文件里找分支指纹，找不到就是真对不上号了。
    //   七条断言：证据规模 3 / 可解析率 / 腐烂棘轮 / 覆盖面 / 规则名在册 / 运行时交叉验证 / 聚合型棘轮。
    //   ★ 本轮实测还钉出 6 条**聚合型分支**（166 一条指纹承载 7 种子病因、158 承载 5 种）：
    //     掉其中任何一种都看不出来，属分支级判定的黑洞，已逐条列出请用户拍板是否拆分。
    //   ★ 处置口径：不修数据、不重录证据 —— 那等于把证据改成配得上代码，方向反了；
    //     正确处置是重跑变异树，复通后腐烂白名单自然收缩。
    { name: '牙口证据链对账(离线断言)', script: 'tests/rule-teeth-evidence-selftest.mjs', args: [] },
    // V1.11.0 | 2026-10-25 第 123 轮：挂「小昭·妹永久嗜血·蝶血分支定向用例」——
    //   结构扫描器报 isBrother=true 父196/分支0 的最后一环覆盖缺口（第122轮定性：样本稀缺+
    //   行动权竞争）。本用例强制妹模式广扫，实测命中 52 次，断言 fact/渲染/账本三对照；
    //   带 MIN_HITS=3 棘轮 + 咬牙实证（打断 picker 永久继承即红）。tier=heavy（采样项，--quick 跳过）。
    { name: '蝶血分支定向用例(妹永久嗜血)', script: 'tests/xiaozhao-brother-leech-case.mjs', args: [], tier: 'heavy' },
    // V1.13.0 | 2026-10-26 第 135 轮：挂「版本常量漂移自检」tests/ver-drift-selftest.mjs（第 20 项，计退码）。
    //   盯的是「头注释版本日志已写到 Vx，脚下 VER 常量还停在 Vy」这个漏改 —— 已复发三次，本轮实测
    //   抓出两处真漏改（本文件、translate-golden）。秒级、纯静态，放在采样项之前。
    { name: '版本常量漂移自检(离线断言)', script: 'tests/ver-drift-selftest.mjs', args: [] },
    // V1.13.0 | 2026-10-25 第 125 轮：isDead 修复回归护栏（A 转交块落地闭环）。
    //   蛛袭/寒毒由「恒false的!alive」改为正确致死判定；护栏跑样本对局断言 isDead===true 至少命中
    //   MIN_HITS 次（退回恒false会归零变红），并诊断 true 目标是否确死（防飞天免疫误判）。tier=heavy。
    //   ★ 第 139 轮合并时与本地第 20 项同位置冲突，两条都保留（盯的是两件事：版本常量漂移 / isDead 回归）。
    { name: 'isDead修复回归护栏(蛛袭/寒毒)', script: 'tests/isdead-fix-guard.mjs', args: [], tier: 'heavy' },
    { name: '覆盖率/空转红线', script: 'tests/coverage-report.mjs', args: [] },
    // V1.14.0 | 2026-10-25 第 125 轮·续：fact 发射普查升级为**守门项**——deadEnum / orphanSpec（零发射点可靠红）
    //   直接 EXIT 1 拦构建；rare/silent/blind 仅诊断不拦。NINE_YANG_HEAL 清理后即全绿，回归再引入僵尸 fact 立即咬。
    { name: 'fact 发射普查(契约腐烂守门)', script: 'tests/fact-emission-census.mjs', args: [] },
    // V1.12.0 | 2026-10-25 第 124 轮：fuzz(2100场) 与 翻译golden(35场/13MB) 是耗时主因，
    //   标记 tier=heavy —— --quick 模式下跳过，仅守门项跑（每次开发迭代不必重跑大样本）；
    //   nightly 自动化不带 --quick 仍跑全量，不漏回归。
    { name: '大样本fuzz(300seed×7关)', script: 'tests/fuzz-invariants.mjs', args: [], tier: 'heavy' },
    { name: '翻译层golden对照', script: 'tests/translate-golden.mjs', args: [], tier: 'heavy' },
    // V1.16.1 | 2026-10-27 第143轮(续)：挂「打包清单完整性自检+自动补全」tests/pack-manifest-check.mjs。
    //   自动帮「工具文件复制器」(tools/8007-ai-pack-config.js 的 ALL_PROJECT_FILES) 检测漏登：
    //     ① 全部 tests/health-rules/*.js（rules-replay 走 readdir 自动加载，漏登=包内静默丢弃该规则）
    //     ② run-all CHECKS/OBSERVES 里 script: 指向的 tests/*（spawnSync 直跑，漏登=包内找不到文件即跳过/报错）
    //   任何磁盘有、清单漏登的，它自行补进 106 的 tests 段并抬版本号；反向陈旧条目仅告警不删。
    { name: '打包清单完整性(自动补全106)', script: 'tests/pack-manifest-check.mjs', args: [] },
    // V1.56.0 | 2026-11-17：补挂 D12 两个定向用例（此前只手动敲命令才跑，夜检/并发全套时一次都不执行）。
    //   ① D12 规则自检与假绿域：喂合成源码给 295/296 两条元守卫规则，反向样本（改坏→必中）+ 正向样本（干净→必不中）
    //     防一刀切假红，真仓库普查 69/68 条红路径齐全；PASS exit 0 / 任一条判错 exit 1 ⇒ 确定性 ⇒ CHECKS。
    //   ② D12 扫描器定向用例：13 条夹具（形状非法/无fail路径/恒pass分支/catch吞掉）精确命中集合断言，
    //     + acorn 缺失守卫真反向样本（真把 acorn 拦掉跑一次）+ 2 变异体必须判红 + 正向对照；PASS exit 0 ⇒ 确定性 ⇒ CHECKS。
    //   两件均只读 tests/ 不碰主代码，不改阈值/基线/判据。
    { name: 'D12规则自检与假绿域(295/296)', script: 'tests/d12-selfcheck-case.mjs', args: [] },
    { name: 'D12扫描器定向用例(13夹具+acorn守卫)', script: 'tests/d12v2-scan-case.mjs', args: [] },
    // V1.78.0 | 2026-12-16 第195轮（看板 #201）：挂「妹继承资格 × 整局时长轴两轴契约」tests/buff-ttl-contract.mjs → CHECKS。
    //   判据①收窄（A′）后由 7 条假阳转绿：①a 白名单每键在 CONFIG.BUFFS / ①b 白名单每键真能写进妹账本
    //   （实调 addPermanentBuff + isXiaoZhaoPermanentActive）/ ①c 白名单每键真能进选池（实调 filterAvailableBuffs）。
    //   纯离线（只调导出函数、不跑战局）+ 确定性 ⇒ 计入退码；CHECKS 32→33（--quick 跑批分母 28→29），既有红项集合与判定行不动。
    { name: '妹继承资格×整局时长轴对账', script: 'tests/buff-ttl-contract.mjs', args: [] },
    // V1.79.0 | 2026-12-19：挂「主代码注释旧短编号守门」tests/old-code-ref-guard.mjs（新建 V1.0.0）。
    //   由头：重编号后注释里 core/modules 老短编号已全量清账（279 处，68 文件），没守门会回潮（清账期间并行拷入带回 15 处）。
    //   只扫注释（跳过引号串/模板串/正则字面量），七层旧短号即红（按 dd099cb0 rename 表阈值：core<200 / infra<100 / modules<300 / player<500 / render<400 / ui<700 / fx<600）；
    //   同注释带「迁/搬/原」的迁移说明计豁免（guard V1.1.0 扩到七层，纯注释改动不抬 run-all VER）。
    //   纯静态只读、基线 0、确定性 ⇒ 计入退码；CHECKS 33→34（--quick 跑批分母 29→30），既有红项集合与判定行不动。
    { name: '主代码注释旧短编号守门', script: 'tests/old-code-ref-guard.mjs', args: [] }
];

// V1.2.0 | 2026-10-21 第 112 轮：挂观察项（不影响退码）——第 113 轮沙箱交接规格的主线重写产物。
//   观察项 = 取证类探针：结论供人工研判，暂不开红（死字段缺陷本身待主代码转交，开了就永远红）。
//   实测合计约 5 秒（定向用例 1.9s + 死字段普查 3.1s）。
const OBSERVES = [
    // V1.80.6 | 2026-12-22：8027 工具登记表 + 抽卡池对账工具自检（8028 无新漂移 + 8029 11/11）。
    //   由头：8029 曾因自身「独立重算口径」落后生产而长期 4/11，8028 也未纳入平时跑批 ⇒ 两把尺子每轮必跑。
    { name: '工具登记表/抽卡池对账自检', script: 'tests/pool-reconcile-check.mjs', args: [], hard: true },
    // V1.69.0 | 2026-12-14 第153轮（看板 #184）：读参漂移守卫的抽取器自证。挂 OBSERVES 不改分母。
    { name: '读参漂移守卫·抽取器自证', script: 'tests/param-read-guard.mjs', args: ['--selftest'], hard: true },
    // V1.71.0 #190：顶层台词池键反向普查——45 键逐键分类，只报不判红
    { name: '顶层台词池键普查', script: 'tests/taunt-key-audit.mjs', args: [], hard: true },
    // V1.75.0 #194：挂载决策普查（未挂脚本归类）+ 5 条「一直在盘上但从没跑过」的守门，
    //   首次实跑均 exit=0；只进观察区，不改退码/分母。
    { name: '顶层脚本挂载决策普查', script: 'tests/mount-decision-census.mjs', args: [], hard: true },
    // V1.80.7 | 2026-12-23 看板 #369：挂「两份并存公共 clean 口径等价性对拍」取证脚本到 OBSERVES（不改分母）。
    //   #367/#372 落地后 9004 已转发公共内核 js-lex-core.js，但 static-truth-slice.mjs 的 stripCommentsPreserving
    //   仍是另一份公共 clean 口径（hook-order-check / pack-manifest-check 等在用）⇒ 两份并存，需只读对拍说清差异。
    //   本件只报告不判红（差异是否统一由人拍板），故挂观察区。
    { name: '公共clean口径等价性对拍', script: 'tests/lex-clean-equiv-case.mjs', args: [], hard: true },
    { name: '词条钩子顺序守门', script: 'tests/hook-order-check.mjs', args: [] },
    { name: '回合结算顺序守门', script: 'tests/round-order-check.mjs', args: [] },
    { name: '商店真值守门', script: 'tests/shop-truth-check.mjs', args: [] },
    { name: '渲染断言骨架自检', script: 'tests/render-assert-skeleton.mjs', args: [] },
    { name: 'hit机制迁移提醒', script: 'tests/hit-confirmed-migration-warn.mjs', args: [] },    // V1.74.0 #193：MEANING 反向缺口（真红翻成「其他」）只报不判红
    { name: '一键报告翻译覆盖率普查', script: 'tests/meaning-coverage-census.mjs', args: [], hard: true },
    // V1.73.0 #192：规则号段(domains.json 槽位) vs 归属(rule-domains.json) 双向对账，只报不判红
    { name: '规则号段/归属对账', script: 'tests/domain-ownership-census.mjs', args: [], hard: true },
    // V1.72.0 #191：文案/版本登记与实物漂移普查，只报不判红
    { name: '文案实物漂移普查', script: 'tests/doc-drift-census.mjs', args: [], hard: true },
    // V1.76 夜间370-373观察桶 case（快照已按 main 树重录，判据不动）
    { name: '登记表扫描面自证370', script: 'tests/regkeys-scope-370-case.mjs', args: [], hard: true },
    { name: '消费点补充面自证371', script: 'tests/consumers-scope-371-case.mjs', args: [], hard: true },
    { name: '断链旁证面自证372', script: 'tests/brokenchain-peer-372-case.mjs', args: [], hard: true },
    { name: '命中落点面自证373', script: 'tests/hitlanding-373-case.mjs', args: [], hard: true },
    // V1.80.8 | 2026-12-24 #387：消化夜间第386轮 B2 逐条复核口径（读数按 main 真树重录，只读观察不进 --enforce）
    { name: '死字段triage B2逐条复核386', script: 'tests/fact-triage-b2-386-case.mjs', args: [], hard: true },
    { name: '载荷死字段普查', script: 'tests/fact-dead-field-scan.mjs', args: [] },
    // 第 123 轮新增：结构不可达分支扫描（静态层级错位 + 动态分支指纹零命中），同样不计退码
    { name: '结构不可达分支扫描', script: 'tests/structural-dead-branch-scan.mjs', args: [] },
    // V1.17.0 | 2026-10-28 夜间第 147 轮：孤儿自检普查（磁盘有、本清单无的 tests 脚本逐个跑一遍，
    //   报出"红了但没人盯"的盲区）。挂观察项不改分母，理由见头顶 V1.17.0 日志行。
    { name: '孤儿自检普查(不在清单里的)', script: 'tests/orphan-selftest-sweep.mjs', args: [] },
    // V1.18.0 | 2026-10-28 夜间第 148 轮：沙箱易碎地基普查（体检项依赖的被 .gitignore 排除的产物，
    //   缺了就让体检项以「假退步」的面目转红）。挂观察项不改分母，理由见头顶 V1.18.0 日志行。
    { name: '沙箱易碎地基普查', script: 'tests/sandbox-fragility-scan.mjs', args: [] },
    // V1.19.0 | 2026-10-28 夜间第 149 轮：地基可携化（认领分级 + 快照导出/回灌/对账 + 枚举面三视图）。
    //   挂观察项不改分母，与孤儿普查、地基普查同一取舍（挂 CHECKS 会让分母 24 变 25，须拍板）。
    { name: '地基可携化', script: 'tests/foundation-portability.mjs', args: [] },
    // V1.20.0 | 2026-10-28 夜间第 151 轮：第二份快照普查（tests 下手写第二份「剥注释/串掩码」实现
    //   的点名 + 棘轮；本轮已把 _lib/rule-branch-extract 与 rule-binding-drift-selftest 两份收口为
    //   公共件唯一来源，9004static-scan.js 因浏览器双用点名挂账）。挂观察项不改分母，理由同上。
    { name: '第二份快照普查', script: 'tests/second-source-scan.mjs', args: [] },
    // V1.21.0 | 2026-10-29 夜间第 153 轮：提交声称 vs 落盘对账（提交信息里点名的代码符号 vs
    //   该笔提交实际 diff 的新增代码行；证据只认剥注释后的 .js/.mjs 代码，不认 .md 散文 ——
    //   否则日志里写一句就把声称"兑现"了，正是第 149/151/152 三轮反复发作的那款病）。
    //   挂观察项不改分母，与孤儿普查、地基普查、第二份快照同一取舍。
    { name: '提交声称vs落盘对账', script: 'tests/commit-claim-audit.mjs', args: [] },
    // V1.22.0 | 2026-10-29 夜间第 155 轮：守门人的守门人（静态点名第 154 轮那套端到端守门人还在不在）。
    //   ★ 关键在"另一个文件"：本件不调用 commit-claim-audit 的任何函数、不读它的运行结果，只把它的
    //     源码当文本扫一遍 ⇒ 那边被整段关掉，本件照样独立复现并报出来（第 154 轮残余边界的解法）。
    //     七条不变量里第⑥条（guardFails 必须计进退码）即第 154 轮牙C2 实证的承重件，本轮从挂账变机械点名。
    //     挂观察项不改分母，与孤儿普查 / 地基普查 / 第二份快照 / 提交对账同一取舍。
    { name: '守门人的守门人', script: 'tests/guard-presence-scan.mjs', args: [] },
    // 第 161 轮冲突裁决：上游 V1.20.0 的闸门说明文字保留在注释里，实际闸门项已在 CHECKS 第 2 项
    //   （tests/layer-direction-scan.mjs --enforce）落地，本线 V1.21.0/V1.22.0 三项观察一个不丢。
    //   上游原注：存量基线 tests/layer-direction-baseline.json 目前为空；只拦新增反向边/环。
    // V1.23.0 | 2026-10-31 夜间第 161 轮：蛛袭死目标定向取证（SPIDER_DEAD_TARGET 到底是不可达
    //   还是没喂样本）。挂观察项不改分母，理由见头顶 V1.23.0 日志行。
    // V1.24.0 | 2026-10-31 夜间第 162 轮：海克斯分库启动链守门（content/002-hex-enhance.json 迁出 200 后，
    //   ★ 上游迁移时没有任何消费方补 loadHexEnhanceData ⇒ 本轮开场 25 项体检里 16 项以同一个
    //     「201 缺 sister 段」崩掉，红因看起来像数据丢了，实际是启动链没跟上迁移。本件三段取证：
    //     ⓪ 数据面（201 两段键数棘轮 + 200 无副本）、① 启动链成对点名、② 运行期真取一次。
    //     挂观察项不改分母（与孤儿普查同一取舍）—— 是否升 CHECKS 开红，留待拍板。
    { name: '海克斯分库启动链守门', script: 'tests/hex-boot-chain-guard.mjs', args: [] },
    // 2026-11-08：海克斯强化接线守门（002 配置键 ↔ 代码消费方 ↔ 运行期派发 + 缺键语义 + 单/双档位）
    { name: '海克斯强化接线守门', script: 'tests/hex-enhance-wiring-guard.mjs', args: [] },
    // 2026-11-08：双海克斯效应哨兵（新建 V1.0.0）。
    //   接线守门只证明"敌方也能选到 buff"，rules-replay 的 ENEMY_HEX 统计只证明"buff 挂到了敌方身上"，
    //   两者都证明不了"敌方海克斯对战斗结果有任何影响" —— 阵营取值错、快照重建丢 buff、加成只读己方，
    //   计数照样漂亮。本件同一批场次跑双档/单档两遍，逐场比胜负+回合数+双方总损血，零差异即判红。
    //   子进程跑 rules-replay（STATS=1 指纹行），不看其退出码（其红来自其他规则）；hard: true。
    { name: '双海克斯效应哨兵', script: 'tests/hex-dual-effect-check.mjs', args: [], hard: true },
    // 2026-11-08：海克斯三边闭环（配置值 → 消费方 → 实际生效值）。
    //   改 live 配置值，302 派发必须原样返回、215 实际加成必须跟着变；同时扫死键与反向缺口。
    //   内存内改值立即还原，不碰 content/；hard: true（闭环断裂即是确定性事实）。
    { name: '海克斯配置三边闭环', script: 'tests/hex-config-closure-check.mjs', args: [], hard: true },
    // 2026-11-08：逐条目双档覆盖（CONFIG.BUFFS 全键，敌方定向挂载 vs 零 buff 基线）。
    //   默认哨兵只证"双档整体有影响"，本项补"每个条目单独都能改变战局"；零差异只记录不判红。
    { name: '海克斯逐键双档覆盖', script: 'tests/hex-dual-effect-check.mjs', args: ['--keys'], hard: true },
    // V1.24.0 | 2026-10-31 夜间第 162 轮：兄分支惑心定向取证（承接【最高·下轮】⑤b-2 逐个配定向用例）。
    //   ★ 实测逼出一件被漏掉的事：phantomConfuse 有**两个**发射点，第 160 轮只数了成昆那个就下了
    //     「干净树本就不发射」的结论；兄分支走 forceXiaoZhao=brother，根本不需要 forceChengKun。
    //     本件三段：静态自证发射点 + 定向扫描 + ★ 信号通道取证（信号零触发时结论一律判 UNKNOWN，
    //     不许拿零命中当"不可达"证据）。挂观察项不改分母，同上。
    // V1.25.0 | 2026-10-31 夜间第 163 轮：node 侧信号通道守门 + fact 藏匿点体检（新增）。
    //   ★ 本轮连挖两个「测量口径错误」，两个都差点变成「按死代码核销」的依据：
    //     (1) 信号探针：上一次版在开头 eventBus.on 一次，而引擎每回合 eventBus.clearAll()
    //         （core/227-battle-round-prep.js:149 eventBus.clearAll() + core/206-battle-runner.js 顶部注释）⇒ 计数恒 0，
    //         上轮据此推断「node 回放通道不发 BEFORE_SELECT_TARGET」（疑点乙）。本轮换成
    //         tests/_lib/signal-probe.mjs 的跨回合存活探针后实测 42 场发 3443 次 ⇒ 疑点乙证伪、撤回。
    //     (2) fact 藏匿点：幻影 fact 挂在 attackFact.data.phantomFact，与 data.entries 并列、
    //         不在 entries 里 ⇒ 全仓库扫 fact 的脚本一条都没看见（本件 ③ 点名四个扫描器）。
    //         补上前：兄分支/成昆分支皆「0 次」；补上后实测 **107 / 96 次** ⇒ 发射点活得好好的，
    //         phantomConfuse 须由 ⑤b-2 挪进 ⑤b-3「定向已覆盖·严禁按死代码核销」。
    //   本件防的是同一款病的复发面：**不是产品没有，是我们没接到**。挂观察项不改分母，同上。
    { name: '信号通道守门(探针/fact藏匿点)', script: 'tests/signal-channel-guard.mjs', args: [] },
    // V1.26.0 | 2026-10-31 夜间第 165 轮：xiaoZhaoHorse / xiaoZhaoCarryApply 定向取证（新增，
    //   承接第 164 轮【最高·下轮】⑤b-2 剩 3 条逐个配定向用例；spiderDeadTarget 已由上上轮件覆盖）。
    //   ★ 动手前先纠正登记口径：census 把这两条记成「要**妹**永久…」，读源码却都在**兄模块**
    //     （modules/323-elite-mingjiao-xiaozhao-brother.js L249 / L274）且读**兄**的 _permanentBuffs
    //     ⇒ forceXiaoZhao=brother 这条现成通道即可取证，当初「需变异树」的定性不成立。
    //     实测 140 场：巨马 454 就绪 / 211 命中，carry 167 就绪 / 101 命中 ⇒ 双双由 ⑤b-2 移入 ⑤b-3。
    //     新增别处没有的**白名单自证**：addPermanentBuff 只认 CONFIG.XIAO_ZHAO_PERMANENT_BUFFS，
    //     键不在白名单 ⇒ 永久表永不会有它 ⇒ 那才是**真·结构死代码**；这一条此前从没被数过。
    //   挂观察项不改分母，同上。
    //   （第 166 轮勘误：上面「登记写妹、源码都在兄模块」这半句说反了 —— 见下条守门的头注释，
    //    游戏侧叫「小昭·妹」的单位代码侧就是 Brother，两者同一实体，谁也没记错；
    //    摘牌结论成立、归因更正，详见 tests/xiaozhao-naming-guard.mjs。）
    // V1.27.0 | 2026-10-31 夜间第 166 轮：挂两个件，都起因于「同一个东西有两个名字/两个值」。
    //   ① 小昭命名指称守门（新增）—— 承接第 165 轮【最高·下轮】「回头重扫 ⑤b 登记文案里有没有
    //     同款『妹/兄』记错的」。扫出来的答案是：**不存在谁记错，是这游戏对小昭用双轨命名**
    //     （游戏名 小昭·妹 ≡ 代码标志位 isXiaoZhaoBrother；modules/317-elite-mingjiao.js L28 的
    //     registerElite 与 modules/330-battle-init.js L261 的显示名三元可互证）。
    //     ★ 双轨命名改不掉（要动主代码与全部文案，须拍板），但**它能造出来的误判可以机械拦住**：
    //       段一从主代码机械抽取映射并交叉对账（哪天上游改了命名，本件立刻报 ⇒ 全库旧文案须重扫）；
    //       段二逐条核 ⑤b 登记文案必须带机械指称（isXiaoZhaoBrother|Sister / forceXiaoZhao 取值 /
    //       modules 路径+L行号），不许只写「妹/兄」口语指称。
    //   ② 九阴白骨爪三值同源取证（新增）—— 本轮 merge 上游后**凭空多出两项红**（账本对照 CLAW_HIT
    //     ＋ 对照器守卫 ②），追进去是同一根因：上游给九阴白骨爪加了护盾抵扣（core/16 L276-285），
    //     只把结算与账本改成 hpLoss，**没同步 fact**（L292 仍是 applied）⇒ fact ≠ 账本 = 实际。
    //     而 render/412-facts-stat.js L192 正拿 fact.dmg 拼玩家看到的伤害文本
    //     ⇒ **玩家看到的伤害 ≠ 目标实际掉血**。这是产品对外承诺的数字与落地数字分叉，
    //     不是体检测量口径问题（若 fact 只被体检读，改契约即可；它被对外显示读 ⇒ 须拍板）。
    //   挂观察项不改分母（分母恒 25），理由同前几轮；是否升 CHECKS 开红待拍板。
    { name: '小昭命名指称守门', script: 'tests/xiaozhao-naming-guard.mjs', args: [] },
    // V1.31.0 | 2026-11-01 夜间第 170 轮：输出标签耦合守门 V3.0.0 → V3.1.0
    //   —— 段零的**解析侧地基**换新：原先拿 RE_LITERAL 粗扫，源码里任意两个斜杠都当正则，于是
    //      注释正文和字符串里的路径斜杠能自产「解析侧」。第 169 轮留下的那条待认领候补
    //      （content/002-hex-enhance.json 读取/解析失败）就是这么来的：**打印侧自己配对自己**。
    //       ⇒ 本轮给它判了无罪：那不是耦合，是扫描器的假候补（已由牙 Z5/Z6/Z7 三种形态钉死）。
    //   挂观察项不改分母（分母恒 25），理由同前几轮；是否升 CHECKS 开红待拍板。
    // V1.30.0 | 2026-11-01 夜间第 169 轮：输出标签耦合守门 V2.0.0 → V3.0.0（段零口径升级 + 认领线四）。
    //   ★ 起因（第 167 轮）：第 166 轮留下一条「只补标签不改判据」的备忘 —— 账本对照逐契约打印的
    //     那一行里列名写「命中」，装的却是 s.dup（**重复应用**数）。照办时才发现**那一行是机械
    //     契约**：tests/mutation-teeth.mjs（取 statByContract 供牙口归属）与
    //     tests/contract-guard-selftest.mjs（取 hit 列判「干净树脏契约」）各写死一条正则解析它。
    //     ⇒ 只改生产者、漏改消费者，那一个就**静默解析出 0 行**：不是报错、不是变红，
    //       是悄悄变成没看见（contract-guard 会因此把脏契约放过 = 真·假绿）。
    //   ★ 第 167 轮只钉了这一条线，并留话「同款耦合在 tests/ 里大概率不止一处，别再靠人记哪两边
    //     是配对的」。第 168 轮照办，把它泛化成**认领表 + 普查**：
    //     · 线一（沿用）账本对照列名 ⇄ 两个写死正则的消费者；
    //     · 线二（新增）结论行挑选口径 pickKeyLine —— run-all 与 orphan-selftest-sweep 各存一份
    //       逐字相同的实现，orphan 那份注释自己写着「口径照抄 run-all，两处保持一致」，而这句话
    //       此前**只有人话在守**；
    //     · 线三（新增，★ 由段零普查自己扫出来的）崩溃判定口径 CRASH_RE —— contract-binding-drift
    //       -selftest 与 contract-guard-selftest 各存一份逐字相同，连合成样本 synthCrash 都一样；
    //       它判的是「子进程算不算崩了」，分叉即**一边判红、一边判绿**，比线二更危险；
    //     · 段零（新增）未认领耦合普查：机械扫 tests/ 里跨文件逐字相同的中文正则，扣掉认领表后
    //       逐条点名 ⇒ 下一条线不用等人想起来。★ 认领线三后本轮扫出 0 条，已如实打印并说明
    //       「扫描器还能不能咬由段四牙 P~S 单独证明」，不把「0 条」当空转也不当没事。
    //   挂观察项不改分母（分母恒 25），理由同前几轮；是否升 CHECKS 开红待拍板。
    { name: '输出标签耦合守门', script: 'tests/output-label-coupling-guard.mjs', args: [] },
    // V1.33.0 | 2026-11-01 专项：蓄意轰拳「一次爆发只能有一个演出者」。
    //   ① 手动完整：79 全套、93 必须 0（不是轻量）；② 跳过/回放/从机/自动：只有 93 全套。
    //   只读源码、不 import 主代码；当前是「79 + 93轻量=2」故报红，挂观察项不计退码。
    { name: '蓄意轰拳演出归属守门', script: 'tests/hls-playback-ownership-guard.mjs', args: [] },
    // V1.34.0 | 2026-11-02 夜间第 176 轮：变异树新鲜度绊线（新增 V1.0.0），详见头顶 V1.34.0 日志行。
    //   ① 本地实时：结果文件 #META HEAD 落后当前 HEAD 几笔提交（.mut 被 gitignore ⇒ 换机器后必然
    //      无迹可寻，如实报，不假装新鲜）；② 跨机器：日志里最后一次跑变异树的轮次 vs 最新轮次，
    //      并把匹配到的原文行摊出来供人工核验（启发式认错了人一眼能看出来）。
    //   带双向牙 Z1~Z7（老 HEAD 必报 / 当前 HEAD 不报 / 缺 HEAD 不放行 / 空文件不放行 /
    //   日志轮差大必报 / 「未跑」不得认成产出 / 正负同现取负面），跑 --selftest 可复核。
    //   V1.1.0 | 2026-11-08 夜间第 189 轮：识别器补三条独立正字面（树数计量词 / --emit-prep 与
    //      --emit-run 三连同现），牙扩到 Z1~Z13。由头是真漏报：第 186/188 轮都全量重跑过 48 棵树，
    //      但日志写作「全量重跑 48 棵树」不含「变异树」紧邻动作词 ⇒ 认不出 ⇒ 第 189 轮开场误报轮差 5。
    //      同时定死边界：只跑 --report 不算产出（只读旧结果，不产新证据），Z13 反向咬住。
    //   挂观察项不改分母，理由同前几轮。
    { name: '变异树新鲜度绊线', script: 'tests/mutation-freshness-tripwire.mjs', args: [] },
    // V1.35.0 | 2026-11-02 夜间第 177 轮：强制开关登记漂移守门（新增 V1.0.0），详见头顶 V1.35.0 日志行。
    //   四面：① 主代码读取面（双通道归一，8 条）② 轮盘抑制面 anyForce（6 条）③ tests 登记面
    //   FORCE_KEYS（3 条）④ 写入面 dev 通道（7 条，只报不判）。
    //   未登记 5 条不判红（补登记属扩能力须拍板）+ 棘轮上限 5 只许降不许升；幽灵（认而不读）判红。
    //   带双向牙 Z1~Z10（多读必进未登记 / 幽灵必判红 / 一致必 PASS / 缺 anyForce 不放行 / 零解析
    //   不放行 / 注释不算数 / 双通道归一 / 超棘轮必 TRIP / 规模缩水必报 / 写入面只报不判），
    //   跑 --selftest 可复核。挂观察项不改分母，理由同前几轮。
    { name: '强制开关登记漂移守门', script: 'tests/force-switch-registry-drift-guard.mjs', args: [] },
    { name: '语义陈旧引用扫描', script: 'tests/semantic-stale-ref-scan.mjs', args: [] },
    { name: '看板解析(open 不设下限)', script: 'tests/board-state-count-guard.mjs', args: [] },
    { name: '看板 open 数自动补格', script: 'tests/board-open-seed-guard.mjs', args: [] },
    // V1.36.0 | 2026-11-05 迭代：补编排器漏接的三件真·node 自检（详见头顶 V1.36.0 日志行）。
    //   三者纯 node、exit=0、不依赖浏览器；挂观察项不改分母，是否升 CHECKS 开红待拍板。
    { name: 'fact 覆盖交叉自检', script: 'tests/fact-coverage-selftest.mjs', args: [] },
    { name: '清单新鲜度自检', script: 'tests/manifest-fresh-selftest.mjs', args: [] },
    { name: '中央登记簿交叉对账', script: 'tests/registry-cross-check.mjs', args: [] },
    // V1.37.0 | 2026-11-05 迭代：挂「体检模块语法扫描守门」（详见头顶 V1.37.0 日志行）。
    //   纯 node、零执行只解析；单文件坏→整 harness 崩溃这类盲区自此随体检秒级自动扫，不再靠人开浏览器才发现。
    // hard: true = 确定型守门：exit≠0 即 100% 是体检域自身的确定性缺陷（语法错/解析失败），无「待主代码转交」
    //   的研判灰度。由条目作者自称，汇总时额外标注「建议升 CHECKS 开红」；默认不写 = 取证项，红了供人工研判。
    //   ★ 不开第二份名单：属性跟条目走，新增守门不会再有「名单与清单失同步」的漂移面。
    { name: '体检模块语法扫描守门', script: 'tests/health-rules-syntax-sweep.mjs', args: [], hard: true },
    // 2026-11-25：枚举契约表守门——连续两次因漏登记 UI_HANDLER_KEYS 导致初始化期 throw（「开局卡住」）。
    //   同时覆盖：NAME.KEY 引用、content mechanics[].type、when/factType 字面量、UI 处理器键。纯 node 秒级。
    { name: '枚举契约表守门', script: 'tests/enum-contract-check.mjs', args: [], hard: true },
    // V1.65.0 | 2026-12-12：MECHANIC_META 覆盖守门（新建 V1.0.0，详见头顶 V1.65.0 日志行）。
    //   MECHANIC_TYPES 每个键都必须有 MECHANIC_META 档案；缺档差集减基线仍非空 ⇒ 红。
    //   基线 tests/mechanic-meta-baseline.json 冻结当前已知缺档，只拦新增类型缺档（棘轮只降不抬）。
    { name: 'MECHANIC_META 覆盖守门', script: 'tests/mechanic-meta-coverage.mjs', args: [], hard: true },
    // V1.39.0 | 2026-11-06 迭代：编排器自身完整性守门（详见头顶 V1.39.0 日志行）。
    //   纯 node 只读、零执行被扫脚本；正反路径均已实测（含真身源码副本），不是纸面文章。
    { name: '编排器自身完整性守门', script: 'tests/run-all-integrity-selftest.mjs', args: [], hard: true },
    // V1.41.0 | 2026-11-06 迭代：结论行挑选口径行为守门（详见头顶 V1.41.0 日志行）。
    //   真身抽函数 + 合成输出，纯 node 零子进程；防 V1.40.0 修复被重构时静默删掉。
    { name: '结论行挑选口径守门', script: 'tests/pick-key-line-selftest.mjs', args: [], hard: true },
    // V1.42.0 | 2026-11-06 迭代：机制装配收口守门（详见头顶 V1.42.0 日志行）。
    //   纯 node 只读 + 一次轻量装配；防「上游增机制模块 ⇒ 体检宿主从开局就整片静默崩」重演。
    { name: '机制装配收口守门', script: 'tests/mechanics-install-selftest.mjs', args: [], hard: true },
    // V1.43.0 | 2026-11-07 迭代：变异锚点有效性绊线（详见头顶 V1.43.0 日志行）。
    //   纯子进程 0.1s + 一个纯判定函数；不重复实现锚点匹配，只把 --verify 的结论每轮摊出来。
    // hard: true = 锚点失效/生产者零输出是体检域确定性缺陷，非「待主代码转交」的研判灰度。
    { name: '变异锚点有效性绊线', script: 'tests/mutation-anchor-tripwire.mjs', args: [], hard: true },
    // V1.64.1 第80轮 #121：两本账口径自检接进调用链（此前是孤儿）。
    //   无产物退2不可判(诚实)，有产物时读约定路径 `_仓库外产物/rule-stats.json` 汇总成像。
    //   产物由 `RULE_STATS_OUT=<该路径> node tests/rules-replay.mjs` 显式落盘——不改 rules-replay 源码。
    { name: '两本账口径自检(需回放产物)', script: 'tests/two-ledger-selfcheck.mjs', args: [] },
    // V1.64.2 第86轮 #129：体检报告解析自证接进调用链（此前 selftestHealthReportParse 全仓零调用=孤儿假绿）。
    //   8 条断言：红行提取/前缀剥离/bug候选/字段值/负路径/边界/真实格式不误报。纯 node 只读秒级。
    { name: '体检报告解析自证', script: 'tests/health-report-parse-selftest.mjs', args: [], hard: true },
    // V1.44.0 | 2026-11-07：并行接力漂移守门（详见头顶 V1.44.0 日志行）。
    //   纯只读 + 一次 git status；冲突残留/未解决冲突是确定性缺陷，故 hard: true。
    { name: '并行接力漂移守门', script: 'tests/relay-drift-guard.mjs', args: [], hard: true },
    // V1.45.0 | 2026-11-08：夜间成果合入守门（详见头顶 V1.45.0 日志行）。
    //   纯只读 + 两次轻量 git（远端探测 8s 超时，拿不到只提示不判红）；
    // hard: true = 「有夜间成果没取回/没登记」是确定性事实，不是待主代码转交的研判灰度。
    { name: '夜间成果合入守门', script: 'tests/nightly-merge-guard.mjs', args: [], hard: true },
    // V1.46.0 | 2026-11-08：变异指纹换行等价自证（详见头顶 V1.46.0 日志行）。
    //   纯 node 沙箱、零子进程、23 条牙；防「等价集合被放宽成永远放行」或「生成侧口径漂移」。
    { name: '变异指纹换行等价自证', script: 'tests/mutation-fp-eol-selftest.mjs', args: [], hard: true },
    // V1.47.0 | 2026-11-08：入口路径强制（详见头顶 V1.47.0 日志行）。
    //   新增裸写是确定性事实（不是待研判的灰度），故 hard: true；
    //   存量 146 处已冻结进基线，--update-baseline 只在还清旧账后跑（棘轮只降不抬）。
    { name: '入口路径强制', script: 'tests/entry-path-guard.mjs', args: ['--enforce'], hard: true },
    // V1.49.0 | 2026-11-09：转交队列出口守门（详见头顶 V1.49.0 日志行）。
    //   存量 138 条待销项冻结进基线、只点名不判红；真正咬的是抽取器失位 / 基线被改坏 /
    //   借 --update-baseline 把队列洗长（基线只降不抬）。hard: true = 这些都是确定性缺陷。
    { name: '转交队列出口守门', script: 'tests/transfer-exit-guard.mjs', args: [], hard: true },
    // V1.55.0 | 2026-11-16：转交块交付守门（详见头顶 V1.55.0 日志行）。冻结存量空头话(0条)进 baseline、
    //   只拦新增与基线洗长；自指行/已交付行豁免。hard: true = 新增空头话属确定性缺陷。
    { name: '转交块交付守门', script: 'tests/transfer-block-guard.mjs', args: [], hard: true },
    // V1.50.0 | 2026-11-10：多会话文件所有权守门（详见头顶 V1.50.0 日志行）。
    //   各会话开工/提交前设 HC_ROLE（+ HC_DOMAIN）自检越界；未设角色时只跑全量入库红线。
    { name: '多会话文件所有权守门', script: 'tests/session-scope-guard.mjs', args: [], hard: true },
    // V1.52.0 | 2026-11-11 夜间第 207 轮：飞天三档跨档判定守卫（详见头顶 V1.52.0 日志行）。
    //   只做机械静态判定（内容表阈值 + 主代码判定序列 + 合成穷举），不改主代码。
    //   exit 2 = 守卫自身前提失效（找不到 decideSpiderTier / 内容表缺参数），按「守卫坏了」处理。
    { name: '飞天三档跨档判定守卫', script: 'tests/spider-tier-leap-guard.mjs', args: [], hard: true },
    // V1.53.0 | 2026-11-12：静态体检入口不得依赖运行时规则装载 / 报告必须显形覆盖缺口。
    { name: '静态入口解耦守门', script: 'tests/static-entry-guard.mjs', args: [], hard: true },
    // 2026-11-12 合流 D12 二轮：扫描器已加 acorn 缺失守卫（exit 1 明确报前提失效），
    //   但依赖缺失是环境前提而非确定性缺陷 ⇒ 不标 hard，只显形。
    { name: '规则假绿静态扫描', script: 'tests/rule-false-green-scan.mjs', args: [] },
    // 2026-11-17 #30 一键报告人话翻译覆盖度自检（新增 V1.0.0）。
    //   一键体检用关键词表把红项翻成人话，表人工维护、漏补会落"其他"；
    //   静态交叉核对 run-all 条目 vs MEANING keys（按子串匹配，指出会翻成"其他"的条目），
    //   动态段真跑一次统计报告"其他"标题数（>0 exit 1）。纯呈现自检，挂观察项不计退码。
    { name: '一键报告翻译覆盖度自检', script: 'tests/one-click-health-translation-selfcheck.mjs', args: [] }
,
    // 第92轮 #136：one-click 的 12 证 selfcheck 此前全仓零调用——只有脚本自己测自己，我每轮手动跑，
    //   体检通道根本不会触发它（同 #129「自检函数零调用」/ 第66轮「验的函数不在调用链上」）。
    //   挂 OBSERVES（不改 CHECKS 分母、不改退码口径）；--selfcheck 走早退分支不建树，秒级。
    //   挂载本身由翻译自检里的守卫断言钉住，防将来又被摘掉变回孤儿。
    { name: '一键报告selfcheck', script: 'tests/one-click-health.mjs', args: ['--selfcheck'] },
    // 第93轮 #137：coverage-report 的 --selfcheck 早退自证（两类❌语义标签 + 退码口径 + 与 one-click 文案对齐）。
    //   挂 OBSERVES 不改 CHECKS 分母/退码；--selfcheck 不 import 回放器、不建树，秒级。挂载由翻译自检守卫钉住。
    { name: '覆盖率语义自检', script: 'tests/coverage-report.mjs', args: ['--selfcheck'] },
    // 2026-11-24 #82：夜间263移植的上游落地预演（默认 quick 档，纯取证；判可落须手工 --full）。
    { name: '上游落地预演', script: 'tests/upstream-landing-rehearsal.mjs', args: [] },
    // 第360轮主线融合：夜间357/358/359 四个观察桶的自证件（判据写松/写反即红，固定输入咬牙 + 一次子进程真树）。
    //   ★ 按 main 纪律挂 OBSERVES + hard:true（确定型守门，开红与否待拍板），不改 CHECKS 分母/退码口径——
    //     夜间线把它们挂 CHECKS 属跨线退码口径，按 §6.2 不照搬。真树快照已按 main 树重录（占比分母/表面命中项数/无出口名单）。
    //   ① 357：共享识别词 / 本名占比 / 命中落点（17 牙）；② 358：表面命中 / 同源共享状态 / 同源同值（17 牙）；
    //   ③ 359：无出口状态键（16 牙）。三件咬的是“判据被写松/写反”，观察桶本身不判红。
    { name: '共享识别词/命中落点自证(离线断言)', script: 'tests/mech-shared-kw-357-case.mjs', args: [], hard: true },
    { name: '值/名分离自证(离线断言)', script: 'tests/mech-value-vs-name-358-case.mjs', args: [], hard: true },
    { name: '无出口状态键自证(离线断言)', script: 'tests/state-key-outlet-359-case.mjs', args: [], hard: true },
    // 第361轮：观测值文案跟随自证 —— 上轮只改了三份 case 的断言快照数字，头注释「牙」清单还留旧值，
    //   判据全绿但文档说谎（skill §6.6「判据键文案跟随」那一族病）。本件把「声明行数字 ↔ 断言数字双向对齐」
    //   做成常驻守门：重录快照却忘改注释即红。仍挂 OBSERVES + hard:true，不改 CHECKS 分母/退码。
    { name: '观测值文案跟随自证(离线断言)', script: 'tests/snapshot-doc-followup-361-case.mjs', args: [], hard: true },
    // 第362轮融合自夜间360/361：无出口键消费点分档 + 同源共享状态写读/实例分档，均为观察桶、不进 --enforce。
    { name: '无出口键消费点分档自证(离线断言)', script: 'tests/no-outlet-consumer-360-case.mjs', args: [], hard: true },
    { name: '同源共享状态分档自证(离线断言)', script: 'tests/shared-state-writer-361-case.mjs', args: [], hard: true },
    // 第365轮：夜间362/363/364 三轮量过的「多来源写 true + 一刀切清零出口」结构隐患，常驻静态普查（观察桶、只报不判红）。
    { name: '共享标志位撤销越界普查(离线断言)', script: 'tests/shared-flag-revoke-guard.mjs', args: [], hard: true },
    // 第366轮：#177 新精英上线清单缺口——能机器查的4项登记点普查（只报不判红，设计态缺项不误伤）。
    { name: '具名精英登记点普查(离线断言)', script: 'tests/elite-onboard-checklist-guard.mjs', args: [], hard: true },
    // 第202轮：B类精英相位表/状态字段可校验模板守门（可导出相位表 + 转移表/可达性/字面量校验 + state._ 登记核对）。hard:true。
    { name: 'B类精英相位表可校验模板', script: 'tests/elite-fsm-template-guard.mjs', args: [], hard: true },
    // V1.78.0 | 2026-12-16 第195轮（看板 #201）：妹继承资格 × 整局时长轴两轴分档取证。
    //   观察项（只报不判红、不改分母）：两轴交叉表 4/7/16/12 逐档列出、档B 7 键分类（可选专属海克斯 / 转换获得型），
    //   并复核「现行判据① 已收窄」三条（源级旧判据消失 / 三条真牙在位 / 现行判据实跑绿）。
    { name: '妹继承资格×整局时长轴两轴自证', script: 'tests/buff-inherit-eligibility-case.mjs', args: [], hard: true },
    // V1.80.3 | 2026-12-22 看板 #330：元数据四方逐导出对账（121 RULE_MODULES+allRules / 123 SCAN_FILES /
    //   124 RULE_META / rule-domains）常驻观察桶。旧版只能手动跑、漏挂会让四方逐导出漂移无人盯；
    //   纯静态只读、确定性 ⇒ 挂 OBSERVES + hard:true，不改 CHECKS 分母/退码口径（是否升 CHECKS 待拍板）。
    { name: '元数据四方逐导出对账', script: 'tests/health-meta-reconcile.mjs', args: [], hard: true },
    // V1.80.9 | 2026-12-25 看板 #392：加成词条来源闭环(静态)——每个 addMod 调用点当场交代 ttl/group/source/op。
    //   原既未挂 run-all、也未登 8007（mount-decision-census 报的 4 个疑似漏挂之一，逐条归类后判真漏挂）；
    //   纯静态只读 0.1s、确定性（现 EXIT=0）⇒ 挂 OBSERVES + hard:true，不改 CHECKS 分母/退码口径。
    { name: '加成词条来源闭环(静态)', script: 'tests/mod-source-closure.mjs', args: [], hard: true },
    // V1.81.0 | 2026-12-25 看板 #393：B2 窗口归属只读归类(静态)——对 fact-dead-field-scan --triage 的 B2 候选，
    //   按同 factType 的 data 对象花括号配对做只读归属分桶（OWNED/C5 合法多枚举/C1 注释/C2 邻对象/C3 邻 fact/C4 拷贝引用），
    //   带 5 类合成咬牙夹具；只读观察、不进 --enforce、不改 B 计数/阈值/基线/退码 ⇒ 挂 OBSERVES + hard:true。
    { name: 'B2 窗口归属只读归类(静态)', script: 'tests/fact-triage-b2-window-owner-393-case.mjs', args: [], hard: true },
    // V1.81.1 | 2026-12-25 看板 #396：未定义标识符/漏import审计(静态)——跨模块导出漏 import + 模块级 `_` 局部量跨文件漏传。
    //   词法掩码后单遍 token 扫（214 文件 0.48s，旧版逐行×全导出名现编 RegExp 单跑 >120s）；实跑 EXIT=0 ⇒ 挂 OBSERVES + hard:true，
    //   不改 CHECKS 分母/退码口径；排红即提交当场/CI 硬门禁拦下，不再靠自动播放运气才现形。
    { name: '未定义标识符/漏import审计(静态)', script: 'tests/undef-import-audit.mjs', args: [], hard: true },
    // V1.82.0 | 2026-12-25 看板 #399：#211 写死读数断言普查仪（只读不判红，扫 tests/*-case.mjs 写死读数断言行 32 条；--selftest 6/6、主跑 0.1s）⇒ 挂 OBSERVES + hard:true，不改 CHECKS 分母/退码口径。
    { name: '写死读数断言普查(只读)', script: 'tests/snapshot-readout-census.mjs', args: [], hard: true },
    // V1.83.0 | 2026-12-25 看板 #417：注册面 6 条硬判据逐一内存造红自测（R03 契约真源回源 core/240 后 6/6 PASS、1.4s、基线 0 硬违规）；
    //   纯静态只读不写盘 ⇒ 挂 OBSERVES + hard:true，不改 CHECKS 分母/退码口径。
    { name: '注册面6条硬判据自测(静态)', script: 'tests/registry-audit.mjs', args: ['--selftest'], hard: true },
    // V1.83.2 | 2026-12-25 看板 #444：两条只读普查挂 OBSERVES + hard:true（只报不判红，不进 CHECKS，退码口径不变）。
    { name: '源码文本锚点只读普查', script: 'tests/source-anchor-census.mjs', args: [], hard: true },
    { name: '体检规则判定类型普查(只读)', script: 'tests/health-rule-type-census.mjs', args: [], hard: true },
    // V1.84.0 | 2026-12-26 看板 #449：红项归因分类器自证挂 OBSERVES + hard:true（只读不判红，不进 CHECKS，退码口径不变）。
    { name: '体检红项归因分类器自检(只读)', script: 'tests/health-red-attribution.mjs', args: ['--selftest'], hard: true },
    // V1.84.1 | 2026-12-26 能量机制后续优化：新增能量回归用例挂 OBSERVES + hard:true（只加覆盖，不动 CHECKS 分母/退码）。
    { name: '能量机制回归自证', script: 'tests/energy-ult-case.mjs', args: [], hard: true },
    // V1.85.0 | 2026-12-26 看板 #457：覆盖率/触发率语义行为探针（#454）挂 OBSERVES + hard:true（只读运行期取证，不进 CHECKS，不改退码口径）。
    { name: '覆盖率语义行为探针(只读)', script: 'tests/coverage-semantics-behavior-probe.mjs', args: [], hard: true },
    // V1.85.2 | 2026-12-26 看板 #462：health-rules 静态锚点只读普查（srcOf 依赖 / 硬编码相对路径读取 / 注释·行号 needle 三类清单）挂 OBSERVES + hard:true（只报不判红，不进 CHECKS，退码口径不变）。
    { name: 'health-rules静态锚点普查(只读)', script: 'tests/health-rule-anchor-census.mjs', args: [], hard: true },
    // V1.85.4 | 2026-12-27 看板 #473：硬门禁从「CHECKS 38 项全计退码」收缩为「gateSet 白名单 15 项」——唯一真源 tests/_registry/HEALTH_TIERS.json；白名单外 CHECKS 红项照跑照显形（⚠ 非门禁）但不拦 push，硬门禁红才红。判据/阈值/基线零改，只改「谁有权拦 push」（用户 2026-12-27 授权按指导文件线 C 执行）。
// V1.85.3 | 2026-12-27 看板 #470：体检三层分层预算报表（只读）——读 CHECKS/OBSERVES + HEALTH_TIERS.json 归属表，出「硬门禁≤15 迁移清单 / 观测层 / 一次性审计候选」；不判红、不拦 push、不改退码口径。
    { name: '体检三层分层预算(只读)', script: 'tests/health-tier-budget.mjs', args: [], hard: true },
    // V1.85.4 | 2026-12-27 看板 #473：指导文件点名但原先未挂 run-all 的硬门禁补进执行面（是否计退码由 gateSet 决定，不靠列表位置）。
    { name: '注册面闭合主跑', script: 'tests/registry-audit.mjs', args: [], hard: true },
    { name: 'ESM语法链接探针', script: '.githooks/esm-syntax-check.mjs', args: ['--link'], nodeArgs: ['--experimental-vm-modules'], hard: true },
    { name: '架构守门8034', script: 'tools/8034-arch-guard.mjs', args: [], hard: true },
    { name: '装载清单守门8036', script: 'tools/8036-reg-manifest-check.mjs', args: [], hard: true },
    { name: '读参审计', script: 'tests/params-audit.mjs', args: [], hard: true },
    { name: 'fact渲染差集审计', script: 'tests/fact-render-audit.mjs', args: [], hard: true },
    // V1.87.1 | 2026-12-28 切片证据链升级：锚点前后快照/全量含召唤物/结构化 fact/显示轨迹重复检测离线自证（OBSERVES + hard:true，不进 CHECKS、不改退码）。
    { name: 'Bug证据链切片自检', script: 'tests/bug-evidence-selftest.mjs', args: [], hard: true },
    // V1.87.1 | 2026-12-28 定向回放覆盖：常规 18 场抽不到的 carry 雄鹰/雌鹰必须定向命中（没抽到判 FAIL，不假绿）。
    { name: 'Bug定向回放覆盖', script: 'tests/bug-targeted-replay.mjs', args: [], hard: true }
];

// 从一大段输出里挑一行最能代表结论的：优先命中结论关键词的最后一行，否则最后一个非空行。
// V1.40.0：failed=true（调用方已知子进程退出码非 0）时改为优先挑「负向结论行」——
//   红脚本常先打 ❌ 明细、末尾再打报喜统计行，旧取法会把红显示成绿。绿路径行为一字不变。
function pickKeyLine(out, failed) {
    const lines = out.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const hit = lines.filter(l =>
        /RESULT|MATCH|✅|❌|⛔|通过|无失败|issue|偏差|未覆盖|未触发|全过|失败|Error|exit/i.test(l));
    let chosen = hit[hit.length - 1] || lines[lines.length - 1] || '';
    if (failed === true) {
        const neg = hit.filter(l =>
            /❌|⛔|\bFAIL\b|Error|异常|致命|偏差|未覆盖|未触发|未通过|不一致|漂移|断链|红项|失败/i.test(l)
            && !/无失败|零失败/.test(l));
        if (neg.length) chosen = neg[neg.length - 1];
    }
    return chosen.slice(0, 100);
}

const QUICK = process.argv.includes('--quick');
// V1.86.0 | 2026-12-28：5 件一次性取证探针已归档 tests/_archive/（HEALTH_TIERS.layers.audit）⇒ --forensic 开关与
//   forensic:true 过滤一并退役；OBSERVES 直接全跑，CHECKS 分母/退码口径不变。
// V1.87.0 | 2026-12-28 线C 收尾（#479）：默认档 = 只跑硬门禁层（gateSet 白名单）；--full = 原全量；--observe = 观测层合并报表。
//   ★ 三层分层（指导文件线 C）：硬门禁（push 必绿 ≤15）/ 观测（只出报表不拦）/ 一次性审计（tests/_archive/）。
//   ★ gateSet 白名单仍是唯一退码真源（isGate），三种模式共用同一 gateFailed 口径，不改判据/阈值/基线。
const FULL = process.argv.includes('--full');
const OBSERVE_ONLY = process.argv.includes('--observe');
const activeChecks = FULL ? (QUICK ? CHECKS.filter(c => c.tier !== 'heavy') : CHECKS) : CHECKS.filter(isGate);
const skippedHeavy = (FULL && QUICK) ? CHECKS.filter(c => c.tier === 'heavy') : [];
const activeObserves = FULL ? OBSERVES : OBSERVES.filter(isGate);

// V1.54.0 | 2026-11-13：新增 --jobs N 并发跑（默认 1 = 顺序，行为不变）。
//   各守门脚本彼此独立、不共享状态（不写公共 .tmp、不在仓内互踩），可安全并行；
//   spawnSync 顺序跑在大清单下偏慢，--jobs N 用 spawn 异步池提速。输出按完成序打印，
//   末尾汇总表仍按原顺序。重型采样一并入池，长任务只占一个槽。
const JOBS = (() => {
    const i = process.argv.indexOf('--jobs');
    if (i >= 0 && process.argv[i + 1]) {
        const n = parseInt(process.argv[i + 1], 10);
        if (Number.isInteger(n) && n >= 1) return n;
    }
    return 1;
})();

function runChild(script, args, nodeArgs = []) {
    return new Promise((resolve) => {
        const r = spawn(node, [...nodeArgs, path.join(root, script), ...args],
            { cwd: root, encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
        let out = '', err = '';
        r.stdout.on('data', d => { out += d; });
        r.stderr.on('data', d => { err += d; });
        r.on('error', e => { err += String(e && e.message || e); resolve({ code: 1, out, err }); });
        r.on('close', code => resolve({ code: typeof code === 'number' ? code : 1, out, err }));
    });
}

// 并发池：每个 worker 从队列取任务，打印「▶ 名 ...」后异步跑，完成打印结论行。
async function runList(list, isObserve) {
    const queue = list.slice();
    const done = new Map();
    const workers = [];
    for (let i = 0; i < Math.min(JOBS, queue.length); i++) {
        workers.push((async () => {
            let c;
            while ((c = queue.shift()) !== undefined) {
                // 第93轮 #137续：原写法先 write('▶ 名 ... ') 无换行预告、完成后 console.log 补结论行；
                //   --jobs>1 并发下多 worker 的预告/结论会交错 ⇒ 「A 的预告配 B 的结论」，误导读报告的人。
                //   改成一次 console.log 整行原子输出（名字并入结论行）——纯呈现，done Map 归属与退码口径不变。
                const t0 = Date.now();
                const r = await runChild(c.script, c.args || [], c.nodeArgs || []);
                const ms = Date.now() - t0;
                const key = pickKeyLine(r.out + '\n' + r.err, r.code !== 0);
                done.set(c, { ms, code: r.code, key });
                if (!isObserve && r.code !== 0) failed++;
                if (r.code !== 0 && isGate(c)) gateFailed++;
                console.log('▶ ' + c.name + ' ... ' + (r.code === 0 ? (isObserve ? '🔎' : '✅') : (isGate(c) ? '❌' : '⚠非门禁')) + ' (' + ms + 'ms)' + (r.code !== 0 ? ' exit=' + r.code : '') + '  ' + key);
            }
        })());
    }
    await Promise.all(workers);
    for (const c of list) {
        const d = done.get(c);
        if (!d) continue;
        if (isObserve) {
            if (d.code !== 0) observeFails.push({ name: c.name, code: d.code, key: d.key, hard: !!c.hard, gate: isGate(c) });
        } else {
            rows.push({ ok: d.code === 0, name: c.name, ms: d.ms, code: d.code, key: d.key });
        }
    }
}

// V1.87.0 | 2026-12-28 线C 收尾（#479）：观测层合并报表（--observe）——把「非门禁观测层」（非门禁 CHECKS + 非门禁 OBSERVES）
//   跑完合成一张表（总数 / 通过 / 红项 / 归因分布）；只读报表、不拦 push，恒 EXIT=0（红项人工分诊）。
//   不进 gateSet、不改退码口径；与默认档（只跑 gateSet）互补：默认档分钟级守住 push 底线，--observe 按需回头清观测层红项。
async function runObserveReport() {
    const obsChecks = CHECKS.filter(c => !isGate(c));
    const obsObserves = OBSERVES.filter(c => !isGate(c));
    const items = [...obsChecks.map(c => ({ c, list: 'CHECKS' })), ...obsObserves.map(c => ({ c, list: 'OBSERVES' }))];
    const t0 = Date.now();
    const fails = [];
    let pass = 0;
    let cursor = 0;
    const workers = [];
    for (let i = 0; i < Math.min(JOBS, items.length); i++) {
        workers.push((async () => {
            while (cursor < items.length) {
                const { c, list } = items[cursor++];
                const t1 = Date.now();
                const r = await runChild(c.script, c.args || [], c.nodeArgs || []);
                const ms = Date.now() - t1;
                if (r.code === 0) pass++;
                else fails.push({ name: c.name, code: r.code, key: pickKeyLine(r.out + '\n' + r.err, true), hard: !!c.hard, list, ms });
            }
        })());
    }
    await Promise.all(workers);
    console.log('================ 光明顶 5v5 · 观测层合并报表（只读不拦 push） ================');
    console.log('· 观测层 ' + items.length + ' 项（非门禁 CHECKS ' + obsChecks.length + ' + 非门禁 OBSERVES ' + obsObserves.length + '）· 并发 ' + JOBS + ' · 耗时 ' + ((Date.now() - t0) / 1000).toFixed(1) + 's');
    console.log('· 通过 ' + pass + ' / 红 ' + fails.length + '（本层只出报表、不拦 push，红项人工分诊；硬门禁层见默认档 run-all）');
    if (fails.length) {
        console.log('---------------------------------------------------------');
        console.log('【红项清单】（按 health-red-attribution 分类器归因；含 [确定型] hard:true 项）');
        const att = formatRedRows(fails.map(f => ({ ok: false, name: f.name, code: f.code, key: f.key })));
        const byCat = new Map();
        for (const a of att) byCat.set(a.category, (byCat.get(a.category) || 0) + 1);
        for (let i = 0; i < fails.length; i++) {
            const f = fails[i];
            const a = att[i] || { label: '?', category: '?' };
            console.log('   · ' + (f.hard ? '[确定型] ' : '') + f.name + ' [' + f.list + ']  exit=' + f.code + ' → ' + a.label + '（' + a.category + '）  ' + f.key);
        }
        console.log('【归因分布】' + [...byCat.entries()].map(([k, v]) => k + ' ' + v).join(' / '));
    }
    console.log('结论：观测层 ' + pass + '/' + items.length + ' 通过，红 ' + fails.length + ' 项（只读报表，不拦 push）EXIT=0');
}
if (OBSERVE_ONLY) {
    await runObserveReport();
    process.exit(0);
}

console.log('================ 光明顶 5v5 · 一键全量体检 ================');
if (FULL) console.log('· --full：全量 CHECKS + OBSERVES');
else console.log('· 默认档：只跑硬门禁 gateSet（' + (activeChecks.length + activeObserves.length) + ' 项）；全量加 --full，观测层合并报表加 --observe');
if (skippedHeavy.length) console.log('· --quick：跳过 ' + skippedHeavy.length + ' 项重型采样（' + skippedHeavy.map(c => c.name).join('、') + '）');
if (JOBS > 1) console.log('· --jobs ' + JOBS + '：并发跑（默认 1 = 顺序）');
const rows = [];
const observeFails = [];
let failed = 0;
let gateFailed = 0;
const tStart = Date.now();
if (JOBS === 1) {
    for (const c of activeChecks) {
        // 第93轮 #137续：与并发池同款整行原子输出，保持 --jobs 1/N 格式一致（防将来改并发时复发交错）。
        const t0 = Date.now();
        let r;
        try {
            r = spawnSync(node, [...(c.nodeArgs || []), path.join(root, c.script), ...c.args],
                { cwd: root, encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
        } catch (e) {
            r = { status: 1, stdout: '', stderr: String(e && e.message || e) };
        }
        const ms = Date.now() - t0;
        const code = (typeof r.status === 'number') ? r.status : 1;
        const ok = code === 0;
        if (!ok) failed++;
        if (!ok && isGate(c)) gateFailed++;
        const key = pickKeyLine((r.stdout || '') + '\n' + (r.stderr || ''), !ok);
        rows.push({ ok, name: c.name, ms, code, key });
        console.log('▶ ' + c.name + ' ... ' + (ok ? '✅' : (isGate(c) ? '❌' : '⚠非门禁')) + ' (' + ms + 'ms)' + (ok ? '' : ' exit=' + code) + '  ' + key);
    }
} else {
    await runList(activeChecks, false);
}

console.log('=========================================================');
const pass = activeChecks.length - failed;
for (const r2 of rows) {
    console.log((r2.ok ? '  ✅ ' : '  ❌ ') + r2.name.padEnd(22) + ' ' + r2.ms + 'ms' + (r2.ok ? '' : '  exit=' + r2.code + '  ' + r2.key));
}
console.log('---------------------------------------------------------');
const gateEntries = [...activeChecks, ...activeObserves].filter(c => isGate(c));
if (gateEntries.length) {
    console.log('硬门禁（gateSet）：' + (gateEntries.length - gateFailed) + '/' + gateEntries.length + ' 通过' + (gateFailed ? '，红 ' + gateFailed + ' 项 ← 只有这些拦 push' : '，全绿'));
}
console.log('结果：' + pass + '/' + activeChecks.length + ' 通过，耗时 ' + ((Date.now() - tStart) / 1000).toFixed(1) + 's'
    + (failed ? '，X ' + failed + ' 项红（见上方对应行）' : (FULL ? (QUICK ? '（--quick 精简态）' : '，全套全绿') : '（默认档：CHECKS 仅硬门禁层，全量加 --full）')));

// V1.85.0 看板 #456：失败汇总后仅追加只读归因提示，不改既有输出行顺序、CHECKS 分母、failed 与退码。
const redRows = formatRedRows(rows);
if (redRows.length) {
    console.log('---------------------------------------------------------');
    console.log('🔎 红项只读归因（health-red-attribution 分类器；不改判定/退码，仅供研判）：');
    for (const a of redRows) console.log(a.line);
}

// 观察项（V1.2.0）：只跑只报，不计退码。
// V1.38.0：补「显形」——不再丢弃 r.status。非 0 项打 ❌ exit=N 并收进 observeFails，末尾汇总点名。
//   ★ 仍不计入 failed / 不改 process.exit / 不动 CHECKS 分母：开红与否留待拍板（见头顶 V1.38.0）。
// 确定型守门由条目自带 hard: true 声明（见 OBSERVES 末项注释），不在本处再列名单，避免第二份清单漂移。
// V1.64.0 #118：临时产物残留扫描（只读提示，不改退码——避免误伤并行会话的合法 .tmp）。
//   背景：第73轮把 _tmp_wt115.log 落在仓库内没删，违反「临时产物放仓库外」红线，
//   还让依赖引擎回放的守门假脏树拒答数十秒。这里只显形不判红。
try {
    const leftovers = [];
    for (const dir of [root, path.join(root, 'tests')]) {
        try {
            for (const n of readdirSync(dir)) {
                if (/^(_tmp-|\.tmp-)/.test(n)) leftovers.push(n);
            }
        } catch (e) { /* 目录不可读就跳过，不报 */ }
    }
    if (leftovers.length) {
        console.log('---------------------------------------------------------');
        console.log('⚠ 仓库内临时产物残留 ' + leftovers.length + ' 项（只提示不改退码；请移到仓库外或删除）：');
        for (const n of leftovers) console.log('   · ' + n);
    }
} catch (e) { /* 扫描失败不影响体检结论 */ }
if (OBSERVES.length) {
    console.log('---------------------------------------------------------');
    console.log('观察项（取证类探针，结果供人工研判；仅 gateSet 白名单内的项计退码）：');
    if (JOBS === 1) {
        for (const c of activeObserves) {
            const t0 = Date.now();
            let r;
            try {
                r = spawnSync(node, [...(c.nodeArgs || []), path.join(root, c.script), ...c.args],
                    { cwd: root, encoding: 'utf8', env: process.env, maxBuffer: 64 * 1024 * 1024 });
            } catch (e) {
                r = { status: 1, stdout: '', stderr: String(e && e.message || e) };
            }
            const code = (typeof r.status === 'number') ? r.status : 1;
            const key = pickKeyLine((r.stdout || '') + '\n' + (r.stderr || ''), code !== 0);
            const ms = Date.now() - t0;
            if (code !== 0) {
                if (isGate(c)) gateFailed++;
                observeFails.push({ name: c.name, code, key, hard: !!c.hard, gate: isGate(c) });
            }
            console.log('  ' + (code === 0 ? '🔎' : (isGate(c) ? '❌ exit=' + code : '⚠非门禁 exit=' + code)) + ' ' + c.name.padEnd(22) + ' ' + ms + 'ms  ' + key);
        }
    } else {
        await runList(activeObserves, true);
    }
    if (observeFails.length) {
        console.log('---------------------------------------------------------');
        console.log('⚠ 观察项 ' + observeFails.length + ' 项退出非 0（按现行 OBSERVES 口径不计退码，待人工研判）：');
        for (const f of observeFails) {
            console.log('   · ' + (f.gate ? '[硬门禁·计退码] ' : (f.hard ? '[确定型守门·建议升 CHECKS 开红] ' : '')) + f.name + '  exit=' + f.code + '  ' + f.key);
        }
        const observeRows = formatObserveRows(observeFails);
        if (observeRows.length) {
            console.log('🔎 观察项只读归因（health-red-attribution 分类器；不改退码，仅供研判）：');
            for (const r of observeRows) console.log(r.line);
        }
    }
}
process.exit(gateFailed ? 1 : 0);

