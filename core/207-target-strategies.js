// core/207-target-strategies.js
// 预估字节数：约 12.6 KB（12871 字节）
import { isActed } from './218-state-keys.js';
import { getTargetRuleStateProviders } from './219-mechanic-registry.js';
export const VER = 'core/207-target-strategies.js V1.3.9';
// V1.3.9 | 2027-01-01 P0 第三批：鹰眼选敌的点脉冷却/截脉状态改走 219 模块探针，核心不点名具体效果实例
// V1.3.8 | 2026-12-29 点脉冷却选敌回避改读 dianXueCd 效果实例
import { isHorseUnit } from './232-unit-kind.js';

import { getFronts, canBeTargeted, isMelee } from './203-battle-utils.js';
import { getGameData } from './201-config-5v5.js';
import { ROLE_TYPES, TARGET_RULES } from '../infra/106-battle-enums.js';

const _strategies = [];
const _poolFilters = [];
// 选目标前的引擎级过滤器：id → fn（Map 保序，同 id 覆盖＝幂等重挂，不堆积）
const _targetFilters = new Map();
// 选敌规则处理器：rule（infra/106 TARGET_RULES）→ fn(unit, validTargets, ctx)（2026-12-16 框架 L3 运行期收口）
const _ruleHandlers = new Map();

// 注册一条默认选敌策略。
// fn(unit, validTargets, ctx) => { target } | { abort: true } | null
//   { target }      = 命中，选它
//   { abort: true } = 主动放弃本次选敌（如近战无前排），不走后续兜底
//   null            = 本策略不适用，继续下一条
export function registerTargetStrategy(fn) {
    if (typeof fn !== 'function') {
        throw new Error('[07-target-strategies] registerTargetStrategy: fn 必须是函数');
    }
    _strategies.push(fn);
}

// 注册一条候选池过滤器（模块侧）。
// fn(unit, candidates, ctx) => 数组 | null
//   返回非空数组 = 用这个池替换候选；返回 null / 空数组 = 不干预（保持原池）。
//   过滤后为空同样不干预——设计口径「极端情况候选全被排除时照默认照打」。
export function registerTargetPoolFilter(fn) {
    if (typeof fn !== 'function') {
        throw new Error('[07-target-strategies] registerTargetPoolFilter: fn 必须是函数');
    }
    _poolFilters.push(fn);
}

// 注册一条「选目标前」的引擎级候选池过滤器（作用于 core/212 selectAttackTarget 的 validTargets）。
// fn(unit, candidates, ctx) => 数组 | null
//   返回数组 = 保留集，引擎原地写回同一 validTargets 引用（length=0 + push，绝不换数组）
//   返回 null = 本过滤器不干预
// 清场时机：core/209 每回合 eventBus.clearAll() 之后，与 clearEliteDodgeRules() 同一处调用
//   ——模块必须在自己的组件 register() 里用固定 id 重挂（同 id 覆盖＝幂等）；
//   挂在模块顶层（import 期）的过滤器第 2 回合起会被清掉且无人重挂，等于静默失效。
export function registerTargetFilter(id, fn) {
    if (!id || typeof id !== 'string') {
        throw new Error('[07-target-strategies] registerTargetFilter: id 必须是非空字符串');
    }
    if (typeof fn !== 'function') {
        throw new Error(`[07-target-strategies] registerTargetFilter: "${id}" 的 fn 必须是函数`);
    }
    _targetFilters.set(id, fn);
}

// 每回合 / 跨局清场：清掉所有已挂过滤器，等模块在 register() 里重挂
export function clearTargetFilters() {
    _targetFilters.clear();
}

// ── 统一候选池出口（2026-11-08）────────────────────────────────────────────
// 所有「挑能打的人」的地方都从这里出池：内部固定跑 canBeTargeted（死活/垂死/蝶蛛/附身/不可选）
// + 全部引擎级过滤器（core/207 注册面，如女装＝敌人不忍下手），调用方只传攻击者与候选来源，
// 不再各自拼池、也不靠自己记得跑过滤链。
// sides：来源数组列表（如 [allySide, enemySide]）；opts.excludeUids 默认排除攻击者本人；
// opts.accept 是调用方的额外业务条件（如「不模仿马」），只做减法、不绕过引擎过滤器。
// opts.rng / opts.isMelee 透传给过滤器 ctx。注意：这里只过滤、不抽签，不改变随机序列。
export function buildTargetCandidates(attacker, sides, opts = {}) {
    const excludeUids = opts.excludeUids || (attacker ? [attacker.uid] : []);
    const candidates = [];
    for (const side of sides) {
        for (const u of side || []) {
            if (!u || excludeUids.includes(u.uid)) continue;
            if (!canBeTargeted(u)) continue;
            if (opts.accept && !opts.accept(u)) continue;
            candidates.push(u);
        }
    }
    const ctx = { rng: opts.rng, isMelee: isMelee(attacker.role) || !!isHorseUnit(attacker) };
    runTargetFilters(attacker, candidates, ctx);
    return candidates;
}

