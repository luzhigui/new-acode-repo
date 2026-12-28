export const VER = 'tests/health-rules/9051-hp-death-revive.js V1.1.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG, getSkillParams, getBrotherHexEnhance } from '../../core/201-config-5v5.js';
function holyCfg() {
    try { return (CONFIG && CONFIG.BUFFS && CONFIG.BUFFS.holyFire) ? CONFIG.BUFFS.holyFire : null; } catch (e) { return null; }
}
function teamCap(units) {
    let cap = 1;
    let hasSister = false, hasBrother = false;
    for (const u of units || []) {
        if (!u) continue;
        if (u.isXiaoZhaoSister) hasSister = true;
        if (u.isXiaoZhaoBrother) hasBrother = true;
    }
    if (hasSister) {
        let enh = null;
        try { enh = (getSkillParams('小昭', 'hexEnhance') || {}).holyFire || null; } catch (e) { enh = null; }
        if (enh && enh.reviveCount != null) cap = Math.max(cap, Number(enh.reviveCount) || cap);
    }
    if (hasBrother) cap += 1;
    try {
        const bh = getBrotherHexEnhance('holyFire');
        if (bh && bh.reviveCount != null) cap = Math.max(cap, Number(bh.reviveCount) || cap);
    } catch (e) { /* 配置未就绪：保持宽口径 */ }
    return cap;
}
function num(x) { return typeof x === 'number' && isFinite(x); }
const HEAL_TYPES = [FACT_TYPES.HEAL, FACT_TYPES.KUAI_LE_HEAL, FACT_TYPES.ENDLESS_BREATH,
    FACT_TYPES.HOT_BLOOD_HEAL, FACT_TYPES.BLOOD_THIRST_LEECH, FACT_TYPES.WEI_LEECH,
    FACT_TYPES.CLAW_HEAL, FACT_TYPES.FLYER_REGEN, FACT_TYPES.PHANTOM_DISGUISE_HEAL];
