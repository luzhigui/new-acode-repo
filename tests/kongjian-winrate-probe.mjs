// tests/kongjian-winrate-probe.mjs — 空见在场 vs 不在场的胜率探针（同种子两两配对）
//
// A 组：六大派阵容含空见（空见 + 空智 + 灭绝师太 + 另 2 人 = 5 人）
// B 组：不含空见，第 5 人换空性（同为六大派·少林普通兵，m=100），其余 4 人完全相同（5 人）
//   —— 两组都是 5v5，只有「空见 / 空性」这一格不同，差量才是空见的纯贡献。
// 明教侧两组完全相同（冷谦 + 4 人），只换敌方阵容。
// 各 100 局，seed 序列固定（A/B 同 seed 成对跑），统计：
//   ① 六大派胜率（A/B）② 平均回合数（A/B）③ A 组里冷谦平均咬次数（B2_INSTRUMENT 的 [咬] 计数）
//
// 只读探针：不改任何主代码；胜率差 > 5 个百分点只打印一行 WARN。
// 用法：node tests/kongjian-winrate-probe.mjs
// 退出码：0 = 跑完（含 WARN）；1 = 跑挂
//
// 版本 V1.1.0（2026-12-13）｜预估 7.2 KB

// tests/kongjian-winrate-probe.mjs | V1.1.0 | 2026-12-13 空见在场 vs 不在场胜率探针
export const VER = 'tests/kongjian-winrate-probe.mjs V1.1.0';

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// 环境垫片：与 tests/smoke-headless.mjs / hit-confirmed-probe.mjs 同款（modules/341 用了裸 self）
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.localStorage = {
    _d: new Map(),
    getItem(k) { return this._d.has(k) ? this._d.get(k) : null; },
    setItem(k, v) { this._d.set(k, String(v)); },
    removeItem(k) { this._d.delete(k); }
};
globalThis.fetch = async (url) => {
    let p = typeof url === 'string' ? url : (url.pathname || String(url));
    p = decodeURIComponent(p);
    if (!/^[A-Za-z]:[\\/]/.test(p)) {
        const m = p.replace(/\\/g, '/').match(/(?:^|\/)(content\/.+)$/);
        p = m ? join(ROOT, m[1]) : join(ROOT, p.replace(/^\/+/, ''));
    }
    const text = readFileSync(p, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text) };
};

// 咬次数插桩：modules/345 的 [咬] 行由 B2_INSTRUMENT 门控，必须在 import 机制前设好
process.env.B2_INSTRUMENT = '1';
let biteCount = 0;          // 当前局冷谦本人的咬次数（runGame 内清零）
const origErr = console.error.bind(console);
console.error = (...a) => {
    const s = String(a[0] || '');
    if (s.startsWith('[咬]')) {
        // 只数冷谦本人：空智偷学冷面寒铁会造成第二个执行者，混进来账就不对
        const m = /^\[咬\] (\S+) skillKey=(\S+)/.exec(s);
        if (m && m[1] === '冷谦') biteCount++;
        return;
    }
    if (s.startsWith('[发]') || s.startsWith('[拦]') || s.startsWith('[零]') || s.startsWith('[推]')) return;
    origErr(...a);
};

const cfgMod = await import('../core/201-config-5v5-test.js');
const { Unit } = await import('../core/202-unit.js');
const { SeededRNG } = await import('../infra/102-core-utils.js');
const { createRoundStepper } = await import('../core/210-battle-round.js');
const { CAMP_TYPES } = await import('../infra/106-battle-enums.js');
await import('../tests/_lib/install-mechanics.mjs');

const C = cfgMod.CONFIG;
const game = await cfgMod.loadGameData();

function roleOf(name, rng) {
    const tags = (game.characters[name] || {}).tags || [];
    const hit = tags.find(t => C.ROLES.includes(t));
    return hit || C.ROLES[rng.nextInt(0, C.ROLES.length - 1)];
}
function makeTeam(names, camp, rng, mTable) {
    return names.map((name, i) => {
        const u = new Unit(name, (mTable && mTable[name]) || 100, roleOf(name, rng), camp);
        u.init(rng); u.applyBonus(); u.pos = i + 1;
        return u;
    });
}

