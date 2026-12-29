export const VER = 'tests/health-rules/9176-death-has-show.js V1.1.2';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { isEmptyList } from '../_lib/health-assert-base.js';
const FRAME_BOUNDARY = new Set([
    FACT_TYPES.ATTACK,
    FACT_TYPES.ROUND_START,
    FACT_TYPES.ROUND_END
]);
function isBookkeepingDeath(reason) {
    const r = String(reason || '');
    return r.indexOf('终局清场') !== -1 || r.indexOf('战斗结束') !== -1 || r.indexOf('补账') !== -1
        || r.indexOf('蝶变') !== -1 || r.indexOf('香消玉殒') !== -1;
}
function collectUidRefs(node, out) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
        for (const x of node) collectUidRefs(x, out);
        return;
    }
    for (const k of Object.keys(node)) {
        const v = node[k];
        if ((k === 'uid' || k === 'unitUid' || k === 'uidA' || k === 'uidD'
            || k === 'targetUid' || k === 'attackerUid' || k === 'floatUid'
            || k === 'summonUid' || k === 'deadUid')
            && (typeof v === 'number' || typeof v === 'string')) {
            out.add(v);
        } else if (v && typeof v === 'object') {
            collectUidRefs(v, out);
        }
    }
}
export const rule334 = {
    group: '行动与目标回归',
    name: '死亡必有演出(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = (facts && facts.length) ? facts : ((ctx && ctx.facts) || []);
        if (isEmptyList(fs)) return 'skip';
        if (!Array.isArray(afterA) || !Array.isArray(afterE)) return 'skip';
        const deathUids = new Set();       // 全流 UNIT_DEATH 登记过的 uid
        const errs = [];
        let mentionUids = new Set();
        let frameDeaths = [];
        const flushFrame = () => {
            for (const dth of frameDeaths) {
                if (dth.uid == null) continue;
                if (isBookkeepingDeath(dth.reason)) continue;
                if (!mentionUids.has(dth.uid)) {
                    errs.push('死亡无演出：' + (dth.name || dth.uid) + '（uid ' + dth.uid + '）的 UNIT_DEATH@'
                        + dth.idx + '（原因 ' + (dth.reason || '?') + '）同一 step 内找不到任何受击/演出事实');
                }
            }
            mentionUids = new Set();
            frameDeaths = [];
        };
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            if (FRAME_BOUNDARY.has(f.factType)) {
                flushFrame();
            }
            if (f.factType === FACT_TYPES.UNIT_DEATH) {
                const d = f.data || {};
                if (d.uid != null) deathUids.add(d.uid);
                frameDeaths.push({ uid: d.uid, name: d.name, reason: d.reason, idx: i });
                continue;
            }
            collectUidRefs(f.data || {}, mentionUids);
        }
        flushFrame();
        if (errs.length) {
            return { fail: true, msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
        }
        const initialDead = new Set();
        for (const u of (beforeA || [])) if (u && u.uid != null && u.alive === false) initialDead.add(u.uid);
        for (const u of (beforeE || [])) if (u && u.uid != null && u.alive === false) initialDead.add(u.uid);
        const missing = [];
        for (const side of [afterA, afterE]) {
            for (const u of side) {
                if (!u || u.uid == null || u.alive !== false) continue;
                if (initialDead.has(u.uid)) continue;
                if (!deathUids.has(u.uid)) missing.push((u.name || u.uid) + '(uid ' + u.uid + ')');
            }
        }
        if (missing.length) {
            return {
                fail: true,
                msg: '死亡无登记：终局阵亡但日志里从未出现 UNIT_DEATH：' + missing.slice(0, 3).join('、')
                    + (missing.length > 3 ? '（共 ' + missing.length + ' 人）' : '')
            };
        }
        return { fail: false, msg: '死亡演出闭环：UNIT_DEATH ' + deathUids.size + ' 条均有同 step 演出与终局一致' };
    }
};
