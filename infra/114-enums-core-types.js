// infra/114-enums-core-types.js — 枚举基础层：fact/buff/阶段动作/日志/技能提示/buff效果/飞行形态/机制类型/观察角度
// 由 infra/106-battle-enums.js 拆分（V1.18.0）。对外导出面不变：全仓只用 106 聚合出口。
// 预估字节数：约 22.7 KB（约 23200 字节）
export const VER = 'infra/114-enums-core-types.js V1.2.0';

/** 只读字符串枚举表（key → 值）；全部枚举表共用此类型 */
/** @typedef {Readonly<Record<string, string>>} StringEnum */

/** 事实类型：所有 factType 字符串的唯一来源 */
/** @type {StringEnum} */
export const FACT_TYPES = Object.freeze({
    ATTACK: 'attack', MISS: 'miss', DODGE: 'dodge', IMMUNE: 'immune',
    EMPTY_TARGET: 'emptyTarget', DROP: 'drop', BREAK_DEF: 'breakDef',
    HORSE_DESTROY: 'horseDestroy', ZHANG_SWITCH: 'zhangSwitch',
    BUFF_SUMMARY: 'buffSummary', CARRY_APPLY: 'carryApply',
    HORSE_SUMMON: 'horseSummon', PASS: 'pass',
    KU_LIAN_PRIORITY: 'kuLianPriority', KU_LIAN: 'kuLian',
    DOUBLE_STRIKE: 'doubleStrike', RANGED_GROWTH: 'rangedGrowth',
    FORTIFY_SHIELD: 'fortifyShield', MIND_CONTROL_SWAP: 'mindControlSwap',
    MIND_CONTROL_FAIL: 'mindControlFail', MIND_CONTROL_BANNER: 'mindControlBanner',
    QIAN_KUN_UPGRADED: 'qianKunUpgraded', QIAN_KUN_BASIC: 'qianKunBasic',
    KUAI_LE_HEAL: 'kuaiLeHeal', SPIDER_TRANSFORM: 'spiderTransform',
    SPIDER_RETURN: 'spiderReturn', SPIDER_STRIKE: 'spiderStrike',
    XUAN_MING_DOT: 'xuanmingDot', XUAN_MING_POISONED: 'xuanmingPoisoned',
    PHANTOM_DISGUISE_HEAL: 'phantomDisguiseHeal',
    XING_FEN_RETRY: 'xingFenRetry', XIN_HUN: 'xinHun',
    XING_FEN_COST: 'xingFenCost',
    RONG_HUI_BONUS: 'rongHuiBonus', WEI_LEECH: 'weiLeech',
    QIAN_KUN_DERIVED: 'qianKunDerived',
    BUTTERFLY_ATTACH: 'butterflyAttach', BUTTERFLY_NO_HOST: 'butterflyNoHost',
    BUTTERFLY_RETURN: 'butterflyReturn', BUTTERFLY_HOST_DEAD: 'butterflyHostDead',
    SPIDER_FLY: 'spiderFly', XIAO_ZHAO_HORSE: 'xiaoZhaoHorse',
    SPIDER_DOUBLE_STRIKE: 'spiderDoubleStrike',
    STUN_SKIP: 'stunSkip', FLY_SKIP: 'flySkip',
    HORSE_REBOUND: 'horseRebound', FORTIFY_REBOUND: 'fortifyRebound',
    DODGE_REBOUND: 'dodgeRebound',   // 2026-12-23 闪避反击反弹（原无 factType：不进契约、不记账、战报凭空掉血）
    // 反伤弟子·反伤护盾（2026-11-04 补弹幕）：{ unitUid=攻击者(飘字落点), sourceName=反伤弟子, rebound }
    DISCIPLE_REBOUND: 'discipleRebound',
    METEOR_SPLASH_GROWTH: 'meteorSplashGrowth',
    WARRIOR_EXECUTE: 'warriorExecute',
    BLOOD_THIRST_LEECH: 'bloodthirstLeech', HOT_BLOOD_HEAL: 'hotBloodHeal', FLYER_REGEN: 'flyerRegen',
    // 通用回血事实：字段固定 { unitUid, heal, hpBefore, hpAfter, label, icon }。
    // 引擎侧统一走 core/217 的 emitHeal() 发射 → 弹幕/日志自动接上；新增回血机制不再需要逐条登记翻译表。
    HEAL: 'heal',
    WIND_ASSAULT_SPLASH: 'windAssaultSplash', WIND_ASSAULT_PUSH: 'windAssaultPush',
    WIND_ASSAULT_FAIL: 'windAssaultFail',
    // 击退退无可退 → 眩晕（乘风突袭 / 胖远桥·年轻气盛共用）
    PUSH_STUN: 'pushStun',
    // 通用属性裁定（EFFECT_TYPES.STAT_CHANGE）落地的数值声明 fact：供体检对照 statChange group，不进画面
    STAT_CHANGE_APPLY: 'statChangeApply',
    // 空列/残血光环（core/210 每回合 addMod group=aura）：每存活单位每回合 1 条，两值为 0 也发，供体检对照
    AURA_APPLY: 'auraApply',
    // 圣火令（modules/358 命中列加攻/命中行加防，op:mul 乘法词条）：每次 addMod 1 条，发乘率不发增量（共享乘区）
    HOLY_FLAME_APPLY: 'holyFlameApply',
    // 摄魂（core/204 applySoulDrain，op:mul 削弱型海克斯）：每回合每存活单位 1 条，发乘率（-0.30 为负，体检契约 allowNeg）
    SOUL_DRAIN_APPLY: 'soulDrainApply',
    // 背水一战（core/204 applyLastStandBonus，op:mul 残血增伤）：触发即每回合每存活单位 1 条，发乘率（atk ×(1+atkBonus)）
    LAST_STAND_APPLY: 'lastStandApply',
    // 众志成城（core/204 applyUnityBonus，op:mul 人数阶梯攻防同乘）：每回合每存活单位 2 条（攻/防各一），发乘率
    UNITY_APPLY: 'unityApply',
    // 拼命弟子（modules/340 每损失 10% 血 permanent +10% 攻击，op:mul）：每层变化 1 条，发乘率
    DESPERATE_APPLY: 'desperateApply',
    // 唐文亮冲刺·转战士（modules/315 addRoleBonus，op:add 永久职业加成）：每次冲刺 1 条，发 atk/def/maxHp 三 stat 增量
    TW_DASH_APPLY: 'twDashApply',
    XIAO_ZHAO_CARRY_APPLY: 'xiaoZhaoCarryApply',
    // 韦一笑·闪避反击吸血（WEI_HEAL）独立数值声明：此前体检只能借 dodgeFact.weiHeal 嵌套读取；纯账本不进画面（演出仍走 dodgeFact）
    WEI_DODGE_LEECH: 'weiDodgeLeech',
    METEOR_SHOWER_MAIN: 'meteorShowerMain', METEOR_SHOWER_SPLASH: 'meteorShowerSplash',
    ROUND_START: 'roundStart', ROUND_END: 'roundEnd',
    ZHANG_TAUNT: 'zhangTaunt',
    XING_FEN_EXTRA_ATTACK: 'xingFenExtraAttack', XIN_HUN_DEATH: 'xinHunDeath',
    CLAW_NO_HEAL: 'clawNoHeal', CLAW_HIT: 'clawHit',
    CLAW_EXECUTE: 'clawExecute', CLAW_HEAL: 'clawHeal',
    PHANTOM_REVEAL: 'phantomReveal', PHANTOM_CONFUSE: 'phantomConfuse',
    XUAN_MING_LINK_ATTACK: 'xuanmingLinkAttack',
    SPIDER_DEAD_TARGET: 'spiderDeadTarget', XING_FEN_GRANT: 'xingFenGrant',
    // 张三丰：生生不息（回血 + 加防）
    ENDLESS_BREATH: 'endlessBreath',
    // 张三丰：不争（仅剩一人判负）
    NO_CONTEND: 'noContend',
    // 召唤（谢逊狮子 / 灭绝召唤周芷若）
    SUMMON_UNIT: 'summonUnit',
    // 召唤物阵亡登记（core/213 resolveDeaths 与 UNIT_DEATH 同出口）：{ summonUid, summonName, camp, pos, cause, hpBefore, hpAfter }，只进 step.log
    SUMMON_DEAD: 'summonDead',
    // 谢逊幼狮成长（一回合后按位置成形为雄狮 / 母狮）
    LION_GROW: 'lionGrow',
    // 数值声明 fact（供体检对照器比对「声明 vs 账本 group 实际增量」；不进画面，只进 step.log）
    BAGUA_ARRAY: 'baguaArray',
    RAGE_ON_HIT: 'rageOnHit',
    LION_INSPIRE: 'lionInspire',
    // 何太冲三技能显性化：技能报幕行 + 头顶飘字声明。note 为战报文本；
    //   line:false 时只走飘字不落行（renderLog 返回 null，其 stageAction 照播）；floatText/floatUid 走 SKILL_FLOAT 头顶飘字
    SKILL_ANNOUNCE: 'skillAnnounce',
    // 死亡登记（core/213 resolveDeaths 唯一真实死亡出口）：{ uid, name, camp, reason, hpBefore, hpAfter }
    //   只进 step.log 供体检按 uid 归账（复活链前置/毒 DOT 致死），render 侧注册隐藏渲染器，不进画面
    UNIT_DEATH: 'unitDeath',
    // 吸星结算汇总（modules/334）：一次结算一条，{ casterUid, skillName, source, absorbedTotal:{atk,def,maxHp},
    //   beneficiaries:[{uid,name,stat,before,after}] }——beneficiaries 内同时含被吸方(负增量)与施术者(正增量)，
    //   体检按 group 'absorbed'/'absorbGain' 对账；不进画面（renderFn null）
    ABSORB_SUMMARY: 'absorbSummary',
    // 圣火令主动使用（2026-11-13）：一局一次，己方回血 / 敌方真伤+斩杀
    HEX_ACTIVE_HEAL: 'hexActiveHeal',
    HEX_ACTIVE_DMG: 'hexActiveDmg',
    // 武当弟子·太极推手（modules/347）：每次反击触发 1 条 { unitName, targetName, dmgRatio }；
    //   反击命中回血另发 1 条 { unitName, heal, dmg }。两条只进 step.log 供体检统计，不进画面。
    TAIJI_PUSH_COUNTER: 'taijiPushCounter',
    TAIJI_PUSH_HEAL: 'taijiPushHeal',
    // M97 弟子·同门同心（modules/347）：开局锁定的同门派具名精英加成 { unitName, sect, stacks, allies }
    SECT_BOND: 'sectBond',
    // 少林弟子·易筋经洗髓（modules/347）：回合开始回血 { unitName, heal } / 受击成长 { unitName, defGain, maxHpGain }
    SHAOLIN_YIJIN_HEAL: 'shaolinYijinHeal',
    SHAOLIN_YIJIN_HARDEN: 'shaolinYijinHarden'
});

