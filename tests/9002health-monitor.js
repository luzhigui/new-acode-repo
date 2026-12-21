// V6.15.9 | 2026-12-21 #277：RULE_MODULES/allRules 补登 9052/9054/9055/9058 共 12 个多导出次级规则（浏览器健康监测与 rules-replay 189 条对齐）；判据/阈值/基线零改。
// V6.15.8 | 2026-12-21 #265：RULE_MODULES/allRules 补登 9185 伤害结算 hpLossApplied 与血量链/死亡边界对账（rule340）；判据/阈值/基线零改。
// V6.15.7 | 2026-12-21 #254：RULE_MODULES/allRules 补登 9184 治疗吸血结算 HP 与实落数值对账（rule339）；判据/阈值/基线零改。
// V6.15.6 | 2026-12-21 #256：RULE_MODULES/allRules 补登 9183 普通单位同回合重复 PASS 检测（rule338）；判据/阈值/基线零改。
// V6.15.5 | 2026-12-21 #251：RULE_MODULES/allRules 补登 9182 圣火令主动数值与斩杀落账（rule337）；判据/阈值/基线零改。
// V6.15.4 | 2026-12-21 #247：RULE_MODULES/allRules 补登 9181 召唤物行动权与名册一致性（rule336）；判据/阈值/基线零改。
// V6.15.3 | 2026-12-21 #245：RULE_MODULES/allRules 补登 9180 掉落账本单调自洽（rule335）；判据/阈值/基线零改。
// V6.15.1 | 2026-12-12：文本版「复制报告」补齐覆盖口径——报告头加「在册N / 执行M / 未触发K(百分比)」，
//   报告尾补「未触发规则名单」与「真空转名单」。此前只有 HTML 报告头带覆盖，复制出去的纯文本只剩「异常 N 项」，
//   用户无法分辨「这局跑过了没事」和「这条根本没跑到」。判据/阈值/退码/主代码零改。
// V6.14.8 | 2026-12-07 第333轮 #128：RULE_MODULES 补登 932/933 两条回放规则（此前文件存在但没进加载表 = 挂着不跑的假绿）；判据/阈值/退码/主代码零改。
// V6.14.7 | 2026-12-06 第98轮 #147：事实级规则第7参 facts 改从 GlobalStore.battleFacts（原始 step.log）取，不再从渲染后的 battleLog 挖 —— 235/238 成片假红的取数根因；判据/阈值/退码/主代码零改。
// V6.14.6 | 2026-11-24：报告按钮区上移——「返回游戏+复制报告」并排一行、紧跟体检头（元数据）之下、正文之前（原在报告最底）
// V6.14.5 | 2026-11-24：① 点 8x 期间临时摘掉 openPerfPanel（不再弹大面板挡画面/暂停游戏）；
//   ② 一关都没开也判红（旧版仍给「异常0」的报告头）。
// V6.14.4 | 2026-11-22：点 8x 会弹「自定义档」大面板并暂停游戏（ui/721 openPanel 置 panelPaused），
//   面板挡住战斗画面且游戏不动；体检点完立刻走面板「关闭」，恢复暂停源并保按钮高亮。
// V6.14.3 | 2026-11-22：自动模式加「15s 未完就结算」：单场在 8x 下仍可跑 60s+，
//   预算内连一次终局都没有 ⇒ 规则零样本。现在每关至少强制收一场，规则必然有 log 可验。
// V6.14.2 | 2026-11-22：规则对账——本场参与判决的规则若 pass/skip/fail 一个都没走，
//   报告列红名单并在异常里补「规则真空转」，coverage 带 neverRun；不再让真空规则混在「0 异常」里。
// V6.14.1 | 2026-11-22：快速跑完默认档位 300(原速2x)→50(8x)：
//   旧默认 240s 只爬到第 3 关、目标 7 永远到不了，规则可验场次极少；同时按钮高亮按档位选
//   （50→btnSpeed8x / 150→btnSpeed4x），修掉「点 4x 却写 50/300」的倍速一致性失配。
// V6.14.0 | 2026-11-21：🩺 体检「有效性红线」——修三类假绿：
//   ① 规则一次都没跑（执行0条）时，终局强制补一条「体检有效性」红并给横幅改成 ⚠（旧版只写绿✅完成，用户实跑 240s 得到 0 异常）；
//   ② GAMEOVER 跑规则不再依赖「必须先看到 RUNNING」（快进/秒切场会漏，规则整批不执行）；
//   ③ 同一关重开第二场时不再被 lastSampledStage 静默拦掉（旧版第二场起规则全跳过且不计 skip）。
// V6.13.3 | 2026-11-17：回填 914 到规则表与执行数组（袋中单位不得进惑心换位候选池）
// V6.13.2 | 2026-11-12 合流 D13 二轮：回填 917/918 到规则表与执行数组
// V6.13.1 | 2026-11-12 合流 D12/D13：回填 295/296/915/916 到规则表与执行数组
// 职责：接入 rule70-93 回归体检；GAMEOVER 立即跑规则(日志已完整)；新局识别修复多局连打漏检；战报黑幕/特效池实时检查
// V6.13.0 | 2026-11-12 迭代：① 快速静态体检拆到独立模块 tests/9180static-entry.js
//   （本文件不再 import 9004static-scan.js / 不绑 btnModeStatic / 不留第二份 renderStaticReport）；
//   ② 报告加 coverage 字段与「覆盖不足」显形：在册/执行/未触发/跳过率一次写清，
//     不再把「规则大面积没触发」呈现成「代码没问题」。判据、规则表、回放口径一字未动。
export const VER = 'tests/9002health-monitor.js V6.15.9';
// V6.12.1 | 2026-11-09 白天合入：保留夜间第 196 轮的表驱动逐条容错骨架，把白天新增的 39 条规则补回 RULE_MODULES 表与 allRules（两边都动过 121，直接取任一边都会让规则掉出执行面）。
// V6.12.0 | 2026-11-08 夜间第 196 轮：规则装载从 123 条**静态 import** 改为 RULE_MODULES 表 + 动态 import 逐条容错。
//   动因：249~252 四个规则文件上游从未提交，静态 import 让整个模块解析失败 —— 浏览器侧 9001test-runner.html
//   的 `import { initMonitor }` 100% 挂掉（面板全白），node 侧只能报 8 条同义 404（import 4 + 文件读取 4）。
//   改法：缺哪个只影响它自己，收进 MISSING_RULE_MODULES 并在状态行点名；allRules 里过滤掉 null，
//   不伪造空规则混进执行数组。initMonitor 改 async，页面须 await（未 await 显式抛错，不静默降级）。
//   未改任何一条规则实现、未放宽任何判据、未替上游补规则文件。
// V6.11.1 | 2026-11-07 第 185 轮：体检报告带现场切片（第 4 项需求）。
//   ① 每条异常在 recordIssue 时抓一份精简切片 buildIssueSlice：复用游戏内 Bug 记录器同一入口
//     ui/702 window.__BUG_CONTEXT__（modules/303 也走它，不另写一套）。口径：关卡/回合/seed/版本指纹
//     + 十人一行（名/阵营/血/血上限/攻/防/站位/存活）+ 点名单位相关 state（≤5）+ 最近事实类型 + 最近日志；
//     单条硬上限 2KB（逐级降级：砍日志→砍动作→砍聚焦→砍十人）。
//   ② 报告里以 <details> 折叠展示；「📋 复制报告」文本与 __healthResult.issues[].sliceText 都带完整切片，
//     可一键复制/导出。切片纯取证、只读，不参与任何判定（recordIssue 仍只按原 detail 去重）。
//   ③ 回合号兜底：规则多在 GAMEOVER 触发，UI.round 此时多为 0 —— 从 battleLog 末尾回溯最后一条
//     「第N回合」分隔符，保证切片带真实回合；取不到才退回 ctx.UI.round。
// V6.11.2 | 2026-11-14 切片补齐「看不见的当事单位」（幼狮血条残留那条无法自证暴露的缺口）：
//   ① 召唤物段：__BUG_CONTEXT__ 的十人来自 UI 快照 allyTeam/enemyTeam，召唤物/拒马天然在 10 人之外
//     ⇒ 召唤物异常（幼狮/雄狮/母狮/雄鹰/拒马）在切片里看不到当事单位。改从真值源 battleStore
//     直读，带 名/阵营/血/上限/站位/存活/死亡后秒（≤6 只）。
//   ② UI 取证段（仅 source='UI'）：把被判单位自己格子的 DOM 实况带出来 —— cell 在不在、.hp-bar-inner
//     高度、data-flash、.dead-mark、opacity。判据读什么就记什么，报告不再只能"看逻辑、猜画面"。
//   ③ 补齐已采到却被丢弃的字段：步号（playStep，复现三要素之一）、暂停/倍速、活跃 Buff（≤8）。
//   切片仍纯取证、只读、不参与判定。
// V6.10.0 | 2026-11-04 双海克斯体检默认开启：开局点「六大派海克斯模式」按钮（btnGameEnemyHex）置 enemyAutoHex=true，
//           六大派也自动选海克斯，覆盖双海克斯路径；?hexMode=single 退回单海克斯（点普通开始）。游戏本体双海克斯由
//           ui/702 的 btnGameEnemyHex 触发（V1.3.0 core/206 的 enemyHexPicker），此前体检只走单海克斯，双海克斯路径从未被体检覆盖。
// V6.9.1 | 2026-10-30 体检局打「生涯记录抑制」标记（careerLogSuppress，配 tools/52 V2.6.0）：
//           体检无人值守局的胜率/阵容与玩家实打完全不同源，混进生涯记录会把英雄/海克斯统计全部带歪。
//           游戏就绪时在 iframe 的 GlobalStore 上置真（会话期常驻），52 写库前读到即跳过；正常对局（顶层窗口）无此标记、照常记录。

