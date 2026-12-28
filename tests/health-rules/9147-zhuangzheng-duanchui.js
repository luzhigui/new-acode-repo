export const VER = 'tests/health-rules/9147-zhuangzheng-duanchui.js V1.1.0';
import { FACT_TYPES, SKILL_CUE_KINDS } from '../../infra/106-battle-enums.js';
import { getSkillParams } from '../../core/201-config-5v5.js';
export const rule205 = {
    group: '技能效果回归',
    name: '庄铮断锤三式保命与承伤上限(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var p = getSkillParams('庄铮', 'duanChui');
        if (!p) return 'skip';
        var keepHp = p.keepHp;
        var cap = p.cap;
        if (typeof keepHp !== 'number' || typeof cap !== 'number') return 'skip';
        var triggerIdx = -1;
        var nValue = null;
        for (var i = 0; i < facts.length; i++) {
            var f = facts[i];
            if (!f || f.factType !== FACT_TYPES.SKILL_ANNOUNCE || !f.data) continue;
            if (f.data.unitName !== '庄铮' || f.data.skillName !== '断锤三式') continue;
            var note = String(f.data.note || '');
            if (note.indexOf('保留') < 0) continue;
            var mk = note.match(/保留\s*([\d.]+)\s*点生命/);
            if (!mk) return { fail: true, msg: '复发：断锤三式播报缺「保留 N 点生命」：' + note };
            var gotKeep = parseFloat(mk[1]);
            if (!(Math.abs(gotKeep - keepHp) <= 0.01)) {
                return { fail: true, msg: '复发：播报保留 ' + gotKeep + ' 点生命 ≠ 配置 keepHp ' + keepHp + '（写死旧值 / 配置改了引擎没跟）' };
            }
            var mn = note.match(/N=([\d.]+)/);
            if (!mn) return { fail: true, msg: '复发：断锤三式播报缺减半量 N：' + note };
            var n = parseFloat(mn[1]);
            if (!(n > 0)) return { fail: true, msg: '复发：断锤三式减半量 N=' + n + '（应 > 0，减半分支没算出量）' };
            if (triggerIdx < 0) { triggerIdx = i; nValue = n; }
            var cue = f.data.cue;
            if (cue && cue.kind === SKILL_CUE_KINDS.ATK_HALVE && typeof cue.amount === 'number' && Math.abs(cue.amount - n) > 0.55) {
                return { fail: true, msg: '复发：断锤减半飘字 amount=' + cue.amount + ' ≠ 播报 N=' + n + '（演出与数值两处各自算）' };
            }
        }
        if (triggerIdx < 0) return 'skip';
        var immuneIdx = -1;
        for (var j = triggerIdx - 1; j >= 0; j--) {
            var g = facts[j];
            if (!g || g.factType !== FACT_TYPES.IMMUNE || !g.data) continue;
            if (!g.data.target || g.data.target.name !== '庄铮') continue;
            if (String(g.data.reason || '').indexOf('断锤') < 0) continue;
            immuneIdx = j;
            break;
        }
        if (immuneIdx < 0) {
            for (var j2 = triggerIdx + 1; j2 < facts.length; j2++) {
                var g2 = facts[j2];
                if (!g2 || g2.factType !== FACT_TYPES.IMMUNE || !g2.data) continue;
                if (!g2.data.target || g2.data.target.name !== '庄铮') continue;
                if (String(g2.data.reason || '').indexOf('断锤') < 0) continue;
                immuneIdx = j2;
                break;
            }
        }
        var immuneSeen = immuneIdx >= 0;
        if (immuneSeen) {
            var gi = facts[immuneIdx];
            var hpAfterImmune = typeof gi.data.targetHp === 'number' ? gi.data.targetHp : parseFloat(gi.data.targetHp);
            if (isFinite(hpAfterImmune) && Math.abs(hpAfterImmune - keepHp) > 0.11) {
                return { fail: true, msg: '复发：断锤保命后落地血 ' + hpAfterImmune + ' ≠ 配置 keepHp ' + keepHp + '（保命没落账 / 免疫回退退多了）' };
            }
            var dc = gi.data.dmgCalc;
            if (dc && typeof dc.hpBefore === 'number' && typeof dc.dmg === 'number' && dc.hpBefore - dc.dmg > 0) {
                return { fail: true, msg: '复发：断锤触发的那一击不致死（触发前血 ' + dc.hpBefore + ' − 伤害 ' + dc.dmg + ' > 0，首击判据写松了）' };
            }
        }
        if (!immuneSeen) {
            return { fail: true, msg: '复发：断锤三式已播报触发，但 IMMUNE 落地 fact 缺失（保命免疫声明被吞 / 未走免疫分支）' };
        }
        for (var k = triggerIdx; k < facts.length; k++) {
            var a = facts[k];
            if (!a || a.factType !== FACT_TYPES.ATTACK || !a.data) continue;
            if (!a.data.target || a.data.target.name !== '庄铮') continue;
            var dmgCalc = a.data.dmgCalc || {};
            var snap = a.data.snap || {};
            if (typeof dmgCalc.hpBefore !== 'number') continue;
            var afterHp = typeof snap.targetHpAfter === 'number' ? snap.targetHpAfter : parseFloat(snap.targetHpAfter);
            if (!isFinite(afterHp)) continue;
            var loss = dmgCalc.hpBefore - afterHp;
            if (loss > cap + 0.6) {
                return { fail: true, msg: '复发：断锤触发后被单次打掉 ' + loss + ' 点，超过上限 cap=' + cap + '（_dmgCap 未生效 / 有直扣血出口绕过）' };
            }
        }
        if (nValue != null) {
            for (var m = triggerIdx; m < facts.length; m++) {
                var gf = facts[m];
                if (!gf || gf.factType !== FACT_TYPES.SKILL_ANNOUNCE || !gf.data) continue;
                if (gf.data.unitName !== '庄铮' || gf.data.skillName !== '断锤三式') continue;
                var c2 = gf.data.cue;
                if (!c2 || c2.kind !== SKILL_CUE_KINDS.ATK_GROW || typeof c2.amount !== 'number') continue;
                if (Math.abs(c2.amount - nValue) > 0.55) {
                    return { fail: true, msg: '复发：断锤出手成长飘字 amount=' + c2.amount + ' ≠ 触发时记下的 N=' + nValue + '（成长量与减半量不同源）' };
                }
            }
        }
        return { fail: false };
    }
};
