export const VER = 'tests/health-rules/9126-d9-holy-fire-enhance.js V1.0.1';
import { FACT_TYPES, CAMP_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG, getSisterHexEnhance, getBrotherHexEnhance } from '../../core/201-config-5v5.js';
import { isNum, normCamp } from '../_lib/health-rule-helpers.mjs';
const EPS = 1e-9;
function near(a, b) { return isNum(a) && isNum(b) && Math.abs(a - b) <= EPS; }
function unitsOf(t) {
    if (Array.isArray(t)) return t;
    if (t && Array.isArray(t.units)) return t.units;
    return [];
}
function collectTeams(ctx, beforeAllies, beforeEnemies) {
    const uidCamp = {};
    const sisterUids = new Set();
    const deadUids = new Set();
    const pairs = [
        [CAMP_TYPES.ALLY, unitsOf(beforeAllies), true], [CAMP_TYPES.ENEMY, unitsOf(beforeEnemies), true],
        [CAMP_TYPES.ALLY, unitsOf(ctx && ctx.beforeA), true], [CAMP_TYPES.ENEMY, unitsOf(ctx && ctx.beforeE), true],
        // UI.allyTeam/enemyTeam 是终局快照（rules-replay L299-309），只用来补 uid 归属，
        //   不能把终局阵亡者当开局已死（否则整场误判「无存活姊」）。
        [CAMP_TYPES.ALLY, unitsOf(ctx && ctx.UI && ctx.UI.allyTeam), false],
        [CAMP_TYPES.ENEMY, unitsOf(ctx && ctx.UI && ctx.UI.enemyTeam), false],
        [CAMP_TYPES.ALLY, unitsOf(ctx && ctx.snapshot && ctx.snapshot.ally), true],
        [CAMP_TYPES.ENEMY, unitsOf(ctx && ctx.snapshot && ctx.snapshot.enemy), true]
    ];
    for (const [camp, units, initial] of pairs) {
        for (const u of units) {
            if (!u || u.uid == null) continue;
            uidCamp[String(u.uid)] = camp;
            if (u.isXiaoZhaoSister) sisterUids.add(String(u.uid));
            if (initial && u.alive === false) deadUids.add(String(u.uid));
        }
    }
    return { uidCamp, sisterUids, deadUids };
}
export const rule277 = {
    group: '海克斯强化对账',
    name: '圣火不熄复活比例与次数(姊/妹)',
    test: function (ctx, log, beforeAllies, beforeEnemies) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const { uidCamp, sisterUids, deadUids } = collectTeams(ctx, beforeAllies, beforeEnemies);
        const sisterOfCamp = {};
        sisterUids.forEach(uid => { if (uidCamp[uid]) sisterOfCamp[uidCamp[uid]] = true; });
        if (!Object.keys(sisterOfCamp).length && !sisterUids.size) {
        }
        const HF = (CONFIG.BUFFS && CONFIG.BUFFS.holyFire) || null;
        const HF_S = getSisterHexEnhance('holyFire');
        const HF_B = getBrotherHexEnhance('holyFire');
        const alive = {};                 // uid -> bool（顺序维护）
        Object.keys(uidCamp).forEach(k => { alive[k] = !deadUids.has(k); });   // 开局快照：标死的算死
        let round = 0;
        let sawN = 0;
        const fails = [];
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || typeof f !== 'object') continue;
            const t = f.factType;
            const d = f.data || {};
            if (t === FACT_TYPES.ROUND_START) {
                round = isNum(d.round) ? d.round : round + 1;
                continue;
            }
            if (t === FACT_TYPES.UNIT_DEATH && d.uid != null) {
                alive[String(d.uid)] = false;
                continue;
            }
            const isRevive = (t === FACT_TYPES.SKILL_ANNOUNCE && (
                (typeof d.skillName === 'string' && d.skillName.indexOf('圣火不熄') !== -1)
                || d.reviveRatio != null));
            if (!isRevive) continue;
            sawN++;
            const uid = d.healUnitUid != null ? d.healUnitUid : d.unitUid;
            if (uid != null) alive[String(uid)] = true;   // 复活公告落下=此人复活（供后续 fact 判存活）
            const camp = normCamp(d.camp);
            const slot = d.reviveSlot;
            const tier = d.reviveTier;
            const ratio = d.reviveRatio;
            if (!isNum(ratio)) {
                fails.push(`第${round}回合 圣火不熄复活公告缺 reviveRatio（无法对账档位）`);
                continue;
            }
            if (!isNum(tier) || tier < 1) {
                fails.push(`第${round}回合 圣火不熄复活档位 tier=${String(tier)} 非法`);
            }
            if (slot === 'self') {
                if (!HF_B || !isNum(HF_B.reviveRatio)) {
                    fails.push('002 缺 brother.holyFire.reviveRatio（妹独立名额比例无真源）');
                } else if (!near(ratio, HF_B.reviveRatio)) {
                    fails.push(`第${round}回合 妹独立名额复活比例 ${ratio} ≠ 配置 ${HF_B.reviveRatio}`);
                }
                if (isNum(tier) && tier !== 1) {
                    fails.push(`第${round}回合 妹独立名额档位应恒 1，实为 ${tier}`);
                }
            } else {
                const sisAlive = sisterOfCamp[camp] && Array.from(sisterUids)
                    .some(u => uidCamp[u] === camp && alive[u] === true);
                if (sisAlive) {
                    if (!HF_S || !isNum(HF_S.firstReviveRatio) || !isNum(HF_S.secondReviveRatio)) {
                        fails.push('002 缺 sister.holyFire.firstReviveRatio/secondReviveRatio');
                    } else {
                        const expect = tier === 1 ? HF_S.firstReviveRatio : HF_S.secondReviveRatio;
                        if (!near(ratio, expect)) {
                            fails.push(`第${round}回合 ${camp} 方有存活姊，复活第 ${tier} 次比例 ${ratio} ≠ 配置 ${expect}`);
                        }
                    }
                    if (HF_S && isNum(HF_S.reviveCount) && isNum(tier) && tier > HF_S.reviveCount) {
                        fails.push(`第${round}回合 ${camp} 方复活第 ${tier} 次，超过姊强化名额 ${HF_S.reviveCount}`);
                    }
                } else {
                    if (!HF || !isNum(HF.reviveRatio)) {
                        fails.push('content/001 缺 BUFFS.holyFire.reviveRatio（普通版比例无真源）');
                    } else if (!near(ratio, HF.reviveRatio)) {
                        fails.push(`第${round}回合 ${camp} 方无存活姊，复活比例 ${ratio} ≠ 普通版 ${HF.reviveRatio}（姊强化疑似未生效或越权生效）`);
                    }
                    if (isNum(tier) && tier !== 1) {
                        fails.push(`第${round}回合 ${camp} 方无存活姊，复活档位应为 1（普通版只给 1 次），实为 ${tier}`);
                    }
                }
            }
            if (isNum(d.reviveMaxHp)) {
                const expectRaw = Math.round(d.reviveMaxHp * ratio);
                if (isNum(d.reviveRaw) && !near(d.reviveRaw, expectRaw)) {
                    fails.push(`第${round}回合 圣火不熄原始回血 ${d.reviveRaw} ≠ round(${d.reviveMaxHp}×${ratio})=${expectRaw}`);
                }
                if (isNum(d.healAmount) && isNum(d.hpBefore)) {
                    const expectHeal = Math.min(expectRaw, Math.max(0, d.reviveMaxHp - d.hpBefore));
                    if (Math.abs(d.healAmount - expectHeal) > 0.11) {
                        fails.push(`第${round}回合 圣火不熄实际回血 ${d.healAmount} ≠ min(原始 ${expectRaw}, 缺口 ${d.reviveMaxHp - d.hpBefore})`);
                    }
                }
            }
        }
        if (sawN === 0) return 'skip';
        if (fails.length) return { fail: true, msg: fails.slice(0, 6).join('；') };
        return 'pass';
    }
};
