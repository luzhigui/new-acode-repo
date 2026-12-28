export const VER = 'tests/health-rules/9030-holy-flame-cols-rows.js V6.2.1';
import { plain } from '../9003health-utils.js';
import { FACT_TYPES, BUFF_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG, getSisterHexEnhance } from '../../core/201-config-5v5.js';
function holyCfg() {
    var c = null;
    try {
        c = (CONFIG.BUFFS && CONFIG.BUFFS.holyFlame) || null;
    } catch (e) { c = null; }
    var s = null;
    try { s = getSisterHexEnhance('holyFlame'); } catch (e) { s = null; }
    return {
        atkPct: (c && typeof c.atkBonus === 'number') ? Math.round(c.atkBonus * 100) : null,
        defPct: (c && typeof c.defBonus === 'number') ? Math.round(c.defBonus * 100) : null,
        sisterAtkPct: (s && typeof s.atkBonus === 'number') ? Math.round(s.atkBonus * 100) : null,
        sisterDefPct: (s && typeof s.defBonus === 'number') ? Math.round(s.defBonus * 100) : null
    };
}
function sisterUidSet(beforeA, beforeE, afterA, afterE) {
    var set = [];
    var rosters = [beforeA, beforeE, afterA, afterE];
    for (var r = 0; r < rosters.length; r++) {
        var arr = rosters[r];
        if (!arr || !arr.length) continue;
        for (var i = 0; i < arr.length; i++) {
            var u = arr[i];
            if (u && u.isXiaoZhaoSister && u.uid != null && set.indexOf(u.uid) === -1) set.push(u.uid);
        }
    }
    return set;
}
function parseNums(seg) {
    var t = String(seg || '');
    if (t === '无' || t === '') return [];
    var m = t.match(/第([\d、]+)[行列]/);
    if (!m) return null;
    var parts = m[1].split('、');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
        var v = parseInt(parts[i], 10);
        if (!isFinite(v)) return null;
        out.push(v);
    }
    return out;
}
function checkSeq(nums, label, round) {
    for (var i = 0; i < nums.length; i++) {
        if (nums[i] < 1 || nums[i] > 3) {
            return '复发：第' + round + '回合 圣火令' + label + '出现第' + nums[i] + '行/列（站位是 3×3，合法值只有 1~3，'
                + '多半是 rng.nextInt 边界被写反，命中不到任何单位 → 加成静默失效）';
        }
    }
    var seen = {};
    for (var j = 0; j < nums.length; j++) {
        if (seen[nums[j]]) {
            return '复发：第' + round + '回合 圣火令' + label + '重复出现第' + nums[j] + '行/列（去重守卫 !includes 失效：'
                + '文案显示多个，实际只加成 1 个 → 受益范围静默缩水）';
        }
        seen[nums[j]] = true;
    }
    for (var k = 1; k < nums.length; k++) {
        if (nums[k] < nums[k - 1]) {
            return '复发：第' + round + '回合 圣火令' + label + '顺序为 ' + nums.join('、') + '（引擎重掷后 sort() 升序，'
                + '乱序说明排序被删，展示口径与引擎口径脱钩）';
        }
    }
    return null;
}
export const rule96 = {
    group: '数值回归',
    name: '圣火令行列选取(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        var cfg = holyCfg();
        var curRound = 0;
        var perRound = 0;    // 判据6：同回合摘要条数
        var checked = 0;
        var sisterUids = sisterUidSet(beforeA, beforeE, afterA, afterE);
        var hfFacts = [];
        if (facts && facts.length) {
            for (var fi = 0; fi < facts.length; fi++) {
                var ff = facts[fi];
                if (!ff || ff.factType !== FACT_TYPES.BUFF_SUMMARY || !ff.data || !ff.data.buff) continue;
                if (ff.data.buff.key !== BUFF_TYPES.HOLY_FLAME) continue;
                hfFacts.push(ff.data);
            }
        }
        var hfIdx = 0;
        for (var i = 0; i < n; i++) {
            var e = log[i];
            if (!e) continue;
            var rt = plain(e.text);
            var rm = rt.match(/第(\d+)回合(开始|结束)/);
            if (rm && rm[2] === '开始') { curRound = parseInt(rm[1], 10); perRound = 0; continue; }
            var list = Array.isArray(e) ? e : [e];
            for (var k = 0; k < list.length; k++) {
                var it = list[k];
                if (!it || typeof it.text !== 'string') continue;
                var t = plain(it.text);
                var m = t.match(/圣火令：攻击([^ ]+)\s*\+(\d+)%，防御([^ ]+)\s*\+(\d+)%/);
                if (!m) continue;
                var cols = parseNums(m[1]);
                var rows = parseNums(m[3]);
                if (cols === null || rows === null) continue; // 文案形态变了 → 跳过，不硬报
                checked++;
                perRound++;
                if (perRound >= 3) {
                    return { fail: true, msg: '复发：圣火令摘要重复登记：第' + curRound + '回合出现 ' + perRound
                        + ' 条圣火令摘要（同一回合只需登记一次，重复登记会让加成叠两次）' };
                }
                if (cols.length === 0 && rows.length === 0) {
                    return { fail: true, msg: '复发：圣火令cols/rows守卫失效：第' + curRound + '回合 圣火令摘要的攻击列与防御行均为空'
                        + '（render/30 的 cols/rows 守卫失效 → 无人受益却显示 +30% 加成）' };
                }
                var bad = checkSeq(cols, '攻击列', curRound) || checkSeq(rows, '防御行', curRound);
                if (bad) return { fail: true, msg: '复发：圣火令行列异常：' + bad };
                var campData = (hfIdx < hfFacts.length) ? hfFacts[hfIdx] : null;
                hfIdx++;
                var verLabel, expAtk, expDef;
                if (campData) {
                    var allyUids = campData.allyTeamUids || [];
                    var hasSister = false;
                    for (var su = 0; su < sisterUids.length; su++) {
                        if (allyUids.indexOf(sisterUids[su]) !== -1) { hasSister = true; break; }
                    }
                    verLabel = hasSister ? '002 sister.holyFlame（姊版）' : 'CONFIG.BUFFS.holyFlame（普通版）';
                    expAtk = hasSister ? cfg.sisterAtkPct : cfg.atkPct;
                    expDef = hasSister ? cfg.sisterDefPct : cfg.defPct;
                } else {
                    verLabel = '普通版/姊版任一（缺 BUFF_SUMMARY fact，无法判定阵营）';
                    expAtk = null;
                    expDef = null;
                }
                var gotAtk = parseInt(m[2], 10);
                var gotDef = parseInt(m[4], 10);
                var atkOk = true, defOk = true;
                if (campData) {
                    if (expAtk != null && gotAtk !== expAtk) atkOk = false;
                    if (expDef != null && gotDef !== expDef) defOk = false;
                } else {
                    var atkCands = [];
                    if (cfg.atkPct != null) atkCands.push(cfg.atkPct);
                    if (cfg.sisterAtkPct != null) atkCands.push(cfg.sisterAtkPct);
                    var defCands = [];
                    if (cfg.defPct != null) defCands.push(cfg.defPct);
                    if (cfg.sisterDefPct != null) defCands.push(cfg.sisterDefPct);
                    if (atkCands.length && atkCands.indexOf(gotAtk) === -1) atkOk = false;
                    if (defCands.length && defCands.indexOf(gotDef) === -1) defOk = false;
                }
                if (!atkOk) {
                    return { fail: true, msg: '复发：圣火令攻击加成百分比不符：第' + curRound + '回合 圣火令攻击加成文案 +' + m[2]
                        + '% 与 ' + verLabel + '（' + expAtk + '%）不符（渲染被写死或配置未收口）' };
                }
                if (!defOk) {
                    return { fail: true, msg: '复发：圣火令防御加成百分比不符：第' + curRound + '回合 圣火令防御加成文案 +' + m[4]
                        + '% 与 ' + verLabel + '（' + expDef + '%）不符（渲染被写死或配置未收口）' };
                }
            }
        }
        if (checked === 0) return 'skip'; // 本场没选到「圣火令」团队 Buff
        return { fail: false };
    }
};
