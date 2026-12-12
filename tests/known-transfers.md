# 体检已知转交清单（known transfers）

> 2026-10-17 第 97 轮建立。背景：审核发现「转交中的项与真回归同为 ❌」会侵蚀红线威信
> （狼来了）——本清单把"已定位根因、转交块已写、等主代码侧落地"的项与"真回归"分开显示。
>
> **规则**：
> - 登记条件：根因已坐实（有打桩/实证）+ 转交块已写入 `tests/体检迭代日志.md` + 不是体检自己能修的。
> - 转交态显示为 ⚠️（rules-replay）/ 在 run-all 汇总里注明，**不计入退出码**（转交中 ≠ 体检坏）。
> - 主代码侧落地后**立即划掉**（改本文件 + 复跑转绿）；划掉前每轮 rules-replay 都会带出它，不会烂尾。
> - "等用户定夺"的项（基线/金样）也登记在此，状态标 `待定夺`——同样不染红主线，但每轮可见。

## 一、转交中（等主代码侧落地）

| 规则/检查项 | 根因（一句话） | 转交块位置 |
|---|---|---|
| 庄铮断锤三式保命与承伤上限(回归) | 【第192轮登记·主代码侧】**断锤保命落血 ≠ content 契约「保留 {keepHp} 点生命」**：保命只保证「不低于 keepHp」（`modules/337` 的 `if (self.hp < keepHp)`），而 `refreshMaxHp` 的等比缩按 `newMaxHp/oldMaxHp` 缩血——有 maxHp 加成（carry / 蝶变附身 / 众志补员）时 `maxHp = (keepHp+加成)×倍率 > keepHp`，缩完的 hp 仍高于 keepHp ⇒ 补血分支不触发 ⇒ 实测庄铮停在 **15.2/26**（触发前 hp 38.05 / maxHp 65）与 **24.5/36.4**（hp 99.67 / maxHp 147.9），keepHp=6。⇒ 播报「保留 6 点生命」与面板双双失真，且多扛 2.5 倍血量（设计是 6 点、可被连击磨死）。转交主代码：`modules/337` 的 `triggerDuanChui` 里把补血条件由 `self.hp < keepHp` 改成「精确收到 keepHp」（正负都收，等比缩后统一收到 keepHp）。转交块 **T-DZC-1**（完整最终代码见迭代日志「第192轮·转交块 T-DZC-1」）。 | 迭代日志「第192轮·转交块 T-DZC-1」/ 本表（第192轮） |
<!-- EXIT: modules/337 断锤保命落血改成精确收到 keepHp 落地后，本规则复跑转绿即可销项 -->
| **入口路径强制：裸推 fact 新增 2 处** 【第 210 轮登记·主代码侧】 | `entry-path-guard.mjs --enforce` 报「新增 2 / 已还清 0 / 存量 148」。两处都是主代码绕过 `pushFact` 入口直接 `log.push({factType, data})`：① `core/209-battle-attack.js` L423 `log.push({ factType: FACT_TYPES.IMMUNE, data: immuneFact })`（基线 8 → 现 9）；② `core/213-battle-attack-edge.js` L158 `log.push({ factType: FACT_TYPES.SUMMON_DEAD, data: {…} })`（基线 1 → 现 2）。`pushFact` 实作就是 `log.push({factType,data})` 一行（`infra/102` L108-111），**语义逐字等价**，改过去不动任何行为。夜间铁律不许动主代码，故只登记不改。修法：两处换成 `pushFact(log, FACT_TYPES.X, data)` 并 import。 | 本表（第 210 轮） |
| ~~蝶血 fact 渲染走错分支（新，待定位）~~ **【第 211 轮定性】口径错配，非缺陷** | 第 210 轮「渲染走错分支」的定性**作废**：18 条「渲染数值与 fact 不一致」逐条复现后，全部是**断言拿错了比对方**——旧断言用 `factData.leechVal`（声明期 `previewHeal` 预演值），而 `render/413 healDisplay` 在 factData 有 `healActual` 时显示的是**实落值**（`core/217` LEECH handler L157-160 回写）。三类成因全部实测：① 满血/缺口夹取（seed=8 s1 r7，healActual=0、预演 36）；② 同帧前序回血/受击导致快照余量漂移（seed=6 s4 r7、seed=16 s1 r13/r14，余量 14/20/13 与实落 14/19/13 逐一吻合）；③ 截脉/寒毒打折（seed=4 s6 r27 减疗 66%）。已改 `tests/xiaozhao-brother-leech-case.mjs V1.1.0` 按落地值比，并**新增三条更严的硬判据**（实落非负整数 / 不得超预演+1 / 少报必须有 mods 或 nominal 夹取作证），双向打桩已验有牙（渲染 +3 ⇒ 红 26 项；healActual -2 ⇒ 红 24 项，均还原）。主代码无缺陷。 | 迭代日志「第 211 轮·§三」 |
| **妹背水掷骰吸血不写账本（蝶血 107 项红的真因）** 【第 209 轮登记·主代码侧真回归】 | 上游 11-11 `b70b22d` 新增 `modules/324 V1.4.0`「攻击经济互斥掷骰」：每次攻击后 50% 连击一刀 / 50% 吸血 80%。吸血分支（`onDamageLeech` 尾部）**发出了** `FACT_TYPES.BLOOD_THIRST_LEECH`（`factData.isBrother=true`），但**漏了** `recordHpAudit(unit, 'bloodthirstLeech', ...)` —— 同目录 `core/204` 的嗜血两个分支（L435 / L446）都是「发 fact + 记账本」成对写，本文件全篇 `recordHpAudit` 出现 **0** 次。后果：战报有回血、账本 `_audit.hp['bloodthirstLeech']` 恒空 ⇒ `xiaozhao-brother-leech-case` 的「账本无同值 bloodthirstLeech 记录」107 项全红（第 208 轮 5 项 → 本轮 107 项，命中数 52 → 133，是因上游把「妹背水后不吃团队海克斯」的团队通道闸掉、妹的吸血全部改走本条新通道所致，**不是规则误报**）。★ 规则侧判据一字未改：账本对账是「fact / 渲染 / 账本三对照」里本来就有的第三条腿，删它等于放水。转交主代码：`modules/324` L159 之后补一行 `recordHpAudit(unit, 'bloodthirstLeech', rawLeech, '妹背水吸血');`（若为与 204 同口径，rawLeech 应改用落地值 `previewHeal(unit, rawLeech)`，两处必须同源）。**第 210 轮复核更新**：上游 `f46849fd8` 仍未补账本，本轮实测红项 107 → **113**（命中 133 → 138）。 | 迭代日志「第 209 轮·转交块二」/「第 210 轮·§2」 | | 上游 11-11 `b70b22d` 新增 `modules/324 V1.4.0`「攻击经济互斥掷骰」：每次攻击后 50% 连击一刀 / 50% 吸血 80%。吸血分支（`onDamageLeech` 尾部）**发出了** `FACT_TYPES.BLOOD_THIRST_LEECH`（`factData.isBrother=true`），但**漏了** `recordHpAudit(unit, 'bloodthirstLeech', ...)` —— 同目录 `core/204` 的嗜血两个分支（L435 / L446）都是「发 fact + 记账本」成对写，本文件全篇 `recordHpAudit` 出现 **0** 次。后果：战报有回血、账本 `_audit.hp['bloodthirstLeech']` 恒空 ⇒ `xiaozhao-brother-leech-case` 的「账本无同值 bloodthirstLeech 记录」107 项全红（第 208 轮 5 项 → 本轮 107 项，命中数 52 → 133，是因上游把「妹背水后不吃团队海克斯」的团队通道闸掉、妹的吸血全部改走本条新通道所致，**不是规则误报**）。★ 规则侧判据一字未改：账本对账是「fact / 渲染 / 账本三对照」里本来就有的第三条腿，删它等于放水。转交主代码：`modules/324` L159 之后补一行 `recordHpAudit(unit, 'bloodthirstLeech', rawLeech, '妹背水吸血');`（若为与 204 同口径，rawLeech 应改用落地值 `previewHeal(unit, rawLeech)`，两处必须同源）。 | 迭代日志「第 209 轮·转交块二」 |
| **蝶血账本断言在 113/138 条上恒空：324 背水路径不落账（第 211 轮登记的同一根因，第 212 轮给出量级）** 【第 212 轮·主代码侧】 | `modules/324 onDamageLeech` 只 push `BLOOD_THIRST_LEECH` 声明、不写 `recordHpAudit`，而本用例旧版读的是「小昭·妹终局账本」且只比 `leechVal`。第 212 轮实测：140 场 138 次命中里 **112 次走 324 背水路径**（命中当帧 `_brotherLastStandLeech=0.8`）、26 次走 core/204 嗜血路径。旧版对这 112 条读的是注定为空的数组，报红 112 项事实上**不是「账本写错」而是「这条路径没有账本」**，两者混在一起无法分诊。第 212 轮起用例按路径归因：324 路径单独计数并在结论行显式打印「账本侧仍是盲区」，不计红；204 路径仍严格对账（步内账本必须有同值条目，删账本打桩 ⇒ 立即报红）。转交主代码修法不变：`modules/324` L159 后补 `recordHpAudit(unit, 'bloodthirstLeech', <落地值>, '妹背水吸血')`，落地值须与 `factData` 同源（建议直接用 `healActual` 回写后的值，避免又造一处预演/落地口径分叉）。 | 本表（第 212 轮）+ 迭代日志「第 212 轮·§二」 |
| **蝶血满血吸血实落 +1（hp 实数残渣）** 【第 211 轮登记·主代码侧显示瑕疵】 | 吸血在 `hp` 已等于 `maxHp` 但 hp 本身带小数残渣时（实测 hp=437.5 / maxHp=437.5），`previewHeal` 按 `floor(min(applied, maxHp-hp))=6` 给预演值，而 `core/217` 的 `healActual` 取「落地后 hp − 落地前 hp」再 `Math.round`，把 437.5→437.5 这类不该增的血也四舍五入出 1 ⇒ 战报显示「吸血+7」而预演只有 6。140 场样本里 2 例（seed=2 s2 r34、seed=6 s4 r6）。纯显示偏差、不改血量。转交主代码：`healActual` 的取整口径与 `previewHeal` 对齐（同用 floor），或把 hp 残渣在结算前归一到 0.1 格。体检侧已按 ±1 容差放过并在判据④中要求「超预演 +1 必须有 nominal 夹取为据」，不算放水。 | 迭代日志「第 211 轮·§三」 |
| **SPIDER_EGG（蜘蛛卵结茧属性）契约零触发** 【第 209 轮登记·覆盖缺口】 | 第 207 轮转交的 `decideSpiderTier` 签名问题**已在主代码落地**（modules/323 V1.2.5 增 `hpBefore` 入参、判定改「先致死后阈值」，`spider-tier-leap-guard` 三项全 PASS）。契约仍零触发**不是同一根因**：结茧只走 `ON_BEFORE_DEATH`（modules/323 L314），且需 ① 本击是毒/反伤致死（正常攻击致死改走飞天致死档）② `_spiderTriggered40/70` 均未消耗（否则飞天先接住）③ `_noFlyNoEgg` 未置位。三条件齐发是稀有形态，`FORCED_CASES` 现有 `seed 17 stage 1/4 + force:'brother'` 两场也未凑到（单跑该两场实测 `SPIDER_EGG 声明 0 条`，group `spiderEgg` 账本零出现）。**静态链路已复核完整**：`resolveDeaths`→`ON_BEFORE_DEATH`→`toSpiderEgg`→`pushSkillAnnounce(..., {eggAtkDelta, eggDefDelta})` 载荷与契约 `extract`（`skillName==='蜘蛛卵'` 且 `eggAtkDelta/eggDefDelta` 非零）逐字段对得上，不存在「装配/字段路径错误」。⇒ 归的是**样本覆盖缺口**，非机制坏；契约与判据一字未改。 | 迭代日志「第 209 轮·转交块一」 |
| 张三丰核心机制回归(严阵以待/如沐春风/生生不息) | 众志成城补员召出的张三丰克隆，组件 register 只绑第一个克隆，计数断档（count 到 3 停）⇒ 坚阵以待永不触发 | 迭代日志「第 97 轮补记四」 |
| ~~张三丰生生不息回合开始触发缺失(回归)~~ **【登记撤销 第 187 轮】** | 2026-11-07 补做「收缩基线须同步本表」（rule-branch-idle-selftest.mjs L79 的明规，第 186 棒只收缩了 BITTEN_BASELINE、漏了这里）：该条红经 142 V6.1.11 证实为**规则自身假阳性** —— 张三丰可被众志成城中途召唤，旧判据把进场前回合也算作「缺生生不息」；补 activeFrom 后标准样本零报 ⇒ 非主代码缺陷，转交豁免失去依据。撤销后 142 恢复作证资格（否则变异树里它报红仍被标 ⚠️ 而排除），**判定阈值一字未改，只是去掉一条过期豁免**。141「张三丰核心机制回归」仍 fail>0、根因未销，登记保留。 | 迭代日志「第 97 轮补记四」/ 第 186·187 棒 |
| ~~唐文亮冲刺落地(回归)~~ **【已闭环 第 115 轮】** | （原根因：拽位遇免疫者静默失败但报幕仍宣称）并行会话 9406a6c/a74dbe6 已按第 114 轮转交块落地「照实报幕」（拽成功写「拽至N」、免疫写「纹丝不动」），规则复测 21/0 转绿；本轮另修掉规则自身 3 类假红（隐形位移致站位回溯失真/反手冲刺补一刀延迟致目标认错/召唤多实例按名认错），见 V1.1.3 | 迭代日志「第 114/115 轮」 |
| ~~unity（众志成城攻防乘阶，2044 条词条）~~ **【已闭环 第 98 轮 f7b3dc3】** | core/04 applyUnityBonus 纯 addMod 无声明侧 fact，体检无可比对物 | 迭代日志「第 97 轮补记五」 |
| ~~lastStand（背水一战残血增伤，83 条词条）~~ **【已闭环 第 98 轮 f7b3dc3】** | core/04 纯 addMod 无声明侧 | 迭代日志「第 97 轮补记五」 |
| ~~twDash（唐文亮冲刺转战士，6 条词条）~~ **【已闭环 第 98 轮 f7b3dc3】** | modules/26 addRoleBonus 纯 addMod，ROLE_CHANGED 只带总值不带增量 | 迭代日志「第 97 轮补记五」 |

