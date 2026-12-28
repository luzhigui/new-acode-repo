export const VER = 'tests/health-rules/9066-multi-attack-count.js V1.1.2';
import { FACT_TYPE_MISS as SEG_FACT_TYPES } from '../_lib/static-truth-slice.mjs';
const SEG_OBSERVE = 6; // 观察阈值（实测拟合值，非引擎上限；见头注）
export const rule188 = {
    group: '行动与目标回归',
    name: '同回合多段出手计数口径(观察项)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length) return 'skip';
        let round = null;
        let cur = new Map();     // uid -> [{type, name, camp, hasTarget}]
        let totalSegs = 0;
        let maxSeg = 0, maxSegWho = null, maxSegRound = null;
        const errs = [];         // 硬判据：身份漂移 / 空目标
        const observes = [];     // 观察项：段数超过实测阈值
        const flush = function () {
            if (cur.size === 0) return;
            for (const [uid, segs] of cur) {
                const n = segs.length;
                const name = segs[0].name;
                const camp = segs[0].camp;
                if (n > maxSeg) { maxSeg = n; maxSegWho = name || uid; maxSegRound = round; }
                if (n > SEG_OBSERVE) {
                    observes.push('第' + round + '回合：' + (name || uid) + ' 单回合 ' + n + ' 段（观察阈值 ' + SEG_OBSERVE +
                        '，引擎无硬上限，需人工研判是否循环失控/身份串号）');
                    continue;
                }
                for (let k = 1; k < n; k++) {
                    const s = segs[k];
                    if (s.name && name && s.name !== name) {
                        errs.push('第' + round + '回合：同一 uid(' + uid + ') 段间名字漂移：' + name + ' → ' + s.name);
                    }
                    if (s.camp && camp && s.camp !== camp) {
                        errs.push('第' + round + '回合：' + (name || uid) + ' 段间阵营漂移：' + camp + ' → ' + s.camp);
                    }
                }
            }
            cur = new Map();
        };
        for (const f of fs) {
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === 'roundStart') { flush(); round = d.round; continue; }
            if (SEG_FACT_TYPES.indexOf(f.factType) < 0) continue;
            const a = d.attacker;
            if (!a || a.uid == null) continue;
            const t = d.target || d.dodger;
            const hasTarget = !!(t && t.uid != null);
            const list = cur.get(a.uid) || [];
            list.push({ type: f.factType, name: a.name || null, camp: a.camp || null, hasTarget });
            cur.set(a.uid, list);
            totalSegs++;
            if (!hasTarget) errs.push('第' + round + '回合：' + (a.name || a.uid) + ' 的 ' + f.factType + ' 段取不到目标（空目标出手）');
        }
        flush();
        if (totalSegs === 0) return 'skip';
        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '')
            };
        }
        if (observes.length) {
            return {
                fail: false,
                observe: observes.slice(0, 3).join('；') + (observes.length > 3 ? '（共 ' + observes.length + ' 处）' : ''),
                msg: '多段出手计数：核对 ' + totalSegs + ' 段，最高 ' + maxSeg + ' 段（' + maxSegWho + ' 第' + maxSegRound + '回合），超观察阈值 ' + observes.length + ' 处'
            };
        }
        return { fail: false, msg: '多段出手计数：核对 ' + totalSegs + ' 段，最高 ' + maxSeg + ' 段（' + maxSegWho + ' 第' + maxSegRound + '回合），未超观察阈值 ' + SEG_OBSERVE };
    }
};