/** Buff 类型：buff.key 唯一来源（与 CONFIG.BUFFS / XIAO_ZHAO_PERMANENT_BUFFS 13 项对应） */
/** @type {StringEnum} */
export const BUFF_TYPES = Object.freeze({
    FORTIFY: 'fortify', BLOODTHIRST: 'bloodthirst',
    METEOR_SHOWER: 'meteorShower', WIND_ASSAULT: 'windAssault',
    CLOUD_BODY: 'cloudBody', HOT_BLOOD: 'hotBlood',
    CARRY: 'carry', DOUBLE_STRIKE: 'doubleStrike',
    MIND_CONTROL: 'mindControl', HORSE_FORMATION: 'horseFormation',
    HOLY_FLAME: 'holyFlame',
    SOUL_DRAIN: 'soulDrain',  // 摄魂：敌方全体攻击力降低（唯一削弱型海克斯）
    HOLY_FIRE: 'holyFire',    // 圣火不熄：每局首次己方非巨马阵亡 → 下一个行动步原位复活（死亡交互型海克斯）
    LAST_STAND: 'lastStand',  // 背水一战：己方单位血量低于 35% → 攻击力 +40%
    UNITY: 'unity',           // 众志成城：按存活人数（含召唤物）阶梯加攻防；生效时人不足则召唤随机角色补员
    HLS_POWER_1: 'hlsPower1', // 寒离飒强化（专属）：立刻起蓄 + 嘲讽 + 承伤按攻击力计入 + 本回合末爆发
    // 韦一笑专属（2026-11-13）：青翼追魂——命中追加已损失生命 10% 真伤；闪避后追击（每回合 1 次）
    WEI_EXCLUSIVE: 'weiExclusive',
    // 张无忌专属三选一（2026-11-13）：开局三选一，选完锁定这局路线
    ZHANG_DESTINY: 'zhangDestiny',   // 我命由我不由天：华丽模式手动拖拽选目标
    ZHANG_RESCUE: 'zhangRescue',     // 快来护驾：一次性召唤明教带技能角色
    ZHANG_PRODIGY: 'zhangProdigy',   // 武学奇才：3 回合，被攻击触发九阳回血+融会
    // 张三丰专属（2026-11-19）：太极归一——全场生命均摊一次 + 期间受疗者攻防拉平（攻防差归零，克制张无忌融会）
    TAIJI_UNITY: 'taijiUnity',
    // 灭绝师太专属（2026-12-04）：峨眉守望——队友被攻击时她概率反击
    MIEJUE_GUARD: 'miejueGuard',
    // 成昆专属（2026-12-04）：召唤谢逊——回合开头随机三选一召唤，5 回合后谢逊识破成昆并直扣其生命 50% 真伤
    CHENG_KUN_SUMMON: 'chengKunSummon',
    // 小昭·妹专属（2026-12-04）：姊影——覆盖接下来 2 次选卡，团队海克斯按姐姐强化版生效
    SISTER_SHADOW: 'sisterShadow',
    // 金毛狮王谢逊专属（2026-12-06）：群狮血誓
    LION_VOW: 'lionVow',
    // 杨逍专属（2026-12-06）：左使令牌
    YANGXIAO_TOKEN: 'yangxiaoToken',
    // 鹿杖客 / 鹤笔翁 / 何太冲 专属海克斯（2026-12-07）
    LU_POISON_BURST: 'luZhangKePoisonBurst',
    HE_FEED_POISON: 'heBiWengFeedPoison',
    HE_LIANG_YI_LINK: 'heTaiChongLiangYiLink',
    // 唐文亮 / 空见 / 班淑娴 专属海克斯（2026-12-07）
    TANG_SELF_DAMAGE_SHIELD: 'tangSelfDamageShield',
    KONG_JIAN_SALVATION: 'kongJianSalvation',
    BAN_SHU_XIAN_GRACE: 'banShuXianGrace',
    // 少林三专属海克斯（2026-12-07）：空闻·往生 / 空智·顿悟成佛 / 空性·金刚怒目
    KONG_WEN_PASSING: 'kongWenPassing',
    KONG_ZHI_ENLIGHTEN: 'kongZhiEnlighten',
    KONG_XING_FURY: 'kongXingFury',
    // 周芷若专属（2026-12-06）：掌门傀儡——白骨爪无条件嫉妒档 + 斩杀策反
    ZHOU_PUPPET: 'zhouZhiRuoPuppet',
    // 宋青书专属（2026-12-07）：苦练成痴——每回合扣 8% 换额外行动
    SONG_TRAIN: 'songQingShuTrain',
    // 宋青书专属（2026-12-08）：舔狗——周芷若中途登场时苦练成痴的进阶形态（永久）
    SONG_LICKER: 'songLicker',
    // 胖远桥专属（2026-12-07）：偷攻莽撞——被攻击时反偷攻击者攻击力
    PANG_STEAL: 'pangSteal'
});

