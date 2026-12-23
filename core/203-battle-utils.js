// core/203-battle-utils.js — 战斗通用工具（选敌基础、可行动判据、空列/残血光环、未命中、破防/成长/斩杀的声明）
// 预估字节数：约 42.4 KB（43580 字节）
// V6.13.0 | 2026-12-23 迁入 isTeamHexExcluded（原 core/204，团队海克斯排除闸）
export const VER = 'core/203-battle-utils.js V6.13.0';

import { readAttackSettlement } from './225-damage-settlement.js';
import { CONFIG, getGameData } from './201-config-5v5-test.js';
import { getRoleBonus, baseHeroName } from './202-unit.js';
import { emitEvent, applyStatChange, query, getBattleRng, getPresentationRng, addMod, getStat, getTimedShieldTotal } from './214-battle-shared.js';
import { EXECUTION_LAYER as L, EFFECT_TYPES, registerSettlementHook } from '../infra/101-event-bus.js';
import { STATE_TAGS, hasStateTag, isControlled } from './218-state-keys.js';
import { FACT_TYPES, BUFF_TYPES, UNIT_EVENT_TYPES, ROLE_TYPES, SIGNAL_TYPES, STACK_RULES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import {
    calcDamage,
    getFangLevelPure,
    makeFXSnapshot,
    getUnitRow,
    getUnitCol,
    getAdjacentPositions,
    countEnemyEmptyCols,
    getBloodAuraBonus,
    getAuraBonuses
} from '../infra/102-core-utils.js';

const C = CONFIG;

export { calcDamage, makeFXSnapshot, getUnitRow, getUnitCol, getAdjacentPositions, countEnemyEmptyCols, getBloodAuraBonus, getAuraBonuses };

export function getFangLevel(def, m) {
    return getFangLevelPure(def, m, C.FANG_LEVELS);
}

export function isMelee(role) { return role === ROLE_TYPES.WARRIOR || role === ROLE_TYPES.DEFENDER || role === ROLE_TYPES.FLYER || role === ROLE_TYPES.SPIDER; }

// 飞天/附身统一判据（第 184 轮收口）：全库只此一份，禁止模块再内联。
// 口径与 214/315 原实现逐字一致（蝶/蛛飞行 + 蛛飞天 + 附身宿主 + FSM attached/flying）；
// 203 原来两处内联漏了 _butterflyHost，但蝶附身必然同时置 _flyMode='butterfly'，实际行为不变。
export function isAirborne(unit) {
    if (!unit) return false;
    const st = unit.state || {};
    if (st._flyMode === 'butterfly' || st._flyMode === 'spider') return true;
    if (st._spiderFlying) return true;
    if (st._butterflyHost) return true;
    if (unit._fsm && (unit._fsm.is('attached') || unit._fsm.is('flying'))) return true;
    return false;
}

// 布袋中统一判据：装袋期间不可选 / 不可打 / 不可行动 / 不可位移（与飞天同口径当墙）。
//   「装谁」记在说不得自己的 state._inBag.targetUid 上（modules/325 putInBag），
//   所以判据必须拿到队伍，不能只看 unit 自己。
//   同体排除走 sameUnit（引用同或 uid 同）：跨步 clone 副本 uid 相同、引用不同，用 !== 会漏排除。
export function isInBag(units, unit) {
    if (!unit || !Array.isArray(units)) return false;
    return units.some(c => c && !sameUnit(c, unit) && c.state && c.state._inBag && c.state._inBag.targetUid === unit.uid);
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
    let front = poses.find(p => allies.some(a => a.pos === p && a.alive && !a.isHorse && !a.isLionCub && !isAirborne(a) && !hasStateTag(a, STATE_TAGS.BAGGED)));
    if (!front) return false;
    if (unit.pos === front) return false;
    return unit.pos > front;
}

// 有效存活（全仓唯一判据）：alive 要等死亡结算才翻 false，hp 归零瞬间只有 _pendingDeath。
//   「已经死了」= 血量归零 / 已挂待死 —— 后续上毒、发护盾、回血、选人都必须按这个口径剔除，
//   不能只看 alive（2026-11-19 老板报：殷梨亭血归零后还被寒冰上毒、被智取分护盾）。
//   复活/替死类机制例外：它们本来就要处理待死单位，不要用本判据。
export function isEffectivelyAlive(unit) {
    return !!(unit && unit.alive && unit.hp > 0 && !(unit.state && unit.state._pendingDeath));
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
        // 潜伏：范遥·毁容潜伏期不出手（209 原 STUN_SKIP lurking:true 口径）
        if (st._lurking) return { code: ACTION_GATE_CODES.LURKING, label: '潜伏' };
        if (isControlled(unit)) return { code: ACTION_GATE_CODES.CONTROLLED, label: '眩晕' };
        if (phase === 'attack') {
            // 蛛飞/附身（209 原 FLY_SKIP 口径：只判蛛飞天 + 蛛 flyMode + FSM flying；蝶附身由 210 拦）
            if (st._spiderFlying || st._flyMode === 'spider' || (unit._fsm && unit._fsm.is('flying'))) {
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
            label: unit.isHorse ? '拒马休息' : (unit.isLionCub ? '幼狮休息' : '无力攻击')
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
    if (st._flyMode === 'butterfly' || st._flyMode === 'spider' || st._spiderFlying
        || (unit._fsm && (unit._fsm.is('attached') || unit._fsm.is('flying')))) {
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
    if (!isMelee(attacker.role) && !attacker.isHorse) return null;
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
        && (includeHorse || !u.isHorse)
        && !excludeUids.includes(u.uid)
    );
}

// ── 目标关系唯一查询（2026-12-16「给谁」：关系 = 关系档 + 施加者）──────────────────
//   resolveTargetRelation(unit, side)：unit 相对一个阵营数组 side（A 或 B）的关系。
//   返回 'self' / 'ally' / 'enemy'：
//     - self：比较对象就是 unit 本身（side 直接传该单位，或第三参 owner === unit）
//     - 有 _charmedBy / _betrayedBy：按施加者算——施加者在 side 里 → ally，否则 → enemy
//       （被魅惑 / 策反改过的单位，关系按施加者算，不按这个单位原阵营算）
//     - 无施加者：unit 在 side 里 → ally，不在 → enemy
//   两种历史写法（camp 三目选边 / 按数组归属 includes）统一改走这里，禁止再按 camp 选边。
//   同体判定走 sameUnit（对象同一 或 uid 相同）：回合跨步 clone 出来的副本与原体 uid 相同，
//   只比引用会把副本误判成「不在 side 里 → enemy」。
function sameUnit(a, b) {
    if (!a || !b) return false;
    return a === b || (a.uid != null && a.uid === b.uid);
}

export function resolveTargetRelation(unit, side, owner = null) {
    if (!unit) return null;
    if (owner && sameUnit(owner, unit)) return 'self';
    if (sameUnit(side, unit)) return 'self';
    const arr = Array.isArray(side) ? side : (side ? [side] : []);
    const st = unit.state || {};
    const applierUid = st._charmedBy || st._betrayedBy || null;
    if (applierUid) {
        const applier = arr.find(u => u && u.uid === applierUid);
        if (applier) return sameUnit(applier, unit) ? 'self' : 'ally';
        return 'enemy';
    }
    return arr.some(u => sameUnit(u, unit)) ? 'ally' : 'enemy';
}

// 按关系选边（2026-12-17 收口 78 条阵营选边存量）：原写法 `unit.camp === ALLY ? A : B` 一律改走这里，
//   内部统一调 resolveTargetRelation —— 关系按「谁在打我 / 谁让我打」算，不按 camp 算。
//   teamOf / enemyTeamOf 传运行时 unit；teamOfDecl / enemyTeamOfDecl 传机制声明 decl（无 state/uid，
//   先按 name（含现原形 _originName）在 A/B 找到本体再判关系，找不到才退回 decl.camp）。
function inEitherSide(unit, A, B) {
    return (Array.isArray(A) && A.some(u => sameUnit(u, unit)))
        || (Array.isArray(B) && B.some(u => sameUnit(u, unit)));
}

export function teamOf(unit, A, B) {
    if (!unit) return B;
    const st = unit.state || {};
    if (!(st._charmedBy || st._betrayedBy) && !inEitherSide(unit, A, B)) return sideByCamp(unit.camp, A, B);
    return resolveTargetRelation(unit, A) === 'ally' ? A : B;
}

export function enemyTeamOf(unit, A, B) {
    if (!unit) return A;
    const st = unit.state || {};
    if (!(st._charmedBy || st._betrayedBy) && !inEitherSide(unit, A, B)) return enemySideByCamp(unit.camp, A, B);
    return resolveTargetRelation(unit, A) === 'ally' ? B : A;
}

function findDeclUnit(decl, A, B) {
    const name = decl && decl.name;
    if (!name) return null;
    const units = [...(A || []), ...(B || [])];
    return units.find(u => u && u.name === name)
        || units.find(u => u && u.state && u.state._originName === name)
        || null;
}

function sideByCamp(camp, A, B) { return camp === CAMP_TYPES.ALLY ? A : B; }
function enemySideByCamp(camp, A, B) { return camp === CAMP_TYPES.ALLY ? B : A; }

export function teamOfDecl(decl, A, B) {
    const u = findDeclUnit(decl, A, B);
    if (u) return teamOf(u, A, B);
    return sideByCamp(decl && decl.camp, A, B);
}

export function enemyTeamOfDecl(decl, A, B) {
    const u = findDeclUnit(decl, A, B);
    if (u) return enemyTeamOf(u, A, B);
    return enemySideByCamp(decl && decl.camp, A, B);
}

// 攻击未命中率：唯一算法源（12battle-attack-steps 与详情弹窗同源调用，改算法只改这里）
// 返回 { total, sources }，total 为百分点，sources 为 { label, value } 明细
// V6.5.0 口径统一：CONFIG 里未命中率改按「1 = 100%」存（0.06 = 6%），本函数在此 ×100 还原，
//   对外契约（total / sources.value 均为百分点）不变，日志、详情弹窗、体检 145 无需跟改。
// 形参语义（2026-11-05 修正）：mySide = 本队，oppSide = 对方队。
//   原形参名为 allySide/enemySide，弹窗调用时写死传 (明教, 六大派)，
//   导致六大派单位的未命中永远按「六大派的空列」算。
export function getMissBreakdown(unit, mySide, oppSide) {
    if (!unit) return { total: 0, sources: [] };
    if (unit.state && unit.state._neverMiss) return { total: 0, sources: [{ label: '必中', value: 0 }] };
    const sources = [];
    let total = 0;
    const PCT = 100;   // 比例 → 百分点
    if (unit.role === ROLE_TYPES.RANGED || unit.role === ROLE_TYPES.BUTTERFLY) {
        const base = C.RANGED_MISS_CHANCE * PCT;
        total = base;
        sources.push({ label: '远程基础', value: base });
    } else if (unit.role === ROLE_TYPES.FLYER) {
        const base = C.FLY_MISS_CHANCE * PCT;
        total = base;
        sources.push({ label: '飞行基础', value: base });
        const allUnits = [...(mySide || []), ...(oppSide || [])];
        const lowHpCount = allUnits.filter(u => u.alive && u.hp / u.maxHp < C.LOW_HP_THRESHOLD).length;
        if (lowHpCount > 0) {
            const v = lowHpCount * (C.FLY_MISS_LOWHP_BONUS * PCT);
            total += v;
            sources.push({ label: '残血光环×' + lowHpCount, value: v });
        }
    } else {
        const base = C.GROUND_MISS_CHANCE * PCT;
        total = base;
        sources.push({ label: '地面基础', value: base });
    }
    // 飞行猎杀（_missChanceBonus，单位=百分点）：每击杀 1 名敌人未命中 -10 个百分点（可为负，减少未命中）
    const killBonus = unit.state ? (unit.state._missChanceBonus || 0) : 0;
    if (killBonus !== 0) {
        total += killBonus;
        sources.push({ label: '飞行杀劫', value: killBonus });
    }
    // 空列光环：看对方队伍空列；每空一列 −FLY_MISS_EMPTYCOL_REDUCE 个百分点（0.06）
    const emptyCols = countEnemyEmptyCols(oppSide || []);
    if (emptyCols > 0) {
        const v = -emptyCols * (C.FLY_MISS_EMPTYCOL_REDUCE * PCT);
        total += v;
        sources.push({ label: '空列×' + emptyCols, value: v });
    }
    // 鹰眼被动（数据旗：202 → tool.hasEagleEye 数值直接写进 unit.hasEagleEye，core 不认角色名）
    const eagleEyeReduce = unit.hasEagleEye;
    if (typeof eagleEyeReduce === 'number' && eagleEyeReduce > 0) {
        const v = -eagleEyeReduce * PCT;
        total += v;
        sources.push({ label: '鹰眼', value: v });
    }
    // 武痴（空智）顿悟：命中 +N 个百分点，直接抵扣未命中率（地面单位基础为 0，抵扣后仍被 clamp 回 0）
    const wuChiHit = (unit.state && unit.state._wuChiHitBonus) || 0;
    if (wuChiHit > 0) {
        total -= wuChiHit;
        sources.push({ label: '武痴·命中', value: -wuChiHit });
    }
    return { total: Math.max(0, Math.round(total * 10) / 10), sources };
}

// 新职业自检（2026-11-29 老板拍板）：凡会给单位当「身份职业」用、且没有专属名字台词池的职业，
//   必须在 content.taunts 里配 attack + kill 两套池。建队开头调用，缺了当场报清晰错误，
//   不再等打到一半才抛「台词池缺失: XXX」。
//   排除：炎魔（炎魔狮王走名字池，不靠职业池）。
export function assertTauntPools() {
    const taunts = (getGameData() && getGameData().taunts) || {};
    const required = [ROLE_TYPES.WARRIOR, ROLE_TYPES.DEFENDER, ROLE_TYPES.RANGED,
        ROLE_TYPES.FLYER, ROLE_TYPES.JAVELIN, ROLE_TYPES.BUTTERFLY, ROLE_TYPES.SPIDER];
    const missing = required.filter(role => {
        const t = taunts[role];
        return !t || !(t.attack && t.attack.length > 0) || !(t.kill && t.kill.length > 0);
    });
    if (missing.length > 0) {
        throw new Error(`content.taunts 缺职业台词池: ${missing.join('、')}（新增职业必须同时补 attack + kill 两套台词）`);
    }
}

export function getRandomTaunt(unit) {    const rng = getPresentationRng();
    const taunts = getGameData().taunts;
    // 优先按角色名查专用池（如 taunts['张无忌']）；无专用池则回退职业通用池。
    // 加新角色只要在 content.taunts 里加一个同名 key，不动 core。
    const byName = taunts[unit.name] || taunts[baseHeroName(unit.name)];
    const pool = (byName && byName.attack && byName.attack.length > 0) ? byName.attack : (taunts[unit.role] && taunts[unit.role].attack);
    if (!pool || pool.length === 0) throw new Error(`台词池缺失: ${unit.name || unit.role}`);
    return pool[rng.nextInt(0, pool.length - 1)];
}
export function getKillTaunt(unit) {
    const rng = getPresentationRng();
    const taunts = getGameData().taunts;
    // 与 getRandomTaunt 同口径：按角色名查专用池，miss 回退职业通用池
    const byName = taunts[unit.name] || taunts[baseHeroName(unit.name)];
    const pool = (byName && byName.kill && byName.kill.length > 0) ? byName.kill : (taunts[unit.role] && taunts[unit.role].kill);
    if (!pool || pool.length === 0) throw new Error(`击杀台词池缺失: ${unit.name || unit.role}`);
    return pool[rng.nextInt(0, pool.length - 1)];
}
export function getZhangNearTaunt(nearAtkCount) {
    if (nearAtkCount < 1 || nearAtkCount > C.ZHANG_NEAR_ATK_LIMIT) return null;
    const pool = getGameData().taunts.zhangNear;
    return pool[nearAtkCount - 1] || null;
}

export function hasBuff(buffs, buffKey) { return buffs.some(b => b.key === buffKey); }

// 妹妹永久海克斯的两个唯一入口（2026-12-06 收口散落判定）：
//   全队共享类（嗜血/乘风/流星/严阵/众志）→ hasBrotherPermanent(team, key)
//   妹妹本人持有类（热血/背水/云身/摄魂点名/圣火令好运）→ isBrotherHerselfWithPermanent(unit, key)
//   ⚠ 热血是「本人持有」：12-06 收口误归全队共享，导致队友攻击也回血（2026-12-09 已改回），别再顺手收口。
export function hasBrotherPermanent(team, buffKey) {
    if (!Array.isArray(team)) return false;
    return team.some(u => u.isXiaoZhaoBrother && u.alive && u.state?._permanentBuffs?.some(b => b.key === buffKey));
}

export function isBrotherHerselfWithPermanent(unit, buffKey) {
    return !!(unit && unit.isXiaoZhaoBrother
        && Array.isArray(unit.state?._permanentBuffs)
        && unit.state._permanentBuffs.some(b => b.key === buffKey));
}

// 职业能力判据：默认「本职业才具备」，
//   被授予 _dualSchools 的单位额外获得对应职业能力（连接搭档由 modules/314 打标）。
//   core 只读字段、不 import 英雄模块 —— 链路仍单向。
export function hasCombatSchool(unit, role) {
    if (!unit) return false;
    if (unit.role === role) return true;
    const extra = unit.state && unit.state._dualSchools;
    return Array.isArray(extra) && extra.includes(role);
}

// 战士破防：只提交声明，由 core/217 的裁定器统一 addMod（见 V6.1.3：本处原有一次直改，与裁定重复导致双扣）
function submitWarriorBreakDefenseDeclaration(data) {
    const { unit, target, declarations } = data;
    if (!declarations) return;
    if (!hasCombatSchool(unit, ROLE_TYPES.WARRIOR) || getStat(target, 'def') <= 0) return;
    // 参数三源收敛：分档表移入 CONFIG.WARRIOR_BREAK_DEF_TIERS（原先内联魔法数字）
    const targetDef = getStat(target, 'def');
    const tier = (C.WARRIOR_BREAK_DEF_TIERS || []).find(t => t.defMax !== null && targetDef <= t.defMax);
    let defReduced, breakChance;
    if (tier) {
        defReduced = tier.reduce;
        // 两档 chance 口径统一「1 = 100%」，比较前都 ×100 回百分点域：
        //   分档档 → tier.chance * 100（如 0.5 → 50）
        //   兜底档 → 防御 × (WARRIOR_BREAK_CHANCE_PER_DEF * 100)（如 30 × 2 = 60）
        breakChance = tier.chance === null ? targetDef * (C.WARRIOR_BREAK_CHANCE_PER_DEF * 100) : tier.chance * 100;
    } else {
        // 防御 > 表内最高档（80）：一直延伸，每再多 10 点防御 100% 破防量 +1
        // 缺配置当场抛错：内置延伸表=隐性第二真源，改配置却悄悄不生效
        const ext = C.WARRIOR_BREAK_DEF_EXTEND;
        if (!ext) throw new Error('[core/203] 缺 CONFIG.WARRIOR_BREAK_DEF_EXTEND（core/201-config-5v5-test.js 的 WARRIOR_BREAK_DEF_EXTEND 常量）：防御延伸破防表唯一真源，禁止内置表兜底');
        defReduced = ext.baseReduce + Math.ceil((targetDef - ext.fromDef) / ext.stepDef) * ext.stepReduce;
        breakChance = 100;
    }
    if (getBattleRng().nextInt(1, 100) > breakChance) return;
    // 破防口径：取整后再夹到当前防御（不取整会发出 2.5 这类小数破防，面板按整数记 → 对账差）；
    //   取整后归零则该次不声明（0 破防只挂空事实）。
    defReduced = Math.min(defReduced, Math.floor(getStat(target, 'def')));
    if (defReduced <= 0) return;
    declarations.push({ type: EFFECT_TYPES.BREAK_DEF, value: defReduced, source: unit, target: target, factData: { attackerName: unit.name, targetName: target.name, reduce: defReduced } });
}

export function registerWarriorBreakDefense(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC,
        priority: L.BEFORE_DAMAGE_CALC.WARRIOR_BREAK,
        handler: (data) => {
            submitWarriorBreakDefenseDeclaration(data);
        }
    });
}

// 远程成长：每次攻击后攻击 +2，走永久词条
function submitRangedGrowthDeclaration(data) {
    const { unit, target, group } = data;
    const dmg = readAttackSettlement(data, '203 远程成长').dmg;
    // 蝴蝶（小昭·姊）沿用远程成长：只改身份职业，不改打人方式
    if ((!hasCombatSchool(unit, ROLE_TYPES.RANGED) && unit.role !== ROLE_TYPES.BUTTERFLY) || dmg <= 0) return;
    const growth = C.RANGED_GROWTH_ATK;
    addMod(unit, 'atk', { source: '远程成长', value: growth, ttl: 'permanent', group: 'rangedGrowth', op: 'add', kind: 'growth' });
    if (group && group.data && group.data.entries) {
        group.data.entries.push({ factType: FACT_TYPES.RANGED_GROWTH, data: { unitName: unit.name, growth, newAtk: Math.floor(getStat(unit, 'atk')) } });
    }
}

export function registerRangedGrowth(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.RANGED_GROWTH,
        handler: (data) => {
            submitRangedGrowthDeclaration(data);
        }
    });
}

