export const VER = 'tests/health-rules/9075-zhangwuji-qiankun.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { getSkillParams } from '../../core/201-config-5v5.js';
function num(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
export const rule198 = {
    group: '技能效果回归',
    name: '张无忌乾坤减伤与反弹(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var basic = getSkillParams('张无忌', 'qianKun') || {};
        var up = getSkillParams('小昭', 'qianKunUpgraded') || {};
        var samples = 0;
        for (var i = 0; i < facts.length; i++) {
            var f = facts[i];
            if (!f || !f.data) continue;
            var isBasic = (f.factType === FACT_TYPES.QIAN_KUN_BASIC);
            var isUp = (f.factType === FACT_TYPES.QIAN_KUN_UPGRADED);
            if (!isBasic && !isUp) continue;
            var cfg = isBasic ? basic : up;
            if (cfg.reducePct == null || cfg.reboundPct == null || cfg.selfDmgPct == null) continue;
            var reducePct = num(f.data.reducePct);
            if (reducePct == null) continue;
            samples++;
            if (Math.abs(reducePct - cfg.reducePct) > 1e-9) {
                return { fail: true, msg: '复发：乾坤减伤比例不符 — ' + (isBasic ? '基础版' : '升级版') + ' 减伤=' + (reducePct * 100) + '% ≠ content 参数 ' + (cfg.reducePct * 100) + '%（分支取错参数/写死旧值）' };
            }
            var rebound = num(f.data.rebound);
            var selfDmg = num(f.data.selfDmg);
            if (rebound == null || selfDmg == null) continue;
            if (selfDmg <= 1 || cfg.selfDmgPct <= 0) continue;
            var dmgLow = selfDmg / cfg.selfDmgPct;                 // dmg ∈ [dmgLow, dmgHigh)
            var dmgHigh = (selfDmg + 1) / cfg.selfDmgPct;
            var rLow = Math.floor(dmgLow * cfg.reboundPct);
            var rHigh = Math.floor((dmgHigh - 1e-9) * cfg.reboundPct);
            if (rebound < rLow - 1 || rebound > rHigh + 1) {
                return { fail: true, msg: '复发：乾坤反弹与自伤对不上 — ' + (isBasic ? '基础版' : '升级版') + ' 反弹 ' + rebound + ' 与自伤 ' + selfDmg + ' 不同源（自伤比 ' + (cfg.selfDmgPct * 100) + '% 反推原始伤害区间后，反弹比 ' + (cfg.reboundPct * 100) + '% 应落在 ' + rLow + '~' + rHigh + '）' };
            }
        }
        if (samples === 0) return 'skip';
        return { fail: false };
    }
};
