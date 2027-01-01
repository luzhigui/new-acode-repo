# Bug 回归台账（原「手测 Bug 归位清单」升级）

> 适用范围：用户反馈 / 体检发现的游戏 Bug（主代码修复、UI/演出/切片/检测链路都算）。
> 唯一导出工具：`tools/8038-bug-records.html` →「导出回归台账」，导出的 Markdown 行可直接贴到本文件「当前台账」。
> 记录页字段：状态（待处理 / 已确认 / 已修复 / 已加守门 / 自动化不在射程 / 不修/预期）、关联守门/规则/用例、修复提交、签名（同描述+同角色自动同签名，用于去重）。

## 执行铁律（后续所有会话必须遵守，2026-12-28 用户拍板）

1. **修完必须登记**：任何 Bug 修复同轮在本台账补一行，写清状态、关联守门/规则/用例、修复提交；不能只改代码不登记。
2. **「已修复」不等于收口**：修完必须有最小自动化回归（优先扩现有规则/自检，少新增体检格；硬门禁仍 ≤15）；确实自动化无法覆盖（音频/纯观感文案等）必须标 `自动化不在射程` 并写一句人工复核口径，不准留空。
3. **先补现场证据再谈修**：手测记录必须带切片（锚点时刻快照 + 锚点 facts + 日志原文 + 飘字/显示轨迹 + 复现种子/关卡/阵容）；切片缺召唤物、拿保存时状态冒充锚点时刻、actions 被 160 字截断均按缺陷处理。
4. **同类一次清完**：修一处必须全仓扫同模式（如广播监听归属、同 fact 重复渲染、回放提前剧透），同轮修完或在台账逐条写明不改理由。
5. **提交纪律**：只 `git add` 本轮具体文件，绝不 `-A`/`.`；提交前过 `node tests/undef-import-audit.mjs`、ESM 语法/链接门禁；涉及注册面/契约枚举/内容登记补跑 `node tests/registry-audit.mjs` 并贴实际输出；双推 `gh-ssh` 与 `origin`（gitee）。
6. **本台账不再停留在 2026-11-13**：旧表里「等用户贴 15 条原文」「UI/音频不在射程」是历史口径，已作废；新问题按下面台账持续追加。

## 当前台账（2026-12-28）

