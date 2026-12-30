export const VER = 'tests/health-rules/9129-d9-horse-formation-enhance.js V1.0.1';
import { FACT_TYPES, CAMP_TYPES } from '../../infra/106-battle-enums.js';
import { getSisterHexEnhance } from '../../core/201-config-5v5.js';
import { isNum, normCamp } from '../_lib/health-rule-helpers.mjs';
const EPS = 1e-9;
function near(a, b) { return isNum(a) && isNum(b) && Math.abs(a - b) <= EPS; }
function unitsOf(t) {
    if (Array.isArray(t)) return t;
    if (t && Array.isArray(t.units)) return t.units;
    return [];
}
export const rule280 = {
    group: '海克斯强化对账',
    name: '马阵姊强化反弹值/触发阵营',
    test: function (ctx, log, beforeAllies, beforeEnemies) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const uidCamp = {};
        const sisterUids = new Set();
        const deadUids = new Set();
        const pairs = [
            [CAMP_TYPES.ALLY, unitsOf(beforeAllies), true], [CAMP_TYPES.ENEMY, unitsOf(beforeEnemies), true],
            [CAMP_TYPES.ALLY, unitsOf(ctx && ctx.beforeA), true], [CAMP_TYPES.ENEMY, unitsOf(ctx && ctx.beforeE), true],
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
        const SIS = getSisterHexEnhance('horseFormation');
        const alive = {};
        Object.keys(uidCamp).forEach(k => { alive[k] = !deadUids.has(k); });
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
            if (t === FACT_TYPES.SKILL_ANNOUNCE && d.reviveRatio != null) {
                const ru = d.healUnitUid != null ? d.healUnitUid : d.unitUid;
                if (ru != null) alive[String(ru)] = true;
                continue;
            }
            if (t !== FACT_TYPES.HORSE_REBOUND) continue;
            sawN++;
            const rebound = d.rebound;
            if (!(isNum(rebound) && rebound > 0 && Math.round(rebound) === rebound)) {
                fails.push(`第${round}回合 马阵反弹数值 ${String(rebound)} 非正整数`);
                continue;
            }
            if (!SIS || !isNum(SIS.reboundDmg)) {
                fails.push('002 缺 sister.horseFormation.reboundDmg（马阵反弹无真源）');
                continue;
            }
            if (!near(rebound, SIS.reboundDmg)) {
                fails.push(`第${round}回合 马阵反弹 ${rebound} ≠ 配置 ${SIS.reboundDmg}`);
            }
            const attackerUid = d.attackerUid != null ? String(d.attackerUid) : null;
            if (attackerUid == null || !uidCamp[attackerUid]) continue;   // 攻方阵营不可知：宁漏勿错
            if (uidCamp[attackerUid] === CAMP_TYPES.ALLY) {
                fails.push(`第${round}回合 明教攻击者打马却吃到明教姊的马阵反弹（跨阵营错位；core/212 L414 只读 ctx.A）`);
                continue;
            }
            const sisAlive = Array.from(sisterUids)
                .some(u => uidCamp[u] === CAMP_TYPES.ALLY && alive[u] === true);
            if (!sisAlive) {
                fails.push(`第${round}回合 明教侧无存活姊，却出现马阵反弹 ${rebound}（实际生效但配置没有）`);
            }
        }
        if (sawN === 0) return 'skip';
        if (fails.length) return { fail: true, msg: fails.slice(0, 6).join('；') };
        return 'pass';
    }
};
