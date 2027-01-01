export const VER = 'tests/health-rules/9081-cross-group-hp-trajectory.js V1.0.8';
import { plain } from '../9003health-utils.js';
var HEAL_TEXT = /回血|回春|复活|回复|吸血|吸取|治疗|生生不息/;
var EXTRA_DMG_TEXT = /融会贯通额外|伤害加深/;
var REBOUND_TEXT = /反弹|反伤|反震/;
var NOISE = 1;
export const rule230 = {
    group: '战报与渲染一致性',
    name: '同回合相邻同目标血量链连续性',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var tol = NOISE;
        var shrinkNames = [];  // V1.0.7：refreshMaxHp 降上限会按比例静默缩当前血（如鹰王威压 血上限−8.75，当前血 161→155）；
                                //   该变化只有 skillAnnounce 飘字（line:false）无战报行，需按受影响单位清基线，不当作断点
        var fs = facts || (ctx && ctx.facts) || [];
        for (var fi = 0; fi < fs.length; fi++) {
            var ff = fs[fi];
            if (!ff || ff.factType !== 'skillAnnounce') continue;
            var fd = ff.data || {};
            var ftext = plain(String(fd.note || fd.text || ''));
            if (!/血上限\s*[−\-]|生命上限\s*[−\-]/.test(ftext)) continue;
            var nm = ftext.match(/[！!：:]\s*([^\s，,。·]+)/);
            if (nm && nm[1]) shrinkNames.push(nm[1]);
        }
        var flat = [];
        for (var i = 0; i < (log || []).length; i++) {
            var e0 = log[i];
            if (Array.isArray(e0)) { for (var j = 0; j < e0.length; j++) if (e0[j]) flat.push(e0[j]); }
            else if (e0) flat.push(e0);
        }
        var state = {};          // uid -> {before, after}：该单位本回合最近一次命中链
        var lastG = {};          // uid -> 该命中所在的 log 下标
        function clearUnit(uid) { if (uid == null) return; state[uid] = null; lastG[uid] = -1; }
        function clearAll() { state = {}; lastG = {}; }
        var pairs = 0;           // 实际参与判定的相邻对数（不含被清空跳过的）
        var sameSnap = 0, sequential = 0;
        for (var g = 0; g < flat.length; g++) {
            var e = flat[g];
            if (!e) continue;
            if (e.type === 'round-start' || e.type === 'round-end') { clearAll(); continue; }
            if (e.type !== 'attack-group') {
                var tOut = plain(e.text || '');
                if (/均摊|两仪互换|红血|生命上限|血上限|上限\+|寒毒|中毒|毒发|灼烧|反噬|反弹|反伤|反震|断锤三式|屹立不倒/.test(tOut)) clearAll();
                if (e.type === 'stat-change-apply' || e.type === 'statChangeApply') {
                    if (e.field === 'maxHp' && e.unitUid != null) clearUnit(e.unitUid);
                    else clearAll();
                }
                continue;
            }
            if ((e.isRest || e.isEndlessBreath) && e.uidA != null) clearUnit(e.uidA);
            if (e.healAmount > 0 && e.healUnitUid != null) clearUnit(e.healUnitUid);
            var entries = e.entries || [];
            var extraAfter = false;   // 本组存在「链后额外扣血」声明：组末链值不是真值，组后必须清基线
            for (var k0 = 0; k0 < entries.length; k0++) {
                var s0 = entries[k0];
                if (!s0) continue;
                var t0 = plain(s0.text || '');
                if (/断锤三式|屹立不倒/.test(t0)) {
                    // V1.0.8：庄铮断锤三式在组内把血从 17 压到“保留 6 点生命”再挡下本击（rendered 组首快照已是 6，链 6→6）；
                    //   组前血量跳变来自技能自保而非断点，先清目标基线再吃本组链。
                    if (e.uidD != null) clearUnit(e.uidD); else clearAll();
                } else if ((s0.isHealEntry && s0.healAmount > 0)
                    || ((s0.type === 'info' || s0.type === 'detail' || s0.type === 'buff-splash')
                        && (HEAL_TEXT.test(t0) || EXTRA_DMG_TEXT.test(t0) || REBOUND_TEXT.test(t0)))) {
                    if (s0.healUnitUid != null) clearUnit(s0.healUnitUid);
                    else clearAll();
                    if (EXTRA_DMG_TEXT.test(t0)) extraAfter = true;
                }
            }
            for (var k = 0; k < entries.length; k++) {
                var s = entries[k];
                if (!s) continue;
                if (s.isHealEntry && s.healAmount > 0) {
                    if (s.healUnitUid != null) clearUnit(s.healUnitUid);
                    else clearAll();
                    continue;
                }
                if (Array.isArray(s.splashUids)) {
                    for (var si = 0; si < s.splashUids.length; si++) clearUnit(s.splashUids[si]);
                }
                if (s.clawTargetUid != null && s.hpAfter !== undefined) clearUnit(s.clawTargetUid);
                if ((s.type === 'info' || s.type === 'detail' || s.type === 'buff-splash') && HEAL_TEXT.test(plain(s.text))) {
                    if (s.healUnitUid != null) clearUnit(s.healUnitUid);
                    else clearAll();
                }
                if ((s.type === 'info' || s.type === 'detail' || s.type === 'buff-splash') && REBOUND_TEXT.test(plain(s.text))) {
                    clearAll();
                    continue;
                }
                if (s.type !== 'damage-text') continue;
                var chain = plain(s.text).match(/([\d.]+)\s*→\s*([\d.]+)/);
                if (!chain) continue;
                var cb = parseFloat(chain[1]), ca = parseFloat(chain[2]);
                if (!isFinite(cb) || !isFinite(ca)) continue;
                var uid = e.uidD;
                if (uid == null) continue;
                var prev = state[uid];
                if (prev && lastG[uid] !== g - 1) { prev = null; }
                if (prev) {
                    var hitBefore = Math.abs(cb - prev.before) <= tol;
                    var hitAfter = Math.abs(cb - prev.after) <= tol;
                    var curText = plain(s.text || '');
                    if (!hitBefore && !hitAfter && shrinkNames.some(function (n) {
                        return curText.indexOf(n) !== -1 || String(prev.text || '').indexOf(n) !== -1;
                    })) {
                        // 目标在本对相邻击之间被降过血上限（静默等比缩血）：清基线后按新链值继续
                        state[uid] = { before: cb, after: ca, text: curText };
                        lastG[uid] = g;
                        continue;
                    }
                    pairs++;
                    if (!hitBefore && !hitAfter) {
                        return { fail: true, msg: '血量轨迹断点：同回合相邻两击接不上——前击 ' + prev.before + '→' + prev.after + '，本击链前 ' + cb + '→' + ca + '（' + (e.isDodge ? '闪避反击攻方 uid=' + e.uidD : '目标 ' + (e.targetName || e.uidD)) + '；中间血量变化未入账）' };
                    }
                    if (hitBefore) sameSnap++; else sequential++;
                }
                state[uid] = { before: cb, after: ca, text: plain(s.text || '') };
                lastG[uid] = g;
            }
            if (extraAfter) clearAll();
        }
        if (pairs === 0) return 'skip';   // 本场没有可判的相邻对（全是首击或被账目清空）
        return { fail: false, msg: '同回合相邻同目标血量链连续：' + pairs + ' 对（同快照 ' + sameSnap + ' / 顺序 ' + sequential + '）' };
    }
};

