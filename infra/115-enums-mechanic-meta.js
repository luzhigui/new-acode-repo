// infra/115-enums-mechanic-meta.js — 机制元表层：能力标签 + MECHANIC_META + 机制效果/目标规则/叠加规则/修饰来源
// 由 infra/106-battle-enums.js 拆分（V1.18.0）。对外导出面不变：全仓只用 106 聚合出口。
// 预估字节数：约 15.1 KB（15433 字节）
export const VER = 'infra/115-enums-mechanic-meta.js V1.1.0';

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
 *   消费方：label → 战报/展示取名；trigger → 挂哪个信号钩子；偷学候选由实际安装的机制自然决定，不再用静态标记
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
// 机制元数据表真源：content/005-mechanic-meta.json（Node 用 fs、浏览器用 fetch 加载）
const __META_URL = new URL('../content/005-mechanic-meta.json', import.meta.url);
let __META_RAW;
if (typeof process !== 'undefined' && process.versions && process.versions.node) {
    const { readFileSync } = await import('node:fs');
    __META_RAW = JSON.parse(readFileSync(__META_URL, 'utf8'));
} else {
    const __resp = await fetch(__META_URL, { cache: 'no-store' });
    if (!__resp.ok) throw new Error('[infra/115] 无法加载 content/005-mechanic-meta.json：HTTP ' + __resp.status);
    __META_RAW = await __resp.json();
}
const __META_DATA = (__META_RAW && __META_RAW.meta) || null;
if (!__META_DATA || typeof __META_DATA !== 'object' || Object.keys(__META_DATA).length === 0) {
    throw new Error('[infra/115] content/005-mechanic-meta.json 缺 meta 段或为空：机制元数据唯一真源禁止空表');
}
/** @type {Readonly<Record<string, MechanicMeta>>} */
export const MECHANIC_META = Object.freeze(__META_DATA);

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