// 按注册顺序跑完所有过滤器，结果原地写回 candidates（emit payload 与策略必须看到同一份）
export function runTargetFilters(unit, candidates, ctx) {
    for (const fn of _targetFilters.values()) {
        const kept = fn(unit, candidates, ctx);
        // 返回输入本身＝池已被过滤器自行原地改过，无需再写回（避免清空后再 push 自己）
        if (!Array.isArray(kept) || kept === candidates) continue;
        candidates.length = 0;
        candidates.push(...kept);
    }
    return candidates;
}

// 依次过所有过滤器；只有返回非空数组的才替换池
export function runTargetPoolFilters(unit, candidates, ctx) {
    let pool = candidates;
    for (const fn of _poolFilters) {
        const r = fn(unit, pool, ctx);
        if (Array.isArray(r) && r.length > 0) pool = r;
    }
    return pool;
}

// 注册一条选敌规则处理器（rule 取 infra/106 TARGET_RULES）
export function registerTargetRuleHandler(rule, fn) {
    if (typeof fn !== 'function') {
        throw new Error('[07-target-strategies] registerTargetRuleHandler: fn 必须是函数');
    }
    _ruleHandlers.set(rule, fn);
}

// 单位出手选敌规则（唯一裁决入口）：鹰眼飞行 → EAGLE_EYE；其余 → DEFAULT_ENEMY（按职业默认链）
export function resolveUnitTargetRule(unit) {
    if (!unit) return TARGET_RULES.DEFAULT_ENEMY;
    if (unit.hasEagleEye && unit.role === ROLE_TYPES.FLYER) return TARGET_RULES.EAGLE_EYE;
    return TARGET_RULES.DEFAULT_ENEMY;
}

// 默认策略链：按注册顺序跑，返回第一个非 null 结果；全部不适用时返回 null
function runDefaultStrategies(unit, validTargets, ctx) {
    for (const fn of _strategies) {
        const r = fn(unit, validTargets, ctx);
        if (r) return r;
    }
    return null;
}

// 按单位规则跑（规则处理器 → 默认链兜底），返回第一个非 null 结果
export function runTargetStrategies(unit, validTargets, ctx) {
    const rule = resolveUnitTargetRule(unit);
    const handler = _ruleHandlers.get(rule);
    if (handler) {
        const r = handler(unit, validTargets, ctx);
        if (r) return r;
    }
    return runDefaultStrategies(unit, validTargets, ctx);
}

// —— 默认策略（顺序敏感：飞行 → 近战 → 兜底随机，与原 core/212 三分支同序）——

// 飞行：低血优先 → 前排 → 随机（池先过模块侧过滤器：杨逍排除已点穴/截脉的敌人）
registerTargetStrategy((unit, validTargets, ctx) => {
    if (unit.role !== ROLE_TYPES.FLYER) return null;
    const rng = ctx.rng;
    const pool = runTargetPoolFilters(unit, validTargets, ctx);
    const lowHpTargets = pool.filter(u => u.hp / u.maxHp < 0.4);
    if (lowHpTargets.length > 0) {
        return { target: lowHpTargets[rng.nextInt(0, lowHpTargets.length - 1)] };
    }
    const fronts = getFronts(pool);
    if (fronts.length > 0) {
        return { target: fronts[rng.nextInt(0, fronts.length - 1)] };
    }
    return { target: pool[rng.nextInt(0, pool.length - 1)] };
});

// 鹰眼选敌分层（2026-11-29 老板口径，四层；EAGLE_EYE 规则处理器，未命中回落默认链）：
//   ① 未行动 && 点穴可用 && 没被截脉（一刀同时点住 + 禁疗）
//   ② 未行动 && 点穴可用（至少控住）
//   ③ 已行动 && 没被截脉（控不住人，就补禁疗）
//   ④ 其余按飞行通用（低血 → 前排 → 随机）
// 能力判定：数据旗 unit.hasEagleEye（任何有鹰眼的飞行单位适用；2026-12-06 去 isYangXiao）
registerTargetRuleHandler(TARGET_RULES.EAGLE_EYE, (unit, validTargets, ctx) => {
    if (!unit || unit.role !== ROLE_TYPES.FLYER) return null;
    const rng = ctx.rng;
    const pool = runTargetPoolFilters(unit, validTargets, ctx);
    const stateOf = (e) => {
        const out = {};
        if (!e) return out;
        for (const fn of getTargetRuleStateProviders()) {
            try { Object.assign(out, fn(e) || {}); } catch (err) { /* 机制侧异常不打断选敌 */ }
        }
        return out;
    };
    const hasCd = (e) => !!stateOf(e).pointLockOnCd;
    const hasJinMai = (e) => !!stateOf(e).healReduced;
    const tier1 = pool.filter(e => !isActed(e) && !hasCd(e) && !hasJinMai(e));
    if (tier1.length > 0) return { target: tier1[rng.nextInt(0, tier1.length - 1)] };
    const tier2 = pool.filter(e => !isActed(e) && !hasCd(e));
    if (tier2.length > 0) return { target: tier2[rng.nextInt(0, tier2.length - 1)] };
    // ③ 已行动但没被截脉：控不住人，就至少补禁疗
    //    旧第②层是「已行动 && 冷却中」，等于专门再打刚被自己点晕的人（第二刀只能「穴道还麻着」）
    const tier3 = pool.filter(e => isActed(e) && !hasJinMai(e));
    if (tier3.length > 0) return { target: tier3[rng.nextInt(0, tier3.length - 1)] };
    return null;   // 四层都没命中 → 回落默认链（飞行低血 → 前排 → 随机）
});

