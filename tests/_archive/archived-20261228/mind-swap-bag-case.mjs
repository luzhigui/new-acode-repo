#!/usr/bin/env node
export const VER = 'tests/_archive/archived-20261228/mind-swap-bag-case.mjs V1.0.0';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
globalThis.fetch = async (url) => {
    const p = fileURLToPath(new URL(url));
    return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
async function main() {
    const [{ loadGameData }, { setBattleRng }, { applyMindControl_Normal }, { rule311 }, { FACT_TYPES, CAMP_TYPES }] = await Promise.all([
        import('../core/201-config-5v5.js'),
        import('../core/214-battle-shared.js'),
        import('../modules/358-hex-effect-impls.js'),
        import('./health-rules/9157-mind-swap-bag-exclusion.js'),
        import('../infra/106-battle-enums.js')
    ]);
    await loadGameData();
    setBattleRng({ nextInt: (lo) => lo, next: () => 0 });
    const mk = (uid, name, pos, camp, state) => ({
        uid, name, pos, camp, alive: true, hp: 100, maxHp: 100, isHorse: false, role: '战士',
        state: Object.assign({}, state || {})
    });
    const holder = mk('holder', '张三丰', 1, CAMP_TYPES.ALLY, {});
    const caster = mk('caster', '说不得', 2, CAMP_TYPES.ALLY, {});
    const ally2 = mk('a2', '明教弟子', 3, CAMP_TYPES.ALLY, {});
    const bagged = mk('bagged', '敌人甲', 1, CAMP_TYPES.ENEMY, { _untargetable: true, _stunned: true });
    const e2 = mk('e2', '敌人乙', 2, CAMP_TYPES.ENEMY, {});
    const e3 = mk('e3', '敌人丙', 3, CAMP_TYPES.ENEMY, {});
    const allySide = [holder, caster, ally2];
    const enemySide = [bagged, e2, e3];
    const POS = [[holder, 1], [caster, 2], [ally2, 3], [bagged, 1], [e2, 2], [e3, 3]];
    function run(bagVisible) {
        for (const [u, p] of POS) u.pos = p;
        caster.state._inBag = bagVisible
            ? { targetUid: bagged.uid, mode: 'capture', casterUid: caster.uid, casterName: caster.name, ready: true }
            : null;
        const facts = [];
        applyMindControl_Normal(holder, allySide, enemySide, facts);
        const swap = facts.find(f => f && f.factType === FACT_TYPES.MIND_CONTROL_SWAP && f.data && f.data.side === CAMP_TYPES.ENEMY);
        const announce = {
            factType: FACT_TYPES.SKILL_ANNOUNCE,
            data: { skillName: '布袋', note: `🛍️ 装袋：说不得 把 ${bagged.name} 装进布袋`, floatUid: bagged.uid, camp: CAMP_TYPES.ALLY }
        };
        const fed = [announce].concat(swap ? [swap] : []);
        return { facts, swap, fed, judged: rule311.test(null, [], null, null, null, null, fed) };
    }
    const on = run(true);
    const off = run(false);
    const checks = [];
    const onSwapUids = on.swap ? on.swap.data.swaps.map(s => s.uid) : [];
    const offSwapUids = off.swap ? off.swap.data.swaps.map(s => s.uid) : [];
    checks.push(['开排除：袋中单位不进 swaps[]', !onSwapUids.includes(bagged.uid), '实际 swaps=' + JSON.stringify(onSwapUids)]);
    checks.push(['开排除：规则311 判绿', on.judged === 'skip' || (on.judged && on.judged.fail === false), '实际=' + JSON.stringify(on.judged)]);
    checks.push(['关排除（旧代码）：袋中单位进 swaps[]', offSwapUids.includes(bagged.uid), '实际 swaps=' + JSON.stringify(offSwapUids)]);
    checks.push(['关排除（旧代码）：规则311 判红（有牙）', !!(off.judged && off.judged.fail === true), '实际=' + JSON.stringify(off.judged)]);
    let bad = 0;
    for (const [label, ok, detail] of checks) {
        console.log((ok ? '✅ ' : '❌ ') + label + ' | ' + detail);
        if (!ok) bad++;
    }
    console.log('mind-swap-bag-case: ' + (checks.length - bad) + '/' + checks.length + ' 通过');
    process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error('mind-swap-bag-case 异常：', e); process.exit(1); });