| ~~张无忌九阳神功回复量(回归)~~ **【已闭环 2026-10-22 主代码落地】** | 治疗家族·账本口径 12 处之一（core/15 九阳 recordHpAudit 改记落地值 + previewHeal 出口 floor）；用户 2026-10-22「你自己改吧」授权直接落地，stat-decl 13 治疗契约偏差全 0、EXIT=0 | 本会话（对话中给出的转交块） |
| ~~嗜血狂刀吸血(回归)~~ **【已闭环 2026-10-22 主代码落地】** | 治疗家族·账本口径 12 处之一（core/04 嗜血 ×2 分支 recordHpAudit 改记 leechVal 落地值）；同上授权落地 | 本会话（对话中给出的转交块） |
| ~~韦一笑蝠影汲血吸血(回归)~~ **【已闭环 第 122 轮·规则侧口径修正，非主代码改动】** | **第 115 轮转交块的定性是错的**：真因不是「max(1) 漏守」，而是**满血落地归零**——core/15 rawHeal = max(1, floor(dmg×ratio)) 恒 ≥ 1，随后过 previewHeal 夹 `maxHp-hp` 缺口（core/13），满血时缺口 0 ⇒ 落地值 0。实证（seed=4 stage=2 父攻击快照）：r22/r23 韦一笑 hp=maxHp=25（满血）→ heal=0、上限不变；r24 hp=16/25（缺口 9）→ heal=1、上限 25→26。规则 159 V1.1.0 已按落地口径收紧（新增「heal ≤ 缺口」「非负整数」「heal=0 必须满血或抑疗可证」三条硬判据），满血误报 31 场归零、仍带牙（去掉 max(1) 打桩 ⇒ fail 0→6）。**主代码侧无缺陷，转交销项**；衍生一个设计问题转「待用户定夺」：满血时是否也该按 heal 抬上限（现行为：满血不抬） | 迭代日志「第 122 轮」 |
| ~~张无忌九阳神功回复量(回归)~~ **【已闭环 2026-11-14 主代码落地】** | **第 185 轮重新登记（原 2026-10-22 销项即本次复发）**：文案「+N，A→B」三个数在**同帧多次回血**时全部失真。病由（探针实证，seed=5 stage=7）：core/216 发 fact 时按**结算前**的 unit.hp=213 算缺口 22、写 `heal=22 / hpBefore=213 / hpAfter=235`；但 core/217 HEAL handler 执行时 unit.hp 已被同帧**另一笔回血**抬到 216.8，capped=18.2，落地只有 18.2 ⇒ 玩家看到「+18，213→235」，而 +18 与 213→235 两个数**互相矛盾且都不是真值**（真实是 216.8→235，+18.2）。全量统计（20seed×7关）：945 条九阳 fact 里 **175 条 heal≠healActual**，其中 **11 条连血线都对不上**。规则 V6.3.5 已把断言3 从「空转的文案自比」改成「fact.heal ↔ healActual 跨路径对账」（旧版这条恒真、一条都抓不到），11 条即由此暴露。转交块见迭代日志「第 185 轮·转交块一」：core/216 的 hpBefore/hpAfter/heal 应改为**延迟到 handler 落账后回写**（与本文件上两行「同帧重复声明吃增量」同根因，建议一起收口：handler 内以实时 hp 重算并回写 factData 的三个字段） | 迭代日志「第 185 轮」 |
| 乘风击退换位异常(回归) | **第 185 轮新登记**：击退宣告的落点与实际落点不符。实证 seed=13 stage=5：L89 `buff-push` 宣告「唐文亮从4号位击退至7号位」（pushTargetUid=u24129, newPos=7），但之后**没有任何 push/swap/静默位移记录**，L95 的快照里 u24129 已在 **2 号位**（6 次出场全在 2 号位）。即「宣告 7、落地 2」且无第三方改写的痕迹 ⇒ 不是规则读错位置（规则已排除 swapMovedUids/isSilentRelocate 两类打断），是击退落地本身被覆盖。转交主代码：核对 core/13 moveUnitPosition 与乘风击退（modules 侧）对 newPos 的写法，以及同帧内是否存在第二次 relocate 未发事件 | 迭代日志「第 185 轮」 |
| 吸血上限提升数值(回归) | **第 122 轮重新定性（原写「增量漏写」不准）**，实为**两处 maxHp 口径不同源**的真缺陷：core/15 L243 用 `unit.maxHp + heal`（unit.maxHp 已被 refreshMaxHp floor 成整数）算 decl.maxHp，core/16 L123 用 `getStat(unit,'maxHp')`（base+mods，保留 1 位小数）算 delta ⇒ base 上限为 x.5 时首次吸血只抬 0.5（heal=1 却 maxHpDelta=0.5），**少抬的 0.5 永久丢失**；极端时 delta 为负（decl.maxHp=132 < cur=132.5 ⇒ delta=−0.5）被 `if (delta>0)` 静默吞掉、factData 写成 0。实证同见 seed=5 stage=1 打桩序列。规则 164 V1.1.0 已修掉其中「跨通道归因误报」部分（闪避通道 WEI_DODGE_LEECH 独立抬上限被误算成命中通道漏写，5 场假红），并新增判据「heal>0 ⇒ maxHpDelta===heal」把 22 场真缺陷登记在此。转交主代码：两处口径同源（都用 getStat 或都用 unit.maxHp），并对 delta<0 显式告警而非静默置 0 | 迭代日志「第 122 轮」 |
| 吸血上限·同帧重复声明吃增量 | **第 122 轮新登记（口径修正后才可见）**：seed=12 stage=4 实证——同一帧内两次吸血声明都用**声明时**的 unit.maxHp（76）算 decl.maxHp=78，第一击 delta=2 已把上限抬到 78，第二击 delta=0 ⇒ 第二击吸血 2 点**没抬上限**，战报却仍写「上限→78」。转交主代码：同帧多击的 decl.maxHp 需按序累加（或 handler 内以 `getStat` 实时值重算目标） | 迭代日志「第 122 轮」 |
| 显示数值单一出口(浮点尾巴) | **第 192 棒新登记**：`modules/337-elite-mingjiao-zhuangzheng.js` 锤裂人未倒的报幕把内部浮点 `N` 直接插进文案（seed=3 stage=6 实测「N=29.39124375」）。转交主代码：`N=${n}` → `N=${fmtNum(n)}`（转交块见迭代日志「第 192 棒」）。规则本身 150 场只此 1 条命中，修好后自然转绿 | 迭代日志「第 192 棒」 |
| 飘字伤害数值与正文同源 | **第 192 棒新登记**：`render/407-facts-attack.js` 主伤害行正文走 `fmt1(=fmtNum)`（如 9.8），而 `dmg` 字段走 `Math.round`（写 10），player/509 用该字段发飘字 ⇒ 战报写 9.8、飘字飘 10，同一结算值两处各取整一次。2026-11-08「显示统一 fmtNum/fmtHpText」只改了正文、漏了该字段（行内注释仍写旧的"都是 Math.round"）。实测 500 条/140 场。转交主代码：`dmg: Math.round(dmgResult.dmg)` → `dmg: fmtNum(dmgResult.dmg)`（转交块见迭代日志「第 192 棒」） | 迭代日志「第 192 棒」 |
| 断锤三式伤害显示 ≠ 实际落地 | **2026-11-08 血量判死与复活域新登记**：庄铮 `_dmgCap`（`core/214 applyStatChange` L239-240 截 hp 损失、`core/212 applyAttackResult` 先截 `hpLoss`）把每击实扣压到 1 点，但伤害行的 `dmgResult.dmg` 仍是**截断前**原始值 ⇒ 报幕「明教 张无忌 造成 53 伤害，明教 庄铮 84 → 83」，血量实际只掉 1。实证 seed=3 stage=6（20seed×7关仅此 1 例触发，且该例同时暴露「断锤·耗血」每回合静默自损 1 点、无 fact）。转交主代码：伤害行/飘字的 dmg 改用**实际落地损失**（`hpBefore - hpAfterReal`），或在截断处同步回写 `dmgResult.dmg`。体检侧暂按显示颗粒度 1 点放过（规则 230 V1.0.1），不放宽判据 | 本会话（血量判死域复核） |
| 小昭妹/姐不可选期被打(回归) | **第 121 轮扩样本取证新发现（固定 20 seed 样本不触发，seed=29 stage=7 实证）**：小昭·妹已飞天（_spiderFlying）后，**概率连击路径仍把她当目标**——主路径 core/03 canBeTargeted/getFronts 都排除了 _spiderFlying，连击沿用上一次攻击的目标未重走可选性过滤；伤害被 core/13:221 拦下（血 96→96）但战报仍宣称「造成 17 伤害」⇒ **战报说谎**（与第 114 轮「冲刺拽位失败仍照实报幕」同族）。规则侧不改判据，转交主代码：连击取目标时补飞天/附身过滤，或照实报幕 | 迭代日志「第 121 轮」 |
| 治疗家族·账本口径总说明 | 12 处（九阳/嗜血×2/热血/快乐/蓄力回复/回春术×2/轰拳吸血/左拳九阳/乾坤衍生/落地回血）已全部 2026-10-22 主代码落地（九阳/嗜血 2 条转交闭环）；**韦一笑蝠影已销项**（第 122 轮定性修正：真因满血落地归零，非 max(1) 漏守，主代码无缺陷）；**吸血上限仍转交中但已重新定性**（core/15 与 core/16 两处 maxHp 口径不同源致少抬 0.5/delta 为负被吞，非原「增量漏写」）+ 新登记「同帧重复声明吃增量」；另 4 处已核同口径不用改(WEI_DODGE/FLYER_REGEN/PHANTOM/CLAW_HEAL)。落地后体检侧 5 条治疗规则数值口径放宽为「≤公式原值+整数+heal==hpAfter-hpBefore」再复核转绿 | 本会话（对话中给出的转交块） |
| ~~台词池双向一致性(taunts)~~ **【已闭环 2026-11-08 · content 侧已补齐】** | 原转交：`taunts['蝴蝶']`/`taunts['标枪']` 职业池为空。现状核查：顶层 `taunts` 已有非空 `蝴蝶`（3 攻 / 2 杀）与 `标枪`（3 攻 / 2 杀）职业池，规则 170 V1.1.0 复跑 `fail=false`（characters 配了台词的 16 个角色顶层全部可达，职业池全覆盖） | 内容侧补齐；规则文件头注释 |
| ~~伤害公式与明细一致性(回归)~~ **【已闭环 2026-11-08 主代码落地】** | 第 191 棒登记：`DMG_REDUCTION` 只扣 `bonusDmgTotal` 不写明细。主代码已在 `core/217` L115 补负项明细（`val>0` 才入账），规则 181 复跑 150/150 全绿 | 迭代日志「第 191 棒·转交块一」 |
| ~~完全挡下仍记伤害(回归)~~ **【已闭环 2026-11-08 主代码落地】** | 第 191 棒登记：乾坤整段吸收后仍被 `max(1,dmg)` 抬成 1。主代码已在 `core/212` L295-301 按「全吸收 ⇒ 0」保底，规则 183 复跑 pass=142/fail=0 | 迭代日志「第 191 棒·转交块二」 |
| ~~暴击计数与事实一致(回归)~~ **【已闭环 2026-11-08 主代码落地】** | 第 191 棒登记：`core/209` L226 先 `calcFinalDamage`（`core/212` L239 `critCount++`），之后才做 `_immuneShield` 免疫判定 ⇒ 被护罩整段挡下那一击只产 IMMUNE fact、面板暴击次数 +1。主代码已把计数收口到实际落地路径，规则 184 复跑 **156/156 全绿** | 迭代日志「第 191 棒·第二批转交块三」 |
| ~~溅射击中数值与目标(回归)~~ **【已闭环 2026-11-08 主代码落地】** | 第 191 棒登记：主伤害被乾坤护盾整段吸收后 `dmg=0`，`core/204` L531/598 仍生成 `splashDmg=0` 溅射并逐目标发 `SPLASH_DAMAGED` ⇒ 0 伤害也触发挨打增益/流星成长。主代码已加「`splashDmg<=0` 跳过声明」，规则 185 复跑 **77 pass / fail=0** | 迭代日志「第 191 棒·第二批转交块四」 |
| 同回合相邻同目标血量链连续性 | **2026-11-08 规则 230 新登记**：同回合里同一受击单位相邻两击的血量接不上（实测 41/156 场，抽检明细全部为血量上升）。病由：引擎侧静默回血以 `_events`(HP_CHANGE) 在组末入账，渲染层不产出行（如张三丰 159→174 无回血行），玩家看到「前击 148、本击 128」式跳变。转交主代码：静默回血必须产出带 uid 的回血行（`isHealEntry + healUnitUid + healAmount` 或带 `hpBefore/hpAfter` 的行） | 需求清单（本会话给出；规则 230 文件头注释） |
| ~~破防后伤害与减防值一致(回归)~~ **【已闭环 2026-11-08 主代码落地】** **第 191 棒·第二批修订新登记（2026-11-08，复核后确认非遗留）**：`core/203` L220 的 `decl.factData.reduce` 用**实数** `getStat(target,'def')`（0.8），`core/217` L86 却夹到 `refs.defBase = floor(def) = 0` ⇒ 实际 `reduce=0`；而 `core/217` L90-93 在 reduce==0 分支把 `decl.factData` 原样塞进条目 ⇒ **战报写「减防 0.8」、实际一点没减**。取证：seed=20 stage=1，该前置同对 ATTACK 事实 0 条、本对破防 0 条 ⇒ 不是上一击遗留。实测 1/156。转交主代码：声明侧改用与 handler 同口径的 `floor(getStat)`，或 reduce==0 时不产 BREAK_DEF 条目 / 写入实际 reduce=0 | 迭代日志「第 191 棒·第二批修订」【复核 2026-11-08：`core/217` V6.2.8 已改「reduce 实落值为 0 时不产 BREAK_DEF 条目」，`core/203` L219 声明侧改 `Math.min(defReduced, getStat(target,'def'))` 实数口径 ⇒ 战报值与实落值同源，闭环】 |
| ~~改目标击被免疫挡下丢留痕(回归·观察项)~~ **【已闭环 2026-11-08 · 227e3382】** | 原转交：控制类改目标（幻影伪装/双面观音/蝶舞迷心）那一击被免疫挡下时，`core/209` IMMUNE 分支只发 immuneFact、不挂 `phantomFact` ⇒ 留痕整段消失。现状核查：227e3382 已在 `core/209-battle-attack.js` 的免疫分支补 `if (phantomFact) immuneFact.phantomFact = phantomFact;`（与 miss/dodge 同口径）；规则 291 复跑 **pass=77 / fail=0 / skip=79**，免疫丢痕观察项归零，判据已转硬判 | 主代码 227e3382；规则 291 文件头 |
| 真伤实际扣血/误吃盾（fact 契约缺口） | **2026-11-08 第 195 轮登记（伤害数值与取整域）**：`RONG_HUI_BONUS`（融会贯通真伤）的 factData 只有 `extra / targetAtk / targetDef / targetUid / targetAlive`，**不带目标扣血前后的血量**，因此规则 186 只能验「公式算出的数字对不对」，验不了这笔真伤有没有真的扣到血、有没有被护盾/受伤上限吃掉（`core/217` BONUS_DMG 走 applyStatChange 直扣，理论上不吃盾，但 fact 无法自证）。转交主代码：factData 补 `hpBefore / hpAfter`（或 `targetHpBefore / targetHpAfterReal`），规则 186 即可升级为「公式值=声明值=实际扣血」三向对账 | 规则 186 文件头注释 |
| 蝶变附身窗口成对与宿主归属(回归) | **2026-11-08 第 D6 域重新登记（窗口成对已闭环，新增「关闭后宿主词条清理」缺陷）**：旧缺陷（`modules/322` `_executeReturn` 先 `Object.assign(_butterflyHost:null)` 再读该字段 ⇒ HOST_DEAD 的 hostUid 恒为 null）已由主代码修为进函数先存 `hostUidBeforeClear`，23 条 HOST_DEAD 全部带对宿主 uid、配对违规 0。**新缺陷**：`_executeReturn` 的 host-alive 分支有 `removeModsByGroup(host,'butterfly')`，**宿主阵亡分支没有** ⇒ 156 场实测 **26 具宿主**在窗口关闭后终局仍带 `group='butterfly'` 词条（atk/def/maxHp 三件，全部走 HOST_DEAD 分支）。影响：① 宿主若被圣火复活会永久吃附身攻/防/血上限加成；② 残留 maxHp 词条抬高「全队 maxHp」分母，而姐姐飞回血量按该分母计算 ⇒ 飞回血量偏低。转交主代码：`_executeReturn` 的宿主死亡分支同样调用 `removeModsByGroup(host,'butterfly')` + `refreshMaxHp(host)`（转交块见本行） | 规则 262 文件头判据⑤ / 本会话 |
| 附身关窗后宿主蝶变词条清理(回归) | **2026-11-08 D6 域（325 线）新登记**：`modules/322` `_executeReturn` 的 host-alive 分支有 `removeModsByGroup(host,'butterfly')`，**宿主死亡分支没有**（只清 `_butterflyHost`）⇒ 宿主阵亡关窗后终局仍带 atk/def/maxHp 三件蝶变词条。规则 325 实测 **fail=1 / 156 场**：seed=3 stage=4，宿主「明教石虎(u4175)」第 4/12 回合阵亡关窗、**被圣火不熄复活后仍吃蝶变攻/防/血上限**（另有 明教弟子3 u4174 同场同型）。影响面：① 复活后永久吃加成；② 残留 maxHp 词条抬高全队 maxHp 分母，姐姐飞回血量按该分母算会偏低。转交主代码：宿主死亡分支同样补 `removeModsByGroup(host,'butterfly')` + `refreshMaxHp(host)`（与 host-alive 分支同口径） | 规则 325 文件头；规则 262 判据⑤（同根因） |
| 附身宿主可落在召唤物上（转交·低优先） | **2026-11-08 D6 域（329 线）新登记**：`modules/322` `_executeAttach` 选宿主只排 `isHorse`，**没排 `isSummon`** ⇒ 小昭·姊可附身到周芷若/幼狮等召唤物，把攻/防/血上限加成分给一次性召唤物，飞回后宿主若是召唤物也无尸体路径。实测 156 场「附身到召唤物」**0 次**（样本未触发，属潜在地雷）。转交主代码：宿主候选追加 `&& !u.isSummon`（与拒马同口径）；修好后规则 329 观察项可转硬判 | 规则 329 文件头判据③ |

| ~~复活链缺「死亡事实」统一出口（规则 231 的观察项来源）~~ **【已闭环 2026-11-08 · core/213 UNIT_DEATH】** | 主代码 `aaff7277` 在 `resolveDeaths` 单一出口发 `UNIT_DEATH`（uid/name/camp/reason/hpBefore/hpAfter），`core/204` 复活前对 `_pendingDeath && hp<=0` 补一条。规则 231 V1.1.0 改认该通道后，原先 9 例「缺死亡前置」**归零**，已由观察项升为硬判据（156 场 pass=66 / fail=0 / skip=90） | 需求清单（规则 231 文件头注释） |
| ~~复活 fact 缺血量字段（规则 231 的档位判据只能正则解析文案）~~ **【已闭环 2026-11-08 · 0a686611】** | 复活公告现有 `reviveTier / reviveRatio / reviveRaw / healAmount / reviveMaxHp / hpBefore / hpAfter`。规则 231 V1.1.0 改为结构化精确核对：档位 ∈ {0.40, 0.70}、第 2 次必 0.40、`raw === round(maxHp×ratio)`、`heal === min(raw, 缺口)`、`hpAfter === hpBefore+heal`、`hpAfter ≤ maxHp`。156 场 **90 次复活全量可判、0 例外**，不再依赖终局 maxHp 反推 | 需求清单（规则 231 文件头注释） |
| 复活名额被静默消耗（规则 284 的取证盲区） | **2026-11-08 第 194 轮新登记**：`core/204` L744 先 `u.state[mark] = 'used'`（名额已消耗），L778 若 9 格全被活人占 `if (landPos == null) return;` —— 这次复活**被静默放弃**，既无公告也无任何 fact。体检在 fact 层无法判「名额被消耗但没复活」，属于「复活 ↔ 判死竞争」的盲区。转交主代码：放弃复活时落一条等价 fact（至少 uid / reason，如 `SKILL_ANNOUNCE 圣火不熄·落位失败`），或把名额保留到下一次 | 规则 284 文件头注释 |
| 判胜点不落 fact（全灭时点的精确判定） | **2026-11-08 第 194 轮新登记（低优先）**：回放 fact 流里没有 `BATTLE_END / winner` 标记，规则 284 只能用「终局快照 0 活 + 该阵营最后一条 UNIT_DEATH」反推全灭时点。当前实测 0 误报，但若将来出现「全灭后又被别的机制拉起来」的复杂局，反推口径会吃力。建议主代码在判胜处落一条 `BATTLE_END`（winner / round / reason） | 规则 284 文件头注释 |
| 回合末 buff 到期不产 fact（规则 234/236 的取证盲区） | **2026-11-08 同上**：buff 到期递减（`remaining-1`、过期淘汰）发生在 player/回放 runner 的 `tickAndPickBuffs`，引擎 fact 流里没有「到期」行；DOT 又是在回合**开始**结算而非回合末。因此「回合末的 DOT / buff 到期 / 回血按固定顺序、每一步都产行」在当前取证面上做不出一条可判规则（规则 234 只判到「回合前导：roundStart→DOT/摘要→首次出手」，规则 236 只判结束符位置与跨回合衔接）。转交主代码：若要覆盖回合末结算链，需在引擎侧落 `BUFF_EXPIRE`（带 key/remaining/uid）或把到期递减写进 `buffSummary` 的 remaining 变化 | 需求清单（规则 234/236 文件头注释） |
| 标枪选靶射程(回归) | **2026-11-08 第 192 轮新登记；同日升硬判（V1.1.0）**：156 场里 63 次可判标枪出手，**2 次选中射程外目标**——seed=17 stage=2 唐文亮 6 号位（中排，射程 1~6）选中 8 号位「蹦蹦」；seed=18 stage=7 唐文亮 8 号位（后排，射程 1~3）选中 7 号位「俞岱岩」。两条攻击 fact 均带 `skillAnnounce` 条目、`snap.linkReason=null`、`isDashStrikeFx=false`，即不是反击/跟随/冲刺反手拳标记路径。判据已改为运行时读 `getGameData().roles.标枪.rangeByRow`（不再抄常量），这两击仍越界 ⇒ 规则 245 转硬判（fail=true），缺陷转交主代码。转交主代码：确认这两击的选靶入口（是否 extraRequests 的 dashStrike 未打 linkReason），并核对 `core/207` 标枪 `rangeByRow` 过滤是否在建组前被绕过 | 规则 245 文件头 + 本轮回放记录 |
| 位移落位后快照一致(观测) | **2026-11-08 第 192 轮新登记**：156 场里 94 次可核对「宣告位移→下次露面」，**11 次落点对不上**。样本：seed=8 s2 昆仑紫阳 惑心换位宣告到 5 号位、下次露面 1 号位；seed=9 s4 周芷若 宣告 7、露面 1；seed=11 s3 唐文亮 宣告被换位到 2、露面 3；seed=13 s2 峨眉慧心 击退到 8、露面 4。可能是后续静默位移（冲刺/撤退/两仪互换不发位移条目）或同帧快照早于落位写入。规则 248 先观察（不染红）。转交主代码：确认这些样本里是否存在未发条目的二次 relocate；若同帧快照早于 `moveUnitPosition` 落账，需把攻击快照取位时机后移或在 fact 里带落位版本号 **【2026-11-08 缺口复核】缺一条通用 MOVE fact**：`core/214` L149 `moveUnitPosition` 是唯一落位出口，但阵亡补位/复活归位/召唤占格等路径直接改 pos 不发条，fact 流看不到「静默改位」；补 `MOVE{uid,fromPos,toPos,reason}` 后本条可升硬判 | 规则 248 文件头 + 本轮回放记录 |
| 乾坤衍生累积曲线量化(观测) | **2026-11-08 缺口复核（规则 240）**：`content/001` 小昭 `qianKunDerived.params` 只有 `defToReduce/defToHeal/defToAtk`，`ttl='permanent'`——**没有**单次上限、每回合次数上限、衰减、清理点。缺什么才能升硬判据：① 配置侧 `limitPerRound / maxStacks / decayPerRound` 任一；② fact 侧 `QIAN_KUN_DERIVED` 带 `stackIndex / stackCount / cap`（或 `capHit`）。现状只量化（39 场 17 场触发、267 次 / +545 攻、单场最多 55 次 / +106 攻），不判红 | 规则 240 文件头注释 |
| 换位后同回合追打连通(观测) | **2026-11-08 缺口复核（规则 251）**：fact 流没有逐单位的行动权/跳过证据，无法区分「合法没出场（已行动过 / 前压·冲刺消耗行动 / 被控 / 阵亡）」与「换位后被锁死」。缺什么才能升硬判据：① `REQUEST` 或 `ACTION_SKIP` fact（`uid + round + skipReason: acted/stunned/flown`）；② 攻击/位移 fact 的 `_requestId`。现状只给覆盖率 | 规则 251 文件头注释 |
| 治疗演出数值与血量迁移同源(回归) | **2026-11-08 升硬判并登记（规则 266 V1.3.0）**：`render/413-generic-renderers.js` 的 `makeHealRenderer` 打印的是 `healDisplay(fact, fact.heal)`（实际生效量），血量端点 `a→b` 取自同一 fact 的 `hpBefore/hpAfter` ⇒ 两者量同一次治疗，**必须相等（容差 1 点）**。旧版按「名义≠有效」降观察项不成立。实测 156 场 **69 例偏离 >1 点**（如「显示 +14 / 血量 120→136（+16）」）。转交主代码：核对偏离样本的 `hpBefore/hpAfter` 取值时机与 `healDisplay` 口径，收口后本条自动转绿 | 规则 266 文件头注释 |
| 目标可选性统一口径(回归) | **2026-11-08 第 193 轮新登记（选目标与站位域，阻塞项）**：声明的 `targetRule` 绕过候选池过滤器。`core/212` L34 先 `validTargets = enemySide.filter(canBeTargeted)`，L38 emit `BEFORE_SELECT_TARGET`；`core/216` 的 `submitHighestHpPctTarget` / `submitLowestHpTarget` 就在这份**未过 `runTargetFilters`** 的池里挑人并写 `declaration.targetResult`，而 L55 的 `runTargetFilters` 只在 `if (!target)` 分支里跑 ⇒ 女装（`modules/338` `FILTER_ID='modules/338:doubleFace'`）等引擎级过滤器被声明层整段跳过（`core/207` 注释只声明「策略表不进」，漏了过滤器）。实证 3/156 场：seed=8 stage=4 第1/2回合、seed=9 stage=3 第2回合、seed=9 stage=4 第1回合，宋青书（u6，`content/001` `mechanics.targetRule='highestHpPct'`）在彭莹玉女装窗口内连续选中她；第2回合那击 `prev` 含 `xingFenExtraAttack`（同样走 `selectAttackTarget`）。影响面=所有 `registerTargetFilter` 机制 × 所有 targetRule 声明者。转交主代码：`runTargetFilters` 前移到 emit 之前，或对 `declaration.targetResult` 再做一次「必须仍在过滤后池内」校验、不在池内则丢弃声明走策略表（两者取一，别两处各判一半）；修好后规则 247 自动转绿 **【2026-11-08 D11 复核：本条「女装部分」已被 227e3382 取代】** 女装已删除 `modules/338` 的 `FILTER_ID='modules/338:doubleFace'` 目标过滤器，改为「她照常进候选池 + AFTER_SELECT_TARGET 统一改打攻击方自己队友」，因此「过滤器被 targetRule 声明绕过」对女装不再成立；规则 247 判据②「女装期敌方直接选中她=违规」的前提也已反转（她本来就能被选中，只是别人不舍得打），需选目标与站位域会话改写文案/判据。其余 `submitHighestHpPctTarget/submitLowestHpTarget` 对普通过滤器的绕过仍需主代码收口 | 规则 247 文件头 V2.0.1 + D11 复核 |
| 老当益壮/鹰王威压 `addMod` 缺 ttl（词条形态） | **2026-11-08 属性/成长/加成来源对账域新登记（规则 237 硬红）**：`modules/328-elite-mingjiao-yintianzheng.js` 两处 `addMod` 未传 `ttl`——L92/L93 `laoDangYiZhuang`（老当益壮，殷天正）与 L34/L35 `yingWangWeiYa`（鹰王威压，空性/空见/灭绝/何太冲/宋青书）。缺 ttl 的词条不属于 permanent/round/attached 任何一档，任何清理点都碰不到，也永远对不上「声明↔落地」口径。39 场回放命中 20 条，其余词条全部合法（0 误报）。转交主代码：两处补 `ttl: 'permanent'`（与现有行为等价、但让账本可清理可对账）；修好后 237 自动转绿 | 规则 237 文件头注释 |
| 吸星汇总账实同源且屏上有出处 | **2026-11-08 归因会话登记（规则 271）**：吸收额声明与受害者实际损失不是同一个数。`modules/334-common-absorb.js` L47-50 用 `getStat` 面板值算 `absorbDef`（面板已含 ×1.1 严阵以待等乘区），L57 却把 `-absorbDef` 当**平铺 add** 扣；`core/214` 的 `getStat` 是 `(base+add)×(1+mulSum)` ⇒ 受害者实损 = `absorbDef×(1+mulSum)`，施术者只得 `absorbDef`，差额凭空消失。实证：seed=2 stage=2 `def` 声明 **+3.070176**，受益人正增 3.070176（对得上）/ 负增 **3.377694**（=3.070176×1.1，差 0.307518）；seed=3 stage=4 `atk` 声明 2.501344721646、负增 **2.536978383342584**；40seed×7关共 50 例。期望：受害者逐人逐属性实损 = 声明分项；实际：实损被乘区放大。转交主代码：扣减应落在与 `getStat` 同口径的层（如扣 `absorbDef/(1+mulSum)` 的平铺值，或改 `op:'mul'` 口径并在汇总里记实损），保证 absorbed 分项 = 受害者实损 = 施术者正增三步同源 | 规则 271 文件头注释 |
| 张三丰恒 1 号位(跨关混入同样适用) | **2026-11-08 归因会话登记（规则 299，原误导出 rule291 撞号已顺延；294 已被 D11 双面观音占用）**：`modules/330-battle-init.js` L586 的 `eliteUnits` 只收「本关固定池」精英（`ELITE_POOL[currentStage]`），L589 `find(张三丰)` 因此只在第 2 关命中；张三丰按 M107 混入第 3~7 关时算普通兵，走模板/随机位。实证 seed=7 stage=7：张三丰 `pos=9`（应恒 1）。影响面：第 3~7 关所有 M107 混入张三丰的阵容。转交主代码：1 号位锁的识别范围从 `eliteUnits` 扩到 `allUnits`（或直接 `allUnits.find(name==='张三丰')`），再走原 `enemyPosSet` 占位逻辑 | 规则 299 文件头注释 |
| ~~阵亡单位跳过 round 清理，复活后词条叠加~~ **【已闭环 2026-11-08 主代码落地】** | **2026-11-08 属性/成长/加成来源对账域新登记（规则 241 硬红）**：`core/210-battle-round.js` 回合开始清理写的是 `if (u.alive) removeModsByTTL(u, 'round')`，阵亡单位的上回合 round 词条（光环等）原样留在账本上；被「圣火不熄」原地复活后，复活的当回合又重挂一次 ⇒ 同来源同属性两条 round 词条叠加，攻/防虚增。实证 seed=3 stage=3：明教弟子3（u2081）第 6 回合阵亡、第 7 回合复活，终局 `空列光环/atk` 两条各 +2（声明只有 +2）。39 场仅此 1 例（0 误报）。转交主代码：复活成功后对目标补一次 `removeModsByTTL(u, 'round')`（或把清理条件改为「不论生死都清」） | 规则 241 文件头注释 【复核 2026-11-08：`core/210-battle-round.js` L58-65 已把 L65 改成无条件 `removeModsByTTL(u,'round')`（注释写明「不再按 alive 判定，阵亡单位同样清」，避免复活后重挂叠加）⇒ 闭环】 |
| 改目标留痕缺「原目标是谁」（fact 字段缺口·D11） | **2026-11-08 D11 域新登记（规则 289 V1.1.0 的观察项来源）**：三类改目标 fact（`PHANTOM_CONFUSE`）只带 `unitName`（攻击者）/`deceiver`（谁改的）/`targetName`（改成谁），**没有 `origTargetName`/`origTargetUid`（原来打的是谁）**，三样只对上两样。三个发射点：`modules/338-elite-mingjiao-pengyingyu.js`（双面观音，原目标=她本人，可由 `deceiver` 反推）、`modules/307-elite-imperial.js`（幻影伪装）、`modules/323-elite-mingjiao-xiaozhao-brother.js`（蝶舞迷心）。取证：156 场回放里 20 个 seed×stage 命中，单场最多 15 条（seed=7 stage=6），全部无原目标字段；影响面：规则 289 的「原目标」环节只能按 observe 记账，无法判「改成谁之后原来打的是谁」，成昆/蝶舞两条也无从反推。转交主代码：三处 phantomFact 补 `origTargetName`/`origTargetUid`（改写前的目标；双面观音填她本人）；若声明层在选择前就替换目标、无「原目标」可言，则写 `origTargetName:null` 并补 `retargetPhase:'beforeSelect'|'afterSelect'`，让 289 能区分而不是盲猜 | 规则 289 文件头 V1.1.0 |

