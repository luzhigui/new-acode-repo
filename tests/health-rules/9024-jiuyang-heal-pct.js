// V6.4.0 | 2027-01-01 看板 #515：① 回复比例真源改读 content 张无忌 mechanics.healMaxHpPct
//   （2026-12 平衡 12%→16% 后硬编码 0.12 造成"比例被调高/落地期望不符"系统性假红）；
//   ② 逐事件归因改读 fact 自带 maxHp/uid（不再按序号把 log 列表与 fact 列表硬配对——
//   log 正则只吃整数血量、小数血量漏配后两表错位，满血溢出转盾被配到别的回血事件）；
//   ③ 满血溢出转盾按同 uid 临近 fact 认定（hpBefore==hpAfter 且触顶 + 缺口≤3 的溢出盾）；
//   ④ 文案 heal 与落地 healActual 对照改成按 (heal,hpBefore,hpAfter) 匹配同一事件；补 --selftest 四牙。
// V6.4.2 | 2027-01-01 续修 #515 全量回放余红（8→1→0）：溢出盾与 heal=0 事件之间常夹 mindControl/rongHuiBonus 等无关 fact
//   （seed6 s1 相距 6、s5 相距 13），原「同 uid 临近≤3」漏配 → 归零事件误红；
//   改一对一贪心配对：≤3 直接认，更远须同 uid 且盾额≈应发 floor(maxHp×pct)（不超上限、不低于 30%，允许减疗打折），
//   且一个盾只能解释一笔 heal=0（防旧盾被重复借用掩盖真漏盾）。
export const VER = 'tests/health-rules/9024-jiuyang-heal-pct.js V6.4.2';
import { entryTextsDeep } from '../9003health-utils.js';
import { getGameData } from '../../core/201-config-5v5.js';

var NINE_YANG_PCT_FALLBACK = 0.16;
var NINE_YANG_PREV_PCT = 0.10;
var NINE_YANG_OLD_PCT = 0.08;

// 比例真源：张无忌 mechanics 里的 healMaxHpPct 块 params.pct（缺失时回落常量）
export function nineYangPctFromContent() {
    try {
        var gd = getGameData();
        var z = gd && gd.characters && gd.characters['张无忌'];
        var mechs = (z && z.mechanics) || [];
        for (var i = 0; i < mechs.length; i++) {
            var blocks = (mechs[i] && mechs[i].blocks) || [];
            for (var j = 0; j < blocks.length; j++) {
                var p = blocks[j] && blocks[j].params;
                if (p && p.kind === 'healMaxHpPct' && typeof p.pct === 'number' && p.pct > 0) return p.pct;
            }
        }
    } catch (e) { /* 配置未载入时回落常量，不让规则因环境炸掉 */ }
    return null;
}

export function overflowShieldFacts(facts) {
    var out = [];
    if (!Array.isArray(facts)) return out;
    for (var i = 0; i < facts.length; i++) {
        var f = facts[i], d = f && f.data;
        if (!d) continue;
        var txt = String(d.note || '') + ' ' + String(d.skillName || '') + ' ' + String(d.text || '');
        if (txt.indexOf('九阳') === -1) continue;
        var m = txt.match(/溢出转盾\s*\+(\d+(?:\.\d+)?)/);
        if (!m) continue;
        var amt = parseFloat(m[1]);
        if (!(amt > 0)) continue;
        out.push({ fidx: i, uid: d.unitUid || null, amount: amt });
    }
    return out;
}

// 满血溢出转盾（按单事件 fact 归因，一对一消耗）：真落 0 且血线基本没动（显示取整容差 1.5：准满血实落 0.55 会 173→174）、
//   位于上限附近、同 uid 有未配对的溢出盾（≤3 直接认；更远须盾额≈应发 floor(maxHp×pct)：不超上限、不低于 30%，允许减疗打折）。
//   返回配对到的盾下标（已消耗由调用方记入 used），未配对返回 -1。
function matchOverflowShieldF(f, shields, pct, used) {
    if (!f || typeof f.heal !== 'number') return -1;
    if (f.heal !== 0) return -1;
    if (typeof f.hpBefore === 'number' && typeof f.hpAfter === 'number' && Math.abs(f.hpBefore - f.hpAfter) > 1.5) return -1;
    if (!(f.maxHp > 0)) return -1;
    if (!(f.hpAfter >= f.maxHp - 2)) return -1;
    var expectNom = (pct > 0) ? Math.floor(f.maxHp * pct) : 0;
    var best = -1, bestDist = Infinity;
    for (var i = 0; i < shields.length; i++) {
        if (used && used[i]) continue;
        var s = shields[i];
        if (f.uid && s.uid && f.uid !== s.uid) continue;
        var dist = Math.abs(s.fidx - f.fidx);
        var ok = (dist <= 3);
        // 无关 fact 夹在溢出盾与回血事件之间（幻惑/荣毁等，seed6 s5 相距 13 条）：须盾额与应发额量级相符
        if (!ok && expectNom > 0 && s.amount <= expectNom + 2 && s.amount >= Math.max(1, Math.floor(expectNom * 0.3))) ok = true;
        if (ok && dist < bestDist) { best = i; bestDist = dist; }
    }
    return best;
}