import { filterRulesByTags, parseRecipeTags, collectForceFlags } from './9005rule-recipes.js';
import { collectFacts } from './_lib/fact-collect.mjs';
// ── 规则装载表（第 196 轮改造：静态 import → 动态 import 表 + 逐条容错）────────────────────
// 为什么改：249~252 四个规则文件上游从未提交（git cat-file 已确认），而本节此前用 123 条**静态**
//   import，缺一个文件就让整个 121 模块解析失败 —— 浏览器侧 9001test-runner.html 的
//   `import { initMonitor }` 直接 100% 挂掉、体检面板一片空白；node 侧静态扫描只能报 8 条同名 404
//   噪音（import 侧 4 条 + 文件读取侧 4 条），把真正的问题淹没在重复行里。
// 口径：只改「装载方式」，不改任何一条规则的实现、不放宽任何判据、不替上游补写规则文件。
//   缺文件不再静默，收成一条点名报告（loadMissingRulesReport），静态扫描仍照旧报红。
// 加新规则仍必须同时补：本表一行 + allRules 数组一处（registration-check 硬卡这一条）。
// 与原注释里的行号说明（156/170 别名等）保持一致：别名在 from 字段里保留 export 原名。
const RULE_MODULES = [
    { local: 'rule70', from: './health-rules/9177-claw-heal-spam.js', export: 'rule70' },
    { local: 'rule71', from: './health-rules/9178-aftermiss.js', export: 'rule71' },
    { local: 'rule72', from: './health-rules/9006-fortify-timing.js', export: 'rule72' },
    { local: 'rule73', from: './health-rules/9007-xuanming-link.js', export: 'rule73' },
    { local: 'rule74', from: './health-rules/9008-butterfly-stack.js', export: 'rule74' },
    { local: 'rule75', from: './health-rules/9009-butterfly-return.js', export: 'rule75' },
    { local: 'rule76', from: './health-rules/9010-spider-fly-count.js', export: 'rule76' },
    { local: 'rule77', from: './health-rules/9011-fortify-overflow.js', export: 'rule77' },
    { local: 'rule78', from: './health-rules/9012-separator-duplicate.js', export: 'rule78' },
    { local: 'rule79', from: './health-rules/9013-claw-damage.js', export: 'rule79' },
    { local: 'rule80', from: './health-rules/9014-death-effect.js', export: 'rule80' },
    { local: 'rule81', from: './health-rules/9015-zhang-switch.js', export: 'rule81' },
    { local: 'rule82', from: './health-rules/9016-break-def-pos.js', export: 'rule82' },
    { local: 'rule83', from: './health-rules/9017-meteor-atk.js', export: 'rule83' },
    { local: 'rule84', from: './health-rules/9018-kulian-prompt.js', export: 'rule84' },
    { local: 'rule85', from: './health-rules/9019-wind-push.js', export: 'rule85' },
    { local: 'rule86', from: './health-rules/9020-spider-butterfly-target.js', export: 'rule86' },
    { local: 'rule87', from: './health-rules/9179-wei-dodge-cloud.js', export: 'rule87' },
    { local: 'rule88', from: './health-rules/9022-zhangsanfeng-fortify-round.js', export: 'rule88' },
    { local: 'rule89', from: './health-rules/9023-zhangsanfeng-endless-roundstart.js', export: 'rule89' },
    { local: 'rule90', from: './health-rules/9024-jiuyang-heal-pct.js', export: 'rule90' },
    { local: 'rule91', from: './health-rules/9025-xinhun-kuaile.js', export: 'rule91' },
    { local: 'rule92', from: './health-rules/9026-fly-miss-aura.js', export: 'rule92' },
    { local: 'rule93', from: './health-rules/9027-double-strike.js', export: 'rule93' },
    { local: 'rule94', from: './health-rules/9028-horse-destroy.js', export: 'rule94' },
    { local: 'rule95', from: './health-rules/9029-carry-bonus.js', export: 'rule95' },
    { local: 'rule96', from: './health-rules/9030-holy-flame-cols-rows.js', export: 'rule96' },
    { local: 'rule97', from: './health-rules/9031-hot-blood-leech.js', export: 'rule97' },
    { local: 'rule98', from: './health-rules/9032-bloodthirst-leech.js', export: 'rule98' },
    { local: 'rule99', from: './health-rules/9033-xingfen-extra-attack.js', export: 'rule99' },
    { local: 'rule100', from: './health-rules/9034-meteor-growth-render.js', export: 'rule100' },
    { local: 'rule101', from: './health-rules/9035-endless-breath-gain.js', export: 'rule101' },
    { local: 'rule102', from: './health-rules/9036-meteor-growth-dup.js', export: 'rule102' },
    { local: 'rule103', from: './health-rules/9037-desc-truth-drift.js', export: 'rule156' }, // 156 实际导出名是 rule156（按文件号），别名对齐
    { local: 'rule104', from: './health-rules/9038-mechanic-install-reconcile.js', export: 'rule104' },
    { local: 'rule114', from: './health-rules/9048-taunts-integrity.js', export: 'rule170' }, // 170 实际导出名是 rule170（按文件号），别名对齐（同 156 先例）
    { local: 'rule171', from: './health-rules/9049-tangwenliang-dash.js', export: 'rule171' }, // 第 114 轮新建：唐文亮冲刺落地验证（export 名按文件号 rule171）
    { local: 'rule172', from: './health-rules/9050-kongjian-jingang.js', export: 'rule172' }, // 第 120 轮新建：空见金刚不坏次数与升级验证（新角色零覆盖盲区）
    { local: 'rule115', from: './health-rules/9057-hex-enhance-contract.js', export: 'rule179' }, // 海克斯锦衣卫：002 姊/妹强化配置完整性（别名对齐旧编号段）
    { local: 'rule190', from: './health-rules/9067-zhou-dian-crazy-chain.js', export: 'rule190' },
    { local: 'rule191', from: './health-rules/9068-tangwenliang-qishang.js', export: 'rule191' },
    { local: 'rule192', from: './health-rules/9069-pengyingyu-doubleface.js', export: 'rule192' },
    { local: 'rule193', from: './health-rules/9070-hebiweng-hornstrike.js', export: 'rule193' },
    { local: 'rule194', from: './health-rules/9071-chengkun-phantom.js', export: 'rule194' },
    { local: 'rule195', from: './health-rules/9072-shuobude-bag.js', export: 'rule195' },
    { local: 'rule196', from: './health-rules/9073-tangwenliang-huichun.js', export: 'rule196' },
    { local: 'rule197', from: './health-rules/9074-tangwenliang-tonggui.js', export: 'rule197' },
    { local: 'rule198', from: './health-rules/9075-zhangwuji-qiankun.js', export: 'rule198' },
    { local: 'rule202', from: './health-rules/9144-xuanming-poison-dot.js', export: 'rule202' },
    { local: 'rule203', from: './health-rules/9145-xiexun-lion-grow.js', export: 'rule203' },
    { local: 'rule204', from: './health-rules/9146-xiexun-lion-inspire.js', export: 'rule204' },
    { local: 'rule205', from: './health-rules/9147-zhuangzheng-duanchui.js', export: 'rule205' },
    { local: 'rule173', from: './health-rules/9051-hp-death-revive.js', export: 'rule173' }, // 血量/判死/复活：圣火不熄复活闭环 + 回血账目自洽
    { local: 'rule185', from: './health-rules/9063-log-group-consistency.js', export: 'rule185' },
    { local: 'rule186', from: './health-rules/9064-display-single-exit.js', export: 'rule186' },
    { local: 'rule187', from: './health-rules/9065-damage-float-same-source.js', export: 'rule187' },
    { local: 'rule199', from: './health-rules/9076-hp-chain-same-source.js', export: 'rule199' },
    { local: 'rule200', from: './health-rules/9077-group-entry-order.js', export: 'rule200' },
    { local: 'rule230', from: './health-rules/9081-cross-group-hp-trajectory.js', export: 'rule230' },
    { local: 'rule181', from: './health-rules/9059-round-sequence.js', export: 'rule181' }, // 回合开始/结束分隔符连续性与配对
    { local: 'rule182', from: './health-rules/9060-target-validity.js', export: 'rule182' }, // 鞭尸 / 自伤 / 误伤同阵营
    { local: 'rule183', from: './health-rules/9061-action-order.js', export: 'rule183' }, // 阵亡者出手 / 重复行动权
    { local: 'deathRights184', from: './health-rules/9062-death-revive-rights.js', export: 'rule184' },
    { local: 'multiAttack188', from: './health-rules/9066-multi-attack-count.js', export: 'rule188' },
    { local: 'rule105', from: './health-rules/9039-fact-anchor-align.js', export: 'rule105' }, // 第 143 轮：吸收夜间 139 重写版（fx 结构判据），取代第 142 轮的退役
    { local: 'rule106', from: './health-rules/9040-wei-bloodsiphon.js', export: 'rule106' },
    { local: 'rule107', from: './health-rules/9041-spider-transform-mastery.js', export: 'rule107' },
    { local: 'rule108', from: './health-rules/9042-lion-grow.js', export: 'rule108' },
    { local: 'rule109', from: './health-rules/9043-stat-change.js', export: 'rule109' },
    { local: 'rule110', from: './health-rules/9044-righteous-face.js', export: 'rule110' },
    { local: 'rule111', from: './health-rules/9045-leech-maxhp.js', export: 'rule111' },
    { local: 'rule112', from: './health-rules/9046-miejue-redesign.js', export: 'rule112' },
    { local: 'rule113', from: './health-rules/9047-mind-control-swap.js', export: 'rule113' },
    { local: 'rule174', from: './health-rules/9052-ally-roster.js', export: 'rule174' },
    { local: 'rule175', from: './health-rules/9053-ally-anchor-pos.js', export: 'rule176' },
    { local: 'rule178', from: './health-rules/9054-enemy-stage-roster.js', export: 'rule177' },
    { local: 'rule184', from: './health-rules/9055-enemy-mix-integrity.js', export: 'rule179' },
    { local: 'rule188', from: './health-rules/9056-stage3-variant.js', export: 'rule181' },
    { local: 'rule180', from: './health-rules/9058-damage-precision.js', export: 'rule180' },
    // #277：多导出规则补登（此前仅登记每文件首个导出，其余导出在 rules-replay 自动全装但浏览器健康监测漏跑）
    { local: 'allyRoster175', from: './health-rules/9052-ally-roster.js', export: 'rule175' },
    { local: 'enemyStage178', from: './health-rules/9054-enemy-stage-roster.js', export: 'rule178' },
    { local: 'enemyMix180', from: './health-rules/9055-enemy-mix-integrity.js', export: 'rule180' },
    { local: 'damagePrecision181', from: './health-rules/9058-damage-precision.js', export: 'rule181' },
    { local: 'damagePrecision182', from: './health-rules/9058-damage-precision.js', export: 'rule182' },
    { local: 'damagePrecision183', from: './health-rules/9058-damage-precision.js', export: 'rule183' },
    { local: 'damagePrecision184', from: './health-rules/9058-damage-precision.js', export: 'rule184' },
    { local: 'damagePrecision185', from: './health-rules/9058-damage-precision.js', export: 'rule185' },
    { local: 'damagePrecision186', from: './health-rules/9058-damage-precision.js', export: 'rule186' },
    { local: 'damagePrecision187', from: './health-rules/9058-damage-precision.js', export: 'rule187' },
    { local: 'damagePrecision188', from: './health-rules/9058-damage-precision.js', export: 'rule188' },
    { local: 'damagePrecision189', from: './health-rules/9058-damage-precision.js', export: 'rule189' },
    { local: 'rule227', from: './health-rules/9078-buff-lifecycle.js', export: 'rule227' },
    { local: 'rule228', from: './health-rules/9079-buff-effect-decl.js', export: 'rule228' },
    { local: 'rule229', from: './health-rules/9080-buff-permanent.js', export: 'rule229' },
    { local: 'rule243', from: './health-rules/9094-move-payload-validity.js', export: 'rule243' },
    { local: 'rule244', from: './health-rules/9095-push-payload-selfconsistent.js', export: 'rule244' },
    { local: 'rule245', from: './health-rules/9096-javelin-range-select.js', export: 'rule245' },
    { local: 'rule246', from: './health-rules/9097-empty-target-explicit.js', export: 'rule246' },
    { local: 'rule247', from: './health-rules/9098-target-selectable-state.js', export: 'rule247' },
    { local: 'rule248', from: './health-rules/9099-landing-snapshot-consistency.js', export: 'rule248' },
    { local: 'rule249', from: './health-rules/9100-position-bounds-unique.js', export: 'rule249' },
    { local: 'rule250', from: './health-rules/9101-swap-permutation-closure.js', export: 'rule250' },
    { local: 'rule251', from: './health-rules/9102-post-swap-followup.js', export: 'rule251' },
    { local: 'rule252', from: './health-rules/9103-phantom-fact-completeness.js', export: 'rule252' },
    { local: 'rule231', from: './health-rules/9082-revive-chain.js', export: 'rule231' },
    { local: 'rule232', from: './health-rules/9083-revive-action-quota.js', export: 'rule232' },
    { local: 'rule233', from: './health-rules/9084-battle-end-state.js', export: 'rule233' },
    { local: 'rule234', from: './health-rules/9085-round-settlement-order.js', export: 'rule234' },
    { local: 'rule235', from: './health-rules/9086-final-unit-consistency.js', export: 'rule235' },
    { local: 'rule236', from: './health-rules/9087-round-boundary.js', export: 'rule236' },
    { local: 'rule283', from: './health-rules/9130-post-death-action.js', export: 'rule283' },
    { local: 'rule284', from: './health-rules/9131-battle-end-race.js', export: 'rule284' },
    { local: 'rule285', from: './health-rules/9132-settlement-order.js', export: 'rule285' },
    { local: 'rule237', from: './health-rules/9088-mod-entry-shape.js', export: 'rule237' },
    { local: 'rule238', from: './health-rules/9089-decl-vs-ledger.js', export: 'rule238' },
    { local: 'rule239', from: './health-rules/9090-qiankun-decl-vs-ledger.js', export: 'rule239' },
    { local: 'rule240', from: './health-rules/9091-qiankun-accumulation.js', export: 'rule240' },
    { local: 'rule241', from: './health-rules/9092-round-entry-duplicate.js', export: 'rule241' },
    { local: 'rule242', from: './health-rules/9093-stat-closure.js', export: 'rule242' },
    { local: 'rule267', from: './health-rules/9118-growth-decl-vs-ledger.js', export: 'rule267' },
    { local: 'rule268', from: './health-rules/9119-growth-curve-quantity.js', export: 'rule268' },
    { local: 'rule269', from: './health-rules/9120-panel-stored-vs-ledger.js', export: 'rule269' },
    { local: 'rule270', from: './health-rules/9121-ttl-expiry-closure.js', export: 'rule270' },
    { local: 'rule259', from: './health-rules/9110-summon-uid-trace.js', export: 'rule259' },
    { local: 'rule260', from: './health-rules/9111-summon-death-closure.js', export: 'rule260' },
    { local: 'rule261', from: './health-rules/9112-horse-slot-lifecycle.js', export: 'rule261' },
    { local: 'rule262', from: './health-rules/9113-butterfly-window-pairing.js', export: 'rule262' },
    { local: 'rule263', from: './health-rules/9114-butterfly-window-no-action.js', export: 'rule263' },
    { local: 'rule264', from: './health-rules/9115-lion-grow-timing.js', export: 'rule264' },
    { local: 'rule255', from: './health-rules/9106-rewind-silent-switch.js', export: 'rule255' },
    { local: 'rule256', from: './health-rules/9107-rewind-account-isolation.js', export: 'rule256' },
    { local: 'rule257', from: './health-rules/9108-rewind-play-from-current.js', export: 'rule257' },
    { local: 'rule258', from: './health-rules/9109-rewind-state-cleanup.js', export: 'rule258' },
    { local: 'rule265', from: './health-rules/9116-rewind-settle-same-authority.js', export: 'rule265' },
    { local: 'rule266', from: './health-rules/9117-heal-amount-same-source.js', export: 'rule266' },
    { local: 'rule253', from: './health-rules/9104-rewind-write-surface.js', export: 'rule253' },
    { local: 'rule254', from: './health-rules/9105-rewind-write-dynamic.js', export: 'rule254' },
    { local: 'rule273', from: './health-rules/9124-rewind-progress-boundary.js', export: 'rule273' },
    { local: 'rule274', from: './health-rules/9125-rewind-speed-boundary.js', export: 'rule274' },
    { local: 'rule271', from: './health-rules/9122-absorb-summary-same-source.js', export: 'rule271' },
    { local: 'rule272', from: './health-rules/9123-hidden-renderer-outlets.js', export: 'rule272' },
    { local: 'rule286', from: './health-rules/9133-stage-variant-truth.js', export: 'rule286' },
    { local: 'rule287', from: './health-rules/9134-stage-name-source.js', export: 'rule287' },
    { local: 'rule288', from: './health-rules/9135-enemy-elite-pos.js', export: 'rule288' },
    { local: 'rule299', from: './health-rules/9135-enemy-elite-pos.js', export: 'rule299' },
    { local: 'rule289', from: './health-rules/9136-control-target-trace.js', export: 'rule289' },
    { local: 'rule290', from: './health-rules/9137-control-attacker-identity.js', export: 'rule290' },
    { local: 'rule291', from: './health-rules/9138-control-trace-on-edge.js', export: 'rule291' },
    { local: 'rule292', from: './health-rules/9139-control-stacking-crazy.js', export: 'rule292' },
    { local: 'rule293', from: './health-rules/9140-control-cleanup-on-release.js', export: 'rule293' },
    { local: 'rule301', from: './health-rules/9148-disciple-rebound-account.js', export: 'rule301' },
    { local: 'rule302', from: './health-rules/9149-control-window-consistency.js', export: 'rule302' },
    { local: 'rule307', from: './health-rules/9154-hetaichong-liangyi-pair.js', export: 'rule307' },
    { local: 'rule308', from: './health-rules/9155-hetaichong-mark-lifecycle.js', export: 'rule308' },
    { local: 'rule309', from: './health-rules/9156-hetaichong-red-swap-account.js', export: 'rule309' },
    { local: 'rule303', from: './health-rules/9150-damage-printed-vs-hp.js', export: 'rule303' },
    { local: 'rule304', from: './health-rules/9151-break-def-order-and-zero.js', export: 'rule304' },
    { local: 'rule305', from: './health-rules/9152-true-splash-display-source.js', export: 'rule305' },
    { local: 'rule306', from: './health-rules/9153-damage-rounding-granularity.js', export: 'rule306' },
    { local: 'rule277', from: './health-rules/9126-d9-holy-fire-enhance.js', export: 'rule277' },
    { local: 'rule278', from: './health-rules/9127-d9-fortify-enhance.js', export: 'rule278' },
    { local: 'rule279', from: './health-rules/9128-d9-mind-control-enhance.js', export: 'rule279' },
    { local: 'rule280', from: './health-rules/9129-d9-horse-formation-enhance.js', export: 'rule280' },
    { local: 'rule294', from: './health-rules/9141-double-face-retarget.js', export: 'rule294' },
    { local: 'rule319', from: './health-rules/9162-d10-mod-mul-truth.js', export: 'rule319' },
    { local: 'rule320', from: './health-rules/9163-d10-decl-ledger-mul.js', export: 'rule320' },
    { local: 'rule321', from: './health-rules/9164-d10-mod-lifecycle.js', export: 'rule321' },
    { local: 'rule322', from: './health-rules/9165-d10-brother-laststand-ledger.js', export: 'rule322' },
    { local: 'rule323', from: './health-rules/9166-d10-flyer-kill-growth.js', export: 'rule323' },
    { local: 'rule325', from: './health-rules/9167-d6-butterfly-host-cleanup.js', export: 'rule325' },
    { local: 'rule326', from: './health-rules/9168-d6-butterfly-window-payload.js', export: 'rule326' },
    { local: 'rule327', from: './health-rules/9169-d6-summon-authorship.js', export: 'rule327' },
    { local: 'rule328', from: './health-rules/9170-d6-summon-death-exit.js', export: 'rule328' },
    { local: 'rule329', from: './health-rules/9171-d6-roster-stats-purity.js', export: 'rule329' },
    { local: 'rule333', from: './health-rules/9175-wipe-must-end.js', export: 'rule333' },
    { local: 'rule334', from: './health-rules/9176-death-has-show.js', export: 'rule334' },
    { local: 'rule335', from: './health-rules/9180-drop-ledger-consistency.js', export: 'rule335' },
    { local: 'rule336', from: './health-rules/9181-summon-action-rights.js', export: 'rule336' },
    { local: 'rule337', from: './health-rules/9182-hex-active-damage-heal.js', export: 'rule337' },
    { local: 'rule338', from: './health-rules/9183-same-round-duplicate-pass.js', export: 'rule338' },
    { local: 'rule339', from: './health-rules/9184-heal-settlement-hp-consistency.js', export: 'rule339' },
    { local: 'rule340', from: './health-rules/9185-hp-loss-settlement-consistency.js', export: 'rule340' },
    { local: 'rule311', from: './health-rules/9157-mind-swap-bag-exclusion.js', export: 'rule311' },
    { local: 'rule295', from: './health-rules/9142-selfcheck-red-path.js', export: 'rule295' },
    { local: 'rule296', from: './health-rules/9143-selfcheck-reverse-sample.js', export: 'rule296' },
    { local: 'rule315', from: './health-rules/9158-rewind-gate-park-runtime.js', export: 'rule315' },
    { local: 'rule316', from: './health-rules/9159-rewind-snapshot-restore-runtime.js', export: 'rule316' },
    { local: 'rule317', from: './health-rules/9160-rewind-cue-interrupt-runtime.js', export: 'rule317' },
    { local: 'rule318', from: './health-rules/9161-rewind-fastforward-cancel-runtime.js', export: 'rule318' },
];