| 816/813 平局计数恒 0（`if (!res.winner) meta.draws++` 死守卫） **【2026-11-08 复核：813 侧已闭环（V1.5.0 表头渲染 `__meta.draws`）；816 侧未闭环 —— 只删了 `continue`，计数条件仍是空值守卫，L253/296/377/384/396/470/479/534 与 L800 共 9 处 `if (!res.winner) …draws++` 仍是死代码 ⇒ `__meta.draws` 依旧恒 0，813 永远显示 0。应改判 `res.winner === '平局'`】** **2026-11-08 跑批统计口径域新登记**：引擎 `winner` 恒为 `'明教'/'六大派'/'平局'` 非空 ⇒ 816 里 5 处 `if (!res.winner) continue` 与累计平局的 `if (!res.winner) meta.draws++` 全是死代码，`__meta.draws` 永远 0；813 收了 `m.draws += d.draws` 却从不渲染。含平局的批次里同一场被记成三种结果：808/852「独立平局」、812/826「胜率分母里的负场」、813「0 且看不见」 | `tests/stats-pipeline-audit.mjs` S15 + D9 |
| 826 的覆盖格子按「每关 × 3 变体」算，与 812「只有第 3 关拆变体」不一致 | **2026-11-08 同上**：812 V3.4.0 起非第 3 关把 胖远桥/宋青书/标准 三桶合并成一行；826 的 absTable/weakTable/none 仍逐格取 `byStage[st][v]` ⇒ 分母 7 关 × 3 变体 × 6 名 = 126 格里结构上最多 54 格能满，恒缺 72 格（57%）> 30% 阈值 ⇒ 每张表都报「半份数据、判读偏乐观」的假缺口。数值合计不受影响（三桶全加 = 合并行），错的是覆盖分母 | `tests/stats-pipeline-audit.mjs` S16 |
| 版本字段全缺失时「混版本」判据短路 | **2026-11-08 同上**：812 `snapVerMixed`、826 `eliteIssues`、808 `verLine` 三处同形——`vers.length > 1 或（vers.length > 0 且 无版本项 > 0）`；当整份快照/整条榜**一条版本都没有**时 `vers.length === 0`，条件短路成 false ⇒ 旧口径数据静默进判读（826 只剩 14 天年龄线，808 只写一句灰字不染色）。建议：`vers.length === 0` 与「跨版本」同等告警（判「版本未知，不可横比」），或强制按旧数据降级、不进排名 | `tests/stats-pipeline-audit.mjs` S17 |

| 马阵姊反弹跨阵营（规则 280 取证） | **2026-11-08 D9 域新登记（主代码缺陷）**：`core/212-battle-attack-chain.js` L414-424 只读 `ctx.A`（明教侧）判姊强化 + 是否有马阵 buff，**不看马/攻击者归属**。结果：明教侧持有马阵时，明教攻击者打**敌方马**也会吃到明教姊的 `reboundDmg` 反弹（自己人反自己人）。实证：规则 280 定向用例负向「己方打马却吃己方姊反弹」稳定命中；配置面 `content/002 sister.horseFormation.reboundDmg=5`。影响面=所有马阵局里「明教打敌方马」的攻击段。转交：反弹判定加「攻击者阵营 ≠ 马所属阵营」前提（或改为读马所属队伍 `_activeBuffs`），并同步 `xiaoHexEnhance` 的队伍参数 | 规则 280 文件头判据 B |
| 严阵以待姊判定跨阵营（规则 278 取证） | **2026-11-08 D9 域新登记（主代码缺陷）**：`core/212` L436 `hasSister = ctx.A.some(...)` 恒读明教侧，而严阵反弹是**按防御者阵营**算的（L431 已按 `target.camp` 取 `allyBuffs_fortify`）。结果：六大派防御者吃严阵反弹时，若明教侧有存活姊，会按「有姊」走 `healOnRebound` 回血——敌方白吃己方强化；反之明教失败/复活期间会漏回血。实证：规则 278 定向用例「敌方防御者套用己方姊」稳定命中。转交：`hasSister` 改读 `target.camp` 对应队伍的姊（与 L431/L435 同口径） | 规则 278 文件头判据 B |
| 嗜血狂刀姊吸血比无结构化载荷（规则 277 线·转交） | **2026-11-08 D9 域新登记（fact 契约缺口）**：`BLOOD_THIRST_LEECH` 的 factData 只有 `{ unitName, leechVal, isBrother, unitUid }`，**不带 `dmg` 也不带实际 `ratio`** ⇒ 体检无法判 `002 sister.bloodthirst.leechRatio=1.6` 是否真被消费（只有落地值，没有公式输入）。影响面=嗜血全部吸血条目。转交：factData 补 `ratio`（消费到的实际比例）与 `dmg`（本次伤害基数），277 线即可升级为「配置比例 = 声明比例 = leechVal 公式」三向对账 | 规则 277 文件头；本条（D9） |
| 热血奋战姊节奏无计数载荷（转交） | **2026-11-08 D9 域新登记（fact 契约缺口）**：`HOT_BLOOD_HEAL` factData 只有 `{ unitName, leech, tag, isBrother, unitUid }`，不带 `_hotBloodCount` 也不带 `leechPct`；`002 sister.hotBlood.critPattern=[2,3]` 的翻倍节奏只能靠 `tag` 里有无「翻倍」反推，而**满血/零回血那一击计数照样 +1 却不发 fact**（core/204 L452/L462/L478）⇒ 从 fact 序列重建计数会错位，写规则必然假红。影响面=热血奋战全条目 + 姊版时长 `extraDuration`。转交：factData 补 `count`（本次第几击）与 `leechPct`；`extraDuration` 需 `BUFF_SNAPSHOT/BUFF_EXPIRE` 带 remaining 才可验 | 规则 277 文件头；本条（D9） |
| 流云身法姊闪避率无结构化载荷（转交） | **2026-11-08 D9 域新登记（fact 契约缺口）**：`DODGE` factData 不带「本次闪避概率」与「强化来源」，`002 sister.cloudBody.dodgeBonus=0.30`、`brother.cloudBody.dodgeRatio=0.7` 完全不可对账；`reboundRatio/noSkip` 亦无对应事实。影响面=流云身法全部跳闪条目。转交：DODGE factData 补 `dodgeRate`（本次判定用到的实际概率）与 `enhanceKind`（`sister|brother|base`），另补 `noSkip` 生效标记 | 规则 277 文件头；本条（D9） |
| 乘风突袭姊必中/必推无归属载荷（转交） | **2026-11-08 D9 域新登记（fact 契约缺口）**：`WIND_ASSAULT_FAIL` factData 只有 `{ label, reason }`，**没有 attackerUid/阵营** ⇒ 无法判 `002 sister.windAssault.hitProb=1.0 / pushProb=1.0` 下「波及触发失败/击退触发失败」是否该出现（有姊时这两条 reason 属非法）；`extraDuration` 同样无载体。影响面=乘风突袭失败分支全条目。转交：`WIND_ASSAULT_FAIL`（及 SPLASH/PUSH）补 `attackerUid`，规则即可做「有姊 ⇒ 不允许概率类失败」硬判 | 规则 277 文件头；本条（D9） |
| 流星火雨姊真伤/溅射倍率无结构化载荷（转交） | **2026-11-08 D9 域新登记（fact 契约缺口）**：姊版 `trueDmgPct=0.05` 只进公告文本（「受 X 真伤」），`METEOR_SHOWER_MAIN/SPLASH` 带 `bonusDmg/splashDmg` 但**不带分母 `maxHp` 与目标 `hpBefore/hpAfter`**，`atkPerSplash=2` 亦无 `atk` 基数 ⇒ 改配置不生效/写死旧值都看不见。影响面=流星火雨全部加成与溅射。转交：三处 factData 补 `maxHp / trueDmg / atk`（或直接给 `expectedByConfig` 与实际落地双值） | 规则 277 文件头；本条（D9） |
| 小昭搬运姊多目标位无载荷（转交） | **2026-11-08 D9 域新登记（fact 契约缺口）**：`CARRY_APPLY` factData 只有 `{ unitName, unitUid, atk, def, hp }`，不带实际覆盖的 `positions` ⇒ `002 sister.carry.targetPositions=[4,5,6]`（`core/204` L119-126 已改读配置）改配置是否生效、有没有少覆盖/多覆盖，fact 层不可证。影响面=搬运全队加成入口位。转交：`CARRY_APPLY` 补 `positions`（实际被加成的站位数组），规则即可比对配置集合 | 规则 277 文件头；本条（D9） |
| 双击姊必连无归属载荷（转交） | **2026-11-08 D9 域新登记（fact 契约缺口）**：`DOUBLE_STRIKE` factData 只有 `{ success, unitName }`，**无 unitUid** ⇒ 无法定位触发单位阵营，判不了 `002 sister.doubleStrike.chance=1.0`（有姊必连）是否生效；`unitName` 在召唤同名场景不可靠。影响面=双击/连击全条目。转交：`DOUBLE_STRIKE` 补 `unitUid`（+`chance`），规则即可做「有姊持有 ⇒ success 恒 true」硬判 | 规则 277 文件头；本条（D9） |
| 马阵姊召唤物属性无载荷（转交） | **2026-11-08 D9 域新登记（fact 契约缺口）**：`HORSE_SUMMON` factData 只有 `{ pos, horseUid, horseTaunt }`，不带 `horseAtk/horseDef/horseMaxHp` 与阵营 ⇒ `002 sister.horseFormation` 的 `horseAtk=0 / horseDef=30 / horseHp=30 / noDestroy / spawnChance=0.7` 六项里只有 `reboundDmg`（规则 280 已硬验）能对账。影响面=马阵召唤物本体强度。转交：`HORSE_SUMMON`/`XIAO_ZHAO_HORSE` 补三项属性与 `camp`，`noDestroy`/`spawnChance` 需 `HORSE_DESTROYED` 或召唤失败 fact 才可验 | 规则 280 文件头；本条（D9） |
| 惑心姊双概率/眩晕无结构化载荷（观察） | **2026-11-08 D9 域新登记（概率类，暂观察）**：`MIND_CONTROL_SWAP` 已带 `hpPct`（规则 279 已硬验扣血比例），但 `enemySwapProb=0.95 / allySwapProb=0.50 / stunOnSwap=true` 只能靠长样本统计与 STATE_CHANGE 事后配对，单局不可判。影响面=惑心换位命中与眩晕。转交（低优先）：factData 补 `enemySwapChance/allySwapChance`（本次实际判定概率），规则即可做「配置概率 = 声明概率」硬判；眩晕可补 `stunApplied` 布尔 | 规则 279 文件头；本条（D9） |
| 商店·宝箱掉率三处口径不一致 | **2026-11-08 D14 商店真值域新登记**：同一「宝箱掉率」有三份数字——商店页文案 L308 与设计稿 8.7 写「第 1 关 3% → 第 7 关 9% 线性递增、首次通关 +5%」；引擎通关实现 `player/511-battle-report.js` `chestClearRate = 1/100`（固定 1%，与关卡无关）；引擎击杀实现 `core/212` 用 `C.CHEST_DROP_RATE/100`，`core/201` 该常量 = 0.2 ⇒ 每次击杀 0.2%。且全库无「首通 +5%」实现（`首通/firstClear/first_clear` 零命中）。影响面：玩家看到的掉箱预期与实际体验差一个数量级；改一处另两处不动就会继续漂。转交主代码：把掉率收口到 `core/201` 单表（按关卡的 3%→9% + 首通加成开关），`player/511` 与商店页文案从该表取值/生成，禁止再写死第三份 | `tests/shop-truth-check.mjs` S5 |
| 商店·购买链先扣币后落货且不回滚 | **2026-11-08 同上**：`tools/8006-shop.html` `buyHero` / `buyPoint` 先 `setToken(token - price)`（直接写 localStorage），再 `saveCultivated()/saveShop()`；`openChest` 先 `setChests(c - 1)` 再 `saveShop()`。写存档失败（配额满/隐私模式）时 catch 只 `showToast('购买没完成…')`，**不回滚已扣的圣火令/宝箱** ⇒ 扣钱不给货。此前 `0b7dd284 fix(shop): 购买失败提示报真实错误名` 已证明失败分支真实可达。转交主代码：扣款/扣箱移到存档成功之后，或 catch 里恢复 token/宝箱（三者同一事务语义） | `tests/shop-truth-check.mjs` S7 |
| 商店·「50 积分 = 1 令」无兑换实现 | **2026-11-08 同上**：商店页 L307「圣火令来自战斗掉落与积分兑换（50 积分 = 1 令）」、设计稿 8.1「50 积分 → 1 令」，但全库（ui/player/core/infra/tools）没有任何「扣 50 积分 → 加 1 圣火令」的代码或入口，玩家只能靠战斗掉落拿令。转交主代码：要么实现兑换（读 `ming_vote_score`、扣 50、写 token，并给入口），要么删掉这句文案；二选一需老板拍板 | `tests/shop-truth-check.mjs` S6 |
| ~~九阳/左拳·九阳 HEAL 账本分叉（上一行「张无忌九阳神功回复量」的第 185 轮残留半）~~ **【2026-11-14 主代码已落地】** | **已落地**：账本由「声明期记 `previewHeal` 预演」改为「`core/217` HEAL 结算 handler 按 `applyStatChange` 前后 hp 差（应用后实落量）记账」，声明只带归属载荷 `auditGroup/auditSource`——`core/216` V6.8.7 group `'nineYangHeal'`、`modules/319` V2.3.1 group `'hlsJiuYangHeal'`（① 左拳·九阳同款已同轮收口，非遗留）；`core/217` V6.3.0 单点写账，`actual` 取整口径对齐 LEECH（`Math.round`）。**登记三项残余（不阻断，均为既存、非本次引入）**：② handler 是「先夹 maxHp 缺口、再打折」（`capped=min(raw,gap)` → `applyStatChange` 内打折），而 `previewHeal` 是「先打折、再夹缺口」⇒ `raw>gap` 且 `raw×d>gap` 时预演≠落地（例 raw=12、d=0.5、gap=5 ⇒ 预演 5 / 实落 2.5，被截脉且近满血时少回）；③ `core/217` 的 `if (!decl.source \|\| !decl.source.alive) continue;` 分支不记账但 `core/209` 仍按 `decl.factType` 落 HEAL 行 ⇒ 会出现「战报有回血行、账本无」，属既存行为（旧口径下两边同错故不显形） | 本行；`core/216` L253-272 / `core/217` L172-210 / `modules/319` L114-131；体检 `tests/stat-decl-vs-actual-check.mjs` 契约 `NINE_YANG_HEAL` / `HLS_JIUYANG_HEAL`；规则 `tests/health-rules/9024-jiuyang-heal-pct.js` |
| ~~幻影伪装治疗(PHANTOM_DISGUISE_HEAL) HEAL 账本分叉~~ **【2026-11-16 主代码已落地】** | 与上一条**同根因**：`modules/307` 声明期 `recordHpAudit('phantomDisguiseHeal', heal)` 记的是 `Math.floor(lostHp×healRatio×aliveCount)` 预演值，而 `core/217` 结算把 `fact.heal` 回写成实落值 ⇒ 体检 `PHANTOM_DISGUISE_HEAL` 声明(fact) ≠ 账本(group sum)，触发「重复应用」。已落地：`modules/307` V6.1.5 声明只带 `auditGroup: 'phantomDisguiseHeal'` / `auditSource: '成昆幻影伪装治疗'`，删声明期记账与不再使用的 `recordHpAudit` import；`core/217` V6.3.0 结算期按同一个 `actual` 单点写同一 group（**本轮 core/217 零改动**）。实测（当前工作树 20seed×7关）：改前 `声明 296 / 重复应用 92 / 严格比对 286 / 偏差 92`，改后 `声明 296 / 重复应用 0 / 严格比对 270 / 偏差 0`（严格比对 286→270 是 actual=0 时账本不落条目、gd 不可得跳过，非警告态）；全库剩余 6 处重复应用为 `STAT_CHANGE` 4 + `PANG_HIT_HEAL` 2，既存且与本条无关 | 本行；`modules/307` L142-155；`core/217` L172-210；体检 `tests/stat-decl-vs-actual-check.mjs` 契约 `PHANTOM_DISGUISE_HEAL` |

## 二、待用户定夺（可解释差异，等一句话）

| 检查项 | 性质 | 说明 |
|---|---|---|
| 胜负基线闸门（18 场预期变更 + 10 场回归） | 预期变更/回归二分已由 140-baseline 自动判定 | 18 场有业务提交可解释；10 场 winner 翻转待恢复旧行为或认可新行为，定了即可一次性重录 |
| 翻译层金样（4 类差异） | 全部可解释（isKuLianAttack 补传 + 单位 state 新字段 + _nineYinFirstDone 删除 + 战斗进程变化） | 用户确认后 `--update` 重录（约 2 分钟） |
| 韦一笑满血吸血是否抬上限 | 设计取舍（第 122 轮新增） | 现行为：满血时 previewHeal 夹缺口 ⇒ heal=0、上限不抬（吸血白打一次）。规则 159 已按现行为判（满血归零合法），若产品上要「满血也抬上限」则需主代码改 core/15（上限按 rawHeal 抬、hp 按落地值加），改后规则 159 判据 A3 需同步 |
| 覆盖率·宋青书未命中重试 13/140 | 样本不足类 | 触发条件苛刻（宋青书 + 苦练 + 未命中），非空转；已登记观察 |
| NINE_YANG_HEAL 零触发（账本 327→368 词条 / 声明 0） | 长期遗留（非并行会话新引入，f7b3dc3 已存在）：九阳神功回复的声明 fact 未被契约 extract 捕获，非空转 | 待定夺：补 announce 数值载荷或修 extract 后转严格 |
| 召唤者 uid（SUMMON_UNIT 只有 byName） | **契约缺口（第 D6 域 2026-11-08 新登记，2026-11-08 另一会话部分落地后更新）**：具名召唤点 313/318/326/339 已补 `byUid`（提交 `0c9f44f7`），**仍缺两处 `core/204`**：L154 雌鹰召唤只有 `summonName/summonUid/pos`（**连 byName 都没有**）、L344 众志成城补员只有 `byName: byName || '众志成城'`、无 `byUid` ⇒ 同名双谢逊/双张中时这两条无法按 uid 核对「谁召唤的谁」。规则 259 目前只验被召唤者 uid（不染红）。待主代码补齐这两处后，259 再加硬判据「byName/byUid 必填且召唤者存活」 | 规则 259 文件头 / 本会话 |
| 召唤物阵亡无独立 fact | 契约缺口（第 D6 域 2026-11-08 新登记） | 召唤物死亡只能由 ATTACK 的 `dmgResult.dead` 推断；被非攻击来源清场（吞掉/消散类）时体检看不见。规则 260 只按攻击判死。待定夺：是否补一条 `SUMMON_DEAD{summonUid, cause}` fact（补后 260 可加「阵亡必须有明确 fact」） |
| 商店·属性点「自带 1 级」vs 权重 0.1/0.25 | 设计口径冲突（D14 商店真值域 2026-11-08 新登记） | `tools/8006-shop.html` 同一商品卡写「每个自带 1 级」，同页加点区写「攻/防 +0.1 · 血 +0.25」，设计稿 8.4 写「每个属性点自带一级经验 → 总 M +1 → 等级 +1」。实测（`tests/shop-truth-check.mjs` S4）：分配 1 个攻击点总 M 仅 +0.1、等级显示不变，要 10 个攻击点（或 4 个血点）才升 1 级。需老板拍板二选一：① 认代码权重（改文案/设计稿为「攻防每点 +0.1、血每点 +0.25，攒满 1 M 才升 1 级」）；② 认「1 点=1 级」（改 `FREE_POINT_VALUE` 权重为 1，但会显著放大养成速度）。未拍板前不动配置 |