export function factHealValues(facts) {
    var out = [];
    if (!Array.isArray(facts)) return out;
    for (var i = 0; i < facts.length; i++) {
        var f = facts[i];
        var d = f && f.data;
        if (!d || typeof d.label !== 'string' || d.label.indexOf('九阳神功回复') === -1) continue;
        if (typeof d.heal !== 'number') continue;
        out.push({
            fidx: i,
            uid: d.unitUid || null,
            heal: d.heal,
            actual: (typeof d.healActual === 'number' && d.healActual > 0) ? d.healActual : d.heal,
            mods: Array.isArray(d.healMods) ? d.healMods : null,
            hpBefore: d.hpBefore,
            hpAfter: d.hpAfter,
            maxHp: (typeof d.maxHp === 'number' && d.maxHp > 0) ? d.maxHp : null
        });
    }
    return out;
}

function textHealValues(log) {
    var out = [];
    for (var i = 0; i < log.length; i++) {
        var texts = entryTextsDeep(log[i]);
        for (var tk = 0; tk < texts.length; tk++) {
            var t = String(texts[tk]);
            var m = t.match(/九阳神功回复\+(\d+(?:\.\d+)?)，(\d+(?:\.\d+)?)→(\d+(?:\.\d+)?)/);
            if (!m) continue;
            out.push({ idx: i, heal: parseFloat(m[1]), hpBefore: parseFloat(m[2]), hpAfter: parseFloat(m[3]) });
        }
    }
    return out;
}