/** 舞台动作类型：31 翻译和 42 消费的 kind 唯一来源 */
/** @type {StringEnum} */
export const STAGE_ACTION_TYPES = Object.freeze({
    ROUND_START: 'roundStart', ROUND_END: 'roundEnd', REST: 'rest',
    ATTACK: 'attack', MISS: 'miss', DODGE: 'dodge', IMMUNE: 'immune',
    EMPTY_TARGET: 'emptyTarget', EXECUTE: 'execute', DEATH: 'death',
    SPIDER_STRIKE: 'spiderStrike', REBOUND: 'rebound',
    DOT: 'dot', HEAL: 'heal',
    POS_SWAP: 'posSwap', PUSH: 'push',
    // 标枪前压的单格滑行（载荷 fromPos/toPos）：换位滑行的单人版，不再走「步末快照重绘 = 瞬移」
    JAVELIN_MOVE: 'javelinMove',
    STAT_CHANGE: 'statChange',
    SUMMON: 'summon', DESTROY: 'destroy',
    TRANSFORM: 'transform', FLY_MODE: 'flyMode', STUN: 'stun',
    SPLASH: 'splash', BUFF_EFFECT: 'buffEffect',
    DAMAGE_FLOAT: 'damageFloat',
    HP_PCT_DANMAKU: 'hpPctDanmaku', BANNER: 'banner',
    SKILL_FLOAT: 'skillFloat',
    // 空闻·业火轮回：全场一次性火浪（画在 #battlefield 独立浮层，不逐人走舞台动作）
    BURN_FIELD: 'burnField',
    HANLISA_BURST: 'hanlisaBurst',
    RESTORE_ACTED: 'restoreActed',
    DASH: 'dash',
    // 范遥·毁容潜伏现真身：黑雾破壳 + 金圈 + 震屏（420 内联画浮层，不新建 fx 模块）
    FAN_YAO_REVEAL: 'fanYaoReveal',
    // 谢逊反噬：狮影从谢逊格扑向成昆格 + 三道爪痕 + 整屏红闪 + 棋盘震屏（420 内联画浮层）
    XIE_XUN_BETRAY: 'xieXunBetray',
    // 惑心换位·三格原地闪换：不滑行、不两两互换，三格内容原地反复闪换后一次落到终态。
    //   原先走「冒泡拆成两两 POS_SWAP」降维路径，视觉上是连做两次两格互换，每次都是闪 3 下 + 瞬移来回 + 红锁。
    MIND_SWAP: 'mindSwap',
    // 三渡·枯禅轮回：三格同时滑行轮转（带阵营色描边，不闪不锁不挤压，慢速；fx/604 animatePosCycle）
    POS_CYCLE: 'posCycle',
    // 轻量技能演出（吸星 / 现形 / 断锤 / 双面观音 / 蹦蹦挪位）：一条 cue 一个演出者，只表现不改数值
    SKILL_CUE: 'skillCue'
});