## 三、结构不可达分支核销建议（第 123 轮整理，销挂账①）

> 由第 123 轮新增的 `tests/structural-dead-branch-scan.mjs`（V1.0.0）自动产出，两条通道互相印证：
> 通道 A 静态（同变量同字段「顶层读 ↔ state 读」并存 ⇒ 顶层那处恒假），通道 B 动态（父 fact 有量、分支零命中）。
> 样本 20 seed × 7 stage = 140 场。**候选 ≠ 缺陷**，下表均已给出实证与建议核销动作，等主代码侧拍板。

| # | 分支/守卫 | 实证（父 → 分支） | 定性 | 建议核销动作 |
|---|---|---|---|---|
| 1 | `XIN_HUN.isDead`（modules/26-songqingshu L225） | 父 179 → 分支 0；且 `XIN_HUN_DEATH` fact 同为 **0** | **定性修正**：第 112 轮写的是「读错层级（顶层 `_pendingDeath` vs `state._pendingDeath`）」，**不完整**——第 123 轮打桩把 L225 改成读 state 层后 isDead **仍 0 次**，通道 A 候选同步 1→0 ⇒ 真因是**时序**：新婚快乐结算发 fact 时，周芷若的致死尚未落定（`_pendingDeath` 由 core/13 结算阶段才写），读哪个层级都是 false | 不要只改读层级（改了也没用）。要么把 XIN_HUN / XIN_HUN_DEATH 的发射推迟到死亡结算之后，要么删掉这个恒假字段与其消费分支（modules/26 L226、render 侧），避免 UI 长期拿假值 |
| 2 | `BLOOD_THIRST_LEECH.isBrother=true`（core/04 L278-287 小昭·妹永久海克斯转移分支） | 父 196 → 分支 0（**对照指纹 `isBrother=false` 196/196 全中**，证明父 fact 正常发射、不是收集漏层） | **定性修正（2026-10-25 第 122 轮·日间线，推翻第 123 轮「结构性不可达」）**：第 123 轮写「_permanentBuffs 只在手选路径写入、全自动路径恒空」**不完整**——`player/512-battle-flow.js` L49-57 全自动选 Buff 时就会给明教侧存活妹塞永久副本（带查重），**真路径有写入**；缺的是**回放器建模**（tickAndPickBuffs 只建团队 Buff）。已在 rules-replay V6.7.2 + structural-dead-branch-scan 同口径补上，实测 140 场写入 94 个永久副本（嗜血 2 / 流星 16 / 惑心 14 / 热血 14 / 灵魂 Drain 11 / 众志成城 8 / 背水 7 / 圣火令 7…），妹永久分支从「全不可达」变为真实参与。分支前置条件（战士妹+永久嗜血+团队已过期）在样本里**真实出现过 1 次**（seed=7 stage=4 r20 探针实锤），但该回合妹的行动被「蛛变」占掉（r20 变战士、r21 变飞行）没出手 ⇒ 仍零发射 | **样本稀缺+行动权竞争，非结构不可达、非缺陷**。回放器保真度缺口已修（rules-replay V6.7.2，含两处顺序修正：回合 1 写入目标从原型改战斗克隆体、回合过渡先选后克隆）；「蝶血」渲染分支覆盖**已交付**（2026-10-25 第 123 轮 tests/xiaozhao-brother-leech-case.mjs，挂 run-all 第19项计退码）：强制妹模式扫 280 场命中 52 次，断言 fact(isBrother=true+正整数+妹名)/渲染(🕷️蝶血分支+数值一致)/账本(同值 bloodthirstLeech 落地记录)三对照，带 MIN_HITS=3 棘轮且咬牙实证（打断 picker 永久继承即红）。取证中发现并修掉的首版盲点：LEECH 声明经 core/10 L315-330 落进**攻击组 data.entries 嵌套层**、不产顶层条目——只扫顶层会全漏（与结构扫描器递归收集同口径才可见）|
| 3 | `XUANMING_DOT_TICK.isDead`（modules/30 L46） | 父 272 → 分支 0 | 时序性死守卫（读 `!u.alive`，早于 `finalizeDeaths`）| 同 #1：改到死亡结算后取值，或删字段 |
| 4 | `SPIDER_STRIKE.isDead`（modules/20 L241） | 父 41 → 分支 0 | 同 #3 同款 `!target.alive` 时序 | 同 #1 |
| 5 | `BUTTERFLY_HOST_DEAD.isDead`（modules/27-sister L275） | 父 8 → 分支 0 | **语义错位**：fact 描述「宿主已阵亡、sister 被迫返回」，而守卫读 `!sister.alive`——sister 本人是活的，故恒 false；render/35 L120 又把它透传成条目 isDead ⇒ UI 对飞回的 sister 永远判「未死」 | 改读宿主存活态（`!host.alive`），或改名为 `hostDead` 并直写 true；渲染侧同步 |

**顺带修掉的体检侧自身缺陷（非主代码）**：`tests/fact-dead-field-scan.mjs` V1.0.0 只读 `step.log` 顶层，而**声明类 fact 由 core/10 L303-305 / L382-384 塞进 attack-group 的 `data.entries` 嵌套层**（嗜血狂刀 / 热血奋战 / 溅射 / 反弹等全在此层）⇒ 54388 条里漏掉约 19051 条。V1.1.0 改为递归收集后样本 54388 → **73439**，新冒出 `bloodthirstLeech.isBrother`（222 次永假）与 10 条恒定候选（`rangedGrowth.growth` / `breakDef.type` / `heal.mode` / `heal.anchorVerb` / `qianKunBasic.*` …）。

## 四、维护记录

- 2026-11-08 D14 商店真值域：新增独立检查器 `tests/shop-truth-check.mjs`（S1-S7），首跑 3 绿 4 红——绿：定价常量、显示价=实扣、每日折扣规则；红：①「属性点自带 1 级」vs 权重 0.1/0.25（待老板拍板，进第二节）②宝箱掉率三处口径不一致 ③购买扣币不回滚 ④「50 积分=1 令」无实现（②③④进第一节转交）。

- 2026-10-23 第 123 轮：新增「三、结构不可达分支核销建议」整节（销挂账①），5 条零命中分支 + 1 条静态层级错位全部给出实证与核销动作；其中 **XIN_HUN.isDead 定性被修正**（第 112 轮「读错层级」不完整，打桩改读 state 层后仍恒假 ⇒ 真因是时序）；另修掉体检侧自身漏层缺陷（死字段扫描 V1.1.0 递归 attack-group 嵌套 fact，样本 54388 → 73439）。
- 2026-10-23 第 122 轮：① 韦一笑蝠影转交**销项**（真因是满血落地归零，非 max(1) 漏守，规则 159 V1.1.0 按落地口径收紧后 31 场假红归零且带牙）；② 吸血上限转交**重新定性**为「core/15 与 core/16 两处 maxHp 口径不同源」（22 场实证，含 delta 为负被静默吞掉）；③ 新登记「同帧重复声明吃增量」（seed=12 stage=4，口径修正后才可见）；④ 规则 164 V1.1.0 修掉跨通道归因误报 5 场。
- 2026-10-23 第 121 轮新增 1 转交：小昭妹/姐不可选期被打（连击路径未排除飞天单位 + 战报宣称伤害未落地）——由扩样本（seed 1-120，840 场）取证发现，固定样本覆盖不到。
- 2026-10-21 第 114 轮新增 1 转交：唐文亮冲刺落地（拽位静默失败但报幕宣称，同上同型不同路径）。
- 2026-10-22 第 115 轮：唐文亮冲刺落地转交**闭环**（并行会话落地照实报幕）；治疗家族转交**当晚补齐为完整版**（12 处 before/after，独立 worktree 打补丁验证 13 契约偏差归零 + 咬牙 474/474，跑完还原主代码零触碰）——完整块见本会话（对话中给出的转交块）。
- 2026-10-22 晚：用户「这么多怎么转交，你自己改吧」显式授权，治疗家族 12 处/8 文件 recordHpAudit 改记落地值 + previewHeal 出口 floor 已**主代码落地**（stat-decl 13 治疗契约偏差全 0、EXIT=0）；九阳/嗜血 2 条转交闭环；韦一笑蝠影/吸血上限 2 条为 12 处覆盖范围外独立缺陷，仍转交中待另立块。
- 2026-10-17 建立（5 转交 + 3 待定夺）。
- 划记：2026-10-17 免疫破防（seed=1 stage=5 多加）——并行会话 99dee79 改条目形态致复发，当日已由 BREAK_DEF 文本通道闭环（f700eab），未及登记即销项。
- 划记：2026-10-17 第 98 轮（f7b3dc3）unity / lastStand / twDash 三处「纯 addMod 无声明侧」盲区已闭环——主代码补 LAST_STAND_APPLY / UNITY_APPLY / TW_DASH_APPLY 纯记账 fact（renderFn:null，不进战报）+ stat-decl 新增 UNITY/LAST_STAND/TW_DASH 三契约（49→52），scan-groups 盲区清零；咬牙验证三契约均命中（BITE_EXIT=1）。销项。
- 2026-10-24 第 119 轮数据卫生：`butterflyAttach.atkTransfer` 载荷死字段候选实证为**不可达分支**——`flyDirection` 写死 `'left'`（sister.js L61/L205，源自 550d207 纯搬运、非回归），配置 `atkRatioRight=0.5`（向右飞转攻）整支不可达 ⇒ atkTransfer 恒 0（普查 185 样本唯一值 0 + flyDirection 唯一值 left 佐证）。游戏正常（小昭·姊一贯向左飞、转防不走攻），**非功能 bug**。待业务侧定夺：补「方向选择」逻辑（按宿主位置？）或删死配置 atkRatioRight + 'right' 分支。
- 2026-10-24 第 128 轮：销掉第 127 轮挂账第一条的一半——`HLS_JIUYANG_HEAL` 定性由「样本未覆盖」更正为**契约绑定键过期（真·假绿）**，绑的 `label='九阳神拳回复'` 在主代码全库零命中（实际为 `'左拳·九阳回复'`），已按实际 label 重绑并实测「声明 61 · 严格比对 61 · 偏差 0」；`BAGUA_DEF` 定性更正为**设计上的回归哨兵**（2026-10-08 改版删对冲后不再加防）、原「撤除契约」待办作废；新增 `tests/contract-binding-drift-selftest.mjs`（V1.0.0，3 条断言，挂 `run-all.mjs` 第 11 项计退码）把「契约↔主代码接线松动」做成常驻红线。详见第五节第 5 行。
- 2026-10-24 第 126 轮：46 颗牙**全量重算**（46 棵变异树 × 三件套，6m32s），结论矩阵落盘 `tests/牙口矩阵.md`（46 行）；同轮修掉 harness 证据黑洞（`mutation-teeth.mjs` V2.9.13：转交中 ⚠️ 规则的头行与明细此前被 `run.sh` 的 grep 过滤掉、在 `parseBlock` 里无归属）。新增本节「五、牙口盲区 / 覆盖缺口待办」。
- 2026-10-25 第 122 轮·日间线（合并夜间 129-133 轮后）：**修回放器「小昭·妹永久海克斯继承」保真度缺口**——结构扫描器通道 B 报 `BLOOD_THIRST_LEECH.isBrother=true` 父 196/分支 0，第 123 轮定性「结构性不可达」被实证**推翻**：真路径 `player/512-battle-flow.js` L49-57 全自动选 Buff 就会给妹写永久副本，缺的是回放器建模。rules-replay V6.7.2 补 tickAndPickBuffs 永久继承（仅明教侧、带查重、remaining=Infinity），并修两处顺序错误（① 回合 1 写入目标是 allyTeam 原型而非战斗克隆体；② 回合过渡先 clone 后选 Buff，副本全落进被丢弃的旧单位——clone 深拷 state 但发生在写入前）。structural-dead-branch-scan 同口径补齐。实测 140 场写入 94 个永久副本，妹永久分支（嗜血/圣火令/背水/灵魂 Drain/流星/众志成城…）从全不可达变为真实参与；isBrother=true 仍零发射但定性改为**样本稀缺+行动权竞争**（前置条件 seed=7 s4 r20 出现过，该回合行动被蛛变占掉）。夜间 129-133 轮成果（4 个新自检器 + 分支指纹可区分性 + 牙口证据链对账 + 死断言自查）已全部合入 main。
- 2026-10-25 第 123 轮：**tickAndPickBuffs 九份拷贝收口为唯一来源**（tests/_lib/buff-picker.mjs V1.0.0，按第 133 轮 _lib/rule-branch-extract.mjs 先例）。拷贝实证分化三档：权威版（rules-replay V6.7.2：cols/rows+永久继承+carry 门）/ 中间版（140-baseline、stat-decl、translate-golden：有 cols/rows 无永久继承）/ 陈旧版（xinhun、死字段扫描、fuzz：两样都无）——xinhun 那份注释还写着「复刻自 rules-replay L113-143」，拷贝时点之后的两轮改动都没跟，**同一种子在不同 harness 里挑出不同 Buff 而各处都跑绿**。收口后 8 个 tests/ 消费者全部改用共享模块（tools/8023-param-lab-core.js 为参数实验室独立域，有意不合并，已在模块头注明）。**行为后果考证（2026-10-25 傍晚修正，此前归因错误）**：收口当时我判断「140-baseline 获得永久继承 ⇒ 基线红种子 1→10」，**该归因已被实证推翻**——用统一前的旧版 140-baseline（git show 534319b5:tests/9021-baseline.js）对当前引擎跑 --check，红种子集合与统一后**完全一致（comm 差异为空）⇒ 收口对基线零影响**。真相：① 红种子（seed 1/42/12345/777/88888/999 多个 stage，共约 12-14 场）全部由**并行会话的引擎/业务变更**引起（七伤拳按出手计数等，早于第 121 轮就在）；② 我此前看到的「只有 seed=777 一条红」是 **run-all 汇总行只显示第一条失败**造成的误读（基线闸门实际早就是 10+ 红）——这本身暴露一个 instrumentation 缺口：闸门不报失败总数（已列第 124 轮待办）。golden 差异扩大同属并行业务变更。其余验证：rules-replay 0 失败、fuzz 2100 场零硬伤、stat-decl 全契约偏差 0、结构扫描器候选集不变、xinhun 用例结论不变。
- 2026-10-25 第 123 轮（续）：**蝶血分支定向用例交付**（tests/xiaozhao-brother-leech-case.mjs V1.0.0，run-all 第19项计退码）——强制妹模式（GlobalStore forceXiaoZhao='brother'，29battle-init L130/L195 读）扫 40 seeds×7 stages=280 场，命中 52 次；断言 fact/渲染/账本三对照 + MIN_HITS=3 棘轮 + 咬牙实证（临时打断 _lib/buff-picker.mjs 永久继承 ⇒ 命中 0 红）。取证链（PP_DEBUG 探针逐层定位，跑完即还原）：① 探针首版用 else-if 承接把真分支挡死（自查纠错，改前置日志）；② 前置条件（战士+永久嗜血+团队过期）在样本中出现 475 回合、妹实际出手 44 回合；③ isXiaoZhaoPermanentActive 实测 39 次返 true、leechVal>0——分支全绿却零「命中」，根因是 **fact 在攻击组 data.entries 嵌套层**（core/10 L315-330），首版用例只扫 step.log 顶层全漏；④ 账本断言首版 3 条失败——读了差一轮的 battleState.ally，末步审计记录只在 lastStep 活体单位上。两处均为用例自身盲点，已修。
- 2026-11-08 第 195 轮（回合时序与抽签域）：新增 `tests/hook-order-check.mjs`（V1.0.0）把「同一帧多钩子的执行顺序」做成静态巡检。硬判据（3 条，当前全过）：① `L.<相位>.<键>` 引用必须真在 EXECUTION_LAYER 里存在（46 处全命中）；② `when` 必须落在 SIGNAL_TYPES 取值域（54 处全过）。**报告项（不计红，共 29 条，交主代码侧治理）**：③ 裸数字 priority 8 处 —— `modules/324` L92/L106（10、55）、`modules/325` L170（20）、`modules/333` L61/L82/L100/L111（1、1、10、1）、`modules/334` L21（50）⇒ 这些钩子的执行顺序不来自相位表，旁边新增同值/邻近值就会静默改序；④ 裸字符串信号名 1 处 —— `modules/331` L70 写 `'afterDamageApplied'`（值能对上所以行为正确，但改枚举值时不会报错）；⑤ `L.键 ± n` 私有偏移 13 处（`core/204` L524 LEECH+1、`modules/302` L315 +1、`modules/325` L158 +3、`modules/335` L16 +5、`modules/336` L82 +2 / L99 +6、`modules/337` L44 +1 / L72 +5 / L99 +5、`modules/338` L45 +1 / L87 +5 / L119 -1、`modules/339` L63 +1）⇒ 偏移量不在表里登记，等于每个机制自造一个私有相位；⑥ 同 priority 并列组 8 组（最典型 `AFTER_DAMAGE_APPLIED priority=40` 一组挤了 8 个：LEECH×5 + DISGUISE×2 + 小昭兄/说不得/共同治疗）⇒ 组内先后由**注册顺序**决定，import 顺序一变顺序就变。建议主代码侧：把这 8 处裸数字与 13 处偏移补进 EXECUTION_LAYER 具名键，把并列组拆成不同值或显式登记「同相位的执行顺序契约」。
- 2026-11-08 第 195 轮（续）：188「同回合多段出手」升硬判**失败取证**。假设是「每回合 1 次主行动 + 追加段必带 `_linkReason` ⇒ reason 为空的段最多 1 段」，实测 156 场里 124 场红（seed=1 stage=1 第5回合寒离飒 2 段无 reason、seed=1 stage=4 宋青书/莫声谷同回合 2 段无 reason）。根因：**一次 `runExtraAttackRequests` 请求内部也会结算多段**（双击/连击/多目标连打），段与请求不是一对一 ⇒ 无请求归属就区分不了「一次请求多段」与「主行动重复执行」。需求（主代码）：给 attack/miss/dodge/immune fact 补 `_requestId`（同一请求内所有段同 id，主行动也给一个），体检才能把「同 requestId 多段」与「同回合多请求」分开，段数上限才升得成硬判。在此之前 188 保持观察项（阈值 6；本轮实测最高 7 段：seed=2 stage=7 第8回合 灭绝师太）。

## 五、牙口盲区 / 覆盖缺口待办（第 126 轮：46 颗牙全量重算）

> 来源：第 126 轮全量重跑（判据版本 `mutation-teeth.mjs V2.9.13`，矩阵落盘 `tests/牙口矩阵.md`）。
> 口径声明：**本轮未改任何判据、未删任何牙、未放宽任何断言**——判定不好看的一律立待办上报，不反调判据。
> 七类判定本轮分布：规则有牙 24 · fact 文本有牙（对照器命中）3 · 规则无牙·对照器兜住 18 · 未观测到影响 1 · **真盲区 0 · 待确认盲区 0 · 锚点失效 0**（`--verify` 46/46 通过）。

