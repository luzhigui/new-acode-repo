// core/245-battle-targeting.js — 战场站位/行动门禁/标签/叠加/可选目标/受益池（从 core/203 拆出）
// 预估字节数：约 14.5 KB（约 14650 字节）
// V1.0.2 | 2026-12-29 遮挡判定改读布袋效果实例 bagTrap（原 _inBag）
// V1.0.1 | 2026-12-25 阶段 1.3：状态机判据改经 core/202 isUnitInFsmState，不再直读 unit._fsm
// V1.0.0 | 2026-12-25 从 core/203-battle-utils.js 拆出选敌与行动判据；203 保留兼容转口
export const VER = 'core/245-battle-targeting.js V1.0.5';
// V1.0.5 | 2027-01-02 第十九批：isAirborne/行动门禁/状态标签改读 219 空中形态提供者，不再直读 _flyMode/_spiderFlying
// V1.0.4 | 2027-01-02 第十八批：isAirborne 附身判据改读 219 附身宿主提供者，核心不再直读 _butterflyHost
// V1.0.3 | 2027-01-01 第十七批 + P0 第四批：潜伏门禁与袋中判据改走 219 钩子，核心不点名 _lurking / bagTrap
import { isHorseUnit, isLionCubUnit } from './232-unit-kind.js';
import { isUnitInFsmState } from './202-unit.js';
import { CONFIG } from './201-config-5v5.js';
import { getBattleRng, getStat } from './214-battle-shared.js';
import { STATE_TAGS, hasStateTag, isControlled, isPendingDeath } from './218-state-keys.js';
import { ROLE_TYPES, STACK_RULES } from '../infra/106-battle-enums.js';
import { getFangLevelPure } from '../infra/102-core-utils.js';
import { getActionGateProviders, getCapturedUnitProviders, getAttachmentHostUid, getAirborneState } from './219-mechanic-registry.js';

const C = CONFIG;

function sameUnit(a, b) {
    if (!a || !b) return false;
    return a === b || (a.uid != null && a.uid === b.uid);
}

export function getFangLevel(def, m) {
    return getFangLevelPure(def, m, C.FANG_LEVELS);
}

export function isMelee(role) { return role === ROLE_TYPES.WARRIOR || role === ROLE_TYPES.DEFENDER || role === ROLE_TYPES.FLYER || role === ROLE_TYPES.SPIDER; }

// 飞天/附身统一判据（第 184 轮收口）：全库只此一份，禁止模块再内联。
// 口径与 214/315 原实现逐字一致（蝶/蛛飞行 + 蛛飞天 + 附身宿主 + FSM attached/flying）；
// 203 原来两处内联漏了 _butterflyHost，但蝶附身必然同时置 _flyMode='butterfly'，实际行为不变。
export function isAirborne(unit) {
    if (!unit) return false;
    const air = getAirborneState(unit);
    if (air.mode === 'butterfly' || air.mode === 'spider') return true;
    if (air.spiderFlying) return true;
    if (getAttachmentHostUid(unit)) return true;
    if (isUnitInFsmState(unit, 'attached', 'flying')) return true;
    return false;
}

// 布袋中统一判据：装袋期间不可选 / 不可打 / 不可行动 / 不可位移（与飞天同口径当墙）。
//   「装谁」记在说不得自己的 state._inBag.targetUid 上（modules/325 putInBag），
//   所以判据必须拿到队伍，不能只看 unit 自己。
//   同体排除走 sameUnit（引用同或 uid 同）：跨步 clone 副本 uid 相同、引用不同，用 !== 会漏排除。
export function isInBag(units, unit) {
    if (!unit || !Array.isArray(units)) return false;
    for (const fn of getCapturedUnitProviders()) {
        try { if (fn(units, unit)) return true; } catch (e) { /* 机制侧异常不打断判据 */ }
    }
    return false;
}

// 纯前排口径（无 RNG 兜底）：各纵列最前的存活非飞天单位。供 UI 拖拽 / 近战硬规则复用，
//   零副作用、不碰 getBattleRng —— 浏览器端预览高亮不能消耗引擎随机序列。
export function getFrontsPure(units) {
    const fronts = [];
    const list = units || [];
    for (let col = 0; col < 3; col++) {
        const poses = [1 + col, 4 + col, 7 + col];
        // 袋中人（_bagged）当「被忽略」：不可选，也不能继续占着前排挡身后同列单位（2026-12-09）
        const chars = list.filter(c => poses.includes(c.pos) && c.alive && !isAirborne(c) && !hasStateTag(c, STATE_TAGS.BAGGED)).sort((a, b) => a.pos - b.pos);
        if (chars.length > 0) fronts.push(chars[0]);
    }
    return fronts;
}

