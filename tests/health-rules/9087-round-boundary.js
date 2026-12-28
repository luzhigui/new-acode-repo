import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG } from '../../core/201-config-5v5.js';
const HARNESS_TAIL = FACT_TYPES.BUFF_SUMMARY;
const TURN_TYPES = [FACT_TYPES.ATTACK, FACT_TYPES.MISS, FACT_TYPES.DODGE, FACT_TYPES.IMMUNE, FACT_TYPES.PASS];
const ROUND_END_SETTLEMENT = [FACT_TYPES.LAST_STAND_APPLY, FACT_TYPES.STAT_CHANGE_APPLY, FACT_TYPES.SKILL_ANNOUNCE];
const MAX_ROUND = (typeof CONFIG.MAX_ROUND === 'number' ? CONFIG.MAX_ROUND : 35);
export const VER = 'tests/health-rules/9087-round-boundary.js V1.2.0';
export const rule236 = {
    group: '行动与目标回归',
    name: '回合末结算链与边界衔接(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length) return 'skip';
        const starts = [];
        for (let i = 0; i < fs.length; i++) {
            if (fs[i] && fs[i].factType === FACT_TYPES.ROUND_START) starts.push(i);
        }
        if (!starts.length) return 'skip';
        const errs = [];
        let ends = 0;
        let cappedStart = -1;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || (f.factType !== FACT_TYPES.ROUND_START && f.factType !== FACT_TYPES.ROUND_END)) continue;
            const r = f.data && f.data.round;
            if (!(typeof r === 'number' && isFinite(r) && r >= 1 && Math.floor(r) === r)) {
                errs.push(f.factType + '@' + i + ' 的 round 非法：' + r);
                continue;
            }
            if (r > MAX_ROUND) errs.push('第' + r + '回合超过 MAX_ROUND=' + MAX_ROUND + '（回合推进失控）');
            if (f.factType === FACT_TYPES.ROUND_START) {
                if (cappedStart >= 0 && r !== cappedStart) {
                    errs.push('已到封顶回合第' + cappedStart + '回合，之后又开始了第' + r + '回合');
                }
                if (r === MAX_ROUND) cappedStart = r;
            }
        }
        for (let k = 0; k < starts.length; k++) {
            const from = starts[k];
            const to = (k + 1 < starts.length) ? starts[k + 1] : fs.length;
            const round = (fs[from].data && typeof fs[from].data.round === 'number') ? fs[from].data.round : k + 1;
            const endIdx = [];
            for (let i = from; i < to; i++) {
                if (fs[i] && fs[i].factType === FACT_TYPES.ROUND_END) endIdx.push(i);
            }
            if (endIdx.length === 0) continue;      // 最后一回合允许没有结束符（胜负中途判出，见 181）
            ends++;
            if (endIdx.length > 1) {
                errs.push('第' + round + '回合出现 ' + endIdx.length + ' 条回合结束符（@' + endIdx.join(',') + '）');
            }
            const lastEnd = endIdx[endIdx.length - 1];
            const isLastRound = (k === starts.length - 1);
            for (let i = lastEnd + 1; i < to; i++) {
                const t = fs[i] && fs[i].factType;
                if (t === FACT_TYPES.ROUND_START) break;
                if (t === HARNESS_TAIL) continue;
                if (ROUND_END_SETTLEMENT.indexOf(t) >= 0) continue;
                if (isLastRound && TURN_TYPES.indexOf(t) < 0) continue;
                errs.push('第' + round + '回合的结束符不是最后一条：@' + lastEnd + ' 之后还有 ' + t + '@' + i);
                break;
            }
        }
        if (errs.length) {
            return { fail: true, msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
        }
        return { fail: false, msg: '回合末边界成立：检查 ' + starts.length + ' 个回合、' + ends + ' 条结束符，全部落在本回合末尾且与下回合无缝衔接' };
    }
};
