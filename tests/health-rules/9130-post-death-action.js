export const VER = 'tests/health-rules/9130-post-death-action.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const rule283 = {
    group: '行动与目标回归',
    name: '死后不得再出手(回归)',
    test: function (ctx) {
        const fs = (ctx && Array.isArray(ctx.facts)) ? ctx.facts : [];
        if (!fs.length) return 'skip';
        const dead = new Map();   // uid -> { idx, name, camp }
        const errs = [];
        let actions = 0;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.UNIT_DEATH) {
                if (d.uid != null) dead.set(d.uid, { idx: i, name: d.name || d.uid, camp: d.camp });
                continue;
            }
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                if (d.skillName === '圣火不熄' && d.unitUid != null) dead.delete(d.unitUid);
                continue;
            }
            if (f.factType !== FACT_TYPES.ATTACK) continue;
            const a = d.attacker;
            if (!a || a.uid == null) continue;
            actions++;
            const dth = dead.get(a.uid);
            if (dth) {
                errs.push(`死后不得再出手：${a.name || a.uid} 死亡登记@${dth.idx} 之后仍出手@${i}（中间无复活公告）`);
                if (errs.length >= 4) break;
            }
        }
        if (actions === 0) return 'skip';
        if (errs.length) return { fail: true, msg: errs.join('；') };
        return { fail: false, msg: '死后出手 0 例（攻击 fact ' + actions + ' 条）' };
    }
};