// 斩杀无效判定（与「血量判死」同口径）：目标当前状态能否被一次性斩杀。
//   ① _immuneExecute（寒离飒）：明面免疫斩杀；
//   ② _dmgCap（庄铮·断锤三式）：血量判死会先把本击截到上限，hp 仍高于上限时任何一击都打不死；
//      斩杀是一次性归零，绕过上限 = 越过血量判死（实机：庄铮 3→2 后被战士斩杀直接带走）。
//   返回 null = 可斩杀；否则返回原因（用于播报）。
export function getExecuteBlockReason(unit) {
    if (!unit || !unit.state) return null;
    if (hasStateTag(unit, STATE_TAGS.IMMUNE_EXECUTE)) return 'immuneExecute';
    if (unit.state._dmgCap > 0 && unit.hp > unit.state._dmgCap) return 'dmgCap';
    return null;
}

// 战士斩杀：目标血量低于阈值时直接击杀（不涉及属性词条）
function submitWarriorExecuteDeclaration(data) {
    const { unit, target, allySide, declarations } = data;
    if (!hasCombatSchool(unit, ROLE_TYPES.WARRIOR) || !unit.alive) return;
    if (!target || !target.alive || target.hp <= 0) return;
    
    const unitBuffs = (allySide && allySide._activeBuffs) || [];
    const hasBloodthirst = hasBuff(unitBuffs, BUFF_TYPES.BLOODTHIRST);
    const threshold = hasBloodthirst ? C.EXEC_THRESHOLD_BLOODTHIRST : C.EXEC_THRESHOLD;
    // 斩杀判定后置（修正版）：把张无忌融会贯通的额外伤害先算进有效血量再判阈值。
    //   监听器按 priority 升序执行：本监听 45（infra/101），融会 JIUYANG=40 先跑、BONUS_DMG 已在数组里；
    //   结算（core/217 resolveAfterDamageEffects）按声明入数组顺序执行：BONUS_DMG 先扣血、EXECUTE 再清零，
    //   落地顺序天然 =「普攻 → 融会 → 斩杀」。上版把升序误当降序（20 vs 40），判定实际在融会之前，已修。
    const ronghuiDecl = Array.isArray(declarations)
        ? declarations.find(d => d && d.type === EFFECT_TYPES.BONUS_DMG && d.target === target)
        : null;
    // 护盾算进有效血量：只比 hp 会让 17 血 + 43 盾的单位被一刀处决，盾完全白给。
    //   临时（蓄力 _shield）+ 永久（九阳溢出 _permShield）+ 限时（胡青牛见死不救）三个池都算。
    const shieldHp = (target.state._shield || 0) + (target.state._permShield || 0) + getTimedShieldTotal(target);
    const effHp = target.hp + shieldHp - (ronghuiDecl ? ronghuiDecl.value : 0);
    if (effHp <= target.maxHp * threshold) {
        // 免疫斩杀拦截（只在真正进入斩杀线时才报，避免满血也弹免疫斩杀）
        const blockReason = getExecuteBlockReason(target);
        if (blockReason) {
            if (data.log) {
                const note = blockReason === 'dmgCap'
                    ? `🛡️ ${target.name} 断锤不倒，斩杀无效！`
                    : `🛡️ ${target.name} 无视了斩杀！`;
                data.log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: { unitName: target.name, unitUid: target.uid, camp: target.camp, skillName: '免疫斩杀', note, line: false, floatText: '🛡️免疫斩杀', floatUid: target.uid } });
            }
            return;
        }
        if (!declarations) return;
        declarations.push({
            type: EFFECT_TYPES.EXECUTE,
            target: target,
            source: unit,
            threshold: threshold,
            factType: FACT_TYPES.WARRIOR_EXECUTE,
            factData: { unitName: unit.name, targetName: target.name, unitUid: unit.uid, targetUid: target.uid }
        });
    }
}