// 装载结果：local 名 → 规则函数。缺文件/缺导出**不塞 undefined**，一律记进 MISSING_RULE_MODULES。
const RULE_BINDINGS = Object.create(null);
export const MISSING_RULE_MODULES = [];

// 逐条装载，单条失败只影响它自己。必须在本模块任何使用规则的副作用之前完成，
// 故用顶层 await（浏览器与 node 对 ESM 顶层 await 一致支持）。
const _loadedSettled = { done: false, results: null };
_loadedSettled.results = await Promise.allSettled(RULE_MODULES.map(m => import(m.from)));
_loadedSettled.done = true;
_loadedSettled.results.forEach((r, i) => {
    const m = RULE_MODULES[i];
    if (r.status === 'rejected') {
        MISSING_RULE_MODULES.push({ local: m.local, from: m.from, why: String((r.reason && r.reason.message) || r.reason) });
        return;
    }
    // 规则导出的是**对象** `{ name, test(...) }`（不是裸函数），所以这里只校验「有导出且是对象」，
    // 不校验 typeof === 'function' —— 写成 function 会把 123 条全判成缺导出，等于把规则全静默摘掉。
    const fn = r.value ? r.value[m.export] : undefined;
    if (!fn || typeof fn !== 'object' || typeof fn.test !== 'function') {
        MISSING_RULE_MODULES.push({ local: m.local, from: m.from, why: '模块已加载但 ' + m.export + ' 不是 {test(){}} 规则对象（导出名改了/被删/形状变了）' });
        return;
    }
    RULE_BINDINGS[m.local] = fn;
});

// 取绑定：缺了返回 null，由 allRules 过滤掉，**不**伪造空规则混进执行数组
// （空规则会让 registration-check 与覆盖率统计以为它在岗，正是「规则在册 ≠ 规则在岗」的老坑）。
// 表里根本没登记的名字属于代码写错，直接抛，不要静默降级。
const B = (name) => {
    const fn = RULE_BINDINGS[name];
    if (!fn && !MISSING_RULE_MODULES.some(x => x.local === name)) {
        // V6.14.3：执行数组里的名字表里没登记时，旧版直接 throw —— 整个 runRuleChecks 崩掉，
        //   每场都是 0 条执行（实测就是这个：报告 0 执行、无任何规则异常）。改为记缺口+跳过该名。
        MISSING_RULE_MODULES.push({ local: name, from: '(执行数组)', why: 'RULE_MODULES 表缺登记' });
        console.warn('[121] 执行数组名缺登记:', name);
    }
    return fn || null;
};

// 第 185 轮：角色技能模块（modules/3xx）补盲 —— 周颠癫传染链 / 唐文亮七伤拳 /
//   彭莹玉双面观音 / 鹤笔翁鹿角杖法 / 成昆混元霹雳劲与幻影治疗
// 第 187 轮：角色技能模块（modules/3xx）第二批补盲 —— 说不得布袋 / 唐文亮回春·同归于尽 /
//   张无忌乾坤 / 玄冥毒 DOT / 谢逊狮吼 / 庄铮断锤
// 战报与渲染一致性（只读渲染后的 log）：
//   185 分组一致性（组归属/结果同源）、186 显示数值单一出口（浮点尾巴）、
//   187 飘字伤害数值与正文同源（当前转交中，见 known-transfers.md）、
//   199 血量链四处同源（正文/伤害行/格子血条/组结算，抓反推历史值）、
//   200 组内条目顺序（时序改写不错位）
// 第 186 轮：回合时序 / 目标选择 / 行动顺序三块结构规则（只吃原始 fact 流，不读渲染文本）
// 第 191 轮：死亡/复活行动权归属（同回合口径）+ 同回合多段出手计数口径
// 注意：177/178 的导出名已被别名占用成 rule184 / rule188（见 102-103 行），这里必须另起别名
// 第 187 轮：框架公共层补登记（并行会话已建文件、未登记，避免静默不执行）
// 第 191 轮补登：229 由并行会话建文件但未登记，registration-check 硬失败，这里补齐（逻辑未动）
// 第 192 轮：选目标 / 站位 / 落位（243~248，只吃原始 fact 流）
// 第 193 轮：选目标与站位·统一可选性 + 换位链 + 归因事实（249~252）
// 第 193 轮·存活/胜负/回合结算链域（号段 231-236）：只吃原始 fact 流，不读渲染文本
// 第 194 轮·存活/胜负/结算链域续（号段 283-288）
// 第 D6 域（召唤物 / 附身 / 占格，号段 259-264）：召唤 uid 追溯 / 阵亡闭环 / 拒马占格 /
//   附身窗口成对 / 附身窗口不参战 / 幼狮成长时机
// 第 192 轮·演出/倒针/回放状态机域（255-258 + 撞号顺延 265-266）：播放器与倒针状态机的源码结构判据
import {
    getCellByUid, checkUnitHpValidity,
    checkHpBarSync, checkHpBarColor, checkFxOrphans,
    checkDeathFxRetention, checkVictoryDanmaku,
    checkMeleeFxState, checkBuffIcons, locateLogEntry,
    checkBottomButtonStates, checkModeButtonStates, checkSpeedButtonStates,
    checkBattleReportOverlay, checkFxDomAccumulation
} from './9003health-utils.js';

let monitorActive = false, gameLoaded = false, scanTimer = null, isPaused = false;
let detectedIssues = [], issueKeys = new Set(), lastSampledStage = 0;
// V6.14.0：规则采样代际/关卡戳。旧版只比关卡号，同关重开的第二场被静默拦掉
let lastRuleGen = -1, lastRuleStage = -1;
let battleEnded = false, battleStartTime = 0, battleGen = 0;
// 规则配方（?rules=hero:张无忌,mechanic:破防&...）：只跑目标规则，其余不参与统计；hero:张无忌/韦一笑 自动强制上场
const RECIPE_TAGS = parseRecipeTags(window.location.search);
const RECIPE_FORCE = collectForceFlags(RECIPE_TAGS);
let recipeNote = RECIPE_TAGS && RECIPE_TAGS.size > 0 ? ('配方规则 ' + RECIPE_TAGS.size + ' 个场景' + (Object.keys(RECIPE_FORCE).length ? '（强制' + Object.keys(RECIPE_FORCE).map(k => k.replace('force', '')) + '）' : '')) : '';
let rulePassCount = 0, ruleSkipCount = 0;
// 未覆盖规则（skip）名单：体检不静默——哪些规则因当轮阵容/事件没出现而没跑到，报告里明说
let ruleSkipNames = new Set();
// 已覆盖规则（pass/skip 之外的命中）名单：多轮累计覆盖时用，避免 pass 计数跨轮重复累加失真
let rulePassNames = new Set();
// V6.14.2：本场参与规则 / 返回 fail 的规则，用来算「一次判决都没给出」的规则（既有 pass/skip/fail 之外的真空白）
let ruleFailNames = new Set();
let lastRuleNames = [];

// fact 契约红字收集（2026-10-07）：infra/58 validateFactContract 缺字段时打 console.error，
// 浏览器侧此前只是控制台噪声（node 侧 rules-replay V6.4.0 已收进退出码）——这里同样劫持收集，
// 进最终报告与异常数，缺字段当场红，不再靠人眼盯控制台。
const factContractWarns = new Map(); // key: "type|field" -> count
const _origConsoleError = console.error.bind(console);
console.error = function (...args) {
    _origConsoleError(...args);
    try {
        const first = args[0];
        if (typeof first === 'string' && first.startsWith('[fact契约] ')) {
            const m = first.match(/^\[fact契约\]\s+(\S+)\s+缺字段:\s+(\S+)/);
            const key = m ? (m[1] + '|' + m[2]) : first.slice(0, 80);
            factContractWarns.set(key, (factContractWarns.get(key) || 0) + 1);
        }
    } catch (e) {}
};
let gameFrame, gameArea, reportArea, statusLine;

// UI 类异常去抖：full-auto 快进下状态机切换极快，渲染常有滞后一拍。
// 同一异常需连续 UI_CONFIRM_TIMES 次采样确认才上报，过滤瞬时时序误报（按钮态/血条/弹幕等）。
const UI_CONFIRM_TIMES = 3;
let pendingIssueCounts = {};

// 自动/无头后台模式参数 (?auto=1&budget=秒&stages=目标关&speed=速度值&start=起始关)
// 与手动自检模式（9001test-runner.html 交互）并行：auto=1 时无人值守自动跑完整关卡，
// 结束（跑完目标关或超时）后在 window.__healthResult 暴露完整报告，供自动化工具快速读取
// start=起始关：默认从第2关开始（第1关无精英无机制，跑了白跑；第2关起有内容），可用 start=1..8 覆盖
// V6.15.0（2026-12-08）：目标关 7→8、预算 240s→600s —— 游戏共 8 关（ui/719 L4），旧默认在第7关
//   GAMEOVER 后 3s 就收报告，第8关（三渡阵/炎魔狮王/魔化谢逊变体）从未被浏览器整跑覆盖。
let autoMode = false, autoBudgetMs = 600000, autoStageTarget = 8, autoSpeedVal = 50;
let autoStartStage = 2;
let hexModeResolved = 'dual'; // 双海克斯体检默认开启（2026-11-04 起）；?hexMode=single 退回单海克斯
let autoStartedAt = 0, autoTargetReached = false, autoDone = false, maxStageSeen = 0, autoTargetDoneAt = 0;
try {
    const _p = new URLSearchParams(window.location.search);
    autoMode = _p.get('auto') === '1' || _p.get('auto') === 'true';
    if (autoMode) {
        autoBudgetMs = (parseInt(_p.get('budget'), 10) || 600) * 1000;
        autoStageTarget = parseInt(_p.get('stages'), 10) || 8;
        autoSpeedVal = parseInt(_p.get('speed'), 10) || 50; // 游戏 speed 值（ui/77 V1.1.1 全局×2）：50=8x, 150=4x, 300=原速(2x), 400=取消档
// V6.14.1：默认 300(原速2x) 下 240s 只爬到第3关、目标7永远到不了 ⇒ 覆盖极低。
//   默认改 50(8x)，同样预算能多打几关，规则才有足够场次可验。
// V6.15.0：目标关改 8 后 6 关预算不够（实测单场可到 60s）⇒ 默认预算同步 240s→600s。
    }
    // 起始关：手动体检与一键自动体检统一生效；默认第2关（2026-10-07 老板拍板 3→2），可用 start=1..8 覆盖
    //   （要连第1关一起跑就传 ?start=1；第1关是5个随机弱兵，无精英无机制）
    autoStartStage = Math.min(8, Math.max(1, parseInt(_p.get('start'), 10) || 2));
    // 双海克斯体检（2026-11-04 起默认开启）：?hexMode=single / s 退回单海克斯；
    //   其余（dual/double/省略）一律双海克斯——开局点「六大派海克斯模式」按钮，六大派也自动选海克斯。
    const _hm = (_p.get('hexMode') || '').toLowerCase();
    if (_hm === 'single' || _hm === 's') hexModeResolved = 'single';
} catch (e) {}
// 报告元数据：本次体检启动时间戳 + 实际进入过的关卡号集合，供报告展示"何时跑的/跑了哪些关"（区分不同批次报告）
let runStartedAt = 0;
let stagesRun = new Set();

// 工具函数 (模块顶层，可在任何地方使用)
function getWin() { try { return gameFrame.contentWindow; } catch (e) { return null; } }
function getDoc() { try { return gameFrame.contentDocument || getWin().document; } catch (e) { return null; } }
// 取游戏侧玩家上下文。
// 历史：原走 window._getPlayerContext()，但引擎 2026-09-14「去 window 桥」重构把该挂载点删了
// （infra/104-global-store.js 注释明写），此后 getCtx() 恒返回 null —— 实时体检永远卡在
// "正在加载游戏..."，health-rules/ 下 18 条规则一条都跑不到，体检静默失效。
// 兜底：infra/54 的 getPlayerContext() 末尾会把 ctx 写进全局 store 的 'playerContext' 键，
// 而该全局 store 对象本身是引擎保留的公开桥（挂在 iframe 的 window 上，54 第 115 行），
// 故可从 iframe window 取回同一个 ctx 对象实例，语义与旧桥完全一致（同一引用，UI/snapshot/gs 同源）。
// 注：本文件是页面脚本，通过 iframe window 访问，不需要也不应 import 该 store。
function getCtx() {
    const w = getWin();
    if (!w) return null;
    if (typeof w._getPlayerContext === 'function') {
        try { const c = w._getPlayerContext(); if (c) return c; } catch (e) {}
    }
    try {
        if (w.GlobalStore && typeof w.GlobalStore.get === 'function') {
            const c = w.GlobalStore.get('playerContext');
            if (c) return c;
        }
    } catch (e) {}
    return null;
}
function detectStage(doc) {
    if (!doc) return 0;
    const l = doc.getElementById('labelEnemy');
    if (!l) return 0;
    const m = (l.textContent || '').match(/第(\d+)关/);
    return m ? parseInt(m[1]) : 0;
}

