export const VER = 'tests/health-rules/9074-tangwenliang-tonggui.js V1.0.0';
import { FACT_TYPES, CAMP_TYPES } from '../../infra/106-battle-enums.js';
import { getSkillParams } from '../../core/201-config-5v5.js';
import { plain } from '../9003health-utils.js';
import { namesOf } from '../_lib/health-rule-helpers.mjs';
function latestAttackerMaxHp(facts, idx, unitName) {
    for (var i = idx - 1; i >= 0; i--) {
        var f = facts[i];
        if (!f || f.factType !== FACT_TYPES.ATTACK || !f.data) continue;
        var a = f.data.attacker;
        if (a && a.name === unitName && a.maxHp != null) return a.maxHp;
    }
    return null;
}
export const rule197 = {
    group: '技能效果回归',
    name: '唐文亮同归于尽阵亡反噬(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!facts || facts.length === 0) return 'skip';
        var tong = getSkillParams('唐文亮', 'tongGuiYuJin') || {};
        var ratio = (tong.reflectRatio != null) ? tong.reflectRatio : 0.25;
        var opened = false, finalDead = false;
        var opening = (beforeA || []).concat(beforeE || []);
        for (var i = 0; i < opening.length; i++) {
            if (opening[i] && opening[i].name === '唐文亮') opened = true;
        }
        if (!opened) return 'skip';
        var finale = (afterA || []).concat(afterE || []);
        for (var i2 = 0; i2 < finale.length; i2++) {
            var u = finale[i2];
            if (u && u.name === '唐文亮' && !u.alive) finalDead = true;
        }
        var announceCount = 0, hitCount = 0;
        for (var i3 = 0; i3 < facts.length; i3++) {
            var f = facts[i3];
            if (!f || f.factType !== FACT_TYPES.SKILL_ANNOUNCE || !f.data) continue;
            if (f.data.skillName !== '同归于尽') continue;
            announceCount++;
            var note = plain(f.data.note || '');
            if (note.indexOf('打空了') !== -1 || note.indexOf('被闪避了') !== -1) continue;   // desc 明示分支
            var m = note.match(/反噬击杀者\s*(\S+?)\s*，扣\s*(\d+)\s*点生命/);
            if (!m) continue;
            hitCount++;
            var victimName = m[1];
            var dmg = parseInt(m[2], 10);
            if (!(dmg >= 1)) {
                return { fail: true, msg: '复发：同归于尽反噬扣血 ' + dmg + ' < 1（配置 max(1, …) 下限丢失）' };
            }
            var casterCamp = f.data.camp;
            var allyNames = namesOf((ctx && ctx.snapshot) ? ctx.snapshot.ally : beforeA);
            var enemyNames = namesOf((ctx && ctx.snapshot) ? ctx.snapshot.enemy : beforeE);
            var same = (casterCamp === CAMP_TYPES.ALLY) ? allyNames : enemyNames;
            var foe = (casterCamp === CAMP_TYPES.ALLY) ? enemyNames : allyNames;
            if (same[victimName] && !foe[victimName]) {
                return { fail: true, msg: '复发：同归于尽反噬打到己方 ' + victimName + '（阵营过滤写反）' };
            }
            var M = latestAttackerMaxHp(facts, i3, victimName);
            if (M != null && M > 0) {
                var want = Math.max(1, Math.round(M * ratio));
                if (Math.abs(dmg - want) > 1) {
                    return { fail: true, msg: '复发：同归于尽反噬数值不符 — 扣血 ' + dmg + ' ≠ round(' + victimName + ' maxHp ' + M + ' × ' + ratio + ')=' + want };
                }
            }
        }
        if (finalDead && announceCount === 0) {
            return { fail: true, msg: '复发：唐文亮本场阵亡（终局快照 alive=false），但没有一条「同归于尽」播报（阵亡反噬钩子断链）' };
        }
        if (announceCount === 0 || hitCount === 0) return 'skip';
        return { fail: false };
    }
};
