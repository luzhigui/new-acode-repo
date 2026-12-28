import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const VER = 'tests/health-rules/9089-decl-vs-ledger.js V1.0.1';
const DECL_GROUPS = ['statChange', 'lastStandWarrior'];
export const rule238 = {
    group: '属性与加成账本',
    name: '加成声明与账本落地同源(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || (ctx && ctx.facts) || [];
        const units = [...(afterA || []), ...(afterE || [])];
        if (!units.some(u => u && u._mods)) return 'skip';
        const presentUids = new Set(units.filter(u => u && u.uid).map(u => u.uid));
        const decl = new Map(); // uid|group|field -> 声明合计
        const names = new Map();
        let offRoster = 0;
        for (const f of fs) {
            if (!f || f.factType !== FACT_TYPES.STAT_CHANGE_APPLY || !f.data) continue;
            const d = f.data;
            if (!d.unitUid || !d.field) continue;
            const group = d.group || 'statChange';
            if (!DECL_GROUPS.includes(group)) continue;
            if (!presentUids.has(d.unitUid)) { offRoster++; continue; }
            const k = d.unitUid + '|' + group + '|' + d.field;
            decl.set(k, (decl.get(k) || 0) + (typeof d.delta === 'number' ? d.delta : 0));
            if (d.unitName) names.set(d.unitUid, d.unitName);
        }
        const led = new Map(); // uid|group|field -> 账本合计
        for (const u of units) {
            if (!u || !u._mods) continue;
            for (const stat of Object.keys(u._mods)) {
                for (const m of (u._mods[stat] || [])) {
                    if (!m || m.op !== 'add' || !DECL_GROUPS.includes(m.group)) continue;
                    const k = u.uid + '|' + m.group + '|' + stat;
                    led.set(k, (led.get(k) || 0) + (m.value || 0));
                }
            }
        }
        if (!decl.size && !led.size) return 'skip';
        const bad = [];
        for (const k of new Set([...decl.keys(), ...led.keys()])) {
            const d = decl.get(k) || 0, l = led.get(k) || 0;
            if (Math.abs(d - l) > 1e-6) {
                const [uid, group, field] = k.split('|');
                bad.push((names.get(uid) || uid) + '/' + group + '/' + field + ' 声明' + d + ' vs 账本' + l);
            }
        }
        if (bad.length) {
            return { fail: true, msg: '声明与账本不同源：' + bad.slice(0, 3).join('；') + (bad.length > 3 ? '（共 ' + bad.length + ' 条）' : '') };
        }
        return { fail: false, msg: '声明与账本同源：核对 ' + Math.max(decl.size, led.size) + ' 组（statChange / 背水战士），0 差异' + (offRoster ? '；离场单位声明 ' + offRoster + ' 条（终局无账本，不判）' : '') };
    }
};