// 第 196 轮：改为 async —— 页面里必须 await。装载表是动态 import，与 initMonitor 并行启动；
// 若调用方不 await 就直接开跑，规则可能在首场结算时才装齐，前几场会以「规则数组短一截」静默漏检。
export async function initMonitor() {
    if (!_loadedSettled.done) throw new Error('121 规则装载未完成就调用了 initMonitor：请把 initMonitor() 改成 await initMonitor()');
    gameArea = document.getElementById('gameArea');
    reportArea = document.getElementById('reportArea');
    gameFrame = document.getElementById('gameFrame');
    const btnStartMonitor = document.getElementById('btnStartMonitor');
    const btnStopMonitor = document.getElementById('btnStopMonitor');
    const btnViewReport = document.getElementById('btnViewReport');
    const btnClearReport = document.getElementById('btnClearReport');
    const freqButtons = document.querySelectorAll('#freqGroup button[data-freq]');
    const manualOverlay = document.getElementById('healthManualOverlay');
    const manualText = document.getElementById('healthManualText');
    const manualOk = document.getElementById('healthManualOk');
    const manualCancel = document.getElementById('healthManualCancel');
    const confirmOverlay = document.getElementById('healthConfirmOverlay');
    const confirmText = document.getElementById('healthConfirmText');
    const confirmOk = document.getElementById('healthConfirmOk');
    const confirmCancel = document.getElementById('healthConfirmCancel');
    const backBtn = document.getElementById('btnBackToGame');
    const modeOverlay = document.getElementById('healthModeOverlay');
    const btnModeLive = document.getElementById('btnModeLive');
    const btnModeCancel = document.getElementById('btnModeCancel');
    statusLine = document.getElementById('statusLine');

    // 第 196 轮：装载缺口点名。以前 4 个文件缺失会以 8 条同义 404 摊在静态扫描里（import 侧 4 条 +
    // 文件读取侧 4 条），看起来像「扫描器坏了」；现在收成一条，点名缺哪几个文件、由谁引用的。
    // 只报不修：不替上游补规则文件，也不把它们伪装成 skip 规则混进 allRules。
    if (MISSING_RULE_MODULES.length > 0) {
        try { window.__healthMissing = MISSING_RULE_MODULES; } catch (e) {}
        const names = MISSING_RULE_MODULES.map(x => x.from.replace('./health-rules/', '')).join('、');
        statusLine.textContent = '⚠ 规则装载缺口 ' + MISSING_RULE_MODULES.length + ' 条：' + names;
        statusLine.style.color = '#ff9800';
        console.warn('[121] 规则装载缺口 ' + MISSING_RULE_MODULES.length + ' 条: ' + JSON.stringify(MISSING_RULE_MODULES.slice(0, 3)));
    }

    let scanInterval = 200;

    const startScanTimer = () => { if (scanTimer) clearInterval(scanTimer); scanTimer = setInterval(periodicScan, scanInterval); };
    const stopScanTimer = () => { if (scanTimer) { clearInterval(scanTimer); scanTimer = null; } };

    // 体检模式 2 级菜单
    function hideModeOverlay() { if (modeOverlay) modeOverlay.style.display = 'none'; }
    // 🔄 实时跟跑：已有监控则切回游戏视图；未启动则启动实时监控
    if (btnModeLive) btnModeLive.addEventListener('click', () => {
        hideModeOverlay();
        if (monitorActive) {
            gameArea.classList.add('active'); reportArea.classList.remove('active');
        } else {
            btnStartMonitor.click();
        }
    });
    // V6.13.0 | 2026-11-12：⚡ 快速静态体检已拆到独立模块 tests/9180static-entry.js，
    //   由 9001test-runner.html 在 await initMonitor() 之前绑定（不等 160 个规则模块）。
    //   此处不再绑定，避免双绑定跑两遍；btnModeStatic 变量一并移除。
    if (btnModeCancel) btnModeCancel.addEventListener('click', () => {
        hideModeOverlay();
        if (!monitorActive && !gameLoaded) {
            reportArea.classList.add('active'); gameArea.classList.remove('active');
            backBtn.style.display = 'inline-block';
            statusLine.textContent = '未选择体检模式（可点「🏥 体检入口」重新选择）';
        }
    });

    // 手动记录弹窗
    function showManualInput() {
        manualOverlay.style.display = 'flex';
        manualText.value = '';
        manualText.focus();
    }

    function hideManualInput() {
        manualOverlay.style.display = 'none';
        freqButtons.forEach(b => b.classList.remove('active'));
        const currentActive = document.querySelector(`#freqGroup button[data-freq="${scanInterval}"]`);
        if (currentActive) currentActive.classList.add('active');
        else {
            const def = document.querySelector('#freqGroup button[data-freq="200"]');
            if (def) def.classList.add('active');
        }
    }

    manualOk.addEventListener('click', () => {
        const text = (manualText.value || '').trim();
        if (text) {
            const ctx = getCtx();
            const stage = detectStage(getDoc()) || (ctx ? ctx.currentStage : 0) || 0;
            detectedIssues.push({ stage, type: '手动', detail: text, source: '手动', timestamp: new Date().toLocaleTimeString() });
            issueKeys.add('manual_' + Date.now());
            updateReport(); updateStatusLine();
        }
        hideManualInput();
    });

    manualCancel.addEventListener('click', hideManualInput);

    // 清空确认弹窗
    let confirmCallback = null;
    function showConfirm(text, onOk) {
        confirmText.textContent = text;
        confirmOverlay.style.display = 'flex';
        confirmCallback = onOk;
    }

    function hideConfirm() {
        confirmOverlay.style.display = 'none';
        confirmCallback = null;
    }

    confirmOk.addEventListener('click', () => {
        if (confirmCallback) confirmCallback();
        hideConfirm();
    });

    confirmCancel.addEventListener('click', hideConfirm);

    // 返回游戏按钮
    backBtn.addEventListener('click', () => {
        reportArea.classList.remove('active');
        gameArea.classList.add('active');
    });

    // 频率按钮
    freqButtons.forEach(btn => btn.addEventListener('click', () => {
        const val = parseInt(btn.dataset.freq);
        if (val === 0) {
            showManualInput();
            return;
        }
        freqButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        scanInterval = val;
        if (monitorActive) { stopScanTimer(); startScanTimer(); }
        updateStatusLine();
    }));

    // 主要按钮
    btnStartMonitor.addEventListener('click', () => {
        if (monitorActive) return;
        gameFrame.src = '../index.html';
        gameArea.classList.add('active'); reportArea.classList.remove('active');
        btnStartMonitor.disabled = true; btnStartMonitor.textContent = '体检中...';
        btnStopMonitor.disabled = false; btnStopMonitor.textContent = '⏸️ 暂停';
        isPaused = false; monitorActive = true; gameLoaded = false;
        detectedIssues = []; issueKeys.clear(); pendingIssueCounts = {}; lastSampledStage = 0;
        rulePassCount = 0; ruleSkipCount = 0; ruleSkipNames.clear(); rulePassNames.clear(); ruleFailNames.clear(); lastRuleNames = [];
        factContractWarns.clear();  // fact 契约红字计数随体检重启归零
        battleEnded = false; battleStartTime = 0;
        runStartedAt = Date.now(); stagesRun = new Set();  // 重置报告元数据（每次启动体检重新计时/记关）
        updateReport(); statusLine.textContent = '正在加载游戏...';
        const waitReady = setInterval(() => {
            const doc = getDoc();
            // fact 契约劫持装进 iframe（游戏跑在子窗口，validateFactContract 的 console.error
            // 走的是 iframe 的 console，本文件顶层那次劫持够不着它）；__factContractHooked 幂等防重复装
            try {
                const iw = getWin();
                if (iw && !iw.__factContractHooked && iw.console && typeof iw.console.error === 'function') {
                    iw.__factContractHooked = true;
                    const orig = iw.console.error.bind(iw.console);
                    iw.console.error = function (...args) {
                        orig(...args);
                        try {
                            const first = args[0];
                            if (typeof first === 'string' && first.startsWith('[fact契约] ')) {
                                const m = first.match(/^\[fact契约\]\s+(\S+)\s+缺字段:\s+(\S+)/);
                                const key = m ? (m[1] + '|' + m[2]) : first.slice(0, 80);
                                factContractWarns.set(key, (factContractWarns.get(key) || 0) + 1);
                            }
                        } catch (e) {}
                    };
                }
            } catch (e2) {}
            // 双海克斯体检（默认）：开局点「六大派海克斯模式」按钮（btnGameEnemyHex，置 enemyAutoHex=true），
            // 让六大派也自动选海克斯，覆盖双海克斯路径；?hexMode=single 退回单海克斯（点普通开始 coverStartBtn）。
            const hexDual = (hexModeResolved === 'dual');
            const _startBtn = hexDual
                ? (doc.getElementById('btnGameEnemyHex') || doc.getElementById('coverStartBtn'))
                : doc.getElementById('coverStartBtn');
            if (_startBtn) _startBtn.click();
            const ctx = getCtx();
            if (ctx && ctx.UI && ctx.UI.allyTeam && ctx.UI.allyTeam.length >= 1) {
                clearInterval(waitReady); gameLoaded = true;
                // 随机重开复位检查改为事件驱动：游戏就绪后挂 btnSettle（幂等），点击后 120ms 查 gs
                hookRandomRestartWatch(doc);
                const w = getWin();
                const testApi = w && w.__DSH_TEST_API__;
                if (testApi && typeof testApi.selectStage === 'function') testApi.selectStage(autoStartStage);
                // 规则配方：强制精英上场（借游戏侧 force* hook，下局 initBattleTeams 生效）
                // V1.x 第23轮：按【值】下发而非一律 true —— forceXiaoZhao 只认 'sister'/'brother' 字符串，
                //   下发 true 会被主代码当不强制（静默失效，勾 hero:小昭 9 条全靠随机碰）。
                //   RECIPE_FORCE 形如 { forceZhang:true, forceXieXun:true, forceXiaoZhao:'sister' }。
                try {
                    if (w && w.GlobalStore && RECIPE_FORCE) {
                        for (const k of Object.keys(RECIPE_FORCE)) w.GlobalStore.set(k, RECIPE_FORCE[k]);
                    }
                } catch (e) {}
                // 开启全自动模式：自动选Buff、自动开战、自动推进关卡，实现无人值守实时体检
                try { if (w && w.GlobalStore) w.GlobalStore.set('autoLevel', 'full-auto'); } catch (e) {}
                // V6.9.1：置「生涯记录抑制」标记——本 iframe 会话产生的对局一律不进 tools/52 生涯记录
                try { if (w && w.GlobalStore) w.GlobalStore.set('careerLogSuppress', true); } catch (e) {}
                // 同步右下角模式按钮显示"全自动"：改完 autoLevel 必须刷按钮。
                // 原写法 w.updateAutoModeButton 是无效应——该函数从未挂 window，try/catch 静默吞，
                // 按钮一直显示旧文案。现走 __DSH_TEST_API__.syncAutoModeButton（ui/61 V6.13.1 补挂）
                try { if (testApi && typeof testApi.syncAutoModeButton === 'function') testApi.syncAutoModeButton(); } catch (e) {}
                // 体检跟跑默认「调试模式 + 4 倍速」（2026-10-09 老板拍板）：改走游戏自身按钮路径，不再直接写 GlobalStore。
                // 原写法两个洞：① 非调试模式下 8x/4x 按钮组 display:none，speed=300 没有可高亮的可见按钮，
                // 界面「当前倍速」全灭且无报错（可见的 2x/0.5x 一个不亮）；② 直接 set('speed') 只改时钟，
                // 不更新 ui/68 的 manualSpeedValue（仍停 600），每场重置 restoreSpeedFromScroll 会把倍速打回 2x。
                // 点 debugToggle（进调试模式：速度组显隐/按钮高亮/调试面板全同步）+ 点 btnSpeed4x
                // （走 setSpeed(150,true)：上锁 + 跨场保持 + 高亮一次到位；ui/77 V1.1.1 全局×2 后 4x 按钮值=150）。已是目标态则跳过，不顶掉手动选择。
                try {
                    if (w && w.GlobalStore) {
                        if (!w.GlobalStore.get('debugMode')) {
                            const dbgBtn = doc.getElementById('debugToggle');
                            if (dbgBtn) dbgBtn.click();
                        }
                        // V6.14.1：按 autoSpeedVal 选对应档位按钮（50→8x / 150→4x），
                        //   旧代码固定点 4x 却把 speed 写成 300/50，倍速一致性检查必然失配。
                        const spBtn = doc.getElementById(autoSpeedVal <= 50 ? 'btnSpeed8x' : 'btnSpeed4x');
                        if (spBtn && !spBtn.classList.contains('active')) {
                            // V6.14.5：点 8x 会连带弹「自定义档」大面板（ui/721 openPanel：全屏遮罩 + panelPaused=true
                            //   暂停游戏），面板挡住战斗画面、游戏也不动。体检不能绕过按钮（绕过会丢 manualSpeedLock，
                            //   每场重置被打回 2x），所以只在点击这一瞬间掐掉 openPerfPanel 这个 UIHandler，点完还原，
                            //   ui/721 一行不改。
                            let oldOpen = null;
                            try {
                                if (autoSpeedVal <= 50 && w.GlobalStore.getUIHandler) {
                                    oldOpen = w.GlobalStore.getUIHandler('openPerfPanel');
                                    w.GlobalStore.setUIHandler('openPerfPanel', () => {});
                                }
                            } catch (e) {}
                            try { spBtn.click(); } catch (e) {}
                            try {
                                if (oldOpen) w.GlobalStore.setUIHandler('openPerfPanel', oldOpen);
                            } catch (e) {}
                            // 兜底：若面板已被别处打开，走它自己的「关闭」（还原 panelPaused + syncPauseState）
                            const ov = doc.getElementById('perfPanelOverlay');
                            if (ov) {
                                const closeBtn = Array.from(ov.querySelectorAll('button')).find(b => /关闭/.test(b.textContent));
                                if (closeBtn) closeBtn.click();
                                else {
                                    ov.remove();
                                    try {
                                        w.GlobalStore.set('panelPaused', false);
                                        const fnResume = w.GlobalStore.getUIHandler && w.GlobalStore.getUIHandler('syncPauseState');
                                        if (fnResume) fnResume();
                                    } catch (e) {}
                                }
                            }
                            try {
                                const fnHi = w.GlobalStore.getUIHandler && w.GlobalStore.getUIHandler('updateSpeedButtons');
                                if (fnHi) fnHi();
                            } catch (e) {}
                        }
                    }
                } catch (e) {}
                // 自动后台模式：快进(1ms/步) + 计时，结束后输出报告，保证快速出结果
                if (autoMode && w) {
                    try {
                        if (w.GlobalStore) {
                            w.GlobalStore.set('speed', autoSpeedVal);
                            w.GlobalStore.set('fastForwardActive', true);
                            // 设速后同刷按钮高亮：否则高亮停在开档的 2x(300) 而实际跑 autoSpeedVal，倍速一致性检查会报失配
                            const refreshBtn2 = w.GlobalStore.getUIHandler && w.GlobalStore.getUIHandler('updateSpeedButtons');
                            if (refreshBtn2) refreshBtn2();
                        }
                    } catch (e) {}
                    autoStartedAt = Date.now(); autoDone = false; autoTargetReached = false; maxStageSeen = 0; autoTargetDoneAt = 0;
                }
                // 等关卡就绪(IDLE)后自动点击"开始战斗"，避免 selectStage 尚未完成时误点
                const tryStart = setInterval(() => {
                    const c = getCtx();
                    const d = getDoc();
                    if (!c || !d) return;
                    if (c.gs === 'IDLE') {
                        clearInterval(tryStart);
                        const btn = d.getElementById('btnMain');
                        if (btn) btn.click();
                    }
                }, 400);
                // 超时保护：6秒后若仍未开战则强制点击一次
                setTimeout(() => {
                    clearInterval(tryStart);
                    const c = getCtx();
                    const d = getDoc();
                    const btn = d && d.getElementById('btnMain');
                    if (btn && c && c.gs === 'IDLE') btn.click();
                }, 6000);
                startScanTimer();
                updateStatusLine();
            }
        }, 500);
    });

    btnStopMonitor.addEventListener('click', () => {
        if (!monitorActive) return;
        if (isPaused) {
            isPaused = false; btnStopMonitor.textContent = '⏸️ 暂停';
            startScanTimer(); statusLine.textContent = '监控运行中...';
        } else {
            isPaused = true; btnStopMonitor.textContent = '▶️ 继续';
            stopScanTimer(); statusLine.textContent = '监控已暂停';
        }
    });

    btnViewReport.addEventListener('click', () => {
        gameArea.classList.remove('active');
        reportArea.classList.add('active');
        backBtn.style.display = 'inline-block';
        reportArea.scrollTop = 0;
    });

    btnClearReport.addEventListener('click', () => {
        showConfirm('确定清空所有异常记录吗？', () => {
            detectedIssues = []; issueKeys.clear(); ruleSkipNames.clear(); rulePassNames.clear(); ruleFailNames.clear(); lastRuleNames = []; updateReport(); updateStatusLine();
        });
    });

    btnStartMonitor.disabled = false; btnStopMonitor.disabled = true;
    if (autoMode) {
        // 无头自动模式（?auto=1）：无人值守，打开即自动启动实时体检
        statusLine.textContent = '自动模式：正在启动体检...';
        btnStartMonitor.click();
    } else {
        // 手动打开：直接弹出体检模式菜单，等用户选择（实时跟跑 / 快速静态体检 / 快速跑完）
        statusLine.textContent = '请选择体检模式：实时跟跑 / 快速静态体检 / 快速跑完';
        if (modeOverlay) modeOverlay.style.display = 'flex';
    }
}

