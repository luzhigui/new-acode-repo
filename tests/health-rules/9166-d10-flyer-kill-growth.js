export const VER = 'tests/health-rules/9166-d10-flyer-kill-growth.js V1.2.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { fmtNum } from '../../infra/102-core-utils.js';
import { CONFIG } from '../../core/201-config-5v5.js';
import { statMulFactor } from '../../core/236-stat-mods.js';
const EPS = 1e-9;
const FLYER_ATK_GROW = CONFIG.FLY_BLOOD_AURA_ATK;       // modules/302 每击杀 atk 成长（现 3）
export const rule323 = {
    group: '词条装备与套装',
    name: '飞行猎杀成长战报与账本一致',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        const tail = [...(afterA || []), ...(afterE || [])];
        const led = {};      // uid -> { count, values: [] }
        let ledN = 0;
        for (const u of tail) {
            if (!u || !u._mods || typeof u._mods !== 'object') continue;
            for (const stat of ['atk', 'def', 'maxHp']) {
                for (const m of (u._mods[stat] || [])) {
                    if (!m || m.group !== 'flyerKill') continue;
                    if (!led[u.uid]) led[u.uid] = { count: 0, values: [] };
                    led[u.uid].count++;
                    led[u.uid].values.push({ stat, value: m.value });
                    ledN++;
                }
            }
        }
        const declar = {};
        const bad = [];
        let declN = 0;
        for (const f of facts) {
            if (!f || typeof f !== 'object') continue;
            if (f.factType !== FACT_TYPES.SKILL_ANNOUNCE) continue;
            const d = f.data || {};
            if (d.skillName !== '飞行·猎杀') continue;
            if (typeof d.atkBefore !== 'number' || typeof d.atkAfter !== 'number') {
                bad.push(`飞行·猎杀 宣布缺 atkBefore/atkAfter（${String(d.unitName)}）`);
                continue;
            }
            declN++;
            if (d.unitUid != null) declar[d.unitUid] = (declar[d.unitUid] || 0) + 1;
            const delta = d.atkAfter - d.atkBefore;
            const killer = tail.find((u) => u && (u.uid === d.unitUid || String(u.uid) === String(d.unitUid)));
            const mulFactor = killer ? statMulFactor(killer, 'atk') : 1;
            const expectDelta = FLYER_ATK_GROW * mulFactor;
            if (!(Math.abs(delta - expectDelta) <= Math.max(EPS, Math.abs(expectDelta) * 1e-6))) {
                bad.push(`飞行·猎杀 ${d.unitName} 攻击 ${fmtNum(d.atkBefore)}→${fmtNum(d.atkAfter)}（+${fmtNum(delta)}），每次击杀应 +${FLYER_ATK_GROW}×攻击乘区${fmtNum(mulFactor)}=+${fmtNum(expectDelta)}`);
            }
            if (typeof d.missDelta === 'number' && Math.abs(d.missDelta) > EPS) {
                bad.push(`飞行·猎杀 ${d.unitName} missDelta=${d.missDelta}，未命中成长已取消应为 0`);
            }
            const expect = `攻击 ${fmtNum(d.atkBefore)} → ${fmtNum(d.atkAfter)}`;
            if (typeof d.note === 'string' && d.note.indexOf(expect) < 0) {
                bad.push(`飞行·猎杀 ${d.unitName} 战报未含「${expect}」（显示与实落脱节）`);
            }
        }
        const uids = new Set(tail.filter((u) => u && u.uid != null).map((u) => u.uid));
        for (const uid of Object.keys(declar)) {
            const n = Number(uid);
            const inTail = uids.has(uid) || uids.has(n);
            if (!inTail) continue;
            const rec = led[uid] || led[n];
            if (!rec) {
                bad.push(`飞行·猎杀 uid=${uid} 战报 ${declar[uid]} 次但账本 0 条（虚报成长）`);
                continue;
            }
            const atkN = ((rec.values || []).filter((it) => it.stat === 'atk')).length;
            const hpN = ((rec.values || []).filter((it) => it.stat === 'maxHp')).length;
            if (atkN !== declar[uid]) {
                bad.push(`飞行·猎杀 uid=${uid} 战报 ${declar[uid]} 次 vs 账本 atk 面 ${atkN} 条（次数不同源）`);
            }
            if (hpN !== 0) {
                bad.push(`飞行·猎杀 uid=${uid} 账本 maxHp 面 ${hpN} 条（机制只成长 atk，不应出现 maxHp 词条）`);
            }
        }
        for (const uid of Object.keys(led)) {
            for (const it of (led[uid].values || [])) {
                if (it.stat === 'def') bad.push(`飞行·猎杀 uid=${uid} 账本 def 面出现 flyerKill 词条（机制只成长 atk 与 maxHp）`);
            }
            for (const it of led[uid].values) {
                if (it.stat === 'atk' && !(Math.abs(it.value - FLYER_ATK_GROW) <= EPS)) {
                    bad.push(`飞行·猎杀 uid=${uid} 账本 atk 单条=${it.value}，应 ${FLYER_ATK_GROW}`);
                }
            }
        }
        if (declN === 0 && ledN === 0) return 'skip';
        if (bad.length) {
            return { fail: true, msg: '飞行猎杀成长不同源：' + bad.slice(0, 4).join('；') + (bad.length > 4 ? `（共 ${bad.length} 条）` : '') };
        }
        return { fail: false, msg: `飞行猎杀成长一致：战报 ${declN} 次、账本 ${ledN} 条` };
    }
};
