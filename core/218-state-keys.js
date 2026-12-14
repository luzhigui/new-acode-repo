// core/218-state-keys.js — 单位状态字段 schema 定义与标签化（受控/免控/不可选/待死）
// V2.11.3 | 2026-11-19 补登记 _butterflyEverAttached（小昭·姊「本局曾附身」，modules/322 写、core/210 读）：
//           322 新增时漏登记 ⇒ Unit.clone 的 assertStateFullyRegistered 抛错，带小昭·姊的对局
//           （主游戏 + 816/808/809/811/812 全部跑批）在第 2 轮 stepper clone 时全炸。
// V2.11.4 | 2026-11-20 | 补登记 _zhiQuNote（341 写入/204·210·217 读取后清，漏登记 ⇒ Unit.clone 撞 assertStateFullyRegistered）
// V2.11.5 | 2026-11-22 补登记 _sanDuHotBlood(三渡阵位热血奋战旗)
// V2.11.7 | 2026-12-03 补登记 _stolenFanYaoActive（空智偷学范遥残留登记旗，828门禁逮）
// V2.11.6 | 2026-11-22 补登记 _bagWarned(布袋袋满一回合只报一次)、_stolenTypes(空智偷学防重复 install)
// V2.11.7 | 2026-11-22 补登记 342 三渡写而未登的三个字段：_doubleStrikeRolled（渡劫每回合只掷一次连击骰）、
//           _sanDuFortify（2 号位严阵以待旗）、_sanDuLiuYun（渡难流云身法已授予）。
//           漏登记 ⇒ Unit.clone 撞 assertStateFullyRegistered，第2关/第6关带三渡的对局全炸（弱精英 unitAB 复现）。
// V2.11.8 | 2026-11-22 补登记 _blazeCharged（炎魔狮王本回合已轮到/蓄力，342 收尾炎爆判据）
// V2.11.9 | 2026-11-22 补登记 _sanDuDoubleStrike（渡劫概率连击常驻旗，342 写 / render/403 读，补格子 ⚡）
// V2.12.0 | 2026-11-23 补登记 _wuChiDodgeBonus / _wuChiHitBonus（武痴顿悟闪避/命中累计，341 写，221/203 读）
// V2.12.1 | 2026-11-24 补登记 342 三渡漏登的三个字段：_kuchanHealed（8 号位枯禅每回合只回一次）、
//           _sanDuHotBlood（三渡热血层数，342 写）。
//           已用全仓扫描（\.state\._ 提取 vs 本文件 schema）核对 169 个字段，本次补完后无遗漏。
// V2.12.2 | 2026-11-24 补登记 _noRestMark（魔化谢逊：格子不显示 😴 休息标记，342 写 / render 读）。
// V2.13.0 | 2026-11-24 状态字段漏登记不再整批炸（老板要求「彻底限制死」）：
//   BATTLE_STATE_SCHEMA 去 freeze + BATTLE_STATE_KEYS 可变；assertStateFullyRegistered 遇到未登记字段
//   按运行时值自动推断类型（布尔/数字/字符串/数组/普通对象）补登记并只 warn 一次；Map/Set/函数/类实例才抛错。
//   配套门禁：tools/8028-verify-registry.mjs 新增源码扫描（.state._xxx 必须在 218 出现），漏登记提交前即红。
// V2.13.3 | 2026-11-29 显式补登记 6 个漏登字段（范遥 _lurking/_fanYaoRevealed/_fanYaoFeudCount、
//   胡青牛 _huQingNiuField/_huQingNiuAnnounced、小昭·姊 _timedShieldQueue），运行时自动登记 warn 归零。
// V2.13.4 | 2026-11-29 删死代码 getNextAvailableUnit；属性写入守卫改顶层 _allowStatWrite（enumerable 修正）
// V2.13.5 | 2026-11-30 删除遗留字段 _allowDirectStatWrite/_statGuardWarned（新守卫走顶层 _allowStatWrite）
// V2.13.6 | 2026-11-30 删 2 个孤儿字段 + 三渡 atk 放行
// V2.13.7 | 2026-11-30 删 _bloodthirstStriked（韦一笑嗜血改为 _permanentBuffs 口径）
// V2.13.8 | 2026-11-30 全部状态字段行尾补分类标注 [STATE]/[FLAG]/[COEF]/[AUX]（体检 331 强制加标）
// V2.13.9 | 2026-11-30 空性·少林龙爪手擒拿冷却 _clawCd（临时）
// V2.13.10 | 2026-11-30 空性改「以武会友」，擒拿方案作废，删 _clawCd
// V2.13.11 | 2026-11-30 补登记空闻业火九重/二十重旗标 _kwLv9 / _kwLv20
// V2.13.13 | 2026-12-04 补登记成昆专属「召唤谢逊」反噬三字段：_xieXunBetrayRounds / _xieXunBetraySummonUid / _xieXunBetrayHpSnapshot
// V2.13.17 | 2026-12-08 同门同心互惠：补登记 _sectBondAllyGiven（同门精英领过 +3/+3/+30 的标记）
// V2.13.15 | 2026-12-07 补登记 M97 弟子「同门同心」两字段：_sectBondApplied（开局结算锁定旗）/ _sectBondStacks（加成层数）
// V2.13.14 | 2026-12-05 补登记 _woodShareFor（木桩代受：modules/340 写被替队友名，core/212 消费后清空）
// V2.13.16 | 2026-12-08 宋青书舔狗形态：周芷若登场自动转换 + 性奋反转/命中+3攻/护主反击
// V2.13.19 | 2026-12-09 补登记 _bagged（布袋装袋中：325 写，core/203 前排/遮挡判定读——袋中人不再挡身后单位）
// V2.13.20 | 2026-12-13 回合级补登记 _counterBySource（反击上限：每回合对同一施法者最多 2 次，313/328 写）
export const VER = 'core/218-state-keys.js V2.13.20';

/** 字段类型：决定 clone 时的拷贝方式 */
export const STATE_FIELD_TYPES = Object.freeze({
    BOOLEAN: 'boolean',
    NUMBER: 'number',
    STRING: 'string',
    ARRAY: 'array',
    OBJECT: 'object',
});

/**
 * 状态语义标签：把一个字段「意味着什么」与「字段叫什么」解耦。
 *   schema 条目上的 `tags: [...]` 声明该字段为真值时具备哪些语义，
 *   读取侧一律用 hasStateTag()/isControlled() 询问语义，不直接点字段名。
 *
 * 只对 BOOLEAN 字段成立（真值为真即命中）。数值/字符串/对象字段需要谓词时，
 *   用条目的 `tagWhen: (value) => boolean` 登记，读取侧口径不变。
 */
