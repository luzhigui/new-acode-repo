// infra/106-battle-enums.js — 全局枚举、类型常量与白名单唯一真源
// 预估字节数：约 108.6 KB（111252 字节）
export const VER = 'infra/106-battle-enums.js V1.17.1';

/** 事实类型：所有 factType 字符串的唯一来源 */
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
    // 反伤弟子·反伤护盾（2026-11-04 补弹幕）：{ unitUid=攻击者(飘字落点), sourceName=反伤弟子, rebound }
    DISCIPLE_REBOUND: 'discipleRebound',
    METEOR_SPLASH_GROWTH: 'meteorSplashGrowth',
    WARRIOR_EXECUTE: 'warriorExecute',
    BLOOD_THIRST_LEECH: 'bloodthirstLeech', HOT_BLOOD_HEAL: 'hotBloodHeal', FLYER_REGEN: 'flyerRegen',
    // 通用回血事实：字段固定 { unitUid, heal, hpBefore, hpAfter, label, icon }。
    // 引擎侧统一走 core/16 的 emitHeal() 发射 → 弹幕/日志自动接上；新增回血机制不再需要逐条登记翻译表。
    HEAL: 'heal',
    WIND_ASSAULT_SPLASH: 'windAssaultSplash', WIND_ASSAULT_PUSH: 'windAssaultPush',
    WIND_ASSAULT_FAIL: 'windAssaultFail',
    // 击退退无可退 → 眩晕（乘风突袭 / 胖远桥·年轻气盛共用）
    PUSH_STUN: 'pushStun',
    // 通用属性裁定（EFFECT_TYPES.STAT_CHANGE）落地的数值声明 fact：供体检对照 statChange group，不进画面
    STAT_CHANGE_APPLY: 'statChangeApply',
    // 空列/残血光环（core/11 每回合 addMod group=aura）：每存活单位每回合 1 条，两值为 0 也发，供体检对照
    AURA_APPLY: 'auraApply',
    // 圣火令（core/14 命中列加攻/命中行加防，op:mul 乘法词条）：每次 addMod 1 条，发乘率不发增量（共享乘区）
    HOLY_FLAME_APPLY: 'holyFlameApply',
    // 摄魂（core/04 applySoulDrain，op:mul 削弱型海克斯）：每回合每存活单位 1 条，发乘率（-0.30 为负，体检契约 allowNeg）
    SOUL_DRAIN_APPLY: 'soulDrainApply',
    // 背水一战（core/04 applyLastStandBonus，op:mul 残血增伤）：触发即每回合每存活单位 1 条，发乘率（atk ×(1+atkBonus)）
    LAST_STAND_APPLY: 'lastStandApply',
    // 众志成城（core/04 applyUnityBonus，op:mul 人数阶梯攻防同乘）：每回合每存活单位 2 条（攻/防各一），发乘率
    UNITY_APPLY: 'unityApply',
    // 拼命弟子（modules/340 每损失 10% 血 permanent +10% 攻击，op:mul）：每层变化 1 条，发乘率
    DESPERATE_APPLY: 'desperateApply',
    // 唐文亮冲刺·转战士（modules/26 addRoleBonus，op:add 永久职业加成）：每次冲刺 1 条，发 atk/def/maxHp 三 stat 增量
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
    DEMON_HEAL: 'demonHeal'      // 魔化谢逊·拍醒队友：头顶圣光 + 十字光 + 上浮光点（回血演出）
});

/** Buff 特效子类型：BUFF_EFFECT stageAction 的 effectType 唯一来源（不再用裸字符串） */
export const BUFF_EFFECT_TYPES = Object.freeze({
    SPLASH: 'splash',
    BONE_CLAW: 'boneClaw',
    ATK_BUFF: 'atkBuff',
    XIN_HUN: 'xinHun'
});

/** 飞行形态子类型：FLY_MODE stageAction 的 originalFactType 唯一来源 */
export const FLY_MODE_TYPES = Object.freeze({
    BUTTERFLY_ATTACH: 'butterflyAttach',
    BUTTERFLY_RETURN: 'butterflyReturn',
    SPIDER_FLY: 'spiderFly',
    SPIDER_RETURN: 'spiderReturn'
});

/**
 * 机制类型：content 里 characters.*.mechanics 顶层条目 type 的唯一来源。
 * 全部由 core/18 注册表承接——必须经 registerMechanicHandler 注册（modules/25、26、30），
 * core/15 安装期查不到注册即抛错（漏注册=开局炸，不静默）。2026-10-14 起无「core/15 本地安装器」例外组。
 */