/**
 * 日志条目类型白名单：哪些「渲染后 entry.type」会上屏。
 *   唯一真源。player/504 的 switch 必须与本表同口径——
 *   以前两处各自手抄一份，改一处漏一处就漂移。
 *   加一种新的上屏类型：这里加一行；504 补一个 case（漏了跑局时由 default 分支报错）。
 *   不在此表的类型（如顶层 detail：攻盾/远程熟练）真播本就不上屏。
 */
/** @type {StringEnum} */
export const LOG_ENTRY_TYPES = Object.freeze({
    INFO: 'info',
    BUFF_SUMMON: 'buff-summon',
    BUFF_DESTROY: 'buff-destroy',
    BUFF_LEECH: 'buff-leech',
    BUFF_SPLASH: 'buff-splash',
    BUFF_BONUS: 'buff-bonus',
    BUFF_SWAP: 'buff-swap',
    BUFF_PUSH: 'buff-push',
    BUFF_SUMMARY: 'buff-summary',
    BUFF_REBOUND_FORTIFY: 'buff-rebound-fortify',
    ROUND_START: 'round-start',
    ATTACK_GROUP: 'attack-group',
    ROUND_END: 'round-end'
});

/** 轻量技能演出 cue 子类型：SKILL_CUE 载荷 kind 的唯一来源（fx/619 按此分派；不许裸字符串） */
/** @type {StringEnum} */
export const SKILL_CUE_KINDS = Object.freeze({
    ABSORB: 'absorb',           // 俞莲舟·吸星大法：细线收向他 + 被吸数值飘字 + 自身加深
    REVEAL: 'reveal',           // 圆真·现原形：碎裂环 + 换脸白闪 + 名字牌翻一下
    ATK_HALVE: 'atkHalve',      // 庄铮·断锤三式：攻击数字剥走一半
    ATK_GROW: 'atkGrow',        // 庄铮·断锤三式：每次出手回涨一格
    DISGUISE: 'disguise',       // 彭莹玉·双面观音：薄纱扫过 + 名字牌换女装名
    UNVEIL: 'unveil',           // 彭莹玉·双面观音：褪装 / 妆容碎屑
    MASK_PEEL: 'maskPeel',      // 彭莹玉·双面观音：被迷惑时面具揭落
    SUMMON_MOVE: 'summonMove',  // 张中·召唤蹦蹦：挪空位残影 + 落点轻闪
    BLAZE_BURST: 'blazeBurst',  // 炎魔狮王·炎爆：掌心凝聚火球 → 飞向目标 → 命中爆开
    DEMON_BURST: 'demonBurst',  // 魔化谢逊·魔化真伤：复用炎爆演出（同款火球飞行）
    DEMON_HEAL: 'demonHeal',     // 魔化谢逊·拍醒队友：头顶圣光 + 十字光 + 上浮光点（回血演出）
    KONG_XING_FURY: 'kongXingFury' // 空性·金刚怒目：怒目金红爆闪 + 逐目标双目金芒/冲击环/掉血飘字
});

