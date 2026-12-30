export const VER = 'tests/health-rules/9186-stage-fact-slice-contract.js V1.0.0';
// 预估字节数：约 1.5 KB
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { auditStageContracts } from '../_lib/stage-fact-slice-probe.mjs';

export const rule9186 = {
    group: '阶段契约与事实切片',
    name: '阶段契约(Fact时序切片)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = (facts && facts.length) ? facts : ((ctx && ctx.facts) || []);
        if (!fs.length) return 'skip';
        const r = auditStageContracts(fs, { forbidAfterRoundEnd: false });
        if (r.ok) {
            const n = fs.filter(f => f && (f.factType === FACT_TYPES.UNIT_DEATH || f.factType === FACT_TYPES.ATTACK)).length;
            return { fail: false, msg: `阶段契约通过：${fs.length} 条事实 / ${n} 条关键事实无死亡后行动或重复因果` };
        }
        const v = r.violations[0];
        return { fail: true, msg: `阶段契约违规·${v.rule}：${v.msg} 切片=${v.slice}` };
    }
};