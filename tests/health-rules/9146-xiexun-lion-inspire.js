export const VER = 'tests/health-rules/9146-xiexun-lion-inspire.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { getSkillParams } from '../../core/201-config-5v5.js';
export const rule204 = {
    group: '技能效果回归',
    name: '谢逊雄狮振奋加攻(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var insp = getSkillParams('金毛狮王谢逊', 'lionInspire');
        if (!insp || insp.atkPerHit == null) return 'skip';
        var gain = insp.atkPerHit;
        var samples = 0;
        for (var i = 0; i < facts.length; i++) {
            var f = facts[i];
            if (!f || f.factType !== FACT_TYPES.LION_INSPIRE || !f.data) continue;
            var targets = f.data.targets;
            samples++;
            if (!Array.isArray(targets) || targets.length === 0) {
                return { fail: true, msg: '复发：雄狮振奋 fact 的 targets 为空（播报喊了「全体攻 +X」但没人真加到）' };
            }
            var seen = {};
            for (var j = 0; j < targets.length; j++) {
                var t = targets[j];
                if (!t) continue;
                if (t.uid && seen[t.uid]) {
                    return { fail: true, msg: '复发：雄狮振奋同一次触发对 ' + (t.unitName || t.uid) + ' 加了两次（uid 重复，账面虚高）' };
                }
                if (t.uid) seen[t.uid] = true;
                if (Math.abs(t.atkDelta - gain) > 0) {
                    return { fail: true, msg: '复发：雄狮振奋给 ' + (t.unitName || t.uid) + ' 加攻 ' + t.atkDelta + ' ≠ content atkPerHit ' + gain + '（写死旧值 / 配置改了引擎没跟）' };
                }
            }
        }
        if (samples === 0) return 'skip';
        return { fail: false };
    }
};
