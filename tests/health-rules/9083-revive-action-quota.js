export const VER = 'tests/health-rules/9083-revive-action-quota.js V1.0.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const MAX_ACTIONS_PER_TURN = 2;   // 实测包络 0~2；>2 = 行动权重复发放
export const rule232 = {
    group: '行动与目标回归',
    name: '复活当回合出手额度(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length) return 'skip';
        let round = 0;
        let revivedInRound = new Map();   // uid -> 本回合是否已复活
        const errs = [];
        let revives = 0;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (typeof d.round === 'number') ? d.round : round + 1;
                revivedInRound = new Map();
                continue;
            }
            if (f.factType !== FACT_TYPES.SKILL_ANNOUNCE || d.skillName !== '圣火不熄' || d.unitUid == null) continue;
            revives++;
            const uid = d.unitUid;
            const label = d.unitName || uid;
            if (revivedInRound.get(uid)) {
                errs.push('第' + round + '回合：' + label + ' 同回合出现两次复活公告（行动权重复发放）');
            }
            revivedInRound.set(uid, true);
            let acts = 0;
            for (let j = i + 1; j < fs.length; j++) {
                const g = fs[j];
                if (!g || !g.factType) continue;
                if (g.factType === FACT_TYPES.ROUND_START) break;
                if (g.factType === FACT_TYPES.ATTACK && g.data && g.data.attacker && g.data.attacker.uid === uid) acts++;
            }
            if (acts > MAX_ACTIONS_PER_TURN) {
                errs.push('第' + round + '回合：' + label + ' 复活后仍出手 ' + acts + ' 次，超实测包络上限 '
                    + MAX_ACTIONS_PER_TURN + '（复活只补一手行动权，不是续杯）');
            }
        }
        if (revives === 0) return 'skip';
        if (errs.length) return { fail: true, msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
        return { fail: false, msg: '复活当回合出手额度成立：复活 ' + revives + ' 次，无 >' + MAX_ACTIONS_PER_TURN + ' 手、无同回合二次复活' };
    }
};
export function selftest() {
    const mk = (uid, name) => ({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: { skillName: '圣火不熄', unitUid: uid, unitName: name, reviveSlot: 'team' } });
    const rs = { factType: FACT_TYPES.ROUND_START, data: { round: 11 } };
    const failCase = rule232.test({}, [], null, null, null, null, [rs, mk('u2', '小昭·妹'), mk('u2', '小昭·妹')]);
    const passCase = rule232.test({}, [], null, null, null, null, [rs, mk('u2', '小昭·妹'), mk('u3', '防化弟子')]);
    const ok = !!(failCase && failCase.fail === true && passCase && passCase.fail === false);
    console.log((ok ? '✅' : '❌') + ' 9083 --selftest 2/2 PASS（同单位同回合二次复活判红 / 不同单位各复活一次放行）');
    return ok;
}
if (process.argv.includes('--selftest')) process.exit(selftest() ? 0 : 1);