// 定时扫描
function periodicScan() {
    if (!monitorActive || !gameLoaded || isPaused) return;
    const win = getWin();
    const doc = getDoc();
    const ctx = getCtx();
    if (!ctx || !doc) return;
    hookRuntimeErrors(win);   // 2026-10-18 全局运行时错误捕获：iframe 每次重载自动重挂

    // V5.7.8 数据源切换：currentResult 无人赋值（player 快照化移除），改读 GlobalStore 战报累积日志
    //   无条件重指向：每局 doInitBattle 换新数组，旧引用不清会跨局串日志
    const gsLog = win && win.GlobalStore ? win.GlobalStore.get('battleLog') : null;
    if (Array.isArray(gsLog)) ctx._enhancedBattleLog = gsLog;

    // 实时按钮状态检查
    // - checkModeButtonStates(模式按钮)：静态真值检查"按钮是否如实反映模式"，任何模式都必须跑。
    //   体检改 autoLevel 后已调 updateAutoModeButton 同步，full-auto 下按钮应显示"全自动"。
    // - checkBottomButtonStates(底部控制按钮)：期望模型按手动流程校验(IDLE可点/RUNNING禁用...)；
    //   full-auto 自动接管并飞快切换状态，按钮瞬时态必然滞后 → 该期望模型不适用，故仍跳过，避免时序误报。
    for (const msg of checkModeButtonStates(ctx, doc)) recordIssue(ctx, null, '模式按钮', msg, 'UI');
    // 倍速按钮一致性：当前倍速必须落在「可见且高亮」的按钮上（非调试模式下 4x 按钮被 display:none 隐藏的静默失配即此检查目标）
    for (const msg of checkSpeedButtonStates(doc)) recordIssue(ctx, null, '倍速按钮', msg, 'UI');
    if (ctx.autoLevel !== 'full-auto') {
        for (const msg of checkBottomButtonStates(ctx, doc)) recordIssue(ctx, null, '按钮状态', msg, 'UI');
    }

    // [新增] 战报黑幕/特效池实时检查：须覆盖全部状态（GAMEOVER 后的残留与状态错位正是检查窗口）
    // 随机重开复位检查已改为事件驱动（hookRandomRestartWatch 挂 btnSettle），不再轮询——原轮询判据
    // 在任意一局正常 GAMEOVER 都成立，每局必误报
    for (const msg of checkBattleReportOverlay(ctx, doc)) recordIssue(ctx, null, '战报弹窗', msg, 'UI');
    for (const msg of checkFxDomAccumulation(ctx, doc)) recordIssue(ctx, null, '特效池', msg, 'UI');

    if (ctx.gs === 'RUNNING' || ctx.gs === 'PAUSED') {
        // 记录本次体检实际进入过的关卡（报告元数据：跑了哪些关）
        if (ctx.currentStage) stagesRun.add(ctx.currentStage);
        // 新局识别：GAMEOVER 后再次进入 RUNNING 视为新一场战斗（重开/下一关均覆盖）。
        // 修复多局连打漏检：旧逻辑 battleEnded 置位后永不复位，第2场起规则体检全部跳过
        if (battleStartTime === 0 || battleEnded) {
            battleStartTime = Date.now(); battleEnded = false;
            battleGen++; lastSampledStage = 0; lastRuleGen = -1;
        }
        runEngineChecks(ctx);
        runUIChecks(ctx, doc);
    }
    // V6.14.0：旧条件还要 battleStartTime > 0（必须先被轮询看到 RUNNING）。
    //   快进/秒切场常常一帧都看不到 RUNNING ⇒ 规则整批不跑、报告却显示 0 异常。
    //   改成只看 GAMEOVER 状态；同关重开的新一场（关卡号没变也要算新一场）单独放行。
    const _gsStage = ctx.currentStage || detectStage(doc) || 0;
    const _reopenSameStage = (battleEnded && _gsStage !== lastRuleStage);
    if (ctx.gs === 'GAMEOVER') console.log('[121-go] ended=' + battleEnded + ' stage=' + _gsStage + ' last=' + lastRuleStage + ' start=' + battleStartTime);
    if (ctx.gs === 'GAMEOVER' && (!battleEnded || _reopenSameStage)) {
        if (_reopenSameStage) { battleGen++; battleStartTime = Date.now(); }
        if (battleStartTime === 0) battleStartTime = Date.now();
        battleEnded = true;
        // 战报生成时日志已完整：立即跑规则体检（快进模式下每场必跑，不等渲染时序）
        try { runRuleChecks(ctx, doc); }
        catch (e) { recordIssue(ctx, null, '规则执行中断', 'runRuleChecks 抛错：' + (e.message || e), '系统'); }
        // UI 结算类检查等渲染稳定后跑；带代际+状态守卫：新局已开始或已离开GAMEOVER（重置已清场）则丢弃，避免误报
        const gen = battleGen;
        setTimeout(() => {
            if (!monitorActive || gen !== battleGen) return;
            const ctx2 = getCtx();
            const doc2 = getDoc();
            if (ctx2 && doc2 && ctx2.gs === 'GAMEOVER') runSettleChecks(ctx2, doc2);
        }, 3000);
    }

    // 自动后台模式：推进关卡 / 超时判定，结束后输出报告
    if (autoMode && !autoDone) {
        // V6.14.3：8x 下单场仍可能跑 1 分钟以上（实测 60s 还在第2关 RUNNING），预算内连一次终局都到不了
        //   ⇒ 规则永远没有样本。超过 15s 仍 RUNNING 就点「结算」强制收尾，保证每关至少一场 GAMEOVER。
        if (ctx.gs === 'RUNNING' && battleStartTime > 0 && Date.now() - battleStartTime > 15000) {
            const sb = doc.getElementById('btnSettle');
            if (sb && !sb.disabled) sb.click();
        }
        // 每场战斗结束会把 fastForwardActive 复位为 false，这里持续保持快进，确保后续关卡也快速打完
        try { if (win && win.GlobalStore && !win.GlobalStore.get('fastForwardActive')) win.GlobalStore.set('fastForwardActive', true); } catch (e) {}
        const stage = ctx.currentStage || detectStage(doc) || 0;
        if (stage > 0) stagesRun.add(stage);
        if (stage > maxStageSeen) maxStageSeen = stage;
        if (stage >= autoStageTarget) autoTargetReached = true;
        const overBudget = autoStartedAt > 0 && (Date.now() - autoStartedAt > autoBudgetMs);
        // 快速出结果：跑到目标关且该关战斗已结束(GAMEOVER)即完成，无需等一整圈
        const targetBattleDone = autoTargetReached && stage >= autoStageTarget && ctx.gs === 'GAMEOVER';
        if (targetBattleDone && !autoTargetDoneAt) autoTargetDoneAt = Date.now();
        const settleDone = autoTargetDoneAt > 0 && (Date.now() - autoTargetDoneAt > 3000); // 留3s让最终检查跑完
        const loopDone = autoTargetReached && stage <= autoStartStage; // 兼容旧逻辑：跑完目标关卡后回到起始关 = 一圈完成
        if (overBudget || loopDone || settleDone) {
            finalizeAutoReport(ctx, doc, overBudget ? 'timeout' : (autoTargetDoneAt ? 'target-reached' : 'loop-complete'));
        } else {
            updateAutoProgress(stage);
        }
    }
}

// 随机重开状态复位检查（事件驱动）—
// 挂 btnSettle 点击，120ms 后取上下文：只有玩家真点了随机重开、gs 仍停在 GAMEOVER、
// 且 UI 已生成新局（currentResult=null/round=0/全员存活）时才上报。
// 对照：原班再战(btnNext)正确 setState.gs('IDLE')；正常打完一局(没人点按钮)不触发本检查。
// 为什么不用轮询：UI.round 全程停 0、UI.currentResult 全程 null、UI.allyTeam 是开战 clone 副本 alive 恒真，
// 这三个量都不随战斗推进，任意一局正常 GAMEOVER 都满足 → 轮询必误报。
function hookRandomRestartWatch(doc) {
    if (!doc) return;
    const btn = doc.getElementById('btnSettle');
    if (!btn) return;
    if (btn._healthWatched) return; // 幂等：同一按钮只挂一次（标志挂元素上，随 iframe 重载自然失效）
    btn._healthWatched = true;
    btn.addEventListener('click', () => {
        if (!monitorActive || isPaused) return;
        setTimeout(() => {
            if (!monitorActive) return;
            const c = getCtx();
            if (!c || !c.UI) return;
            // 正常复位路径：随机重开应离开 GAMEOVER（gs 变 IDLE/RUNNING）；未离开才继续判定
            if (c.gs !== 'GAMEOVER') return;
            const UI = c.UI;
            const freshBattle = UI.currentResult === null && (!UI.round || UI.round === 0) &&
                Array.isArray(UI.allyTeam) && UI.allyTeam.length > 0 && UI.allyTeam.every(u => u && u.alive);
            if (!freshBattle) return;
            const d = getDoc();
            const btnMain = d && d.getElementById('btnMain');
            const t = btnMain ? (btnMain.textContent || '').replace(/\s+/g, '') : '';
            // immediate=true：事件驱动一次性上报，点击本身即确认，跳过去抖连续采样
            recordIssue(c, null, '随机重开', '随机重开后状态未复位：新局已生成但gs=GAMEOVER' +
                (t.indexOf('下一关') !== -1 ? '，主按钮显示"下一关"（点击将跳关）' : ''), 'UI', true);
        }, 120);
    });
}

// —— 真值源统一（V6.2.0）——
// ① 根因：ctx.UI.allyTeam 是 ui/706-main-battle.js 开战时 clone 的一份副本，战斗全程不再更新；
//    2026-09-14「状态三轨收敛」后单位真值的唯一账本已迁到 battleStore（ui/703-ui-render-5v5-test.js:36
//    明写「战斗期一律读 battleStore，不再读 c.UI 的冗余拷贝」）。把开战副本当"当前/终局"喂给检查
//    = 数据源错位，引擎/UI/结算三组至今仍吃该副本，是同根因的系统性假绿。
// ② 证据：第 19 轮双喂探针——同一批 180 场战报，真值喂 143/144 全绿；改喂开战副本冒充 →
//    143 误报 40 场、144 误报 25 场，且消息形态与浏览器体检一字不差。
// ③ 影响范围：血量合法性、血条同步/颜色、换位稳定、特效关联等一切"读单位当前值"的判据。
//    返回**调用时刻** battleStore 的真值：采样循环中途调用＝中期真值，GAMEOVER 调用＝终局真值，
//    故"中期溢出后被修回"这类漂移也能被抓到（终局快照做不到）。取不到则退回 UI 快照并报一次降级，
//    绝不伪造数据、绝不静默。
let _storeFallbackWarned = false;
function teamsFromStore(ctx) {
    const uiAlly = (ctx && ctx.UI && ctx.UI.allyTeam) || [];
    const uiEnemy = (ctx && ctx.UI && ctx.UI.enemyTeam) || [];
    try {
        const w = getWin();
        const store = (ctx && ctx.store) || (w && w.GlobalStore ? w.GlobalStore.get('battleStore') : null);
        const st = store && typeof store.getState === 'function' ? store.getState() : null;
        const units = st && Array.isArray(st.units) ? st.units : null;
        if (units && units.length) {
            const ally = [], enemy = [];
            for (const u of units) {
                if (!u) continue;
                if (u.camp === 'enemy') enemy.push(u);
                else if (u.camp === 'ally') ally.push(u);
                // 无 camp 的兜底：按开战副本的 uid 集合归类
                else if (uiAlly.some(x => x && x.uid === u.uid)) ally.push(u);
                else enemy.push(u);
            }
            if (ally.length || enemy.length) return { ally: ally, enemy: enemy };
        }
    } catch (e) { /* 取不到就退回 UI 快照 */ }
    if (!_storeFallbackWarned) {
        _storeFallbackWarned = true;
        recordIssue(ctx, null, '真值源降级', 'battleStore 取不到 units，引擎/UI/结算检查退回 ctx.UI 开战副本（结果仅供参，不作数）', '系统');
    }
    return { ally: uiAlly, enemy: uiEnemy };
}

