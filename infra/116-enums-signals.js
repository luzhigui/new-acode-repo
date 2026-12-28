// infra/116-enums-signals.js — 信号与状态层：单位事件/免疫/掉落/闪屏/阵营/职业/伤害类型与响应表/信号/状态变更/buff子类型/存储动作/UI处理器键
// 由 infra/106-battle-enums.js 拆分（V1.18.0）。对外导出面不变：全仓只用 106 聚合出口。
// 预估字节数：约 19.9 KB（20345 字节）
export const VER = 'infra/116-enums-signals.js V1.0.2';

import { ANGLE_TYPES } from './114-enums-core-types.js';

/**
 * 单种伤害类型的响应开关。
 * @typedef {Object} DamageResponse
 * @property {boolean} canDodge
 * @property {boolean} canCounter
 * @property {boolean} leechB
 * @property {boolean} leechA
 * @property {boolean} triggersReflect
 * @property {boolean} reducedByMods
 * @property {boolean} absorbedByShield
 * @property {boolean} countsAsDamage
 */


/** 单位事件类型：emitEvent 发出、APPLY_EVENTS 消费的事件标识唯一来源 */
/** @type {Readonly<Record<string, string>>} */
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
/** @type {Readonly<Record<string, string>>} */
export const IMMUNE_KINDS = Object.freeze({
    CONTROL: 'control',   // 眩晕/击退/换位等控制与位移（读 state._ctrlImmune）
    POISON:  'poison',    // 挂毒与 dot 结算（读 state._immunePoison）
    EXECUTE: 'execute',   // 战士斩杀 / 白骨爪斩杀（读 state._immuneExecute）
    BAG:     'bag'        // 说不得·布袋（读 state._ctrlImmune——袋子的本质是控制：不可选 + 不可行动）
});

/** 掉落类型：DROP fact 的 kind / dropKind 唯一来源 */
/** @type {Readonly<Record<string, string>>} */
export const DROP_TYPES = Object.freeze({
    TOKEN: 'token',
    CHEST: 'chest'
});

/** 格子闪示类型：SET_FLASH action 与 data-flash 的唯一来源 */
/** @type {Readonly<Record<string, string>>} */
export const FLASH_TYPES = Object.freeze({
    ATTACK: 'attack',
    DEFEND: 'defend',
    DEAD: 'dead',
    CHEER: 'cheer'
});

/** 阵营类型：unit.camp 与所有阵营判断的唯一来源 */
/** @type {Readonly<Record<string, string>>} */
export const CAMP_TYPES = Object.freeze({
    ALLY: 'ally',
    ENEMY: 'enemy'
});

/** 职业类型：unit.role 与所有职业判断的唯一来源 */
/** @type {Readonly<Record<string, string>>} */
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
    //   打人方式不变：未命中基础、远程成长、射箭演出由 core/203、fx/609 显式并入 RANGED 分支。
    BUTTERFLY: '蝴蝶',
    // 蜘蛛（小昭·妹·初始身份职业）：仅作初始身份，回合开始蛛变即换成四职业之一；
    //   不进 CONFIG.ROLES（不参与随机抽取）；打人方式按近战（203 isMelee 显式并入）。
    SPIDER: '蜘蛛',
    // 炎魔（第6关·炎魔狮王独占·身份职业）：图标 🐲；不进 CONFIG.ROLES，只用于关卡展示与身份。
    //   该单位不普攻，打人方式由 mechanic 驱动；加成同远程（content roles.炎魔）。
    BLAZE_LORD: '炎魔',
    // 魔王（魔化谢逊独占·身份职业）：图标 👹；不进 CONFIG.ROLES，只用于关卡展示与身份。
    //   该单位不普攻，打人方式由 mechanic 驱动；加成同远程（content roles.魔王）。
    DEMON_LORD: '魔王'
});

/** 伤害类型：这一刀「怎么算出来的」（只做标签记账，规则由后续步骤消费） */
/** @type {Readonly<Record<string, string>>} */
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
/** @type {Readonly<Record<string, DamageResponse>>} */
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
/** @type {Readonly<Record<string, string>>} */
export const DAMAGE_SOURCES = Object.freeze({
    ATTACK: 'attack',     // 普通攻击
    SKILL: 'skill',       // 技能（主动或被动触发）
    PASSIVE: 'passive',   // 被动出手（反击/追击/跟随/随动/联动/连击刀）
    SYSTEM: 'system'      // 系统效果（毒、反伤、自损、斩杀）
});

/** 战斗信号类型：eventBus.on / eventBus.emit 的信号名唯一来源 */
/** @type {Readonly<Record<string, string>>} */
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
    // 选敌完成·出手前（core/209 带 log 广播）：给「出手声明」类机制一个早于命中/闪避判定的日志通道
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
    // 统一技能卡出招账单结算（2026-12-25，core/247）：一张技能卡被触发、真正改变了场上状态（血/属性/护盾/控制/效果卡等）
    //   后由账本统一结算并广播。冷谦只订阅本信号（不再订阅 SKILL_ACTIVATED，也不再由各技能手动喊一声）。
    //   payload: { unit, abilityId, owner, label, changes:[...], log }。
    ABILITY_EXECUTED: 'abilityExecuted',
    AFTER_ATTACK: 'afterAttack',
    AFTER_MISS: 'afterMiss',
    // 本击被免疫（小昭·妹飞天等）：core/209 免疫分支提前 return、不广播 AFTER_ATTACK；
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
/** @type {Readonly<Record<string, readonly string[]>>} */
export const ANGLE_SIGNALS = Object.freeze({
    // 技能施放也算一次行动 —— 2026-12-14 补（SKILL_ACTIVATED = 机制核心效果真正落地的那一刻，等价于「技能真的用出去了」）
    [ANGLE_TYPES.ATTACK]: [SIGNAL_TYPES.BEFORE_ATTACK, SIGNAL_TYPES.AFTER_ATTACK, SIGNAL_TYPES.AFTER_ATTACK_IMMUNE, SIGNAL_TYPES.SKILL_ACTIVATED, SIGNAL_TYPES.ABILITY_EXECUTED],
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
/** @type {Readonly<Record<string, string>>} */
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
/** @type {Readonly<Record<string, string>>} */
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
/** @type {Readonly<Record<string, string>>} */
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
/** @type {Readonly<Record<string, string>>} */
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