export const STATE_TAGS = Object.freeze({
    /** 控制中：本轮不能行动（被眩晕/冰冻/定身…）。加新控制状态只需打这个标签 */
    CC: 'cc',
    /** 免控：所有 CC 类施加对它无效（寒离飒常驻） */
    CC_IMMUNE: 'ccImmune',
    /** 不可被选中：不进打人门禁 canBeTargeted / 受益池 getBenefitTargets */
    UNTARGETABLE: 'untargetable',
    /** 待死：血量已归零、等 resolveDeaths 统一结算，期间不算活体也不可行动 */
    PENDING_DEATH: 'pendingDeath',
});

/**
 * 语义分类（仅文档约定，本文件不按此物理分区）：
 *   [STATE] 战斗状态 —— 直接影响下一帧判定（眩晕/飞天/护盾/毒/免疫/形态/蓄力相位）
 *   [FLAG]  计数标记 —— 只记账，不直接参与判定（_doubleStriked / _trig_* / _xxxDone 这类「是否触发过」）
 *   [COEF]  词条系数 —— 参与属性计算（_base* / _hpDmgRatio / _lastStandTakenMul 等）
 *   [AUX]   辅助数据 —— 归属、显示名、队列、缓存（_lionOwnerUid / _displayName / _timedShieldQueue）
 * 新增字段请在行尾注释里标注属于哪一类，并确认 scope（回合级 / 整场级 / 创建期）。
 * 分类明细与用途一览见 文件汇总20260730/12 协议与准则/14 架构口径。
 */