function runEngineChecks(ctx) {
    const teams = teamsFromStore(ctx);
    const allUnits = teams.ally.concat(teams.enemy);
    for (const u of allUnits) {
        for (const msg of checkUnitHpValidity(u)) recordIssue(ctx, u.uid, '血量异常', msg, '引擎');
    }
}

function runUIChecks(ctx, doc) {
    const teams = teamsFromStore(ctx);
    const allUnits = teams.ally.concat(teams.enemy);

    // 血条同步：仅非 full-auto 跑。快进下引擎 1ms/步、血条 CSS transition 0.6s，
    // DOM 必然滞后一拍，采到的是中间值——时序特性非 UI bug，跑必误报
    if (ctx.autoLevel !== 'full-auto') {
        for (const unit of allUnits) {
            for (const msg of checkHpBarSync(unit, doc)) recordIssue(ctx, unit.uid, '血条同步', msg, 'UI');
        }
    }

    for (const msg of checkDeathFxRetention(allUnits, doc)) recordIssue(ctx, null, '死亡特效', msg, 'UI');
    for (const msg of checkMeleeFxState(ctx, doc, teams.ally, teams.enemy)) recordIssue(ctx, null, '攻击特效', msg, 'UI');
    for (const msg of checkBuffIcons(ctx, doc, teams.ally)) recordIssue(ctx, null, 'Buff图标', msg, 'UI');
}

// 规则体检：战报日志回归规则（GAMEOVER 时日志已完整，立即执行）
// 浏览器侧 fact 流收集（与 node 侧 rules-replay.mjs Step 0 同口径）：递归展平 battleLog 中带 factType 的条目
// （含 data.entries / entries 嵌套层），喂给规则第 7 参 facts。此前浏览器只传 6 参、facts=undefined，
// 导致 159/132/160-165 八条事实级规则在浏览器里静默降级到文案兜底通道。纯递归、无 node API，浏览器可用。

function runRuleChecks(ctx, doc) {
    const allyTeam = (ctx.UI && ctx.UI.allyTeam) || [];
    const enemyTeam = (ctx.UI && ctx.UI.enemyTeam) || [];
    const stage = detectStage(doc) || (ctx.currentStage || 0);
    // V6.14.0：旧版只比 stage（同关重开第二场就被静默 return，既不算 pass 也不算 skip ⇒ 执行数消失），
    //   现在按「代际 + 关卡」双键判重；真跳过也要留痕（记 skip 名单），不许静默。
    if (stage === lastSampledStage && battleGen === lastRuleGen) {
        for (const r of RULE_MODULES) { try { if (!ruleSkipNames.has(r.local)) { ruleSkipCount++; ruleSkipNames.add(r.local); } } catch (e) {} }
        return;
    }
    lastSampledStage = stage; lastRuleGen = battleGen;

    let battleLog = ctx._enhancedBattleLog || [];
    const wgs = getWin();
    if (battleLog.length === 0) {
        const gsLog2 = wgs && wgs.GlobalStore ? wgs.GlobalStore.get('battleLog') : null;
        if (Array.isArray(gsLog2)) battleLog = gsLog2;
    }
    // 浏览器侧事实流（与 node rules-replay Step 0 严格同口径）：喂给规则第 7 参 facts。
    // ★ 第98轮 #147 根因：player/504 把【原始 step.log】逐条 push 进 GlobalStore.battleFacts，
    //   而 battleLog 里是 prepareLogEntry 的【渲染结果】。旧版从渲染结果 collectFacts，
    //   渲染条目没有 factType/data ⇒ facts 恒空 ⇒ 235「无死亡事实」/238「声明0 vs 账本N」成片假红。
    //   现在优先读原始事实账本；老版本没有该通道时回退 battleLog，保持兼容、不放宽任何判据。
    const gsFacts = wgs && wgs.GlobalStore ? wgs.GlobalStore.get('battleFacts') : null;
    const factSource = Array.isArray(gsFacts) && gsFacts.length ? gsFacts : battleLog;
    const facts = collectFacts(factSource, []);
    // ⚠ 第 50 轮修复：本数组曾长期停在 rule99 —— 153/154/155 三条规则 import 了却从未进数组，
    //   等于浏览器侧体检**根本没跑它们**（node 侧 rules-replay 是自动扫目录，故一直没暴露），
    //   156 则连 import 都没有。加新规则必须**同时**补 import 与本数组两处（registration-check
    //   V1.1.0 起会硬卡这一条，别再只补一处）。
    const allRules = [
        B('rule70'), B('rule71'), B('rule72'), B('rule73'), B('rule74'), B('rule75'), B('rule76'), B('rule77'), B('rule78'), B('rule79'),
        B('rule80'), B('rule81'), B('rule82'), B('rule83'), B('rule84'), B('rule85'), B('rule86'), B('rule87'), B('rule88'), B('rule89'),
        B('rule90'), B('rule91'), B('rule92'), B('rule93'), B('rule94'), B('rule95'), B('rule96'), B('rule97'), B('rule98'), B('rule99'),
        B('rule100'), B('rule101'), B('rule102'), B('rule103'), B('rule104'), B('rule105'), B('rule106'), B('rule107'), B('rule108'), B('rule109'),
        B('rule110'), B('rule111'), B('rule112'), B('rule113'), B('rule114'), B('rule171'), B('rule172'), B('rule173'), B('rule115'), B('rule190'),
        B('rule191'), B('rule192'), B('rule193'), B('rule194'), B('rule195'), B('rule196'), B('rule197'), B('rule198'), B('rule202'), B('rule203'),
        B('rule204'), B('rule205'), B('rule181'), B('rule182'), B('rule183'), B('rule185'), B('rule186'), B('rule187'), B('rule199'), B('rule200'),
        B('rule230'), B('deathRights184'), B('multiAttack188'), B('rule174'), B('rule175'), B('rule178'), B('rule184'), B('rule188'), B('rule180'), B('rule227'),
        B('allyRoster175'), B('enemyStage178'), B('enemyMix180'), B('damagePrecision181'), B('damagePrecision182'), B('damagePrecision183'), B('damagePrecision184'), B('damagePrecision185'), B('damagePrecision186'), B('damagePrecision187'),
        B('damagePrecision188'), B('damagePrecision189'),
        B('rule228'), B('rule229'), B('rule231'), B('rule232'), B('rule233'), B('rule234'), B('rule235'), B('rule236'), B('rule237'), B('rule238'),
        B('rule239'), B('rule240'), B('rule241'), B('rule242'), B('rule267'), B('rule268'), B('rule269'), B('rule270'), B('rule255'), B('rule256'),
        B('rule257'), B('rule258'), B('rule265'), B('rule266'), B('rule286'), B('rule287'), B('rule288'), B('rule289'), B('rule290'), B('rule291'),
        B('rule292'), B('rule293'), B('rule299'), B('rule301'), B('rule302'), B('rule307'), B('rule308'), B('rule309'), B('rule303'), B('rule304'),
        B('rule305'), B('rule306'), B('rule259'), B('rule260'), B('rule261'), B('rule262'), B('rule263'), B('rule264'), B('rule271'), B('rule272'),
        B('rule253'), B('rule254'), B('rule273'), B('rule274'), B('rule283'), B('rule284'), B('rule285'), B('rule243'), B('rule244'), B('rule245'),
        B('rule246'), B('rule247'), B('rule248'), B('rule249'), B('rule250'), B('rule251'), B('rule252'), B('rule277'), B('rule278'), B('rule279'),
        B('rule280'), B('rule294'), B('rule319'), B('rule320'), B('rule321'), B('rule322'), B('rule323'), B('rule325'), B('rule326'), B('rule327'),
        B('rule328'), B('rule329'), B('rule311'), B('rule295'), B('rule296'), B('rule315'), B('rule316'), B('rule317'), B('rule318'),
        B('rule333'), B('rule334'), B('rule335'), B('rule336'), B('rule337'), B('rule338'), B('rule339'), B('rule340')
    ]
        .filter(fn => fn && typeof fn.test === 'function')  // V6.14.3：规则导出的是 {name,test} 对象，旧版按 typeof==='function' 过滤 ⇒ 169 条全被滤成 0
    // 规则配方裁剪：只跑目标规则（其余不参与计数/不占skip名单）；null=全部
    const rules = filterRulesByTags(allRules, RECIPE_TAGS);
    // V6.14.2：记下本场真正参与判决的规则名，报告里用它对账「谁一次判决都没给」
    lastRuleNames = rules.map(r => r.name || '?');

    // V6.14.3：规则数组空 = 规则层根本没装进来（import 全失败），必须见红，不能静默 0 执行
    console.log('[121-rule] enter all=' + allRules.length + ' rules=' + rules.length + ' modules=' + RULE_MODULES.length);
    if (rules.length === 0) {
        recordIssue(ctx, null, '规则装载', '本次规则执行数组为 0 条（RULE_MODULES ' + RULE_MODULES.length + ' 条）⇒ 规则层没装进来', '系统');
        return;
    }
    console.log('[121-rule] stage=' + stage + ' gen=' + battleGen + ' log=' + battleLog.length + ' facts=' + facts.length + ' factSrc=' + (factSource === battleLog ? 'battleLog(回退)' : 'battleFacts') + ' rules=' + rules.length);

    // 空日志防线：规则靠日志才有意义，GAMEOVER 时仍为空 = 数据链断，显式报红防假绿
    if (battleLog.length === 0) {
        if (ctx.gs === 'GAMEOVER') recordIssue(ctx, null, '规则数据源', '战报日志为空，' + rules.length + '条规则未执行（空转防假绿红线）', '系统');
        return;
    }

    for (const entry of battleLog) {
        entry._locate = locateLogEntry(battleLog, entry);
    }

    // （第 21 轮删除）原 `ctx._doc = doc;` —— 全库无任何规则读 ctx._doc，纯死赋值，已删。
    // before = 开战快照：ctx.UI.allyTeam 本就是开战 clone，语义正确，直接用
    // after  = 真值：必须走 battleStore（见 teamsFromStore 根因注释），否则 143/144 这类
    //          "靠终局值反推"的判据会成片误报
    const beforeAllies = allyTeam.map(u => ({ ...u }));
    const beforeEnemies = enemyTeam.map(u => ({ ...u }));
    const storeTeams = teamsFromStore(ctx);
    const finalAllies = storeTeams.ally;
    const finalEnemies = storeTeams.enemy;
    for (const rule of rules) {
        try {
            const result = rule.test(ctx, battleLog, beforeAllies, beforeEnemies, finalAllies, finalEnemies, facts);
            if (result && result.fail) {
                ruleFailNames.add(rule.name);
                const msgs = (result.msg || '').split(' | ');
                for (const m of msgs) if (m.trim()) recordIssue(ctx, null, m.substring(0, 30), m.trim(), '规则');
            } else if (result === 'skip') {
                ruleSkipCount++;
                ruleSkipNames.add(rule.name);
            } else if (result === 'pass') {
                rulePassCount++;
                rulePassNames.add(rule.name);
            } else if (result && typeof result === 'object') {
                // 形状防御：只有 `{ fail:false }`（可带 observe）才算真通过；
                // 返回普通字符串等非法形状一律报红，禁止静默算 pass（229/227/228 假绿的根因）
                rulePassCount++;
                rulePassNames.add(rule.name);
            } else {
                recordIssue(ctx, null, '规则返回形状非法', rule.name + ': 返回 ' + String(result).slice(0, 80)
                    + '（只认 {fail:boolean,msg} 或 "skip"，否则失败会被算成 pass）', '系统');
            }
        } catch (e) {
            recordIssue(ctx, null, '规则异常', rule.name + ': ' + (e.message || '未知错误'), '系统');
        }
    }
}

// 结算类UI检查：血条颜色/特效残留/胜利弹幕/换位稳定等，等渲染稳定后执行
function runSettleChecks(ctx, doc) {
    const teams = teamsFromStore(ctx);
    const allyTeam = teams.ally;
    const enemyTeam = teams.enemy;
    const allUnits = allyTeam.concat(enemyTeam);

    const win = getWin();
    for (const unit of allUnits) {
        for (const msg of checkHpBarColor(unit, win, doc)) recordIssue(ctx, unit.uid, '血条颜色', msg, 'UI');
    }

    for (const msg of checkFxOrphans(doc)) recordIssue(ctx, null, '特效残留', msg, 'UI');

    setTimeout(() => {
        const ctx2 = getCtx();
        const doc2 = getDoc();
        // 弹幕仅存活 3.5s（acquireFromPool 3500ms），须在存活窗口内检查；已离开GAMEOVER说明重置已清场，跳过避免误报
        if (doc2 && ctx2 && ctx2.gs === 'GAMEOVER') {
            for (const msg of checkVictoryDanmaku(doc2, allyTeam, enemyTeam)) recordIssue(ctx, null, '胜利弹幕', msg, 'UI');
        }
    }, 2000);

    checkSwapStability(ctx, doc, allyTeam, enemyTeam);

    // 终局复核只补「应死未死/赖场」；血条回落判定归采样循环独占，避免两处共享 _barPrev 造出假「残留」。
    for (const msg of checkDeathFxRetention(allUnits, doc, { skipHpBar: true })) recordIssue(ctx, null, '死亡特效', msg, 'UI');
    for (const msg of checkMeleeFxState(ctx, doc, teams.ally, teams.enemy)) recordIssue(ctx, null, '攻击特效', msg, 'UI');
    for (const msg of checkBuffIcons(ctx, doc, teams.ally)) recordIssue(ctx, null, 'Buff图标', msg, 'UI');
}

function checkSwapStability(ctx, doc, allyTeam, enemyTeam) {
    const wS = getWin();
    const battleLog = wS && wS.GlobalStore ? wS.GlobalStore.get('battleLog') : null;
    if (!Array.isArray(battleLog) || battleLog.length === 0) return;
    const allUnits = allyTeam.concat(enemyTeam);
    const swapEvents = battleLog.filter(e => e.type === 'buff-swap' || e.type === 'buff-push');
    for (const swapEvent of swapEvents) {
        const swapIndex = battleLog.indexOf(swapEvent);
        if (swapIndex === -1) continue;
        const unitA = allUnits.find(u => u.name === swapEvent._swapNameA);
        const unitB = allUnits.find(u => u.name === swapEvent._swapNameB);
        if (!unitA || !unitB) continue;
        [unitA, unitB].forEach(u => {
            if (u.alive && !getCellByUid(u.uid, doc)) {
                const loc = swapEvent._locate || '';
                recordIssue(ctx, u.uid, '换位UI丢失', u.name + '换位后格子丢失 ' + loc, 'UI');
            }
        });
        const nextAttacks = battleLog.slice(swapIndex + 1).filter(e => e.type === 'attack-group');
        if (nextAttacks.length > 0) {
            const firstAttack = nextAttacks[0];
            checkPositionAfterSwap(ctx, firstAttack, unitA, swapEvent._swapEnginePosA);
            checkPositionAfterSwap(ctx, firstAttack, unitB, swapEvent._swapEnginePosB);
        }
    }
}

