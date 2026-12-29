// core/261-mechanic-decl-schema.js — 数据驱动技能机制声明形状、字段契约与安装期校验（从 core/216 拆出，逻辑与报错文案零改动）
// 预估字节数：约 8.0 KB
export const VER = 'core/261-mechanic-decl-schema.js V1.0.0';

import { SIGNAL_TYPES, MECHANIC_EFFECT_TYPES, MECHANIC_TARGET_RULES } from '../infra/106-battle-enums.js';
import { getMechanicHandler } from './219-mechanic-registry.js';
import { getAbilityCardByMechanicType } from './247-ability-context.js';
import { validateEffectBlocks } from './248-effect-instances.js';

/**
 * mechanics 条目声明形状（content/001 characters.*.mechanics[] / 拍平后带 name 的声明）。
 * @typedef {Object} MechanicDecl
 * @property {string} name 角色名（buildMechanicDeclarations 拍平时补入）
 * @property {string} [type] 顶层机制类型（core/219 注册表/本地安装器）
 * @property {string} [targetRule] 选敌规则（仅 MECHANIC_TARGET_RULES 两值）
 * @property {string} [camp] 运行时阵营（withRuntimeCamp 补入）
 * @property {Object[]} [onHitEffects]
 * @property {Object[]} [beforeDamageEffects]
 * @property {Object[]} [attributeMods]
 * @property {Object[]} [dodgeRules]
 */
/** @typedef {Readonly<Record<string, string>>} FieldKindSchema */

// 四类内层容器允许的元素 type 名单（值来自 infra/106 枚举，JSON 侧字符串由安装期校验兜）。
/** @type {Readonly<Record<string, Set<string>>>} */
const LOCAL_EFFECT_TYPES = Object.freeze({
    onHitEffects: new Set(Object.values(MECHANIC_EFFECT_TYPES.ON_HIT)),
    beforeDamageEffects: new Set(Object.values(MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE)),
    attributeMods: new Set(Object.values(MECHANIC_EFFECT_TYPES.ATTRIBUTE_MODS)),
    dodgeRules: new Set(Object.values(MECHANIC_EFFECT_TYPES.DODGE_RULES))
});

// 四类内层效果的必需字段契约：字段名必须与下方分发链实际读取的一致，改读取先改这里。
/** @type {Readonly<Record<string, Readonly<Record<string, FieldKindSchema>>>>} */
const INNER_FIELD_SCHEMA = Object.freeze({
    onHitEffects: Object.freeze({
        [MECHANIC_EFFECT_TYPES.ON_HIT.LEECH]: { minRatio: 'number', maxRatio: 'number' },
        [MECHANIC_EFFECT_TYPES.ON_HIT.HEAL_MAX_HP_PCT]: { pct: 'number' },
        [MECHANIC_EFFECT_TYPES.ON_HIT.POISON]: { duration: 'number', dotPercents: 'numberArray' },
        [MECHANIC_EFFECT_TYPES.ON_HIT.BONUS_LOST_HP]: { ratio: 'number' }
    }),
    beforeDamageEffects: Object.freeze({
        [MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.IGNORE_DEF]: { ratio: 'number' },
        [MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.DAMAGE_MULTIPLIER_IF_POISONED]: { bonus: 'number' },
        [MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.BONUS_LOST_HP]: { ratio: 'number' },
        [MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.BONUS_TARGET_CURRENT_HP]: { ratio: 'number' }
    }),
    attributeMods: Object.freeze({
        [MECHANIC_EFFECT_TYPES.ATTRIBUTE_MODS.FORTIFY_INCREMENT_MUL]: { mult: 'number' }
    }),
    dodgeRules: Object.freeze({
        [MECHANIC_EFFECT_TYPES.DODGE_RULES.LOST_HP_PERCENT]: { max: 'number' }
    })
});

const TARGET_RULE_TYPES = new Set(Object.values(MECHANIC_TARGET_RULES));

// 字段契约 kind 口径：number 有限数 / string 非空串 / nonEmptyArray 非空数组 /
//   numberArray 非空且元素全有限数 / stringArray 非空且元素全非空字符串。
function checkKind(value, kind) {
    if (kind === 'number') return typeof value === 'number' && Number.isFinite(value);
    if (kind === 'string') return typeof value === 'string' && value.length > 0;
    if (kind === 'nonEmptyArray') return Array.isArray(value) && value.length > 0;
    if (kind === 'numberArray') return Array.isArray(value) && value.length > 0
        && value.every(x => typeof x === 'number' && Number.isFinite(x));
    if (kind === 'stringArray') return Array.isArray(value) && value.length > 0
        && value.every(x => typeof x === 'string' && x.length > 0);
    return false;
}

