export const VER = 'tests/smoke-headless.mjs V1.4.0';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { installEventBusErrorTrap, formatEventBusErrors } from './_lib/eventbus-error-guard.mjs';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
globalThis.localStorage = {
    _d: new Map(),
    getItem(k) { return this._d.has(k) ? this._d.get(k) : null; },
    setItem(k, v) { this._d.set(k, String(v)); },
    removeItem(k) { this._d.delete(k); }
};
globalThis.fetch = async (url) => {
    let p = typeof url === 'string' ? url : (url.pathname || String(url));
    p = decodeURIComponent(p);
    if (/^[A-Za-z]:[\\/]/.test(p)) { /* 已是绝对路径 */ }
    else {
        const m = p.replace(/\\/g, '/').match(/(?:^|\/)(content\/.+)$/);
        p = m ? join(ROOT, m[1]) : join(ROOT, p.replace(/^\/+/, ''));
    }
    const text = readFileSync(p, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text) };
};
const fail = [];
const ok = (name) => console.log(`  ✅ ${name}`);
const bad = (name, e) => { fail.push(name); console.log(`  ❌ ${name}\n     ${e && e.message ? e.message : e}`); };
console.log('\n=== 1. 模块加载 ===');
let mods = {};
const toLoad = {
    enums: 'infra/106-battle-enums.js',
    bus: 'infra/101-event-bus.js',
    utils: 'infra/102-core-utils.js',
    clock: 'infra/103-clock.js',
    contract: 'infra/107-fact-contract.js',
    cfg: 'core/201-config-5v5.js',
    unit: 'core/202-unit.js',
    round: 'core/210-battle-round.js',
    stateKeys: 'core/218-state-keys.js',
    store: 'modules/306-battle-store.js',
    elites: 'modules/302-elite-skills.js',       // 副作用 import：注册 damageModifiers / xiaoHexEnhance 等 query
    mechanics: 'tests/_lib/install-mechanics.mjs',
    renderer: 'player/510-renderer.js',
    stageActions: 'render/402-stage-actions.js',
    factRenderer: 'render/401-fact-renderer.js'
};
for (const [k, rel] of Object.entries(toLoad)) {
    try { mods[k] = await import(`../${rel}`); ok(rel); }
    catch (e) { bad(rel, e); }
}
if (fail.length) { console.log(`\n加载阶段就挂了，中止。失败 ${fail.length} 项\n`); process.exit(1); }
console.log('\n=== 2. 数据 + 契约 ===');
let game = null;
try { await mods.cfg.loadHexEnhanceData(); ok('hexEnhance 数据加载 (content/201)'); }
catch (e) { bad('hexEnhance 数据加载', e); }
try { game = await mods.cfg.loadGameData(); ok(`gameData 加载 (${mods.cfg.CONFIG.MING_ALL.length} 明教 / ${Object.keys(game.characters).length} 角色)`); }
catch (e) { bad('gameData 加载', e); }
if (game) {
    const names = Object.keys(game.characters);
    const missingNamed = names.filter(n => game.characters[n].named === undefined);
    if (missingNamed.length) bad(`characters 缺 named 字段 ${missingNamed.length} 条`,
        `${missingNamed.slice(0, 10).join(', ')}${missingNamed.length > 10 ? ' …' : ''}（每条必须显式写 true/false）`);
    else ok(`characters ${names.length} 条 named 字段齐全（true ${names.filter(n => game.characters[n].named === true).length} / false ${names.filter(n => game.characters[n].named === false).length}）`);
}
try {
    const specs = Object.keys(mods.contract.FACT_SPECS);
    const map = mods.contract.buildRendererMap(mods.factRenderer);
    const missing = specs.filter(t => typeof map[t] !== 'function');
    if (missing.length) bad(`FACT_SPECS→渲染器映射 (缺 ${missing.length})`, missing.slice(0, 5).join(', '));
    else ok(`FACT_SPECS ${specs.length} 条，渲染映射完整`);
} catch (e) { bad('FACT_SPECS 映射', e); }
console.log('\n=== 3. 真跑战斗 ===');
const busTrap = installEventBusErrorTrap();
const { Unit } = mods.unit;
const { CAMP_TYPES, ROLE_TYPES } = mods.enums;
const { SeededRNG } = mods.utils;
function roleOf(name, rng) {
    const ch = game.characters[name];
    const tags = (ch && ch.tags) || [];
    const hit = tags.find(t => mods.cfg.CONFIG.ROLES.includes(t));
    if (hit) return hit;
    return mods.cfg.CONFIG.ROLES[rng.nextInt(0, mods.cfg.CONFIG.ROLES.length - 1)];
}
function makeTeam(names, camp, rng, mTable) {
    return names.map((name, i) => {
        const role = roleOf(name, rng);
        const m = (mTable && mTable[name]) || 100;
        const u = new Unit(name, m, role, camp);
        u.init(rng);
        u.applyBonus();
        u.pos = i + 1;
        return u;
    });
}
const rounds = Number(process.argv[2] || 20);
let ran = 0, decided = 0, errors = 0, maxRounds = 0;
for (let seed = 1; seed <= rounds; seed++) {
    try {
        const rng = new SeededRNG(seed * 7919);
        const allyNames = mods.cfg.CONFIG.MING_ALL.filter(n => mods.cfg.CONFIG.MING_M[n]).slice(0, 5);
        const enemyNames = Object.keys(mods.cfg.CONFIG.ENEMY_M).slice(-9, -4);
        const ally = makeTeam(allyNames, CAMP_TYPES.ALLY, rng, mods.cfg.CONFIG.MING_M);
        const enemy = makeTeam(enemyNames, CAMP_TYPES.ENEMY, rng, mods.cfg.CONFIG.ENEMY_M);
        if (ally.length < 5 || enemy.length < 5) throw new Error(`阵容不足 ally=${ally.length} enemy=${enemy.length}`);
        const state = {
            ally, enemy, round: 1,
            activeBuffs: [],
            allAllies: ally.map(u => u.clone()),
            _rng: rng
        };
        let steps = 0, winner = null, roundCount = 0;
        for (let r = 0; r < 40 && !winner; r++) {
            const stepper = mods.round.createRoundStepper(state, { ui: false });
            let last = null;
            for (const step of stepper) {
                steps++;
                last = step;
                if (step.winner) { winner = step.winner; break; }
            }
            if (!last) break;
            state.ally = last.ally;
            state.enemy = last.enemy;
            state.round++;
            roundCount++;
            const all = [...last.ally, ...last.enemy];
            const uids = new Set(all.map(u => u.uid));
            if (uids.size !== all.length) throw new Error(`第${state.round}回合 uid 重复`);
            for (const u of all) {
                if (Number.isNaN(u.hp)) throw new Error(`${u.name} hp=NaN`);
                if (u.hp < 0) throw new Error(`${u.name} hp<0 (${u.hp})`);
            }
        }
        ran++;
        if (winner) decided++;
        maxRounds = Math.max(maxRounds, roundCount);
    } catch (e) {
        errors++;
        if (errors <= 3) console.log(`  ❌ seed=${seed}: ${e.message}`);
    }
}
if (errors === 0) ok(`${ran} 局全部跑完，无异常`);
else bad(`${errors}/${rounds} 局抛异常`, '见上');
const busErrs = busTrap.drain();
if (busErrs.length) bad('引擎信号处理抛错（被 EventBus 吞掉）', formatEventBusErrors(busErrs));
else ok('引擎信号处理无异常（无被吞掉的监听器错误）');
if (ran > 0 && decided === 0) bad('胜负收敛', `${ran} 局无一场分出胜负（疑似死循环或判定失效）`);
else if (ran > 0) ok(`${decided}/${ran} 局分出胜负，最长 ${maxRounds} 回合`);
console.log('\n=== 4. 播放层函数存在性（防"删了还在调"）===');
const need = ['appendLogHTML', 'appendLogElement', 'autoScrollLog', 'updateRoundDisplay',
    'renderSeparator', 'renderVictoryLine', 'setBtnDisabled', 'setBtnText', 'initRenderer',
    'initLogScrollControls', 'showScoreFloat', 'findUnitByUid'];
const missingFn = need.filter(n => typeof mods.renderer[n] !== 'function');
if (missingFn.length) bad('player/47 导出缺失', missingFn.join(', '));
else ok(`player/47 的 ${need.length} 个导出齐全`);
const gone = ['renderRoundStart', 'renderRoundEnd', 'renderInfoLine'];
const stillThere = gone.filter(n => typeof mods.renderer[n] === 'function');
if (stillThere.length) console.log(`  ℹ️ 仍存在（预期已删）: ${stillThere.join(', ')}`);
else ok('已删的 3 个死函数确认不存在');
console.log(fail.length === 0
    ? '\n🎉 冒烟全部通过\n'
    : `\n💥 失败 ${fail.length} 项: ${fail.join(' / ')}\n`);
process.exit(fail.length === 0 ? 0 : 1);
