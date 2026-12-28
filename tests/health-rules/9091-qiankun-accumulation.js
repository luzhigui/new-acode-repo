import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const VER = 'tests/health-rules/9091-qiankun-accumulation.js V1.0.0';
export const rule240 = {
    group: '属性与加成账本',
    name: '乾坤衍生累积曲线量化(观测)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || (ctx && ctx.facts) || [];
        let count = 0, total = 0, maxOne = 0, roundNo = 0;
        const byTarget = new Map(); // 名字 -> {n, atk}
        const rounds = new Set();
        for (const f of fs) {
            if (!f || !f.factType) continue;
            if (f.factType === FACT_TYPES.ROUND_START) {
                roundNo = (f.data && f.data.round) || roundNo + 1;
                continue;
            }
            if (f.factType !== FACT_TYPES.QIAN_KUN_DERIVED || !f.data) continue;
            const g = typeof f.data.atkGain === 'number' ? f.data.atkGain : 0;
            const name = f.data.atkTargetName || f.data.atkTargetUid || '?';
            count++; total += g; maxOne = Math.max(maxOne, g);
            rounds.add(roundNo);
            const rec = byTarget.get(name) || { n: 0, atk: 0 };
            rec.n++; rec.atk += g;
            byTarget.set(name, rec);
        }
        if (!count) return 'skip';
        const top = [...byTarget.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, 2)
            .map(([n, v]) => n + ' ' + v.n + ' 次/' + v.atk + ' 攻').join('、');
        const msg = '乾坤衍生累积：本场 ' + count + ' 次 / +' + total + ' 攻；单次最大 +' + maxOne +
            '；受益 ' + byTarget.size + ' 人（' + top + '）；跨 ' + rounds.size + ' 回合。' +
            '无单次上限、无每回合上限、无衰减、无清理点（待主代码定夺，仅量化不判红）';
        return { fail: false, observe: msg };
    }
};