// 回合级状态：回合开始统一重置为 default
export const ROUND_STATE_SCHEMA = Object.freeze({
    _acted:                  { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 杨逍·左使令牌（2026-12-06）：本回合剩余额外行动配额（未行动队友收到令牌 +1）
    _extraActions:           { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 宋青书·苦练成痴（2026-12-09）：本回合待结算的练功代价（真消耗额外行动、第二击前才扣血）
    _songTrainCost:          { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [FLAG]
    // 宗维侠·起势（2026-12-09）：本回合已生效次数（三档共用，每回合重置，modules/348 写）
    _qiShiCount:             { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [FLAG]
    // 何太冲·两仪同心（2026-12-07）：本回合已被两仪联动带动过，独立于 _linkTriggered
    _liangYiLinkTriggered:   { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 反伤弟子：本轮「反伤抑疗已递减」标记，防多个反伤弟子各减一遍（回合级，回合开头 reset）
    _reflectJinMaiTicked:    { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _stunned:                { type: STATE_FIELD_TYPES.BOOLEAN, default: false, tags: [STATE_TAGS.CC] },   // [FLAG]
    _resting:                { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _blocked:                { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _xingFenActive:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _isLinkAttack:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 被动出手原因：core/10 额外攻击执行期写入（counterAttack/followAttack/lionFollow/xuanmingLink/chaseAttack…），
    //   core/12 快照进 attack fact，render 层出【反击】等徽章与头顶飘字；结束即清。
    //   ⚠️ 已被 modules/27 当判定条件消费（鹰王威压/老当益壮仅在 _linkReason==='counterAttack' 时触发），不再是纯展示
    _linkReason:             { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    _spiderTriggeredThisRound: { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _spiderFlying:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _fortifyThisRound:       { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _xiaoZhaoDoubleStriked:  { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _linkTriggered:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 胖远桥·正义国字脸：被嘲讽者本回合后续只能打胖远桥（回合级，回合开始自动清）
    _tauntedByPang:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 流云身法：团队版每回合随机有一人无法享受闪避加成（>1人时生效）
    _cloudBodySkip:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 韦一笑·青翼追魂（2026-11-13）：闪避追击每回合限 1 次；回合级字段，每回合 resetStateFields 自然清零
    _weiExclusiveFiredThisRound: { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 杨逍·先机免行动力（modules/327）：本次出手后 30% 概率不消耗行动力。
    //   出手掷中置真 → 行动完 ON_UNIT_ACTED 消费置假；正常闭环在同一出手周期内。
    //   登记为回合级：即使异常（后续监听抛错导致消费没走到）残留 true，回合开始也自动清零，
    //   不会把「上回合的免费出手」带到下回合误判。
    _xianJiFreePending:      { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 反击上限计数（modules/313 灭绝 / modules/328 殷天正 写）：{ 施法者uid: 本回合已反击次数 }，
    //   每回合开始随本 schema 一起清空；上限 2 次/回合/同一施法者。
    //   default 取 null（与本文件所有 OBJECT 条目同写法；schema.default 由 createInitialState/resetStateFields
    //   直接赋值，写函数会被当成函数对象落地并被全场共享），使用时模块侧按 `state._counterBySource || {}` 现建。
    _counterBySource:        { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [FLAG]
});

// 整场状态：跨回合持续，不重置
// V2.13.0 去掉 Object.freeze：允许运行时自动补登记未声明字段（见 assertStateFullyRegistered），
//   机制写完 state._xxx 忘了改本文件也不会再整批炸；拷贝语义按运行时值的形态推断。
export const BATTLE_STATE_SCHEMA = {
    // 谢逊幼狮归属（多实例化）：召唤时写召唤者 uid，成长/振奋/随动按此认主——整场级，跨回合克隆保留
    // scope:'create' = 创建期字段（跨局复用时保留，不归零）
    _lionOwnerUid:           { type: STATE_FIELD_TYPES.STRING,  default: null, scope: 'create' },   // [STATE]
    // 杨逍·左使令牌（2026-12-06）：未分配令牌数（跨回合累计，无 buff 时回合开始清零）
    _tokenCount:             { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 杨逍·左使令牌（2026-12-06）：拖拽窗口回写目标 uid（用完即删）
    _tokenTargetUid:         { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    _isDead:                 { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _phantomTarget:          { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 显示名覆盖（圆真现原形→成昆）：内部 name 仍按机制声明克隆用，渲染层只读这一层
    _displayName:            { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    _xuanmingPoison:         { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    _kuaiLeStack:            { type: STATE_FIELD_TYPES.ARRAY,   default: [] },   // [STATE]
    _xingFenPenaltyCount:    { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _kuLianActive:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _masteredRoles:          { type: STATE_FIELD_TYPES.ARRAY,   default: [] },   // [STATE]
    // 小昭·妹蛛变：各职业被抽中的累计次数（modules/302 动态排除候选池用——
    //   与抽得最少的职业相差 ≥4 次的职业不再进池，抽中后 +1）
    _roleCounts:             { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    _permanentBuffs:         { type: STATE_FIELD_TYPES.ARRAY,   default: [] },   // [STATE]
    // 妹永久carry死亡计数桶 {cur,r1,r2}（modules/27 计数钩子累 cur、回合初蛛变滚动；层数=1+2×r1+r2）
    _xiaoCarryDeaths:        { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 妹永久圣火令每回合行列表 {cols,rows}（回合初蛛变掷骰，core/14 按妹落位命中判攻防加成）
    _xiaoHolyFlame:          { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 殷天正·老当益壮：反击命中累计的反击概率成长（本局累计，叠加在鹰爪功基础概率上）
    _counterProbBonus:       { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [COEF]
    // 唐文亮·七伤拳计数（整场）：战报行「伤己 x/7」7 档一循环；重做后改为「每次出手」计数
    //   （AFTER_SELECT_TARGET 递增，命中/闪避都计），满 7 触发冲刺·七伤齐发
    _qiShangCount:           { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 唐文亮·回春术层数（整场，可叠加）：数组每项=该层剩余回合数；
    //   行动完那一刻（ON_UNIT_ACTED）每层回自身已损生命的 lostHpPct（血 <30% 时 lostHpPctLow），
    //   减 1 回合、归零即移除。本回合是否已 tick 由 _hcTickedThisTurn 防双回血（冲刺后赠送攻击 vs 正常行动）
    _hcStacks:               { type: STATE_FIELD_TYPES.ARRAY,   default: [] },   // [STATE]
    _hcTickedThisTurn:       { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 崆峒弟子·七伤拳层数（整场累计 0~7，满层保持不清零；出手/被击各 +1，modules/347 写）
    _ktStacks:               { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 崆峒弟子·满层回春是否已发放（整场只给一次，modules/347 写）
    _ktHcGiven:              { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 唐文亮·七伤拳「本击展示三件套」（仅本击有效：BEFORE_DAMAGE_CALC 写 → AFTER_DAMAGE_APPLIED
    //   搬进**本击自己的攻击组** → 立即清零）：_qiShangDmg 自损量→组 data.qiShangSelfDmg（render/38 飘 💥-N）、
    //   _qiShangNote 报幕文本→组 entries 开头 info 行、_qiShangBanner 满 7 横幅→组 data.qiShangBanner（BANNER 演出）
    _qiShangDmg:             { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _qiShangNote:            { type: STATE_FIELD_TYPES.STRING,  default: null },   // [AUX]
    _qiShangBanner:          { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 殷天正·鹰爪功反击暂存（定案「被白骨爪斩杀后不得反击」）：本击命中掷中反击后暂存
    //   待发的额外攻击请求，推迟到 AFTER_ATTACK 相位再出手——那时白骨爪连锁已落地，若他已死则不出手
    _yinCounterPending:      { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 通用护盾（数值 = 剩余可吸收伤害；core/12 攻击扣血前先扣盾）：寒离飒蓄力时挂 20% 最大生命
    _shield:                 { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 永久护盾（九阳满血溢出）：与蓄力临时护盾分家——蓄力爆发结算只清 _shield，不清本字段
    _permShield:             { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 独立护盾池（寒离飒强化 20%）：先扣普通盾后扣本池，爆发时随 _shield 一并清零
    _shieldExtra:            { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _shieldAbsorbed:         { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 寒离飒：本局「九阳 / 寒毒」各触发过一次后解锁蓄力
    _hlsJiuYangDone:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _hlsHanBingDone:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 蓄力相位：0 未蓄力 / 1 待蓄（下回合行动前跳过）/ 2 强化路径（本回合照常行动、回合末爆发）
    //   / 3 已跳过行动、等回合末爆发（普通蓄力；被雄鹰恢复后仍停在此相位继续蓄）
    _hlsCharging:            { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 蓄力期被雄鹰恢复行动力时，把攻击力原值累加到这里（真伤，值多少加多少）；
    //   轰拳爆发时并入基数 N，爆发结算后清 0。多次恢复即多次累加。
    _hlsExtraBonus:          { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [COEF]
    // 寒离飒低血双拳：本回合已触发过就置 true，回合开始统一清（防同回合无限连锁）
    _hlsDoubleFired:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 寒离飒专属海克斯「寒离飒强化」：本局已触发过（一场一次）/ 本回合嘲讽 / 本回合承伤按攻击力计入 / 本回合已加行动盾
    _hlsPowerUsed:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _hlsTaunt:               { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _hlsTrueAbsorb:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 最近三回合承伤（每回合一个桶，回合开始滚动；蓄力真伤 = 桶和）
    _hlsTaken:               { type: STATE_FIELD_TYPES.ARRAY,   default: [] },   // [STATE]
    // 寒冰神掌寒毒（结构同 _xuanmingPoison：{remaining, dotPercents}，modules/27 组件自结算）
    _hlsHanDu:               { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 寒离飒/带 firstKillToken 英雄的本局首杀标记（2026-11-17 老板拍板首杀必掉令）
    _firstTokenDone:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 蹦蹦寒毒（2026-11-10 毒归挂毒方：结构同 _hlsHanDu 多一个 stacks，modules/339 自结算，与寒离飒无关）
    _bengHanDu:              { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 白骨爪寒毒（周芷若）：与寒离飒/蹦蹦分桶，走 modules/331 dotTick 公共原语结算，不依赖寒离飒在场
    _baiGuHanDu:             { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 金刚不坏护罩（空见）：{ sourceUid, sourceName }，免疫一次伤害；被正规攻击/溅射消耗后置 null
    _immuneShield:           { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 空见：已发出护罩次数 / 待发数量 / 五条件标记（opening/allyHurt/allyDead/selfHurt/selfLow）/ 升级标记
    _kongJianUsed:           { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 唐文亮·伤己养众（2026-12-07）：上回合自损累计，回合开始时转护盾后清零
    _selfDamageLastRound:    { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 空见·渡人渡己（2026-12-07）：选到时的次数快照（即时加成按它算，之后不再变）
    _kongJianSalvationSnapshot: { type: STATE_FIELD_TYPES.OBJECT, default: null },   // [STATE]
    // 班淑娴·大度（2026-12-07）：召唤的 M97 峨眉弟子归属 uid（只有它出手/休息才触发何太冲回血）
    _daDuOwnerUid:           { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    _kongJianPending:        { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _kongJianFlags:          { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    _kongJianUpgraded:       { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _butterflyHpTransfer:    { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _spiderRemaining:        { type: STATE_FIELD_TYPES.NUMBER,  default: 3 },   // [STATE]
    _linkedPartnerUid:       { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 何太冲·两仪双修：附加的对方职业能力（连接建立时写入、整场保留；core/03 三个特效声明按它放行）
    _dualSchools:            { type: STATE_FIELD_TYPES.ARRAY,   default: [] },   // [STATE]
    // 何太冲·两仪连接对象 uid（建立即绑定不更换；搭档阵亡即视为断连）
    _liangyiPartnerUid:      { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 何太冲·红血额度（每局限一次；血量回升也不再触发）
    _redBloodUsed:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 箭靶标记 🎯 剩余回合数（0 = 无标记；何太冲命中刷新为 3）
    _heMarkRounds:           { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 摄魂·妹永久「点名」剩余回合数（0 = 未被点名；core/11 每回合开始先 -1、再随机点名置 2）
    _soulDrainRounds:        { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _spiderTriggeredHit:     { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _spiderTriggered70:      { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _spiderTriggered40:      { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _spiderTriggeredDeath:   { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 本次飞天档位（'70' / '40' / 'death' / 'hatch'）：落地回血依此选 landHealRatio / landHealRatioDeath
    _spiderLandTier:         { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 小昭·妹蜘蛛卵：毒/反伤致死绕过飞天 → 原地结茧；卵期计满 2 回合末孵化
    _spiderEgg:              { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _spiderEggUsed:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _spiderEggRounds:        { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 孵化过（保留 40% 血）：落地回血跳过、三档全作废，本局再死=真死
    _spiderEggHatch:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _untargetable:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false, tags: [STATE_TAGS.UNTARGETABLE] },   // [FLAG]
    // 布袋装袋中（325 写）：前排/遮挡判定要当「被忽略」，否则袋中人仍挡住身后单位（2026-12-09）
    _bagged:                 { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _hotBloodCount:          { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _doubleStriked:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 宋青书·舔狗护主「本回合已反击」（310 写，回合开始复位）：每回合最多 1 次；漏登记 ⇒ clone 炸
    _lickerCounterFired:     { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 渡劫·概率连击「本回合已掷过骰」（342 写、回合开始复位）：漏登记 ⇒ clone 炸
    _doubleStrikeRolled:     { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _sanDuHotBlood:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 三渡阵位热血奋战旗（342 阵位授予 7/9 号位）
    _sanDuFortify:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 三渡 2 号位严阵以待旗（342 每回合按站位重写）
    _sanDuLiuYun:            { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 渡难·流云身法已授予（342 写入）
    _sanDuDoubleStrike:      { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 渡劫·概率连击常驻旗（342 写入，render/403 出 ⚡）
    _blazeCharged:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 炎魔狮王本回合已轮到/蓄力（342 写入，ROUND_SETTLED 收尾炎爆判据）
    _demonCharged:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 魔化谢逊蓄力待发（342 写入，2026-11-24 蓄力循环）
    _demonOpened:            { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 魔化谢逊开局那一发只打一次（342 写，2026-11-25）
    _sanDuWarriorBonus:      { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 渡劫战士加成只安装一次（342 写，2026-11-27）
    // 空闻·业火轮回（modules/343 写）：引爆次数 / 已觉醒 / 同帧防重入
    _yeHuoCount:             { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _isKongWenAwakened:      { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _isYeHuoProcessing:      { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 空闻·业火六重 / 九重 / 二十重（modules/344 写，BEFORE_ATTACK 读）：解锁叠 buff 的三层阈值
    _kwLv6:                  { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _kwLv9:                  { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _kwLv20:                 { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 空智·偷学回合戳（modules/341 写，core/214 addMod 读）：偷学期间落的永久词条带此戳，下回合开头回收
    _stealEpoch:             { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 空智·偷学来源白名单（modules/341 写，core/214 addMod 读）：只有 source 命中名单的词条才打戳
    _stealSources:           { type: STATE_FIELD_TYPES.ARRAY,   default: [] },   // [STATE]
    // 空闻·往生（modules/344 写）：海克斯触发次数（2026-12-12 改为每回合开始必引爆一次）
    _wangShengCount:         { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 空闻·妹妹精通（2026-11-29）：引爆累计次数 / 已获得层数（参数读小昭 mastery，逐层 1→6，6 层封顶）
    _yeHuoMasteryCount:      { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _yeHuoMasteryLayers:     { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 班淑娴·妒心奇毒（modules/344 写）：{ defDown: {layers, rounds}, atkDown: {layers, rounds} }
    _duJiPoison:             { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    _ownTargetRule:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 自带选敌机制优先于癫（327 杨逍写；333 读，2026-11-25）
    _kuchanHealed:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 8 号位枯禅每回合只回一次（342 回合末复位）
    _noRestMark:             { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG] 魔化谢逊格子不显示 😴 休息标记（342 写 / render 读）
    _zhangSwitched:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _fortifyStacks:          { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _fortifyIncrement:       { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _fortifyCap:             { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _flyMode:                { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // FSM 当前相位镜像（张无忌 ranged/near/ronghui、小昭·姊 attached、小昭·妹 flying）。
    //   由 infra/51 StateMachine 的 onChange 回调实时写入，随本 schema 走 clone/UI 同步，
    //   渲染层只读它判「附身/飞天」，不再伸手读引擎的 unit._fsm 实例。
    _fsmPhase:               { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    _butterflyHost:          { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 小昭·姊：本局曾附身过（modules/322 写入；core/210 补挂相位据此跳过，防止重复拉去附身）。
    //   2026-11-19 补登记：322 新增时漏登记 ⇒ Unit.clone 撞 assertStateFullyRegistered，带姊的对局全炸
    _butterflyEverAttached:  { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 智取（modules/341 写入，core/204/210/217 读取后 delete）：此前只写未登记 ⇒ clone 撞 assertStateFullyRegistered
    _zhiQuNote:              { type: STATE_FIELD_TYPES.STRING,  default: '' },   // [AUX]
    _zhangTauntDone:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 张无忌·我命由我（2026-11-13）：拖拽选目标窗（ui/724）写入，core/212 选目标时优先读、core/210 回合收尾清；
    //   此前只写未登记 ⇒ clone 撞 assertStateFullyRegistered（浏览器端同样炸）
    _manualTargetUid:        { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]

    // 张三丰：第十回合严阵以待
    _roundCountForFortify:   { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _tenRoundFired:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 背水一战·姐姐强化专属吸血率：applyLastStandBonus 触发了低血才写入 0.15，没触发自动清零
    _lastStandLeechRatio:    { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [COEF]
    // 背水一战整局触发标记（每个人仅触发一次获得战士加成，之后永久保留）
    _lastStandTriggered:     { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 妹永久背水专属（modules/27elite-mingjiao-brother-laststand）：
    //   一次性触发 / 永久吸血率 / 战士成长累计次数 / 本局永久禁飞天禁变卵
    _brotherLastStandTriggered: { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _brotherLastStandLeech:     { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _brotherLastStandGrowN:     { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _noFlyNoEgg:                { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 背水一战易伤乘率（默认 1 无易伤，触发后设为 1.2 即多受 20% 伤害）
    _lastStandTakenMul:      { type: STATE_FIELD_TYPES.NUMBER,  default: 1 },   // [COEF]

    // 胖远桥：莽撞 / 正义国字脸 / 年轻气盛
    // _clumsyHit / _tauntFired 都是「仅本次攻击内有效」的标记，
    // 各自有明确复位点，登记在这里只为统一 clone 口径（回合级字段见 ROUND_STATE_SCHEMA）
    _clumsyHit:              { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _tauntFired:             { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _clumsyMult:             { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]

    // 灭绝师太：反击 / 跟随攻击 / 每第三次攻击 / 召唤周芷若
    // 出手次数含反击/跟随这类被动出手（原设计）；三击不落标记，两处按 _attackCount 现算
    _attackCount:            { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _summonedZhou:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 召唤周芷若待落位位置：阵亡当帧只记位置，下一个行动步（或下一回合兜底）才 spawn。
    //   跨回合兜底要靠它活过回合边界，所以必须是 battle 级字段（队伍数组每回合都重建，挂不住）
    _pendingZhouPos:         { type: STATE_FIELD_TYPES.NUMBER,  default: -1 },   // [STATE]
    // 圣火不熄海克斯：每局首次己方非巨马阵亡时写在阵亡者本体上——'pending' 待复活 / 'used' 本局已复活。
    //   必须 battle 级（跨回合保留）：队伍数组每回合重建，挂数组过不了回合边界（同 _pendingZhouPos 理由）
    _holyFire:               { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 团队圣火名额已用次数：记在阵亡者本人（跨回合存活），判名额时按队伍求和
    _holyFireUses:           { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 小昭·妹专属复活名额：妹永久 holyFire 的独立名额，与团队 _holyFire 名额叠加、互不占用
    _holyFireSelf:           { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 圣火不熄复活账（体检转交）：每次圣火复活逐条记录 {uid,name,camp,slot,tier,ratio,heal,raw,maxHp,hpBefore,hpAfter}
    //   （core/14 applyHolyFireRevive 写入，写在阵亡者本人，跨回合存活）；
    //   摘要随团队圣火 buff 全量下发，体检按 uid 逐条归账。必须 battle 级——队伍数组每回合重建，挂数组过不了回合边界
    _holyFireRevives:        { type: STATE_FIELD_TYPES.ARRAY,   default: [] },   // [STATE]
    // 杨逍·点穴冷却：同一目标 cdRounds 回合内最多被点一次（回合开始递减，>0 即免疫本次点穴判定）
    _dianXueCd:              { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 杨逍·截脉（禁疗❌）：点穴命中同时挂上 rounds 回合，{ rounds: 剩余回合数, ratio: 治疗/吸血回复乘率 }。
    //   ratio 由 components 侧从 content 写入（单一数据源，core/13 不在热路径上查表）；
    //   只读不就地改——OBJECT 字段在 state 拷贝（copyBattleStateFields）里是浅拷贝，改内容会漏到 UI 镜像，递减时整对象换新
    _jinMai:                 { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 反伤弟子：反伤挂上的抑疗（与截脉同乘数）。独立字段——截脉只由 327 递减，
    //   共用会让反伤挂的永不递减，或与杨逍双递减。
    _reflectJinMai:          { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 不可闪避：仅一次攻击内有效，由 core/10 额外攻击循环置/清
    _ignoreDodge:            { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 被动出手伤害系数（反击×0.8/跟随×0.6）：仅一次攻击内有效，由 core/10 额外攻击循环置/清，
    //   伤害计算（core/12 calcFinalDamage）读它当 dmgMultiplier 初值；-1 = 无（哨兵，同 _pendingZhouPos 风格）
    _extraDmgRatio:          { type: STATE_FIELD_TYPES.NUMBER,  default: -1 },   // [COEF]

    // 原顶层永久字段，迁入 state
    _baseAtk:                { type: STATE_FIELD_TYPES.NUMBER,  default: 0, scope: 'create' },   // [STATE]
    _baseDef:                { type: STATE_FIELD_TYPES.NUMBER,  default: 0, scope: 'create' },   // [STATE]
    _baseMaxHp:              { type: STATE_FIELD_TYPES.NUMBER,  default: 0, scope: 'create' },   // [STATE]
    _initAtk:                { type: STATE_FIELD_TYPES.NUMBER,  default: 0, scope: 'create' },   // [STATE]
    _initDef:                { type: STATE_FIELD_TYPES.NUMBER,  default: 0, scope: 'create' },   // [STATE]
    _initMaxHp:              { type: STATE_FIELD_TYPES.NUMBER,  default: 0, scope: 'create' },   // [STATE]
    _hpDmgRatio:             { type: STATE_FIELD_TYPES.NUMBER,  default: 0, scope: 'create' },   // [COEF]
    _originalPos:            { type: STATE_FIELD_TYPES.NUMBER,  default: -1, scope: 'create' },   // [STATE]

    // 机制标记（原顶层临时字段，迁入 state 统一 clone）
    _deathTime:              { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _tokenDropped:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _chestDropped:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _lastRole:               { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    _neverMiss:              { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 行动过仍可闪避（韦一笑特权）：由组件声明，core 不再认 isWei
    _canAlwaysDodge:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 免疫斩杀（寒离飒常驻）：无法被战士斩杀或白骨爪斩杀带走，只能被普通伤害打死
    _immuneExecute:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _xingFenExtraAttacking:  { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _dodgeChance:            { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [COEF]
    // 飞行击杀惩罚：每击杀 1 人累加，攻击时叠加到未命中率（必中单位无效）
    _missChanceBonus:        { type: STATE_FIELD_TYPES.NUMBER, default: 0 },   // [COEF]
    // 飞行·猎杀击杀计数（modules/302）：每击杀 +1，闪避规则表按数×2% 读，整场累计跨回合保留
    _flyerKillCount:         { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _pendingDeath:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false, tags: [STATE_TAGS.PENDING_DEATH] },   // [FLAG]
    // 击杀者记账（uid 非引用）：core/13 致死出口写入，唐文亮「同归于尽」反噬击杀者用（modules/26 读）
    _killerUid:              { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 本次致命伤害是否算「击杀」（毒死/反伤死/自损死不记击杀，但 _killerUid 照写供追溯）
    _killCredit:             { type: STATE_FIELD_TYPES.BOOLEAN, default: true },   // [FLAG]
    // 寒离飒·控制免疫标记（core/14 惑心换位 / core/12 攻击链 / core/13 控制判定读取；持久化与现状一致放 battle 级）
    _ctrlImmune:             { type: STATE_FIELD_TYPES.BOOLEAN, default: false, tags: [STATE_TAGS.CC_IMMUNE] },   // [FLAG]
    // 庄铮·断锤形态免疫标记（modules/337 触发时挂；_immuneExecute 由 modules/310 白骨爪斩杀读取，挂毒入口读 _immunePoison）
    _immunePoison:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 拼命弟子：禁疗标记（core/214 统一打折读 CONFIG.HEAL_REDUCE_MULT，减疗 33%，与寒毒/截脉同口径）
    _healBan:                { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 防化弟子：最近一次「拦毒转奶」的时间戳（render/403 据此挂 🧪 图标 1 秒）
    _antiPoisonPulse:        { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _antiPoisonCredits:      { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE] 防化弟子本回合拦毒次数（回合开始统一结算回奶，2026-12-01）
    // 拼命弟子：当前攻击加成层数（每损失满 10% 生命 1 层），层数变化才重挂乘率
    _desperateStacks:        { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 武痴（空智）：走火入魔后本回合失效（回合开始由 modules/341 清回 false）
    _wuChiDisabled:          { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 空智·偷学范遥现身（2026-12-03）：偷学挂的潜伏/现身爆发残留登记旗，下回合偷学 install 开头统一摘
    //   （不能进 ROUND_SCHEMA：_lurking/_untargetable 是装袋 325 跨回合关押的共享字段）
    _stolenFanYaoActive:     { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 武痴（空智）：顿悟累计闪避加成（0~1 比例，跨回合累计；modules/341 写、闪避规则表读）
    _wuChiDodgeBonus:        { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [COEF]
    // 武痴（空智）：顿悟累计命中加成（百分点，跨回合累计；modules/341 写、core/203 未命中率抵扣）
    _wuChiHitBonus:          { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [COEF]
    // 峨眉弟子·峨眉剑意：命中累计闪避加成（0~1 比例，跨回合累计；modules/347 写、221 闪避规则表读）
    _emeiSwordDodge:         { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [COEF]
    // 同门同心（M97 弟子共用）：开局是否已结算 / 结算到的层数（modules/347 写，clone 需登记）
    _sectBondApplied:        { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _sectBondStacks:         { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },       // [COEF]
    // 同门同心互惠（2026-12-08）：同门精英已领过 +3/+3/+30 的标记（每单位只领一次）
    _sectBondAllyGiven:      { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 冷谦·冷面寒铁：反噬成长累计闪避加成（0~1 比例，跨回合累计；modules/345 写、221 闪避规则表读）
    _lengQianDodge:          { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [COEF]
    // 唐文亮·冲刺跳物理攻击动画标记（modules/26 置 true，结算完置 false）
    _isDashStrikeFx:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 寒离飒·瞄准窗口状态（player/49 瞄准标记步写，hanlisa.js 消费后清零；持久化同现状放 battle 级）
    _hlsAimChosen:           { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _hlsAim:                 { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _hlsAimHoldMs:           { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 说不得·布袋：null 表示没装人；否则 { targetUid, mode: 'protect'|'capture', casterUid, casterName }
    _inBag:                  { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 说不得·布袋：本回合是否已报过「袋中已有人」（一次攻击多笔结算，只提示一次）
    _bagWarned:              { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 周颠·癫：多来源共存（周颠自带一份、空智偷学一份…），state._crazySources 记 { 来源键: 显示名 }；
    //   _isCrazy 由来源表非空派生，只读不直接写。传染时目标已带癫 → 互斥不覆盖
    _isCrazy:                { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _crazySources:           { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 组内报幕暂存：模块在 BEFORE_ACTION_SELECT / ON_UNIT_ACTED 时机写入 { skillName, note, extra? }，
    //   core/209 buildAttackGroup 之后 unshift 到本击攻击组开头并清空。
    //   旧路径：模块在攻击组外直接 log.push，报幕游离在上一击尾巴与本击分隔符之间，读起来像上一击触发的
    //   （杨逍「先机」误归因实测）。
    _pendingAnnounce:        { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]

    // 少林圆真·现原形（modules/336）：已现形 / 开局那一次概率已掷过（整场级，跨回合克隆保留）
    _yuanzhenRevealed:       { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _yuanzhenOpenRolled:     { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 改名前的原名（modules/336 现形时写 '少林圆真'）：core/216 withRuntimeCamp 按 content 声明名查不到本体时
    //   靠它反查阵营（2026-12-14 删机制级 camp 后，阵营只能从运行时 unit.camp 取）
    _originName:             { type: STATE_FIELD_TYPES.STRING,  default: null },   // [STATE]
    // 庄铮·断锤三式（modules/337）：保命已触发 / 反击重入锁 / 触发瞬间攻击力减半量 N、防御力减半量 M（此后每出手各 +N、+M）
    _duanChuiTriggered:      { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _duanChuiCountering:     { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _duanChuiN:              { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _duanChuiM:              { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 庄铮·断锤三式演出提示（modules/337 BEFORE_DAMAGE_APPLY 写、AFTER_ATTACK_IMMUNE 读后置 null，仅本击内有效）
    _duanChuiHalveCue:       { type: STATE_FIELD_TYPES.OBJECT,  default: null },   // [STATE]
    // 上限锁（庄铮·断锤三式）：有值时 getStat('maxHp') 直接返回该绝对值，无视一切词条增删。
    //   不能用差值 add 词条模拟——差值按「锁定时实时值」算，会把当时生效的 ttl:'round' 词条
    //   （carry 的 +maxHp 等）算进去；回合末清临时词条后 base+差值变负数、被 refreshMaxHp 夹到 1。
    _maxHpLock:              { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 单次受伤上限（0 = 不限）：core/13 直扣血与 core/12 攻击扣血两条出口共读这一个字段。
    // 例外清单（`applyStatChange` 第 8 参 ignoreCap=true 的唯一合法调用方）：**只有 `killUnit`**——
    //   「死亡收口把血归零」不是一次受伤，不吃本上限（否则会截在 0 以上，造出 alive=false 却 hp>0 的分裂状态）。
    //   任何其它直扣血出口都不得传 true，否则本字段形同废止；契约正文见 core/214 applyStatChange 注释。
    _dmgCap:                 { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 彭莹玉·双面观音（modules/338）：女装剩余回合 / 是否已进入过女装
    _crossdressRounds:       { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    // 2026-11-29 补登（828 F 段扫出的 6 个漏登记字段：范遥潜伏/仇怨、胡青牛医场、小昭·姊定时护盾队列）
    _lurking:                { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _fanYaoRevealed:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _fanYaoFeudCount:        { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _huQingNiuField:         { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _huQingNiuAnnounced:     { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    _timedShieldQueue:       { type: STATE_FIELD_TYPES.ARRAY,   default: [] },   // [AUX]
    _crossdressRolled:       { type: STATE_FIELD_TYPES.BOOLEAN, default: false },   // [FLAG]
    // 成昆专属「召唤谢逊」（core/204 写、跨回合克隆保留）：反噬倒计时 / 召唤物 uid / 成昆出手那一刻生命快照
    _xieXunBetrayRounds:     { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE]
    _xieXunBetraySummonUid:  { type: STATE_FIELD_TYPES.STRING,  default: null },   // [AUX]
    _xieXunBetrayHpSnapshot: { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [AUX]
    // 木桩代受（modules/340 选目标过滤器写「被替队友名」字符串，core/212 命中木桩时消费并清空）
    _woodShareFor:           { type: STATE_FIELD_TYPES.STRING,  default: null },   // [AUX]
    _puppetRounds:           { type: STATE_FIELD_TYPES.NUMBER,  default: 0 },   // [STATE] 周芷若·掌门傀儡：傀儡剩余回合（归零即消散）
    _puppetOriginalCamp:     { type: STATE_FIELD_TYPES.STRING,  default: null },   // [AUX] 周芷若·掌门傀儡：原阵营（消散时还原用）
};

/** 保留旧导出名以兼容现有代码：合并 key 清单 */
export const ROUND_STATE_KEYS = Object.freeze(Object.keys(ROUND_STATE_SCHEMA));
export const BATTLE_STATE_KEYS = Object.keys(BATTLE_STATE_SCHEMA);   // 可变：自动补登记会 push

// ── 标签索引（模块加载时建一次）──────────────────────────────────────
// 读取侧拿 tag → 字段名列表，逐字段判真值。避免每帧遍历上百个 schema 条目。
const EMPTY_FIELDS = Object.freeze([]);
const TAG_FIELD_INDEX = (() => {
    const acc = Object.create(null);
    for (const [key, spec] of [...Object.entries(ROUND_STATE_SCHEMA), ...Object.entries(BATTLE_STATE_SCHEMA)]) {
        for (const tag of spec.tags || []) {
            (acc[tag] || (acc[tag] = [])).push(key);
        }
    }
    for (const tag of Object.keys(acc)) Object.freeze(acc[tag]);
    return Object.freeze(acc);
})();

/** 某标签当前由哪些 state 字段承载（排查用；无字段返回空数组） */
export function getTagFields(tag) {
    return TAG_FIELD_INDEX[tag] || EMPTY_FIELDS;
}

/** 是否带某标签。传 unit 或 state 均可（unit 有 .state 时自动下钻）。null 安全。 */
export function hasStateTag(unitOrState, tag) {
    const st = (unitOrState && unitOrState.state) ? unitOrState.state : unitOrState;
    if (!st) return false;
    const fields = TAG_FIELD_INDEX[tag];
    if (!fields) return false;
    for (let i = 0; i < fields.length; i++) {
        if (st[fields[i]]) return true;
    }
    return false;
}

/** 受控中：本轮不能行动（_stunned 及未来任何打 CC 标签的状态） */
export function isControlled(unitOrState) {
    return hasStateTag(unitOrState, STATE_TAGS.CC);
}

/** 免控：CC 类施加对它无效 */
export function isCCImmune(unitOrState) {
    return hasStateTag(unitOrState, STATE_TAGS.CC_IMMUNE);
}

/**
 * 免疫查询唯一入口：这个单位能不能被施加 kind 类效果？
 *   kind = IMMUNE_KINDS 之一（control / poison / execute / bag）。
 *   返回 true = 免疫，消费侧必须跳过这个目标或换下一个。
 *
 * 设计意图（2026-11-15 老板拍板）：免疫是单位属性，不是消费侧的 if 链。
 *   装袋技能挑人时问一句「你免疫装袋吗」，免疫就换下一个——而不是挑到之后才发现装不上。
 *   现有三个布尔字段（_ctrlImmune / _immunePoison / _immuneExecute）原样有效，
 *   本函数只做「kind → 字段」的映射，数据侧零改动。
 *
 * 加新 kind 三步：infra/106 的 IMMUNE_KINDS 加一行 → 本函数加一条映射 → 消费侧调用。
 * 注：case 用字符串字面量而非 import IMMUNE_KINDS —— 218 是纯定义模块（零 import），
 *   加上 106 会新增依赖链；枚举值本身不该变。
 */
export function isImmuneTo(unitOrState, kind) {
    const st = (unitOrState && unitOrState.state) ? unitOrState.state : unitOrState;
    if (!st) return false;
    switch (kind) {
        case 'control':
        case 'bag':      // 袋子本质是控制：不可选 + 不可行动
            return hasStateTag(st, STATE_TAGS.CC_IMMUNE);
        case 'poison':
            return !!st._immunePoison;
        case 'execute':
            return !!st._immuneExecute;
        default:
            // 拼错 kind 就地喊停：静默放行会让「以为免疫了、其实没免疫」查很久。
            //   调用方必须传 infra/106 IMMUNE_KINDS 里的值。
            throw new Error('isImmuneTo: 未知免疫类型 "' + kind + '"（应使用 IMMUNE_KINDS 里的值）');
    }
}

/** 待死窗口：血量已归零、尚未被 resolveDeaths 清算 */
export function isPendingDeath(unitOrState) {
    return hasStateTag(unitOrState, STATE_TAGS.PENDING_DEATH);
}

/** 不可被选中（正在飞天/附身/布袋等标记窗口） */
export function isUntargetable(unitOrState) {
    return hasStateTag(unitOrState, STATE_TAGS.UNTARGETABLE);
}

/**
 * 活体战斗单位：活着 + 血 >0 + 不在待死窗口。
 *   与 canBeTargeted（core/203，额外排除不可选中/飞天）分工：
 *   本函数只答「这个人现在算不算还活着能打」，不含选靶与出手资格。
 */
export function isLiveCombatant(unit) {
    if (!unit || !unit.alive) return false;
    if (!(unit.hp > 0)) return false;
    return !isPendingDeath(unit);
}

// 默认值/数组深度拷贝逻辑全部走 STATE_FIELD_TYPES 类型分发，schema 是唯一事实源。

// 身份标记 isXiaoZhaoSister / isXiaoZhaoBrother 留在顶层（不属于战斗数值）。

/** 按 schema 初始化一个 state 对象 */
export function createInitialState() {
    // 数组和对象 default 需独立实例，避免多单位共享引用
    const state = {};
    for (const [key, spec] of Object.entries(ROUND_STATE_SCHEMA)) {
        state[key] = spec.default;
    }
    for (const [key, spec] of Object.entries(BATTLE_STATE_SCHEMA)) {
        state[key] = spec.type === STATE_FIELD_TYPES.ARRAY
            ? []
            : spec.type === STATE_FIELD_TYPES.OBJECT
                ? spec.default
                : spec.default;
    }
    return state;
}

/** 拷贝整场状态字段到目标 state；数组深拷贝、对象浅拷贝 */
export function copyBattleStateFields(srcState, dstState) {
    for (const [key, spec] of Object.entries(BATTLE_STATE_SCHEMA)) {
        if (spec.type === STATE_FIELD_TYPES.ARRAY) {
            dstState[key] = (srcState && srcState[key]) ? srcState[key].map(x => (typeof x === 'object' && x !== null ? { ...x } : x)) : [];
        } else if (spec.type === STATE_FIELD_TYPES.OBJECT) {
            dstState[key] = (srcState && srcState[key]) ? { ...srcState[key] } : null;
        } else if (srcState && srcState[key] !== undefined) {
            dstState[key] = srcState[key];
        }
    }
    return dstState;
}

// 创建期字段不再用手工名单区分：BATTLE_STATE_SCHEMA 里 scope:'create' 的即为创建期字段
//   （基础数值、落位锚、幼狮认主），其余整场字段一律「局内累计」，跨局复用时由
//   resetBattleTransientState 按 schema 的 scope 判定归零。加新创建期字段只需在 schema 里标 scope。
const BATTLE_STATE_CREATE_KEYS = Object.freeze(new Set(
    Object.entries(BATTLE_STATE_SCHEMA).filter(([, s]) => s.scope === 'create').map(([k]) => k)
));

/** 跨局复用单位时的整场字段清洗：保留创建期字段，局内累计字段全部归零（防上局状态漏进新局）。
 *  挂在「原班再战 / 随机重开」的恢复出口：快照里可能带着上一局的永久海克斯/回春层/精通等
 *  局内累计字段，不清洗会漏进新局（如妹带着上局巨马阵，第 1 回合蛛变就召拒马）。 */
export function resetBattleTransientState(unit) {
    if (!unit || !unit.state) return unit;
    for (const [key, spec] of Object.entries(BATTLE_STATE_SCHEMA)) {
        if (BATTLE_STATE_CREATE_KEYS.has(key)) continue;
        unit.state[key] = spec.default;
    }
    return unit;
}

/** 拷贝全量状态字段（回合级 + 整场）到目标 state */
export function copyAllStateFields(srcState, dstState) {
    for (const [key, spec] of Object.entries(ROUND_STATE_SCHEMA)) {
        if (srcState && srcState[key] !== undefined) dstState[key] = srcState[key];
        else dstState[key] = spec.default;
    }
    return copyBattleStateFields(srcState, dstState);
}

/** UI 镜像统一同步：全量 state 字段 */
export function syncStateToUI(srcState, srcUid, dstState) {
    copyAllStateFields(srcState, dstState);
    return dstState;
}

/** 回合级状态统一重置 */
export function resetStateFields(state) {
    for (const [key, spec] of Object.entries(ROUND_STATE_SCHEMA)) {
        state[key] = spec.default;
    }
    return state;
}

// ── 状态字段注册校验（A1 护栏）─────────────────────────────────────
// copyAllStateFields 只拷贝 schema 里登记过的字段；运行时如果有人往 state 里塞了
// 未登记的字段，clone 时会静默丢掉（下一回合该字段凭空消失，不报错、不警告）。
// 本函数是唯一校验出口：clone 等关键路径调用它。
// V2.13.0：写入侧没有任何约束（一句 state._xxx = true 就能写），靠人肉同步 schema 必然漏
//   （2026-11-24 一天内连炸 3 次：_doubleStrikeRolled / _kuchanHealed / _noRestMark），
//   改成「未登记但形态可推断 → 自动补登记 + 只 warn 一次」，只有无法推断的怪值才抛错。
const ALL_REGISTERED_STATE_KEYS = new Set([...ROUND_STATE_KEYS, ...BATTLE_STATE_KEYS]);
// V2.13.0：自动补登记只 warn 一次，避免每回合刷屏
const AUTO_REG_WARNED = new Set();

/** 按运行时值推断 schema 条目；无法推断（Map/Set/函数/类实例）返回 null */
function inferSpecFromValue(v) {
    if (v === null || v === undefined) return { type: STATE_FIELD_TYPES.STRING,  default: null };
    if (typeof v === 'boolean')        return { type: STATE_FIELD_TYPES.BOOLEAN, default: false };
    if (typeof v === 'number')         return { type: STATE_FIELD_TYPES.NUMBER,  default: 0 };
    if (typeof v === 'string')         return { type: STATE_FIELD_TYPES.STRING,  default: null };
    if (Array.isArray(v))              return { type: STATE_FIELD_TYPES.ARRAY,   default: [] };
    if (typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) return { type: STATE_FIELD_TYPES.OBJECT, default: null };
    return null;
}

/**
 * 检查 state 里是否混进了未注册的字段。
 * @param {object} state 单位 state 对象
 * @param {string} [context] 上下文（如单位名），便于报错定位
 * 未登记但形态可推断（原始值 / 数组 / 普通对象）→ 自动补登记到 BATTLE_STATE_SCHEMA 并只 warn 一次；
 * 无法推断（Map/Set/函数/类实例）→ 抛错，因为拷贝语义不能猜。
 */
export function assertStateFullyRegistered(state, context) {
    if (!state || typeof state !== 'object') return;
    const bad = [];
    for (const key of Object.keys(state)) {
        if (ALL_REGISTERED_STATE_KEYS.has(key)) continue;
        const spec = inferSpecFromValue(state[key]);
        if (!spec) { bad.push(key); continue; }
        BATTLE_STATE_SCHEMA[key] = { ...spec, auto: true };
        BATTLE_STATE_KEYS.push(key);
        ALL_REGISTERED_STATE_KEYS.add(key);
        if (!AUTO_REG_WARNED.has(key)) {
            AUTO_REG_WARNED.add(key);
            console.warn(`[core/218] 自动登记未声明状态字段 ${key}（${context || '未知单位'}，推断 ${spec.type}）：请在 BATTLE_STATE_SCHEMA 补注释来源`);
        }
    }
    if (bad.length > 0) {
        throw new Error(
            `[core/218] 状态字段未注册且类型无法推断（${context || '未知单位'}）：${bad.join(', ')}\n` +
            `  → 必须在 BATTLE_STATE_SCHEMA 显式登记（Map/Set/函数/类实例无法自动推断拷贝语义）。`
        );
    }
}