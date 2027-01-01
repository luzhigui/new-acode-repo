import { getStatePermanentBuffs } from './218-state-keys.js';
import { getRelationOverrideProviders, getMissChanceModifierProviders, getCombatSchoolProviders, getTeamHexExcludedProviders } from './219-mechanic-registry.js';
// core/246-battle-relations.js — 阵营/关系选边、未命中明细、台词池与增益判定（从 core/203 拆出）
// 预估字节数：约 12.4 KB（约 12700 字节）
// V1.1.5 | 2027-01-01 P0 第三批：关系施加者/未命中修正/双修职业/海克斯豁免改走 219 模块钩子，核心不点名具体效果实例
// V1.1.4 | 2026-12-30 第十三批：角色私旗/关系账本迁入 core/248 效果实例
// V1.1.3 | 2026-12-29 hasCombatSchool 双修职业改读 liangyiLink.dualSchools
// V1.1.2 | 2026-12-29 isTeamHexExcluded 改读 brotherLastStandUsed 效果实例
// V1.1.1 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.1.1（本轮核心改动为架构迁移/拆分收口）
// V1.0.0 | 2026-12-25 从 core/203-battle-utils.js 拆出关系/概率/增益工具；203 保留兼容转口
// V1.1.0 | 2026-12-28 getMissBreakdown 新增可选 target：目标带凌空层数时未命中 +30%（来源记「凌空×N」）；三参旧调用兼容
export const VER = 'core/246-battle-relations.js V1.1.5';
import { CONFIG, getGameData } from './201-config-5v5.js';
import { baseHeroName } from './202-unit.js';
import { getPresentationRng } from './214-battle-shared.js';
import { ROLE_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { countEnemyEmptyCols } from '../infra/102-core-utils.js';
import { sameUnit } from './245-battle-targeting.js';

const C = CONFIG;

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
// 关系施加者 uid：保留 _charmedBy 原语，其余（策反等）由模块通过 219 提供
function relationApplierUid(unit) {
    const st = (unit && unit.state) || {};
    if (st._charmedBy) return st._charmedBy;
    for (const fn of getRelationOverrideProviders()) {
        try { const uid = fn(unit); if (uid) return uid; } catch (e) { /* 机制侧异常不打断关系判定 */ }
    }
    return null;
}
export function resolveTargetRelation(unit, side, owner = null) {
    if (!unit) return null;
    if (owner && sameUnit(owner, unit)) return 'self';
    if (sameUnit(side, unit)) return 'self';
    const arr = Array.isArray(side) ? side : (side ? [side] : []);
    const applierUid = relationApplierUid(unit);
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
    if (!relationApplierUid(unit) && !inEitherSide(unit, A, B)) return sideByCamp(unit.camp, A, B);
    return resolveTargetRelation(unit, A) === 'ally' ? A : B;
}

export function enemyTeamOf(unit, A, B) {
    if (!unit) return A;
    if (!relationApplierUid(unit) && !inEitherSide(unit, A, B)) return enemySideByCamp(unit.camp, A, B);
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
export function getMissBreakdown(unit, mySide, oppSide, target = null) {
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
    // 命中率修正（武痴·命中 / 飞行·凌空等）：由所属模块通过 219 注册，核心不点名具体效果实例
    for (const fn of getMissChanceModifierProviders()) {
        try {
            const extra = fn(unit, target);
            const list = Array.isArray(extra) ? extra : (extra ? [extra] : []);
            for (const item of list) {
                if (item && typeof item.value === 'number' && item.value !== 0) {
                    total += item.value;
                    sources.push({ label: item.label, value: item.value });
                }
            }
        } catch (e) { /* 机制侧异常不打断未命中计算 */ }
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
    return team.some(u => u.alive && getStatePermanentBuffs(u)?.some(b => b.key === buffKey));
}

export function isBrotherHerselfWithPermanent(unit, buffKey) {
    return !!(unit && Array.isArray(getStatePermanentBuffs(unit))
        && getStatePermanentBuffs(unit).some(b => b.key === buffKey));
}

// 职业能力判据：默认「本职业才具备」，
//   被授予 _dualSchools 的单位额外获得对应职业能力（连接搭档由 modules/314 打标）。
//   core 只读字段、不 import 英雄模块 —— 链路仍单向。
export function hasCombatSchool(unit, role) {
    if (!unit) return false;
    if (unit.role === role) return true;
    for (const fn of getCombatSchoolProviders()) {
        try {
            const extra = fn(unit);
            if (Array.isArray(extra) && extra.includes(role)) return true;
        } catch (e) { /* 机制侧异常不打断职业判定 */ }
    }
    return false;
}


// 清死码：registerEmptyColBonus 空壳（光环已改纯函数实时计算，外部AI清单#5）连同 core/210 调用点一并删除

// 妹背水后不吃团队海克斯：谓词读背水触发真值，不新增状态键。
//   摄魂（敌方减益）、圣火不熄复活、巨马、惑心不受此闸影响。
export function isTeamHexExcluded(unit) {
    for (const fn of getTeamHexExcludedProviders()) {
        try { if (fn(unit)) return true; } catch (e) { /* 机制侧异常不打断海克斯判定 */ }
    }
    return false;
}
