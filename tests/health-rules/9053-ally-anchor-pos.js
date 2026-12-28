export const VER = 'tests/health-rules/9053-ally-anchor-pos.js V1.0.0';
import { CONFIG as C } from '../../core/201-config-5v5.js';
const ANCHORS = [
    { flag: 'isZhang', name: '张无忌', pos: 5, label: '张无忌' },
    { flag: 'isWei', name: '韦一笑', pos: 6, label: '韦一笑' },
    { flag: 'isXieXun', name: '金毛狮王谢逊', pos: 7, label: '谢逊' },
    { flag: 'isHanLiSa', name: '寒离飒', pos: 2, label: '寒离飒' }
];
function has(unit, flag, name) {
    return !!(unit && (unit[flag] || unit.name === name));
}
export const rule176 = {
    group: '阵容生成回归',
    name: '明教固定站位锚点(回归)',
    test: function (ctx, log, beforeA) {
        var stage = ctx && ctx.currentStage;
        var A = beforeA || (ctx && ctx.snapshot && ctx.snapshot.ally) || [];
        if (!A.length) return 'skip';
        for (var i = 0; i < ANCHORS.length; i++) {
            var a = ANCHORS[i];
            var unit = A.find(function (u) { return has(u, a.flag, a.name); });
            if (!unit) continue;
            if (unit.pos !== a.pos) {
                return { fail: true, msg: '复发：固定站位锚点被顶走 — 第' + stage + '关' + a.label + '开场不在 ' + a.pos + ' 号位（实 ' + unit.pos + '，固定站位锚点被顶走）' };
            }
        }
        var xz = A.find(function (u) { return u && (u.isXiaoZhaoSister || u.isXiaoZhaoBrother); });
        if (xz && xz.pos !== 4) {
            return { fail: true, msg: '复发：小昭姊妹未占 4 号位 — 第' + stage + '关小昭开场不在 4 号位（实 ' + xz.pos + '，固定站位锚点被顶走）' };
        }
        if (A.length >= 3) {
            var fixedCount = A.filter(function (u) { return u && u.fixed === true; }).length;
            if (fixedCount !== 3) {
                return { fail: true, msg: '复发：明教固定位数量不对 — 第' + stage + '关明教固定位 ' + fixedCount + ' 个（应恒为 3 个，toLock 截断被破坏）' };
            }
        }
        return { fail: false };
    }
};