/** Buff 特效子类型：BUFF_EFFECT stageAction 的 effectType 唯一来源（不再用裸字符串） */
/** @type {StringEnum} */
export const BUFF_EFFECT_TYPES = Object.freeze({
    SPLASH: 'splash',
    BONE_CLAW: 'boneClaw',
    ATK_BUFF: 'atkBuff',
    XIN_HUN: 'xinHun'
});

/** 飞行形态子类型：FLY_MODE stageAction 的 originalFactType 唯一来源 */
/** @type {StringEnum} */
/** 状态迁移声明类型（core/210 stateTransitions 分发键，core/208 registerStateTransition 注册校验） */
/** @type {StringEnum} */
export const STATE_TRANSITION_TYPES = Object.freeze({
    BUTTERFLY_ATTACH: 'butterflyAttach',
    BUTTERFLY_RETURN: 'butterflyReturn',
    SPIDER_FLY: 'spiderFly',
    SPIDER_DESCEND: 'spiderDescend'
});

export const FLY_MODE_TYPES = Object.freeze({
    BUTTERFLY_ATTACH: 'butterflyAttach',
    BUTTERFLY_RETURN: 'butterflyReturn',
    SPIDER_FLY: 'spiderFly',
    SPIDER_RETURN: 'spiderReturn'
});

