export const VER = 'tests/health-rules/9134-stage-name-source.js V1.0.2';
import { CONFIG as C, loadGameData } from '../../core/201-config-5v5.js';
import { GlobalStore } from '../../infra/104-global-store.js';
import { getSixSectsWeakElitePools } from '../../modules/330-battle-init.js';
loadGameData().catch(() => { });
const FALLBACK_RE = /^(少林|武当|峨眉|昆仑|崆峒)弟子\d*$/;
function squadNamesOfStage(stage) {
    var out = {};
    var variants = C.ENCOUNTER_VARIANTS[stage];
    var lists = variants && variants.length ? variants.map(function (v) { return v.squad; }) : [C.ENEMY_SQUADS[stage] || []];
    lists.forEach(function (sq) {
        (sq || []).forEach(function (it) {
            if (it && typeof it === 'object' && it.name) out[it.name] = true;
        });
    });
    return out;
}
function squadTiers() {
    var tiers = {};
    Object.keys(C.ENEMY_SQUADS || {}).forEach(function (k) {
        (C.ENEMY_SQUADS[k] || []).forEach(function (it) { if (typeof it === 'number') tiers[it] = true; });
    });
    Object.keys(C.ENCOUNTER_VARIANTS || {}).forEach(function (k) {
        (C.ENCOUNTER_VARIANTS[k] || []).forEach(function (v) {
            ((v && v.squad) || []).forEach(function (it) { if (typeof it === 'number') tiers[it] = true; });
        });
    });
    return tiers;
}
const SQUAD_TIERS = squadTiers();
const TIER_NUMS = Object.keys(SQUAD_TIERS).map(Number);
function getExtraPools() { var p = getSixSectsWeakElitePools(); return [p.M107, p.M104, p.M100].filter(function (x) { return Array.isArray(x); }); }
const FIRST_STAGE = (() => {
    var first = {};
    var pool = C.ELITE_POOL || {};
    Object.keys(pool).forEach(function (k) {
        var st = Number(k);
        (pool[k] || []).forEach(function (e) {
            var n = e && e.name;
            if (!n) return;
            if (first[n] == null || st < first[n]) first[n] = st;
        });
    });
    return first;
})();
export const rule287 = {
    group: '阵容生成回归',
    name: '每关敌方名字来源合法(回归)',
    test: function (ctx, log, beforeA, beforeE) {
        var stage = ctx && ctx.currentStage;
        var E = beforeE || (ctx && ctx.snapshot && ctx.snapshot.enemy) || [];
        if (!E.length) return 'skip';
        // 第1关随机精英关（encounters.randomEliteStages=[1]）：所有具名六大派精英均为合法来源。
        if (Array.isArray(C.RANDOM_ELITE_STAGES) && C.RANDOM_ELITE_STAGES.indexOf(stage) !== -1) return 'skip';
        var poolTier = C.ENEMY_POOL_TIER || {};
        var allowed = squadNamesOfStage(stage);
        var forced = null;
        try { forced = GlobalStore.get('forceWeakElite'); } catch (e) { /* 忽略 */ }
        for (var i = 0; i < E.length; i++) {
            var n = E[i] && E[i].name;
            if (!n || allowed[n]) continue;
            if (forced && n === forced) continue;
            if (FALLBACK_RE.test(n)) continue;
            var pt = poolTier[n];
            if (pt != null && TIER_NUMS.indexOf(pt) !== -1) continue;
            var inExtra = getExtraPools().some(function (p) { return p.indexOf(n) !== -1; });
            if (inExtra) {
                var from = FIRST_STAGE[n];
                if (from == null || stage >= from) continue;   // 不在任何关固定池 → 全关可出；在则须已解锁
            }
            if (stage === 5 && C.XUANMING_EXTRA_M != null && pt === C.XUANMING_EXTRA_M) continue;
            return { fail: true, msg: '复发：第' + stage + '关出现来源不明的敌方「' + n + '」（不在本关阵/普通兵池/已解锁混入池/玄冥补员档）' };
        }
        return { fail: false };
    }
};