function checkPositionAfterSwap(ctx, attackEntry, unit, expectedPos) {
    if (!unit || expectedPos === undefined) return;
    let actualPos = null;
    if (attackEntry.uidA === unit.uid) actualPos = attackEntry._atkPos;
    if (attackEntry.uidD === unit.uid) actualPos = attackEntry._defPos;
    if (actualPos !== null && actualPos !== undefined && actualPos !== expectedPos) {
        const loc = attackEntry._locate || '';
        recordIssue(ctx, unit.uid, '换位回弹', unit.name + '换位后位置=' + actualPos + '预期=' + expectedPos + ' ' + loc, 'UI');
    }
}

// 体检现场切片（V6.11.0）：复用游戏内 Bug 记录器的同一套入口 window.__BUG_CONTEXT__
//   （modules/303-error-capture.js 也只调它，不另写一套切片逻辑）。
//   口径：整场十人一行（名/阵营/血/上限/攻/防/位置/存活）+ 与报错点名单位的状态字段
//   + 最近 6 条战斗日志 + 最近 10 个事实类型 + 版本/配置指纹/关卡/回合/seed。
//   体积：单条约 1~2KB；切片只读，纯取证，不参与任何判定。
function buildIssueSlice(detail, unitUid, ctx, source) {
    const win = getWin();
    if (!win || typeof win.__BUG_CONTEXT__ !== 'function') return null;
    try {
        const base = win.__BUG_CONTEXT__({ targeted: true, mode: 'manual', hint: detail });
        if (!base) return null;
        // 回合号（V6.11.1）：规则在 GAMEOVER 时触发，此时 UI.round 多为 0 —— 从战斗日志末尾
        //   回溯最后一条「第N回合」分隔符，保证切片带的是本局真实回合而不是 0。只读，不改判定。
        let roundNo = base.round;
        if (!roundNo) {
            try {
                const bl = win.GlobalStore && win.GlobalStore.get('battleLog');
                for (let bi = (bl && bl.length || 0) - 1; bi >= 0; bi--) {
                    const e = bl[bi];
                    let t = '';
                    if (typeof e === 'string') t = e;
                    else if (e && Array.isArray(e.entries)) t = e.entries.map(x => (x && x.text) || '').join(' ');
                    else if (e && e.text) t = String(e.text);
                    const m = t.match(/第(\d+)回合/);
                    if (m) { roundNo = parseInt(m[1], 10); break; }
                }
            } catch (e) {}
        }
        if (!roundNo && ctx && ctx.UI && typeof ctx.UI.round === 'number') roundNo = ctx.UI.round;
        // 真值源 units（V6.11.2）：切片十人来自 UI 快照，召唤物/拒马在 10 人之外 —— 召唤物异常要在
        //   真值源里找当事单位，否则只能对着「最近动作 summonDead」猜。
        let liveUnits = [];
        try {
            const st = win.GlobalStore && win.GlobalStore.get('battleStore');
            liveUnits = (st && typeof st.getState === 'function' && st.getState().units) || [];
        } catch (e) { liveUnits = []; }
        // 召唤物段（≤6 只）：死后秒 = 距 _deathTime 的秒数，未死记 '-'
        let summons = [];
        try {
            summons = liveUnits
                .filter(u => u && (u.isSummon || u.isHorse || u.isLionCub))
                .slice(-6)
                .map(u => [
                    u.name, u.camp === 'ally' ? '明' : '六', u.hp, u.maxHp, u.pos, u.alive ? 1 : 0,
                    (u.state && u.state._deathTime) ? Math.round((Date.now() - u.state._deathTime) / 100) / 10 : '-'
                ]);
        } catch (e) { summons = []; }
        // UI 取证段（V6.11.2）：只对 UI 类异常抓被判单位自己格子的 DOM 实况 —— 判据读什么就记什么。
        //   定向顺序：recordIssue 传进来的 uid → 报错文字里点名的单位名（召唤物唯一进切片的口子）。
        let uiEv = null;
        if (source === 'UI') {
            try {
                const doc = win.document;
                // 同名多实例（雄狮×3）：优先已阵亡的、再取数组末位 —— 死亡类异常要抓的是死者那只
                const cands = liveUnits.filter(u => u && u.name && detail.indexOf(u.name) >= 0);
                const named = liveUnits.find(u => u && u.uid && u.uid === unitUid)
                    || cands.filter(u => !u.alive).slice(-1)[0]
                    || cands.slice(-1)[0];
                if (named) {
                    const cell = getCellByUid(named.uid, doc);
                    const bar = cell && cell.querySelector('.hp-bar-inner');
                    uiEv = {
                        name: named.name, uid: String(named.uid).slice(0, 14),
                        cell: !!cell,
                        bar: bar ? String(bar.style.height || '') : '-',
                        flash: cell ? (cell.getAttribute('data-flash') || '-') : '-',
                        deadMark: !!(cell && cell.querySelector('.dead-mark')),
                        opacity: cell ? String(cell.style.opacity || '-') : '-'
                    };
                }
            } catch (e) { uiEv = null; }
        }
        // 点名单位：auto 档按报错文字里的单位名自动聚焦，带出与报错相关的 state 字段（≤2 个）
        let focus = [];
        try {
            const f = win.__BUG_CONTEXT__({ targeted: true, mode: 'auto', hint: detail });
            focus = (f && f.units) || [];
        } catch (e) { focus = []; }
        let seed = null;
        try {
            const snap = win.GlobalStore && win.GlobalStore.get('snapshot');
            // 优先「阵容初始种子」（可精确复现同一局）；旧 snapshot 无 _initSeed 时回退开战刻状态。
            seed = snap ? (Number.isFinite(snap._initSeed) ? snap._initSeed : snap._rngSeed) : null;
        } catch (e) {}
        const sl = {
            ver: base.ver, cfgVer: base.cfgVer,
            stage: base.stage, round: roundNo, gs: base.gs, seed: seed,
            step: base.playStep, paused: base.paused, speed: base.speed,
            where: base.where,
            unitFields: base.unitFields || ['名字', '阵营', '血', '血上限', '攻', '防', '站位', '存活'],
            units: base.units || [],
            summons: summons,
            uiEv: uiEv,
            focus: focus,
            buffs: (base.buffs || []).slice(-8),
            acts: (base.actions || []).slice(-10),
            log: (base.log || []).slice(-6)
        };
        // 硬上限 2KB（逐级降级：先砍日志尾部 → 再砍动作列表 → 只留点名单位的第一个 → 全砍 → 截断）
        let txt = formatIssueSlice(sl);
        while (txt.length > 2048 && sl.log.length > 2) { sl.log.shift(); txt = formatIssueSlice(sl); }
        while (txt.length > 2048 && sl.acts.length > 4) { sl.acts.shift(); txt = formatIssueSlice(sl); }
        while (txt.length > 2048 && sl.summons.length > 3) { sl.summons.shift(); txt = formatIssueSlice(sl); }
        while (txt.length > 2048 && sl.focus.length > 1) { sl.focus.pop(); txt = formatIssueSlice(sl); }
        if (txt.length > 2048) { sl.focus = []; txt = formatIssueSlice(sl); }
        if (txt.length > 2048) { sl.log = []; sl.acts = []; txt = formatIssueSlice(sl); }
        if (txt.length > 2048) { sl.units = sl.units.slice(0, 5); txt = formatIssueSlice(sl); }
        return sl;
    } catch (e) { return null; }
}

function formatIssueSlice(s) {
    if (!s) return '';
    const lines = [];
    lines.push('【切片】ver=' + (s.ver || '?') + ' cfg=' + (s.cfgVer || '?') +
        ' 关' + (s.stage != null ? s.stage : '?') + ' 回合' + (s.round != null ? s.round : '?') +
        ' gs=' + (s.gs != null ? s.gs : '?') + ' seed=' + (s.seed != null ? s.seed : '?') +
        ' 步=' + (s.step != null ? s.step : '?') +
        (s.paused ? ' 暂停中' : '') + (s.speed != null ? ' 速' + s.speed : ''));
    if (s.units && s.units.length) {
        lines.push('  十人（' + (s.unitFields || []).join('/') + '）:');
        for (const u of s.units) lines.push('    ' + (Array.isArray(u) ? u.join('/') : JSON.stringify(u)));
    }
    if (s.summons && s.summons.length) {
        lines.push('  召唤物（名/阵营/血/上限/站位/存活/死后秒）:');
        for (const u of s.summons) lines.push('    ' + u.join('/'));
    }
    if (s.uiEv) {
        lines.push('  UI取证: ' + s.uiEv.name + ' cell=' + (s.uiEv.cell ? '有' : '无')
            + ' bar=' + s.uiEv.bar + ' flash=' + s.uiEv.flash
            + ' 死亡标记=' + (s.uiEv.deadMark ? '有' : '无') + ' opacity=' + s.uiEv.opacity);
    }
    if (s.buffs && s.buffs.length) {
        lines.push('  活跃Buff: ' + s.buffs.map(b => (b && b.name ? b.name : (b && b.key))
            + '(' + (b && b.remaining != null ? b.remaining : '?') + ')').join(' '));
    }
    if (s.focus && s.focus.length) {
        lines.push('  点名单位:');
        for (const u of s.focus) lines.push('    ' + JSON.stringify(u));
    }
    if (s.acts && s.acts.length) lines.push('  最近动作: ' + s.acts.join(' → '));
    if (s.log && s.log.length) {
        lines.push('  最近日志:');
        for (const l of s.log) lines.push('    ' + String(l).replace(/\s+/g, ' ').slice(0, 120));
    }
    return lines.join('\n');
}

function recordIssue(ctx, unitUid, type, detail, source, immediate) {
    const key = (unitUid || 'global') + '|' + type + '|' + detail.substring(0, 60);
    if (issueKeys.has(key)) return;
    // UI 类异常先进入待确认状态，需连续采样命中才正式上报，避免渲染时序/状态机切换导致的瞬时误报
    // immediate=true：事件驱动的一次性上报（如点击 btnSettle 后确认），事件本身即确认，跳过去抖
    if (source === 'UI' && !immediate) {
        const n = (pendingIssueCounts[key] || 0) + 1;
        pendingIssueCounts[key] = n;
        if (n < UI_CONFIRM_TIMES) return;
        delete pendingIssueCounts[key];
    }
    issueKeys.add(key);
    const stage = detectStage(getDoc()) || (ctx ? ctx.currentStage : 0) || 0;
    detectedIssues.push({ stage, type, detail, source, timestamp: new Date().toLocaleTimeString(), slice: buildIssueSlice(detail, unitUid, ctx, source) });
    updateReport();
    updateStatusLine();
}

// ==================== 全局运行时错误捕获（漏 import / 未定义符号类） ====================
// 背景 2026-10-18：V7.0.0 拆文件期连续出现未捕获 ReferenceError（render/32 isUnitBenefitedByBuff、
//   player/42 createRoundStepper），根因都是「搬移后漏 import / re-export 不产生本地绑定」——
//   这类错静态查不出来（仓库无 eslint，node --check 只查语法），只在运行时炸且会中断战斗流程。
//   故在体检侧挂全局监听：未捕获错误当场进报告，不必再靠肉眼看控制台。
//   同一错误按 recordIssue 的 key（global|类型|详情前 60 字）去重，反复触发只记一条。
//   source 传 '系统' 而非 'UI'：错误事件本身即确认，跳过去抖，避免真崩溃被"等三次采样"吃掉。
let _errHookedWin = null;
function hookRuntimeErrors(win) {
    if (!win || win === _errHookedWin) return;
    _errHookedWin = win;
    try {
        win.addEventListener('error', (ev) => {
            // 资源加载失败（img/script 404）没有 message，不算代码错误，跳过
            const msg = ev && (ev.message || (ev.error && ev.error.message));
            if (!msg) return;
            let where = '';
            try {
                if (ev.filename) where = ' @ ' + String(ev.filename).split('/').pop() + (ev.lineno ? ':' + ev.lineno : '');
            } catch (e) {}
            recordIssue(getCtx(), null, '运行时错误', msg + where, '系统');
        });
        win.addEventListener('unhandledrejection', (ev) => {
            const r = ev && ev.reason;
            if (!r) return;
            recordIssue(getCtx(), null, '未处理异步错误', String(r.message || r), '系统');
        });
    } catch (e) {}
}

// 静态体检报告渲染
// V6.13.0：静态报告渲染已迁至 tests/9180static-entry.js（renderStaticReport），此处不再留第二份实现。

function updateStatusLine() {
    if (!statusLine) return;
    if (!monitorActive) { statusLine.textContent = '监控已停止'; return; }
    if (isPaused) { statusLine.textContent = '监控已暂停'; return; }
    statusLine.textContent = `监控运行中 | 异常:${detectedIssues.length}项 | 规则:✅${rulePassCount} ⏭️${ruleSkipCount}`;
}

