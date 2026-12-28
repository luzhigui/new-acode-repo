export const VER = 'tests/health-rules/9164-d10-mod-lifecycle.js V1.0.0';
const SPEC = {
    holyFlame: { op: 'mul', ttl: 'round' },
    soulDrain: { op: 'mul', ttl: 'round' },
    unity: { op: 'mul', ttl: 'round' },
    lastStand: { op: 'mul', ttl: 'permanent' },
    brotherLastStand: { op: 'mul', ttl: 'permanent' },
    lastStandWarrior: { op: 'add', ttl: 'permanent' },
    brotherLastStandWarrior: { op: 'add', ttl: 'permanent' },
    brotherLastStandWarriorGrow: { op: 'add', ttl: 'permanent' },
    flyerKill: { op: 'add', ttl: 'permanent' }
};
export const rule321 = {
    group: '词条装备与套装',
    name: '词条生命周期与机制语义一致',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE) {
        const tail = [...(afterA || []), ...(afterE || [])];
        if (!tail.some((u) => u && u._mods)) return 'skip';
        const bad = [];
        let checked = 0, skipped = 0;
        for (const u of tail) {
            if (!u || !u._mods || typeof u._mods !== 'object') continue;
            const who = u.name || u.uid;
            for (const stat of Object.keys(u._mods)) {
                for (const m of (u._mods[stat] || [])) {
                    if (!m) continue;
                    const spec = SPEC[m.group];
                    if (!spec) { skipped++; continue; }
                    checked++;
                    if (m.op !== spec.op) {
                        bad.push(`${who} ${stat}（${m.group}）op=${String(m.op)}，应为 ${spec.op}`);
                    }
                    if (m.ttl !== spec.ttl) {
                        bad.push(`${who} ${stat}（${m.group}）ttl=${String(m.ttl)}，应为 ${spec.ttl}`);
                    }
                }
            }
        }
        if (checked === 0) return 'skip';
        if (bad.length) {
            return { fail: true, msg: '词条生命周期与机制语义不符：' + bad.slice(0, 4).join('；') + (bad.length > 4 ? `（共 ${bad.length} 条）` : '') };
        }
        return { fail: false, msg: `词条生命周期一致：比对 ${checked} 条（表外 ${skipped} 条不判）` };
    }
};
