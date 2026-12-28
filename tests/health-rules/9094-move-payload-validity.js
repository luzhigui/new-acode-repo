import { isPos } from '../_lib/health-rule-helpers.mjs';
export const VER = 'tests/health-rules/9094-move-payload-validity.js V1.0.0';
export const rule243 = {
    group: '选靶与站位回归',
    name: '位移载荷越界与自环(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        var fs = facts || [];
        if (!fs.length) return 'skip';
        var checked = 0;
        var errs = [];
        for (var i = 0; i < fs.length; i++) {
            var f = fs[i];
            if (!f || !f.factType) continue;
            var d = f.data || {};
            if (f.factType === 'skillAnnounce' && (d.advanceFrom != null || d.advanceTo != null)) {
                checked++;
                if (!isPos(d.advanceFrom) || !isPos(d.advanceTo)) {
                    errs.push('前压载荷越界：' + (d.unitName || d.unitUid || '单位') + ' ' + d.advanceFrom + '→' + d.advanceTo);
                } else if (d.advanceFrom === d.advanceTo) {
                    errs.push('前压载荷自环：' + (d.unitName || d.unitUid || '单位') + ' from=to=' + d.advanceTo + '（播报读了改写后的位置）');
                }
            }
            if (f.factType === 'windAssaultPush') {
                checked++;
                var isBombPush = typeof d.label === 'string' && /轰拳|轰飞|崩飞/.test(d.label);
                if (!isPos(d.oldPos) || !isPos(d.behindPos)) {
                    errs.push('击退载荷越界：' + (d.target && (d.target.name || d.target.uid) || '受击者') + ' ' + d.oldPos + '→' + d.behindPos);
                } else {
                    if (!isBombPush && d.behindPos !== d.oldPos + 3) {
                        errs.push('击退落点不是后方三格：' + (d.target && (d.target.name || d.target.uid) || '受击者') + ' ' + d.oldPos + '→' + d.behindPos);
                    }
                    if (d.behindUnit) {
                        if (!isPos(d.behindOldPos)) {
                            errs.push('换位来源越界：' + (d.behindUnit.name || d.behindUnit.uid || '后方单位') + ' ' + d.behindOldPos);
                        } else if (d.behindOldPos !== d.behindPos) {
                            errs.push('换位来源与受击者落点不一致：' + (d.behindUnit.name || d.behindUnit.uid || '后方单位') + ' ' + d.behindOldPos + '≠' + d.behindPos);
                        }
                        if (d.behindOldPos === d.oldPos) {
                            errs.push('与后方单位原地互换（自环）：' + (d.target && (d.target.name || d.target.uid) || '受击者') + ' ' + d.oldPos + '→' + d.behindPos);
                        }
                    }
                }
            }
            if (f.factType === 'mindControlSwap') {
                var swaps = Array.isArray(d.swaps) ? d.swaps : [];
                if (swaps.length) {
                    checked++;
                    var tos = {};
                    for (var k = 0; k < swaps.length; k++) {
                        var s = swaps[k] || {};
                        var who = s.name || s.uid || ('第' + (k + 1) + '个');
                        if (!isPos(s.fromPos) || !isPos(s.toPos)) {
                            errs.push('换位载荷越界：' + who + ' ' + s.fromPos + '→' + s.toPos);
                            continue;
                        }
                        if (s.fromPos === s.toPos) {
                            errs.push('换位载荷自环：' + who + ' from=to=' + s.toPos);
                        }
                        if (tos[s.toPos]) {
                            errs.push('换位落点重复：' + s.toPos + ' 同时被 ' + tos[s.toPos] + ' 与 ' + who + ' 占用');
                        } else {
                            tos[s.toPos] = who;
                        }
                    }
                }
            }
        }
        if (checked === 0) return 'skip';
        if (errs.length) {
            const LABELS = ['前压载荷越界：', '前压载荷自环：', '击退载荷越界：', '击退落点不是后方三格：',
                '换位来源越界：', '换位来源与受击者落点不一致：', '与后方单位原地互换（自环）：',
                '换位载荷越界：', '换位载荷自环：', '换位落点重复：'];
            const first = LABELS.find(lb => errs.some(e => e.startsWith(lb)));
            if (first) {
                const hit = errs.find(e => e.startsWith(first));
                return { fail: true, msg: `位移载荷异常：${hit}${errs.length > 1 ? `（共 ${errs.length} 处位移载荷异常）` : ''}` };
            }
            return { fail: true, msg: '位移载荷异常（未匹配到已知病因标签）：' + errs.slice(0, 3).join('；') };
        }
        return { fail: false, msg: '位移载荷合法：核对 ' + checked + ' 组位移声明（无越界/自环/落点重复）' };
    }
};