| # | 对象 | 实证 | 定性 | 待办动作 |
|---|---|---|---|---|
| 1 | T16「吸血上限 newMaxHp 取整后 +0.5」 | 变异树实证：规则 164 报出 3 条新明细「newMaxHp=132.5 / 133.5（应为正整数目标上限）」⇒ **判据 2 确实咬住了**；但 164「吸血上限提升数值」在干净树即 `fail=21`（已登记转交）⇒ 按「基线已红不得作证」口径失去作证资格，记 `[掩盖×3]`，判定落「未观测到影响」 | **不是没牙，是被既有红掩盖** | 等主代码落地吸血上限口径缺陷（见第一节该条转交）后 164 转绿 ⇒ T16 自动恢复作证；或给 T16 另配一条**不受基线红影响**的定向用例。**禁止**为让它变绿而改判据、放宽 164 或删牙 |
| 2 | 18 处 ATTR「规则无牙·对照器兜住」 | A1/A3/A5/A6/A7/A8/A9/A11/A14/A15/A17/A18/A19/A20/A21/A22/A24/A25：属性**实际**变、文本声明不变 ⇒ 判文本的规则抓不到，靠 `stat-decl` 数值契约兜住 | 已知分工（第 43 轮立），**非盲区**；但兜底面只覆盖「有数值契约」的 22/88 个 factType | **第 127 轮已推进**：新增 `tests/contract-guard-selftest.mjs`（V1.0.0，5 条离线断言，已挂进 `run-all.mjs` 第 10 项计退码）钉住「契约表可解析 / 干净树零命中 / 恒空转棘轮 / 牙→契约归属表存在 / 守卫非死契约」；`mutation-teeth.mjs` V2.9.14 补上逐契约归属，A20→LEECH_MAXHP / A11→WEI_HEAL / A5→METEOR_GROWTH 等 29 项已实测 1:1 对应、无错配。剩余：兜底面 22/88 factType 仍未扩 |
| 3 | 转交中规则 3 条造成的**掩盖面** | 干净树里 ⚠️ 转交中：张三丰核心机制回归、张三丰生生不息回合开始触发缺失、吸血上限提升数值 ⇒ 连带 A4 / A16 / A23 / A28 / T10 共 5 颗牙的部分明细计入 `[掩盖×N]` 而非「有牙」（A4 由 +6 条降为 +2 条、A16 由 +4 条降为 +1 条明细，减少的正是被掩盖部分） | 掩盖 ≠ 没牙，但这 5 颗牙的判定**整体降级**（少了 2–4 条明细证据） | 待主代码落地这 3 条转交后**复跑 46 颗牙**，把 `[掩盖]` 转回「有牙」证据。复跑命令：`node tests/mutation-teeth.mjs --emit-prep` → `--emit-run` → `--report --matrix-out=tests/牙口矩阵.md` |
| 4 | 真盲区 / 待确认盲区 / 锚点失效 | 46 颗牙全量：装饰品(真盲区) **0**、完全无反应 **0**、锚点失效 **0**（`--verify` 46/46 全有效） | 状态健康（第 57 轮把 T2/T7 两个假盲区修掉后持续保持） | 无需动作。下轮若新增牙齿，按本表口径判定，别再靠「只跑新增几棵」推断全量 |
| 5 | 回放 picker 的「姊版流星时长」不可观测 | 实证：`tests/_lib/buff-picker.mjs` V1.1.1 只给 `hotBlood/windAssault/unity` 补 `extraDuration`，`meteorShower` 仍写 `def.duration`(3)；而 `modules/329` L19-24 姊版读 002 `sister.meteorShower.duration`(4) ⇒ 回放里这条分支永远走不到。离线契约器 `tests/buff-ttl-contract.mjs` 已把实现面全覆盖（PASS） | 覆盖缺口（样本层，非主代码缺陷） | 若要在回放侧也硬验：改 picker 同步 meteorShower（tests-only）；但该 buff 会多留 1 回合、可能移动战报轨迹与基线，需重录基线，等拍板后再做 |
| 6 | 妹永久 carry 层数无上限 | `modules/323` L247-252 注释已载明设计：`ttl:'round'` 每回合清理后重挂，天然消除「永久挂法」的无限叠加；`_xiaoCarryDeaths` 按存活上限自然收敛 | 设计（非缺陷） | 本轮 228 只验「层数在 002 栅格 / 逐层与层数同源 / 同回合不重复挂账」，不设上限判据；若产品要硬性层数封顶，需 002 加 `maxLayers` + 323 夹取（主代码），届时 228 再加一条上限判据 |
| 5 | **恒空转契约（第 127 轮发现 2 条 → 第 128 轮销 1 条，剩 1 条）** | 第 127 轮：标准 132 场样本里 **`BAGUA_DEF`（账本 117 词条）与 `HLS_JIUYANG_HEAL`（账本 61 词条）声明侧恒 0、严格比对恒 0**，合计 178 条账本词条一条都对不上。第 128 轮取证：**这两条不是同一回事** —— ① `HLS_JIUYANG_HEAL` 是**契约绑定键过期**（真·假绿）：它绑 `label === '九阳神拳回复'`，主代码实际发的是 `'左拳·九阳回复'`（modules/319-elite-mingjiao-hanlisa.js L80），全库检索旧键**零命中**。已按实际 label 重绑，修复后实测「声明 61 条 · 严格比对 61 条 · 偏差 0」，并移出白名单。② `BAGUA_DEF` **不是缺陷**：契约头注释已写明 2026-10-08 改版（老板拍板）删掉「-1攻+1防」对冲、八卦阵不再加防，`defDelta` 恒发 0 只为保住三字段 ⇒ 它是**设计上的回归哨兵**（未来改版若恢复加防会自动激活） | 第 127 轮「等主代码补发 def 侧…或撤除契约」的待办方向**作废**：撤除会丢掉哨兵能力。保留在白名单，不撤除、也不静默放行 —— 由 `contract-guard-selftest` 自检③按棘轮钉住（只许收缩，新增恒空转契约一律转红） | ① 无需主代码动作，`BAGUA_DEF` 维持哨兵位；② 防复发：第 128 轮新增 `tests/contract-binding-drift-selftest.mjs`（V1.0.0，3 条断言，已挂进 `run-all.mjs` 第 11 项计退码）——静态扫出每条契约靠哪些**字面量**认领声明（`d.label !== 'X'` / `data.skillName === 'Y'` / `indexOf('Z')`），逐个到主代码全库核存在性；再核对 FACT_TYPES 引用仍在 infra/56 枚举、契约绑定的账本 group 在标准样本里真的有词条。**禁止**为让某条契约变绿而放宽判据或把它塞进白名单 |
| 6 | 对照器**输出格式**无自检的历史风险（第 127 轮闭环） | mutation-teeth 此前只 grep 汇总行「检出重复应用 N 处」取一个总数：一旦 stat-decl 改文案，18 颗 ATTR 牙的「对照器兜住」会**集体静默失去依据且不报错** | 已闭环 | 由新自检①（契约表可解析 + 规模下限 50）钉住；同款风险请照此排查其他「靠 grep 抓结论行」的 harness 环节 |
| 7 | 回放 picker 的「姊版流星时长」不可观测 | `tests/_lib/buff-picker.mjs` V1.1.1 只给 `hotBlood/windAssault/unity` 补 `extraDuration`，`meteorShower` 仍写 `def.duration`(3)；而 `modules/329` 姊版读 002 `sister.meteorShower.duration`(4) ⇒ 回放里这条分支永远走不到。离线契约器 `tests/buff-ttl-contract.mjs` 已把实现面全覆盖（PASS） | 覆盖缺口（样本层，非主代码缺陷） | 若要在回放侧也硬验：改 picker 同步 meteorShower（tests-only）；但该 buff 会多留 1 回合、可能移动战报轨迹与基线，需重录基线，等拍板后再做 |
| 8 | 妹永久 carry 层数无上限 | `modules/323` L247-252 注释已载明设计：`ttl:'round'` 每回合清理后重挂，天然消除「永久挂法」的无限叠加；`_xiaoCarryDeaths` 随存活上限自然收敛 | 设计（非缺陷） | 本轮 228 只验「层数在 002 栅格 / 逐层与层数同源 / 同回合不重复挂账」，不设上限判据；若产品要硬性封顶，需 002 加 `maxLayers` + 323 夹取（主代码），届时 228 再加一条上限判据 |

## 六、2026-11-08 战报全量导出对账（`bug-report-1794144522505.md`）

> 来源：老板上传的全量导出（battleLog / battleFacts 全流 / ally·enemy 快照含 `_mods` 账本 / domLogText）。只读核对，未改主代码。
> 三档收口：**确认为 bug 2 条 · 口径差异（不算 bug）7 条 · 待定 2 条**。

### 6.1 确认为 bug（2 条）

| # | 位置 | 印出来的 ≠ 实际算的 | 改哪一侧 |
|---|---|---|---|
| 1 | `content/001-game-data.json` L1103 ↔ `content/002-hex-enhance.json` L22 | buff 面板描述写「姐姐强化补满到 5」，引擎读 002 的 `sister.unity.recruitTarget = 6`，且摘要文案按 `hasXiaoZhaoSister` 合并配置生成（`render/411-facts-misc.js` L71）⇒ 姊版实际补 6 人、面板说 5 | content 文案 5→6（低危、纯文本） |
| 2 | `core/212-battle-attack-chain.js` L499 | 同一份 attack 快照里 `attackerMaxHp` 用 `Math.floor(unit.maxHp)`，而 `attackerHp` 走 `fmtHp`（≥10 取整）；本报告实证同一实数 165.825 写成 `attackerHp=166`、`attackerMaxHp=165`。同批 miss 快照的 maxHp 反而走 `fmtHp` 写 201 | 主代码 L499 → `fmtHp(unit.maxHp)`（仅快照字段，不动结算） |

### 6.2 口径差异（不算 bug，7 条，依据已核到行）

1. **众志成城「4 人」vs「6 人」**：**6 是对的**。人数档位取 `aliveN = team.filter(u => u.alive).length`（`core/204-buff-system.js` L251），**含召唤物**（本局蹦蹦 u122 计入），6 人档 = 攻 +20% / 防 +30%，与 `_mods` 账本一致；「补满 4 人」是**补员目标** `recruitTarget`（普通版 4、姊版 6），不是人数口径。摘要文案由 `render/411-facts-misc.js` L71 读配置生成，不是写死文案。
2. **`unityApply` ×12 + `skillAnnounce` ×6**：双通道声明，不是重复记账。apply 是纯记账 fact（`infra/107-fact-contract.js` L185 `renderFn:null`，不进战报）；announce 带 `line:false`（`render/407-facts-attack.js` L340 直接返回 null）；`addMod` 每属性只调一次（`core/204` L258-259），战报只有 1 行 buff-summary。
3. **吸星三数严格相等**：受害者逐项增量合计 = `absorbedTotal`（atk 0.316+0.1+0.1+0.269+0.323+0.1+0.368+0.381+0.344+0.354=2.655；def 合计 2.203；maxHp 合计 13.275）；施术者俞莲舟三条正增量同值。`cue.targets` 与 `beneficiaries` 数值一致（u31 0.316/0.284/1.625 … u40 0.354/0.236/1.4）。注意：`beneficiaries` 含施术者 3 条正增量（`modules/334-common-absorb.js` L85-87），全表求和会翻倍。
4. **破防条目排在命中结算前**：设计。`core/217-effect-handlers.js` L87-94 在伤害计算前把 -2 写进目标 def（本次 `defBase 36→34`、`defAct 34+4=38`）；`render/407-facts-attack.js` L156 再把条目 unshift 到组首；`04 职业设定.md` L44 明确「破防在 beforeDamageCalc 阶段执行，破防后的防御直接参与本次伤害」；历史履历 L847 同口径。`defReduced:2` 与 `pendingDefReduceFact.reduce:2` 同源（`core/217` L92/L94）。
5. **伤害行印 18、血条只掉 13**：设计口径。波动减伤 `hpBonus`（本击 5）在 `core/212` L337-338 从扣血里抵扣，`dmg` 本身保留供吸血/反伤/破防计数（L239 注释）；玩家可用明细「减伤5」对上 18-5=13。
6. **取整**：`snap.attackerHp` / `snap.targetHpAfter` / `damage-text.hpAfter` 与对应 `*Real` 都走 `fmtNum`（`infra/102-core-utils.js` L162-180：<10 一位小数、≥10 取整）；`domLogText` 寒离飒 `血163/163` 与快照 162.5 只是取整（`ui/706-main-battle.js` L302 走 `fmtHpText`）。唯一例外是 6.1-2 的 `attackerMaxHp`。
7. **可疑 state 字段全部设计**：`_crossdressRolled:false`（`core/218-state-keys.js` L242 默认为假，只有彭莹玉 `modules/338` L65 置真）；`_immuneExecute:true`（`modules/319-elite-mingjiao-hanlisa.js` L35，寒离飒免斩杀）；`_hlsTaken:[18.2]`（同文件 L191-193 最近 3 回合承伤桶，记 dmg 不记扣血，`ui/720-hanlisa-aim.js` L787 取档）；破防 `ttl:'permanent'`（`core/217` L91，`tests/mutation-teeth.mjs` L225 明确断言）。

### 6.3 待定（2 条）

| # | 现象 | 待拍板 |
|---|---|---|
| 1 | 破防 -2 被众志成城乘区放大：`getStat=(base+add)×(1+mul)` ⇒ 面板实数 36.5508→33.9508（实掉 2.6），而本次伤害算式按 floor 后 -2 用 34；同一条「防御 -2」两种口径 | 是否统一（破防改走乘区/调 getStat 顺序，或接受并改文案） |
| 2 | 「造成 18 伤害」与血差 13 的文案口径（见 6.2-5） | 是否把伤害行改成印落地扣血 `dmg - hpBonus`（渲染侧） |

## 七、D14「词条装备与套装」域转交（2026-11-08，规则 319-323）

| # | 文件 | 行为 | 证据 | 影响面 |
|---|---|---|---|---|
| 1 | `modules/324-elite-mingjiao-brother-laststand.js` L35 | 妹永久背水吸血比例写死 `_brotherLastStandLeech = 0.8`；`content/002-hex-enhance.json` 的 `brother.lastStand` 只有空对象，无 `leechRatio` | 实读 324 L35 与 002 `brother.lastStand = {}`；团队版同机制取 `sister.lastStand.leechRatio = 0.05`（core/204 L223）⇒ 同一「背水吸血」两套口径，妹版 0.8 无配置可对账 | 妹背水吸血数值进不了「配置 vs 实际」对账，改数值必须动主代码。建议把 0.8 提到 002 `brother.lastStand.leechRatio`（或明确复用 sister 值），再由 stat-decl 补 `lastStandLeech` 契约 |
| 2 | `modules/302-elite-skills.js` L329/L331 | 飞行·猎杀成长 atk +2 与未命中 +6 个百分点均为代码字面量，无 001/002 配置键 | 实读 302 L329 `value: 2`、L331 `missBefore + 6`；全库反查 flyerKill 无配置来源 | 调数值必须改代码；体检只能按常量哨兵（323 已钉住 +2/0/6 三档），判不了「配置值」。建议抽到配置或在 stat-decl 登记 `flyerKill` 契约 |
| 3 | `tests/stat-decl-vs-actual-check.mjs`（公共层，框架会话单写） | 契约表仍缺 5 个 group：`brotherLastStand` / `brotherLastStandWarrior` / `brotherLastStandWarriorGrow` / `flyerKill` / `lastStandLeech` | `node tests/coverage-ledger.mjs` 的【账本 group 无契约】段落列出的正是这 5 个 | `coverage-ledger --enforce` 会持续判「不服从」。D14 已用 319-323 在规则侧覆盖前 4 个，但「无契约」口径只认 stat-decl 表，需框架会话补登；`lastStandLeech` 留给预留的 324 号 |
| 4 | `modules/324`（妹背水三组词条）与 `modules/302`（flyerKill） | 只写账本、不发任何 fact（324 L32-41/L115-117、302 L329 均无 push*Fact） | 实读上述行；战报只有 SKILL_ANNOUNCE 文本，无结构化数值声明 | 体检只能从终局快照反查账本，判不了「战报数字 vs 实落」（322 只判账本↔配置）。若未来战报/面板要展示成长层数或背水乘率，需主代码补 fact |

## 八、D1「回合时序与抽签」域转交（2026-11-08 第 195 轮·续）

| # | 文件 | 行为 | 证据 | 影响面 |
|---|---|---|---|---|
| 1 | `tests/rng-draw-runtime-baseline.json`（公共层，需框架会话/改动方重录） | 运行期抽签次数基线已过期：基线只覆盖 10 个 (seed,stage)，巡检现在是 35 个；且 33 场次数与基线不符（2:1 682→584、3:1 825→673、1:3 554→582 …，其余「不在基线」） | 干净 HEAD 快照跑 `node tests/rng-discipline-check.mjs`：① 同种子双跑 35 场全部一致（序列可复现，绿）、② Math.random 0 处（绿）、③ 静态计数 134→133 仅提示、④ 主判据 33 场红 | ④ 是主判据，不重录就一直红。按规矩重录必须与**造成位移的代码改动**同一次提交（`REGEN=1 node tests/rng-discipline-check.mjs`）。本域没改战斗代码，不代为重录 |
| 2 | `modules/338-elite-mingjiao-pengyingyu.js`（抽签点 3 → 2） | 彭莹玉的抽签点少了一处（删签或抽成公共函数） | `tests/rng-discipline-check.mjs` ③ 明细标注「3 分钟前改过」；④ 同批出现 33 场位移 | 若确实是抽成公共函数，④ 会保持原次数；现在 ④ 也变 ⇒ 大概率是真删签/换签，需要改动方确认是否符合设计 |

> 本域本轮测试侧资产（tests-only）：`health-rules/9085-round-settlement-order.js` V1.1.0（前导结算族扩到光环/圣火/灵魂汲取/众志成城，只判首次出现以避开回放器补发的妹妹永久摘要）、`health-rules/9087-round-boundary.js` V1.1.0（终局清场事实允许落在 ROUND_END 之后 + 回合号上界/封顶）、`tests/round-order-check.mjs` V1.0.0（回合四相位运行期巡检，独立于 rules-replay）、`rng-discipline-check.mjs` V1.3.0（同种子双跑加「抽签次数逐场相等」、静态计数降为提示、选 Buff 与战斗抽签分流校验）、`draw-outcome-guard.mjs` V1.0.0（平局口径静态守卫；`tools/816` 的 9 处空值守卫见 S9/S15，本域不改 tools）。

## 九、反伤/控制窗口 + 何太冲三技能 域转交（2026-11-08，规则 301-302 / 307-309）

| # | 文件 | 行为 | 证据 | 影响面 |
|---|---|---|---|---|
| 1 | `modules/314-elite-sixsects-hetaichong.js` `tryRedBlood` L136-181 | 红血触发（hp ≤ 40%）只发 `SKILL_ANNOUNCE` 文本，不发任何带**触发帧血量**的结构化 fact | 实读 L140 判定 `subject.hp > subject.maxHp * redThreshold` 后直接走分支，全函数无 `log.push({factType:...})`；`ON_UNIT_ACTED` 载荷也不含 hp | 体检无法核对「触发是否真的 ≤40%」（用挨打行的 `hpPctAfter` 回溯会被中间毒/光环改血污染，309 已删除该判据）；建议触发时补一条 fact（uid / hpBefore / maxHp / thresholdPct） |
| 2 | `modules/314` L147-174 | **两仪双方同时红血**（`partnerRed === true`）时，搭档走不进任何分支：`_redBloodUsed=true` 已置，但既无「两仪互换」也无「单人红血」公告（只有 `subject.uid === he.uid` 才走单人规则，搭档不是 he 就静默） | 实读 L147 `if (partner && !partnerRed)`、L171 `else if (subject.uid === he.uid)`，搭档同时红血两条都不成立；L177-180 加血行仍会对 subject 落账 | 战报缺「搭档也红血」的报幕，309 会对「加血行没有前置红血行」判红；需主代码补该分支文案或明确搭档是否也不该加血 |
| 3 | `modules/314` L85-110 `AFTER_DAMAGE_APPLIED` 挂标 | 只校验 `unit.camp === he.camp`（挂号人同营），**不校验目标阵营**：`t.alive && t.state` 即挂标 | 实读 L89-91；同一 handler 内无 `t.camp !== he.camp` 的拦截。回放（seed=1 stage=2、seed=3 stage=3）出现同阵营挂标记录：何太冲(enemy)标记明月(enemy)、峨眉妙清(enemy)标记宋青书(enemy) | 若友伤/溅射路径能把伤害落到同营目标，就会给自家人挂 🎯 并吃 ×1.3/×1.1 加伤；308 只在结构化 uid（`unitUid`+`floatUid`）齐全时判红，避免同名跨阵营误报，但根因仍在主代码 |
| 4 | `modules/314` L82 乘区公告 | `pushSkillAnnounce(data.log, he, '箭靶标记', ...)` 的 `unitName` 恒为「何太冲」，真实出手者只在 `floatUid` | 实读 L82 传入 `he` 而非 `unit`；308 已改读 `d.floatUid` 判定挂号人档位 | 战报/详情弹窗若按 `unitName` 展示会显示错人；建议公告带显式 `carrierUid`/`carrierName` |
| 5 | `modules/314` L18 头注释、`core/218-state-keys.js` L131 | 注释写「3 回合 / 刷新为 3」，`content/001` 的 `attackMark.rounds` 实际是 2，代码读配置（真实窗口 2 回合） | 实读 314 L18「3 回合、不叠层」、218 L131「何太冲命中刷新为 3」；配置为 rounds=2 | 纯注释漂移，不影响运行；308 按 content 值 2 判「未过期就重挂」，注释不修会持续误导下一位维护者 |

---

## 夜间第 195–199 轮转交登记增补（2026-11-09 合入时保留）

# 体检已知转交清单（known transfers）

> 2026-10-17 第 97 轮建立。背景：审核发现「转交中的项与真回归同为 ❌」会侵蚀红线威信
> （狼来了）——本清单把"已定位根因、转交块已写、等主代码侧落地"的项与"真回归"分开显示。
>
> **规则**：
> - 登记条件：根因已坐实（有打桩/实证）+ 转交块已写入 `tests/体检迭代日志.md` + 不是体检自己能修的。
> - 转交态显示为 ⚠️（rules-replay）/ 在 run-all 汇总里注明，**不计入退出码**（转交中 ≠ 体检坏）。
> - 主代码侧落地后**立即划掉**（改本文件 + 复跑转绿）；划掉前每轮 rules-replay 都会带出它，不会烂尾。
> - "等用户定夺"的项（基线/金样）也登记在此，状态标 `待定夺`——同样不染红主线，但每轮可见。

## 一、转交中（等主代码侧落地）

