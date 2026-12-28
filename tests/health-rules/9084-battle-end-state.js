export const VER = 'tests/health-rules/9084-battle-end-state.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG } from '../../core/201-config-5v5.js';
const MAX_ROUND = () => (typeof CONFIG.MAX_ROUND === 'number' ? CONFIG.MAX_ROUND : 35);
function aliveCount(units) {
    let n = 0;
    for (const u of units || []) if (u && u.alive) n++;
    return n;
}
export const rule233 = {
    group: '行动与目标回归',
    name: '胜负终局形态一致性(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length) return 'skip';
        if (!Array.isArray(afterA) || !Array.isArray(afterE)) return 'skip';
        const aliveA = aliveCount(afterA), aliveE = aliveCount(afterE);
        if (aliveA + aliveE === 0 && (!afterA.length && !afterE.length)) return 'skip';
        let lastRound = 0, lastRoundFrom = -1;
        let hasNoContend = false;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            if (f.factType === FACT_TYPES.ROUND_START) {
                lastRound = (f.data && typeof f.data.round === 'number') ? f.data.round : lastRound + 1;
                lastRoundFrom = i;
            } else if (f.factType === FACT_TYPES.NO_CONTEND) {
                hasNoContend = true;
            }
        }
        if (lastRoundFrom < 0) return 'skip';   // 没有回合结构（非战斗日志）
        const last = fs[fs.length - 1] || {};
        const lastIsFinalRoundEnd = last.factType === FACT_TYPES.ROUND_END
            && last.data && last.data.round === MAX_ROUND();
        if (aliveA > 0 && aliveE > 0) {
            if (!lastIsFinalRoundEnd && !hasNoContend) {
                return {
                    fail: true,
                    msg: '双方都有活人收场，却没打满 ' + MAX_ROUND() + ' 回合、也没有「不争」宣告：'
                        + '最后一条是 ' + (last.factType || '?') + '（回合 ' + lastRound + '）。胜负判定漏判/提前停战'
                };
            }
        }
        if (aliveA === 0 && aliveE === 0) {
            return { fail: true, msg: '双方同时 0 活人收场（同归于尽）：引擎判胜只认「一方 0 活」，没有同归于尽的合法出口' };
        }
        return {
            fail: false,
            msg: '终局形态成立：己方存活 ' + aliveA + ' / 敌方存活 ' + aliveE
                + '（' + (hasNoContend ? '不争宣告' : lastIsFinalRoundEnd ? '打满 ' + MAX_ROUND() + ' 回合平局' : '一方全灭') + '）'
        };
    }
};
