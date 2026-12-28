export const VER = 'tests/health-rules/9025-xinhun-kuaile.js V6.1.25';
import { entryTexts } from '../9003health-utils.js';
import { getGameData } from '../../core/201-config-5v5.js';
const XINHUN_DEDUCT = 1;   // hpDeduct（mechanics 真值，单一来源）
function hpIsCap(pools, hpAfter) {
    if (typeof hpAfter !== 'number') return false;
    for (var i = 0; i < pools.length; i++) {
        var arr = pools[i] || [];
        for (var k = 0; k < arr.length; k++) {
            if (arr[k] && typeof arr[k].maxHp === 'number' && Math.floor(arr[k].maxHp) === hpAfter) return true;
        }
    }
    return false;
}
export const rule91 = {
    group: '精英技能回归',
    name: '宋青书新婚快乐链路(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var gd = getGameData();
        var xinHunMech = gd && gd.characters && gd.characters['宋青书'] && Array.isArray(gd.characters['宋青书'].mechanics)
            ? gd.characters['宋青书'].mechanics.find(function(m){ return m && m.type === 'xinHun'; }) : null;
        var heal0 = xinHunMech && Array.isArray(xinHunMech.healLevels) ? xinHunMech.healLevels[0] : null;
        var XINHUN_PCT = (heal0 != null) ? Math.round(heal0 * 100) : 20; // 兜底 20，与 content/001-game-data.json 当前值一致
        var xinhun = [];     // 新婚条目：{ deduct, pct, stack }
        var xingfen = [];    // 性奋代价：{ penalty }
        var kuaiLe = [];     // 快乐回血：{ layers, heal, hpBefore, hpAfter }
        for (var i = 0; i < log.length; i++) {
            var texts = entryTexts(log[i]);
            for (var t = 0; t < texts.length; t++) {
                var s = texts[t];
                if (s.indexOf('💒 新婚') !== -1) {
                    var dm = s.match(/被扣除(\d+)点血量/);
                    var pm = s.match(/叠加一层快乐\((\d+)%\)/);
                    var sm = s.match(/当前快乐层数：(\d+)/);
                    xinhun.push({
                        deduct: dm ? parseInt(dm[1], 10) : null,
                        pct: pm ? parseInt(pm[1], 10) : null,
                        stack: sm ? parseInt(sm[1], 10) : null
                    });
                    break;
                }
                if (s.indexOf('💗 性奋代价') !== -1) {
                    var xm = s.match(/（-(\d+)）/);
                    var mm = s.match(/血量上限\s*(\d+(?:\.\d+)?)\s*→\s*(\d+(?:\.\d+)?)/);
                    if (xm) xingfen.push({
                        penalty: parseInt(xm[1], 10),
                        oldMaxHp: mm ? parseFloat(mm[1]) : null,
                        newMaxHp: mm ? parseFloat(mm[2]) : null
                    });
                    break;
                }
                if (s.indexOf('💚 快乐回血') !== -1) {
                    var hm = s.match(/回复(\d+)点生命/);
                    var lm = s.match(/（(\d+)层触发）/);
                    var bm = s.match(/血量\s*(\d+)\s*→\s*(\d+)/);
                    kuaiLe.push({
                        heal: hm ? parseInt(hm[1], 10) : null,
                        layers: lm ? parseInt(lm[1], 10) : null,
                        hpBefore: bm ? parseInt(bm[1], 10) : null,
                        hpAfter: bm ? parseInt(bm[2], 10) : null
                    });
                    break;
                }
            }
        }
        if (xinhun.length === 0) return 'skip'; // 本场无新婚（随机精英未同场）
        for (var k = 0; k < xinhun.length; k++) {
            var x = xinhun[k];
            if (x.deduct !== null && x.deduct !== XINHUN_DEDUCT) {
                return { fail: true, msg: '复发：新婚扣血' + x.deduct + '点，与当前版本 hpDeduct=' + XINHUN_DEDUCT + ' 不符（宋青书 mechanics type=xinHun 的真值漂移）' };
            }
            if (x.pct !== null && x.pct !== XINHUN_PCT) {
                return { fail: true, msg: '复发：新婚叠加快乐' + x.pct + '%，与当前版本 healLevels[0]=' + XINHUN_PCT + '% 不符（新层错用衰减值或序列首元素被改）' };
            }
        }
        for (var q = 0; q < kuaiLe.length; q++) {
            var kl = kuaiLe[q];
            if (kl.layers !== null && kl.layers > xinhun.length) {
                return { fail: true, msg: '复发：快乐回血按' + kl.layers + '层结算，但全场新婚仅叠加' + xinhun.length + '次（叠层被重复计算，回血虚高）' };
            }
            if (kl.heal !== null && kl.hpBefore !== null && kl.hpAfter !== null) {
                var diff = kl.hpAfter - kl.hpBefore;
                var exact = (diff === kl.heal || diff === kl.heal - 1);
                var pools2 = [afterA || [], afterE || [], beforeA || [], beforeE || []];
                if (!exact && !hpIsCap(pools2, kl.hpAfter)) {
                    return { fail: true, msg: '复发：快乐回血与血量脱节：' + kl.heal + '点，但血量' + kl.hpBefore + '→'
                        + kl.hpAfter + ' 既非 +' + kl.heal + ' 也非回满截断（治疗量与实际血量脱节）' };
                }
            }
        }
        for (var z = 0; z < xingfen.length; z++) {
            var xf = xingfen[z];
            if (xf.oldMaxHp == null || xf.newMaxHp == null || !xf.penalty) continue;
            if (xf.newMaxHp <= 1) continue;
            var delta = xf.oldMaxHp - xf.newMaxHp;   // 实际上限减少量（正数）
            if (Math.abs(delta - xf.penalty) > 1) {
                return { fail: true, msg: '复发：性奋代价声明扣 ' + xf.penalty + '，但血量上限 ' + xf.oldMaxHp
                    + ' → ' + xf.newMaxHp + '（实际只变了 ' + delta + '，声明与实际脱节）' };
            }
        }
        var song = null;
        var pools = [afterA || [], afterE || [], beforeA || [], beforeE || []];
        var songUids = {};
        for (var p = 0; p < pools.length; p++) {
            var arr = pools[p] || [];
            for (var u = 0; u < arr.length; u++) {
                var un = arr[u];
                if (un && (un.isSongQingshu || un.name === '宋青书')) {
                    if (!song) song = un;
                    if (un.uid != null) songUids[un.uid] = 1;
                }
            }
        }
        var songCount = 0; for (var su in songUids) songCount++;
        var cloneAmbiguous = songCount > 1;
        var lastNew = xingfen.length ? xingfen[xingfen.length - 1].newMaxHp : null;
        var floorHit = (lastNew != null && lastNew <= 1);
        if (!song || (typeof song.maxHp === 'number' ? song.maxHp : 99) > 2) {
            var expectXf = Math.max(xinhun.length - 1, 0);
            if (!cloneAmbiguous && !floorHit && xingfen.length < expectXf) {
                return { fail: true, msg: '复发：性奋惩罚漏扣：新婚' + xinhun.length + '次但性奋代价仅' + xingfen.length + '次（首攻免扣后期望 ' + expectXf + ' 次；性奋惩罚漏扣，V5.x 同类问题复发）' };
            }
            if (!cloneAmbiguous && xingfen.length > expectXf) {
                return { fail: true, msg: '复发：性奋代价疑重复扣：' + xingfen.length + '次 > 新婚' + xinhun.length + '次（首攻免扣后期望 ' + expectXf + ' 次；疑重复扣）' };
            }
            if (!cloneAmbiguous) {
                for (var f = 1; f < xingfen.length; f++) {
                    var step = xingfen[f].penalty - xingfen[f - 1].penalty;
                    if (step !== 1) {
                        return { fail: true, msg: '复发：性奋代价步长异常，第' + f + '次 ' + xingfen[f - 1].penalty + ' → 第' + (f + 1) + '次 ' + xingfen[f].penalty + '（应每次 +1 递增）' };
                    }
                }
            }
        }
        return { fail: false };
    }
};