| 规则/检查项 | 根因（一句话） | 转交块位置 |
|---|---|---|
| 张三丰核心机制回归(严阵以待/如沐春风/生生不息) | 众志成城补员召出的张三丰克隆，组件 register 只绑第一个克隆，计数断档（count 到 3 停）⇒ 坚阵以待永不触发 | 迭代日志「第 97 轮补记四」 |
| ~~张三丰生生不息回合开始触发缺失(回归)~~ **【登记撤销 第 187 轮】** | 2026-11-07 补做「收缩基线须同步本表」（rule-branch-idle-selftest.mjs L79 的明规，第 186 棒只收缩了 BITTEN_BASELINE、漏了这里）：该条红经 142 V6.1.11 证实为**规则自身假阳性** —— 张三丰可被众志成城中途召唤，旧判据把进场前回合也算作「缺生生不息」；补 activeFrom 后标准样本零报 ⇒ 非主代码缺陷，转交豁免失去依据。撤销后 142 恢复作证资格（否则变异树里它报红仍被标 ⚠️ 而排除），**判定阈值一字未改，只是去掉一条过期豁免**。141「张三丰核心机制回归」仍 fail>0、根因未销，登记保留。 | 迭代日志「第 97 轮补记四」/ 第 186·187 棒 |
| ~~唐文亮冲刺落地(回归)~~ **【已闭环 第 115 轮】** | （原根因：拽位遇免疫者静默失败但报幕仍宣称）并行会话 9406a6c/a74dbe6 已按第 114 轮转交块落地「照实报幕」（拽成功写「拽至N」、免疫写「纹丝不动」），规则复测 21/0 转绿；本轮另修掉规则自身 3 类假红（隐形位移致站位回溯失真/反手冲刺补一刀延迟致目标认错/召唤多实例按名认错），见 V1.1.3 | 迭代日志「第 114/115 轮」 |
| ~~unity（众志成城攻防乘阶，2044 条词条）~~ **【已闭环 第 98 轮 f7b3dc3】** | core/04 applyUnityBonus 纯 addMod 无声明侧 fact，体检无可比对物 | 迭代日志「第 97 轮补记五」 |
| ~~lastStand（背水一战残血增伤，83 条词条）~~ **【已闭环 第 98 轮 f7b3dc3】** | core/04 纯 addMod 无声明侧 | 迭代日志「第 97 轮补记五」 |
| ~~twDash（唐文亮冲刺转战士，6 条词条）~~ **【已闭环 第 98 轮 f7b3dc3】** | modules/26 addRoleBonus 纯 addMod，ROLE_CHANGED 只带总值不带增量 | 迭代日志「第 97 轮补记五」 |

| ~~张无忌九阳神功回复量(回归)~~ **【已闭环 2026-10-22 主代码落地】** | 治疗家族·账本口径 12 处之一（core/15 九阳 recordHpAudit 改记落地值 + previewHeal 出口 floor）；用户 2026-10-22「你自己改吧」授权直接落地，stat-decl 13 治疗契约偏差全 0、EXIT=0 | 本会话（对话中给出的转交块） |
| ~~嗜血狂刀吸血(回归)~~ **【已闭环 2026-10-22 主代码落地】** | 治疗家族·账本口径 12 处之一（core/04 嗜血 ×2 分支 recordHpAudit 改记 leechVal 落地值）；同上授权落地 | 本会话（对话中给出的转交块） |
| ~~韦一笑蝠影汲血吸血(回归)~~ **【已闭环 第 122 轮·规则侧口径修正，非主代码改动】** | **第 115 轮转交块的定性是错的**：真因不是「max(1) 漏守」，而是**满血落地归零**——core/15 rawHeal = max(1, floor(dmg×ratio)) 恒 ≥ 1，随后过 previewHeal 夹 `maxHp-hp` 缺口（core/13），满血时缺口 0 ⇒ 落地值 0。实证（seed=4 stage=2 父攻击快照）：r22/r23 韦一笑 hp=maxHp=25（满血）→ heal=0、上限不变；r24 hp=16/25（缺口 9）→ heal=1、上限 25→26。规则 159 V1.1.0 已按落地口径收紧（新增「heal ≤ 缺口」「非负整数」「heal=0 必须满血或抑疗可证」三条硬判据），满血误报 31 场归零、仍带牙（去掉 max(1) 打桩 ⇒ fail 0→6）。**主代码侧无缺陷，转交销项**；衍生一个设计问题转「待用户定夺」：满血时是否也该按 heal 抬上限（现行为：满血不抬） | 迭代日志「第 122 轮」 |
| ~~张无忌九阳神功回复量(回归)~~ **【已闭环 2026-11-14 主代码落地】** | **第 185 轮重新登记（原 2026-10-22 销项即本次复发）**：文案「+N，A→B」三个数在**同帧多次回血**时全部失真。病由（探针实证，seed=5 stage=7）：core/216 发 fact 时按**结算前**的 unit.hp=213 算缺口 22、写 `heal=22 / hpBefore=213 / hpAfter=235`；但 core/217 HEAL handler 执行时 unit.hp 已被同帧**另一笔回血**抬到 216.8，capped=18.2，落地只有 18.2 ⇒ 玩家看到「+18，213→235」，而 +18 与 213→235 两个数**互相矛盾且都不是真值**（真实是 216.8→235，+18.2）。全量统计（20seed×7关）：945 条九阳 fact 里 **175 条 heal≠healActual**，其中 **11 条连血线都对不上**。规则 V6.3.5 已把断言3 从「空转的文案自比」改成「fact.heal ↔ healActual 跨路径对账」（旧版这条恒真、一条都抓不到），11 条即由此暴露。转交块见迭代日志「第 185 轮·转交块一」：core/216 的 hpBefore/hpAfter/heal 应改为**延迟到 handler 落账后回写**（与本文件上两行「同帧重复声明吃增量」同根因，建议一起收口：handler 内以实时 hp 重算并回写 factData 的三个字段） | 迭代日志「第 185 轮」 |
| 乘风击退换位异常(回归) | **第 185 轮新登记**：击退宣告的落点与实际落点不符。实证 seed=13 stage=5：L89 `buff-push` 宣告「唐文亮从4号位击退至7号位」（pushTargetUid=u24129, newPos=7），但之后**没有任何 push/swap/静默位移记录**，L95 的快照里 u24129 已在 **2 号位**（6 次出场全在 2 号位）。即「宣告 7、落地 2」且无第三方改写的痕迹 ⇒ 不是规则读错位置（规则已排除 swapMovedUids/isSilentRelocate 两类打断），是击退落地本身被覆盖。转交主代码：核对 core/13 moveUnitPosition 与乘风击退（modules 侧）对 newPos 的写法，以及同帧内是否存在第二次 relocate 未发事件 | 迭代日志「第 185 轮」 |
| 吸血上限提升数值(回归) | **第 122 轮重新定性（原写「增量漏写」不准）**，实为**两处 maxHp 口径不同源**的真缺陷：core/15 L243 用 `unit.maxHp + heal`（unit.maxHp 已被 refreshMaxHp floor 成整数）算 decl.maxHp，core/16 L123 用 `getStat(unit,'maxHp')`（base+mods，保留 1 位小数）算 delta ⇒ base 上限为 x.5 时首次吸血只抬 0.5（heal=1 却 maxHpDelta=0.5），**少抬的 0.5 永久丢失**；极端时 delta 为负（decl.maxHp=132 < cur=132.5 ⇒ delta=−0.5）被 `if (delta>0)` 静默吞掉、factData 写成 0。实证同见 seed=5 stage=1 打桩序列。规则 164 V1.1.0 已修掉其中「跨通道归因误报」部分（闪避通道 WEI_DODGE_LEECH 独立抬上限被误算成命中通道漏写，5 场假红），并新增判据「heal>0 ⇒ maxHpDelta===heal」把 22 场真缺陷登记在此。转交主代码：两处口径同源（都用 getStat 或都用 unit.maxHp），并对 delta<0 显式告警而非静默置 0 | 迭代日志「第 122 轮」 |
| 吸血上限·同帧重复声明吃增量 | **第 122 轮新登记（口径修正后才可见）**：seed=12 stage=4 实证——同一帧内两次吸血声明都用**声明时**的 unit.maxHp（76）算 decl.maxHp=78，第一击 delta=2 已把上限抬到 78，第二击 delta=0 ⇒ 第二击吸血 2 点**没抬上限**，战报却仍写「上限→78」。转交主代码：同帧多击的 decl.maxHp 需按序累加（或 handler 内以 `getStat` 实时值重算目标） | 迭代日志「第 122 轮」 |
| 显示数值单一出口(浮点尾巴) | **第 192 棒新登记**：`modules/337-elite-mingjiao-zhuangzheng.js` 锤裂人未倒的报幕把内部浮点 `N` 直接插进文案（seed=3 stage=6 实测「N=29.39124375」）。转交主代码：`N=${n}` → `N=${fmtNum(n)}`（转交块见迭代日志「第 192 棒」）。规则本身 150 场只此 1 条命中，修好后自然转绿 | 迭代日志「第 192 棒」 |
| 飘字伤害数值与正文同源 | **第 192 棒新登记**：`render/407-facts-attack.js` 主伤害行正文走 `fmt1(=fmtNum)`（如 9.8），而 `dmg` 字段走 `Math.round`（写 10），player/509 用该字段发飘字 ⇒ 战报写 9.8、飘字飘 10，同一结算值两处各取整一次。2026-11-08「显示统一 fmtNum/fmtHpText」只改了正文、漏了该字段（行内注释仍写旧的"都是 Math.round"）。实测 500 条/140 场。转交主代码：`dmg: Math.round(dmgResult.dmg)` → `dmg: fmtNum(dmgResult.dmg)`（转交块见迭代日志「第 192 棒」） | 迭代日志「第 192 棒」 |
| 小昭妹/姐不可选期被打(回归) | **第 121 轮扩样本取证新发现（固定 20 seed 样本不触发，seed=29 stage=7 实证）**：小昭·妹已飞天（_spiderFlying）后，**概率连击路径仍把她当目标**——主路径 core/03 canBeTargeted/getFronts 都排除了 _spiderFlying，连击沿用上一次攻击的目标未重走可选性过滤；伤害被 core/13:221 拦下（血 96→96）但战报仍宣称「造成 17 伤害」⇒ **战报说谎**（与第 114 轮「冲刺拽位失败仍照实报幕」同族）。规则侧不改判据，转交主代码：连击取目标时补飞天/附身过滤，或照实报幕 | 迭代日志「第 121 轮」 |
| 治疗家族·账本口径总说明 | 12 处（九阳/嗜血×2/热血/快乐/蓄力回复/回春术×2/轰拳吸血/左拳九阳/乾坤衍生/落地回血）已全部 2026-10-22 主代码落地（九阳/嗜血 2 条转交闭环）；**韦一笑蝠影已销项**（第 122 轮定性修正：真因满血落地归零，非 max(1) 漏守，主代码无缺陷）；**吸血上限仍转交中但已重新定性**（core/15 与 core/16 两处 maxHp 口径不同源致少抬 0.5/delta 为负被吞，非原「增量漏写」）+ 新登记「同帧重复声明吃增量」；另 4 处已核同口径不用改(WEI_DODGE/FLYER_REGEN/PHANTOM/CLAW_HEAL)。落地后体检侧 5 条治疗规则数值口径放宽为「≤公式原值+整数+heal==hpAfter-hpBefore」再复核转绿 | 本会话（对话中给出的转交块） |
| 台词池双向一致性(taunts) | **第 143 轮吸收夜检 144 重写 V1.1.0** 引入判据③（职业池覆盖）：`ROLE_TYPES ∪ content.roles` 每个职业在顶层 `taunts` 须有非空 attack+kill 池。P0（5818419a 小昭·姊身份职业改蝴蝶）用 BUTTERFLY **替换** JAVELIN ⇒ `ROLE_TYPES.JAVELIN` 缺失且 `taunts['蝴蝶']`/`taunts['标枪']` 职业池为空；任何 role=蝴蝶/标枪 且无名字池的单位 `getRandomTaunt` 会抛"台词池缺失"。夜检刻意「宁严勿漏」，fail=140 属预期内信号（已验证上游 dde5b2e6 补了 `taunts['小昭·姊']` 名字池，但职业池 `taunts['蝴蝶']` 仍空）。转交主代码：补 `taunts['蝴蝶']` 职业池（转交块已在本会话给出）；`taunts['标枪']` 是否同补待用户定夺 | 本会话（对话中给出的 taunts['蝴蝶'] 转交块） |
| ~~伤害公式与明细一致性(回归)~~ **【已闭环 2026-11-08 主代码落地】** | 第 191 棒登记：`DMG_REDUCTION` 只扣 `bonusDmgTotal` 不写明细。主代码已在 `core/217` L115 补负项明细（`val>0` 才入账），规则 181 复跑 150/150 全绿 | 迭代日志「第 191 棒·转交块一」 |
| ~~完全挡下仍记伤害(回归)~~ **【已闭环 2026-11-08 主代码落地】** | 第 191 棒登记：乾坤整段吸收后仍被 `max(1,dmg)` 抬成 1。主代码已在 `core/212` L295-301 按「全吸收 ⇒ 0」保底，规则 183 复跑 pass=142/fail=0 | 迭代日志「第 191 棒·转交块二」 |
| ~~暴击计数与事实一致(回归)~~ **【已闭环 2026-11-08 主代码落地】** | 第 191 棒登记：`core/209` L226 先 `calcFinalDamage`（`core/212` L239 `critCount++`），之后才做 `_immuneShield` 免疫判定 ⇒ 被护罩整段挡下那一击只产 IMMUNE fact、面板暴击次数 +1。主代码已把计数收口到实际落地路径，规则 184 复跑 **156/156 全绿** | 迭代日志「第 191 棒·第二批转交块三」 |
| ~~溅射击中数值与目标(回归)~~ **【已闭环 2026-11-08 主代码落地】** | 第 191 棒登记：主伤害被乾坤护盾整段吸收后 `dmg=0`，`core/204` L531/598 仍生成 `splashDmg=0` 溅射并逐目标发 `SPLASH_DAMAGED` ⇒ 0 伤害也触发挨打增益/流星成长。主代码已加「`splashDmg<=0` 跳过声明」，规则 185 复跑 **77 pass / fail=0** | 迭代日志「第 191 棒·第二批转交块四」 |
| 同回合相邻同目标血量链连续性 | **2026-11-08 规则 230 新登记**：同回合里同一受击单位相邻两击的血量接不上（实测 41/156 场，抽检明细全部为血量上升）。病由：引擎侧静默回血以 `_events`(HP_CHANGE) 在组末入账，渲染层不产出行（如张三丰 159→174 无回血行），玩家看到「前击 148、本击 128」式跳变。转交主代码：静默回血必须产出带 uid 的回血行（`isHealEntry + healUnitUid + healAmount` 或带 `hpBefore/hpAfter` 的行） | 需求清单（本会话给出；规则 230 文件头注释） |
| 破防后伤害与减防值一致(回归) | **第 191 棒·第二批修订新登记（2026-11-08，复核后确认非遗留）**：`core/203` L220 的 `decl.factData.reduce` 用**实数** `getStat(target,'def')`（0.8），`core/217` L86 却夹到 `refs.defBase = floor(def) = 0` ⇒ 实际 `reduce=0`；而 `core/217` L90-93 在 reduce==0 分支把 `decl.factData` 原样塞进条目 ⇒ **战报写「减防 0.8」、实际一点没减**。取证：seed=20 stage=1，该前置同对 ATTACK 事实 0 条、本对破防 0 条 ⇒ 不是上一击遗留。实测 1/156。转交主代码：声明侧改用与 handler 同口径的 `floor(getStat)`，或 reduce==0 时不产 BREAK_DEF 条目 / 写入实际 reduce=0 | 迭代日志「第 191 棒·第二批修订」 |
| 蝶变附身窗口成对与宿主归属(回归) | **2026-11-08 第 D6 域重新登记（窗口成对已闭环，新增「关闭后宿主词条清理」缺陷）**：旧缺陷（`modules/322` `_executeReturn` 先 `Object.assign(_butterflyHost:null)` 再读该字段 ⇒ HOST_DEAD 的 hostUid 恒为 null）已由主代码修为进函数先存 `hostUidBeforeClear`，23 条 HOST_DEAD 全部带对宿主 uid、配对违规 0。**新缺陷**：`_executeReturn` 的 host-alive 分支有 `removeModsByGroup(host,'butterfly')`，**宿主阵亡分支没有** ⇒ 156 场实测 **26 具宿主**在窗口关闭后终局仍带 `group='butterfly'` 词条（atk/def/maxHp 三件，全部走 HOST_DEAD 分支）。影响：① 宿主若被圣火复活会永久吃附身攻/防/血上限加成；② 残留 maxHp 词条抬高「全队 maxHp」分母，而姐姐飞回血量按该分母计算 ⇒ 飞回血量偏低。转交主代码：`_executeReturn` 的宿主死亡分支同样调用 `removeModsByGroup(host,'butterfly')` + `refreshMaxHp(host)`（转交块见本行） | 规则 262 文件头判据⑤ / 本会话 |
| ~~复活链缺「死亡事实」统一出口（规则 231 的观察项来源）~~ **【已闭环 2026-11-08 · core/213 UNIT_DEATH】** | 主代码 `aaff7277` 在 `resolveDeaths` 单一出口发 `UNIT_DEATH`（uid/name/camp/reason/hpBefore/hpAfter），`core/204` 复活前对 `_pendingDeath && hp<=0` 补一条。规则 231 V1.1.0 改认该通道后，原先 9 例「缺死亡前置」**归零**，已由观察项升为硬判据（156 场 pass=66 / fail=0 / skip=90） | 需求清单（规则 231 文件头注释） |
| 判胜点不落 fact（全灭时点的精确判定） | **2026-11-08 第 194 轮新登记（低优先）**：回放 fact 流里没有 `BATTLE_END / winner` 标记，规则 284 只能用「终局快照 0 活 + 该阵营最后一条 UNIT_DEATH」反推全灭时点。当前实测 0 误报，但若将来出现「全灭后又被别的机制拉起来」的复杂局，反推口径会吃力。建议主代码在判胜处落一条 `BATTLE_END`（winner / round / reason） | 规则 284 文件头注释 |
| 回合末 buff 到期不产 fact（规则 234/236 的取证盲区） | **2026-11-08 同上**：buff 到期递减（`remaining-1`、过期淘汰）发生在 player/回放 runner 的 `tickAndPickBuffs`，引擎 fact 流里没有「到期」行；DOT 又是在回合**开始**结算而非回合末。因此「回合末的 DOT / buff 到期 / 回血按固定顺序、每一步都产行」在当前取证面上做不出一条可判规则（规则 234 只判到「回合前导：roundStart→DOT/摘要→首次出手」，规则 236 只判结束符位置与跨回合衔接）。转交主代码：若要覆盖回合末结算链，需在引擎侧落 `BUFF_EXPIRE`（带 key/remaining/uid）或把到期递减写进 `buffSummary` 的 remaining 变化 | 需求清单（规则 234/236 文件头注释） |
| 标枪选靶射程(观测) | **2026-11-08 第 192 轮新登记**：156 场里 63 次可判标枪出手，**2 次选中射程外目标**——seed=17 stage=2 唐文亮 6 号位（中排，射程 1~6）选中 8 号位「蹦蹦」；seed=18 stage=7 唐文亮 8 号位（后排，射程 1~3）选中 7 号位「俞岱岩」。两条攻击 fact 均带 `skillAnnounce` 条目、`snap.linkReason=null`、`isDashStrikeFx=false`，即不是反击/跟随/冲刺反手拳标记路径。疑点：冲刺/七伤拳动作穿插导致「选靶时目标在前排、建组快照时已落到后排」或额外攻击未走射程过滤。规则 245 先降观察项（不染红）。转交主代码：确认这两击的选靶入口（是否 extraRequests 的 dashStrike 未打 linkReason），并核对 `core/207` 标枪 `rangeByRow` 过滤是否在建组前被绕过 | 规则 245 文件头 + 本轮回放记录 |
| 位移落位后快照一致(观测) | **2026-11-08 第 192 轮新登记**：156 场里 94 次可核对「宣告位移→下次露面」，**11 次落点对不上**。样本：seed=8 s2 昆仑紫阳 惑心换位宣告到 5 号位、下次露面 1 号位；seed=9 s4 周芷若 宣告 7、露面 1；seed=11 s3 唐文亮 宣告被换位到 2、露面 3；seed=13 s2 峨眉慧心 击退到 8、露面 4。可能是后续静默位移（冲刺/撤退/两仪互换不发位移条目）或同帧快照早于落位写入。规则 248 先观察（不染红）。转交主代码：确认这些样本里是否存在未发条目的二次 relocate；若同帧快照早于 `moveUnitPosition` 落账，需把攻击快照取位时机后移或在 fact 里带落位版本号 | 规则 248 文件头 + 本轮回放记录 |
| 老当益壮/鹰王威压 `addMod` 缺 ttl（词条形态） | **2026-11-08 属性/成长/加成来源对账域新登记（规则 237 硬红）**：`modules/328-elite-mingjiao-yintianzheng.js` 两处 `addMod` 未传 `ttl`——L92/L93 `laoDangYiZhuang`（老当益壮，殷天正）与 L34/L35 `yingWangWeiYa`（鹰王威压，空性/空见/灭绝/何太冲/宋青书）。缺 ttl 的词条不属于 permanent/round/attached 任何一档，任何清理点都碰不到，也永远对不上「声明↔落地」口径。39 场回放命中 20 条，其余词条全部合法（0 误报）。转交主代码：两处补 `ttl: 'permanent'`（与现有行为等价、但让账本可清理可对账）；修好后 237 自动转绿 | 规则 237 文件头注释 |
| 阵亡单位跳过 round 清理，复活后词条叠加 | **2026-11-08 属性/成长/加成来源对账域新登记（规则 241 硬红）**：`core/210-battle-round.js` 回合开始清理写的是 `if (u.alive) removeModsByTTL(u, 'round')`，阵亡单位的上回合 round 词条（光环等）原样留在账本上；被「圣火不熄」原地复活后，复活的当回合又重挂一次 ⇒ 同来源同属性两条 round 词条叠加，攻/防虚增。实证 seed=3 stage=3：明教弟子3（u2081）第 6 回合阵亡、第 7 回合复活，终局 `空列光环/atk` 两条各 +2（声明只有 +2）。39 场仅此 1 例（0 误报）。转交主代码：复活成功后对目标补一次 `removeModsByTTL(u, 'round')`（或把清理条件改为「不论生死都清」） | 规则 241 文件头注释 |
| 流星溅射成长**整体不再发射**（`atkPerSplash` 键已改名） | **2026-11-08 夜间第 195 轮新登记（体检侧自查发现的机制级失效）**：`core/217-effect-handlers.js` L265 用 `enhance.atkPerSplash || 0` 取成长量，而上游提交 `ea7aafdb`（小昭·姊海克斯第二批）已把 `content/002-hex-enhance.json` 的 `sister.meteorShower` 从 `{atkPerSplash:2, duration:4}` 改成 `{trueDmgPct:0.05, duration:4}` —— **`atkPerSplash` 这个键在配置里已不存在**。`|| 0` 使 `perSplash` 恒为 0 ⇒ `if (hitCount>0 && perSplash>0)` 永假 ⇒ `METEOR_SPLASH_GROWTH` fact 零发射、`meteorSplashGrowth` 的 addMod 零落地。取证：156 场回放 fact 流里该 factType 一条都没有（collectFacts 已覆核能展开嵌套 entries），定向场次 seed 8 × stage 1-4 亦为空；旧口径下 155 规则 pass=0 fail=0 skip=156 正是这个后果的表象。转交主代码：确认姊版流星成长是否还该保留「每次溅射 +atkPerSplash 攻」，若保留则 `core/217` 改读新键名（或配置补回键），若不保留则删掉 L259-267 整段死代码 —— 二选一，别留 `|| 0` 静默兜底。规则侧本轮只做「不再假装在岗」（零样本改报不可取证），**未改任何判据、未替主代码判红** | `tests/health-rules/9036-meteor-growth-dup.js` 文件头 V1.2.0 |
| 敌方**同阵营占位冲突**：`明月` 与 `唐文亮` 同落 1 号格（第 2 关 seed=1 round 9/10） | **2026-11-08 夜间第 195 轮新登记（回放不变量首次捕获，取证已做实）**：`tests/rules-replay.mjs` 的 `pos 唯一` 不变量报 2 条 `明月 pos 冲突: 格 1 与 唐文亮 重叠`。逐步快照实测（探针 `[PROBE pos]`）：两人都 `alive=true`、`pos=1`、`camp=enemy`、`_flyMode/_butterflyHost/_stunned` 全空 —— 不是「一人已死仍占格」也不是附身/飞行态豁免场景，是**开局站位分配阶段就撞了**。可疑路径：`modules/330-battle-init.js` L626-641 的唐文亮抢位用的是临时洗牌数组 `twOrder.concat(twPriority)`，其中 `twPriority` 来自 content `roster.enemyElitePos.isTangWenLiang`；若该表第一位是 1 且 1 号已被张三丰占（L590-594 先锁 1），循环会跳过；但 1 号若**尚未**被占、唐文亮先抢到 1，随后 sm 段 L590 的张三丰锁位分支 `!enemyPosSet.has(1)` 已不成立 ⇒ 张三丰走模板/兜底另排，而**后段 L674 的 `emptyEnemySlots` 兜底仍可能把某个 `pos==null` 的杂兵塞进 1**（`emptyEnemySlots` 由 `enemyPosSet` 反推，理论上不该含 1，故此处只列为「最可疑」，未定论）。**本轮不替主代码改一行**，只如实登记 + 保留不变量判红（`rules-replay` 退出码 1 的一部分）。待主代码排查：开局分配完成后是否存在任何 `pos` 写回路径没同步 `enemyPosSet`；若是 `clone()`/换位类机制中途改 pos 未查重，也应在此收口 | `tests/rules-replay.mjs` L291-303（pos 唯一不变量，本轮未改判据） |