export const rule90 = {
    group: '数值回归',
    name: '张无忌九阳神功回复量(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';
        if (!Array.isArray(facts) && ctx && Array.isArray(ctx.facts)) facts = ctx.facts;
        var factHeals = factHealValues(facts);
        var shields = overflowShieldFacts(facts);
        var textHeals = textHealValues(log);
        if (factHeals.length === 0 && textHeals.length === 0) return 'skip'; // 本场没触发九阳（张无忌未上场/未造成伤害）
        var pct = nineYangPctFromContent();
        if (!(pct > 0)) pct = NINE_YANG_PCT_FALLBACK;
        var softSlack = 2;   // 显示取整 + 单条 heal 取整的工程容差
        var lineGap = null;
        var usedShields = new Array(shields.length).fill(false);
        for (var j = 0; j < factHeals.length; j++) {
            var f = factHeals[j];
            var landed = (typeof f.actual === 'number') ? f.actual : f.heal;
            if (!(f.heal > 0) || !(landed > 0)) {
                var si = matchOverflowShieldF(f, shields, pct, usedShields);
                if (si < 0) {
                    return { fail: true, msg: '复发：九阳神功回复量为' + f.heal + '（应 >0，出现非正回复说明 healMaxHpPct 结算异常或满血溢出未转盾）' };
                }
                usedShields[si] = true;
                continue; // 满血溢出转盾：比例不适用
            }
            if (!(f.maxHp > 0)) continue;
            var raw = Math.floor(f.maxHp * pct);
            if (raw <= 0) continue;
            if (landed > raw + softSlack) {
                var ratioUp = landed / raw;
                var looksRaised = (Math.abs(ratioUp - 1.25) <= 0.06) || (Math.abs(ratioUp - 1.5) <= 0.08) || (Math.abs(ratioUp - 1.2) <= 0.05);
                if (looksRaised) {
                    return { fail: true, msg: '复发：九阳神功回复与落地期望不符：' + landed + '≠落地期望' + raw + '（当时血上限' + Math.round(f.maxHp) + '×' + Math.round(pct * 100) + '%=' + raw + '，比例疑似被调高）' };
                }
                continue;
            }
            var hasMods = !!(f.mods && f.mods.length > 0);
            var hitCeil = false;
            if (typeof f.hpAfter === 'number') {
                if (Math.abs(f.hpAfter - f.maxHp) <= 2) hitCeil = true;
                if (f.hpAfter > f.maxHp + 2) hitCeil = true;
            }
            var prevExpect = Math.floor(f.maxHp * NINE_YANG_PREV_PCT);
            var oldExpect = Math.floor(f.maxHp * NINE_YANG_OLD_PCT);
            var roundedLanded = Math.round(landed);
            var isPrev = (roundedLanded === prevExpect && prevExpect !== raw && prevExpect !== 0);
            var isOld = (roundedLanded === oldExpect && oldExpect !== raw && oldExpect !== 0);
            if ((isPrev || isOld) && (raw - landed) > softSlack && !hasMods && !hitCeil) {
                var pctTxt = isPrev ? '×10%' : '×8%';
                return { fail: true, msg: '复发：九阳神功回复疑似被回退：' + landed + '=floor(血上限' + Math.round(f.maxHp) + pctTxt + ')，疑似提高的 ' + Math.round(pct * 100) + '% 被回退（落地应为 ' + raw + '）' };
            }
        }
        // 文案 heal 与落地 healActual 对照：按 (heal,hpBefore,hpAfter) 找同一事件逐个比
        if (textHeals.length && factHeals.length) {
            for (var ti = 0; ti < textHeals.length; ti++) {
                var th = textHeals[ti];
                var match = null;
                for (var fi = 0; fi < factHeals.length; fi++) {
                    var ff = factHeals[fi];
                    if (typeof ff.hpBefore !== 'number' || typeof ff.hpAfter !== 'number') continue;
                    if (Math.abs(ff.heal - th.heal) > 0.51) continue;
                    if (Math.abs(ff.hpBefore - th.hpBefore) > 1.6) continue;
                    if (Math.abs(ff.hpAfter - th.hpAfter) > 1.6) continue;
                    match = ff;
                    break;
                }
                if (!match) continue;
                var actual = (typeof match.actual === 'number') ? match.actual : match.heal;
                if (Math.abs(th.heal - actual) > 2) {
                    lineGap = { heal: th.heal, actual: actual, hpB: th.hpBefore, hpA: th.hpAfter };
                    break;
                }
            }
        }
        if (lineGap) {
            return { fail: true, msg: '复发：九阳神功回复+' + Math.round(lineGap.heal * 10) / 10 + ' 与血线 ' + lineGap.hpB + '→' + lineGap.hpA + ' 不一致（文案 heal 与落地 healActual=' + Math.round(lineGap.actual * 10) / 10 + ' 分叉，回血没写进血量）' };
        }
        return { fail: false };
    }
};