// 阵容：明教侧固定（冷谦在场，才能数咬）；六大派 A 组比 B 组多一个空见
const allyNames = ['冷谦', ...C.MING_ALL.filter(n => C.MING_M[n] && n !== '冷谦').slice(0, 4)];
const otherEnemy4 = ['空智', '灭绝师太',
    ...Object.keys(C.ENEMY_M).filter(n => !['空见', '空智', '灭绝师太', '空性'].includes(n)).slice(0, 2)];
const GROUP_A_ENEMY = ['空见', ...otherEnemy4];   // 5 人（含空见）
const GROUP_B_ENEMY = ['空性', ...otherEnemy4];   // 5 人（同 4 人 + 空性顶替空见）

function runGame(enemyNames, seed) {
    biteCount = 0;
    const rng = new SeededRNG(seed);
    const ally = makeTeam(allyNames, CAMP_TYPES.ALLY, rng, C.MING_M);
    const enemy = makeTeam(enemyNames, CAMP_TYPES.ENEMY, rng, C.ENEMY_M);
    const state = { ally, enemy, round: 1, activeBuffs: [], allAllies: ally.map(u => u.clone()), _rng: rng };
    let winner = null, roundCount = 0;
    for (let r = 0; r < 40 && !winner; r++) {
        const stepper = createRoundStepper(state, { ui: false });
        let last = null;
        for (const step of stepper) {
            if (step.winner) { winner = step.winner; last = step; break; }
            last = step;
        }
        if (!last) break;
        state.ally = last.ally; state.enemy = last.enemy; state.round++;
        roundCount++;
    }
    return { winner, roundCount, bites: biteCount };
}

const GAMES = 100;
const BASE_SEED = Number(process.env.WINRATE_BASE_SEED || 20261213);
const a = { win: 0, draw: 0, rounds: 0, bites: 0 };
const b = { win: 0, draw: 0, rounds: 0, bites: 0 };
let crashed = 0;

for (let i = 0; i < GAMES; i++) {
    const seed = BASE_SEED + i;      // 同种子两两配对：A/B 共用一条 seed 序列
    try {
        const ra = runGame(GROUP_A_ENEMY, seed);
        if (ra.winner === '六大派') a.win++; else if (ra.winner === '平局' || !ra.winner) a.draw++;
        a.rounds += ra.roundCount;
        a.bites += ra.bites;
        const rb = runGame(GROUP_B_ENEMY, seed);
        if (rb.winner === '六大派') b.win++; else if (rb.winner === '平局' || !rb.winner) b.draw++;
        b.rounds += rb.roundCount;
    } catch (e) {
        crashed++;
        if (crashed <= 3) origErr(`  seed=${seed} 异常: ${e.message}`);
    }
}

const pct = (n) => (n / GAMES * 100);
const aPct = pct(a.win), bPct = pct(b.win);
const aRounds = a.rounds / GAMES, bRounds = b.rounds / GAMES;
const aBites = a.bites / GAMES;

console.log(`\n=== 空见胜率探针 ｜ 各 ${GAMES} 局（seed ${BASE_SEED}…${BASE_SEED + GAMES - 1}，A/B 同种子配对）===`);
console.log(`A 组（六大派含空见，${GROUP_A_ENEMY.length} 人）：${GROUP_A_ENEMY.join('、')}`);
console.log(`B 组（不含空见，${GROUP_B_ENEMY.length} 人）：${GROUP_B_ENEMY.join('、')}`);
console.log(`明教侧（两组相同）：${allyNames.join('、')}`);
console.log('');
console.log('| 组 | 六大派胜率 | 平/未决 | 平均回合数 | 冷谦平均咬次数 |');
console.log('|---|---|---|---|---|');
console.log(`| A（含空见） | ${aPct.toFixed(1)}%（${a.win}/${GAMES}） | ${a.draw} | ${aRounds.toFixed(1)} | ${aBites.toFixed(2)} |`);
console.log(`| B（不含空见，空性顶替） | ${bPct.toFixed(1)}%（${b.win}/${GAMES}） | ${b.draw} | ${bRounds.toFixed(1)} | —（只数 A 组） |`);
console.log('');

const diff = Math.abs(aPct - bPct);
if (diff > 5) console.log(`WARN 胜率差 ${diff.toFixed(1)} 点 > 5`);
if (crashed > 0) {
    console.log(`\n异常 ${crashed} 局（见上）`);
    process.exit(1);
}
console.log('\nRESULT: DONE');
process.exit(0);