export function registerWarriorExecute(eventBus) {
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.WARRIOR_EXECUTE,
        handler: (data) => {
            submitWarriorExecuteDeclaration(data);
        }
    });
}

export function registerFortifyShield(eventBus) {
    // chanceRatio = 触发概率（口径 1 = 100%，来自 roles.防战.fortify）；比较前 ×100 回到百分点域
    function tryFortify(unit, chanceRatio, group, log, label) {
        if (!isEffectivelyAlive(unit) || unit.role !== ROLE_TYPES.DEFENDER) return;   // 2026-11-29：死亡待结算（pendingDeath）不该再吃坚盾（拒马尸叠防案例）
        const fortifyThisRound = unit.state._fortifyThisRound || 0;
        const increment = unit.state._fortifyIncrement || C.FORTIFY_INCREMENT;
        const cap = unit.state._fortifyCap || C.FORTIFY_CAP;
        if (fortifyThisRound + increment > cap) return;
        if (getBattleRng().nextInt(1, 100) > chanceRatio * 100) return;
        Object.assign(unit.state, { _fortifyStacks: unit.state._fortifyStacks + increment, _fortifyThisRound: fortifyThisRound + increment });
        addMod(unit, 'def', { source: '坚盾', value: increment, ttl: 'permanent', group: 'fortify', op: 'add' , kind: 'passive' });
        const entry = { factType: FACT_TYPES.FORTIFY_SHIELD, data: { unitName: unit.name, unitUid: unit.uid, label, increment, current: fortifyThisRound + increment, cap } };
        if (group && group.data && group.data.entries) {
            group.data.entries.push(entry);
        } else if (log) {
            log.push(entry);
        }
    }

    const fortifyCfg = getGameData().roles[ROLE_TYPES.DEFENDER].fortify;

    function submitFortifyShieldDefend(data) {
        const { target, group } = data;
        const dmg = readAttackSettlement(data, '203 坚盾').dmg;
        if (dmg <= 0) return;
        tryFortify(target, fortifyCfg.defendChance, group, null, '坚盾');
    }

    function submitFortifyShieldAttack(data) {
        const { unit, group, log } = data;
        tryFortify(unit, fortifyCfg.attackChance, group, log, '攻盾');
    }

    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
        priority: L.AFTER_DAMAGE_APPLIED.SHIELD_DEFEND,
        handler: (data) => { submitFortifyShieldDefend(data); }
    });

    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_ATTACK,
        priority: L.AFTER_ATTACK.SHIELD_ATTACK,
        handler: (data) => { submitFortifyShieldAttack(data); }
    });
}