export function getFronts(units) {
    const fronts = getFrontsPure(units);
    if (fronts.length === 0) {
        const alive = (units || []).filter(c => c.alive && !hasStateTag(c, STATE_TAGS.BAGGED));
        if (alive.length > 0) fronts.push(alive[getBattleRng().nextInt(0, alive.length - 1)]);
    }
    return fronts;
}

export function isBlocked(unit, allies) {
    if (!isMelee(unit.role)) return false;
    if (unit.role === ROLE_TYPES.FLYER) return false;
    if (isAirborne(unit)) return false;
    let col = (unit.pos - 1) % 3;
    let poses = [1+col, 4+col, 7+col];
    // 前排口径必须与 getFronts 完全同源：飞天/附身的队友不算「前排占位」，
    //   否则近战会被一个根本打不到也挡不住的队友判成「被遮挡」而整回合不出手（getFronts 已排除这几种）
    let front = poses.find(p => allies.some(a => a.pos === p && a.alive && !isHorseUnit(a) && !isLionCubUnit(a) && !isAirborne(a) && !hasStateTag(a, STATE_TAGS.BAGGED)));
    if (!front) return false;
    if (unit.pos === front) return false;
    return unit.pos > front;
}

// 有效存活（全仓唯一判据）：alive 要等死亡结算才翻 false，hp 归零瞬间只有 _pendingDeath。
//   「已经死了」= 血量归零 / 已挂待死 —— 后续上毒、发护盾、回血、选人都必须按这个口径剔除，
//   不能只看 alive（2026-11-19 老板报：殷梨亭血归零后还被寒冰上毒、被智取分护盾）。
//   复活/替死类机制例外：它们本来就要处理待死单位，不要用本判据。
export function isEffectivelyAlive(unit) {
    return !!(unit && unit.alive && unit.hp > 0 && !(unit.state && isPendingDeath(unit)));
}

// ── 可行动判据唯一入口（2026-12-22 收口）────────────────────────────────────────
//   以前「这个单位本回合能不能行动」散在 core/210 的 resolveActionOrder（眩晕→零攻→生生不息→飞天→遮挡）
//   与 core/209 的 processUnitAttack（潜伏/受控/蛛飞）两处各写一轮，isControlled 判两遍；
//   加一种「不能动」的状态就要多处补刀，漏一处就复发（0 血出手 / 蜘蛛卵卡死都是这个病根）。
//   现在所有核心行动门禁只问本函数，调用方按 phase 取原因、自己决定落什么 fact / 是否消费行动权：
//     phase='round'   ：行动序挑人（受控→零攻→生生不息→飞天/附身→遮挡）
//     phase='attack'  ：攻击入口（已死/潜伏/受控/蛛飞）—— 额外出手绕开 210 时的第二道门
//     phase='postHit' ：命中/闪避判定后、结算伤害前复判（潜伏/受控）
//   opts.team 传行动方全队（round 相必需，用于遮挡判定）；opts.meleeBlockExempt 传已确认无视遮挡的宿主。
export const ACTION_GATE_CODES = Object.freeze({
    DEAD: 'dead',
    LURKING: 'lurking',
    CONTROLLED: 'controlled',
    SPIDER_AIRBORNE: 'spiderAirborne',
    ZERO_ATK: 'zeroAtk',
    ENDLESS_BREATH: 'endlessBreath',
    AIRBORNE: 'airborne',
    BLOCKED: 'blocked'
});