// 按 schema 校验单个声明对象的字段，缺字段/类型错立即抛错（where 标明角色与机制，定位到具体数据行）。
function checkFields(obj, schema, where) {
    for (const [key, kind] of Object.entries(schema)) {
        if (!checkKind(obj ? obj[key] : undefined, kind)) {
            let got;
            try { got = JSON.stringify(obj ? obj[key] : undefined); } catch { got = String(obj ? obj[key] : undefined); }
            throw new Error(`[core/216] 机制字段 "${key}" 缺失或类型错（${where}，应为 ${kind}）：${got}`);
        }
    }
}

// 安装期交叉校验：数据声明的每个 type 都必须有人接、每个被读取的字段都必须齐全。
// 顶层 type：core/219 注册表（六大派精英 309~316、机制模块 301 系，字段契约取 handler.fields）或本地安装器（LOCAL_MECHANIC_FIELDS）；
// targetRule：必须在 MECHANIC_TARGET_RULES 内；
// 内层元素：必须落在所属容器的分发名单内且字段过 schema。任一不过立即抛错——
// 漏注册/改名漏跟/字段缺失必须在开局暴露，禁止机制静默失效或算出 NaN。
/**
 * @param {MechanicDecl[]} declarations
 */
export function validateMechanicDeclarations(declarations) {
    for (const decl of declarations) {
        if (!decl) continue;
        if (decl.type) {
            // 已被 core/247 技能卡 mechanicType 接管的 type：由卡自己负责参数校验与安装，不再要求 219 留空壳 handler
            const ownerCard = getAbilityCardByMechanicType(decl.type);
            if (!ownerCard) {
                const handler = getMechanicHandler(decl.type);
                if (!handler) {
                    throw new Error(`[core/216] 未知顶层机制 type "${decl.type}"（角色 ${decl.name}）：未在 core/219 注册（实现在 modules 侧 registerMechanicHandler 登记）`);
                }
                const schema = handler.fields || null;
                if (schema) checkFields(decl, schema, `角色 ${decl.name} 的顶层 ${decl.type}`);
            }
        }
        if (decl.targetRule !== undefined && !TARGET_RULE_TYPES.has(decl.targetRule)) {
            throw new Error(`[core/216] 未知 targetRule "${decl.targetRule}"（角色 ${decl.name}）：mechanics 入口只放行 ${[...TARGET_RULE_TYPES].join(' / ')}（MECHANIC_TARGET_RULES，由 installTargetRule 挂 BEFORE_SELECT_TARGET 钩子）；其余 TARGET_RULES 值不走本入口——不声明即默认选敌，癫/嘲讽等由对应机制接管`);
        }
        for (const [container, allow] of Object.entries(LOCAL_EFFECT_TYPES)) {
            const arr = decl[container];
            if (!Array.isArray(arr)) continue;
            const fieldSchema = INNER_FIELD_SCHEMA[container];
            for (const el of arr) {
                const t = el && el.type;
                if (typeof t !== 'string' || !allow.has(t)) {
                    throw new Error(`[core/216] 未知内层效果 type "${t}"（角色 ${decl.name} 的 ${container}）：不在 core/216 的分发名单内`);
                }
                checkFields(el, fieldSchema[t] || {}, `角色 ${decl.name} 的 ${container}.${t}`);
            }
        }
        if (decl.blocks !== undefined) {
            validateEffectBlocks(decl.blocks, `角色 ${decl.name} 的 blocks`);
            for (const b of decl.blocks) {
                if (b.when !== undefined && !resolveBlockSignal(b.when)) {
                    throw new Error(`[core/216] 效果积木 "${b.key}" 的 when 信号未知（角色 ${decl.name}）：${b.when}`);
                }
                if (b.priority !== undefined && typeof b.priority !== 'number') {
                    throw new Error(`[core/216] 效果积木 "${b.key}" 的 priority 必须是数字（角色 ${decl.name}）`);
                }
            }
        }
    }
}

// 从 gameData 拍平 mechanics 声明（{name, ...mech}），安装与体检对账共用，避免两处各写一份遍历。
/**
 * @param {*} gameData
 * @returns {MechanicDecl[]}
 */
export function buildMechanicDeclarations(gameData) {
    const declarations = [];
    if (!gameData || !gameData.characters) return declarations;
    for (const [name, character] of Object.entries(gameData.characters)) {
        if (!Array.isArray(character.mechanics)) continue;
        for (const mech of character.mechanics) {
            if (mech && typeof mech === 'object') declarations.push({ name, ...mech });
        }
    }
    return declarations;
}

export function resolveBlockSignal(when) {
    if (typeof when !== 'string' || !when) return null;
    const mapped = SIGNAL_TYPES[when] || when;
    const all = typeof SIGNAL_TYPES === 'object' ? Object.values(SIGNAL_TYPES) : [];
    return all.indexOf(mapped) >= 0 ? mapped : null;
}