## 二、待用户定夺（可解释差异，等一句话）

| 检查项 | 性质 | 说明 |
|---|---|---|
| 胜负基线闸门（18 场预期变更 + 10 场回归） | 预期变更/回归二分已由 140-baseline 自动判定 | 18 场有业务提交可解释；10 场 winner 翻转待恢复旧行为或认可新行为，定了即可一次性重录 |
| 翻译层金样（4 类差异） | 全部可解释（isKuLianAttack 补传 + 单位 state 新字段 + _nineYinFirstDone 删除 + 战斗进程变化） | 用户确认后 `--update` 重录（约 2 分钟） |
| 韦一笑满血吸血是否抬上限 | 设计取舍（第 122 轮新增） | 现行为：满血时 previewHeal 夹缺口 ⇒ heal=0、上限不抬（吸血白打一次）。规则 159 已按现行为判（满血归零合法），若产品上要「满血也抬上限」则需主代码改 core/15（上限按 rawHeal 抬、hp 按落地值加），改后规则 159 判据 A3 需同步 |
| 覆盖率·宋青书未命中重试 13/140 | 样本不足类 | 触发条件苛刻（宋青书 + 苦练 + 未命中），非空转；已登记观察 |
| NINE_YANG_HEAL 零触发（账本 327→368 词条 / 声明 0） | 长期遗留（非并行会话新引入，f7b3dc3 已存在）：九阳神功回复的声明 fact 未被契约 extract 捕获，非空转 | 待定夺：补 announce 数值载荷或修 extract 后转严格 |
| 召唤者 uid（SUMMON_UNIT 只有 byName） | **契约缺口（第 D6 域 2026-11-08 新登记，2026-11-08 另一会话部分落地后更新）**：具名召唤点 313/318/326/339 已补 `byUid`（提交 `0c9f44f7`），**仍缺两处 `core/204`**：L154 雌鹰召唤只有 `summonName/summonUid/pos`（**连 byName 都没有**）、L344 众志成城补员只有 `byName: byName || '众志成城'`、无 `byUid` ⇒ 同名双谢逊/双张中时这两条无法按 uid 核对「谁召唤的谁」。规则 259 目前只验被召唤者 uid（不染红）。待主代码补齐这两处后，259 再加硬判据「byName/byUid 必填且召唤者存活」 | 规则 259 文件头 / 本会话 |
| 召唤物阵亡无独立 fact | 契约缺口（第 D6 域 2026-11-08 新登记） | 召唤物死亡只能由 ATTACK 的 `dmgResult.dead` 推断；被非攻击来源清场（吞掉/消散类）时体检看不见。规则 260 只按攻击判死。待定夺：是否补一条 `SUMMON_DEAD{summonUid, cause}` fact（补后 260 可加「阵亡必须有明确 fact」） |

## 三、结构不可达分支核销建议（第 123 轮整理，销挂账①）

> 由第 123 轮新增的 `tests/structural-dead-branch-scan.mjs`（V1.0.0）自动产出，两条通道互相印证：
> 通道 A 静态（同变量同字段「顶层读 ↔ state 读」并存 ⇒ 顶层那处恒假），通道 B 动态（父 fact 有量、分支零命中）。
> 样本 20 seed × 7 stage = 140 场。**候选 ≠ 缺陷**，下表均已给出实证与建议核销动作，等主代码侧拍板。

| # | 分支/守卫 | 实证（父 → 分支） | 定性 | 建议核销动作 |
|---|---|---|---|---|
| 1 | `XIN_HUN.isDead`（modules/26-songqingshu L225） | 父 179 → 分支 0；且 `XIN_HUN_DEATH` fact 同为 **0** | **定性修正**：第 112 轮写的是「读错层级（顶层 `_pendingDeath` vs `state._pendingDeath`）」，**不完整**——第 123 轮打桩把 L225 改成读 state 层后 isDead **仍 0 次**，通道 A 候选同步 1→0 ⇒ 真因是**时序**：新婚快乐结算发 fact 时，周芷若的致死尚未落定（`_pendingDeath` 由 core/13 结算阶段才写），读哪个层级都是 false | 不要只改读层级（改了也没用）。要么把 XIN_HUN / XIN_HUN_DEATH 的发射推迟到死亡结算之后，要么删掉这个恒假字段与其消费分支（modules/26 L226、render 侧），避免 UI 长期拿假值 |
| 2 | `BLOOD_THIRST_LEECH.isBrother=true`（core/04 L278-287 小昭·妹永久海克斯转移分支） | 父 196 → 分支 0（**对照指纹 `isBrother=false` 196/196 全中**，证明父 fact 正常发射、不是收集漏层） | **定性修正（2026-10-25 第 122 轮·日间线，推翻第 123 轮「结构性不可达」）**：第 123 轮写「_permanentBuffs 只在手选路径写入、全自动路径恒空」**不完整**——`player/512-battle-flow.js` L49-57 全自动选 Buff 时就会给明教侧存活妹塞永久副本（带查重），**真路径有写入**；缺的是**回放器建模**（tickAndPickBuffs 只建团队 Buff）。已在 rules-replay V6.7.2 + structural-dead-branch-scan 同口径补上，实测 140 场写入 94 个永久副本（嗜血 2 / 流星 16 / 惑心 14 / 热血 14 / 灵魂 Drain 11 / 众志成城 8 / 背水 7 / 圣火令 7…），妹永久分支从「全不可达」变为真实参与。分支前置条件（战士妹+永久嗜血+团队已过期）在样本里**真实出现过 1 次**（seed=7 stage=4 r20 探针实锤），但该回合妹的行动被「蛛变」占掉（r20 变战士、r21 变飞行）没出手 ⇒ 仍零发射 | **样本稀缺+行动权竞争，非结构不可达、非缺陷**。回放器保真度缺口已修（rules-replay V6.7.2，含两处顺序修正：回合 1 写入目标从原型改战斗克隆体、回合过渡先选后克隆）；「蝶血」渲染分支覆盖**已交付**（2026-10-25 第 123 轮 tests/xiaozhao-brother-leech-case.mjs，挂 run-all 第19项计退码）：强制妹模式扫 280 场命中 52 次，断言 fact(isBrother=true+正整数+妹名)/渲染(🕷️蝶血分支+数值一致)/账本(同值 bloodthirstLeech 落地记录)三对照，带 MIN_HITS=3 棘轮且咬牙实证（打断 picker 永久继承即红）。取证中发现并修掉的首版盲点：LEECH 声明经 core/10 L315-330 落进**攻击组 data.entries 嵌套层**、不产顶层条目——只扫顶层会全漏（与结构扫描器递归收集同口径才可见）|
| 3 | `XUANMING_DOT_TICK.isDead`（modules/30 L46） | 父 272 → 分支 0 | 时序性死守卫（读 `!u.alive`，早于 `finalizeDeaths`）| 同 #1：改到死亡结算后取值，或删字段 |
| 4 | `SPIDER_STRIKE.isDead`（modules/20 L241） | 父 41 → 分支 0 | 同 #3 同款 `!target.alive` 时序 | 同 #1 |
| 5 | `BUTTERFLY_HOST_DEAD.isDead`（modules/27-sister L275） | 父 8 → 分支 0 | **语义错位**：fact 描述「宿主已阵亡、sister 被迫返回」，而守卫读 `!sister.alive`——sister 本人是活的，故恒 false；render/35 L120 又把它透传成条目 isDead ⇒ UI 对飞回的 sister 永远判「未死」 | 改读宿主存活态（`!host.alive`），或改名为 `hostDead` 并直写 true；渲染侧同步 |
**顺带修掉的体检侧自身缺陷（非主代码）**：`tests/fact-dead-field-scan.mjs` V1.0.0 只读 `step.log` 顶层，而**声明类 fact 由 core/10 L303-305 / L382-384 塞进 attack-group 的 `data.entries` 嵌套层**（嗜血狂刀 / 热血奋战 / 溅射 / 反弹等全在此层）⇒ 54388 条里漏掉约 19051 条。V1.1.0 改为递归收集后样本 54388 → **73439**，新冒出 `bloodthirstLeech.isBrother`（222 次永假）与 10 条恒定候选（`rangedGrowth.growth` / `breakDef.type` / `heal.mode` / `heal.anchorVerb` / `qianKunBasic.*` …）。

## 四、维护记录

- 2026-10-23 第 123 轮：新增「三、结构不可达分支核销建议」整节（销挂账①），5 条零命中分支 + 1 条静态层级错位全部给出实证与核销动作；其中 **XIN_HUN.isDead 定性被修正**（第 112 轮「读错层级」不完整，打桩改读 state 层后仍恒假 ⇒ 真因是时序）；另修掉体检侧自身漏层缺陷（死字段扫描 V1.1.0 递归 attack-group 嵌套 fact，样本 54388 → 73439）。
- 2026-10-23 第 122 轮：① 韦一笑蝠影转交**销项**（真因是满血落地归零，非 max(1) 漏守，规则 159 V1.1.0 按落地口径收紧后 31 场假红归零且带牙）；② 吸血上限转交**重新定性**为「core/15 与 core/16 两处 maxHp 口径不同源」（22 场实证，含 delta 为负被静默吞掉）；③ 新登记「同帧重复声明吃增量」（seed=12 stage=4，口径修正后才可见）；④ 规则 164 V1.1.0 修掉跨通道归因误报 5 场。
- 2026-10-23 第 121 轮新增 1 转交：小昭妹/姐不可选期被打（连击路径未排除飞天单位 + 战报宣称伤害未落地）——由扩样本（seed 1-120，840 场）取证发现，固定样本覆盖不到。
- 2026-10-21 第 114 轮新增 1 转交：唐文亮冲刺落地（拽位静默失败但报幕宣称，同上同型不同路径）。
- 2026-10-22 第 115 轮：唐文亮冲刺落地转交**闭环**（并行会话落地照实报幕）；治疗家族转交**当晚补齐为完整版**（12 处 before/after，独立 worktree 打补丁验证 13 契约偏差归零 + 咬牙 474/474，跑完还原主代码零触碰）——完整块见本会话（对话中给出的转交块）。
- 2026-10-22 晚：用户「这么多怎么转交，你自己改吧」显式授权，治疗家族 12 处/8 文件 recordHpAudit 改记落地值 + previewHeal 出口 floor 已**主代码落地**（stat-decl 13 治疗契约偏差全 0、EXIT=0）；九阳/嗜血 2 条转交闭环；韦一笑蝠影/吸血上限 2 条为 12 处覆盖范围外独立缺陷，仍转交中待另立块。
- 2026-10-17 建立（5 转交 + 3 待定夺）。
- 划记：2026-10-17 免疫破防（seed=1 stage=5 多加）——并行会话 99dee79 改条目形态致复发，当日已由 BREAK_DEF 文本通道闭环（f700eab），未及登记即销项。
- 划记：2026-10-17 第 98 轮（f7b3dc3）unity / lastStand / twDash 三处「纯 addMod 无声明侧」盲区已闭环——主代码补 LAST_STAND_APPLY / UNITY_APPLY / TW_DASH_APPLY 纯记账 fact（renderFn:null，不进战报）+ stat-decl 新增 UNITY/LAST_STAND/TW_DASH 三契约（49→52），scan-groups 盲区清零；咬牙验证三契约均命中（BITE_EXIT=1）。销项。
- 2026-10-24 第 119 轮数据卫生：`butterflyAttach.atkTransfer` 载荷死字段候选实证为**不可达分支**——`flyDirection` 写死 `'left'`（sister.js L61/L205，源自 550d207 纯搬运、非回归），配置 `atkRatioRight=0.5`（向右飞转攻）整支不可达 ⇒ atkTransfer 恒 0（普查 185 样本唯一值 0 + flyDirection 唯一值 left 佐证）。游戏正常（小昭·姊一贯向左飞、转防不走攻），**非功能 bug**。待业务侧定夺：补「方向选择」逻辑（按宿主位置？）或删死配置 atkRatioRight + 'right' 分支。
- 2026-10-24 第 128 轮：销掉第 127 轮挂账第一条的一半——`HLS_JIUYANG_HEAL` 定性由「样本未覆盖」更正为**契约绑定键过期（真·假绿）**，绑的 `label='九阳神拳回复'` 在主代码全库零命中（实际为 `'左拳·九阳回复'`），已按实际 label 重绑并实测「声明 61 · 严格比对 61 · 偏差 0」；`BAGUA_DEF` 定性更正为**设计上的回归哨兵**（2026-10-08 改版删对冲后不再加防）、原「撤除契约」待办作废；新增 `tests/contract-binding-drift-selftest.mjs`（V1.0.0，3 条断言，挂 `run-all.mjs` 第 11 项计退码）把「契约↔主代码接线松动」做成常驻红线。详见第五节第 5 行。
- 2026-10-24 第 126 轮：46 颗牙**全量重算**（46 棵变异树 × 三件套，6m32s），结论矩阵落盘 `tests/牙口矩阵.md`（46 行）；同轮修掉 harness 证据黑洞（`mutation-teeth.mjs` V2.9.13：转交中 ⚠️ 规则的头行与明细此前被 `run.sh` 的 grep 过滤掉、在 `parseBlock` 里无归属）。新增本节「五、牙口盲区 / 覆盖缺口待办」。
- 2026-10-25 第 122 轮·日间线（合并夜间 129-133 轮后）：**修回放器「小昭·妹永久海克斯继承」保真度缺口**——结构扫描器通道 B 报 `BLOOD_THIRST_LEECH.isBrother=true` 父 196/分支 0，第 123 轮定性「结构性不可达」被实证**推翻**：真路径 `player/512-battle-flow.js` L49-57 全自动选 Buff 就会给妹写永久副本，缺的是回放器建模。rules-replay V6.7.2 补 tickAndPickBuffs 永久继承（仅明教侧、带查重、remaining=Infinity），并修两处顺序错误（① 回合 1 写入目标是 allyTeam 原型而非战斗克隆体；② 回合过渡先 clone 后选 Buff，副本全落进被丢弃的旧单位——clone 深拷 state 但发生在写入前）。structural-dead-branch-scan 同口径补齐。实测 140 场写入 94 个永久副本，妹永久分支（嗜血/圣火令/背水/灵魂 Drain/流星/众志成城…）从全不可达变为真实参与；isBrother=true 仍零发射但定性改为**样本稀缺+行动权竞争**（前置条件 seed=7 s4 r20 出现过，该回合行动被蛛变占掉）。夜间 129-133 轮成果（4 个新自检器 + 分支指纹可区分性 + 牙口证据链对账 + 死断言自查）已全部合入 main。
- 2026-10-25 第 123 轮：**tickAndPickBuffs 九份拷贝收口为唯一来源**（tests/_lib/buff-picker.mjs V1.0.0，按第 133 轮 _lib/rule-branch-extract.mjs 先例）。拷贝实证分化三档：权威版（rules-replay V6.7.2：cols/rows+永久继承+carry 门）/ 中间版（140-baseline、stat-decl、translate-golden：有 cols/rows 无永久继承）/ 陈旧版（xinhun、死字段扫描、fuzz：两样都无）——xinhun 那份注释还写着「复刻自 rules-replay L113-143」，拷贝时点之后的两轮改动都没跟，**同一种子在不同 harness 里挑出不同 Buff 而各处都跑绿**。收口后 8 个 tests/ 消费者全部改用共享模块（tools/8023-param-lab-core.js 为参数实验室独立域，有意不合并，已在模块头注明）。**行为后果考证（2026-10-25 傍晚修正，此前归因错误）**：收口当时我判断「140-baseline 获得永久继承 ⇒ 基线红种子 1→10」，**该归因已被实证推翻**——用统一前的旧版 140-baseline（git show 534319b5:tests/9021-baseline.js）对当前引擎跑 --check，红种子集合与统一后**完全一致（comm 差异为空）⇒ 收口对基线零影响**。真相：① 红种子（seed 1/42/12345/777/88888/999 多个 stage，共约 12-14 场）全部由**并行会话的引擎/业务变更**引起（七伤拳按出手计数等，早于第 121 轮就在）；② 我此前看到的「只有 seed=777 一条红」是 **run-all 汇总行只显示第一条失败**造成的误读（基线闸门实际早就是 10+ 红）——这本身暴露一个 instrumentation 缺口：闸门不报失败总数（已列第 124 轮待办）。golden 差异扩大同属并行业务变更。其余验证：rules-replay 0 失败、fuzz 2100 场零硬伤、stat-decl 全契约偏差 0、结构扫描器候选集不变、xinhun 用例结论不变。
- 2026-10-25 第 123 轮（续）：**蝶血分支定向用例交付**（tests/xiaozhao-brother-leech-case.mjs V1.0.0，run-all 第19项计退码）——强制妹模式（GlobalStore forceXiaoZhao='brother'，29battle-init L130/L195 读）扫 40 seeds×7 stages=280 场，命中 52 次；断言 fact/渲染/账本三对照 + MIN_HITS=3 棘轮 + 咬牙实证（临时打断 _lib/buff-picker.mjs 永久继承 ⇒ 命中 0 红）。取证链（PP_DEBUG 探针逐层定位，跑完即还原）：① 探针首版用 else-if 承接把真分支挡死（自查纠错，改前置日志）；② 前置条件（战士+永久嗜血+团队过期）在样本中出现 475 回合、妹实际出手 44 回合；③ isXiaoZhaoPermanentActive 实测 39 次返 true、leechVal>0——分支全绿却零「命中」，根因是 **fact 在攻击组 data.entries 嵌套层**（core/10 L315-330），首版用例只扫 step.log 顶层全漏；④ 账本断言首版 3 条失败——读了差一轮的 battleState.ally，末步审计记录只在 lastStep 活体单位上。两处均为用例自身盲点，已修。
- 2026-11-08 第 195 轮（续）：188「同回合多段出手」升硬判**失败取证**。假设是「每回合 1 次主行动 + 追加段必带 `_linkReason` ⇒ reason 为空的段最多 1 段」，实测 156 场里 124 场红（seed=1 stage=1 第5回合寒离飒 2 段无 reason、seed=1 stage=4 宋青书/莫声谷同回合 2 段无 reason）。根因：**一次 `runExtraAttackRequests` 请求内部也会结算多段**（双击/连击/多目标连打），段与请求不是一对一 ⇒ 无请求归属就区分不了「一次请求多段」与「主行动重复执行」。需求（主代码）：给 attack/miss/dodge/immune fact 补 `_requestId`（同一请求内所有段同 id，主行动也给一个），体检才能把「同 requestId 多段」与「同回合多请求」分开，段数上限才升得成硬判。在此之前 188 保持观察项（阈值 6；本轮实测最高 7 段：seed=2 stage=7 第8回合 灭绝师太）。