/**
 * 机制类型：content 里 characters.*.mechanics 顶层条目 type 的唯一来源。
 * 全部由 core/219 注册表承接——必须经 registerMechanicHandler 注册（modules/307、六大派精英 309~316、机制模块 301 系），
 * core/216 安装期查不到注册即抛错（漏注册=开局炸，不静默）。2026-10-14 起无「core/216 本地安装器」例外组。
 */
/** @type {StringEnum} */
export const MECHANIC_TYPES = Object.freeze({
    // 通用/六大派（六大派精英 309~316、机制模块 301 系）
    CHAIN_CLAW: 'chainClaw',           // 周芷若·九阴白骨爪连锁（modules/309）
    KU_LIAN: 'kuLian',                 // 宋青书·苦练（modules/310）
    XIN_HUN: 'xinHun',                 // 宋青书·新婚（modules/310）
    XING_FEN: 'xingFen',               // 宋青书·性奋（modules/310）
    DOT_TICK: 'dotTick',               // 通用 DOT 逐回合扣血（modules/331）
    DAMAGE_REFLECT: 'damageReflect',   // 反伤弟子·反伤护盾（modules/331）
    FOLLOW_ATTACK: 'followAttack',     // 灭绝师太·跟随攻击（modules/313）
    // 元朝朝廷（modules/307）
    LINK_ATTACK: 'linkAttack',         // 玄冥二老联动（modules/307）
    PHANTOM_DISGUISE: 'phantomDisguise', // 成昆·幻影伪装（modules/307）
    BAG_TRAP: 'bagTrap',               // 说不得·布袋（普通兵机制，modules/325-elite-mingjiao-shuobude）
    CRAZY: 'crazy',                    // 周颠·癫（普通兵机制，modules/333-elite-mingjiao-crazy）
    STAT_ABSORB: 'statAbsorb',         // 武当莲舟·吸星（普通兵机制，modules/334-common-absorb）
    HEAL_ALLY_ON_HIT: 'healAllyOnHit', // 峨眉素问·妙手回春（普通兵机制，modules/335-common-heal-ally）
    // 本轮新增四角色（modules/336~339）
    YUANZHEN_REVEAL: 'yuanzhenReveal', // 少林圆真·现原形（modules/336）
    DUAN_CHUI: 'duanChui',             // 庄铮·断锤三式（modules/337）
    DOUBLE_FACE: 'doubleFace',         // 彭莹玉·双面观音（modules/338）
    SUMMON_BENGBENG: 'summonBengBeng', // 张中·召唤蹦蹦（modules/339）
    // M97 机制弟子（modules/340）
    WOODEN_DUMMY: 'woodenDummy',       // 木桩弟子：攻击全转防御、同列队友被选中时由木桩代受
    DESPERATE: 'desperate',            // 拼命弟子：免疫治疗、每损失 10% 生命永久 +10% 攻击
    ANTI_POISON: 'antiPoison',         // 防化弟子：全场毒素无效化，每次拦毒给明教全体回 3% 最大生命
    // 空智（modules/341）
    WU_CHI: 'wuChi',                   // 武痴：场上他人攻防单次变化 ≥2 → 30% 随机顿悟
    STEAL_SKILL: 'stealSkill',         // 11门绝技：每回合偷敌方一条 mechanic 声明
    // 第6关·少林三渡正三角（modules/342）
    MONK_FIXED_BUFF: 'monkFixedBuff',   // 三渡固定被动：防御+40% / 每回合两次攻击 / 闪避+25%
    BLAZE_LION_KING: 'blazeLionKing',   // 炎魔狮王：锁死不动，每回合随机一发炎爆（28 真伤）
    DEMON_XIEXUN: 'demonXiexun',        // 魔化谢逊（第6关倒三角·枯禅轮回阵）：锁死不动，收尾全场 2×28 真伤，驱动三渡轮转
    // 六大派弱精英随机混入（modules/343）
    KONG_WEN_FIRE: 'kongWenFire',       // 空闻·业火轮回：任一角色阵亡 → 全场按当前生命 10% 焚身，3 次后觉醒
    BAN_SHU_XIAN_POISON: 'banShuXianPoison', // 班淑娴·妒心奇毒：每回合毒攻击最高者（减防 20% + 每回合 4% 最大生命）
    FAN_YAO_LURK: 'fanYaoLurk',              // 范遥·毁容潜伏
    LENG_QIAN_REBOUND: 'lengQianRebound',    // 冷谦·冷面寒铁
    HU_QING_NIU_FIELD: 'huQingNiuField',     // 胡青牛·见死不救
    KONG_XING_CLAW: 'kongXingClaw',          // 空性·以武会友（M100 六大派普通兵）
    TAIJI_PUSH: 'taijiPush',                 // 武当弟子·太极推手（M97 六大派机制弟子）
    KONGTONG_QI_SHANG: 'kongtongQiShang',    // 崆峒弟子·七伤拳（M97 六大派机制弟子）
    EMEI_SWORD_INTENT: 'emeiSwordIntent',    // 峨眉弟子·峨眉剑意（M97 六大派机制弟子）
    SECT_BOND: 'sectBond',                   // M97 弟子·同门同心（同门派具名精英数量 → 弟子属性成长）
    SHAOLIN_YI_JIN: 'shaolinYiJin'           // 少林弟子·易筋经洗髓（回合回血 + 受击叠防/血上限）
});

