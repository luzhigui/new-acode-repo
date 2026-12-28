export const VER = 'tests/health-rules/9027-double-strike.js V6.1.21';
import { plain } from '../9003health-utils.js';
const PROB_PCT = 80;
function attackerNameOf(entry) {
    var ents = entry && entry.entries;
    if (!ents) return null;
    for (var i = 0; i < ents.length; i++) {
        var t = ents[i] && ents[i].text ? String(ents[i].text) : '';
        var m = t.match(/>(?:明教|六大派)\s*([^<]+)<\/span>\s*\(攻/);
        if (m) return String(m[1]).trim();
    }
    return null;
}
function inferNextAttacker(log, i) {
    for (var j = i + 1; j < log.length; j++) {
        var nx = log[j];
        if (!nx) continue;
        if (nx.type === 'attack-group') return attackerNameOf(nx);
        if (nx.type === 'round-start' || nx.type === 'round-end') break;
    }
    return null;
}
function declaredNameOf(text) {
    var m = plain(text).match(/概率连击：(.+?)\s*(\d+)%概率/);
    if (!m) return null;
    var parts = String(m[1]).split('、');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
        var n = parts[i].trim();
        if (n) out.push(n);
    }
    return out.length ? out : null;
}
function failedNameOf(text) {
    var m = plain(text).match(/概率连击触发失败，(.+?)\s*未能再次攻击/);
    return m ? String(m[1]).trim() : null;
}
function sameName(a, b) {
    if (!a || !b) return false;
    return a === b || a.indexOf(b) !== -1 || b.indexOf(a) !== -1;
}
function sameNameAfterRename(a, b, renames) {
    if (sameName(a, b)) return true;
    if (!renames) return false;
    var altA = renames[a] || null;
    if (altA) { for (var i = 0; i < altA.length; i++) { if (sameName(altA[i], b)) return true; } }
    var altB = renames[b] || null;
    if (altB) { for (var j = 0; j < altB.length; j++) { if (sameName(altB[j], a)) return true; } }
    return false;
}
function grownNameOf(text) {
    var m = plain(text).match(/([^\s]+?)成长为([^\s（]+)（\s*(\d+)\s*号位/);
    if (!m) return null;
    return { old: String(m[1]).trim(), now: String(m[2]).trim() };
}
function copyOf(map) {
    var out = {};
    for (var k in map) { if (Object.prototype.hasOwnProperty.call(map, k)) out[k] = map[k].slice(); }
    return out;
}
export const rule93 = {
    group: '技能效果回归',
    name: '概率连击触发越界/重复(回归)',
    test: function(ctx, log) {
        if (!log || !log.length) return 'skip';
        var rounds = [];
        var butterfly = {};
        var cur = { declared: [], fires: [], fails: [], overDeclared: [], renames: copyOf(butterfly) };
        var touched = false;
        for (var i = 0; i < log.length; i++) {
            var e = log[i];
            if (!e) continue;
            if (e.type === 'round-start') {
                if (touched || cur.declared.length || cur.fires.length || cur.fails.length || cur.overDeclared.length) rounds.push(cur);
                cur = { declared: [], fires: [], fails: [], overDeclared: [], renames: copyOf(butterfly) };
                continue;
            }
            var txt = plain(e.text);
            var gr = grownNameOf(e.text);
            if (gr) {
                if (!cur.renames[gr.old]) cur.renames[gr.old] = [];
                if (cur.renames[gr.old].indexOf(gr.now) === -1) cur.renames[gr.old].push(gr.now);
                continue;
            }
            var bt = plain(e.text).match(/化为蝴蝶附身于\s*(.+?)！/);
            if (bt) {
                var hostNm = String(bt[1]).trim();
                var sisNm = (plain(e.text).match(/蝶变：(.+?)\s*化为蝴蝶/) || [])[1];
                if (sisNm && hostNm) {
                    sisNm = String(sisNm).trim();
                    if (!cur.renames[sisNm]) cur.renames[sisNm] = [];
                    if (cur.renames[sisNm].indexOf(hostNm) === -1) cur.renames[sisNm].push(hostNm);
                    if (!butterfly[sisNm]) butterfly[sisNm] = [];
                    if (butterfly[sisNm].indexOf(hostNm) === -1) butterfly[sisNm].push(hostNm);
                }
                continue;
            }
            var bx = plain(e.text).match(/蝶变：(.+?)\s*从\s*(.+?)\s*飞回/) || plain(e.text).match(/宿主已阵亡，(.+?)\s*被迫返回/);
            if (bx) {
                delete butterfly[String(bx[1]).trim()];
                continue;
            }
            if (e.type === 'buff-summary' && txt.indexOf('概率连击：') !== -1) {
                var dns = declaredNameOf(e.text);
                if (dns) {
                    if (dns.length > 2) {
                        cur.overDeclared.push('本回合单侧宣告 ' + dns.length + ' 人[' + dns.join('、') + ']（每侧上限 2，疑似登记面重复挂载）');
                    }
                    for (var di = 0; di < dns.length; di++) cur.declared.push(dns[di]);
                    touched = true;
                }
                continue;
            }
            if (e.isDoubleStrikeBanner === true) {
                var who = (e.doubleStrikeName !== undefined) ? (e.doubleStrikeName || null) : inferNextAttacker(log, i);
                cur.fires.push(who);
                touched = true;
                continue;
            }
            if (txt.indexOf('概率连击触发失败') !== -1) {
                var fn = failedNameOf(e.text);
                cur.fails.push(fn);
                touched = true;
            }
        }
        if (touched || cur.declared.length || cur.fires.length || cur.fails.length || cur.overDeclared.length) rounds.push(cur);
        if (!touched) return 'skip'; // 本场没有连击 Buff 出场
        var problems = [];
        for (var r = 0; r < rounds.length; r++) {
            var rd = rounds[r];
            var named = rd.fires.filter(function(n) { return !!n; });
            for (var od = 0; od < rd.overDeclared.length; od++) problems.push(rd.overDeclared[od]);
            var declCount = {};
            for (var dq = 0; dq < rd.declared.length; dq++) {
                var dn = rd.declared[dq];
                if (dn) declCount[dn] = (declCount[dn] || 0) + 1;
            }
            var seen = [];
            for (var k = 0; k < named.length; k++) {
                if (declCount[named[k]] >= 2) continue;
                var dup = false;
                for (var s = 0; s < seen.length; s++) { if (sameNameAfterRename(seen[s], named[k], rd.renames)) { dup = true; break; } }
                if (dup) {
                    problems.push('同回合' + named[k] + '触发连击' + named.length + '次（额外攻击被重复登记，攻击次数膨胀）');
                } else {
                    seen.push(named[k]);
                }
            }
            if (rd.fires.length > 4) {
                problems.push('同回合连击触发' + rd.fires.length + '次（每侧上限 2 人，合计上限 4）');
            }
            if (rd.declared.length === 0) continue; // 无宣告可比对（Buff 过期残留），跳过信号2/3
            for (var m2 = 0; m2 < named.length; m2++) {
                var ok = false;
                for (var d = 0; d < rd.declared.length; d++) { if (sameNameAfterRename(rd.declared[d], named[m2], rd.renames)) { ok = true; break; } }
                if (!ok) {
                    problems.push('连击越界：本回合宣告[' + rd.declared.join('、') + ']，实际触发者为' + named[m2]);
                }
            }
            for (var f = 0; f < rd.fails.length; f++) {
                var fn2 = rd.fails[f];
                if (!fn2) continue;
                var ok2 = false;
                for (var d2 = 0; d2 < rd.declared.length; d2++) { if (sameNameAfterRename(rd.declared[d2], fn2, rd.renames)) { ok2 = true; break; } }
                if (!ok2) {
                    problems.push('连击失败文案越界：本回合宣告[' + rd.declared.join('、') + ']，失败文案却写' + fn2);
                }
            }
        }
        var OVER_TAG = String.fromCharCode(0x8fde, 0x51fb, 0x8d8a, 0x754c, 0xff1a);        // 连击越界：
        var TEXT_TAG = String.fromCharCode(0x8fde, 0x51fb, 0x5931, 0x8d25, 0x6587, 0x6848, 0x8d8a, 0x754c, 0xff1a); // 连击失败文案越界：
        const pOver = problems.filter(function (x) { return x.indexOf(OVER_TAG) === 0; });
        if (pOver.length) return { fail: true, msg: '复发：概率连击越界（作用到未被宣告的单位）' };
        const pText = problems.filter(function (x) { return x.indexOf(TEXT_TAG) === 0; });
        if (pText.length) return { fail: true, msg: '复发：概率连击失败文案越界' };
        const pDup = problems.filter(function (x) { return x.indexOf('同回合') === 0; });
        if (pDup.length) return { fail: true, msg: '复发：连击同回合重复登记 —— 明细：' + pDup.slice(0, 3).join(' | ') + (pDup.length > 3 ? '（共 ' + pDup.length + ' 条）' : '') };
        return { fail: false };
    }
};
