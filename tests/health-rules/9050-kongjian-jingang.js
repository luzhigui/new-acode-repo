export const VER = 'tests/health-rules/9050-kongjian-jingang.js V1.0.0';
import { getSkillParams } from '../../core/201-config-5v5.js';
import { entryTextsDeep, plain } from '../9003health-utils.js';
export const rule172 = {
    group: '技能效果回归',
    name: '空见金刚不坏次数与升级(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var texts = [];
        for (var i = 0; i < n; i++) {
            var ts = entryTextsDeep(log[i]);
            for (var t = 0; t < ts.length; t++) { var s = plain(ts[t]); if (s) texts.push(s); }
        }
        var joined = texts.join('\n');
        if (joined.indexOf('金刚不坏') === -1 && joined.indexOf('逗你玩') === -1) return 'skip';   // 本场空见没触发
        var maxUses = 5;
        var skill = getSkillParams('空见', 'jinGangBuHuai');
        if (skill && skill.maxUses != null) maxUses = skill.maxUses;
        var counters = [];              // 未升级加持的 N（按出现顺序）
        var grantCount = 0;             // 全部加持次数（未升级带计数 + 升级后大成）
        var consumeCount = 0;           // 护罩挡下次数
        var upgradeIdx = -1;            // 逗你玩升级报幕在 texts 里的位置
        var badCounterAfterUpgrade = -1;
        for (var k = 0; k < texts.length; k++) {
            var tk = texts[k];
            if (upgradeIdx === -1 && tk.indexOf('逗你玩') !== -1 && tk.indexOf('金刚不坏神功大成') !== -1) {
                upgradeIdx = k;
            }
            if (tk.indexOf('加持护罩') !== -1) grantCount++;
            if (tk.indexOf('护罩挡下这一击') !== -1) consumeCount++;
            var gm = tk.match(/加持护罩（第 (\d+)\/(\d+) 次）/);
            if (gm) {
                if (upgradeIdx !== -1 && badCounterAfterUpgrade === -1) badCounterAfterUpgrade = k;   // 升级后仍带计数 = 没切大成
                counters.push(parseInt(gm[1], 10));
                if (parseInt(gm[2], 10) !== maxUses) {
                    return { fail: true, msg: '复发：金刚不坏加持计数分母=' + gm[2] + ' 与配置 maxUses=' + maxUses + ' 不符' };
                }
            }
        }
        for (var c = 0; c < counters.length; c++) {
            if (counters[c] > maxUses) {
                return { fail: true, msg: '复发：金刚不坏加持第 ' + counters[c] + ' 次超过 maxUses=' + maxUses + '（「只能用五次」被打破）' };
            }
            if (counters[c] !== c + 1) {
                return { fail: true, msg: '复发：金刚不坏加持计数不连续——第 ' + (c + 1) + ' 次加持报「第 ' + counters[c] + ' 次」（应严格 1,2,3...；跳号/重号=计数坏）' };
            }
        }
        if (counters.length >= maxUses) {
            if (upgradeIdx === -1) {
                return { fail: true, msg: '复发：金刚不坏已加持满 ' + maxUses + ' 次却未出现「逗你玩」升级（升级缺失）' };
            }
            if (badCounterAfterUpgrade !== -1) {
                return { fail: true, msg: '复发：逗你玩升级后仍出现带计数的旧格式加持（没切成「大成」自动模式）' };
            }
        } else if (upgradeIdx !== -1) {
            return { fail: true, msg: '复发：金刚不坏仅加持 ' + counters.length + ' 次(<maxUses=' + maxUses + ')就出现「逗你玩」升级（提前升级）' };
        }
        if (consumeCount > grantCount) {
            return { fail: true, msg: '复发：金刚不坏「护罩挡下」' + consumeCount + ' 次 > 加持 ' + grantCount + ' 次（消费了不存在的护罩）' };
        }
        return { fail: false };
    }
};
