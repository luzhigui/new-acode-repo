export const VER = 'tests/health-rules/9135-enemy-elite-pos.js V1.1.1';
import { CONFIG as C } from '../../core/201-config-5v5.js';
const POS_MAP = C.ENEMY_ELITE_POS_FLAGS_MAP || [];
export const rule288 = {
    group: '阵容生成回归',
    name: '精英站位不跳位·周芷若宋青书底线(回归)',
    test: function (ctx, log, beforeA, beforeE) {
        var stage = ctx && ctx.currentStage;
        var E = beforeE || (ctx && ctx.snapshot && ctx.snapshot.enemy) || [];
        if (!E.length) return 'skip';
        for (var i = 0; i < E.length; i++) {
            var u = E[i];
            if (!u || !u.name) continue;
            if (u.name === '唐文亮') continue;   // 4~9 洗牌特例（L626-641）
            var hit = null;
            for (var k = 0; k < POS_MAP.length; k++) { if (u[POS_MAP[k][0]]) { hit = POS_MAP[k][1]; break; } }
            if (!hit) continue;
            var idx = hit.indexOf(u.pos);
            if (idx === -1) {
                return { fail: true, msg: '复发：站位越界 · 第' + stage + '关「' + u.name + '」站位 ' + u.pos + ' 不在身份优先表 ' + hit.join(',') + ' 内' };
            }
            for (var j = 0; j < idx; j++) {
                var p = hit[j];
                var occupied = E.some(function (o) { return o !== u && o.pos === p; });
                if (!occupied) {
                    return { fail: true, msg: '复发：站位跳位 · 第' + stage + '关「' + u.name + '」跳过优先表空位 ' + p + '（实站 ' + u.pos + '，优先表 ' + hit.join(',') + '）' };
                }
            }
        }
        var zhou = E.find(function (x) { return x && (x.isZhouZhiruo || x.name === '周芷若'); });
        if (zhou && zhou.pos < 2) {
            return { fail: true, msg: '复发：周芷若前排 · 第' + stage + '关周芷若落在 ' + zhou.pos + ' 号位（应 ≥2，1 号位不许当靶子）' };
        }
        var song = E.find(function (x) { return x && (x.isSongQingshu || x.name === '宋青书'); });
        if (song && !zhou && song.pos < 4) {
            return { fail: true, msg: '复发：宋青书前排 · 第' + stage + '关无周芷若时宋青书落在 ' + song.pos + ' 号位（应 ≥4，被前排挤位）' };
        }
        return { fail: false };
    }
};
export const rule299 = {
    group: '阵容生成回归',
    name: '张三丰恒 1 号位(跨关混入同样适用)',
    test: function (ctx, log, beforeA, beforeE) {
        var stage = ctx && ctx.currentStage;
        var E = beforeE || (ctx && ctx.snapshot && ctx.snapshot.enemy) || [];
        if (!E.length) return 'skip';
        var u = E.find(function (x) { return x && (x.isZhangSanFeng || x.name === '张三丰'); });
        if (!u) return { fail: false };
        if (u.pos !== 1) {
            return { fail: true, msg: '复发：张三丰非1号位 · 第' + stage + '关张三丰落在 ' + u.pos + ' 号位（应恒为 1 号位；额外混入后 1 号位锁失效）' };
        }
        return { fail: false };
    }
};
