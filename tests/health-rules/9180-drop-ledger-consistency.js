export const VER = 'tests/health-rules/9180-drop-ledger-consistency.js V1.0.0';
import { FACT_TYPES, DROP_TYPES } from '../../infra/106-battle-enums.js';
const KNOWN_KINDS = new Set([DROP_TYPES.TOKEN, DROP_TYPES.CHEST]);
function validUid(v) {
    if (typeof v === 'string') return v.trim().length > 0;
    return typeof v === 'number' && Number.isFinite(v);
}
export const rule335 = {
    group: '日志回归',
    name: '掉落账本单调自洽(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        const drops = [];
        for (let i = 0; i < fs.length; i++) {
            if (fs[i] && fs[i].factType === FACT_TYPES.DROP) drops.push({ f: fs[i], i });
        }
        if (!drops.length) return 'skip';
        const errs = [];
        const lastTotal = Object.create(null);
        const counts = Object.create(null);
        for (let k = 0; k < drops.length; k++) {
            const f = drops[k].f;
            const at = drops[k].i;
            const d = f && f.data;
            if (!d || typeof d !== 'object') {
                errs.push('DROP@' + at + ' 缺少 data 对象');
                continue;
            }
            const kind = d.kind;
            if (!KNOWN_KINDS.has(kind)) {
                errs.push('DROP@' + at + ' kind 非法：' + String(kind));
                continue;
            }
            const total = d.total;
            if (!(typeof total === 'number' && Number.isFinite(total) && total >= 1 && Math.floor(total) === total)) {
                errs.push('DROP@' + at + '（' + kind + '）total 非法：' + String(total));
                continue;
            }
            if (typeof d.killerName !== 'string' || !d.killerName.trim()) {
                errs.push('DROP@' + at + '（' + kind + '）killerName 为空');
            }
            if (typeof d.victimName !== 'string' || !d.victimName.trim()) {
                errs.push('DROP@' + at + '（' + kind + '）victimName 为空');
            }
            if (!validUid(d.unitUid)) {
                errs.push('DROP@' + at + '（' + kind + '）unitUid 非法：' + String(d.unitUid));
            }
            if (lastTotal[kind] !== undefined && total !== lastTotal[kind] + 1) {
                errs.push('DROP@' + at + '（' + kind + '）total 不连续：' + lastTotal[kind] + ' → ' + total + '（应 +1）');
            }
            lastTotal[kind] = total;
            counts[kind] = (counts[kind] || 0) + 1;
        }
        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处掉落账本异常）' : '')
            };
        }
        const parts = Object.keys(counts).map(function (kind) {
            return kind + '×' + counts[kind] + '（末值 ' + lastTotal[kind] + '）';
        });
        return { fail: false, msg: '掉落账本单调自洽：' + parts.join('，') };
    }
};
