export const VER = 'tests/health-rules/9068-tangwenliang-qishang.js V1.1.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { getSkillParams } from '../../core/201-config-5v5.js';
import { plain } from '../9003health-utils.js';
function entryText(fact) {
    if (!fact || !fact.data || !Array.isArray(fact.data.entries)) return '';
    for (var i = 0; i < fact.data.entries.length; i++) {
        var t = fact.data.entries[i] && fact.data.entries[i].text;
        if (typeof t === 'string' && t.indexOf('七伤拳') !== -1) return plain(t);
    }
    return '';
}
function multEntry(dmgCalc, key) {
    var arr = (dmgCalc && dmgCalc.dmgMultiplierEntries) || [];
    for (var i = 0; i < arr.length; i++) {
        if (arr[i] && typeof arr[i].label === 'string' && arr[i].label.indexOf(key) !== -1) return arr[i].value;
    }
    return null;
}
export const rule191 = {
    group: '技能效果回归',
    name: '唐文亮七伤拳自损与增伤(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var qi = getSkillParams('唐文亮', 'qiShangQuan') || {};
        var selfHpPct = (qi.selfHpPct != null) ? qi.selfHpPct : 0.04;
        var minSelfDmg = (qi.minSelfDmg != null) ? qi.minSelfDmg : 1;
        var dmgBonus = (qi.dmgBonus != null) ? qi.dmgBonus : 0.45;
        var lowHpThreshold = (qi.lowHpThreshold != null) ? qi.lowHpThreshold : 0.3;
        var lowHpExtra = (qi.lowHpExtra != null) ? qi.lowHpExtra : 0.3;
        var chong = getSkillParams('唐文亮', 'chongCi') || {};
        var cycle = (chong.cycle != null) ? chong.cycle : 7;   // 七伤循环 = 冲刺 chongCi.cycle
        var samples = 0;
        for (var i = 0; i < facts.length; i++) {
            var f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK || !f.data || !f.data.attacker) continue;
            if (f.data.attacker.name !== '唐文亮') continue;
            var text = entryText(f);
            if (!text) continue;
            var m = text.match(/七伤拳：自损 ([\d,]+) 点生命/);
            if (!m) continue;
            samples++;
            var real = parseInt(m[1].replace(/,/g, ''), 10);
            var mm = text.match(/本次伤害 ×(\d+(?:\.\d+)?)/);
            if (!mm) continue;
            var noteMult = parseFloat(mm[1]);
            var snapshot = f.data.attacker;
            var maxHp = snapshot.maxHp;
            var hpAfter = snapshot.hp;
            var preHp = hpAfter + real;   // 自损前的生命（快照为自损后，取整误差 ≤1）
            var highMult = 1 + dmgBonus + lowHpExtra;
            var noteSaysLow = text.indexOf('临危') !== -1;
            if (noteSaysLow && !(lowHpExtra > 0)) {
                return { fail: true, msg: '复发：七伤拳报幕标「临危加成」，但 content 的 lowHpExtra=' + lowHpExtra
                    + '（临危档不额外加成），标注名不副实。引擎按参数算对、是渲染侧把「低血」当成了「有加成」' };
            }
            if (Math.abs(noteMult - (1 + dmgBonus)) > 0.005 && Math.abs(noteMult - highMult) > 0.005) {
                return { fail: true, msg: '复发：唐文亮七伤拳报幕倍率×' + noteMult + ' 不在配置档位 ×' + (1 + dmgBonus) + ' / ×' + (Math.round(highMult * 100) / 100) + ' 内' };
            }
            if (lowHpExtra > 0 && noteSaysLow !== (Math.abs(noteMult - highMult) <= 0.005)) {
                return { fail: true, msg: '复发：七伤拳「临危加成」标注与倍率×' + noteMult + '不一致（低血档文案/倍率脱钩）' };
            }
            var entryVal = multEntry(f.data.dmgCalc, '七伤拳');
            if (Math.abs((entryVal == null ? 1 : entryVal) - noteMult) > 0.005) {
                return { fail: true, msg: '复发：七伤拳伤害倍率声明=' + (entryVal == null ? '缺失' : entryVal) + '，与报幕×' + noteMult + '不一致（倍率没落到伤害计算）' };
            }
            var want = Math.max(minSelfDmg, Math.round(maxHp * selfHpPct));
            var expectReal = Math.min(want, Math.max(0, Math.floor(preHp) - 1));
            if (Math.abs(real - expectReal) > 1) {
                return { fail: true, msg: '复发：七伤拳自损 ' + real + ' ≠ 配置值 ' + expectReal + '（maxHp=' + maxHp + '，selfHpPct=' + selfHpPct + '，minSelfDmg=' + minSelfDmg + '）' };
            }
            var cyc = text.match(/伤己 (\d+)\/(\d+)/);
            if (cyc && parseInt(cyc[2], 10) !== cycle) {
                return { fail: true, msg: '复发：七伤拳报幕循环分母=' + cyc[2] + ' ≠ 7（七伤循环参数改了引擎没跟）' };
            }
        }
        if (samples === 0) return 'skip';
        return { fail: false };
    }
};
