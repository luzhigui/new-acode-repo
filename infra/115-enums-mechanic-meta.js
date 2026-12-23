// infra/115-enums-mechanic-meta.js — 机制元表层：能力标签 + MECHANIC_META + 机制效果/目标规则/叠加规则/修饰来源
// 由 infra/106-battle-enums.js 拆分（V1.18.0）。对外导出面不变：全仓只用 106 聚合出口。
// 预估字节数：约 73.0 KB（74735 字节）
export const VER = 'infra/115-enums-mechanic-meta.js V1.0.2';

import { MECHANIC_TYPES, ANGLE_TYPES } from './114-enums-core-types.js';

/**
 * MECHANIC_META 单条机制的元信息契约。
 * @typedef {Object} MechanicMeta
 * @property {string} label
 * @property {string} kind
 * @property {string|string[]} [targetRelation]
 * @property {string[]} tags
 * @property {string} [targetRule]
 * @property {string|string[]} [requires]
 * @property {boolean} [stealable]
 * @property {string[]} [angles]
 * @property {string|string[]} [trigger]
 * @property {number|number[]|string} [priority]
 * @property {string} [damageType]
 * @property {string[]} [signalKeys]
 * @property {string} [stacking]
 * @property {string} [consumeAction]
 * @property {string} [onScreen]
 * @property {string[]} [factTypes]
 * @property {string} [anglePending]
 */


// 能力标签（2026-12-16 战斗能力框架第 2 层）：每条机制/技能/组件"实际做了什么"的受控词表。
//   消费方 = tests/mechanic-meta-coverage.mjs（tags 非空数组 + 值必须在表内）；
//   与 angles（观察角度）互补：angles 说"从哪看"，tags 说"是什么效果"。
/** @type {Readonly<Record<string, string>>} */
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
 *       2026-12-22 决策：保留为机制语义的**档案字段**（体检校验合法词表，不是运行双轨）；
 *       运行期叠加规则统一走 STACK_RULES + core/203 canStackWith(rule, existing)。
 *       不强行接进裁定（同一机制下各效果实例的叠层语义可能不同），也不删（会牵动体检口径与 146 条档案）。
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
/** @type {Readonly<Record<string, MechanicMeta>>} */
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
        //   + 抑疗递减(onRoundStart, L.ROUND_START.XUANMING_POISON=10)（modules/349-generic-mechanics.js 的 registerMechanicHandler(DOT_TICK)）
        trigger: ['afterDamageApplied', 'onRoundStart'], priority: [35, 10], damageType: 'reflect',
        signalKeys: ['AFTER_DAMAGE_APPLIED', 'ON_ROUND_START'],
        stacking: 'na', consumeAction: 'no', onScreen: 'fact',
        // 出处：modules/349-generic-mechanics.js 的 registerMechanicHandler(DAMAGE_REFLECT)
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
        // 出处：modules/349-generic-mechanics.js 的 registerMechanicHandler(DOT_TICK)（动态 FACT_TYPES[decl.factKey]）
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
    ['张无忌.nineYang']: { label: '张无忌.nineYang', kind: 'skill', requires: 'hit', targetRelation: ['enemy', 'self'], tags: ['heal', 'buff'], targetRule: 'self', stacking: 'na', stealable: true },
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
 * 容器名与 content JSON 字段一一对应；core/216 安装期逐元素校验，未知 type 抛错。
 * 注意 BONUS_LOST_HP 在 ON_HIT / BEFORE_DAMAGE 两容器都合法（同一值两组登记）。
 */
/** @type {Readonly<Record<string, Readonly<Record<string, string>>>>} */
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
 * 机制目标规则：mechanics 条目 targetRule 字段的唯一合法来源（校验与钩子安装见 core/216 validateMechanicDeclarations / installTargetRule）。
 * 只放行 lowestHp / highestHpPct 两值——core/216 只给它们装了 BEFORE_SELECT_TARGET 钩子；
 * TARGET_RULES 其余值不走 mechanics 入口（不声明即默认选敌，癫/嘲讽等由对应机制接管），勿把 TARGET_RULES 扩进本表。
 */
/** @type {Readonly<Record<string, string>>} */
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
/** @type {Readonly<Record<string, string>>} */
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
/** @type {Readonly<Record<string, string>>} */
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
/** @type {Readonly<Record<string, string>>} */
export const MOD_SOURCE_KINDS = Object.freeze({
    GROWTH: 'growth',
    BUFF: 'buff',
    PASSIVE: 'passive',
    MECHANIC: 'mechanic'
});
