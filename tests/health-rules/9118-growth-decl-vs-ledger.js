import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const VER = 'tests/health-rules/9118-growth-decl-vs-ledger.js V1.0.1';
const EPS = 1e-6;
const UID_GROUPS = new Set(['lionGrow', 'lionInspire', 'kuLian']);
const DECLS = [
    {
        group: 'rangedGrowth', fact: FACT_TYPES.RANGED_GROWTH,
        pick: d => [{ name: d.unitName, field: 'atk', value: d.growth }]
    },
    {
        group: 'meteorSplashGrowth', fact: FACT_TYPES.METEOR_SPLASH_GROWTH,
        pick: d => [{ name: d.unitName, field: 'atk', value: d.growth }]
    },
    {
        group: 'rageOnHit', fact: FACT_TYPES.RAGE_ON_HIT,
        pick: d => [{ name: d.unitName, field: 'atk', value: d.atkDelta }]
    },
    {
        group: 'lionGrow', fact: FACT_TYPES.LION_GROW,
        pick: d => [
            { uid: d.unitUid, name: d.unitName, field: 'atk', value: d.atkDelta },
            { uid: d.unitUid, name: d.unitName, field: 'def', value: d.defDelta },
            { uid: d.unitUid, name: d.unitName, field: 'maxHp', value: d.maxHpDelta }
        ]
    },
    {
        group: 'lionInspire', fact: FACT_TYPES.LION_INSPIRE,
        pick: d => (d.targets || []).map(t => ({ uid: t.uid || t.unitUid, name: t.unitName, field: 'atk', value: t.atkDelta }))
    },
    {
        group: 'kuLian', fact: FACT_TYPES.KU_LIAN,
        pick: d => (d.targets || []).flatMap(t => [
            { uid: t.unitUid, name: t.unitName, field: 'atk', value: t.atkDelta },
            { uid: t.unitUid, name: t.unitName, field: 'def', value: t.defDelta },
            { uid: t.unitUid, name: t.unitName, field: 'maxHp', value: t.maxHpDelta }
        ])
    }
];
export const rule267 = {
    group: '属性与加成账本',
    name: '成长声明与账本同源(加成账本)(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const tail = [...(afterA || []), ...(afterE || [])];
        if (!tail.some(u => u && u._mods)) return 'skip';
        const presentUids = new Set(tail.filter(u => u && u.uid).map(u => u.uid));
        const presentNames = new Set(tail.filter(u => u && u.name).map(u => u.name));
        const led = new Map();
        for (const u of tail) {
            if (!u || !u._mods) continue;
            for (const stat of ['atk', 'def', 'maxHp']) {
                for (const m of (u._mods[stat] || [])) {
                    if (!m || m.op === 'mul' || typeof m.value !== 'number' || !isFinite(m.value)) continue;
                    const who = UID_GROUPS.has(m.group) ? u.uid : u.name;
                    if (who == null) continue;
                    const k = who + '|' + m.group + '|' + stat;
                    led.set(k, (led.get(k) || 0) + m.value);
                }
            }
        }
        const decl = new Map();           // 与账本同一键空间
        const names = new Map();          // uid -> name，用于失败消息可读
        let offRoster = 0, hitFacts = 0;
        for (const f of (facts || [])) {
            if (!f || !f.data) continue;
            const spec = DECLS.find(s => s.fact === f.factType);
            if (!spec) continue;
            hitFacts++;
            const byUid = UID_GROUPS.has(spec.group);
            let rows;
            try { rows = spec.pick(f.data) || []; } catch (e) { rows = []; }
            for (const r of rows) {
                if (typeof r.value !== 'number' || !isFinite(r.value)) continue;
                const who = byUid ? r.uid : r.name;
                if (who == null) continue;
                const onRoster = byUid ? presentUids.has(who) : presentNames.has(who);
                if (!onRoster) { offRoster++; continue; }
                if (r.uid != null && r.name) names.set(r.uid, r.name);
                const k = who + '|' + spec.group + '|' + r.field;
                decl.set(k, (decl.get(k) || 0) + r.value);
            }
        }
        if (!hitFacts) return 'skip';
        const bad = [];
        for (const [k, d] of decl) {
            const l = led.get(k) || 0;
            if (Math.abs(d - l) > EPS) {
                const [who, group, field] = k.split('|');
                bad.push((names.get(who) || who) + '/' + group + '/' + field + ' 声明' + d + ' vs 账本' + l);
            }
        }
        for (const [k, l] of led) {
            const [, group] = k.split('|');
            if (!DECLS.some(s => s.group === group)) continue;
            if (!decl.has(k)) {
                const [who, g, field] = k.split('|');
                bad.push((names.get(who) || who) + '/' + g + '/' + field + ' 账本' + l + ' 但无声明');
            }
        }
        if (bad.length) {
            return { fail: true, msg: '成长声明与账本不同源：' + bad.slice(0, 3).join('；') + (bad.length > 3 ? '（共 ' + bad.length + ' 条）' : '') };
        }
        return {
            fail: false,
            msg: '成长声明与账本同源：声明 ' + decl.size + ' 组 / 账本 ' + led.size + ' 组，0 差异'
                + (offRoster ? '；离场单位声明 ' + offRoster + ' 条不判' : '')
        };
    }
};