export function getActionBlock(unit, opts = {}) {
    const phase = opts.phase || 'round';
    if (phase === 'attack' || phase === 'postHit') {
        if (phase === 'attack' && (!unit || !isEffectivelyAlive(unit))) {
            return { code: ACTION_GATE_CODES.DEAD, label: '已死/待死' };
        }
        const st = (unit && unit.state) || {};
        // 通用行动门禁提供器（如范遥·毁容潜伏）：219 注册，core 不点名具体效果实例
        for (const fn of getActionGateProviders()) {
            let gate = null;
            try { gate = fn(unit, { phase }); } catch (e) { /* 机制侧异常不打断门禁 */ }
            if (gate) return gate;
        }
        if (isControlled(unit)) return { code: ACTION_GATE_CODES.CONTROLLED, label: '眩晕' };
        if (phase === 'attack') {
            // 蛛飞/附身（209 原 FLY_SKIP 口径：只判蛛飞天 + 蛛 flyMode + FSM flying；蝶附身由 210 拦）
            const air = getAirborneState(unit);
            if (air.spiderFlying || air.mode === 'spider' || isUnitInFsmState(unit, 'flying')) {
                return { code: ACTION_GATE_CODES.SPIDER_AIRBORNE, label: '飞天/附身' };
            }
        }
        return null;
    }
    if (isControlled(unit)) return { code: ACTION_GATE_CODES.CONTROLLED, label: '眩晕' };
    // 攻=0 一律不发起攻击，走休息通道（含众志成城 0 攻补员）；被加攻词条抬到 >0 即恢复出战。
    //   文案保留身份：拒马「拒马休息」、幼狮「幼狮休息」，其余「无力攻击」。
    if (getStat(unit, 'atk') <= 0) {
        return {
            code: ACTION_GATE_CODES.ZERO_ATK,
            label: isHorseUnit(unit) ? '拒马休息' : (isLionCubUnit(unit) ? '幼狮休息' : '无力攻击')
        };
    }
    // 「不争」者不攻击：走"生生不息"休息通道；endlessBreath 由 content 技能声明驱动（applyHeroFlags 自动设）
    if (unit.endlessBreath) return { code: ACTION_GATE_CODES.ENDLESS_BREATH, label: '生生不息' };
    if (isAirborne(unit)) return { code: ACTION_GATE_CODES.AIRBORNE, label: '飞天/附身' };
    if (opts.team && isBlocked(unit, opts.team) && isMelee(unit.role) && !opts.meleeBlockExempt) {
        return { code: ACTION_GATE_CODES.BLOCKED, label: '被遮挡' };
    }
    return null;
}

// ── 单位状态标签（2026-12-16 战斗能力框架 L2「标签约束层」）──
//   把散落的 state 标志收成受控标签，canBeTargeted 改由标签判（口径与原内联逐条一致、零行为变化）。
//   以后新增「不在地面/不可选中/免疫」类形态，只扩标签表与 getUnitStateTags，不再各处写内联 if。
//   词表与 core/218 STATE_TAGS 同源（218 是字段语义标签真源）；203 只补「死亡」与「飞天」两个
//   218 无法用布尔字段表达的标签（死亡看 alive、飞天看 _flyMode/_spiderFlying/_fsm）。
export const UNIT_STATE_TAGS = Object.freeze({
    DEAD: 'dead',
    PENDING_DEATH: STATE_TAGS.PENDING_DEATH,
    UNTARGETABLE: STATE_TAGS.UNTARGETABLE,
    AIRBORNE: 'airborne',
    CC: STATE_TAGS.CC,
    CC_IMMUNE: STATE_TAGS.CC_IMMUNE,
    BAGGED: STATE_TAGS.BAGGED,
    IMMUNE_POISON: STATE_TAGS.IMMUNE_POISON,
    IMMUNE_EXECUTE: STATE_TAGS.IMMUNE_EXECUTE
});

const SCHEMA_STATE_TAGS = [
    STATE_TAGS.PENDING_DEATH, STATE_TAGS.UNTARGETABLE, STATE_TAGS.CC, STATE_TAGS.CC_IMMUNE,
    STATE_TAGS.BAGGED, STATE_TAGS.IMMUNE_POISON, STATE_TAGS.IMMUNE_EXECUTE
];

export function getUnitStateTags(unit) {
    if (!unit) return [UNIT_STATE_TAGS.DEAD];
    const tags = [];
    const st = unit.state || {};
    if (!unit.alive) tags.push(UNIT_STATE_TAGS.DEAD);
    for (const tag of SCHEMA_STATE_TAGS) {
        if (hasStateTag(unit, tag)) tags.push(tag);
    }
    const air = getAirborneState(unit);
    if (air.mode === 'butterfly' || air.mode === 'spider' || air.spiderFlying
        || isUnitInFsmState(unit, 'attached', 'flying')) {
        tags.push(UNIT_STATE_TAGS.AIRBORNE);
    }
    return tags;
}