function updateReport() {
    if (!reportArea) return;
    const backBtn = document.getElementById('btnBackToGame');
    if (backBtn) backBtn.remove();
    reportArea.innerHTML = '';
    // 报告元数据：何时跑的 / 从第几关开始 / 跑了哪些关 / 异常总数（便于区分不同批次报告，避免拿旧报告当新结果）
    try {
        const runTime = runStartedAt ? new Date(runStartedAt).toLocaleString('zh-CN') : '—';
        const stages = [...stagesRun].sort((a, b) => a - b).join('、') || '—';
        const metaDiv = document.createElement('div');
        metaDiv.style.cssText = 'color:#9c8cff;font-size:11px;padding:6px 8px;border:1px solid #9c8cff;border-radius:6px;margin-bottom:8px;background:rgba(156,140,255,0.08);';
        const _hexLabel = (hexModeResolved === 'dual') ? '双海克斯' : '单海克斯';
        // V6.13.0：把「没触发」显形出来。旧版只报异常数，规则大面积 skip 时看起来像「代码没问题」，
        //   用户实测动态跑 2-7 关只报 1 个问题、却能从日志里看出十几处不对 ⇒ 报告口径把覆盖缺口藏了。
        const _executed = rulePassCount + ruleSkipCount;
        const _skipRate = _executed ? Math.round(ruleSkipCount / _executed * 100) : 100;
        const _coverNote = (_executed < RULE_MODULES.length || _skipRate >= 50)
            ? ' ｜ ⚠ 覆盖不足：在册 ' + RULE_MODULES.length + ' 条，实际执行 ' + _executed
              + ' 条，其中 ' + ruleSkipCount + ' 条未触发（' + _skipRate + '%）⇒ 本次结论不代表没有问题'
            : ' ｜ 覆盖：执行 ' + _executed + ' 条 / 未触发 ' + ruleSkipCount + ' 条（' + _skipRate + '%）';
        metaDiv.textContent = '🕒 体检时间：' + runTime + ' ｜ 模式：' + _hexLabel + ' ｜ 起始关：第' + autoStartStage + '关 ｜ 已跑关卡：第' + stages + '关 ｜ 异常 ' + detectedIssues.length + ' 项' + _coverNote;
        reportArea.appendChild(metaDiv);
    } catch (e) {}
    // 操作按钮紧跟体检头（用户 2026-11-24 拍板）：返回游戏 + 复制报告并排一行，放正文之前
    if (backBtn) backBtn.style.display = 'inline-block';
    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:8px;align-items:center;margin-top:8px;margin-bottom:8px;';
    if (backBtn) btnRow.appendChild(backBtn);
    const copyBtn = document.createElement('button');
    copyBtn.className = 'copy-btn';
    copyBtn.style.cssText = 'padding:8px 16px;background:#3a3a6e;border:1px solid #555;border-radius:6px;color:#ccc;font-size:11px;cursor:pointer;';
    copyBtn.textContent = '📋 复制报告';
    btnRow.appendChild(copyBtn);
    reportArea.appendChild(btnRow);
    const order = { '手动': 0, '规则': 1, '引擎': 2, 'UI': 3 };
    const sorted = [...detectedIssues].sort((a, b) => {
        const oa = order[a.source] ?? 99;
        const ob = order[b.source] ?? 99;
        if (oa !== ob) return oa - ob;
        return (a.timestamp || '').localeCompare(b.timestamp || '');
    });
    const grouped = {};
    for (const iss of sorted) {
        const g = `关卡${iss.stage} - ${iss.source} - ${iss.type}`;
        if (!grouped[g]) grouped[g] = [];
        grouped[g].push(iss);
    }
    for (const [g, items] of Object.entries(grouped)) {
        const groupDiv = document.createElement('div');
        groupDiv.dataset.group = g;
        groupDiv.style.cssText = 'color:#ff9800;font-weight:bold;margin-top:8px;';
        groupDiv.textContent = g + ' (' + items.length + '项)';
        reportArea.appendChild(groupDiv);
        for (const iss of items) {
            const issueDiv = document.createElement('div');
            issueDiv.style.cssText = 'color:#f44336;margin-left:10px;';
            issueDiv.innerHTML = `  ❌ ${iss.detail.replace(/\n/g, '<br>')}`;
            reportArea.appendChild(issueDiv);
            const timeDiv = document.createElement('div');
            timeDiv.style.cssText = 'color:#888;font-size:10px;margin-left:24px;';
            timeDiv.textContent = `     ⮑ ${iss.timestamp}`;
            reportArea.appendChild(timeDiv);
            if (iss.slice) {
                const det = document.createElement('details');
                det.style.cssText = 'margin-left:24px;margin-bottom:4px;';
                const sum = document.createElement('summary');
                sum.style.cssText = 'color:#9c8cff;font-size:10px;cursor:pointer;';
                sum.textContent = '切片（关' + iss.slice.stage + ' 回合' + iss.slice.round + ' seed=' + iss.slice.seed + '）';
                det.appendChild(sum);
                const pre = document.createElement('pre');
                pre.style.cssText = 'color:#bbb;font-size:10px;white-space:pre-wrap;margin:4px 0 0 0;padding:6px;border-left:2px solid #9c8cff;background:rgba(156,140,255,0.05);';
                pre.textContent = formatIssueSlice(iss.slice);
                det.appendChild(pre);
                reportArea.appendChild(det);
            }
        }
    }
    // V6.14.2：真空白名单——本场参与判决的规则里，既没 pass、没 skip、也没 fail 的
    const neverRun = lastRuleNames.filter(n => !rulePassNames.has(n) && !ruleSkipNames.has(n) && !ruleFailNames.has(n));
    if (neverRun.length > 0) {
        const neverDiv = document.createElement('div');
        neverDiv.style.cssText = 'color:#ff5252;font-size:11px;margin-top:8px;padding:6px 8px;border:1px solid #ff5252;border-radius:6px;';
        neverDiv.textContent = '❓ 一次判决都没给出的规则 ' + neverRun.length + ' 条（既没验过也没报跳过，属真空转）：' + neverRun.join('、');
        reportArea.appendChild(neverDiv);
    }
    // 未覆盖规则名单：skip 不静默。列在这里提醒本轮阵容/事件没触发对应检查，不代表通过
    if (ruleSkipNames.size > 0) {
        const skipDiv = document.createElement('div');
        skipDiv.style.cssText = 'color:#888;font-size:11px;margin-top:8px;padding:6px 8px;border:1px dashed #555;border-radius:6px;';
        skipDiv.textContent = '⏭️ 未覆盖规则' + ruleSkipNames.size + '条（当轮阵容/事件未触发，不代表通过）：' + [...ruleSkipNames].join('、');
        reportArea.appendChild(skipDiv);
    }
    // 规则配方说明：本次只跑的目标规则场景（消除"哪些规则没跑"的困惑）
    if (recipeNote) {
        const recipeDiv = document.createElement('div');
        recipeDiv.style.cssText = 'color:#4caf50;font-size:11px;margin-top:8px;padding:6px 8px;border:1px dashed #4caf50;border-radius:6px;';
        recipeDiv.textContent = '🎯 ' + recipeNote;
        reportArea.appendChild(recipeDiv);
    }
    copyBtn.onclick = () => {
        let text = '';
        const runTime = runStartedAt ? new Date(runStartedAt).toLocaleString('zh-CN') : '—';
        const stages = [...stagesRun].sort((a, b) => a - b).join('、') || '—';
        const _ex = rulePassCount + ruleSkipCount;
        const _rate = _ex ? Math.round(ruleSkipCount / _ex * 100) : 100;
        const _cover = (_ex < RULE_MODULES.length || _rate >= 50)
            ? ' ｜ ⚠ 覆盖不足：在册 ' + RULE_MODULES.length + ' 条，实际执行 ' + _ex + ' 条，其中 ' + ruleSkipCount + ' 条未触发（' + _rate + '%）⇒ 本次结论不代表没有问题'
            : ' ｜ 覆盖：在册 ' + RULE_MODULES.length + ' 条，执行 ' + _ex + ' 条 / 未触发 ' + ruleSkipCount + ' 条（' + _rate + '%）';
        text += '【体检报告】时间：' + runTime + ' ｜ 起始关：第' + autoStartStage + '关 ｜ 已跑关卡：第' + stages + '关 ｜ 异常 ' + sorted.length + ' 项' + _cover + '\n\n';
        for (const iss of sorted) {
            text += `关卡${iss.stage} - ${iss.source} - ${iss.type}\n  ❌ ${iss.detail.replace(/<br>/g, '\n  ')}\n`;
            if (iss.slice) text += formatIssueSlice(iss.slice) + '\n';
            text += '\n';
        }
        const _neverRun = lastRuleNames.filter(n => !rulePassNames.has(n) && !ruleSkipNames.has(n) && !ruleFailNames.has(n));
        if (_neverRun.length > 0) {
            text += '❓ 一次判决都没给出的规则 ' + _neverRun.length + ' 条（既没验过也没报跳过，属真空转）：' + _neverRun.join('、') + '\n\n';
        }
        if (ruleSkipNames.size > 0) {
            text += '⏭️ 未覆盖规则 ' + ruleSkipNames.size + ' 条（当轮阵容/事件未触发，不代表通过）：' + [...ruleSkipNames].join('、') + '\n\n';
        }
        navigator.clipboard.writeText(text).then(() => {
            copyBtn.textContent = '✅ 已复制';
            setTimeout(() => { copyBtn.textContent = '📋 复制报告'; }, 1500);
        });
    };
    reportArea.scrollTop = reportArea.scrollHeight;
}

// 自动模式：进度更新
function updateAutoProgress(stage) {
    const elapsed = (Date.now() - autoStartedAt) / 1000;
    try {
        const progress = { stage, maxStageSeen, target: autoStageTarget, elapsed: Math.round(elapsed), budget: Math.round(autoBudgetMs / 1000), flag: maxStageSeen >= autoStageTarget ? '✓目标达成' : '→推进中' };
        window.__healthProgress = progress;
        statusLine.textContent = `自动模式 | 关${stage}/${autoStageTarget} | ${Math.round(elapsed)}s`;
    } catch (e) {}
}

// 自动模式：最终报告
function finalizeAutoReport(ctx, doc, reason) {
    if (autoDone) return;
    autoDone = true;
    const elapsed = (Date.now() - autoStartedAt) / 1000;
    try {
        // fact 契约红字收进报告（2026-10-07）：与 detectedIssues 同级暴露 + 计入异常数，
        // 体检报告不再只看规则/状态，缺字段（infra/58 契约）也当场见红
        const contractList = [...factContractWarns.entries()].map(([k, n]) => ({ key: k, count: n }));
        if (contractList.length > 0) {
            for (const c of contractList) {
                detectedIssues.push({ stage: '-', type: 'fact契约', detail: `缺字段 ${c.key} ×${c.count}（infra/58 FACT_SPECS）`, source: '系统', timestamp: new Date().toLocaleTimeString() });
            }
        }
        // sliceText：无头/导出档也带现场切片（V6.11.1）。此前 export 映射把 slice 丢掉，
        //   tools/health_auto_check.py 读到的 JSON 只有结论文字，无法复盘；文本已按 2KB 硬上限裁剪。
        // ★ V6.14.0 体检有效性红线（用户实测：跑 240s 得到「异常0项、规则✅0」，报告还是绿✅）
        //   规则0执行 = 规则层根本没验，绝不能算「没问题」。这条不依赖任何规则实现，保证每次点体检都有交代。
        const _executedN = rulePassCount + ruleSkipCount;
        if (_executedN === 0) {
            detectedIssues.push({
                stage: '-', type: '体检有效性',
                detail: '本轮 0 条规则被执行（在册 ' + RULE_MODULES.length + ' 条）⇒ 规则层等于没验，这份报告不能代表「没问题」',
                source: '系统', timestamp: new Date().toLocaleTimeString()
            });
        }
        // V6.14.5：一关都没开 = 页面/开战失败，旧版仍会给出「异常 0」的绿报告
        if (maxStageSeen === 0) {
            detectedIssues.push({
                stage: '-', type: '体检有效性',
                detail: '跑到结束一关都没开（页面未就绪或开战失败）⇒ 本轮无效，不是通过',
                source: '系统', timestamp: new Date().toLocaleTimeString()
            });
        }
        // V6.14.2：三条判决路径（pass/skip/fail）都没走到的规则 = 真空转，必须见红，别用「0 异常」盖过去
        const _neverRun = lastRuleNames.filter(n => !rulePassNames.has(n) && !ruleSkipNames.has(n) && !ruleFailNames.has(n));
        if (_neverRun.length > 0) {
            detectedIssues.push({
                stage: '-', type: '规则真空转',
                detail: '本场 ' + _neverRun.length + ' 条规则一次判决都没给出（pass/skip/fail 全无）：' + _neverRun.join('、'),
                source: '系统', timestamp: new Date().toLocaleTimeString()
            });
        }
        const finalIssues = detectedIssues.map(i => ({
            stage: i.stage, type: i.type, detail: i.detail, source: i.source,
            sliceText: i.slice ? formatIssueSlice(i.slice) : undefined
        }));
        const report = {
            status: 'completed',
            reason: reason,
            elapsed: Math.round(elapsed),
            maxStageSeen: maxStageSeen,
            targetStage: autoStageTarget,
            issues: finalIssues,
            issueCount: finalIssues.length,
            rulePass: rulePassCount,
            ruleSkip: ruleSkipCount,
            rulePassNames: [...rulePassNames],
            ruleSkippedNames: [...ruleSkipNames],
            ruleFailNames: [...ruleFailNames],
            ruleNeverRunNames: _neverRun,
            // V6.13.0：机器可读的覆盖口径，供 health_auto_check.py 与后续守门判断「是不是没覆盖到」。
            coverage: {
                registered: RULE_MODULES.length,
                missing: MISSING_RULE_MODULES.length,
                executed: rulePassCount + ruleSkipCount,
                pass: rulePassCount,
                skip: ruleSkipCount,
                skipRate: (rulePassCount + ruleSkipCount) ? Math.round(ruleSkipCount / (rulePassCount + ruleSkipCount) * 100) : 100,
                neverRun: _neverRun.length,
                issues: finalIssues.length,
                verdict: ((rulePassCount + ruleSkipCount) < RULE_MODULES.length
                    || (rulePassCount + ruleSkipCount) === 0
                    || ruleSkipCount / Math.max(1, rulePassCount + ruleSkipCount) >= 0.5)
                    ? 'COVERAGE_GAP' : 'OK'
            },
            factContractWarns: contractList
        };
        window.__healthResult = report;
        // ★ V6.14.0：横幅颜色/措辞跟着「有效性」走，不再无脑绿✅（执行0条或覆盖不足 = 本次结论无效）
        const _invalid = (_executedN === 0) || report.coverage.verdict === 'COVERAGE_GAP';
        statusLine.textContent = `自动模式 ${_invalid ? '⚠️未覆盖' : '✅'} | ${Math.round(elapsed)}s | 异常${finalIssues.length}项 | 规则✅${rulePassCount} ⏭️${ruleSkipCount}`;
        console.log('===== [AUTO-HEALTH-DONE] =====');
        console.log(JSON.stringify(report, null, 2));
        console.log('===== [AUTO-HEALTH-END] =====');
        // 页面级傻瓜展示：切到报告视图 + 顶部完成横幅
        try {
            const rep = document.getElementById('reportArea');
            const gameA = document.getElementById('gameArea');
            if (gameA) gameA.classList.remove('active');
            if (rep) rep.classList.add('active');
            const banner = document.createElement('div');
            banner.style.cssText = _invalid
                ? 'color:#ff9800;font-weight:bold;padding:10px 12px;border:1px solid #ff9800;border-radius:8px;margin-bottom:10px;background:rgba(255,152,0,0.10);'
                : 'color:#4caf50;font-weight:bold;padding:10px 12px;border:1px solid #4caf50;border-radius:8px;margin-bottom:10px;background:rgba(76,175,80,0.08);';
            banner.textContent = _invalid
                ? `⚠️ 自动体检跑完，但结论无效（${reason}）| 耗时 ${Math.round(elapsed)}s | 目标关${autoStageTarget} 到达${maxStageSeen} | 异常 ${finalIssues.length} 项 | 规则 ✅${rulePassCount} ⏭️${ruleSkipCount}（执行 ${_executedN}/在册 ${RULE_MODULES.length}）`
                : `✅ 自动体检完成（${reason}）| 耗时 ${Math.round(elapsed)}s | 目标关${autoStageTarget} 到达${maxStageSeen} | 异常 ${finalIssues.length} 项 | 规则 ✅${rulePassCount} ⏭️${ruleSkipCount}`;
            rep.prepend(banner);
        } catch (e) {}
    } catch (e) {
        window.__healthResult = { status: 'error', reason: 'finalize-fail', error: String(e) };
    }
}