function maxHpByUid(units, map) {
    for (const u of units || []) if (u && u.uid != null) map.set(u.uid, u.maxHp);
    return map;
}
export const rule173 = {
    group: '血量/判死/复活',
    name: '血量/判死/复活闭环(回归)',
    test(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const list = Array.isArray(facts) ? facts : (ctx && Array.isArray(ctx.facts) ? ctx.facts : []);
        const openHp = maxHpByUid(beforeA, maxHpByUid(beforeE, new Map()));
        const endHp = maxHpByUid(afterA, maxHpByUid(afterE, new Map()));
        const roster = new Map();
        for (const u of beforeA || []) if (u && u.uid != null) roster.set(u.uid, 'ally');
        for (const u of beforeE || []) if (u && u.uid != null) roster.set(u.uid, 'enemy');
        const capA = teamCap([...(beforeA || []), ...(afterA || [])]);
        const capE = teamCap([...(beforeE || []), ...(afterE || [])]);
        const revives = { ally: 0, enemy: 0 };
        const reviveUid = new Map();
        const reviveAt = new Map();      // uid -> 最近一次复活公告在 fact 流里的下标
        const backfills = [];            // 复活前补账的死亡登记（待死未结算）
        let revivesSeen = 0, healsSeen = 0, deathsSeen = 0;
        for (let i = 0; i < list.length; i++) {
            const f = list[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.UNIT_DEATH) {
                deathsSeen++;
                const label = d.name || d.uid || '?';
                if (d.uid == null || !d.name || !d.reason) {
                    return { fail: true, msg: '死亡登记缺身份字段：' + label + '（uid/name/reason 必须齐，否则对不上尸位）' };
                }
                if (d.camp !== 'ally' && d.camp !== 'enemy') {
                    return { fail: true, msg: '死亡登记阵营非法：' + label + ' camp=' + String(d.camp) + '（只允许 ally/enemy）' };
                }
                if (d.hpAfter === undefined || !num(d.hpAfter)) {
                    return { fail: true, msg: '死亡登记缺 hpAfter：' + label + '（无法证明判死时血已归零）' };
                }
                if (d.hpAfter > 0.11 || d.hpAfter < -0.11) {
                    return { fail: true, msg: '死亡登记血量未归零：' + label + ' hpAfter=' + d.hpAfter
                        + '（带血尸体/负血：有致死路径绕过了 killUnit 归零）' };
                }
                if (d.hpBefore !== undefined && (!num(d.hpBefore) || d.hpBefore < -0.11)) {
                    return { fail: true, msg: '死亡登记 hpBefore 非法：' + label + ' hpBefore=' + d.hpBefore };
                }
                if (String(d.reason).includes('复活前补账')) backfills.push({ i, uid: d.uid, name: label });
                continue;
            }
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && d.skillName === '圣火不熄') {
                revivesSeen++;
                const camp = d.camp === 'enemy' ? 'enemy' : (d.camp === 'ally' ? 'ally' : null);
                const uid = d.unitUid;
                const n = Number((String(d.note || '').match(/回复\s*([\d.]+)\s*点生命/) || [])[1]);
                if (!num(n) || n <= 0) {
                    return { fail: true, msg: '圣火不熄复活量算坏：' + (d.unitName || uid || '?') + ' 公告回复量="'
                        + (d.note || '').slice(0, 80) + '"（必须为正的有限数；≤0 或解析失败会让复活后直接 0/负血）' };
                }
                if (uid != null && !roster.has(uid)) {
                    return { fail: true, msg: '圣火不熄复活对象不在开局名单（uid=' + uid + ' / ' + (d.unitName || '?')
                        + '）：名额被召唤物或外来单位吃掉，或 uid 串了' };
                }
                if (uid != null && camp && roster.get(uid) !== camp) {
                    return { fail: true, msg: '圣火不熄阵营串了：' + (d.unitName || uid) + ' 公告 camp=' + camp
                        + '，开局名单在 ' + roster.get(uid) + ' 阵营' };
                }
                if (camp) revives[camp]++;
                if (uid != null) reviveUid.set(uid, (reviveUid.get(uid) || 0) + 1);
                if (uid != null) reviveAt.set(uid, i);
                if (d.hpBefore !== undefined && (!num(d.hpBefore) || Math.abs(d.hpBefore) > 0.11)) {
                    return { fail: true, msg: '圣火不熄复活时血未归零：' + (d.unitName || uid) + ' hpBefore=' + d.hpBefore
                        + '（应为 0：待死清理/_pendingDeath 时机错，或致死路径没把血夹到 0）' };
                }
                const mhOpen = openHp.get(uid), mhEnd = endHp.get(uid);
                if (num(mhOpen) && num(mhEnd) && Math.abs(mhOpen - mhEnd) < 1e-6 && mhOpen > 0) {
                    if (n > mhOpen + 1 || n < 0.30 * mhOpen - 1) {
                        return { fail: true, msg: '圣火不熄复活量越界：' + (d.unitName || uid) + ' 回复 ' + n
                            + '，合法区间 [' + (0.30 * mhOpen).toFixed(1) + ', ' + mhOpen.toFixed(1) + ']'
                            + '（比例配置 0.4 / 姊强化 1.0→0.7 / 妹 0.3）' };
                    }
                }
                continue;
            }
            if (!HEAL_TYPES.includes(f.factType)) continue;
            healsSeen++;
            const vals = ['heal', 'healActual', 'healNominal', 'leech', 'leechVal', 'totalHeal', 'overflowHealed'];
            for (const k of vals) {
                if (d[k] === undefined || d[k] === null) continue;
                if (!num(d[k])) {
                    return { fail: true, msg: String(f.factType) + ' 回血数值非有限数：' + (d.unitName || d.unitUid || '?')
                        + ' 的 ' + k + '=' + d[k] };
                }
                if (d[k] < 0) {
                    return { fail: true, msg: String(f.factType) + ' 出现负回血：' + (d.unitName || d.unitUid || '?')
                        + ' 的 ' + k + '=' + d[k] + '（回血只能 ≥0，负数会把血写负/直接判死）' };
                }
            }
            if (d.hpBefore !== undefined && d.hpAfter !== undefined) {
                if (!num(d.hpBefore) || !num(d.hpAfter)) {
                    return { fail: true, msg: String(f.factType) + ' 血量账目非有限数：' + (d.unitName || d.unitUid || '?')
                        + ' hpBefore=' + d.hpBefore + ' hpAfter=' + d.hpAfter };
                }
                if (d.hpAfter < 0) {
                    return { fail: true, msg: String(f.factType) + ' 回血后血量 <0：' + (d.unitName || d.unitUid || '?')
                        + ' hpAfter=' + d.hpAfter };
                }
                if (d.hpAfter < d.hpBefore - 0.35) {
                    return { fail: true, msg: String(f.factType) + ' 回血后血量反而下降：' + (d.unitName || d.unitUid || '?')
                        + ' hpBefore=' + d.hpBefore + ' → hpAfter=' + d.hpAfter };
                }
                if (num(d.heal) && d.hpAfter - d.hpBefore > d.heal + 1.05) {
                    return { fail: true, msg: String(f.factType) + ' 实际回血超过声明量：' + (d.unitName || d.unitUid || '?')
                        + ' 声明 ' + d.heal + '，实际 ' + (d.hpAfter - d.hpBefore).toFixed(2)
                        + '（重复应用或上限夹取写反；容差 1.05 是给显示层取整留的）' };
                }
            }
        }
        for (const b of backfills) {
            const ri = reviveAt.get(b.uid);
            if (ri == null || ri <= b.i) {
                return { fail: true, msg: '待死被清掉但没复活：' + b.name + '（复活前补账 @' + b.i
                    + '，之后无同 uid 圣火不熄公告：_pendingDeath 清理时机错）' };
            }
        }
        if (revivesSeen > 0) {
            if (revives.ally > capA) {
                return { fail: true, msg: '己方复活 ' + revives.ally + ' 次，超名额上限 ' + capA
                    + '（团队 1 + 姊强化 + 妹独立 1；_holyFireUses 队伍级求和失效）' };
            }
            if (revives.enemy > capE) {
                return { fail: true, msg: '敌方复活 ' + revives.enemy + ' 次，超名额上限 ' + capE
                    + '（团队 1 + 姊强化 + 妹独立 1）' };
            }
        }
        if (revivesSeen === 0 && healsSeen === 0 && deathsSeen === 0) return 'skip';
        return { fail: false };
    }
};
