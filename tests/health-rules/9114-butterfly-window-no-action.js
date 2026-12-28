export const VER = 'tests/health-rules/9114-butterfly-window-no-action.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const rule263 = {
    group: '附身窗口',
    name: '附身窗口内小昭不参战(回归)',
    test: function (ctx) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const fails = [];
        const open = new Map();   // sisterUid -> { index, round }
        let windows = 0;
        const CLOSERS = [FACT_TYPES.BUTTERFLY_RETURN, FACT_TYPES.BUTTERFLY_HOST_DEAD];
        const scanRange = (start, end, sisterUid, round) => {
            for (let k = start + 1; k < end; k++) {
                const g = facts[k];
                if (!g || g.factType !== FACT_TYPES.ATTACK) continue;
                const d = g.data || {};
                if (d.attacker && d.attacker.uid === sisterUid) {
                    fails.push(`附身窗口内（第${round}回合起）小昭仍出手，位置在第${k}条`);
                }
                if (d.target && d.target.uid === sisterUid) {
                    fails.push(`附身窗口内（第${round}回合起）小昭仍被选为攻击目标`);
                }
            }
        };
        let round = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f) continue;
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (f.data && typeof f.data.round === 'number') ? f.data.round : round + 1;
                continue;
            }
            if (f.factType === FACT_TYPES.BUTTERFLY_ATTACH) {
                const d = f.data || {};
                windows++;
                open.set(d.sisterUid, { index: i, round: round });
                continue;
            }
            if (!CLOSERS.includes(f.factType)) continue;
            const d = f.data || {};
            const w = open.get(d.sisterUid);
            if (!w) continue;
            scanRange(w.index, i, d.sisterUid, w.round);
            open.delete(d.sisterUid);
        }
        for (const [key, w] of open) scanRange(w.index, facts.length, key, w.round);
        if (windows === 0) return 'skip';
        const observe = `附身窗口 ${windows} 个，窗口内以她名义产生的攻击结算 ${fails.length} 条`;
        if (fails.length) return { fail: true, msg: fails.slice(0, 3).join('；') };
        return { fail: false, observe: observe };
    }
};