export function selftest() {
    const bad = [];
    const DUMMY_LOG = [{ text: '—' }];
    const mkHealFact = (o) => ({
        factType: 'heal',
        data: Object.assign({ label: '九阳神功回复', unitUid: 'u1', heal: 20, healActual: 20, hpBefore: 100, hpAfter: 120, maxHp: 125 }, o || {})
    });
    const mkShield = (uid, amt) => ({ factType: 'skillAnnounce', data: { unitName: '张无忌', unitUid: uid, skillName: '九阳神功', note: '☀️ 九阳神功：溢出转盾 +' + amt, line: true } });
    // ① 满血溢出转盾正样本：前一笔正常 16% 回血 + 后一笔 heal=0 触顶（同 uid 临近溢出盾）→ 不判红
    {
        const facts = [
            mkHealFact({ heal: 22, healActual: 22, hpBefore: 81, hpAfter: 103, maxHp: 143 }),
            mkHealFact({ heal: 0, healActual: 0, hpBefore: 193, hpAfter: 193, maxHp: 193.37 }),
            mkShield('u1', 10)
        ];
        const r = rule90.test({}, DUMMY_LOG, [], [], [], [], facts);
        if (!r || r.fail !== false) bad.push('①满血溢出转盾被误判回复量为0 → 假红：' + JSON.stringify(r));
    }
    // ①b 准满血溢出：实落 0.55 显示取整后 hpBefore 173→hpAfter 174、heal=0，但同 uid 临近有溢出盾 → 不判红
    {
        const facts = [
            mkHealFact({ heal: 0, healActual: 0, hpBefore: 173, hpAfter: 174, maxHp: 173.55 }),
            mkShield('u1', 27)
        ];
        const r = rule90.test({}, DUMMY_LOG, [], [], [], [], facts);
        if (!r || r.fail !== false) bad.push('①b准满血溢出（显示取整差1）被误判 → 假红：' + JSON.stringify(r));
    }
    // ② 真缺陷负样本：回复量 0 且非满血（无溢出盾）→ 必红
    {
        const facts = [mkHealFact({ heal: 0, healActual: 0, hpBefore: 100, hpAfter: 100, maxHp: 125 })];
        const r = rule90.test({}, DUMMY_LOG, [], [], [], [], facts);
        if (!r || r.fail !== true || !String(r.msg).includes('回复量为0')) bad.push('②非满血零回复未判红 → 判据放松');
    }
    // ③ 比例真源正样本：maxHp 125×16%=20 → 落地 20 合法（若还按旧 12% 会 20 > 15+2 误报"比例被调高"）
    {
        const facts = [mkHealFact({})];
        const r = rule90.test({}, DUMMY_LOG, [], [], [], [], facts);
        if (!r || r.fail !== false) bad.push('③16% 真源下的合法回血被误判 → 假红：' + JSON.stringify(r));
    }
    // ④ 超上限负样本：maxHp 125 却回 30（30/20=1.5，疑似比例调高）→ 必红
    {
        const facts = [mkHealFact({ heal: 30, healActual: 30, hpBefore: 80, hpAfter: 110 })];
        const r = rule90.test({}, DUMMY_LOG, [], [], [], [], facts);
        if (!r || r.fail !== true || !String(r.msg).includes('落地期望')) bad.push('④超比例回血未判红 → 判据放松');
    }
    // ⑤ 相隔 6 条无关 fact（幻惑/荣毁等）的同 uid 溢出盾，盾额=floor(125×16%)=20 → 不判红
    {
        const facts = [
            mkHealFact({ heal: 0, healActual: 0, hpBefore: 125, hpAfter: 125, maxHp: 125 }),
            { factType: 'mindControlBanner', data: { unitName: '空见' } },
            { factType: 'mindControlSwap', data: { unitName: '空见' } },
            { factType: 'mindControlBanner', data: { unitName: '空见' } },
            { factType: 'rongHuiBonus', data: { unitName: '张无忌' } },
            { factType: 'warriorExecute', data: { unitName: '张无忌' } },
            mkShield('u1', 20)
        ];
        const r = rule90.test({}, DUMMY_LOG, [], [], [], [], facts);
        if (!r || r.fail !== false) bad.push('⑤远距同 uid 溢出盾（盾额=应发额）被误判 → 假红：' + JSON.stringify(r));
    }
    // ⑥ 相隔 6 条但盾额与应发 floor(125×16%)=20 量级不符（仅 +1）→ 必红（防放宽掩盖真漏盾）
    {
        const facts = [
            mkHealFact({ heal: 0, healActual: 0, hpBefore: 125, hpAfter: 125, maxHp: 125 }),
            { factType: 'mindControlBanner', data: {} },
            { factType: 'mindControlSwap', data: {} },
            { factType: 'mindControlBanner', data: {} },
            { factType: 'rongHuiBonus', data: {} },
            { factType: 'warriorExecute', data: {} },
            mkShield('u1', 1)
        ];
        const r = rule90.test({}, DUMMY_LOG, [], [], [], [], facts);
        if (!r || r.fail !== true) bad.push('⑥远距盾额不符（+1≠应发20）未判红 → 判据放松');
    }
    // ⑦ 一对一约束：两笔 heal=0 只有一块溢出盾 → 第二笔必红（防一个旧盾被重复借用来掩盖真漏盾）
    {
        const facts = [
            mkHealFact({ heal: 0, healActual: 0, hpBefore: 125, hpAfter: 125, maxHp: 125 }),
            mkHealFact({ heal: 0, healActual: 0, hpBefore: 125, hpAfter: 125, maxHp: 125 }),
            mkShield('u1', 20)
        ];
        const r = rule90.test({}, DUMMY_LOG, [], [], [], [], facts);
        if (!r || r.fail !== true) bad.push('⑦两块 heal=0 共用一盾未判红 → 防掩盖失效');
    }
    if (bad.length) { console.log('❌ 9024 --selftest：' + bad.join('；')); process.exit(1); }
    console.log('✅ 9024 --selftest 8/8 PASS（满血溢出转盾 / 准满血取整溢出 / 非满血零回复判红 / 16%真源合法 / 超比例判红 / 远距同额溢出盾合法 / 远距盾额不符判红 / 一盾只认一笔）');
    process.exit(0);
}

if (process.argv.includes('--selftest')) selftest();
