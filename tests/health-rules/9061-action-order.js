export const VER = 'tests/health-rules/9061-action-order.js V1.3.0';
import { FACT_TYPE_MISS as TURN_FACT_TYPES } from '../_lib/static-truth-slice.mjs';
import { isEmptyList } from '../_lib/health-assert-base.js';
function isLink(a) {
    return !!(a && a.state && a.state._isLinkAttack);
}
export const rule183 = {
    group: '行动与目标回归',
    name: '阵亡者不得再出手(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (isEmptyList(fs)) return 'skip';
        const dead = Object.create(null);
        let round = null;
        let turns = 0;
        const errs = [];
        for (const f of fs) {
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === 'roundStart') { round = d.round; continue; }
            if (f.factType === 'roundEnd') continue;
            if (f.factType === 'skillAnnounce' && d.skillName === '圣火不熄' && d.unitUid) {
                delete dead[d.unitUid];
                continue;
            }
            let uid = null;
            let display = null;
            if (TURN_FACT_TYPES.indexOf(f.factType) >= 0) {
                const attacker = d.attacker;
                if (!attacker || attacker.uid == null) continue;
                if (isLink(attacker)) continue;     // 反击/追击/联动属额外攻击，不占行动权
                uid = attacker.uid;
                display = attacker.name || attacker.uid;
            } else if (f.factType === 'pass' && d.unit && d.unit.uid != null) {
                uid = d.unit.uid;
                display = d.unit.name || d.unit.uid;
            } else {
                continue;
            }
            turns++;
            if (dead[uid] != null && round != null && dead[uid] < round) {
                errs.push('第' + round + '回合：' + display + ' 在第' + dead[uid] + '回合阵亡后仍然出手');
            }
            if (f.factType === 'attack') {
                const t = d.target;
                const snap = d.snap || {};
                const dmg = d.dmgResult || {};
                if (t && t.uid != null && (snap.targetAlive === false || dmg.dead === true)) dead[t.uid] = round == null ? 0 : round;
            }
        }
        if (turns === 0) return 'skip';
        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处阵亡后出手）' : '')
            };
        }
        return { fail: false, msg: '阵亡者出手口径成立：核对 ' + turns + ' 次出手，无阵亡后出手' };
    }
};
