export const VER = 'tests/health-rules/9062-death-revive-rights.js V1.3.0';
import { FACT_TYPE_MISS as HIT_FACT_TYPES } from '../_lib/static-truth-slice.mjs';
import { isEmptyList } from '../_lib/health-assert-base.js';
export const rule184 = {
    group: '行动与目标回归',
    name: '死亡与复活的行动权归属(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (isEmptyList(fs)) return 'skip';
        const dead = Object.create(null);   // uid -> 死亡所在回合
        let round = null;
        let samples = 0;
        const errs = [];
        for (const f of fs) {
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === 'roundStart') { round = d.round; continue; }
            if (f.factType === 'unitDeath' && d.uid != null) {
                dead[d.uid] = (round == null ? 0 : round);
                continue;
            }
            if (f.factType === 'skillAnnounce' && d.skillName === '圣火不熄' && d.unitUid != null) {
                if (dead[d.unitUid] == null) {
                    errs.push('第' + (round == null ? '?' : round) + '回合：' + (d.unitName || d.unitUid) +
                        ' 收到复活公告，但此前没有任何死亡登记（unitDeath 漏发或异常复活）');
                }
                delete dead[d.unitUid];
                continue;
            }
            if (f.factType === 'attack') {
                const a = d.attacker;
                if (a && a.uid != null && dead[a.uid] != null && round != null && dead[a.uid] === round) {
                    if (!(d.target && d.target.uid === a.uid)) {
                        samples++;
                        errs.push('第' + round + '回合：' + (a.name || a.uid) + ' 本回合阵亡后仍命中出手');
                    }
                }
            }
            if (f.factType === 'pass' && d.unit && d.unit.uid != null && dead[d.unit.uid] != null && round != null && dead[d.unit.uid] === round) {
                samples++;
                errs.push('第' + round + '回合：' + (d.unit.name || d.unit.uid) + ' 本回合阵亡后仍收到休息(PASS)');
            }
            if (HIT_FACT_TYPES.indexOf(f.factType) >= 0) samples++;
        }
        if (samples === 0) return 'skip';
        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '')
            };
        }
        return { fail: false, msg: '死亡/复活行动权口径成立：核对 ' + samples + ' 次出手，无同回合阵亡后出手或 PASS，复活均有死亡登记' };
    }
};
