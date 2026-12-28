export const VER = 'tests/health-rules/9063-log-group-consistency.js V1.0.0';
export const rule185 = {
    group: '战报与渲染一致性',
    name: '战报分组一致性(组归属/结果同源)',
    test: function(ctx, log) {
        var flat = [];
        for (var i = 0; i < (log || []).length; i++) {
            var e0 = log[i];
            if (Array.isArray(e0)) { for (var j = 0; j < e0.length; j++) if (e0[j]) flat.push(e0[j]); }
            else if (e0) flat.push(e0);
        }
        var sawGroup = false;
        for (var g = 0; g < flat.length; g++) {
            var e = flat[g];
            if (!e) continue;
            if (e.type === 'damage-text') {
                return { fail: true, msg: '跑错组：伤害行没有包在任何 attack-group 内（顶层孤儿条目）' };
            }
            if (e.type !== 'attack-group') continue;
            sawGroup = true;
            if (typeof e.uidA !== 'string' || !e.uidA) {
                return { fail: true, msg: '组归属残缺：attack-group 缺少 uidA（' + (e.attackerName || '未知攻方') + '）' };
            }
            if (!!e.attackerName !== !!e.targetName) {
                return { fail: true, msg: '组归属残缺：attackerName=' + e.attackerName + ' 与 targetName=' + e.targetName + ' 不成对' };
            }
            var entries = e.entries || [];
            var hasDmg = false;
            for (var k = 0; k < entries.length; k++) {
                if (entries[k] && entries[k].type === 'damage-text') hasDmg = true;
            }
            if ((e.uidD === null || e.uidD === undefined) && (hasDmg || typeof e.hpAfter === 'number')) {
                return { fail: true, msg: '跑错组：无 uidD 的空组（' + (e.attackerName || '?') + '）却带结算结果行/hpAfter，结果无处归属' };
            }
            for (var m = 0; m < entries.length; m++) {
                var sub = entries[m];
                if (!sub) continue;
                if (sub.type === 'attack-group') {
                    return { fail: true, msg: '跑错组：attack-group 组内又嵌套 attack-group（' + (e.attackerName || '?') + '）' };
                }
                if (sub.type === 'damage-text' && typeof sub.hpAfter === 'number' && typeof e.hpAfter === 'number'
                    && Math.abs(sub.hpAfter - e.hpAfter) > 1e-6) {
                    return { fail: true, msg: '结果不同源：组 hpAfter=' + e.hpAfter + ' 与伤害行 hpAfter=' + sub.hpAfter + ' 不一致（' + (e.targetName || '?') + '）' };
                }
            }
        }
        if (!sawGroup) return 'skip'; // 本场没有任何攻击组，机制未出场
        return { fail: false };
    }
};