// V1.0.7 自检：maxHp 缩减静默等比缩血（鹰王威压 line:false 无战报行）不应误报断点；真断点仍红。
export function selftest() {
    var mkHit = function (uid, txt) {
        return { type: 'attack-group', uidD: uid, targetName: '空见', entries: [{ type: 'damage-text', text: txt }] };
    };
    var log = [
        mkHit('u11', '六大派 空见 161 → 161'),
        mkHit('u11', '六大派 空见 155 → 0')
    ];
    var shrinkFacts = [{ factType: 'skillAnnounce', data: { skillName: '鹰王威压', note: '📉 鹰王威压！空见 攻 −3.5·防 −3.5·血上限 −8.75' } }];
    var ok = 0, total = 4;
    var r1 = rule230.test({}, log, {}, [], {}, [], shrinkFacts);
    if (r1 === 'skip' || (r1 && r1.fail === false)) ok++; else console.log('❌ selftest1 鹰王威压缩血误报:', JSON.stringify(r1));
    var r2 = rule230.test({}, log, {}, [], {}, [], []);
    if (r2 && r2.fail === true) ok++; else console.log('❌ selftest2 无缩血事实真断点应红:', JSON.stringify(r2));
    var log3 = [
        mkHit('u11', '六大派 空见 161 → 161'),
        { type: 'info', text: '🦅 殷天正鹰王威压：空见 攻 −3.5、防 −3.5、血上限 −8.75（永久累积）' },
        mkHit('u11', '六大派 空见 155 → 0')
    ];
    var r3 = rule230.test({}, log3, {}, [], {}, [], []);
    if (!r3 || r3.fail !== true) ok++; else console.log('❌ selftest3 可见血上限行清基线应过:', JSON.stringify(r3));
    var log4 = [
        mkHit('u4', '明教 庄铮 45 → 17'),
        { type: 'attack-group', uidD: 'u4', entries: [
            { type: 'damage-text', text: '六大派 周芷若 造成 0 伤害（原本可造成 48 伤害被吸收），明教 庄铮 6 → 6' },
            { type: 'info', text: '🛡️ 周芷若 的攻击被 庄铮 完全挡下：🔨 断锤三式：庄铮 屹立不倒' }
        ] }
    ];
    var r4 = rule230.test({}, log4, {}, [], {}, [], []);
    if (r4 === 'skip' || (r4 && r4.fail === false)) ok++; else console.log('❌ selftest4 断锤三式自保压血应过:', JSON.stringify(r4));
    console.log((ok === total ? '✅' : '❌') + ' 9081 --selftest ' + ok + '/' + total + ' PASS（鹰王威压缩血清基线 / 真断点仍红 / 可见血上限行清基线 / 断锤三式自保压血清基线）');
    return ok === total;
}
if (process.argv.includes('--selftest')) process.exit(selftest() ? 0 : 1);