// ── 叠加判定唯一入口（2026-12-16 战斗能力框架 L5 · 参考 WoW CanStackWith）──
//   rule 取 infra/106 STACK_RULES；existing = 当前同源效果实例（可空，读 .stacks/.remaining）。
//   返回 { apply, stacks, action, rule }：apply=false 表示本次忽略（once 已有）；
//   action: new / stack / refresh / skip / independent。消费侧不再各自内联算层数。
export function canStackWith(rule, existing = null) {
    const isArr = Array.isArray(existing);
    const hasStacks = isArr ? existing.length > 0 : (existing && Number.isFinite(existing.stacks) ? existing.stacks > 0 : true);
    const hasRemaining = isArr ? true : (existing && Number.isFinite(existing.remaining) ? existing.remaining > 0 : true);
    const has = isArr ? existing.length > 0 : !!(existing && hasStacks && hasRemaining);
    if (!has) return { apply: true, stacks: 1, action: 'new', rule };
    const cur = isArr ? existing.length : (existing.stacks || 1);
    if (rule === STACK_RULES.STACK) return { apply: true, stacks: cur + 1, action: 'stack', rule };
    if (rule === STACK_RULES.REFRESH) return { apply: true, stacks: cur, action: 'refresh', rule };
    if (rule === STACK_RULES.ONCE) return { apply: false, stacks: cur, action: 'skip', rule };
    return { apply: true, stacks: cur, action: 'independent', rule };
}

// 能否被选中：存活 + 未被标记不可选 + 不处于飞天/附身状态
// 供成昆模仿有效性、混乱目标校验、锁定目标校验等共用
export function canBeTargeted(unit) {
    const tags = getUnitStateTags(unit);
    return !tags.includes(UNIT_STATE_TAGS.DEAD)
        && !tags.includes(UNIT_STATE_TAGS.PENDING_DEATH)
        && !tags.includes(UNIT_STATE_TAGS.UNTARGETABLE)
        && !tags.includes(UNIT_STATE_TAGS.AIRBORNE);
}

// ── 近战打前排 = 硬规则（2026-11-17 老板拍板「这他妈就是硬规则」）──────────────────
// 大规则：近战只能打前排，口径完全复用 getFronts（各纵列最前的存活非飞天敌人）。
// 小规则（越级例外）：飞行属近战大类，但可越过前排限制——飞行不吃遮挡（isBlocked 早已豁免），
//   且选敌策略「残血优先」要能锁到后排残血（core/207 飞行分支：<40% 血优先 → 前排 → 随机）。
//   因此 FLYER 在此返回 null（不受前排硬规则约束），其余仍受约束：WARRIOR / DEFENDER + isHorse（拒马）。
// 引擎 selectAttackTarget 手动/自动/声明三路 + UI 拖拽高亮全部走这里，
//   做到「引擎能打谁 = UI 亮谁」，杜绝亮了打不到 / 能打没亮。
// opts.noFallback：UI 侧传 true —— 无地面前排时直接给空集，绝不触发 getFronts 的 RNG 兜底。
export function getMeleeLegalTargetSet(attacker, enemySide, opts = {}) {
    if (!attacker) return null;
    if (!isMelee(attacker.role) && !isHorseUnit(attacker)) return null;
    if (attacker.role === ROLE_TYPES.FLYER) return null;
    const units = enemySide || [];
    if (opts.noFallback && getFrontsPure(units).length === 0) return new Set();
    return new Set(getFronts(units).map(u => u.uid));
}

export function isMeleeLegalTarget(attacker, target, enemySide, opts = {}) {
    const legal = getMeleeLegalTargetSet(attacker, enemySide, opts);
    if (legal === null) return true;   // 非近战：不受硬规则约束
    return !!target && legal.has(target.uid);
}

// ── 受益池裁判（2026-10-07 老板拍板，与打人门禁 canBeTargeted 成对）────────────────
// 所有「发好处」技能（治疗/加攻防/鼓舞/接盘）挑候选统一走这里，不再各写各的 filter。
// 口径与打人门禁完全同源：死的/垂死的/标记不可选的/天上蝶蛛/附身中 → 一律不进池。
// 跟打人的差异只有拒马一条：拒马默认不进池（不发加成），像生生不息溢出这种
// 「拒马也算友方」的传 includeHorse:true。以后新增「不在地面」类形态只改
// canBeTargeted 一处，打人和发好处自动同步跟上——不用指望写新技能的人记得。
// opts.includeHorse：拒马是否进池（默认 false）
// opts.excludeUids：额外排除的 uid 列表（如「不选自己」传 [unit.uid]）
export function getBenefitTargets(team, opts = {}) {
    const includeHorse = opts.includeHorse === true;
    const excludeUids = opts.excludeUids || [];
    return (team || []).filter(u =>
        canBeTargeted(u)
        && (includeHorse || !isHorseUnit(u))
        && !excludeUids.includes(u.uid)
    );
}
export { sameUnit };
