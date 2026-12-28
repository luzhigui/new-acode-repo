export const VER = 'tests/health-rules/9144-xuanming-poison-dot.js V1.1.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { getGameData } from '../../core/201-config-5v5.js';
function luConfig() {
    try {
        var gd = getGameData();
        var c = gd && gd.characters && gd.characters['鹿杖客'];
        var mech = (c && c.mechanics) || [];
        for (var i = 0; i < mech.length; i++) {
            var m = mech[i];
            var effs = (m && m.onHitEffects) || [];
            for (var j = 0; j < effs.length; j++) {
                if (effs[j] && effs[j].type === 'poison' && Array.isArray(effs[j].dotPercents) && effs[j].dotPercents.length > 0) {
                    return { duration: effs[j].duration, dotPercents: effs[j].dotPercents.slice() };
                }
            }
        }
    } catch (e) { /* ignore */ }
    return null;
}
export const rule202 = {
    group: '技能效果回归',
    name: '玄冥毒叠加与DOT跳数(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var cfg = luConfig();
        if (!cfg) return 'skip';
        var duration = (cfg.duration != null) ? cfg.duration : 3;
        var samples = 0;
        var lastStacks = {};        // targetName → 上一次中毒时的 stacks
        var hasApply = {};          // targetName → 本场是否见过施加端 fact（没有就不能对账，只能观察）
        var noApplyNames = [];
        var poisonHits = {};        // targetName → 中毒命中次数
        var dotTicks = {};          // targetName → DOT 触发次数
        for (var i = 0; i < facts.length; i++) {
            var f = facts[i];
            if (!f || !f.data) continue;
            if (f.factType === FACT_TYPES.XUAN_MING_POISONED) {
                var tName = f.data.targetName;
                if (typeof tName !== 'string') continue;
                samples++;
                var dp = f.data.dotPercents;
                if (!Array.isArray(dp) || dp.length !== cfg.dotPercents.length) {
                    return { fail: true, msg: '复发：玄冥中毒档位数量=' + (Array.isArray(dp) ? dp.length : dp) + ' ≠ content 声明 ' + cfg.dotPercents.length + ' 档' };
                }
                for (var k = 0; k < dp.length; k++) {
                    if (Math.abs(dp[k] - cfg.dotPercents[k]) > 1e-9) {
                        return { fail: true, msg: '复发：玄冥中毒第 ' + (k + 1) + ' 档=' + (dp[k] * 100) + '% ≠ content 声明 ' + (cfg.dotPercents[k] * 100) + '%' };
                    }
                }
                var stacks = f.data.stacks;
                if (typeof stacks !== 'number' || stacks < 1) {
                    return { fail: true, msg: '复发：玄冥中毒 stacks=' + stacks + '（应 ≥1，叠层语义丢失）' };
                }
                var prevStacks = lastStacks[tName];
                if (prevStacks != null && stacks !== prevStacks + 1 && stacks !== 1) {
                    return { fail: true, msg: '复发：玄冥毒叠层跳变 — ' + tName + ' stacks 从 ' + prevStacks + ' 跳到 ' + stacks + '（应 +1 或到期重挂为 1；叠层语义被写死）' };
                }
                lastStacks[tName] = stacks;
                hasApply[tName] = true;
                poisonHits[tName] = (poisonHits[tName] || 0) + 1;
                continue;
            }
            if (f.factType === FACT_TYPES.XUAN_MING_DOT) {
                var dName = f.data.unitName;
                if (typeof dName !== 'string') continue;
                samples++;
                var dot = f.data.dot;
                var st2 = f.data.stacks;
                if (typeof dot !== 'number' || dot < 1) {
                    return { fail: true, msg: '复发：玄冥毒 DOT 扣血 dot=' + dot + '（中毒生效期应 ≥1）' };
                }
                if (typeof st2 !== 'number' || st2 < 1) {
                    return { fail: true, msg: '复发：玄冥毒 DOT stacks=' + st2 + '（应 ≥1，与施加端口径脱钩）' };
                }
                if (!hasApply[dName]) {
                    if (noApplyNames.indexOf(dName) < 0) noApplyNames.push(dName);
                    dotTicks[dName] = (dotTicks[dName] || 0) + 1;
                    continue;
                }
                if (lastStacks[dName] == null) {
                    lastStacks[dName] = st2;   // 开战即带毒（无施加记录）→ 只记录，不判口径
                } else if (st2 !== lastStacks[dName]) {
                    return { fail: true, msg: '复发：玄冥毒 DOT 叠层与施加端脱钩 — ' + dName + ' DOT stacks=' + st2 + ' ≠ 最近中毒 stacks=' + lastStacks[dName] + '（状态与 fact 口径脱钩）' };
                }
                dotTicks[dName] = (dotTicks[dName] || 0) + 1;
                var hits = poisonHits[dName] || 0;
                if (hits > 0 && dotTicks[dName] > hits * duration) {
                    return { fail: true, msg: '复发：玄冥毒跳数越界 — ' + dName + ' 已跳 ' + dotTicks[dName] + ' 次 > 中毒 ' + hits + ' 次×持续 ' + duration + ' 回合（到期没清 / duration 写死更大）' };
                }
            }
        }
        if (samples === 0) return 'skip';
        var observe = noApplyNames.length
            ? '玄冥毒只有 DOT、无施加端 fact：' + noApplyNames.slice(0, 3).join('、') + ' 共 ' + noApplyNames.length + ' 名（无法对账，登记观察不染红）'
            : null;
        return { fail: false, observe };
    }
};