export function registerDoubleStrike(eventBus, doubleStrikeUnitUids, allyTeam, activeBuffs) {
    if (!Array.isArray(doubleStrikeUnitUids) || doubleStrikeUnitUids.length === 0) {
        if (globalThis.__DBG_DOUBLE_STRIKE) console.log('[dbg] registerDoubleStrike 空数组，未注册', doubleStrikeUnitUids);
        return;
    }
    if (globalThis.__DBG_DOUBLE_STRIKE) console.log('[dbg] registerDoubleStrike 注册', doubleStrikeUnitUids, '我方人数', allyTeam && allyTeam.length);
    function submitDoubleStrikeDeclaration(data) {
        const { unit, target, log } = data;
        if (globalThis.__DBG_DOUBLE_STRIKE) {
            console.log('[dbg] 双击 handler 触发', unit && unit.name, 'uid=', unit && unit.uid,
                'matched=', doubleStrikeUnitUids.includes(unit && unit.uid),
                'alive=', unit && unit.alive, '_doubleStriked=', unit && unit.state && unit.state._doubleStriked);
        }
        // 连击转移：若轮盘选中的两人中有姊，而她已经蝶变附身，则连击归宿主（此时宿主、姊、另一人共3人触发）。
        let matched = doubleStrikeUnitUids.includes(unit.uid);
        // 永久连击（团队版/妹永久）不走轮盘，uid 数组里没有他，但 core/210 的绕遮挡判据
        //   已按 _permanentBuffs 认他作「连击持有者」→ 格子挂 ⚡、能绕遮挡，却在这里静默 matched=false，
        //   表现为「有 ⚡ 但既不成功也不失败」。这里补认永久 buff，与绕遮挡口径对齐。
        if (!matched && unit.state && Array.isArray(unit.state._permanentBuffs)
            && unit.state._permanentBuffs.some(b => b && b.key === BUFF_TYPES.DOUBLE_STRIKE)) {
            matched = true;
        }
        if (!matched) {
            const sis = allyTeam.find(u => doubleStrikeUnitUids.includes(u.uid) && u.isXiaoZhaoSister);
            if (sis && sis.state._butterflyHost === unit.uid) {
                matched = true;
            }
        }
        if (!matched || !unit.alive || unit.state._doubleStriked) return;
        const xiaoDoubleEnhance = query('xiaoHexEnhance', allyTeam, activeBuffs, BUFF_TYPES.DOUBLE_STRIKE);
        // 002 才是真源：旧版这里写死 1.0，配置里的 chance 从未被读过（死键）。缺键显式抛错，不回落。
        if (xiaoDoubleEnhance && xiaoDoubleEnhance.chance == null) {
            throw new Error('002-hex-enhance.json 缺 sister.doubleStrike.chance');
        }
        const missChainChance = xiaoDoubleEnhance ? xiaoDoubleEnhance.chance : C.BUFFS.doubleStrike.prob;
        // AFTER_MISS 期间有 deferredFacts（暂存，待 MISS fact 落账后再出，顺序才对）；
        //   AFTER_ATTACK 期间没有该字段，直接进 log（原行为）
        const sink = Array.isArray(data.deferredFacts) ? data.deferredFacts : log;
        if (getBattleRng().next() < missChainChance) {
            // 补 unitName：原成功分支不带单位，而渲染出的 banner 也没有单位字段，
            //   体检 146 只能靠「banner 之后第一条 attack-group 的攻击者」反推触发者 ——
            //   母狮随动链、其他单位自己的回合插在 banner 之后时必然误报（seed=10 stage=2 实测）。
            //   失败分支本就带 unitName，这里补齐对称，判据即可直接读单位、不再推断。
            sink.push({ factType: FACT_TYPES.DOUBLE_STRIKE, data: { success: true, unitName: unit.name } });
            Object.assign(unit.state, { _doubleStriked: true });
            if (!data.extraRequests) data.extraRequests = [];
            // 混乱改目标（女装/幻影伪装/蝶舞迷心）把这一击拐去打攻击方自己的队友：
            //   第二下仍要打这个队友（女装），不能因为队友不在敌方阵营被当成「锁定目标已阵亡」白跳。
            //   但幻影伪装/蝶舞迷心的模仿体一死，误导就失效 → 第二下回到正常打敌人。
            const phantom = (data.group && data.group.data && data.group.data.phantomFact)
                || data.phantomFact || null;
            const confusionSource = (phantom && phantom.data) ? phantom.data.sourceSkill : null;
            const friendlyConfused = !!(unit && target && target.camp === unit.camp);
            data.extraRequests.push({
                unit,
                // 补 _pendingDeath：原目标同击致死后 alive 仍是 true（死亡结算才清），
                //   只判 alive 会把"待死"的 uid 锁给第二次攻击 → 消费端按严判据找不到人 → 白跳一次。
                //   V6.5.9 再补可选性：蜘蛛飞天/蝶变附身/装袋中同样不可锁（与主路径 canBeTargeted 同口径），
                //   否则锁定.uid 传下去虽被 core/209 拦下伤害，战报仍宣称「造成N伤害」/「锁定目标已阵亡」。
                //   判 null 后走正常选目标流程（概率连击改打别人）。
                targetUid: (target && canBeTargeted(target)) ? target.uid : null,
                friendlyFallback: friendlyConfused
                    ? ((confusionSource === '幻影伪装' || confusionSource === '蛛舞迷心') ? 'enemy' : 'sameSide')
                    : undefined,
                reason: 'doubleStrike',
                actedMode: 'allow',
                priority: 10,
                // 定案：拥有概率连击者（团队版/妹永久）连击一律无视遮挡，不再唯一限姊强化
                ignoreBlock: true
            });
        } else {
            sink.push({ factType: FACT_TYPES.DOUBLE_STRIKE, data: { success: false, unitName: unit.name } });
        }
    }
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_ATTACK,
        priority: L.AFTER_ATTACK.DOUBLE_STRIKE,
        handler: (data) => { submitDoubleStrikeDeclaration(data); }
    });
    registerSettlementHook({
        when: SIGNAL_TYPES.AFTER_MISS,
        priority: L.AFTER_MISS.PERMANENT_DOUBLE_RETRY,
        handler: (data) => { submitDoubleStrikeDeclaration(data); }
    });
}

// 清死码：registerEmptyColBonus 空壳（光环已改纯函数实时计算，外部AI清单#5）连同 core/210 调用点一并删除

// 妹背水后不吃团队海克斯：谓词读背水触发真值，不新增状态键。
//   摄魂（敌方减益）、圣火不熄复活、巨马、惑心不受此闸影响。
export function isTeamHexExcluded(unit) {
    return !!(unit && unit.isXiaoZhaoBrother && unit.state && unit.state._brotherLastStandTriggered);
}
