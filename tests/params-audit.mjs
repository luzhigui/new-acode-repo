import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';
export const VER = 'tests/params-audit.mjs V1.0.1';
const root = path.resolve(path.dirname(url.fileURLToPath(import.meta.url)), '..');
globalThis.fetch = async () => new Response(fs.readFileSync(path.join(root, 'content/001-game-data.json'), 'utf8'));
await import('./_lib/install-mechanics.mjs');
const { loadGameData, getGameData } = await import('../core/201-config-5v5.js');
await loadGameData();
const gd = getGameData();
if (!gd || !gd.characters) { console.error('FATAL: 001 加载失败'); process.exit(1); }
const { installFromGameData } = await import('../core/216-skill-mechanisms.js');
const { installMechanicByType } = await import('../core/219-mechanic-registry.js');
const { eventBus } = await import('../infra/101-event-bus.js');
const { CAMP_TYPES, MECHANIC_TYPES } = await import('../infra/106-battle-enums.js');
const mk = (name, camp) => ({ name, camp, alive: true, state: { _baseAtk: 100, _baseDef: 50, _baseMaxHp: 1000 }, uid: name });
const chars = gd.characters;
const names = Object.keys(chars);
const declared = [];   // [name, type, camp]
for (const [name, c] of Object.entries(chars)) {
    if (Array.isArray(c.mechanics)) for (const m of c.mechanics) if (m && m.type) declared.push([name, m.type, m.camp]);
}
console.log(`审计范围: ${names.length} 单位 / ${declared.length} 条机制声明`);
const reds = [];
const run = (label, fn) => {
    try { fn(); } catch (e) {
        const msg = String(e && e.message || e);
        reds.push(`${label} → ${msg.split('\n')[0]}`);
    }
};
for (const [name, type] of declared) {
    for (const side of ['A', 'B']) {
        const unit = mk(name, side === 'A' ? CAMP_TYPES.ALLY : CAMP_TYPES.ENEMY);
        const A = side === 'A' ? [unit] : [];
        const B = side === 'B' ? [unit] : [];
        run(`开局安装 ${name}.${type} @${side}`, () => installFromGameData(eventBus, A, B, [], gd));
    }
}
const stealers = names.filter(n => Array.isArray(chars[n].mechanics) && chars[n].mechanics.some(m => m && (m.type === MECHANIC_TYPES.STEAL_SKILL || m.type === 'stealSkill')));
if (stealers.length === 0) stealers.push('空智');   // 兜底：偷学机制唯一宿主
const mechanicsPool = declared.filter(([n, t]) => t !== MECHANIC_TYPES.STEAL_SKILL && t !== MECHANIC_TYPES.WU_CHI && t !== 'stealSkill' && t !== 'wuChi');
let combos = 0;
for (const stealer of stealers) {
    const unit = mk(stealer, CAMP_TYPES.ENEMY);
    const A = mechanicsPool.map(([n]) => mk(n, CAMP_TYPES.ALLY));
    const B = [unit];
    const selfCfg = chars[stealer];
    for (const [from, type] of mechanicsPool) {
        combos++;
        const originCfg = chars[from];
        const originMech = Array.isArray(originCfg.mechanics) ? originCfg.mechanics.find(m => m && m.type === type) : null;
        const undo = [];
        const hadSkill = selfCfg.skills && Object.prototype.hasOwnProperty.call(selfCfg.skills, type);
        if (originCfg.skills && originCfg.skills[type] && selfCfg.skills) {
            const prev = selfCfg.skills[type];
            selfCfg.skills[type] = originCfg.skills[type];
            undo.push(() => { if (hadSkill) selfCfg.skills[type] = prev; else delete selfCfg.skills[type]; });
        }
        if (originMech && Array.isArray(selfCfg.mechanics)) {
            const i = selfCfg.mechanics.findIndex(m => m && m.type === type);
            const prev = i >= 0 ? selfCfg.mechanics[i] : null;
            if (i >= 0) selfCfg.mechanics[i] = originMech; else selfCfg.mechanics.push(originMech);
            undo.push(() => { if (i >= 0) selfCfg.mechanics[i] = prev; else { const j = selfCfg.mechanics.findIndex(m => m && m.type === type); if (j >= 0) selfCfg.mechanics.splice(j, 1); } });
        }
        try {
            installMechanicByType(eventBus, type, A, B, [], { ...originMech, name: stealer, camp: CAMP_TYPES.ENEMY, stolenFrom: from, stolenBy: stealer, type });
        } catch (e) {
            const msg = String(e && e.message || e);
            reds.push(`偷学 ${stealer} 偷 ${from}.${type} → ${msg.split('\n')[0]}`);
        } finally {
            for (const u of undo.reverse()) u();
        }
    }
}
if (reds.length) {
    console.error(`\n✗ 红 ${reds.length} 条:`);
    reds.forEach(r => console.error('  ' + r));
    process.exit(1);
} else {
    console.log(`✓ 全绿: 开局安装 ${declared.length}×2 全过, 偷学组合 ${combos} 全过 — 无缺参、无未知机制`);
}