| 日期 | 状态 | 问题 | 关联角色/文件 | 关联守门/规则/用例 | 修复提交 | 签名/备注 |
|---|---|---|---|---|---|---|
| 2026-12-28 | 已加守门 | 雄鹰振翅缺攻击者守卫：雌鹰/队友/敌方任何单位命中都会触发雄鹰恢复公告，寒离飒一回合被白恢复两次 | 雄鹰 `modules/318-elite-mingjiao-eagle.js` | `9183-same-round-duplicate-pass.js V1.1.0`（核对最近攻击者=公告雄鹰，来源不符判红）+ `same-round-dup-pass-selftest.mjs V1.1.0` 正反用例 | `26825c6d`（攻击者守卫）；2026-12-28 规则补来源归属 | 已回归 |
| 2026-12-28 | 已加守门 | 回放提前剧透：雄鹰刚出手雌鹰就提前出场、死亡特效/终局血条在步首提前显形 | `player/504` `player/506` | `bug-evidence-selftest.mjs V1.0.0` 回放时序静态守门（召唤按日志行 `revealSummonedUnit`；整步 `syncStoreFromStep` 必须在日志循环之后；步首只补复活） | `27fb149e`（召唤/死亡按行落位） | 修复+守门 |
| 2026-12-28 | 已加守门 | Bug 切片角色名单只取 UI 前十，漏召唤物（雌鹰/雄鹰）；logCtx 聚焦不到时回退 names[0]，雌鹰问题被误标成寒离飒 | `modules/361` `ui/737` `ui/744` | `bug-evidence-selftest.mjs V1.0.0`（快照名单补召唤物、锚点单位不再误标）+ `ui/737` 读 battleStore 全量单位；`ui/744` 标「召唤」 | 本轮切片升级 | 已回归 |
| 2026-12-28 | 已加守门 | 切片 units 是保存时状态而非锚点时刻状态；第一条九阳切片锚点附近寒离飒血量 50→0→110→236 但 units 仍 190/190 | `player/504` `player/510` `modules/361` | 每条日志行播放前/后环形快照（before/after），日志 DOM 行带 `data-bug-log-no`；`bug-evidence-selftest.mjs` 验证按 battleLog 下标取回前后状态 | 本轮切片升级 | 已回归 |
| 2026-12-28 | 已加守门 | 切片 actions 只取保存时最近 5 条 fact，`compactFact` 从 JSON 160 字硬截断，相关「左拳·九阳」回复 fact 进不去/目标字段被截 | `ui/737` `modules/361` `ui/730` | `compactFactStructured` 按关键字段结构化精简、按锚点快照 `factIndex` 取 ±1/后2 条完整步内 fact；`bug-evidence-selftest.mjs` 验证 label/heal/hpBefore/hpAfter 保留且不硬截 | 本轮切片升级 | 已回归 |
| 2026-12-28 | 已加守门 | 切片无飘字/显示事件轨迹，无法判断「回复日志两行/回能量飘字两行」是 fact 重复、监听重复还是渲染重复 | `ui/730` `modules/361` | 订阅 `FX_SIGNALS` 伤害/治疗/攻防/技能飘字记环形轨迹（kind/uid/text/logNo/domLines）；`detectDuplicateUiTrace` + `detectDuplicateLines` 写入 `logCtx.duplicates`；`bug-evidence-selftest.mjs` 正反验证 | 本轮切片升级 | 已回归 |
| 2026-12-28 | 已加守门 | 锚点可点到 `- - - - -` 分隔线；手动锚点 `nos` 是 DOM 下标、自动抓取 `nos` 是 battleLog 下标却共用字段；面板文案写「前8+后2」实际 30+5 | `ui/733` `ui/730` | 分隔线不选并自动吸附最近正文行；`indexBasis` 标明 `battleLog`/`dom`，DOM 行优先读 `data-bug-log-no`；提示文案按 `LOG_CTX_BEFORE/AFTER` 实时拼 | 本轮切片升级 | UI 静态核对 |
| 2026-12-28 | 已加守门 | 常规 18 场基线抽不到 carry 雄鹰，稀有组合规则 skip 被当成 pass（没抽到=假绿） | `tests/health-rules/9183` | `tests/bug-targeted-replay.mjs V1.0.0`（固定 4 人空 5 号位带 carry 强制召雄鹰，solo 分支补雌鹰；命中才 PASS，没抽到判 FAIL；已挂 run-all OBSERVES+hard） | 本轮守门补强 | 已回归 |
| 2026-12-28 | 已修复 | Bug 记录只有本机 localStorage 最多 60 条，无状态标签/去重/关联提交或规则/导出到仓库台账 | `tools/8038-bug-records.html` `ui/742` `ui/739` `modules/361` | 8038 与游戏内列表均带生命周期状态；8038 支持状态/关键词筛选、同签名重复提示、关联守门/修复提交、导出回归台账 Markdown；`bugSignature/normalizeBugStatus` 离线自证 | 本轮治理升级 | 流程闭环 |
| 2026-12-28 | 已加守门 | 众志成城补员召出第二只寒离飒时，两套技能卡都用 `findAlive` 绑到第一只：单次命中双触发九阳/寒冰，出现两行回复日志、两行飘字并真实双回血（110→173→236） | `modules/319-elite-mingjiao-hanlisa.js` | `bug-targeted-replay.mjs V1.1.0` 同名双寒离飒自检（各绑各的实例，单次命中至多一份九阳回血且不串另一只） | 本轮修复 | 已回归 |
| 2026-12-28 | 已加守门 | 鹿杖客「毒爆」/鹤笔翁「喂毒」海克斯钩子裸挂模块顶层 `registerSettlementHook`，第1回合 `installRoundMechanics` 执行 `eventBus.clearAll()` 后被永久清光：玩家选了这两个专属海克斯整局从未生效（实测层数不涨、毒爆不引爆） | `modules/307-elite-imperial.js` | `bug-targeted-replay.mjs V1.2.0` 毒爆/喂毒跨 clearAll 自检（installRoundMechanics 后两 key 钩子均在位，喂毒 3→4 层、毒爆引爆扣血并清毒；已咬红旧代码判红） | 本轮修复 | 已回归 |
| 2026-12-28 | 不修/预期 | 【已撤回·非 Bug】上轮误把「周颠把『癫』传出去后自身不再携带」当缺陷改成「源头留源副本」；同日老板定调「周颠传递癫出去后自己没有」是正确设计（跨完即移交），已回退误修改动并撤掉周颠常驻自检 | `modules/333-elite-mingjiao-crazy.js` | `bug-targeted-replay.mjs` V1.2.1 已移除周颠源头常驻自检（保留毒爆/喂毒与木桩两组） | 回退至 V1.4.2 | 撤回误修 |
| 2026-12-28 | 已加守门 | 木桩弟子代受过滤器跨敌我替换候选位并写脏标记：合并池（如癫不分敌友池）把同列敌方张三丰从候选池替换消失、木桩重复占位，`_woodShareFor` 混入敌方名字且未打木桩时只在 buildAttackGroup 清导致跨攻击残留，战报「挡在…身前」串名（上游 27bd4ad0 把 340 旧版迁入 381 积木时漏同步，本轮已同步修 381） | `modules/340-common-mech-disciples.js` `modules/381-effect-blocks.js` `core/259-attack-group.js` `core/256-attack-target-prep.js` | `bug-targeted-replay.mjs V1.2.1` 木桩代受边界自检（合并池敌方候选保留、标记不含敌方名、非目标残留离开选目标即清；259 按实时同列同队队友生成名单；已咬红旧代码判红） | 9dfe2618 + 本轮 381 同步 | 已回归 |
| 2026-12-28 | 自动化不在射程 | BGM/语音/纯字色等纯观感项无客观自动化判据 | 音频/UI | 记录页标 `自动化不在射程` 并写人工复核口径；切片升级后至少能带锚点快照/显示轨迹辅助人工复核 | — | 不阻塞 |
| 2026-12-28 | 已加守门 | 飞行·凌空奥义被错误接进闪避规则：实际给闪避率 +30%，且只在命中/闪避时扣层，与设计「敌方下三次攻击未命中 +30%、每次攻击都消耗一层」不符 | 通用奥义 / `core/246-battle-relations.js` `core/258-attack-hit.js` `modules/373-energy-ult.js` `modules/315-elite-sixsects-tangwenliang.js` | `tests/energy-ult-case.mjs V1.0.2`：getMissBreakdown 带 target 得「凌空×3」+30%、258 传 target 并在攻击入口扣层、373 不再挂闪避规则；唐文亮同归于尽反噬同步按层算未命中并扣层 | `c58e626a` | 整份用例 24/24 全绿 |
| 2026-12-28 | 已加守门 | 空闻业火焚身不给任何一方回能（上轮口径过度）；应为敌我双方中招掉血都按受击回 3~6 能量（含空闻自己） | 空闻 / `modules/373-energy-ult.js` | `tests/energy-ult-case.mjs V1.0.2` K373q 动态守门：真实回合钩子下 `HP_LOSS_APPLIED` 业火焚身对己方空闻与敌方中招掉血都回 3~6 能量 | `c58e626a` | 修复+动态回归 |
| 2026-12-28 | 已加守门 | 张无忌专属奥义「九阳大成」注册在技能卡迁移时被误删（仅剩未使用 import），满 100 能量无专属奥义可放，energy-ult-case 张无忌用例基线红 | 张无忌 / `modules/320-elite-mingjiao-zhangwuji.js` | `tests/energy-ult-case.mjs V1.0.2`「K373 张无忌·九阳大成」真触发 + 公告标记 + 醒目渲染 + 能量清零；全套 24/24 全绿；`manifest.json` 同步指纹 | `9e8761c7` | 修复+守门 |
| 2026-12-29 | 已加守门 | 周芷若白骨爪寒毒命中未致死的明教单位后下回合防化弟子不回血：① 挂毒前不查毒素免疫、不调拦毒记账，免疫目标被硬挂 `_baiGuHanDu`，回血要拖到再下一回合「拦毒补给」才兑；② 防化「解毒转化」清毒名单漏 `_baiGuHanDu` | 周芷若/防化弟子 `modules/374-songqingshu-handlers.js` `modules/340-common-mech-disciples.js` | `bug-targeted-replay.mjs V1.2.2` 白骨爪寒毒×防化自检（免疫目标不挂毒+未附着公告+当场拦毒记账+下回合拦毒补给回血；解毒转化能清 `_baiGuHanDu`；已咬红旧代码判红） | `5cf5e6a7` | 修复+守门 |
| 2026-12-29 | 已加守门 | 体检夹具 `forced-case-normalize` 的 `FORCE_KEYS`/`RESET_VALUE` 漏 `forceSoloWeakElite`：`normalizeForces` 遇该键直接抛「未登记强制开关」，`resetForces` 不复位 → `rules-replay`/`fact-emission-census`/`stat-decl-vs-actual-check` 跨场残留上一场「弱精英单挑」状态 | 体检夹具 `tests/_lib/forced-case-normalize.mjs` | `forced-case-reset-selftest.mjs`（FORCE_KEYS 10 = RESET_VALUE 10、键集双向相等、复位值 types 合 schema）+ `force-switch-registry-drift-guard.mjs` Z11（未登记 4→3，真源收编后棘轮仍 TRIP） | 8ecb70a6 | 修复+守门 |
| 2026-12-29 | 已修复 | CLI 跑批器 `balance` 命令按 50 场拆片但 worker 无 startIndex，每片从同种子重开：400 场实际只跑 50 场重复 8 次；且 `hexEnabled` 写死 false，无法复现网页 809 默认双海克斯 | `tools/8019-cli-bench.mjs` | 每格改为与 809 同口径单 job 整批；新增 `--hex`（配 `--enemy-hex` 即双海克斯）。自动化不在射程；人工复核：`balance --runs 100 --seed 20261229 --hex --enemy-hex` 展开 16 片且每格独立 100 场，与网页 809 同种子同勾选对齐 | 本轮 | 已修复 |
| 2026-12-29 | 已加守门 | 飞行·凌空扣层顺序 off-by-one：先扣层再算未命中，3 层只有前 2 次吃到 +30%，第 3 次失效；必中分支也先扣层 | 通用奥义 / `core/258-attack-hit.js` `modules/315-elite-sixsects-tangwenliang.js` | `tests/energy-ult-case.mjs V1.0.4` K373s 动态守门：3 层逐次固定掷 20 均未命中且层数 3→2→1→0（旧代码第 3 次命中必红）；唐文亮同归于尽反噬同步改先算未命中后扣层 | 本轮 | 修复+动态回归 |
| 2026-12-29 | 已加守门 | 空性「以武会友／金刚怒目」技能卡迁移丢出手人判断：全场任意命中（含空性挨打、别人击杀别人）都触发成长，阵亡单位也吃到血上限回复刷屏 | 空性 `modules/346-elite-sixsects-kongxing.js` | `bug-targeted-replay.mjs V1.2.3` 空性·以武会友出手人守卫自检（他人命中不触发、空性本人命中才 +4攻+4防+成长日志；旧代码判红） | 本轮 | 修复+守门 |
| 2026-12-29 | 已加守门 | 成昆幻影伪装缺「被模仿者本人攻击成昆时识破并造成 ×1.1 伤害」：识破只改回目标没加伤害倍率 | 成昆 `modules/307-elite-imperial.js` `infra/101-event-bus.js` `content/001-game-data.json` | `bug-targeted-replay.mjs V1.2.3` 成昆·识破幻影×1.1 自检（识破声明 dmgMultiplier 1.1 + 标签「识破幻影」、非模仿对象不触发、非成昆不触发） | 本轮 | 修复+守门 |
| 2026-12-29 | 已加守门 | 战斗步末/收尾 inalizeDeaths 静默杀人漏写 UNIT_DEATH（终局阵亡无死亡事实、无演出），
esolveDeaths 仅认 pending 标记漏掉 hp<=0 单位 | core/210-battle-round.js core/213-battle-attack-edge.js core/255-round-end.js | 死亡统一走 
esolveDeaths，两次快照与循环均纳入 hp<=0；	ests/stage-fact-slice-probe-selftest.mjs + 
ules-replay 阶段契约/死亡演出规则 | 本轮 | 已回归 |
| 2026-12-29 | 已加守门 | 空智奥义·醍醐灌顶恢复行动力但公告缺 
estoreActed:true，体检误判同回合重复 PASS | modules/341-common-mech-kongzhi.js | announce 透传 
estoreActed:true；9183-same-round-duplicate-pass 复测 seed6 s2 不再误报 | 本轮 | 已回归 |
| 2026-12-29 | 已加守门 | 宋青书苦练事实缺 unitUid、成昆现形改名后按名字对账错位；小昭飞回事实缺 sisterMaxHp，飞回规则误报 | modules/374-songqingshu-handlers.js modules/322-elite-mingjiao-xiaozhao-sister.js | kuLian 带 unitUid/unitName，BUTTERFLY_RETURN 补 sisterMaxHp；9118/9009 走事实时间线与 uid 对账 | 本轮 | 已回归 |
| 2026-12-29 | 已加守门 | 战斗步末/收尾 finalizeDeaths 静默杀人漏写 UNIT_DEATH（终局阵亡无死亡事实、无演出），resolveDeaths 漏掉 hp<=0 单位 | `core/210-battle-round.js` `core/213-battle-attack-edge.js` `core/255-round-end.js` | 死亡统一走 resolveDeaths，两次快照与循环均纳入 hp<=0；`tests/stage-fact-slice-probe-selftest.mjs` + `9186` 阶段契约与 `9176` 死亡演出 | 本轮 | 已回归 |
| 2026-12-29 | 已加守门 | 空智奥义·醍醐灌顶恢复行动力但公告缺 restoreActed:true，体检误判同回合重复 PASS | `modules/341-common-mech-kongzhi.js` | announce 透传 restoreActed:true；`9183-same-round-duplicate-pass` 复测 seed6 s2 不再误报 | 本轮 | 已回归 |
| 2026-12-29 | 已加守门 | 宋青书苦练事实缺 unitUid，成昆现形改名后按名字对账错位；小昭飞回事实缺 sisterMaxHp，飞回规则误报 | `modules/374-songqingshu-handlers.js` `modules/322-elite-mingjiao-xiaozhao-sister.js` | kuLian 带 unitUid/unitName，BUTTERFLY_RETURN 补 sisterMaxHp；9118/9009 走事实时间线与 uid 对账 | 本轮 | 已回归 |
| 2026-12-30 | 已加守门 | 空性以武会友对同击已击杀但未结算(0血、alive=true)的召唤物加成长/回复，随后仍阵亡（9111 真缺陷） | modules/346-elite-sixsects-kongxing.js | 目标成长前补 hp>0 判定；9111 实测 seed8/9 s2-3 pass=11 fail=0 | 本轮 | 已回归 |
| 2027-01-01 | 已加守门 | 空智偷学「性奋」再装一份 handler，回合开始与宋青书本体同时执行导致同回合双授予/双快乐回复（9033 真缺陷） | modules/374-songqingshu-handlers.js | 回合授予回调遇 decl.stolenBy 直接跳过；9033 实测 seed8/9 s3-4 pass=5 fail=0 | 本轮 | 已回归 |
| 2027-01-01 | 已加守门 | 嗜血狂刀吸血体检规则 9032 两处口径假红：同名单位/多次攻击展示伤害被 hpBonus 抵扣为 0 时只按名字配对会错配弱击；断锤三式 `_dmgCap` 禁疗导致正原值实落 0 被当成 dmg=0 非法归零 | tests/health-rules/9032-bloodthirst-leech.js | 9032 V6.1.25：伤害配对加 uidA/uidD 过滤并取同候选最大伤害作上限，+0 识别 `healActual=0 && healNominal>0 && hpBefore==hpAfter`；seed8/9 s2/s6 实测 pass=11 fail=0，正反样本 4/4 PASS | 本轮 | 已回归 |
| 2027-01-01 | 已加守门 | 九阳神功回复量规则系统性假红（比例硬编码 12% / 按序号配对 log-fact 两表错位 / 溢出盾同 uid 扣≤3 漏配）：全量回放 9024 判红 31 场 | 张无忌九阳（content healMaxHpPct 0.16）+ `tests/health-rules/9024-jiuyang-heal-pct.js` | `9024-jiuyang-heal-pct.js V6.4.2`（比例读 content 真源、逐 fact 归因、溢出盾一对一按应发额配对、文案按(heal,hpBefore,hpAfter)对账、`--selftest` 8/8 PASS） | `2ff6e28f` | 体检规则判据修复；全量回放 9024 pass=139 fail=0 |
| 2027-01-01 | 已加守门 | 9175/9131 把周芷若掌门傀儡策反换边（颜垣改敌方阵营）误判为团灭后继续行动 / 终局全链竞争：终局原阵营0活是因为被策反，不是真团灭 | `tests/health-rules/9175-wipe-must-end.js` `tests/health-rules/9131-battle-end-race.js` | 9175 V1.1.9 / 9131 V1.1.2：按 `skillAnnounce` note 同时含掌门傀儡+被策反为傀儡且 data.camp 为 ally/enemy 收集 defections，死亡后同阵营换边豁免团灭判定；`--selftest` 3/3、2/2 PASS；干净树 @e49c9a0f `SEEDS=5,17 STAGES=2` → 团灭后不得继续 pass=16 fail=0、终局全链与复活判死竞争 pass=18 fail=0 | `0a0ca931` + `24678c2e` | 已回归（seed17 s2 假红清零） |
| 2027-01-01 | 已加守门 | 9081 血量链断点系统性假红：鹰王威压 refreshMaxHp 静默等比缩血（仅 skillAnnounce line:false 无战报行）与断锤三式自保压血保留 6 点生命，旧规则当账外血量变化判红 | `tests/health-rules/9081-cross-group-hp-trajectory.js` | 9081 V1.0.8：扫 skillAnnounce 血上限/生命上限下降并提取目标名入 shrinkNames，相邻链断且明文含目标名清基线；断锤三式/屹立不倒预扫 clearUnit；`--selftest` 4/4 PASS；干净树 `SEEDS=2 STAGES=1` → 同回合相邻同目标血量链连续性 pass=12 fail=0 skip=5 | `e49c9a0f` | 已回归（误报清零，不放宽真断链判红） |
| 2027-01-01 | 已加守门 | 9036 流星溅射成长同一笔发两遍误报：旧判据按过滤后 rows 相邻判重复，把三次独立攻击各 1 个存活溅射目标合法各 +2 误判为重复 fact | `tests/health-rules/9036-meteor-growth-dup.js` | 9036 V1.2.1：rows 保留原始 fact 下标 idx，仅 rows[b].idx===rows[b-1].idx+1 且同名同成长量才判重复；`--selftest` 3/3 PASS；干净树 `SEEDS=2 STAGES=1` → 流星溅射成长渲染形态(单位名/重复) pass=17 fail=0 skip=0 | `0a0ca931` | 已回归（真重复 fact 仍判红） |
| 2027-01-01 | 已确认 | 主代码回合末死亡结算晚于 ROUND_END：空闻在 ON_ROUND_END(forced) 冷谦反噬 9→0 挂 _pendingDeath，但 core/255 finalizeRoundEnd 先 pushFact(ROUND_END) @886 后才 resolveDeaths @892，死亡演出被拆到下一帧（#518 seed5 s2，9087/9176 同源） | `core/255-round-end.js` `finalizeRoundEnd` | 9176-death-has-show / 9087 / 规则回放 seed5 s2；建议最小改法：把 resolveDeaths(A,B,ctx.log) 移到 pushFact(ctx.log,FACT_TYPES.ROUND_END,{round:ctx.round}) 之前 | —（转用户修主代码，体检侧未改） | 待主代码落地后复跑 #518、9087、9176 |
| 2027-01-01 | 已确认 | 主代码回合末判胜早于收尾钩子落地：core/255 finalizeRoundEnd 在 makeStep 前已判 winner=null；随后 core/210 收尾步 makeStep 的 drain 钩子（寒离飒蓄意轰拳）把周芷若打到0血，同一步出现 unitDeath 与 roundEnd 但 winner 仍 null，第10回合才判明教胜（#504 seed12 s4，9175 fail=1） | `core/210-battle-round.js` 回合收尾 `core/255-round-end.js` `finalizeRoundEnd` | 9175-wipe-must-end seed12 s4：`pass,skillAnnounce,unitDeath,…,roundEnd` 同一步 winner=null；第9回合末敌方7人全 alive=false 且无 holyFireLedger pending；建议把收尾 pending 死亡落地/判胜顺序统一到 makeStep 收尾钩子之后再判 | —（转用户修主代码，体检侧未改） | 待主代码落地后复跑 #504 seed12 s4 |
| 2027-01-01 | 已加守门 | 飞行·猎杀成长公告缺击杀当刻乘区，9166 用终局乘区倒推 +3×终局mul 系统性假红 23（终局乘区随后被背水/摄魂等改写） | `modules/379-elite-shared-effects.js` `tests/health-rules/9166-d10-flyer-kill-growth.js` | 9166 V1.2.2：成长增量期望改按公告随附 d.atkMul（+3×当刻乘区），缺 atkMul 老事实回退终局乘区；--selftest 7/7 PASS | `601fd209` | 已回归（全量 9166 pass=59 fail=0） |
| 2027-01-01 | 已加守门 | 概率连击：永久 buff 双方 handler 各掷一次（双倍概率+双横幅）、SPIDER/DOUBLE fact 缺 unitUid、蝶变横幅缺名致规则 infer 错归因，9027 共 14 fail | `core/230-battle-role-hooks.js` `core/204-buff-system.js` `render/411-facts-misc.js` `render/412-facts-stat.js` `core/209-battle-attack.js` `core/258-attack-hit.js` `modules/323` `modules/342` `tests/health-rules/9027-double-strike.js` | 9027 V7.0.0 改 fact 流判据（uid 归因+正反 11 牙）；主代码：230 永久匹配限本侧 allyTeam、各 fact 补 unitUid/doubleStrikeName/doubleStrikeNames、immune/miss fact 补 attacker.uid；--selftest 11/11 PASS | `ac059200` | 已回归（全量 9027 pass=59 fail=0） |
## 使用说明（给后续会话）

- 用户报 Bug → 先保存记录（带切片）→ 在 8038 标 `待处理/已确认` → 定位修复 → 补最小回归（规则/自检/静态守门，或写明不在射程）→ 标 `已加守门/自动化不在射程` 并填 `fixCommit`、`guard` → 8038「导出回归台账」贴回本文件。
- 体检若在回放中命中主代码问题：按 `06 体检协议.md` / `.workbuddy/skills/guangmingding-health-run/SKILL.md` 直接最小修改主代码，同时在本台账登记；不要只修不登记，也不要只登记不修。
- 新增检测能力优先补现有规则/自检或 OBSERVES，不轻易新增硬门禁；任何新守门必须能造红自证（正反夹具），否则不算守门。
