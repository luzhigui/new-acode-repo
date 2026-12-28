export const VER = 'tests/health-rules/9029-carry-bonus.js V6.1.30';
import { plain } from '../9003health-utils.js';
import { CONFIG } from '../../core/201-config-5v5.js';
import { getStat } from '../../core/214-battle-shared.js';
function carryCfg() {
    var c = null;
    try {
        c = (CONFIG.BUFFS && CONFIG.BUFFS.carry) || null;
    } catch (e) { c = null; }
    return {
        atkBonus: (c && typeof c.atkBonus === 'number') ? c.atkBonus : 0.06,
        defBonus: (c && typeof c.defBonus === 'number') ? c.defBonus : 0.06,
        hpBonus: (c && typeof c.hpBonus === 'number') ? c.hpBonus : 0.08,
        deathMultiplier: (c && typeof c.deathMultiplier === 'number') ? c.deathMultiplier : 2,
        ok: !!c
    };
}
function statOf(u, key) {
    if (!u) return null;
    if (key === 'maxHp') {
        var b = (u.state && typeof u.state._baseMaxHp === 'number') ? u.state._baseMaxHp : null;
        if (b != null) return b;
    }
    var v = getStat(u, key);
    return (typeof v === 'number' && isFinite(v)) ? v : null;
}
function poolOf(name, afterA, afterE) {
    var inA = (afterA || []).filter(function (u) { return u && u.name === name; }).length > 0;
    var inE = (afterE || []).filter(function (u) { return u && u.name === name; }).length > 0;
    if (inA && !inE) return afterA || [];
    if (inE && !inA) return afterE || [];
    return (afterA || []).concat(afterE || []);
}
export const rule95 = {
    group: '数值回归',
    name: 'carry五号位队友加成量(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var cfg = carryCfg();
        var curRound = 0;
        var seenThisRound = {};  // 复发信号1：同一回合已应用过 carry 的单位
        var checked = 0;
        var ambiguousNames = 0; // 第 36 轮：同名（召唤物如「雄狮」×3）导致无法归因、跳过重复判据的条数
        for (var i = 0; i < n; i++) {
            var e = log[i];
            if (!e) continue;
            if (e.type === 'round-start') {
                var rm = plain(e.text).match(/第(\d+)回合/);
                if (rm) { curRound = parseInt(rm[1], 10); seenThisRound = {}; }
                continue;
            }
            var list = Array.isArray(e) ? e : [e];
            for (var k = 0; k < list.length; k++) {
                var it = list[k];
                if (!it || typeof it.text !== 'string') continue;
                var t = plain(it.text);
                var m = t.match(/carry：(.+?)\s*获得队友属性加成\s*攻\+(-?\d+(?:\.\d+)?)\s*防\+(-?\d+(?:\.\d+)?)\s*血上限\+(-?\d+(?:\.\d+)?)/);
                if (!m) continue;
                var who = String(m[1]).trim();
                var atk = parseFloat(m[2]), def = parseFloat(m[3]), hp = parseFloat(m[4]);
                checked++;
                var vals = [atk, def, hp];
                for (var v = 0; v < vals.length; v++) {
                    if (!isFinite(vals[v]) || vals[v] < 0 || Math.floor(vals[v]) !== vals[v]) {
                        return { fail: true, msg: '复发：carry加成非整数：第' + curRound + '回合 ' + who + ' 的 carry 加成为 攻+' + atk
                            + ' 防+' + def + ' 血上限+' + hp + '（公式按 floor 逐项累加，结果必须是非负整数）' };
                    }
                }
                if (who.indexOf('小昭') !== -1) {
                    return { fail: true, msg: '复发：carry门控失效：第' + curRound + '回合 ' + who + ' 拿到了 carry 加成（小昭·姊/弟被门控排除，不该受益）' };
                }
                var uid = (it.unitUid != null) ? String(it.unitUid) : null;
                var nameCount = 0;
                var namePool = poolOf(who, afterA, afterE);
                for (var np = 0; np < namePool.length; np++) {
                    if (namePool[np] && namePool[np].name === who) nameCount++;
                }
                if (uid != null) {
                    if (seenThisRound['u:' + uid]) {
                        return { fail: true, msg: '复发：carry重复应用(uid 路径)：第' + curRound + '回合 ' + who + ' 同回合出现 2 条 carry 应用声明（uid=' + uid + ' 同回合被应用两次；重复执行本身是缺陷）' };
                    }
                    seenThisRound['u:' + uid] = true;
                } else {
                    if (nameCount > 1) {
                        ambiguousNames++; // 同名，无法归因到个体，跳过
                    } else if (seenThisRound[who]) {
                        return { fail: true, msg: '复发：carry重复应用(同名唯一路径)：第' + curRound + '回合 ' + who + ' 同回合出现 2 条 carry 应用声明（该名在场唯一，判为同一单位被重复应用；重复执行本身是缺陷）' };
                    }
                    seenThisRound[who] = true;
                }
                var pool = poolOf(who, afterA, afterE);
                var mates = [];
                for (var p = 0; p < pool.length; p++) {
                    var u = pool[p];
                    if (!u) continue;
                    if (nameCount <= 1 && u.name === who) continue;
                    mates.push(u); // 2026-10-12 起拒马也计入队友池（core/14 已去掉 !u.isHorse）——与引擎同源
                }
                if (mates.length > 0) {
                    var minAtk = null, minDef = null, minHp = null;
                    for (var q = 0; q < mates.length; q++) {
                        var a = statOf(mates[q], 'atk'), d = statOf(mates[q], 'def'), h = statOf(mates[q], 'maxHp');
                        if (a != null && (minAtk == null || a < minAtk)) minAtk = a;
                        if (d != null && (minDef == null || d < minDef)) minDef = d;
                        if (h != null && (minHp == null || h < minHp)) minHp = h;
                    }
                    var zeroBits = [];
                    if (minAtk != null && Math.floor(minAtk * cfg.atkBonus) >= 1 && atk === 0) zeroBits.push('攻');
                    if (minDef != null && Math.floor(minDef * cfg.defBonus) >= 1 && def === 0) zeroBits.push('防');
                    if (minHp != null && Math.floor(minHp * cfg.hpBonus) >= 1 && hp === 0) zeroBits.push('血上限');
                    if (zeroBits.length > 0) {
                        return { fail: true, msg: '复发：carry加成静默归零：第' + curRound + '回合 ' + who + ' 的 carry 加成 ' + zeroBits.join('/')
                            + ' 为 0，但最弱队友按配置比例（攻' + cfg.atkBonus + ' 防' + cfg.defBonus + ' 血' + cfg.hpBonus
                            + '）至少应 +1（加成未接上，或血上限分支的 _baseMaxHp 读不到导致静默归零）' };
                    }
                }
            }
        }
        if (checked === 0) return 'skip'; // 本场没选到「你就是carry」团队 Buff
        return { fail: false };
    }
};