// 近战 / 拒马：打前排；无前排则主动放弃（不走兜底）
registerTargetStrategy((unit, validTargets, ctx) => {
    if (!ctx.isMelee) return null;
    const fronts = getFronts(validTargets);
    if (fronts.length === 0) return { abort: true };
    return { target: fronts[ctx.rng.nextInt(0, fronts.length - 1)] };
});

// 标枪：中程投射——按自身行段取对方射程内目标（4~6 号位打对方 1~6，7~9 号位只打对方 1~3）；
//   射程内无人 → 主动放弃（休息，不走兜底）。射程表读 content roles.标枪.rangeByRow（数据驱动）
registerTargetStrategy((unit, validTargets, ctx) => {
    if (unit.role !== ROLE_TYPES.JAVELIN) return null;
    // 射程三分支：789 打对方 123 / 456 打 1~6 / 123 打全场（原 123 与 456 共用 mid）
    const rowKey = unit.pos >= 7 ? 'back' : (unit.pos >= 4 ? 'mid' : 'front');
    const range = getGameData()?.roles?.[ROLE_TYPES.JAVELIN]?.rangeByRow?.[rowKey];
    if (!Array.isArray(range)) {
        throw new Error(`[core/207] content/001-game-data.json 缺 roles.${ROLE_TYPES.JAVELIN}.rangeByRow.${rowKey}（必填，禁止空数组兜底）`);
    }
    const pool = validTargets.filter(t => range.includes(t.pos));
    if (pool.length === 0) return { abort: true };
    return { target: pool[ctx.rng.nextInt(0, pool.length - 1)] };
});

// 兜底：全随机
registerTargetStrategy((unit, validTargets, ctx) => {
    return { target: validTargets[ctx.rng.nextInt(0, validTargets.length - 1)] };
});

// 规则处理器挂载：DEFAULT_ENEMY = 职业默认链（飞行 → 近战 → 标枪 → 随机）
registerTargetRuleHandler(TARGET_RULES.DEFAULT_ENEMY, (unit, validTargets, ctx) => runDefaultStrategies(unit, validTargets, ctx));

// ── 选敌规则运行期统一入口（2026-12-16 框架 L3）──────────────────────────────
// 所有「按声明规则选一个目标」的运行期路径统一走这里（216 的 lowestHp/highestHpPct 等），
//   不再各写各的排序/并列处理；rule 取 infra/106 TARGET_RULES。
// 仅实现单目标攻击选敌；AOE/全体/自身/事件目标等非单目标规则返回 null，由调用方语义处理。
export function pickTargetByRule(rule, unit, validTargets, ctx = {}) {
    if (!Array.isArray(validTargets) || validTargets.length === 0) return null;
    const rng = ctx.rng;
    const pick = (arr) => (arr.length > 0 && rng ? arr[rng.nextInt(0, arr.length - 1)] : null);
    if (rule === TARGET_RULES.LOWEST_HP) {
        return [...validTargets].sort((a, b) => a.hp - b.hp)[0] || null;
    }
    if (rule === TARGET_RULES.HIGHEST_HP_PCT) {
        let best = -Infinity;
        for (const t of validTargets) {
            const pct = t.hp / t.maxHp;
            if (pct > best) best = pct;
        }
        const tied = validTargets.filter(t => t.hp / t.maxHp === best);
        return pick(tied);
    }
    if (rule === TARGET_RULES.FRONT) {
        return pick(getFronts(validTargets));
    }
    if (rule === TARGET_RULES.RANDOM_ENEMY || rule === TARGET_RULES.RANDOM_ANY) {
        return pick(validTargets);
    }
    // 规则处理器（DEFAULT_ENEMY 职业默认链 / EAGLE_EYE 鹰眼四层等）
    const handler = _ruleHandlers.get(rule);
    if (handler && unit) {
        const c = { ...ctx, isMelee: ctx.isMelee !== undefined ? ctx.isMelee : (isMelee(unit.role) || !!isHorseUnit(unit)) };
        const r = handler(unit, validTargets, c);
        if (r && r.target) return r.target;
        if (r && r.abort) return null;
    }
    if (rule === TARGET_RULES.DEFAULT_ENEMY) return pick(validTargets);
    return null;
}