export const MECHANIC_TYPES = Object.freeze({
    // 通用/六大派（modules/26、30）
    CHAIN_CLAW: 'chainClaw',           // 周芷若·九阴白骨爪连锁（modules/26）
    KU_LIAN: 'kuLian',                 // 宋青书·苦练（modules/26）
    XIN_HUN: 'xinHun',                 // 宋青书·新婚（modules/26）
    XING_FEN: 'xingFen',               // 宋青书·性奋（modules/26）
    DOT_TICK: 'dotTick',               // 通用 DOT 逐回合扣血（modules/30）
    DAMAGE_REFLECT: 'damageReflect',   // 反伤弟子·反伤护盾（modules/30）
    FOLLOW_ATTACK: 'followAttack',     // 灭绝师太·跟随攻击（modules/26）
    // 元朝朝廷（modules/25）
    LINK_ATTACK: 'linkAttack',         // 玄冥二老联动（modules/25）
    PHANTOM_DISGUISE: 'phantomDisguise', // 成昆·幻影伪装（modules/25）
    BAG_TRAP: 'bagTrap',               // 说不得·布袋（普通兵机制，modules/27elite-mingjiao-shuobude）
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

// 能力标签（2026-12-16 战斗能力框架第 2 层）：每条机制/技能/组件"实际做了什么"的受控词表。
//   消费方 = tests/mechanic-meta-coverage.mjs（tags 非空数组 + 值必须在表内）；
//   与 angles（观察角度）互补：angles 说"从哪看"，tags 说"是什么效果"。
export const CAPABILITY_TAGS = Object.freeze({
    DAMAGE: 'damage',           // 造成伤害
    TRUE_DAMAGE: 'trueDamage',  // 真实伤害
    AOE: 'aoe',                 // 范围（多目标）
    DOT: 'dot',                 // 持续伤害/毒
    HEAL: 'heal',               // 治疗/回血
    SHIELD: 'shield',           // 护盾/减伤/保护
    BUFF: 'buff',               // 属性或状态增益
    DEBUFF: 'debuff',           // 属性或状态减益
    CONTROL: 'control',         // 强控：眩晕/定身/禁疗/关押
    CHARM: 'charm',             // 魅惑/惑心/混乱
    IMMUNITY: 'immunity',       // 免疫/霸体/免控
    SUMMON: 'summon',           // 召唤/造物
    MOBILITY: 'mobility',       // 位移/换位/击退
    ACTION: 'action',           // 行动权/额外行动
    SELF_HARM: 'selfHarm',      // 自损/自伤代价
    LIFESTEAL: 'lifesteal',     // 吸血/吸取
    EXECUTE: 'execute',         // 斩杀/血线处决
    STACK: 'stack',             // 叠层/成长
    REVIVE: 'revive',           // 复活/免死
    MARK: 'mark'                // 标记/锁定
});

/**
 * 机制属性表（MECHANIC_META）：每个机制的行为契约，不是分类标签——每一栏都有消费方。
 *   消费方：label/stealable → modules/341 偷学取名与候选；trigger → 挂哪个信号钩子；
 *           priority → 同信号内执行层（infra/101 EXECUTION_LAYER）；damageType → 该机制造成哪种伤害；
 *           consumeAction → core/209 PASSIVE_ATTACK_POLICY；onScreen → fact 是否上屏 / render。
 * 分期：V1.12.9 起 MECHANIC_TYPES 36 条已全部建档（原只填 5 条代表性机制）。
 *   V1.13.0 起 trigger/priority/damageType 三栏一律引用真枚举（SIGNAL_TYPES / EXECUTION_LAYER / DAMAGE_TYPES），
 *   由 tests/mechanic-meta-coverage.mjs 守门，禁止再填自定义词；每条 trigger 上方注释给出 modules 注册证据。
 *   stacking 判据：有显式层数字段且效果随层数变化 → stack；时长被顺延 → refresh；
 *   整场/整回合只一次的开关 → once；只是「重复触发」而无层数 → na。
 *   枚举口径：
 *     trigger：SIGNAL_TYPES 的实际值（如 afterDamageApplied）。一个机制挂多个信号用数组，
 *              与 priority 等长一一对应。唯一合法非信号值 = 字面量 'always'
 *              （机制没有任何信号钩子、install 期常驻生效），守门单独放行；其它非信号值一律红。
 *     priority：数字，取 EXECUTION_LAYER 的实际值；数组与 trigger 等长；
 *              trigger 为 'always'（无钩子）时填 'na'。
 *     signalKeys：SIGNAL_TYPES 的**键名**数组，与 trigger 一一对应（同长度、同顺序、允许重复），
 *              trigger='always' 填 []。消费方 = modules 注册钩子时的 when：
 *              `when: SIGNAL_TYPES[MECHANIC_META[MECHANIC_TYPES.X].signalKeys[i]]`（priority 同理取本表）——
 *              这样「挂哪个信号 / 第几层」只有本表一处真源，模块里不再手写信号常量与层号。
 *              守门 tests/mechanic-meta-coverage.mjs：长度必须等于 trigger，且 SIGNAL_TYPES[key] 必须等于 trigger[i]。
 *     damageType：DAMAGE_TYPES 的实际值；该机制不造成伤害（纯属性 / 治疗 / 免疫 / 关押）填 'na'。
 *     targetRelation：目标语义（2026-12-16「给谁」）——该机制/技能/组件实际作用的目标相对其持有者的关系：
 *       'self'（只作用自己）/ 'ally'（自己那队，含队友）/ 'enemy'（对方那队）/ 数组（多档并存，如癫 ['ally','enemy']）/
 *       '待核'（另用 targetRelationNote 写清缺什么）。判不出来先标 '待核'，禁止留空。
 *       消费方 = tests/mechanic-meta-coverage.mjs 守门（值合法 + 与 targetRule 一致）；运行期关系查询走
 *       core/203 resolveTargetRelation(unit, side)（_charmedBy / _betrayedBy 优先按施加者算）。
 *     tags：能力标签（CAPABILITY_TAGS 的值的非空数组）——"实际做了什么"的受控词表（damage/heal/shield/buff/
 *       debuff/control/charm/summon/...）。消费方 = tests/mechanic-meta-coverage.mjs（非空数组 + 值合法），
 *       机制/技能/组件三类条目全部必填。
 *     targetRule：选敌规则（TARGET_RULES 的值）——"怎么挑目标"（defaultEnemy/lowestHp/highestHpPct/
 *       allAllies/eventTarget/specific/randomAny...）。与 targetRelation 互通：规则方向必须与关系一致；
 *       content 声明了 targetRule 的角色，其能力档案必须含同名规则。消费方 = tests/mechanic-meta-coverage.mjs。
 *     stacking：stack 叠层 / refresh 刷新时长 / once 只触发一次 / na 不适用（重复触发≠叠层）
 *       ⚠ live 状态（2026-12-12 如实标注）：stacking 目前**仅档案、无消费方**——运行期没有任何代码读这一栏，
 *       也没有守门判据校验它，纯供人查阅机制语义用。别把它当门禁，也别据此推断战斗行为；
 *       要让它成为真契约，得先有消费方，再在 tests/mechanic-meta-coverage.mjs 加判据。
 *     consumeAction：yes 耗行动权 / no 不耗 / conditional 视情况
 *       消费方 = core/209 PASSIVE_ATTACK_POLICY（反馈：consumeAction='no' 不允许配 policy=「允许链式」），
 *       守门见 tests/mechanic-meta-coverage.mjs 第 3 组判据（机制→209 reason 的映射见该文件 MECHANIC_209_REASON）。
 *     onScreen：fact 有 fact 上屏 / logOnly 只战报 / none 纯内部
 *       消费方 = infra/107 FACT_SPECS：标 'fact' 的机制产出的 factType 必须全部在 FACT_SPECS 登记，
 *       守门见 tests/mechanic-meta-coverage.mjs 第 4 组判据。
 *     factTypes：该机制自己产出的 fact 清单，写 FACT_TYPES 的**键名**（如 'SKILL_ANNOUNCE'，不是 'skillAnnounce'）；
 *       空数组 [] = 该机制不产 fact（如 FOLLOW_ATTACK / WOODEN_DUMMY / KONGTONG_QI_SHANG）。
 *       每条上方注释给出处 modules/xxx.js:行号。守门（V1.4.0 第 4 组）：① 键名必须在 FACT_TYPES 且在
 *       FACT_SPECS 登记；② 反向验证——键名必须在该机制模块文件里真实出现（SKILL_ANNOUNCE 认
 *       pushSkillAnnounce(...)；动态 FACT_TYPES[decl.factKey] 认 content/001 的 factKey 声明）；
 *       ③ onScreen='fact' 的机制必须非空。模块扫描（handler+helper 深度 2）已降级为「仅提示」反查工具。
 *     angles：该机制绑在 8 角度（ANGLE_TYPES，见 19 号文档 §1）的哪几个上——数组，至少 1 个。
 *       判据是「实际绑在什么信号上」，不是描述文字：声明某角度 → trigger 里必须至少有一条信号
 *       落在 ANGLE_SIGNALS[该角度] 内（对照表见本文件 ANGLE_SIGNALS，来源 19 号 §1 + §4.2 合并缺口）。
 *       trigger='always'（无钩子）的条目不做信号对齐，只校验枚举与非空。
 *       填不出（该角度在实现里没有独立信号承载）时保留角度但加 `anglePending`：一句话写清缺什么；
 *       守门跳过该条的信号对齐、单独列清单，不判红。禁止瞎填或留空数组。
 */
export const MECHANIC_META = Object.freeze({
    // 反伤弟子·反伤：承伤后按比例反弹（modules/331 afterDamageApplied）
    [MECHANIC_TYPES.DAMAGE_REFLECT]: {
        label: '反伤',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['damage'],
        targetRule: 'eventTarget',
        requires: 'damage', stealable: true,
        angles: [ANGLE_TYPES.DAMAGE, ANGLE_TYPES.TRIGGER],
        // 证据：modules/331 DAMAGE_REFLECT → registerSettlementHook(afterDamageApplied, L.AFTER_DAMAGE_APPLIED.REBOUND=35)
        //   + 抑疗递减(onRoundStart, L.ROUND_START.XUANMING_POISON=10)（modules/331-custom-effects.js:122）
        trigger: ['afterDamageApplied', 'onRoundStart'], priority: [35, 10], damageType: 'reflect',
        signalKeys: ['AFTER_DAMAGE_APPLIED', 'ON_ROUND_START'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/331-custom-effects.js:115
        factTypes: ['DISCIPLE_REBOUND']
    },
    // 庄铮·断锤三式：致命伤保命 + 反击退避，一场只触发一次（modules/337，_duanChuiTriggered）
    [MECHANIC_TYPES.DUAN_CHUI]: {
        label: '断锤三式',
        kind: 'mechanic',
        targetRelation: ['self', 'enemy'],
        tags: ['damage', 'buff'],
        targetRule: 'eventTarget',
        requires: ['action', 'passive'], stealable: true,
        angles: [ANGLE_TYPES.VALIDATE, ANGLE_TYPES.ATTACK, ANGLE_TYPES.STATE],
        // 证据：modules/337 duanChuiHandler：BEFORE_DAMAGE_APPLY(SPIDER_IMMUNE+1=101) / CLAW_HIT_APPLIED(5) /
        //   EXECUTE_APPLIED(5) / AFTER_ATTACK_IMMUNE(XINGFEN_EXTRA+5=45) / AFTER_ATTACK(PANG_TAUNT+5=40) /
        //   ON_UNIT_STATE_CHANGE(5 ×2：337:261 击晕、337:272 被送回)
        trigger: ['beforeDamageApply', 'clawHitApplied', 'executeApplied', 'afterAttackImmune', 'afterAttack', 'onUnitStateChange', 'onUnitStateChange'],
        priority: [101, 5, 5, 45, 40, 5, 5], damageType: 'formula',
        signalKeys: ['BEFORE_DAMAGE_APPLY', 'CLAW_HIT_APPLIED', 'EXECUTE_APPLIED', 'AFTER_ATTACK_IMMUNE', 'AFTER_ATTACK', 'ON_UNIT_STATE_CHANGE', 'ON_UNIT_STATE_CHANGE'],
        stacking: 'once', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/337-elite-mingjiao-zhuangzheng.js:195/245
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 三渡·固定被动：install 即挂常驻状态（免疫控制 + 队伍圣火不熄），无播报（modules/342）
    [MECHANIC_TYPES.MONK_FIXED_BUFF]: {
        label: '三渡固定被动',
        kind: 'mechanic',
        targetRelation: ['self', 'ally'],
        tags: ['buff'],
        targetRule: 'allAllies',
        requires: 'damage', stealable: false,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.HIT, ANGLE_TYPES.ATTACK],
        // 证据：modules/342 monkFixedBuffHandler：ON_ROUND_START(22/19/18/21 + 流云身法 22 = 5 个) / afterDamageApplied(24) /
        //   AFTER_ATTACK(20) / AFTER_MISS(20)——同信号每个钩子逐个登记（trigger 允许重复值，priority 一一对应）
        trigger: ['onRoundStart', 'onRoundStart', 'onRoundStart', 'onRoundStart', 'onRoundStart', 'afterDamageApplied', 'afterAttack', 'afterMiss'],
        priority: [22, 19, 18, 22, 21, 24, 20, 20], damageType: 'reflect',
        signalKeys: ['ON_ROUND_START', 'ON_ROUND_START', 'ON_ROUND_START', 'ON_ROUND_START', 'ON_ROUND_START', 'AFTER_DAMAGE_APPLIED', 'AFTER_ATTACK', 'AFTER_MISS'],
        stacking: 'na', consumeAction: 'yes', onScreen: 'fact',
        // 出处：modules/342-elite-sixsects-san-du.js:273/299/217
        factTypes: ['FORTIFY_REBOUND', 'DOUBLE_STRIKE', 'SKILL_ANNOUNCE']
    },
    // 周芷若·九阴白骨爪：普攻命中后追打连锁爪（modules/310 AFTER_ATTACK）；
    //   每次命中追加一爪属「重复触发」，不是同状态叠层，故 stacking=na（上限由 chainProcMax 参数控制）
    [MECHANIC_TYPES.CHAIN_CLAW]: {
        label: '九阴白骨爪',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['damage', 'debuff'],
        targetRule: 'lowestHp',
        requires: 'action', stealable: true,
        angles: [ANGLE_TYPES.ATTACK, ANGLE_TYPES.HIT],
        // 证据：modules/310 chainClawHandler → eventBus.on(AFTER_ATTACK, L.AFTER_ATTACK.CLAW=40)
        trigger: 'afterAttack', priority: 40, damageType: 'true',
        signalKeys: ['AFTER_ATTACK'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/310-elite-sixsects-songqingshu.js:313/327/348/352/342
        factTypes: ['CLAW_HIT', 'CLAW_EXECUTE', 'CLAW_HEAL', 'CLAW_NO_HEAL', 'SKILL_ANNOUNCE']
    },
    // 张中·召唤蹦蹦：回合开始召唤 / 攻击命中召唤 / 死亡补召 三处触发（modules/339）——多时机用数组
    [MECHANIC_TYPES.SUMMON_BENGBENG]: {
        label: '召唤蹦蹦',
        kind: 'mechanic',
        targetRelation: ['ally', 'enemy'],
        tags: ['summon', 'damage', 'dot'],
        targetRule: 'defaultEnemy',
        requires: 'damage', stealable: true,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.ATTACK, ANGLE_TYPES.HIT],
        // 证据：modules/339 summonBengBengHandler：ON_ROUND_START(XIE_SUMMON=16 / XUANMING_POISON+2=12) /
        //   AFTER_ATTACK(FOLLOW_ATTACK+5=50) / ON_UNIT_DEATH(HOLY_FIRE+2=42 / BENG_SUMMON=41) /
        //   afterDamageApplied(SHIELD_DEFEND+1=31)
        trigger: ['onRoundStart', 'afterAttack', 'onUnitDeath', 'afterDamageApplied', 'onRoundStart', 'onUnitDeath'],
        priority: [16, 50, 42, 31, 12, 41], damageType: 'dot',
        signalKeys: ['ON_ROUND_START', 'AFTER_ATTACK', 'ON_UNIT_DEATH', 'AFTER_DAMAGE_APPLIED', 'ON_ROUND_START', 'ON_UNIT_DEATH'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/339-elite-mingjiao-zhangzhong.js:39/133
        factTypes: ['SUMMON_UNIT', 'SKILL_ANNOUNCE']
    },

    // ── 宋青书（modules/310） ──
    // 苦练：ON_ROUND_START 给全队挂 permanent addMod + BEFORE_ACTION_SELECT 抬优先出手
    [MECHANIC_TYPES.KU_LIAN]: {
        label: '苦练',
        kind: 'mechanic',
        targetRelation: 'ally',
        tags: ['buff'],
        targetRule: 'allAllies',
        requires: 'passive', stealable: true,
        angles: [ANGLE_TYPES.TRIGGER],
        // 证据：modules/310 kuLianHandler：eventBus.on(ON_ROUND_START, L.ROUND_START.KULIAN_BUFF=10) /
        //   eventBus.on(BEFORE_ACTION_SELECT, L.BEFORE_ACTION.KULIAN_PRIORITY=10)
        trigger: ['onRoundStart', 'beforeActionSelect'], priority: [10, 10], damageType: 'na',
        signalKeys: ['ON_ROUND_START', 'BEFORE_ACTION_SELECT'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/310-elite-sixsects-songqingshu.js:384/388
        factTypes: ['KU_LIAN_PRIORITY', 'KU_LIAN']
    },
    // 新婚：自身命中后扣周芷若血并给她 push 一层 _kuaiLeStack（层数累加）→ stack
    [MECHANIC_TYPES.XIN_HUN]: {
        label: '新婚',
        kind: 'mechanic',
        targetRelation: ['enemy', 'ally'],
        tags: ['damage', 'selfHarm', 'buff'],
        targetRule: 'eventTarget',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.HIT],
        // 证据：modules/310 xinHunHandler → eventBus.on(AFTER_DAMAGE_APPLIED, L.AFTER_DAMAGE_APPLIED.XINGFEN=40)
        trigger: 'hitConfirmed', priority: 40, damageType: 'na',
        signalKeys: ['HIT_CONFIRMED'],
        stacking: 'stack', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/310-elite-sixsects-songqingshu.js:415/416
        factTypes: ['XIN_HUN', 'XIN_HUN_DEATH']
    },
    // 性奋：回合开始授予次数 + 命中后/被免疫后额外一击 + 未命中重试（重复触发，次数消耗非叠层）
    [MECHANIC_TYPES.XING_FEN]: {
        label: '性奋',
        kind: 'mechanic',
        targetRelation: ['enemy', 'self'],
        tags: ['action', 'buff', 'selfHarm'],
        targetRule: 'eventTarget',
        requires: 'action', stealable: true,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.ATTACK, ANGLE_TYPES.HIT],
        // 证据：modules/310 xingFenHandler：ON_ROUND_START(XINGFEN_GRANT=10) / AFTER_ATTACK(XINGFEN_EXTRA=40) /
        //   AFTER_ATTACK_IMMUNE(XINGFEN_EXTRA=40) / AFTER_MISS(XINGFEN_RETRY=50)
        trigger: ['onRoundStart', 'afterAttack', 'afterAttackImmune', 'afterMiss'],
        priority: [10, 40, 40, 50], damageType: 'formula',
        signalKeys: ['ON_ROUND_START', 'AFTER_ATTACK', 'AFTER_ATTACK_IMMUNE', 'AFTER_MISS'],
        stacking: 'na', consumeAction: 'yes', onScreen: 'fact',
        // 出处：modules/310-elite-sixsects-songqingshu.js:219/207/447/472/435
        factTypes: ['XING_FEN_GRANT', 'KUAI_LE_HEAL', 'XING_FEN_EXTRA_ATTACK', 'XING_FEN_RETRY', 'XING_FEN_COST']
    },

    // ── 通用 / 六大派（modules/331、308、313） ──
    // 通用 DOT 逐回合：ON_ROUND_START 按 state[stateKey].stacks 倍乘扣血 → stack
    [MECHANIC_TYPES.DOT_TICK]: {
        label: '持续伤害',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['dot', 'damage'],
        targetRule: 'eventTarget',
        requires: 'passive', stealable: true,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.DAMAGE],
        // 待核：damage 角度缺独立可挂钩信号——DOT 只在 onRoundStart 直扣血，HP_LOSS_APPLIED 是出口广播（19 号 §4.2-4）
        anglePending: 'damage 缺信号：钩子在 onRoundStart，HP_LOSS_APPLIED 只是出口广播',
        // 证据：modules/331 DOT_TICK → registerSettlementHook(ON_ROUND_START, L.ROUND_START.XUANMING_POISON=10)
        trigger: 'onRoundStart', priority: 10, damageType: 'dot',
        signalKeys: ['ON_ROUND_START'],
        stacking: 'stack', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/331-custom-effects.js:24（动态 FACT_TYPES[decl.factKey]）
        factTypes: ['XUAN_MING_DOT']
    },
    // 灭绝师太·跟随攻击：队友命中后概率跟随一击（actedMode restore，不占行动权）；
    //   只往 group.data.entries 推 info 行，未推 fact
    [MECHANIC_TYPES.FOLLOW_ATTACK]: {
        label: '跟随攻击',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['damage', 'action'],
        targetRule: 'eventTarget',
        requires: 'action', stealable: true,
        angles: [ANGLE_TYPES.ATTACK, ANGLE_TYPES.HIT],
        // 证据：modules/313 followAttackHandler → registerSettlementHook(AFTER_ATTACK, L.AFTER_ATTACK.FOLLOW_ATTACK=45)
        trigger: 'afterAttack', priority: 45, damageType: 'formula',
        signalKeys: ['AFTER_ATTACK'],
        stacking: 'na', consumeAction: 'no', onScreen: 'logOnly',
        // 出处：modules/313-elite-sixsects-miejueshitai.js:256（只推 group.data.entries info 行，无 fact）
        factTypes: []
    },

    // ── 元朝朝廷（modules/307） ──
    // 玄冥联动：自身命中后带动搭档补一击（_linkTriggered 每击去重，防乒乓）
    [MECHANIC_TYPES.LINK_ATTACK]: {
        label: '玄冥联动',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['damage', 'action'],
        targetRule: 'eventTarget',
        requires: 'action', stealable: true,
        angles: [ANGLE_TYPES.ATTACK, ANGLE_TYPES.HIT],
        // 证据：modules/307 linkAttackHandler → registerSettlementHook(AFTER_ATTACK, L.AFTER_ATTACK.XUANMING_LINK=10)
        trigger: 'afterAttack', priority: 10, damageType: 'formula',
        signalKeys: ['AFTER_ATTACK'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/307-elite-imperial.js:114
        factTypes: ['XUAN_MING_LINK_ATTACK']
    },
    // 幻影伪装：命中回血 + 攻击后重 roll 模仿，另挂 BEFORE_SELECT_TARGET 常驻干扰敌方选目标
    [MECHANIC_TYPES.PHANTOM_DISGUISE]: {
        label: '幻影伪装',
        kind: 'mechanic',
        targetRelation: ['self', 'ally', 'enemy'],
        tags: ['heal', 'charm', 'buff'],
        targetRule: 'eventTarget',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.HIT, ANGLE_TYPES.ATTACK, ANGLE_TYPES.VALIDATE],
        // 证据：modules/307 phantomDisguiseHandler：afterDamageApplied(DISGUISE=40) / BEFORE_SELECT_TARGET(DISGUISE=30、
        //   PHANTOM_CLEAR=25) / AFTER_ATTACK(PHANTOM_REROLL=20) / AFTER_MISS(PHANTOM_REROLL=20)
        trigger: ['hitConfirmed', 'beforeSelectTarget', 'beforeSelectTarget', 'afterAttack', 'afterMiss'],
        priority: [40, 30, 25, 20, 20], damageType: 'na',
        signalKeys: ['HIT_CONFIRMED', 'BEFORE_SELECT_TARGET', 'BEFORE_SELECT_TARGET', 'AFTER_ATTACK', 'AFTER_MISS'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/307-elite-imperial.js:198/237/246
        factTypes: ['PHANTOM_DISGUISE_HEAL', 'PHANTOM_REVEAL', 'PHANTOM_CONFUSE']
    },

    // ── 普通兵机制（modules/317、333、334、335） ──
    // 说不得·布袋：命中装袋 / 回合末放出 / 回合开始重新上锁（bag 是关押状态，不是层数）
    [MECHANIC_TYPES.BAG_TRAP]: {
        label: '布袋',
        kind: 'mechanic',
        targetRelation: ['ally', 'enemy'],
        tags: ['control', 'shield', 'buff'],
        targetRule: 'specific',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.HIT, ANGLE_TYPES.TRIGGER],
        // 证据：modules/325 bagTrapHandler：afterDamageApplied(LEECH+3=43) / ON_ROUND_END(BAG_TRAP_RELEASE=20) /
        //   ON_ROUND_START(BAG_TRAP_READY=20)
        trigger: ['hitConfirmed', 'onRoundEnd', 'onRoundStart'],
        priority: [43, 20, 20], damageType: 'na',
        signalKeys: ['HIT_CONFIRMED', 'ON_ROUND_END', 'ON_ROUND_START'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/325-elite-mingjiao-shuobude.js:92/114/121/181
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 周颠·癫：选敌随机（自身行动）+ 命中后传染 + 死亡传递；传染是「移动」且互斥不叠加
    [MECHANIC_TYPES.CRAZY]: {
        label: '癫',
        kind: 'mechanic',
        targetRelation: ['ally', 'enemy'],
        tags: ['charm', 'control'],
        targetRule: 'randomAny',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.VALIDATE, ANGLE_TYPES.HIT, ANGLE_TYPES.ATTACK, ANGLE_TYPES.TRIGGER],
        // 证据：modules/333 crazyHandler：BEFORE_SELECT_TARGET(20) / afterDamageApplied(1) /
        //   AFTER_ATTACK_IMMUNE(10) / ON_UNIT_DEATH(1)
        trigger: ['beforeSelectTarget', 'hitConfirmed', 'afterAttackImmune', 'onUnitDeath'],
        priority: [20, 1, 10, 1], damageType: 'na',
        signalKeys: ['BEFORE_SELECT_TARGET', 'HIT_CONFIRMED', 'AFTER_ATTACK_IMMUNE', 'ON_UNIT_DEATH'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/333-elite-mingjiao-crazy.js:155/174/204/223/251
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 李莲舟·吸星大法：ON_ROUND_START 概率吸全场攻/防/血上限（permanent 累加，无层字段）
    [MECHANIC_TYPES.STAT_ABSORB]: {
        label: '吸星大法',
        kind: 'mechanic',
        targetRelation: ['ally', 'enemy'],
        tags: ['lifesteal', 'buff', 'debuff'],
        targetRule: 'allEnemies',
        requires: 'passive', stealable: true,
        angles: [ANGLE_TYPES.TRIGGER],
        // 证据：modules/334 statAbsorbHandler → registerSettlementHook(ON_ROUND_START, 50)
        trigger: 'onRoundStart', priority: 50, damageType: 'na',
        signalKeys: ['ON_ROUND_START'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/334-common-absorb.js:24/94/107/111
        factTypes: ['ABSORB_SUMMARY', 'SKILL_ANNOUNCE']
    },
    // 素问·妙手回春：自身攻击命中或被攻击后随机奶一名友方，溢出转永久防御
    [MECHANIC_TYPES.HEAL_ALLY_ON_HIT]: {
        label: '妙手回春',
        kind: 'mechanic',
        targetRelation: 'ally',
        tags: ['heal'],
        targetRule: 'lowestHp',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.HIT, ANGLE_TYPES.SUSTAIN],
        // 证据：modules/335 healAllyOnHitHandler → registerSettlementHook(afterDamageApplied, L.AFTER_DAMAGE_APPLIED.LEECH+5=45)
        trigger: 'hitConfirmed', priority: 45, damageType: 'na',
        signalKeys: ['HIT_CONFIRMED'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/335-common-heal-ally.js:66/86/88/90
        factTypes: ['HEAL', 'SKILL_ANNOUNCE']
    },

    // ── 四角色（modules/336~339） ──
    // 圆真·现原形：开局掷一次 + 此后受击掷（_yuanzhenRevealed 整场只现一次）
    [MECHANIC_TYPES.YUANZHEN_REVEAL]: {
        label: '现原形',
        kind: 'mechanic',
        targetRelation: 'self',
        tags: ['debuff', 'mark'],
        targetRule: 'self',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.HIT],
        // 证据：modules/336 yuanzhenRevealHandler：ON_ROUND_START(XIE_SUMMON+2=18) /
        //   afterDamageApplied(DISGUISE+6=46)
        trigger: ['onRoundStart', 'hitConfirmed'], priority: [18, 46], damageType: 'na',
        signalKeys: ['ON_ROUND_START', 'HIT_CONFIRMED'],
        stacking: 'once', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/336-elite-sixsects-yuanzhen.js:72
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 彭莹玉·双面观音：回合开始女装轮转（_crossdressRounds 递减，掷中则 +1 延长 = 刷新时长）
    [MECHANIC_TYPES.DOUBLE_FACE]: {
        label: '双面观音',
        kind: 'mechanic',
        targetRelation: ['self', 'ally', 'enemy'],
        tags: ['charm', 'buff', 'heal'],
        targetRule: 'eventTarget',
        requires: 'passive', stealable: true,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.VALIDATE],
        // 证据：modules/338 doubleFaceHandler：ON_ROUND_START(XIE_SUMMON+1=17) /
        //   BEFORE_DAMAGE_CALC(HE_TAICHONG_MARK+5=27) / AFTER_SELECT_TARGET(DOUBLE_FACE_RETARGET=20)
        trigger: ['onRoundStart', 'beforeDamageCalc', 'afterSelectTarget'],
        priority: [17, 27, 20], damageType: 'na',
        signalKeys: ['ON_ROUND_START', 'BEFORE_DAMAGE_CALC', 'AFTER_SELECT_TARGET'],
        stacking: 'refresh', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/338-elite-mingjiao-pengyingyu.js:48/61/70/78/126
        factTypes: ['PHANTOM_CONFUSE', 'SKILL_ANNOUNCE']
    },

    // ── M97 机制弟子（modules/340） ──
    // 木桩弟子：install 期把攻击并入防/血上限 + registerTargetFilter 同列代受（无信号钩子、无播报）
    [MECHANIC_TYPES.WOODEN_DUMMY]: {
        label: '木桩弟子',
        kind: 'mechanic',
        targetRelation: ['self', 'ally'],
        tags: ['buff', 'shield'],
        targetRule: 'eventTarget',
        requires: 'passive',
        stealable: true,
        // trigger='always'（install 期常驻、无钩子）：门禁不做信号对齐，只校验枚举与非空
        angles: [ANGLE_TYPES.VALIDATE, ANGLE_TYPES.STATE],
        // 证据：modules/340 woodenDummyHandler 无任何信号钩子——install 期改 baseAtk/def/maxHp + registerTargetFilter
        trigger: 'always', priority: 'na', damageType: 'na',
        signalKeys: [],
        stacking: 'na', consumeAction: 'no', onScreen: 'none',
        // 出处：modules/340-common-mech-disciples.js:68（install 期改面板 + registerTargetFilter，零 fact）
        factTypes: []
    },
    // 拼命弟子：禁疗 + 按已损生命每 5% 一层加攻（_desperateStacks 层数）→ stack
    [MECHANIC_TYPES.DESPERATE]: {
        label: '拼命弟子',
        kind: 'mechanic',
        targetRelation: 'self',
        tags: ['buff', 'selfHarm'],
        targetRule: 'self',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.HIT, ANGLE_TYPES.TRIGGER],
        // 证据：modules/340 desperateHandler：afterDamageApplied(REBOUND=35) / ON_ROUND_START(XUANMING_POISON=10)
        trigger: ['hitConfirmed', 'onRoundStart'], priority: [35, 10], damageType: 'na',
        signalKeys: ['HIT_CONFIRMED', 'ON_ROUND_START'],
        stacking: 'stack', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/340-common-mech-disciples.js:53
        factTypes: ['DESPERATE_APPLY']
    },
    // 防化弟子：己方全体免疫毒（光环）+ 回合开始解毒转化回奶 + 拦毒记账
    [MECHANIC_TYPES.ANTI_POISON]: {
        label: '防化弟子',
        kind: 'mechanic',
        targetRelation: 'ally',
        tags: ['heal', 'buff', 'immunity'],
        targetRule: 'allAllies',
        requires: 'hit', stealable: false,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.HIT, ANGLE_TYPES.SUSTAIN],
        // 证据：modules/340 antiPoisonHandler：ON_ROUND_START(ANTI_POISON_IMMUNE=9 / ANTI_POISON_XUANMING_2=8 /
        //   ANTI_POISON_XUANMING_3=7) / afterDamageApplied(REBOUND=35)
        trigger: ['onRoundStart', 'hitConfirmed', 'onRoundStart', 'onRoundStart'], priority: [9, 35, 8, 7], damageType: 'na',
        signalKeys: ['ON_ROUND_START', 'HIT_CONFIRMED', 'ON_ROUND_START', 'ON_ROUND_START'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/340-common-mech-disciples.js:126/174/192
        factTypes: ['HEAL', 'SKILL_ANNOUNCE']
    },

    // ── 空智（modules/341） ──
    // 武痴：他人攻防单次变化达阈值即顿悟（挂 AFTER_DAMAGE_APPLIED / ROUND_START / UNIT_ACTED）
    [MECHANIC_TYPES.WU_CHI]: {
        label: '武痴',
        kind: 'mechanic',
        targetRelation: 'self',
        tags: ['buff', 'stack'],
        targetRule: 'self',
        requires: 'hit', stealable: false,
        angles: [ANGLE_TYPES.HIT, ANGLE_TYPES.TRIGGER],
        // 证据：modules/341 wuChiHandler：afterDamageApplied(REBOUND=35) / ON_ROUND_START(900、10) / ON_UNIT_ACTED(900)
        trigger: ['hitConfirmed', 'onRoundStart', 'onUnitActed', 'onRoundStart'], priority: [35, 900, 900, 10], damageType: 'na',
        signalKeys: ['HIT_CONFIRMED', 'ON_ROUND_START', 'ON_UNIT_ACTED', 'ON_ROUND_START'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/341-common-mech-kongzhi.js:135/152
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 十一门绝技·偷学：install 期（等效回合开始）从敌方机制池偷一种，只保本回合 → once
    [MECHANIC_TYPES.STEAL_SKILL]: {
        label: '十一门绝技·偷学',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['buff'],
        targetRule: 'specific',
        requires: 'passive',
        stealable: false,
        // trigger='always'（install 期偷装、无钩子）：门禁不做信号对齐，只校验枚举与非空
        angles: [ANGLE_TYPES.TRIGGER],
        // 证据：modules/341 stealSkillHandler 只在 install() 里偷装（无信号钩子，见模块注释：原挂 ON_ROUND_START 的坑）
        trigger: 'always', priority: 'na', damageType: 'na',
        signalKeys: [],
        stacking: 'once', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/341-common-mech-kongzhi.js:312
        factTypes: ['SKILL_ANNOUNCE']
    },

    // ── 第6关·少林三渡（modules/342） ──
    // 炎魔狮王：回合开始固定一发 + 轮到自己蓄力 + 回合收尾爆发（Boss 锁死，不可偷）
    [MECHANIC_TYPES.BLAZE_LION_KING]: {
        label: '炎爆',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['damage', 'trueDamage', 'aoe'],
        targetRule: 'allEnemies',
        requires: 'passive', stealable: false,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.DAMAGE],
        // 待核：damage 角度缺独立可挂钩信号——真伤由 roundSettled / onUnitActed 直扣，HP_LOSS_APPLIED 只是出口广播（19 号 §4.2-4）
        anglePending: 'damage 缺信号：直扣挂在 roundSettled / onUnitActed，HP_LOSS_APPLIED 只是出口广播',
        // 证据：modules/342 blazeLionKingHandler：ON_ROUND_START(24) / ON_UNIT_ACTED(24) / ROUND_SETTLED(24)
        trigger: ['onRoundStart', 'onUnitActed', 'roundSettled'], priority: [24, 24, 24], damageType: 'true',
        signalKeys: ['ON_ROUND_START', 'ON_UNIT_ACTED', 'ROUND_SETTLED'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/342-elite-sixsects-san-du.js:386/396/429
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 魔化谢逊：回合开始锁死 + 第一个单位行动前开轰 + 回合收尾真伤（Boss 锁死，不可偷）
    [MECHANIC_TYPES.DEMON_XIEXUN]: {
        label: '魔化·枯禅真伤',
        kind: 'mechanic',
        targetRelation: ['ally', 'enemy'],
        tags: ['damage', 'trueDamage', 'heal'],
        targetRule: 'allEnemies',
        requires: 'damage', stealable: false,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.HIT, ANGLE_TYPES.DAMAGE],
        // 证据：modules/342 demonXiexunHandler：ON_ROUND_START(24 / 17) / BEFORE_ACTION_SELECT(24) /
        //   afterDamageApplied(24、26) / ROUND_SETTLED(23)——同信号每个钩子逐个登记（trigger 可重复，priority 一一对应）
        trigger: ['onRoundStart', 'onRoundStart', 'beforeActionSelect', 'afterDamageApplied', 'afterDamageApplied', 'roundSettled'],
        priority: [24, 17, 24, 24, 26, 23], damageType: 'true',
        signalKeys: ['ON_ROUND_START', 'ON_ROUND_START', 'BEFORE_ACTION_SELECT', 'AFTER_DAMAGE_APPLIED', 'AFTER_DAMAGE_APPLIED', 'ROUND_SETTLED'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/342-elite-sixsects-san-du.js:530/546/556/589/648/671
        factTypes: ['SKILL_ANNOUNCE']
    },

    // ── 六大派弱精英 / 明教三弟子（modules/344、345） ──
    // 空闻·业火轮回：任一角色阵亡引爆 + 往生海克斯在回合开始引爆；_yeHuoCount 累加推进六/九/二十重
    [MECHANIC_TYPES.KONG_WEN_FIRE]: {
        label: '业火轮回',
        kind: 'mechanic',
        targetRelation: ['ally', 'enemy'],
        tags: ['damage', 'trueDamage', 'heal', 'aoe'],
        targetRule: 'allEnemies',
        requires: ['action', 'passive'], stealable: true,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.VALIDATE, ANGLE_TYPES.ATTACK],
        // 证据：modules/344 kongWenFireHandler：ON_UNIT_DEATH(35) / ON_ROUND_START(45) /
        //   BEFORE_DAMAGE_CALC(TRUE_DMG-5=25) / BEFORE_ATTACK(40)
        trigger: ['onUnitDeath', 'onRoundStart', 'beforeDamageCalc', 'beforeAttack'],
        priority: [35, 45, 25, 40], damageType: 'true',
        signalKeys: ['ON_UNIT_DEATH', 'ON_ROUND_START', 'BEFORE_DAMAGE_CALC', 'BEFORE_ATTACK'],
        stacking: 'stack', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/344-common-mech-poison-monk.js:113/124/129/149/163/193
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 班淑娴·妒心奇毒：回合开始下毒（_duJiPoison.layers 叠层）+ 回合收尾毒发 + 何太冲阵亡狂怒
    [MECHANIC_TYPES.BAN_SHU_XIAN_POISON]: {
        label: '妒心奇毒',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['dot', 'debuff'],
        targetRule: 'allEnemies',
        requires: 'passive', stealable: true,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.DAMAGE],
        // 待核：damage 角度缺独立可挂钩信号——毒发挂在 roundSettled / onUnitActed，HP_LOSS_APPLIED 只是出口广播（19 号 §4.2-4）
        anglePending: 'damage 缺信号：毒发挂 roundSettled / onUnitActed，HP_LOSS_APPLIED 只是出口广播',
        // 证据：modules/344 banShuXianPoisonHandler：ON_ROUND_START(25) / ROUND_SETTLED(40) / ON_UNIT_DEATH(30) /
        //   ON_UNIT_ACTED(56，344:393)
        trigger: ['onRoundStart', 'roundSettled', 'onUnitDeath', 'onUnitActed'], priority: [25, 40, 30, 56], damageType: 'dot',
        signalKeys: ['ON_ROUND_START', 'ROUND_SETTLED', 'ON_UNIT_DEATH', 'ON_UNIT_ACTED'],
        stacking: 'stack', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/344-common-mech-poison-monk.js:288/341/363/386/412
        factTypes: ['SUMMON_UNIT', 'SKILL_ANNOUNCE']
    },
    // 范遥·毁容潜伏：install/回合开始重挂潜伏 + 己方阵亡累血仇，满层或独存即现身（整场只现一次）
    [MECHANIC_TYPES.FAN_YAO_LURK]: {
        label: '毁容潜伏',
        kind: 'mechanic',
        targetRelation: ['self', 'enemy'],
        tags: ['damage', 'buff', 'mark'],
        targetRule: 'specific',
        requires: 'passive', stealable: true,
        angles: [ANGLE_TYPES.TRIGGER],
        // 证据：modules/345 fanYaoLurkHandler：ON_ROUND_START(20) / ON_UNIT_DEATH(32)
        trigger: ['onRoundStart', 'onUnitDeath'], priority: [20, 32], damageType: 'true',
        signalKeys: ['ON_ROUND_START', 'ON_UNIT_DEATH'],
        stacking: 'once', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/345-common-mech-ming-three.js:97/248
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 冷谦·冷面寒铁：敌方技能真正发动时反噬并永久成长（一次发动只咬一口）
    [MECHANIC_TYPES.LENG_QIAN_REBOUND]: {
        label: '冷面寒铁',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['damage', 'debuff'],
        targetRule: 'eventTarget',
        requires: 'passive', stealable: true,
        angles: [ANGLE_TYPES.ATTACK],
        // 证据：modules/345 lengQianReboundHandler → registerSettlementHook(SKILL_ACTIVATED, priority=meta.priority=60)
        trigger: 'skillActivated', priority: 60, damageType: 'formula',
        signalKeys: ['SKILL_ACTIVATED'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/345-common-mech-ming-three.js:219
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 胡青牛·见死不救：全场减疗光环 + 任一角色阵亡给己方限时护盾（阵营绑定光环，不可偷）
    [MECHANIC_TYPES.HU_QING_NIU_FIELD]: {
        label: '见死不救',
        kind: 'mechanic',
        targetRelation: ['ally', 'enemy'],
        tags: ['debuff', 'shield'],
        targetRule: 'eventTarget',
        requires: 'passive', stealable: false,
        angles: [ANGLE_TYPES.TRIGGER],
        // 证据：modules/345 huQingNiuFieldHandler：ON_ROUND_START(18) / ON_UNIT_DEATH(33)
        trigger: ['onRoundStart', 'onUnitDeath'], priority: [18, 33], damageType: 'na',
        signalKeys: ['ON_ROUND_START', 'ON_UNIT_DEATH'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/345-common-mech-ming-three.js:248/283/289
        factTypes: ['SKILL_ANNOUNCE']
    },

    // ── M100 / M97 六大派弟子（modules/346、347） ──
    // 空性·以武会友：每次命中给目标/自己/随机队友加永久属性
    [MECHANIC_TYPES.KONG_XING_CLAW]: {
        label: '以武会友',
        kind: 'mechanic',
        targetRelation: ['enemy', 'self'],
        tags: ['buff', 'debuff'],
        targetRule: 'eventTarget',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.HIT, ANGLE_TYPES.SUSTAIN],
        // 证据：modules/346 kongXingClawHandler：hitConfirmed(DIAN_XUE-1=27、KONG_XING_CLAW_GROW=29)
        //   2026-12-15 信号即语义：两条都是「命中后」（以武会友加属性 / 金刚怒目溅射），不用 dmg 反推命中
        trigger: ['hitConfirmed', 'hitConfirmed'], priority: [27, 29], damageType: 'na',
        signalKeys: ['HIT_CONFIRMED', 'HIT_CONFIRMED'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/346-elite-sixsects-kongxing.js:32/118
        factTypes: ['HEAL', 'SKILL_ANNOUNCE']
    },
    // 武当弟子·太极推手：被攻击后概率反击（actedMode restore）+ 反击命中回血
    [MECHANIC_TYPES.TAIJI_PUSH]: {
        label: '太极推手',
        kind: 'mechanic',
        targetRelation: 'enemy',
        tags: ['damage', 'heal', 'mobility'],
        targetRule: 'eventTarget',
        requires: ['hit', 'damage'], stealable: true,
        angles: [ANGLE_TYPES.HIT, ANGLE_TYPES.DAMAGE, ANGLE_TYPES.SUSTAIN],
        // 证据：modules/347 taijiPushHandler：hitConfirmed(YIN_COUNTER=16 反击) / afterDamageApplied(YIN_GROW=21 反击命中回血)
        //   2026-12-15 信号即语义：反击属命中环；回血按「该次实际伤害」算 → 留伤害环
        trigger: ['hitConfirmed', 'afterDamageApplied'], priority: [16, 21], damageType: 'formula',
        signalKeys: ['HIT_CONFIRMED', 'AFTER_DAMAGE_APPLIED'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/347-elite-sixsects-m97.js:66/87/89
        factTypes: ['TAIJI_PUSH_COUNTER', 'TAIJI_PUSH_HEAL', 'SKILL_ANNOUNCE']
    },
    // 崆峒弟子·七伤拳：出手前自损并叠层、被击再叠层（_ktStacks 上限 5）→ stack；机制本身无播报行
    [MECHANIC_TYPES.KONGTONG_QI_SHANG]: {
        label: '七伤拳',
        kind: 'mechanic',
        targetRelation: 'self',
        tags: ['selfHarm', 'buff'],
        targetRule: 'self',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.ATTACK, ANGLE_TYPES.VALIDATE, ANGLE_TYPES.HIT],
        // 证据：modules/347 kongtongQiShangHandler：BEFORE_ATTACK(50，层表为空对象用裸数字) /
        //   BEFORE_DAMAGE_CALC(QISHANG+1=21) / afterDamageApplied(KONGTONG_QI_SHANG=36) /
        //   ON_ROUND_START(33) / ON_UNIT_ACTED(55)
        trigger: ['beforeAttack', 'beforeDamageCalc', 'hitConfirmed', 'onRoundStart', 'onUnitActed'],
        priority: [50, 21, 36, 33, 55], damageType: 'self',
        signalKeys: ['BEFORE_ATTACK', 'BEFORE_DAMAGE_CALC', 'HIT_CONFIRMED', 'ON_ROUND_START', 'ON_UNIT_ACTED'],
        stacking: 'stack', consumeAction: 'yes', onScreen: 'none',
        // 出处：modules/347-elite-sixsects-m97.js:133/145（出手前自损 + 改本次倍率，零 fact）
        factTypes: []
    },
    // 峨眉弟子·峨眉剑意：每次命中自身永久成长（无层字段，重复触发）
    [MECHANIC_TYPES.EMEI_SWORD_INTENT]: {
        label: '峨眉剑意',
        kind: 'mechanic',
        targetRelation: 'self',
        tags: ['buff', 'stack'],
        targetRule: 'self',
        requires: 'hit', stealable: true,
        angles: [ANGLE_TYPES.HIT],
        // 证据：modules/347 emeiSwordIntentHandler：hitConfirmed(RANGED_GROWTH=20)
        //   2026-12-15 信号即语义：「每次命中自身永久成长」属命中环
        trigger: 'hitConfirmed', priority: 20, damageType: 'na',
        signalKeys: ['HIT_CONFIRMED'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/347-elite-sixsects-m97.js:229
        factTypes: ['SKILL_ANNOUNCE']
    },
    // 同门同心：install 期按开局同门数量一次性锁定（_sectBondApplied），层数上限 2 但不累加 → once
    [MECHANIC_TYPES.SECT_BOND]: {
        label: '同门同心',
        kind: 'mechanic',
        targetRelation: ['self', 'ally'],
        tags: ['buff'],
        targetRule: 'allAllies',
        requires: 'passive',
        stealable: false,
        // trigger='always'（install 期一次性锁定、无钩子）：门禁不做信号对齐，只校验枚举与非空
        angles: [ANGLE_TYPES.TRIGGER],
        // 证据：modules/347 sectBondHandler 无信号钩子——install 期按开局同门数一次性锁定（_sectBondApplied）
        trigger: 'always', priority: 'na', damageType: 'na',
        signalKeys: [],
        stacking: 'once', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/347-elite-sixsects-m97.js:286/287
        factTypes: ['SECT_BOND', 'SKILL_ANNOUNCE']
    },
    // 少林弟子·易筋经洗髓：回合开始回已损生命 + 每次被命中永久叠防/血上限
    [MECHANIC_TYPES.SHAOLIN_YI_JIN]: {
        label: '易筋经·洗髓',
        kind: 'mechanic',
        targetRelation: 'self',
        tags: ['heal', 'buff', 'stack'],
        targetRule: 'self',
        requires: ['passive', 'hit'],
        stealable: true,
        angles: [ANGLE_TYPES.TRIGGER, ANGLE_TYPES.HIT, ANGLE_TYPES.SUSTAIN],
        // 证据：modules/347 shaolinYiJinHandler：ON_ROUND_START(JIN_MAI=35) / hitConfirmed(RANGED_GROWTH=20)
        //   2026-12-15 信号即语义：「被命中淬体」属命中环
        trigger: ['onRoundStart', 'hitConfirmed'], priority: [35, 20], damageType: 'na',
        signalKeys: ['ON_ROUND_START', 'HIT_CONFIRMED'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/347-elite-sixsects-m97.js:314/333/315
        factTypes: ['SHAOLIN_YIJIN_HEAL', 'SHAOLIN_YIJIN_HARDEN', 'SKILL_ANNOUNCE']
    },

    // ── 能力档案·组件 hook（2026-12-15 信号即语义，kind='component'，只校验 requires）──
    ['luZhangKe.duBao']: { label: '鹿杖客·毒爆', kind: 'component', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'dot', 'aoe'], targetRule: 'allEnemies', stacking: 'na' },
    ['heBiWeng.feedPoison']: { label: '鹤笔翁·喂毒', kind: 'component', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'dot', 'debuff'], targetRule: 'eventTarget', stacking: 'stack' },
    ['zhangSanFeng.baGuaZhen']: { label: '张三丰·八卦阵', kind: 'component', requires: 'hit', targetRelation: 'self', tags: ['heal', 'buff'], targetRule: 'self', stacking: 'refresh' },
    ['pangYuanQiao.mangZhuang']: { label: '胖远桥·莽撞(溅射)', kind: 'component', requires: 'hit', targetRelation: 'self', tags: ['buff'], targetRule: 'self', stacking: 'na' },
    ['kongJian.jinGangBuHuai']: { label: '空见·金刚不坏', kind: 'component', requires: 'damage', targetRelation: 'ally', tags: ['shield', 'buff'], targetRule: 'lowestHp', stacking: 'once' },
    ['ciYing.restore']: { label: '雌鹰·回行动', kind: 'component', requires: 'hit', targetRelation: 'ally', tags: ['action', 'buff'], targetRule: 'specific', stacking: 'na' },
    ['hanLiSa.jiuYangOrHanDu']: { label: '寒离飒·九阳/寒毒', kind: 'component', requires: 'hit', targetRelation: ['self', 'enemy'], tags: ['heal', 'damage', 'dot'], targetRule: 'eventTarget', stacking: 'stack' },
    ['hanLiSa.xuYiHongQuan']: { label: '寒离飒·蓄意轰拳真伤', kind: 'component', requires: 'damage', targetRelation: 'enemy', tags: ['damage', 'trueDamage'], targetRule: 'defaultEnemy', stacking: 'stack' },
    ['zhangWuJi.prodigy']: { label: '张无忌·武学奇才', kind: 'component', requires: 'hit', targetRelation: ['self', 'enemy'], tags: ['buff', 'damage'], targetRule: 'eventTarget', stacking: 'na' },
    ['xiaoZhaoBrother.lastStandLeech']: { label: '弟·背水吸血', kind: 'component', requires: 'damage', targetRelation: 'self', tags: ['lifesteal', 'heal', 'buff'], targetRule: 'self', stacking: 'once' },
    ['shuoBuDe.bagTrapHit']: { label: '说不得·布袋命中', kind: 'component', requires: 'hit', targetRelation: ['ally', 'enemy'], tags: ['control', 'buff'], targetRule: 'eventTarget', stacking: 'na' },

    // ── 能力档案·技能（2026-12-15，kind='skill'，只校验 requires；无消费点的 9 条记 待核）──
    //   99 个技能对象只有 name/desc/params、无 type/无注册信号，实现散在角色模块里；
    //   requires 须逐条读实现判定，本轮统一先落 待核 占位。
    ['周芷若.nineYinClaw']: { label: '周芷若.nineYinClaw', kind: 'skill', requires: 'action', targetRelation: 'enemy', tags: ['damage', 'debuff'], targetRule: 'lowestHp', stacking: 'na' },
    ['宋青书.rebelStrike']: { label: '宋青书.rebelStrike', kind: 'skill', requires: 'damage', targetRelation: 'enemy', tags: ['damage', 'mark'], targetRule: 'highestHpPct', stacking: 'na' },
    ['宋青书.kuLian']: { label: '宋青书.kuLian', kind: 'skill', requires: 'passive', targetRelation: 'ally', tags: ['buff'], targetRule: 'allAllies', stacking: 'na' },
    ['宋青书.xinHun']: { label: '宋青书.xinHun', kind: 'skill', requires: 'hit', targetRelation: ['enemy', 'ally'], tags: ['damage', 'selfHarm', 'buff'], targetRule: 'eventTarget', stacking: 'stack' },
    ['宋青书.xingFen']: { label: '宋青书.xingFen', kind: 'skill', requires: 'action', targetRelation: ['enemy', 'self'], tags: ['action', 'selfHarm'], targetRule: 'eventTarget', stacking: 'na' },
    ['胖远桥.rageOnHit']: { label: '胖远桥.rageOnHit', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['buff'], targetRule: 'self', stacking: 'na' },
    ['胖远桥.righteousFace']: { label: '胖远桥.righteousFace', kind: 'skill', requires: 'action', targetRelation: ['self', 'enemy'], tags: ['control', 'buff', 'heal'], targetRule: 'taunt', stacking: 'once' },
    ['胖远桥.youngBlood']: { label: '胖远桥.youngBlood', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'control', 'mobility'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['灭绝师太.normalAttack']: { label: '灭绝师太.normalAttack', kind: 'skill', requires: 'action', targetRelation: 'enemy', tags: ['damage'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['灭绝师太.chaseAttack']: { label: '灭绝师太.chaseAttack', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['灭绝师太.counterAttack']: { label: '灭绝师太.counterAttack', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage'], targetRule: 'eventTarget', stacking: 'na' },
    ['灭绝师太.thirdStrike']: { label: '灭绝师太.thirdStrike', kind: 'skill', requires: 'hit', targetRelation: ['enemy', 'self'], tags: ['damage', 'heal'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['灭绝师太.summonZhou']: { label: '灭绝师太.summonZhou', kind: 'skill', requires: 'passive', targetRelation: 'ally', tags: ['summon', 'action'], targetRule: 'specific', stacking: 'once' },
    ['渡厄.monkDefense']: { label: '渡厄.monkDefense', kind: 'skill', requires: 'passive', targetRelation: ['self', 'enemy'], tags: ['buff', 'damage'], targetRule: 'eventTarget', stacking: 'na' },
    ['渡厄.jinGangFuMo']: { label: '渡厄.jinGangFuMo', kind: 'skill', requires: 'passive', targetRelation: ['self', 'ally'], tags: ['buff', 'heal'], targetRule: 'allAllies', stacking: 'na' },
    ['渡劫.monkDoubleAttack']: { label: '渡劫.monkDoubleAttack', kind: 'skill', requires: 'action', targetRelation: 'enemy', tags: ['damage', 'action'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['渡劫.jinGangFuMo']: { label: '渡劫.jinGangFuMo', kind: 'skill', requires: 'passive', targetRelation: ['self', 'ally'], tags: ['buff', 'heal'], targetRule: 'allAllies', stacking: 'na' },
    ['渡难.monkLiuYun']: { label: '渡难.monkLiuYun', kind: 'skill', requires: 'action', targetRelation: 'self', tags: ['buff', 'immunity'], targetRule: 'self', stacking: 'na' },
    ['渡难.jinGangFuMo']: { label: '渡难.jinGangFuMo', kind: 'skill', requires: 'passive', targetRelation: ['self', 'ally'], tags: ['buff', 'heal'], targetRule: 'allAllies', stacking: 'na' },
    ['炎魔狮王.blazeBurst']: { label: '炎魔狮王.blazeBurst', kind: 'skill', requires: 'passive', targetRelation: 'enemy', tags: ['damage', 'aoe'], targetRule: 'allEnemies', stacking: 'na' },
    ['魔化谢逊.demonBurst']: { label: '魔化谢逊.demonBurst', kind: 'skill', requires: 'damage', targetRelation: ['ally', 'enemy'], tags: ['damage', 'trueDamage', 'aoe', 'heal'], targetRule: 'allEnemies', stacking: 'na' },
    ['唐文亮.qiShangQuan']: { label: '唐文亮.qiShangQuan', kind: 'skill', requires: 'hit', targetRelation: ['self', 'enemy'], tags: ['damage', 'selfHarm', 'buff', 'stack'], targetRule: 'defaultEnemy', stacking: 'stack' },
    ['唐文亮.huiChunShu']: { label: '唐文亮.huiChunShu', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['heal', 'stack'], targetRule: 'self', stacking: 'stack' },
    ['唐文亮.chongCi']: { label: '唐文亮.chongCi', kind: 'skill', requires: 'action', targetRelation: ['enemy', 'self'], tags: ['damage', 'selfHarm', 'mobility'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['唐文亮.tongGuiYuJin']: { label: '唐文亮.tongGuiYuJin', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'selfHarm'], targetRule: 'defaultEnemy', stacking: 'once' },
    ['金毛狮王谢逊.summonLion']: { label: '金毛狮王谢逊.summonLion', kind: 'skill', requires: 'passive', targetRelation: 'ally', tags: ['summon'], targetRule: 'specific', stacking: 'once' },
    ['金毛狮王谢逊.lionInspire']: { label: '金毛狮王谢逊.lionInspire', kind: 'skill', requires: 'hit', targetRelation: 'ally', tags: ['buff', 'aoe'], targetRule: 'allAllies', stacking: 'na' },
    ['金毛狮王谢逊.lionFollow']: { label: '金毛狮王谢逊.lionFollow', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'action'], targetRule: 'eventTarget', stacking: 'na' },
    ['成昆.phantomThunder']: { label: '成昆.phantomThunder', kind: 'skill', requires: 'damage', targetRelation: 'enemy', tags: ['damage', 'debuff'], targetRule: 'eventTarget', stacking: 'na' },
    ['成昆.phantomDisguise']: { label: '成昆.phantomDisguise', kind: 'skill', requires: 'hit', targetRelation: ['self', 'ally', 'enemy'], tags: ['charm', 'heal', 'buff'], targetRule: 'eventTarget', stacking: 'refresh' },
    ['鹿杖客.xuanmingPalm']: { label: '鹿杖客.xuanmingPalm', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'dot'], targetRule: 'defaultEnemy', stacking: 'stack' },
    ['鹤笔翁.hornStrike']: { label: '鹤笔翁.hornStrike', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['空见.jinGangBuHuai']: { label: '空见.jinGangBuHuai', kind: 'skill', requires: 'damage', targetRelation: 'ally', tags: ['shield', 'buff'], targetRule: 'lowestHp', stacking: 'once' },
    ['空见.douNiWan']: { label: '空见.douNiWan', kind: 'skill', requires: 'passive', targetRelation: 'ally', tags: ['heal', 'shield'], targetRule: 'lowestHp', stacking: 'na' },
    ['少林圆真.yuanzhenReveal']: { label: '少林圆真.yuanzhenReveal', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['buff', 'mark'], targetRule: 'self', stacking: 'once' },
    ['庄铮.duanChui']: { label: '庄铮.duanChui', kind: 'skill', requires: 'action', targetRelation: ['self', 'enemy'], tags: ['damage', 'buff', 'selfHarm'], targetRule: 'eventTarget', stacking: 'once' },
    ['彭莹玉.doubleFace']: { label: '彭莹玉.doubleFace', kind: 'skill', requires: 'passive', targetRelation: ['self', 'ally', 'enemy'], tags: ['charm', 'buff', 'heal'], targetRule: 'eventTarget', stacking: 'refresh' },
    ['张中.summonBengBeng']: { label: '张中.summonBengBeng', kind: 'skill', requires: 'action', targetRelation: ['ally', 'enemy'], tags: ['summon', 'damage', 'dot'], targetRule: 'specific', stacking: 'na' },
    ['俞莲舟.absorb']: { label: '俞莲舟.absorb', kind: 'skill', requires: 'passive', targetRelation: ['ally', 'enemy'], tags: ['lifesteal', 'buff'], targetRule: 'allEnemies', stacking: 'na' },
    ['素问.healAlly']: { label: '素问.healAlly', kind: 'skill', requires: 'hit', targetRelation: 'ally', tags: ['heal'], targetRule: 'lowestHp', stacking: 'na' },
    ['何太冲.liangyiLink']: { label: '何太冲.liangyiLink', kind: 'skill', requires: 'hit', targetRelation: 'ally', tags: ['buff', 'shield'], targetRule: 'specific', stacking: 'na' },
    ['何太冲.targetMark']: { label: '何太冲.targetMark', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['mark', 'damage'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['何太冲.redBlood']: { label: '何太冲.redBlood', kind: 'skill', requires: 'damage', targetRelation: ['self', 'ally'], tags: ['heal', 'buff', 'selfHarm'], targetRule: 'self', stacking: 'na' },
    ['张三丰.endlessBreath']: { label: '张三丰.endlessBreath', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['heal', 'buff'], targetRule: 'self', stacking: 'na' },
    ['张三丰.baguaArray']: { label: '张三丰.baguaArray', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['heal', 'buff', 'shield'], targetRule: 'self', stacking: 'na' },
    ['张三丰.noContend']: { label: '张三丰.noContend', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff'], targetRule: 'self', stacking: 'na' },
    ['张三丰.tenRoundFortify']: { label: '张三丰.tenRoundFortify', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff', 'shield'], targetRule: 'self', stacking: 'stack' },
    ['张无忌.nineYang']: { label: '张无忌.nineYang', kind: 'skill', requires: 'hit', targetRelation: ['enemy', 'self'], tags: ['heal', 'buff'], targetRule: 'self', stacking: 'na' },
    ['张无忌.qianKun']: { label: '张无忌.qianKun', kind: 'skill', requires: 'passive', targetRelation: ['ally', 'self'], tags: ['shield', 'buff', 'mobility'], targetRule: 'eventTarget', stacking: 'na' },
    ['张无忌.nearSwitch']: { label: '张无忌.nearSwitch', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff', 'mobility'], targetRule: 'specific', stacking: 'na' },
    ['张无忌.holyTokenLuck']: { label: '张无忌.holyTokenLuck', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff'], targetRule: 'self', stacking: 'once' },
    ['张无忌.zhangAura']: { label: '张无忌.zhangAura', kind: 'skill', requires: 'passive', targetRelation: 'ally', tags: ['buff'], targetRule: 'allAllies', stacking: 'refresh' },
    ['张无忌.poZhang']: { label: '张无忌.poZhang', kind: 'skill', requires: 'passive', targetRelation: 'enemy', tags: ['damage', 'debuff'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['韦一笑.bloodSiphon']: { label: '韦一笑.bloodSiphon', kind: 'skill', requires: 'damage', targetRelation: ['enemy', 'self'], tags: ['damage', 'lifesteal', 'heal'], targetRule: 'lowestHp', stacking: 'na' },
    ['韦一笑.bloodDodge']: { label: '韦一笑.bloodDodge', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff', 'immunity'], targetRule: 'self', stacking: 'na' },
    ['杨逍.dianXueShenTong']: { label: '杨逍.dianXueShenTong', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'control'], targetRule: 'eagleEye', stacking: 'na' },
    ['杨逍.dianXueJieMai']: { label: '杨逍.dianXueJieMai', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'debuff', 'control'], targetRule: 'eagleEye', stacking: 'na' },
    ['杨逍.eagleEye']: { label: '杨逍.eagleEye', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff'], targetRule: 'self', stacking: 'once' },
    ['杨逍.xianJi']: { label: '杨逍.xianJi', kind: 'skill', requires: 'hit', targetRelation: ['self', 'ally'], tags: ['action', 'buff'], targetRule: 'self', stacking: 'na' },
    ['殷天正.yingZhuaGong']: { label: '殷天正.yingZhuaGong', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['殷天正.yingWangWeiYa']: { label: '殷天正.yingWangWeiYa', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'control', 'debuff'], targetRule: 'eventTarget', stacking: 'na' },
    ['殷天正.laoDangYiZhuang']: { label: '殷天正.laoDangYiZhuang', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['buff'], targetRule: 'self', stacking: 'stack' },
    ['寒离飒.jiuYangQuan']: { label: '寒离飒.jiuYangQuan', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['heal', 'buff'], targetRule: 'self', stacking: 'na' },
    ['寒离飒.hanBingShenZhang']: { label: '寒离飒.hanBingShenZhang', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'dot', 'control'], targetRule: 'defaultEnemy', stacking: 'stack' },
    ['寒离飒.xuLi']: { label: '寒离飒.xuLi', kind: 'skill', requires: 'damage', targetRelation: ['self', 'enemy'], tags: ['damage', 'selfHarm', 'buff', 'stack'], targetRule: 'eventTarget', stacking: 'stack' },
    ['小昭.butterflyAttach']: { label: '小昭.butterflyAttach', kind: 'skill', requires: 'passive', targetRelation: 'ally', tags: ['buff', 'immunity'], targetRule: 'specific', stacking: 'once' },
    ['小昭.butterflyReturn']: { label: '小昭.butterflyReturn', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff', 'mobility'], targetRule: 'self', stacking: 'na' },
    ['小昭.qianKunDerived']: { label: '小昭.qianKunDerived', kind: 'skill', requires: 'damage', targetRelation: ['ally', 'self'], tags: ['shield', 'heal', 'buff'], targetRule: 'eventTarget', stacking: 'na' },
    ['小昭.qianKunUpgraded']: { label: '小昭.qianKunUpgraded', kind: 'skill', requires: 'passive', targetRelation: 'ally', tags: ['shield', 'buff'], targetRule: 'allAllies', stacking: 'refresh' },
    ['小昭.spiderTransform']: { label: '小昭.spiderTransform', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff'], targetRule: 'self', stacking: 'once' },
    ['小昭.spiderFly']: { label: '小昭.spiderFly', kind: 'skill', requires: 'action', targetRelation: ['self', 'enemy'], tags: ['buff', 'mobility', 'damage'], targetRule: 'eventTarget', stacking: 'na' },
    ['小昭.spiderStrike']: { label: '小昭.spiderStrike', kind: 'skill', requires: 'damage', targetRelation: 'enemy', tags: ['damage'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['小昭.permanentHex']: { label: '小昭.permanentHex', kind: 'skill', requires: 'passive', targetRelation: 'ally', tags: ['buff'], targetRule: 'allAllies', stacking: 'stack' },
    ['小昭.mastery']: { label: '小昭.mastery', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff'], targetRule: 'self', stacking: 'stack' },
    ['小昭.holyTokenLuck']: { label: '小昭.holyTokenLuck', kind: 'skill', requires: 'passive', targetRelation: 'self', tags: ['buff'], targetRule: 'self', stacking: 'once' },
    ['反伤弟子.basicStrike']: { label: '反伤弟子.basicStrike', kind: 'skill', requires: 'damage', targetRelation: 'enemy', tags: ['damage'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['木桩弟子.basicStrike']: { label: '木桩弟子.basicStrike', kind: 'skill', requires: 'passive', targetRelation: ['self', 'ally'], tags: ['buff', 'shield'], targetRule: 'eventTarget', stacking: 'na' },
    ['拼命弟子.basicStrike']: { label: '拼命弟子.basicStrike', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['buff', 'selfHarm'], targetRule: 'self', stacking: 'stack' },
    ['防化弟子.basicStrike']: { label: '防化弟子.basicStrike', kind: 'skill', requires: 'hit', targetRelation: 'ally', tags: ['heal', 'immunity', 'buff'], targetRule: 'allAllies', stacking: 'na' },
    ['周颠.crazy']: { label: '周颠.crazy', kind: 'skill', requires: 'hit', targetRelation: ['ally', 'enemy'], tags: ['charm', 'control'], targetRule: 'randomAny', stacking: 'na' },
    ['说不得.bagTrap']: { label: '说不得.bagTrap', kind: 'skill', requires: 'hit', targetRelation: ['ally', 'enemy'], tags: ['control', 'shield', 'buff'], targetRule: 'specific', stacking: 'once' },
    ['范遥.huiRongQianFu']: { label: '范遥.huiRongQianFu', kind: 'skill', requires: 'passive', targetRelation: ['self', 'enemy'], tags: ['damage', 'buff', 'mark'], targetRule: 'self', stacking: 'once' },
    ['冷谦.lengMianHanTie']: { label: '冷谦.lengMianHanTie', kind: 'skill', requires: 'passive', targetRelation: 'enemy', tags: ['damage', 'debuff'], targetRule: 'eventTarget', stacking: 'na' },
    ['胡青牛.jianSiBuJiu']: { label: '胡青牛.jianSiBuJiu', kind: 'skill', requires: 'passive', targetRelation: ['ally', 'enemy'], tags: ['debuff', 'shield', 'aoe'], targetRule: 'allEnemies', stacking: 'na' },
    ['空闻.yeHuo']: { label: '空闻.yeHuo', kind: 'skill', requires: 'passive', targetRelation: ['ally', 'enemy'], tags: ['damage', 'trueDamage', 'aoe', 'heal'], targetRule: 'allEnemies', stacking: 'stack' },
    ['空智.wuChi']: { label: '空智.wuChi', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['buff', 'stack'], targetRule: 'self', stacking: 'na' },
    ['空智.stealSkill']: { label: '空智.stealSkill', kind: 'skill', requires: 'passive', targetRelation: 'enemy', tags: ['buff'], targetRule: 'specific', stacking: 'once' },
    ['空性.kongXingClaw']: { label: '空性.kongXingClaw', kind: 'skill', requires: 'hit', targetRelation: ['enemy', 'self'], tags: ['damage', 'buff'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['班淑娴.duJi']: { label: '班淑娴.duJi', kind: 'skill', requires: 'passive', targetRelation: 'enemy', tags: ['dot', 'debuff', 'mark'], targetRule: 'defaultEnemy', stacking: 'stack' },
    ['宗维侠.qiShi']: { label: '宗维侠.qiShi', kind: 'skill', requires: 'hit', targetRelation: 'ally', tags: ['buff', 'aoe'], targetRule: 'allAllies', stacking: 'once' },
    ['张松溪.steal']: { label: '张松溪.steal', kind: 'skill', requires: 'passive', targetRelation: ['enemy', 'self'], tags: ['shield', 'lifesteal', 'debuff'], targetRule: 'defaultEnemy', stacking: 'na' },
    ['武当弟子.taijiPush']: { label: '武当弟子.taijiPush', kind: 'skill', requires: 'hit', targetRelation: 'enemy', tags: ['damage', 'heal', 'mobility'], targetRule: 'eventTarget', stacking: 'na' },
    ['武当弟子.sectBond']: { label: '武当弟子.sectBond', kind: 'skill', requires: 'passive', targetRelation: ['self', 'ally'], tags: ['buff'], targetRule: 'allAllies', stacking: 'once' },
    ['峨眉弟子.swordIntent']: { label: '峨眉弟子.swordIntent', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['buff', 'stack'], targetRule: 'self', stacking: 'stack' },
    ['峨眉弟子.sectBond']: { label: '峨眉弟子.sectBond', kind: 'skill', requires: 'passive', targetRelation: ['self', 'ally'], tags: ['buff'], targetRule: 'allAllies', stacking: 'once' },
    ['崆峒弟子.qiShang']: { label: '崆峒弟子.qiShang', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['selfHarm', 'buff'], targetRule: 'self', stacking: 'stack' },
    ['崆峒弟子.sectBond']: { label: '崆峒弟子.sectBond', kind: 'skill', requires: 'passive', targetRelation: ['self', 'ally'], tags: ['buff'], targetRule: 'allAllies', stacking: 'once' },
    ['少林弟子.yiJinJing']: { label: '少林弟子.yiJinJing', kind: 'skill', requires: 'hit', targetRelation: 'self', tags: ['heal', 'buff', 'stack'], targetRule: 'self', stacking: 'na' },
    ['少林弟子.sectBond']: { label: '少林弟子.sectBond', kind: 'skill', requires: 'passive', targetRelation: ['self', 'ally'], tags: ['buff'], targetRule: 'allAllies', stacking: 'once' },
});

/**
 * 机制内层效果类型：mechanics 数组容器内元素 type 的唯一来源，按容器分组。
 * 容器名与 content JSON 字段一一对应；core/15 安装期逐元素校验，未知 type 抛错。
 * 注意 BONUS_LOST_HP 在 ON_HIT / BEFORE_DAMAGE 两容器都合法（同一值两组登记）。
 */
export const MECHANIC_EFFECT_TYPES = Object.freeze({
    ON_HIT: Object.freeze({
        LEECH: 'leech',                       // 命中吸血（韦一笑）
        HEAL_MAX_HP_PCT: 'healMaxHpPct',      // 命中按最大生命回血（张无忌·九阳）
        POISON: 'poison',                     // 命中施毒（鹿杖客·玄冥神掌）
        BONUS_LOST_HP: 'bonusLostHp'          // 命中按已损生命加伤
    }),
    BEFORE_DAMAGE: Object.freeze({
        IGNORE_DEF: 'ignoreDef',                          // 无视防御比例（鹤笔翁）
        DAMAGE_MULTIPLIER_IF_POISONED: 'damageMultiplierIfPoisoned', // 对中毒目标增伤（鹤笔翁）
        BONUS_LOST_HP: 'bonusLostHp',                     // 伤害前按已损生命加伤（成昆）
        BONUS_TARGET_CURRENT_HP: 'bonusTargetCurrentHp'   // 按目标当前生命加伤（宋青书·叛逆突袭）
    }),
    ATTRIBUTE_MODS: Object.freeze({
        FORTIFY_INCREMENT_MUL: 'fortifyIncrementMul' // 坚盾增幅倍率（成昆联动）
    }),
    DODGE_RULES: Object.freeze({
        LOST_HP_PERCENT: 'lostHpPercent' // 残血额外闪避（韦一笑）
    })
});

/**
 * 机制目标规则：mechanics 条目 targetRule 字段的唯一来源（core/15 installTargetRule）。
 * 未知值安装期抛错，不再 if/else 静默跳过。
 */
export const MECHANIC_TARGET_RULES = Object.freeze({
    LOWEST_HP: 'lowestHp',           // 打当前血量最低
    HIGHEST_HP_PCT: 'highestHpPct'   // 打血量百分比最高
});

/**
 * 选敌规则词表（2026-12-16 战斗能力框架 L3「选敌规则入档」）：
 *   MECHANIC_META.targetRule 的唯一合法值来源；与 targetRelation（打谁）+ tags（做了什么）互补。
 *   与 MECHANIC_TARGET_RULES 重叠值（lowestHp / highestHpPct）保持同名，区别见各条注释。
 *   消费方 = tests/mechanic-meta-coverage.mjs（值合法 + 方向一致 + content targetRule 角色对得上）。
 */
export const TARGET_RULES = Object.freeze({
    DEFAULT_ENEMY: 'defaultEnemy',   // 引擎默认选敌（近战前排 / 飞行低血优先→前排→随机 / 标枪射程 / 远程随机）
    LOWEST_HP: 'lowestHp',           // 按 targetRelation 的阵营选当前血量最低（友方=残血队友，敌方=残血敌人）
    HIGHEST_HP_PCT: 'highestHpPct',  // 按 targetRelation 的阵营选血量百分比最高
    FRONT: 'front',                  // 敌方前排（近战硬规则同源 getFronts）
    RANDOM_ENEMY: 'randomEnemy',     // 随机选一个敌人
    RANDOM_ANY: 'randomAny',         // 不分敌友随机（癫）
    ALL_ENEMIES: 'allEnemies',       // 全体敌人（AOE）
    ALL_ALLIES: 'allAllies',         // 全体友方（群疗 / 群增益 / 同门被动）
    SELF: 'self',                    // 只作用自身
    EVENT_TARGET: 'eventTarget',     // 跟着触发事件的对象走（命中目标 / 伤害来源 / 击杀者 / 施加者），不另选
    SPECIFIC: 'specific',            // 机制指定对象（联动伙伴 / 附身宿主 / 召唤位 / 专属锁定）
    EAGLE_EYE: 'eagleEye',           // 杨逍鹰眼四层选敌（未行动+点穴可用+未截脉 → 未行动+点穴可用 → 已行动未截脉 → 通用）
    TAUNT: 'taunt',                  // 被嘲讽强制锁到嘲讽源（胖远桥正义国字脸）
    NA: 'na'                         // 不选目标（纯记账 / 常驻判定，无目标选择动作）
});

/**
 * 叠加规则词表（2026-12-16 战斗能力框架 L5）：MECHANIC_META.stacking 的唯一合法值来源。
 *   判定集中到 core/203 canStackWith(rule, existing)（参考 WoW CanStackWith），消费侧不再各自内联算层数。
 *   判据：有显式层数字段且效果随层数变化 → stack；时长被顺延 → refresh；
 *         整场/整回合只一次的开关 → once；只是「重复触发」而无层数 → na。
 */
export const STACK_RULES = Object.freeze({
    STACK: 'stack',       // 叠层：每来一次层数+1 并刷新时长
    REFRESH: 'refresh',   // 刷新：保持层数，只把时长顺延
    ONCE: 'once',         // 只一次：已有同源效果时本次忽略
    NA: 'na'              // 不叠加判定（重复触发各自生效 / 无层数概念）
});

/**
 * 属性修饰来源分档（2026-12-16 战斗能力框架 L1）：addMod 的 mod.kind 唯一合法值来源。
 *   来源可追溯 = 每个修饰都能回答「谁加的、什么性质」：source 答谁加的，kind 答性质。
 *   growth=永久成长累计 / buff=临时增益（回合/光环/技能增益）/ passive=常驻被动 · 职业加成 / mechanic=机制修正（破防/偷取/变形等）。
 */
export const MOD_SOURCE_KINDS = Object.freeze({
    GROWTH: 'growth',
    BUFF: 'buff',
    PASSIVE: 'passive',
    MECHANIC: 'mechanic'
});

/** 单位事件类型：emitEvent 发出、APPLY_EVENTS 消费的事件标识唯一来源 */
export const UNIT_EVENT_TYPES = Object.freeze({
    HP_CHANGE: 'hp-change',
    POS_CHANGE: 'pos-change',
    UNIT_ADD: 'unit-add',
    UNIT_REMOVE: 'unit-remove',
    ZHANG_SWITCH: 'zhang-switch'
});

/**
 * 免疫类型：所有「这个单位能不能被施加 X」的判断都走这个枚举。
 *   消费侧统一调 core/218 的 isImmuneTo(unit, kind)，不许各模块自己查字段名。
 *   加新免疫 kind：这里加一行 + core/218 的 isImmuneTo 里加一条映射；消费侧零改动。
 *   单位侧声明：state 上对应的布尔字段（如 _ctrlImmune / _immunePoison / _immuneExecute）——
 *   数据侧零改动，已有的声明原样有效。
 */
export const IMMUNE_KINDS = Object.freeze({
    CONTROL: 'control',   // 眩晕/击退/换位等控制与位移（读 state._ctrlImmune）
    POISON:  'poison',    // 挂毒与 dot 结算（读 state._immunePoison）
    EXECUTE: 'execute',   // 战士斩杀 / 白骨爪斩杀（读 state._immuneExecute）
    BAG:     'bag'        // 说不得·布袋（读 state._ctrlImmune——袋子的本质是控制：不可选 + 不可行动）
});

/** 掉落类型：DROP fact 的 kind / dropKind 唯一来源 */
export const DROP_TYPES = Object.freeze({
    TOKEN: 'token',
    CHEST: 'chest'
});

/** 格子闪示类型：SET_FLASH action 与 data-flash 的唯一来源 */
export const FLASH_TYPES = Object.freeze({
    ATTACK: 'attack',
    DEFEND: 'defend',
    DEAD: 'dead',
    CHEER: 'cheer'
});

/** 阵营类型：unit.camp 与所有阵营判断的唯一来源 */
export const CAMP_TYPES = Object.freeze({
    ALLY: 'ally',
    ENEMY: 'enemy'
});

/** 职业类型：unit.role 与所有职业判断的唯一来源 */
export const ROLE_TYPES = Object.freeze({
    WARRIOR: '战士',
    DEFENDER: '防战',
    RANGED: '远程',
    FLYER: '飞行',
    // 标枪（唐文亮独占·弱精英）：中程投射、天然不吃遮挡；射程按自身行段（4~6→对方1~6 / 7~9→对方1~3）。
    //   不进 CONFIG.ROLES（不参与随机职业抽取 / 模板凑职），只作单位身份职业；加成数值同战士（content roles.标枪）
    JAVELIN: '标枪',
    // 蝴蝶（小昭·姊独占·身份职业）：目的只是「不再是远程身份」，避免把流星赶月拉进海克斯候选池；
    //   进 CONFIG.ROLES 会污染随机职业池，故同标枪先例只作身份职业。
    //   打人方式不变：未命中基础、远程成长、射箭演出由 core/03、fx/88 显式并入 RANGED 分支。
    BUTTERFLY: '蝴蝶',
    // 蜘蛛（小昭·妹·初始身份职业）：仅作初始身份，回合开始蛛变即换成四职业之一；
    //   不进 CONFIG.ROLES（不参与随机抽取）；打人方式按近战（203 isMelee 显式并入）。
    SPIDER: '蜘蛛',
    // 炎魔（第6关·炎魔狮王独占·身份职业）：图标 🐲；不进 CONFIG.ROLES，只用于关卡展示与身份。
    //   该单位不普攻，打人方式由 mechanic 驱动；加成同远程（content roles.炎魔）。
    BLAZE_LORD: '炎魔'
});

/** 伤害类型：这一刀「怎么算出来的」（只做标签记账，规则由后续步骤消费） */
export const DAMAGE_TYPES = Object.freeze({
    FORMULA: 'formula',   // 走攻防公式（普攻 + 技能加成）
    TRUE: 'true',         // 直接扣血、打别人（白骨爪、吸星、业火、真伤）
    SPLASH: 'splash',     // 溅射
    REFLECT: 'reflect',   // 反伤
    DOT: 'dot',           // 持续伤害
    EXECUTE: 'execute',   // 斩杀
    SELF: 'self'          // 自损（只打自己）
});

/**
 * 伤害响应开关表：「这一刀吃不吃 X」的唯一事实源。
 *   所有「能不能闪 / 能不能反 / 吸不吸血 / 吃不吃减伤 / 吃不吃盾 / 算不算伤害」的判断都查本表，
 *   禁止在 core/modules 里再写 `dmgType === 'dot'` 这类硬编码分支（体检 332 规则会拦新增）。
 *   改行为 = 改这张表，不改散落各处的 if。
 */
export const DAMAGE_RESPONSE_TABLE = Object.freeze({
    [DAMAGE_TYPES.FORMULA]: { canDodge: true, canCounter: true, leechB: true, leechA: true, triggersReflect: true, reducedByMods: true, absorbedByShield: true, countsAsDamage: true },
    [DAMAGE_TYPES.TRUE]: { canDodge: false, canCounter: true, leechB: false, leechA: true, triggersReflect: true, reducedByMods: false, absorbedByShield: false, countsAsDamage: true },
    [DAMAGE_TYPES.SPLASH]: { canDodge: false, canCounter: false, leechB: false, leechA: true, triggersReflect: false, reducedByMods: true, absorbedByShield: true, countsAsDamage: true },
    [DAMAGE_TYPES.REFLECT]: { canDodge: false, canCounter: false, leechB: false, leechA: true, triggersReflect: false, reducedByMods: false, absorbedByShield: true, countsAsDamage: true },
    [DAMAGE_TYPES.DOT]: { canDodge: false, canCounter: false, leechB: false, leechA: true, triggersReflect: false, reducedByMods: false, absorbedByShield: false, countsAsDamage: true },
    [DAMAGE_TYPES.EXECUTE]: { canDodge: false, canCounter: false, leechB: false, leechA: false, triggersReflect: false, reducedByMods: false, absorbedByShield: false, countsAsDamage: true },
    [DAMAGE_TYPES.SELF]: { canDodge: false, canCounter: false, leechB: false, leechA: false, triggersReflect: false, reducedByMods: false, absorbedByShield: false, countsAsDamage: false }
});

/** 伤害来源：这一刀「是谁打出来的」 */
export const DAMAGE_SOURCES = Object.freeze({
    ATTACK: 'attack',     // 普通攻击
    SKILL: 'skill',       // 技能（主动或被动触发）
    PASSIVE: 'passive',   // 被动出手（反击/追击/跟随/随动/联动/连击刀）
    SYSTEM: 'system'      // 系统效果（毒、反伤、自损、斩杀）
});

/** 战斗信号类型：eventBus.on / eventBus.emit 的信号名唯一来源 */
export const SIGNAL_TYPES = Object.freeze({
    ON_ROUND_START: 'onRoundStart',
    ON_ROUND_END: 'onRoundEnd',
    // 整回合收尾（每回合仅一次）：所有单位行动完 + 死亡结算完之后广播。
    //   ⚠️ ON_ROUND_END 是「每次出手后」广播，拿它做每回合一次的效果会重复触发；
    //   「回合结束前」类机制（炎魔狮王·炎爆）一律挂这里。
    ROUND_SETTLED: 'roundSettled',
    BEFORE_ACTION_SELECT: 'beforeActionSelect',
    BEFORE_ATTACK: 'beforeAttack',
    BEFORE_SELECT_TARGET: 'beforeSelectTarget',
    // 选敌完成·出手前（core/10 带 log 广播）：给「出手声明」类机制一个早于命中/闪避判定的日志通道
    AFTER_SELECT_TARGET: 'afterSelectTarget',
    BEFORE_DAMAGE_CALC: 'beforeDamageCalc',
    BEFORE_DAMAGE_APPLY: 'beforeDamageApply',
    ON_DODGE: 'onDodge',
    AFTER_DAMAGE_APPLIED: 'afterDamageApplied',
    // 打中确认（2026-12-13 阶段 A）：这一下「落到目标身上」成立，独立于「掉了多少血」。
    //   常规路径在 buildAttackGroup 之后、AFTER_DAMAGE_APPLIED 之前发；护罩挡下（absorb='shield'）也发（dmg: 0）。
    //   闪避 / 走空 / 飞天·断锤（absorb='immune'）不发——那些语义是「没落到身上」。
    //   分类依据见 文件汇总20260730/12 协议与准则/19 技能分类体系.md §三 层③。
    HIT_CONFIRMED: 'hitConfirmed',
    // 技能发动（2026-12-13 阶段 B）：某机制的「核心效果真正落地」那一刻——
    //   不是播报、不是条件满足、不是命中。例：空见护罩真的挂到目标身上、空智偷学真的嫁接完成、
    //   灭绝第三击倍率真的写进伤害。冷谦「冷面寒铁」只咬这个信号（不再用 AFTER_DAMAGE_APPLIED 猜）。
    //   统一入口 modules/305 emitSkillActivated()，禁止机制各自 eventBus.emit。
    SKILL_ACTIVATED: 'skillActivated',
    AFTER_ATTACK: 'afterAttack',
    AFTER_MISS: 'afterMiss',
    // 本击被免疫（小昭·妹飞天等）：core/10 免疫分支提前 return、不广播 AFTER_ATTACK；
    //   给「这一击虽未落地、但仍算一次出手」的机制（宋青书性奋额外攻击）一条专用通道，零外溢
    AFTER_ATTACK_IMMUNE: 'afterAttackImmune',
    ON_UNIT_DEATH: 'onUnitDeath',
    // 单位登场（召唤/复活）：spawnUnit 与圣火不熄复活两处统一发，payload { unit, team, log }
    //   用于「某角色一登场就要立刻触发」的机制（宋青书舔狗转换靠它，不再等回合开始扫）
    ON_UNIT_SPAWNED: 'onUnitSpawned',
    // 额外行动额度被消耗（core/210 行动循环，此时尚未真正出手）：payload { unit, log }
    //   用于「额外行动的代价要等真正执行时才结算」的机制（宋青书苦练成痴：扣血/播报落在第二击前）
    ON_EXTRA_ACTION: 'onExtraAction',
    ON_POSITION_SWAP: 'onPositionSwap',
    BEFORE_STATE_TRANSITION: 'beforeStateTransition',
    ON_BEFORE_DEATH: 'onBeforeDeath',
    // 单位状态变化统一广播：所有"单位状态变了"的机制信号都走这个
    ON_UNIT_STATE_CHANGE: 'onUnitStateChange',
    // 单位行动完成广播：每次该单位走完自己的回合（攻击/休息/被遮挡）后发一次
    ON_UNIT_ACTED: 'onUnitActed',
    // 溅射伤害逐目标广播：SPLASH 效果每打完一个目标发一次（乘风波及 / 流星溅射）。
    //   专供"挨打增益"类被动（胖远桥莽撞）——它们只认 AFTER_DAMAGE_APPLIED，而那条只发主目标；
    //   若在溅射时重发 AFTER_DAMAGE_APPLIED，LEECH / 流星 / 嗜血等十余条监听会把溅射当一次完整攻击。
    SPLASH_DAMAGED: 'splashDamaged',
    // 白骨爪连锁逐爪广播：CLAW_CHAIN 每结算一爪发一次（爪击不走伤害计算管线，无 dmgCalc）。
    //   专供小昭·姊乾坤衍生——BEFORE_DAMAGE_CALC 每次攻击只 emit 一次，爪击拿不到「每爪」语义。
    CLAW_HIT_APPLIED: 'clawHitApplied',
    CLAW_DAMAGE_APPLIED: 'clawDamageApplied',  // 白骨爪实扣值落地（窄通道，不惊动 AFTER_DAMAGE_APPLIED 老监听）
    HP_LOSS_APPLIED: 'hpLossApplied',          // 2026-11-21 老板拍板：承伤桶口径=所有实扣伤害——core/214 applyStatChange 咽喉统一广播
    // 斩杀落地前广播（EXECUTE handler 每处决一个目标发一次）：监听方可把本次斩杀拦下（payload.cancelled=true）。
    //   专供庄铮·断锤三式——斩杀不是伤害、不经 BEFORE_DAMAGE_APPLY，未触发时会被直接带走。
    EXECUTE_APPLIED: 'executeApplied'
});

/**
 * 角度 → 信号对照表（ANGLE_SIGNALS）：MECHANIC_META.angles 的门禁依据。
 *   来源：`19 技能分类体系.md` §1 总表「对应信号」列 + §4.2 已登记的合并缺口。
 *   判据（tests/mechanic-meta-coverage.mjs 第 6 组）：机制声明了某角度，其 trigger 里
 *   必须至少有一条信号落在该角度的集合内。值一律用 SIGNAL_TYPES 真值，禁止裸字符串。
 *   `shared: true` = 19 号 §4.2 明写的「两角度共用一条信号」，不是本表新造的映射：
 *     · AFTER_DAMAGE_APPLIED 同时算「命中」与「伤害」（§4.2-1：一次广播同时承载打中/掉血/吸血）
 *     · AFTER_ATTACK 同时算「出手」与「命中」（实现上 afterAttack 只在落地后发，未命中走 afterMiss）
 *     · 治疗/吸血无独立广播（§4.2-2：LEECH/HEAL 是挂在 AFTER_DAMAGE_APPLIED / 回合信号上的效果声明），
 *       故 SUSTAIN 只能按「承载它的信号」近似校验
 */
export const ANGLE_SIGNALS = Object.freeze({
    // 技能施放也算一次行动 —— 2026-12-14 补（SKILL_ACTIVATED = 机制核心效果真正落地的那一刻，等价于「技能真的用出去了」）
    [ANGLE_TYPES.ATTACK]: [SIGNAL_TYPES.BEFORE_ATTACK, SIGNAL_TYPES.AFTER_ATTACK, SIGNAL_TYPES.AFTER_ATTACK_IMMUNE, SIGNAL_TYPES.SKILL_ACTIVATED],
    // CLAW_HIT_APPLIED 补进命中 —— 2026-12-14（白骨爪每结算一爪发一次 = 一爪打中，19 号 §1 第 2 行「落到对方身上」）
    [ANGLE_TYPES.HIT]: [SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, SIGNAL_TYPES.HIT_CONFIRMED, SIGNAL_TYPES.AFTER_MISS, SIGNAL_TYPES.ON_DODGE, SIGNAL_TYPES.AFTER_ATTACK, SIGNAL_TYPES.CLAW_HIT_APPLIED],
    [ANGLE_TYPES.DAMAGE]: [SIGNAL_TYPES.HP_LOSS_APPLIED, SIGNAL_TYPES.SPLASH_DAMAGED, SIGNAL_TYPES.CLAW_DAMAGE_APPLIED, SIGNAL_TYPES.AFTER_DAMAGE_APPLIED],
    [ANGLE_TYPES.SUSTAIN]: [SIGNAL_TYPES.HIT_CONFIRMED, SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, SIGNAL_TYPES.ON_ROUND_START, SIGNAL_TYPES.ROUND_SETTLED, SIGNAL_TYPES.ON_UNIT_ACTED],
    [ANGLE_TYPES.SHIELD]: [SIGNAL_TYPES.BEFORE_DAMAGE_APPLY],
    // ON_POSITION_SWAP 补进状态 —— 2026-12-14（换位就是状态改变，19 号 §1 第 6 行举例含「换位」）
    [ANGLE_TYPES.STATE]: [SIGNAL_TYPES.ON_UNIT_STATE_CHANGE, SIGNAL_TYPES.ON_POSITION_SWAP],
    [ANGLE_TYPES.TRIGGER]: [SIGNAL_TYPES.ON_ROUND_START, SIGNAL_TYPES.ON_UNIT_DEATH, SIGNAL_TYPES.ON_EXTRA_ACTION, SIGNAL_TYPES.ON_UNIT_SPAWNED, SIGNAL_TYPES.BEFORE_SELECT_TARGET],
    // ON_BEFORE_DEATH / BEFORE_STATE_TRANSITION 补进验证 —— 2026-12-14（「能不能发生」：死亡前可拦、状态切换前判定）
    [ANGLE_TYPES.VALIDATE]: [SIGNAL_TYPES.BEFORE_SELECT_TARGET, SIGNAL_TYPES.BEFORE_DAMAGE_CALC, SIGNAL_TYPES.BEFORE_DAMAGE_APPLY, SIGNAL_TYPES.ON_BEFORE_DEATH, SIGNAL_TYPES.BEFORE_STATE_TRANSITION]
});


/** 单位状态变化类型：ON_UNIT_STATE_CHANGE 信号的 changeType 唯一来源 */
export const STATE_CHANGE_TYPES = Object.freeze({
    DEATH: 'death',              // 单位死亡
    POSITION: 'position',        // 位置变更（换位/击退/落地）
    FLYING: 'flying',            // 飞天
    LANDING: 'landing',          // 落地
    ATTACHED: 'attached',        // 附身
    RETURNED: 'returned',        // 飞回
    STUNNED: 'stunned',          // 眩晕
    TRANSFORMED: 'transformed',  // 张无忌变身
    ROLE_CHANGED: 'roleChanged'  // 蛛变换职业
});

/** Buff 子类型：跨层传递的 buffType 唯一来源（不再用裸字符串） */
export const BUFF_SUBTYPES = Object.freeze({
    BUFF_STAT: 'buff_stat',
    WIND_ASSAULT: 'wind_assault',
    METEOR_SPLASH: 'meteor_splash',
    METEOR_BONUS: 'meteor_bonus',
    SUMMON: 'summon',
    DESTROY: 'destroy',
    SWAP: 'swap',
    PUSH: 'push',
    ELITE_XINGFEN: 'elite_xingfen',
    ELITE_XINHUN: 'elite_xinhun',
    ELITE_KUAILE_HEAL: 'elite_kuaile_heal',
    QIANKUN_ATK: 'qiankun_atk'
});

/** Store 动作类型：battleReducer 消费的 action.type 唯一来源 */
export const STORE_ACTION_TYPES = Object.freeze({
    INIT: 'INIT',
    SET_FLASH: 'SET_FLASH',
    SET_VISUAL: 'SET_VISUAL',
    CLEAR_ALL_FLASH: 'CLEAR_ALL_FLASH',
    CLEAR_UNIT_FLASH: 'CLEAR_UNIT_FLASH',
    APPLY_EVENTS: 'APPLY_EVENTS',
    ADD_UNIT: 'ADD_UNIT',
    REMOVE_UNIT: 'REMOVE_UNIT',
    HP_CHANGE: 'hp-change',
    SET_UNITS: 'SET_UNITS',
    // 状态三轨收敛：回合数由 battleStore 持有（原先散在 c.UI.round）
    SET_ROUND: 'SET_ROUND'
});

/** UIHandler 键：GlobalStore.setUIHandler / getUIHandler 的唯一合法取值来源（set/get 入口校验） */
export const UI_HANDLER_KEYS = Object.freeze({
    // 主状态 / 渲染（ui/704-main-state.js、player/510-renderer.js 注册）
    UPDATE_UI: 'updateUI',
    SET_RENDER_STORE: 'setRenderStore',
    SPAWN_VICTORY_EFFECTS: 'spawnVictoryEffects',
    UPDATE_BUFF_SLOTS: 'updateBuffSlots',
    TICK_BUFF_DURATIONS: 'tickBuffDurations',
    FADE_BGM_TO: 'fadeBGMTo',
    SHOW_BATTLE_REPORT: 'showBattleReport',
    SHOW_BUFF_POPUP: 'showBuffPopup',
    UPDATE_BUTTONS: 'updateButtons',
    ENABLE_ALL_BUTTONS: 'enableAllButtons',
    UPDATE_SPEED_BUTTONS: 'updateSpeedButtons',
    ACTIVATE_SCROLL_SLOWDOWN: 'activateScrollSlowdown',
    RESTORE_SPEED_FROM_SCROLL: 'restoreSpeedFromScroll',
    AUTO_SCROLL_LOG: 'autoScrollLog',
    UPDATE_SCORE_BADGE: 'updateScoreBadge',
    SCROLL_LOG_TO_BOTTOM: 'scrollLogToBottom',
    // 战斗流程：弹窗 / 瞄准 / 小昭形态 / 暂停态
    SHOW_FLY_DIRECTION_POPUP: 'showFlyDirectionPopup',
    SHOW_HANLISA_AIM: 'showHanlisaAim',
    SWITCH_XIAO_ZHAO_FORM: 'switchXiaoZhaoForm',
    SWITCH_DISCIPLE: 'switchDisciple',        // 机制弟子四选一原地换人（ui/706 注册，ui/709 摆位阶段调用）
    SYNC_DISCIPLE_SWITCH_BTN: 'syncDiscipleSwitchBtn',  // 弟子切换按钮显隐/文案同步（ui/709 注册）
    SYNC_XIAO_ZHAO_SWITCH_BTN: 'syncXiaoZhaoSwitchBtn',
    SYNC_PAUSE_STATE: 'syncPauseState',
    ON_ANY_BUTTON_CLICK: 'onAnyButtonClick',
    RESET_IS_BATTLE_STARTING: 'resetIsBattleStarting',
    OPEN_DETAIL_POPUP: 'openDetailPopup',
    OPEN_PERF_PANEL: 'openPerfPanel',
    // 联机 / 回放 / 会话
    SYNC_NET_POSITIONS: 'syncNetPositions',
    SEND_NET_LINEUP: 'sendNetLineup',
    START_REPLAY_FROM_FILE: 'startReplayFromFile',
    GO_BACK_TO_COVER: 'goBackToCover',
    HOST_WAIT_RECONNECT: 'hostWaitReconnect',
    SWAP_ALLY_POSITIONS: 'swapAllyPositions',
    // 圣火令主动（2026-11-13）：
    //   ON_HOLY_TOKEN_DROP —— player/502 掉落动画结束 → 通知 ui/723 亮右下角待用图标
    //   ON_CONTINUE_FOR_HEX —— ui/709 暂停/下一回合恢复时调 → 让圣火令飞入战场中央
    ON_HOLY_TOKEN_DROP: 'onHolyTokenDrop',
    ON_CONTINUE_FOR_HEX: 'onContinueForHex',
    // 张无忌专属（2026-11-13）：拖拽选目标
    SHOW_ZHANG_TARGET_PICKER: 'showZhangTargetPicker',
    // 杨逍专属（2026-12-06）：左使令牌拖拽窗口（ui/725 注册，player/512 消费窗口里调）——12-07 补登记，批次漏
    SHOW_YANGXIAO_TOKEN_PICKER: 'showYangxiaoTokenPicker'
});