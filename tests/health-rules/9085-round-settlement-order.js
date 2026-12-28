export const VER = 'tests/health-rules/9085-round-settlement-order.js V1.1.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const ACTION_TYPES = [FACT_TYPES.ATTACK, FACT_TYPES.MISS, FACT_TYPES.DODGE, FACT_TYPES.IMMUNE, FACT_TYPES.PASS];
const LEAD_NON_SUMMARY = [FACT_TYPES.AURA_APPLY, FACT_TYPES.HOLY_FLAME_APPLY, FACT_TYPES.SOUL_DRAIN_APPLY, FACT_TYPES.UNITY_APPLY];
export const rule234 = {
    group: '行动与目标回归',
    name: '回合开始结算链顺序(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length) return 'skip';
        const starts = [];
        for (let i = 0; i < fs.length; i++) {
            if (fs[i] && fs[i].factType === FACT_TYPES.ROUND_START) starts.push(i);
        }
        if (!starts.length) return 'skip';
        if (starts[0] !== 0) {
            return { fail: true, msg: '战报第一条 fact 不是 roundStart（' + (fs[0].factType || '?') + ' @0）：回合开始前就有结算落账' };
        }
        const errs = [];
        let rounds = 0, dotN = 0, summaryN = 0;
        for (let k = 0; k < starts.length; k++) {
            const from = starts[k];
            const to = (k + 1 < starts.length) ? starts[k + 1] : fs.length;
            const round = (fs[from].data && typeof fs[from].data.round === 'number') ? fs[from].data.round : k + 1;
            rounds++;
            let firstAction = -1, firstSummary = -1;
            const dots = [];
            const firstOcc = {};
            let summaries = 0;
            for (let i = from; i < to; i++) {
                const t = fs[i] && fs[i].factType;
                if (firstAction < 0 && ACTION_TYPES.indexOf(t) >= 0) firstAction = i;
                if (t === FACT_TYPES.BUFF_SUMMARY) { summaries++; summaryN++; if (firstSummary < 0) firstSummary = i; }
                if (t === FACT_TYPES.XUAN_MING_DOT) { dots.push(i); dotN++; }
                if (LEAD_NON_SUMMARY.indexOf(t) >= 0 && !(t in firstOcc)) firstOcc[t] = i;
            }
            if (summaries === 0) {
                errs.push('第' + round + '回合没有任何 buffSummary（结算链缺回合摘要）');
                continue;
            }
            for (const di of dots) {
                if (firstSummary >= 0 && di > firstSummary) {
                    errs.push('第' + round + '回合：DOT@' + di + ' 晚于 buffSummary@' + firstSummary + '（毒应在摘要前结算）');
                }
                if (firstAction >= 0 && di > firstAction) {
                    errs.push('第' + round + '回合：DOT@' + di + ' 晚于首次出手@' + firstAction + '（打完才补扣毒）');
                }
            }
            if (firstAction >= 0 && firstSummary > firstAction) {
                errs.push('第' + round + '回合：buffSummary@' + firstSummary + ' 晚于首次出手@' + firstAction + '（摘要混进出手段）');
            }
            for (const t of LEAD_NON_SUMMARY) {
                const fi = firstOcc[t];
                if (typeof fi === 'number' && fi >= 0 && firstAction >= 0 && fi > firstAction) {
                    errs.push('第' + round + '回合：' + t + '@' + fi + ' 晚于首次出手@' + firstAction + '（回合前导结算必须在出手前落账）');
                }
            }
        }
        if (errs.length) {
            return { fail: true, msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
        }
        return {
            fail: false,
            msg: '回合开始结算链顺序成立：' + rounds + ' 回合 / 摘要 ' + summaryN + ' 条 / DOT ' + dotN + ' 次，全部在首次出手前'
        };
    }
};