/**
 * 技能分类的 8 个角度：名字与 `文件汇总20260730/12 协议与准则/19 技能分类体系.md` §1 总表一一对应。
 *   作用：MECHANIC_META 每条用 `angles` 声明「这个机制实际绑在哪些角度上」，由
 *   tests/mechanic-meta-coverage.mjs 第 6 组判据拿 ANGLE_SIGNALS 反查 trigger 是否支撑。
 *   禁止新增第 9 个（19 号 §4.1：现有信号装得下 8 个角度）。
 */
/** @type {StringEnum} */
export const ANGLE_TYPES = Object.freeze({
    ATTACK: 'attack',       // 攻击 / 出手：这一回合真的挥出去了（不看打没打中、掉不掉血）
    HIT: 'hit',             // 命中：这一下有没有落到对方身上
    DAMAGE: 'damage',       // 伤害：让对方实际掉了多少血（含真伤、含自损）
    SUSTAIN: 'sustain',     // 治疗 / 吸血：谁的血条往上走了
    SHIELD: 'shield',       // 护盾 / 免疫：这一下被拦下来、伤害归零
    STATE: 'state',         // 控制 / 状态：某个单位的状态被改了（眩晕/禁疗/毒层/变身/换位/飞天）
    TRIGGER: 'trigger',     // 触发 / 被动：等到了别人给的时机，自己动了一次
    VALIDATE: 'validate'    // 验证：这一下能不能发生（选得到吗、算得出吗、会不会被拦）
});
