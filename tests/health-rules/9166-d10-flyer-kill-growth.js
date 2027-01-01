// V1.2.2 | 2027-01-01 看板 #522：成长增量期望改按「击杀当刻乘区」d.atkMul（modules/379 公告随附），
//   不再用终局 afterA/afterE 的 statMulFactor 倒推——终局 mul 后来变化（背水/摄魂/神圣等加减）会把
//   正确的 +3 判成「应 +3×1.1=+3.3」或反之，全量 23 fail 系统性假红；无 atkMul 的老事实回退终局乘区。
//   补 --selftest 6 牙（当刻/终局乘区不同不误报、超差判红、缺 atkMul 回退、账本单条≠3 判红、missDelta 判红、账本次数不符判红）。
export const VER = 'tests/health-rules/9166-d10-flyer-kill-growth.js V1.2.2';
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
            const hasKillMul = typeof d.atkMul === 'number' && d.atkMul > 0;
            const mulFactor = hasKillMul ? d.atkMul : (killer ? statMulFactor(killer, 'atk') : 1);
            const mulSrc = hasKillMul ? '当刻' : '终局';
            const expectDelta = FLYER_ATK_GROW * mulFactor;
            if (!(Math.abs(delta - expectDelta) <= Math.max(EPS, Math.abs(expectDelta) * 1e-6))) {
                bad.push(`飞行·猎杀 ${d.unitName} 攻击 ${fmtNum(d.atkBefore)}→${fmtNum(d.atkAfter)}（+${fmtNum(delta)}），每次击杀应 +${FLYER_ATK_GROW}×攻击乘区${fmtNum(mulFactor)}(${mulSrc})=+${fmtNum(expectDelta)}`);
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

export function selftest() {
    const bad = [];
    const mkFact = (o) => ({
        factType: FACT_TYPES.SKILL_ANNOUNCE,
        data: Object.assign({
            skillName: '飞行·猎杀', unitName: '韦一笑', unitUid: 'u1', camp: 'ally',
            atkBefore: 30, atkAfter: 33, atkMul: 1, missDelta: 0,
            note: '🦇 韦一笑 飞行·猎杀（击杀 弟子）：攻击 30 → 33，闪避 +3%'
        }, o || {})
    });
    const mkUnit = (extraMul) => ({
        uid: 'u1', name: '韦一笑',
        _mods: {
            atk: [
                { source: '飞行·猎杀', value: 3, ttl: 'permanent', group: 'flyerKill', op: 'add' }
            ].concat(extraMul ? [{ source: '背水一战', value: extraMul, ttl: 'permanent', group: 'lastStand', op: 'mul' }] : [])
        }
    });
    const run = (facts, tail) => rule323.test({ facts }, [], [], [], tail || [mkUnit()], []);
    // ① 当刻乘区 1.0（delta=+3）而终局乘区变 1.1 → 不判红（旧口径误报的核心）
    {
        const r = run([mkFact({ atkMul: 1, atkBefore: 30, atkAfter: 33 })], [mkUnit(0.1)]);
        if (!r || r.fail !== false) bad.push('①当刻/终局乘区不同被误判 → 假红：' + JSON.stringify(r));
    }
    // ② 当刻乘区 1.1，delta 只有 +3（应 +3.3）→ 必红
    {
        const r = run([mkFact({ atkMul: 1.1, atkBefore: 30, atkAfter: 33 })]);
        if (!r || r.fail !== true) bad.push('②当刻乘区下增量不符未判红 → 判据放松');
    }
    // ③ 无 atkMul 老事实回退终局乘区（1.1）→ delta +3 仍判红（不因新增字段放宽旧口径）
    {
        const f = mkFact({ atkBefore: 30, atkAfter: 33 });
        delete f.data.atkMul;
        const r = run([f], [mkUnit(0.1)]);
        if (!r || r.fail !== true) bad.push('③缺 atkMul 回退终局乘区未判红 → 判据放松');
    }
    // ④ 账本 atk 单条 != FLYER_ATK_GROW → 必红
    {
        const u = mkUnit();
        u._mods.atk[0].value = 5;
        const r = run([mkFact({ atkMul: 1, atkBefore: 30, atkAfter: 33 })], [u]);
        if (!r || r.fail !== true) bad.push('④账本成长单条≠3 未判红 → 判据放松');
    }
    // ⑤ missDelta 非 0 → 必红
    {
        const r = run([mkFact({ missDelta: 0.03 })]);
        if (!r || r.fail !== true) bad.push('⑤missDelta 非 0 未判红 → 判据放松');
    }
    // ⑥ 战报 2 次 vs 账本 atk 面 1 条 → 必红
    {
        const r = run([mkFact({}), mkFact({})]);
        if (!r || r.fail !== true) bad.push('⑥战报次数与账本条数不符未判红 → 判据放松');
    }
    // ⑦ 战报文案不含「攻击 30 → 33」→ 必红
    {
        const r = run([mkFact({ note: '🦇 韦一笑 飞行·猎杀（击杀 弟子）：攻击 30 → 34，闪避 +3%' })]);
        if (!r || r.fail !== true) bad.push('⑦战报文案与实落脱节未判红 → 判据放松');
    }
    if (bad.length) { console.log('❌ 9166 --selftest：' + bad.join('；')); process.exit(1); }
    console.log('✅ 9166 --selftest 7/7 PASS（当刻乘区正样本 / 当刻增量不符判红 / 缺atkMul回退判红 / 账本≠3判红 / missDelta判红 / 次数不符判红 / 文案脱节判红）');
    process.exit(0);
}

if (process.argv.includes('--selftest')) selftest();
