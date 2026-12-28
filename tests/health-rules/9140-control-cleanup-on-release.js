import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const VER = 'tests/health-rules/9140-control-cleanup-on-release.js V1.0.0';
const RE_DRESS_ON = /(.+?) 女装上阵，众人不忍下手（(\d+) 回合）/;
const RE_DRESS_EXT = /(.+?) 女装延长 1 回合（剩余 (\d+) 回合）/;
function stripTags(s) {
    return String(s || '').replace(/<[^>]+>/g, '');
}
export const rule293 = {
    group: '控制与意识回归',
    name: '控制解除后状态清理(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || (ctx && ctx.facts) || [];
        if (!Array.isArray(fs) || fs.length === 0) return 'skip';
        const fails = [];
        let round = 0;
        const holderUids = new Set();
        let pendingDeathUid = null;
        let pendingDeathRound = null;
        let crazyAnnounceN = 0;
        const dressExpiry = new Map(); // name -> round（最后有效期）
        const dressSeen = new Set();  // name -> 有上阵报幕
        let confN = 0;
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.ROUND_START) {
                if (pendingDeathUid != null) {
                    fails.push('癫持有者（uid=' + pendingDeathUid + '，第' + (pendingDeathRound == null ? '?' : pendingDeathRound) +
                        '回合阵亡）到下回合开始都没有交接报幕（状态残留）');
                    pendingDeathUid = null;
                    pendingDeathRound = null;
                }
                round = (typeof d.round === 'number') ? d.round : round + 1;
                continue;
            }
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                const note = stripTags(d.note);
                if (d.skillName === '癫') {
                    crazyAnnounceN++;
                    if (d.unitUid != null && d.floatUid == null) holderUids.add(d.unitUid);
                    if (d.floatUid != null) holderUids.add(d.floatUid);
                    if (d.unitUid != null && d.floatUid != null) holderUids.delete(d.unitUid);
                    if (pendingDeathUid != null) {
                        pendingDeathUid = null;
                        pendingDeathRound = null;
                    }
                }
                if (d.skillName === '双面观音') {
                    let m;
                    if ((m = note.match(RE_DRESS_ON))) {
                        const n = parseInt(m[2], 10);
                        if (m[1] && Number.isFinite(n) && n > 0) {
                            dressExpiry.set(m[1], round + n - 1);
                            dressSeen.add(m[1]);
                        }
                    } else if ((m = note.match(RE_DRESS_EXT))) {
                        const mLeft = parseInt(m[2], 10);
                        if (m[1] && Number.isFinite(mLeft) && mLeft > 0) {
                            dressExpiry.set(m[1], round + mLeft - 1);
                            dressSeen.add(m[1]);
                        }
                    }
                }
                continue;
            }
            if (f.factType === FACT_TYPES.UNIT_DEATH) {
                const deadUid = d.uid;
                if (deadUid != null && holderUids.has(deadUid)) {
                    pendingDeathUid = deadUid;
                    pendingDeathRound = round;
                }
                continue;
            }
            if (f.factType === FACT_TYPES.PHANTOM_CONFUSE) {
                if (d.sourceSkill !== '双面观音') continue;
                confN++;
                const deceiver = d.deceiver;
                if (!deceiver) continue; // 字段缺失由 289 报
                if (!dressSeen.has(deceiver)) {
                    fails.push('第' + round + '回合 双面观音误攻（' + d.unitName + '→' + d.targetName + '）但本场没有「' +
                        deceiver + ' 女装上阵」报幕');
                    continue;
                }
                const expiry = dressExpiry.get(deceiver);
                if (typeof expiry === 'number' && round > expiry) {
                    fails.push('第' + round + '回合 女装已到期（有效期至第' + expiry + '回合），仍出现双面观音误攻（' +
                        d.unitName + '→' + d.targetName + '）');
                }
            }
        }
        if (fails.length) {
            return { fail: true, msg: '控制解除后状态清理缺口 ' + fails.length + ' 处：' + fails.slice(0, 4).join('；') };
        }
        if (crazyAnnounceN === 0 && confN === 0) return 'skip';
        return { fail: false, msg: '控制解除清理正常：癫报幕 ' + crazyAnnounceN + ' 条 / 女装误攻 ' + confN + ' 次均在有效期内' };
    }
};