## 五、牙口盲区 / 覆盖缺口待办（第 126 轮：46 颗牙全量重算）

> 来源：第 126 轮全量重跑（判据版本 `mutation-teeth.mjs V2.9.13`，矩阵落盘 `tests/牙口矩阵.md`）。
> 口径声明：**本轮未改任何判据、未删任何牙、未放宽任何断言**——判定不好看的一律立待办上报，不反调判据。
> 七类判定本轮分布：规则有牙 24 · fact 文本有牙（对照器命中）3 · 规则无牙·对照器兜住 18 · 未观测到影响 1 · **真盲区 0 · 待确认盲区 0 · 锚点失效 0**（`--verify` 46/46 通过）。

| # | 对象 | 实证 | 定性 | 待办动作 |
|---|---|---|---|---|
| 1 | T16「吸血上限 newMaxHp 取整后 +0.5」 | 变异树实证：规则 164 报出 3 条新明细「newMaxHp=132.5 / 133.5（应为正整数目标上限）」⇒ **判据 2 确实咬住了**；但 164「吸血上限提升数值」在干净树即 `fail=21`（已登记转交）⇒ 按「基线已红不得作证」口径失去作证资格，记 `[掩盖×3]`，判定落「未观测到影响」 | **不是没牙，是被既有红掩盖** | 等主代码落地吸血上限口径缺陷（见第一节该条转交）后 164 转绿 ⇒ T16 自动恢复作证；或给 T16 另配一条**不受基线红影响**的定向用例。**禁止**为让它变绿而改判据、放宽 164 或删牙 |
| 2 | 18 处 ATTR「规则无牙·对照器兜住」 | A1/A3/A5/A6/A7/A8/A9/A11/A14/A15/A17/A18/A19/A20/A21/A22/A24/A25：属性**实际**变、文本声明不变 ⇒ 判文本的规则抓不到，靠 `stat-decl` 数值契约兜住 | 已知分工（第 43 轮立），**非盲区**；但兜底面只覆盖「有数值契约」的 22/88 个 factType | **第 127 轮已推进**：新增 `tests/contract-guard-selftest.mjs`（V1.0.0，5 条离线断言，已挂进 `run-all.mjs` 第 10 项计退码）钉住「契约表可解析 / 干净树零命中 / 恒空转棘轮 / 牙→契约归属表存在 / 守卫非死契约」；`mutation-teeth.mjs` V2.9.14 补上逐契约归属，A20→LEECH_MAXHP / A11→WEI_HEAL / A5→METEOR_GROWTH 等 29 项已实测 1:1 对应、无错配。剩余：兜底面 22/88 factType 仍未扩 |
| 3 | 转交中规则 3 条造成的**掩盖面** | 干净树里 ⚠️ 转交中：张三丰核心机制回归、张三丰生生不息回合开始触发缺失、吸血上限提升数值 ⇒ 连带 A4 / A16 / A23 / A28 / T10 共 5 颗牙的部分明细计入 `[掩盖×N]` 而非「有牙」（A4 由 +6 条降为 +2 条、A16 由 +4 条降为 +1 条明细，减少的正是被掩盖部分） | 掩盖 ≠ 没牙，但这 5 颗牙的判定**整体降级**（少了 2–4 条明细证据） | 待主代码落地这 3 条转交后**复跑 46 颗牙**，把 `[掩盖]` 转回「有牙」证据。复跑命令：`node tests/mutation-teeth.mjs --emit-prep` → `--emit-run` → `--report --matrix-out=tests/牙口矩阵.md` |
| 4 | 真盲区 / 待确认盲区 / 锚点失效 | 46 颗牙全量：装饰品(真盲区) **0**、完全无反应 **0**、锚点失效 **0**（`--verify` 46/46 全有效） | 状态健康（第 57 轮把 T2/T7 两个假盲区修掉后持续保持） | 无需动作。下轮若新增牙齿，按本表口径判定，别再靠「只跑新增几棵」推断全量 |
| 5 | **恒空转契约（第 127 轮发现 2 条 → 第 128 轮销 1 条，剩 1 条）** | 第 127 轮：标准 132 场样本里 **`BAGUA_DEF`（账本 117 词条）与 `HLS_JIUYANG_HEAL`（账本 61 词条）声明侧恒 0、严格比对恒 0**，合计 178 条账本词条一条都对不上。第 128 轮取证：**这两条不是同一回事** —— ① `HLS_JIUYANG_HEAL` 是**契约绑定键过期**（真·假绿）：它绑 `label === '九阳神拳回复'`，主代码实际发的是 `'左拳·九阳回复'`（modules/319-elite-mingjiao-hanlisa.js L80），全库检索旧键**零命中**。已按实际 label 重绑，修复后实测「声明 61 条 · 严格比对 61 条 · 偏差 0」，并移出白名单。② `BAGUA_DEF` **不是缺陷**：契约头注释已写明 2026-10-08 改版（老板拍板）删掉「-1攻+1防」对冲、八卦阵不再加防，`defDelta` 恒发 0 只为保住三字段 ⇒ 它是**设计上的回归哨兵**（未来改版若恢复加防会自动激活） | 第 127 轮「等主代码补发 def 侧…或撤除契约」的待办方向**作废**：撤除会丢掉哨兵能力。保留在白名单，不撤除、也不静默放行 —— 由 `contract-guard-selftest` 自检③按棘轮钉住（只许收缩，新增恒空转契约一律转红） | ① 无需主代码动作，`BAGUA_DEF` 维持哨兵位；② 防复发：第 128 轮新增 `tests/contract-binding-drift-selftest.mjs`（V1.0.0，3 条断言，已挂进 `run-all.mjs` 第 11 项计退码）——静态扫出每条契约靠哪些**字面量**认领声明（`d.label !== 'X'` / `data.skillName === 'Y'` / `indexOf('Z')`），逐个到主代码全库核存在性；再核对 FACT_TYPES 引用仍在 infra/56 枚举、契约绑定的账本 group 在标准样本里真的有词条。**禁止**为让某条契约变绿而放宽判据或把它塞进白名单 |
| 6 | 对照器**输出格式**无自检的历史风险（第 127 轮闭环） | `mutation-teeth` 此前只 grep 汇总行「检出重复应用 N 处」取一个总数：一旦 stat-decl 改文案，18 颗 ATTR 牙的「对照器兜住」会**集体静默失去依据且不报错** | 已闭环 | 由新自检①（契约表可解析 + 规模下限 50）钉住；同款风险请照此排查其他「靠 grep 抓结论行」的 harness 环节 |

### 第 197 轮补记：牙口证据链 29 条「无静态指纹」规则（抽取器覆盖缺口）

> 由头：第 197 轮重跑 48 棵变异树后，`rule-teeth-evidence-selftest` 的「证据可解析率」掉到 **6.8%（762/11229，下限 95%）**。
> 逐条查下来，**475 条对不上号的证据里有 298 条只来自两条规则**（`262-butterfly-window-pairing` 150 条、
> `284-battle-end-race` 148 条），剩下的是零星几条。根因不是「规则改坏了」，是 `_lib/rule-branch-extract.mjs`
> 的指纹抽取只认 `msg:` 后面第一个**字符串字面量**：`msg: fails.slice(0, 3).join('；')` 这种**动态拼接**写法取不到指纹（`fp=null`），
> 于是该规则名下的全部证据一律对不上号。

| 项 | 实测 |
| --- | --- |
| 全仓无指纹分支 | **29 条**（29 个规则名，119 个规则文件里） |
| 证据集中度 | 262 / 284 两条占 298 / 475（62.7%） |
| 判据动作 | **不动**。95% 是可解析率下限，本轮没有放宽，也不该放宽 |
| 待办 | ① 抽取器支持「`msg: <expr>.join(sep)`」形态 —— 取该表达式里 `push` 进同一数组的字面量做**多前缀**（一个分支对多前缀）；② 短期内这 29 条只能靠「按规则名整体对账」兜底，别把它们的证据当逐分支证据用 |
| 禁止 | 把 95% 调低、把 262/284 塞进白名单、或改 `join` 文案去迎合抽取器 |

无指纹 29 条清单：155 / 180 / 181 / 182 / 183 / 184 / 188 / 203 / 227 / 228 / 229 / 231 / 232 / 234 / 235 / 236 /
243 / 244 / 246 / 247 / 259 / 260 / 261 / 262 / 263 / 264 / 283 / 284 / 285。

<!-- 域会话 D12 一轮 212f6c96 追加 -->

## D12 转交块（规则自检与假绿域，号段 295/296 运行时规则）— 2026-11-11，基底 `4244e0ad`

本域只报不改，以下三条需框架面/所属域落地。

### T-D12-1 run-all 里躺着一条「不可能报红」的自检（本轮硬问题）

- **现象**：`tests/fact-coverage-selftest.mjs` 全文只有 `process.exit(0)`，**没有**非零退码、**没有** `process.exitCode = 1`、**没有** `throw` ⇒ 结构上不可能变红；而它仍占着 `run-all` 登记表「fact 覆盖交叉自检」一个名额（65 条之一）。
- **证据**：`node tests/d12-selfcheck-case.mjs` 结论行 → `295 ⇒ FAIL :: run-all 登记的 65 条自检/守门脚本中 1 条没有可达的变红出口（恒绿线，每轮白占一个闸门名额）：tests/fact-coverage-selftest.mjs[R2]`。
- **说法与登记打架**：该脚本自己写着「降级为候选生成器：仅报告，不判红，**不挂 run-all**」，登记表里却挂着它。看板显示 N 项检查、实际兜底 N−1 项。
- **归属**：框架面（登记表）+ fact-coverage 所属域（退码）。
- **处置二选一**：① 给它补真能变红的退码；② 从 `run-all` 登记表摘掉（观察项不该占闸门名额）。**禁止**把 295 的判据放宽或加豁免把它洗绿。

### T-D12-2 `health-rules-syntax-sweep.mjs`：既是装饰品闸门，又是沙箱下的成片假红

- **无牙（已由 296 登记 KNOWN）**：该脚本只做「逐个 parse 全库」的正向扫描，**没有**「故意喂一段坏语法、必须报错」的反向样本 ⇒ 谁把它的判据改松（如 SyntaxError 降级成 warn），没有任何自检会变红。它是 `hard: true` 闸门，故属 296 的 B1 判据射程。
- **环境脆（本轮实测）**：它用 `spawnSync('node', ['--check','--input-type=module'], { input: code })` 走**管道 stdin**。DSH 文件沙箱下 piped stdio 被 EPERM 挡掉 ⇒ **271/271 文件全部**报「未知解析错误」，包括我一行未碰的 `9002health-monitor.js`。对照实跑：同一批文件用 `node --check <文件>`（不走管道）逐个 exit 0。
- **根因一句话**：它把「子进程起不来」和「文件语法坏」当同一件事报，判据不区分二者 ⇒ 在受限环境里成片假红。
- **归属**：框架面 / 工具侧。建议改为 `spawnSync(process.execPath, ['--check', <绝对路径>])`（文件参数，不开管道），或在退码非 0 且 stderr 为空时判「工具无法作答」而非「文件有罪」。
- **禁止**：为绕过 EPERM 给它加白名单、或据此调低 296 的判据口径。

### T-D12-3 295/296 的登记回填（开工口径已预告，非意外）

`registration-check.mjs` 实测点名两条新规则未进公共三表，**本会话按边界未碰那三个文件**：

- `9002health-monitor.js` `RULE_MODULES` + `allRules`：缺 `9142-selfcheck-red-path.js`（导出 `rule295`）、`9143-selfcheck-reverse-sample.js`（导出 `rule296`）；
- `9004static-scan.js` `SCAN_FILES`：缺同上两个文件；
- `9005rule-recipes.js` `RULE_META`：缺两个规则名「自检脚本必须有变红出口(防恒返回通过)」「硬判据必须配反向样本(防装饰品闸门)」，group 均为 `体检自检与假绿`。
- 另：`rule-false-green-scan.mjs` 尚未挂进 `run-all`（上一轮遗留，登记在 D12.json 原 note 里），可与本次回填一并处理。

### T-D12-4 号段重排需拍板（本会话已改 `requests/D12.json`，未改任何注册表）

上一轮把静态扫描器 `rule-false-green-scan.mjs` 的判据 A/B/C/D 摊在 295–298 四个号上。按开工口径 295/296 改由**运行时规则**占用，故我把扫描器判据顺延为 297（A）/298（B/C/D），扫描器代码一字未动。若框架面认为元守卫与运行时规则不该混用同一号段，可整体迁到 299/300——本域无异议，只求「登记等于真值」。

<!-- 域会话 D13 二轮 a3fa9972 追加 -->
| ~~倒针快进收尾与取消(运行时)~~ **【已闭环 第 186 轮·主代码 fcd5dd04 落地会话代次守卫】** | **第 190 棒 · D13 第二棒新登记（转交主代码，已销项）**：快进（ui/727 的 fastForward）跑完会在 finally 里 exitReview，而它的**尾巴没有会话代次概念** —— 用户在快进途中（内部有 30ms 等待窗口）关掉面板取消时，exitReview 已把 #log 还原成「真战场的战报行」，尾巴那次 syncReviewLog 把这些行当成「多出来的行」整块清掉（el.innerHTML=""）⇒ 玩家继续打的时候，战报日志凭空消失。转交主代码：尾巴进门前记住自己那一份回看（数组身份或会话号），跑之前先比对，回看已被换掉就整体收手（不再 paintAt / syncReviewLog / exitReview）。探针证据：tests/rewind-fastforward-cancel-probe-case.mjs 判据③ 原红；**销项验证（2026-11-07）**：主代码 fcd5dd04 加了会话代次守卫后 `node tests/rewind-fastforward-cancel-probe-case.mjs` ⇒ RESULT: PASS（7/7；③ 转绿），反向样本改配 no-tail-guard（删掉两处守卫 ⇒ ③ 必须转红，实测红）⇒ 判据仍咬得住。 | 迭代日志「第 190 棒 · D13 第二棒」 |

## T-N35-1 `infra/107` 撞号拆除后 `ui/704-main-state.js` 注释仍指旧号（主代码注释 · 2026-11-17 第35轮）

- **背景**：`infra/107-fact-contract.js` 与 `infra/107-store-schema.js` 长期撞号（同号两名），已由并行会话把后者让号为 `infra/112-store-schema.js`。第35轮核对「改名后引用面是否全部同步」，结论：**活引用全部同步**（见下）。
- **活引用核对结论（已逐条实测，无断链）**：

  | 位置 | 现状 |
  |---|---|
  | `infra/112-store-schema.js` | 文件在，VER V1.1.0 ✅ |
  | `infra/104-global-store.js` L6 | `import { validateStoreValue, isStoreKey } from './112-store-schema.js'` ✅ |
  | `infra/102-core-utils.js` L5 | `import { validateStoreValue } from './112-store-schema.js'` ✅ |
  | `ui/704-main-state.js` L5 | `import { getStoreDefault } from '../infra/112-store-schema.js'` ✅ |
  | `manifest.json` L239 | `"infra/112-store-schema.js"` ✅ |
  | `tools/8007-ai-pack-config.js` L483 | `'../infra/112-store-schema.js'` ✅ |
  | `getStoreDefault` 定义处 | `infra/112-store-schema.js` L202 ✅ |
  | 七层编号唯一性 | `node tests/main-number-guard.mjs` ⇒ EXIT=0（151 文件全唯一、无未编号）✅ |

- **★ 唯一遗漏（转交主代码，红线不碰）**：`ui/704-main-state.js` **L41** 注释仍写旧号：

  ```
  ===== START ui/704-main-state.js L41 =====
  - // 结构键缺省值统一取 infra/107，避免 704 与 schema 各维护一份
  + // 结构键缺省值统一取 infra/112-store-schema，避免 704 与 schema 各维护一份
  ===== END ui/704-main-state.js L41 =====
  ```

  实际来源已是 `infra/112-store-schema.js`（同文件 L5 的 import 就是它）。该注释会让人去 `infra/107-fact-contract.js` 找 schema —— 那里根本没有 schema。
  ★ 为何 `comment-ref-scan` 抓不到：`infra/107` 这个路径**当前是活引用**（`107-fact-contract.js` 存在）⇒ 扫描器按「路径存活」放行。这属**语义陈旧**（指错目标），不是路径断链。

- **处置**：本条**不计入退出码**（转交中 ≠ 体检坏）；主代码落地后划掉本条并复跑 `node tests/main-number-guard.mjs` 与 `node tests/comment-ref-scan.mjs` 确认仍绿。

- **★ 入口路径强制守门判红：8 处新增裸写 `log.push({factType,data})` 绕过公共出口**（主代码，红线不碰）

  干净树 `dacc1ee7` 实测 `node tests/entry-path-guard.mjs --enforce` → 「❌ 新增违规 8 项（--enforce 判红）」「RESULT: FAIL（新增 8 / 已还清 1 / 存量 156）」EXIT=1；这 8 处**已提交进 main**（干净树与脏树同数，不是并行 WIP）。

  ```
  ===== START 转交块 T-EP-1（11 处裸写 fact.push → 公共出口 pushFact）=====
  改法：逐处把 log.push({ factType: F, data: D }) 换成 pushFact(log, F, D)；ctx.log / data.log 同理（第一个参数就是那个 log）。
  payload 一个字不动；「if (log) log.push(...)」那几处去掉 if —— pushFact 内部已判空（infra/102-core-utils.js:107 `if (!log) return;`）。
  import：core/204·209·210·213·217 从 '../infra/102-core-utils.js' 引 pushFact；modules/302·311·320 从 './305-elite-helpers.js' 引（305 转口 `export { emitHpChange, pushFact }`）。
  行号按 dacc1ee7：
    core/204-buff-system.js L933                  → pushFact(log, FACT_TYPES.SUMMON_UNIT, { … })
    core/209-battle-attack.js L467                 → pushFact(log, FACT_TYPES.IMMUNE, immuneFact);
    core/210-battle-round.js L804                  → pushFact(log, FACT_TYPES.HEX_ACTIVE_HEAL, { … })
    core/210-battle-round.js L819                  → pushFact(log, FACT_TYPES.HEX_ACTIVE_DMG, { … })
    core/213-battle-attack-edge.js L158            → pushFact(log, FACT_TYPES.SUMMON_DEAD, { … })
    core/217-effect-handlers.js L333               → pushFact(ctx.log, FACT_TYPES.SKILL_ANNOUNCE, { … })
    core/217-effect-handlers.js L420               → pushFact(ctx.log, FACT_TYPES.SKILL_ANNOUNCE, { … })
    modules/302-elite-skills.js L340               → pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, { … })
    modules/311-elite-sixsects-zhangsanfeng.js L252 → pushFact(data.log, FACT_TYPES.BUFF_SUMMARY, { … });
    modules/320-elite-mingjiao-zhangwuji.js L171    → pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, { … });
    modules/320-elite-mingjiao-zhangwuji.js L184    → pushFact(data.log, FACT_TYPES.SKILL_ANNOUNCE, { … });
  怎么验：
    1) node tests/entry-path-guard.mjs --enforce → 「新增违规 0 项」（存量 156 属历史欠账，另走 --update-baseline 分批收缩，别一步洗掉）
    2) node tests/run-all.mjs --jobs 4 → 「入口路径强制」项由 ❌ 转 ✅，总红项不增加
    3) node tests/rules-replay.mjs → 失败规则数与改前一致（pushFact 与裸写逐字同义，不应改变任何结论）
  ===== END 转交块 T-EP-1 =====
  ```

- **处置**：本条**不计入退出码**（转交中 ≠ 体检坏）；主代码落地后划掉本条并复跑上面 3 条命令确认仍绿。


- **★ 规则303「伤害印数与血条实落同源」要与引擎账对账，主代码侧得先把三个结算数带出来**（主代码，红线不碰）

  干净树 `45d68168` 实测 `node tests/rules-replay.mjs` → 「❌ 伤害印数与血条实落同源(回归) pass=49 fail=107 skip=0」（取证全过程见 `tests/体检迭代日志.md` 第191轮）。本条只登记主代码侧要改的三处；规则侧口径变更属改判据、待 zhong 拍板后由体检侧落地。

  ```
  ===== START 转交块 T-D303-1（普攻 fact / 伤害条目带出三个结算数：本次扣血 / 护盾吸收 / 上限截断）=====
  改法：2 个文件、3 处，只加字段，结算行为一字不动。
  1) core/212-battle-attack-chain.js，在 `const cappedLoss = Math.max(0, hpLossBeforeCap - hpLoss);` 下一行加：
         const hpLossApplied = hpLoss;   // 护盾与上限都扣完之后、真正落到血条上的那笔
  2) core/212-battle-attack-chain.js，函数末尾那行 return（`return { dmg, dead, cappedLoss, horseReboundDeclarations, ...`）改成：
         return { dmg, dead, cappedLoss, hpLossApplied, shieldAbsorbed, horseReboundDeclarations, ... };
     （hpLossApplied 见第 1 步；shieldAbsorbed 本来就在这个函数作用域里，不用新声明）
  3) render/407-facts-attack.js，伤害条目（`type:'damage-text'` 那段）里 `_shield: dmgResult._shield,` 之后加三行：
         hpLossApplied: dmgResult.hpLossApplied,
         shieldAbsorb: dmgResult.shieldAbsorbed,
         cappedLoss: dmgResult.cappedLoss,
  怎么验：
    1) node tests/rules-replay.mjs → 规则303 的 fail 明细从「印 X 而血条实落 Y」变成「印 X ≠ 引擎账（扣血 A + 护盾 B = C）」，且 fail 条数从 107 大幅下降（规则侧须同步按新口径改才看得到）
    2) node tests/run-all.mjs --jobs 4 → 红项集合不新增
    3) 抽查：打印某次 ATTACK fact 的 data.dmgResult.hpLossApplied，应等于该击目标血条的真实减少量（不含同帧回血）
  ===== END 转交块 T-D303-1 =====
  ```

- **处置**：本条**不计入退出码**（转交中 ≠ 体检坏）；主代码落地后划掉本条并复跑上面 3 条命令确认仍绿。
