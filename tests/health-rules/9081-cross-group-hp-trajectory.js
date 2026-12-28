export const VER = 'tests/health-rules/9081-cross-group-hp-trajectory.js V1.0.6';
import { plain } from '../9003health-utils.js';
var HEAL_TEXT = /回血|回春|复活|回复|吸血|吸取|治疗|生生不息/;
var EXTRA_DMG_TEXT = /融会贯通额外|伤害加深/;
var REBOUND_TEXT = /反弹|反伤|反震/;
var NOISE = 1;
export const rule230 = {
    group: '战报与渲染一致性',
    name: '同回合相邻同目标血量链连续性',
    test: function(ctx, log) {
        var tol = NOISE;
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
                if (/均摊|两仪互换|红血|生命上限|上限\+|寒毒|中毒|毒发|灼烧|反噬|反弹|反伤|反震/.test(tOut)) clearAll();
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
                if ((s0.isHealEntry && s0.healAmount > 0)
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
                    pairs++;
                    var hitBefore = Math.abs(cb - prev.before) <= tol;
                    var hitAfter = Math.abs(cb - prev.after) <= tol;
                    if (!hitBefore && !hitAfter) {
                        return { fail: true, msg: '血量轨迹断点：同回合相邻两击接不上——前击 ' + prev.before + '→' + prev.after + '，本击链前 ' + cb + '→' + ca + '（' + (e.isDodge ? '闪避反击攻方 uid=' + e.uidD : '目标 ' + (e.targetName || e.uidD)) + '；中间血量变化未入账）' };
                    }
                    if (hitBefore) sameSnap++; else sequential++;
                }
                state[uid] = { before: cb, after: ca };
                lastG[uid] = g;
            }
            if (extraAfter) clearAll();
        }
        if (pairs === 0) return 'skip';   // 本场没有可判的相邻对（全是首击或被账目清空）
        return { fail: false, msg: '同回合相邻同目标血量链连续：' + pairs + ' 对（同快照 ' + sameSnap + ' / 顺序 ' + sequential + '）' };
    }
};
