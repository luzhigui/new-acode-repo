// core/218-state-keys.js — 单位状态字段 schema 定义与标签化（受控/免控/不可选/待死）
// 预估字节数：约 12.1 KB（约 12100 字节）
// V2.18.1 | 2026-12-29 线B：补 setUntargetable 语义写入口，迁移剩余直写 _untargetable/_originalPos/_base* 写入点
// V2.18.0 | 2026-12-28 Q6：并入 core/260 的 11 个高频 state._ 语义读写 accessor（原 260 退为 re-export 壳）
// V2.17.0 | 2026-12-26 阶段 1.2：新增 _acted/_isDead/_stunned 语义读写函数（isActed/setActed 等）
export const VER = 'core/218-state-keys.js V2.18.1';
import { STATE_FIELD_TYPES, STATE_TAGS, ROUND_STATE_SCHEMA, BATTLE_STATE_SCHEMA, ROUND_STATE_KEYS, BATTLE_STATE_KEYS } from './233-state-schema-data.js';
export { STATE_FIELD_TYPES, STATE_TAGS, ROUND_STATE_SCHEMA, BATTLE_STATE_SCHEMA, ROUND_STATE_KEYS, BATTLE_STATE_KEYS };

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
            return hasStateTag(st, STATE_TAGS.IMMUNE_POISON);
        case 'execute':
            return hasStateTag(st, STATE_TAGS.IMMUNE_EXECUTE);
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
export function setPendingDeath(unitOrState, value) {
    const st = _stateOf(unitOrState);
    if (st) st._pendingDeath = !!value;
}

// ── 高频跨文件状态键语义读写（阶段 1.2）：外部不再裸读/裸写 state._xxx ──
function _stateOf(unitOrState) {
    if (!unitOrState) return null;
    return unitOrState.state ? unitOrState.state : unitOrState;
}
export function isActed(unitOrState) {
    const st = _stateOf(unitOrState);
    return !!(st && st._acted);
}
export function setActed(unitOrState, value) {
    const st = _stateOf(unitOrState);
    if (st) st._acted = !!value;
}
export function isDeadFlag(unitOrState) {
    const st = _stateOf(unitOrState);
    return !!(st && st._isDead);
}
export function setDeadFlag(unitOrState, value) {
    const st = _stateOf(unitOrState);
    if (st) st._isDead = !!value;
}
export function isStunnedFlag(unitOrState) {
    const st = _stateOf(unitOrState);
    return !!(st && st._stunned);
}
export function setStunnedFlag(unitOrState, value) {
    const st = _stateOf(unitOrState);
    if (st) st._stunned = !!value;
}

/** 不可被选中（正在飞天/附身/布袋等标记窗口） */
export function isUntargetable(unitOrState) {
    return hasStateTag(unitOrState, STATE_TAGS.UNTARGETABLE);
}
export function setUntargetable(unitOrState, value) {
    const st = _stateOf(unitOrState);
    if (st) st._untargetable = !!value;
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

// ── 高频 state._ 字段统一语义读写（Q6 自 core/260 并入；底层字段名不变，兼容快照/回放）──
const _S = u => (u && u.state) || null;
const _GET = (key, def) => (u) => { const s = _S(u); return s && s[key] !== undefined ? s[key] : def; };
const _SET = (key) => (u, v) => { const s = _S(u); if (s) s[key] = v; return v; };
export const getStateOriginalPos = _GET('_originalPos', undefined);
export const setStateOriginalPos = _SET('_originalPos');
export const getStatePermShield = _GET('_permShield', 0);
export const setStatePermShield = _SET('_permShield');
export const getStateShield = _GET('_shield', 0);
export const setStateShield = _SET('_shield');
export const getStatePermanentBuffs = _GET('_permanentBuffs', undefined);
export const setStatePermanentBuffs = _SET('_permanentBuffs');
export const getStateBaseMaxHp = _GET('_baseMaxHp', undefined);
export const setStateBaseMaxHp = _SET('_baseMaxHp');
export const getStateBaseAtk = _GET('_baseAtk', undefined);
export const setStateBaseAtk = _SET('_baseAtk');
export const getStateBaseDef = _GET('_baseDef', undefined);
export const setStateBaseDef = _SET('_baseDef');
export const isStateLinkAttack = (u) => !!_GET('_isLinkAttack', false)(u);
export const setStateLinkAttack = _SET('_isLinkAttack');
export const getStateButterflyHost = _GET('_butterflyHost', null);
export const setStateButterflyHost = _SET('_butterflyHost');
export const getStateHlsCharging = _GET('_hlsCharging', 0);
export const setStateHlsCharging = _SET('_hlsCharging');
