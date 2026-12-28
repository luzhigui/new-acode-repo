export const VER = 'tests/health-rules/9043-stat-change.js V1.1.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const VALID_FIELDS = { atk: 1, def: 1, maxHp: 1, hp: 1, spd: 1, cri: 1, eva: 1, act: 1 };
export const rule109 = {
    group: '数值回归',
    name: '属性变更数值(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.STAT_CHANGE_APPLY) continue;
            const d = f.data || {};
            if (typeof d.delta !== 'number' || !isFinite(d.delta)) {
                return { fail: true, msg: '复发：属性变更 delta=' + d.delta + '（非有限数，取整/漏值）' };
            }
            if (!d.field || !VALID_FIELDS[d.field]) {
                return { fail: true, msg: '复发：属性变更 field=' + d.field + '（未登记字段）' };
            }
            const declaringSource = d.group || d.reason;
            if (typeof declaringSource !== 'string' || !declaringSource) {
                return { fail: true, msg: '复发：属性变更声明源为空（group/reason 均缺失，无法定位改动方）' };
            }
            checked++;
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
