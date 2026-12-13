// tests/hit-confirmed-probe.mjs — 阶段 A 定点探针：护罩挡下 vs 常规命中，HIT_CONFIRMED 与 AFTER_DAMAGE_APPLIED 的关系
//
// 验两件事（对应任务书 A4）：
//   P1 护罩挡下那一击：HIT_CONFIRMED 有（dmg=0、shieldAbsorbed>0），紧邻后续不出现 AFTER_DAMAGE_APPLIED
//   P2 常规命中那一击：两条都有，shieldAbsorbed=0、dmg>0
//
// 做法：不新建战斗装置，复用 tests/smoke-headless.mjs 的环境垫片 + 生产装配入口（tests/_lib/install-mechanics.mjs），
//   六大派侧强制放「空见」，再包一层 eventBus.emit 记录信号序列，按「HIT_CONFIRMED 之后 3 条信号」判相邻关系。
//
// 用法：node tests/hit-confirmed-probe.mjs
// 退出码：0 = 两条断言全过；1 = 有失败
//
// 版本 V1.0.0（2026-12-13）｜预估 5.3 KB

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
globalThis.self = globalThis;   // modules/341 用了裸 self（浏览器全局），Node 侧必须垫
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

const { eventBus } = await import('../infra/101-event-bus.js');
const { SIGNAL_TYPES, CAMP_TYPES } = await import('../infra/106-battle-enums.js');
const cfgMod = await import('../core/201-config-5v5-test.js');
const { Unit } = await import('../core/202-unit.js');
const { SeededRNG } = await import('../infra/102-core-utils.js');
const { createRoundStepper } = await import('../core/210-battle-round.js');
await import('../tests/_lib/install-mechanics.mjs');

const C = cfgMod.CONFIG;
const game = await cfgMod.loadGameData();

// —— 记录信号序列（只包 emit，不改行为）——
const seq = [];
let curRound = 1;
const rawEmit = eventBus.emit.bind(eventBus);
eventBus.emit = (signal, payload) => {
    seq.push({ signal, payload, r: curRound });
    return rawEmit(signal, payload);
};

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

// 六大派：空见必须在场（护罩来源）；其余从 ENEMY_M 里挑 4 个
const enemyNames = ['空见', ...Object.keys(C.ENEMY_M).filter(n => n !== '空见').slice(0, 4)];
const allyNames = ['冷谦', ...C.MING_ALL.filter(n => C.MING_M[n] && n !== '冷谦').slice(0, 4)];
const rng = new SeededRNG(20261213);
const ally = makeTeam(allyNames, CAMP_TYPES.ALLY, rng, C.MING_M);
const lqUnit = ally.find(u => u.name === '冷谦');
const enemy = makeTeam(enemyNames, CAMP_TYPES.ENEMY, rng, C.ENEMY_M);

const state = { ally, enemy, round: 1, activeBuffs: [], allAllies: ally.map(u => u.clone()), _rng: rng };
const roundLogs = [];
for (let r = 0; r < 40; r++) {
    const stepper = createRoundStepper(state, { ui: false });
    let last = null;
    for (const step of stepper) {
        if (step.log) roundLogs.push(step.log);
        if (step.winner) { last = step; break; }
        last = step;
    }
    if (!last) break;
    state.ally = last.ally; state.enemy = last.enemy; state.round = last.round || (r + 2);
    if (last.winner) break;
}

// —— 分析：HIT_CONFIRMED 之后 3 条信号内是否出现 AFTER_DAMAGE_APPLIED ——
const hits = [];
for (let i = 0; i < seq.length; i++) {
    if (seq[i].signal !== SIGNAL_TYPES.HIT_CONFIRMED) continue;
    const next = seq.slice(i + 1, i + 4).map(s => s.signal);
    hits.push({
        dmg: seq[i].payload.dmg,
        hpLossApplied: seq[i].payload.hpLossApplied,
        shieldAbsorbed: seq[i].payload.shieldAbsorbed,
        immune: seq[i].payload.immune,
        followedByADA: next.includes(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED),
        unit: seq[i].payload.unit && seq[i].payload.unit.name,
        target: seq[i].payload.target && seq[i].payload.target.name
    });
}

const fail = [];
const shieldHits = hits.filter(h => h.immune === true);
const normalHits = hits.filter(h => h.immune === false);

console.log(`\n=== HIT_CONFIRMED 探针 ｜ 共 ${hits.length} 次打中（护罩挡下 ${shieldHits.length} / 常规 ${normalHits.length}）===`);

// P1 护罩挡下
const p1 = shieldHits.find(h => h.dmg === 0 && h.shieldAbsorbed > 0 && !h.followedByADA);
if (p1) {
    console.log(`PASS  P1 护罩挡下：${p1.unit} → ${p1.target} ｜ dmg=0 shieldAbsorbed=${p1.shieldAbsorbed} ｜ 后续无 AFTER_DAMAGE_APPLIED`);
} else {
    fail.push('P1');
    console.log(`FAIL  P1 护罩挡下：样本 ${shieldHits.length} 条，均不满足「dmg=0 且 shieldAbsorbed>0 且 后续无 AFTER_DAMAGE_APPLIED」`);
    for (const h of shieldHits.slice(0, 3)) console.log(`      反例：${h.unit} → ${h.target} dmg=${h.dmg} absorbed=${h.shieldAbsorbed} followedByADA=${h.followedByADA}`);
}

// P2 常规命中
const p2 = normalHits.find(h => h.dmg > 0 && h.shieldAbsorbed === 0 && h.followedByADA);
if (p2) {
    console.log(`PASS  P2 常规命中：${p2.unit} → ${p2.target} ｜ dmg=${Math.round(p2.dmg)} 实扣=${Math.round(p2.hpLossApplied)} shieldAbsorbed=0 ｜ 后续有 AFTER_DAMAGE_APPLIED`);
} else {
    fail.push('P2');
    console.log(`FAIL  P2 常规命中：样本 ${normalHits.length} 条，均不满足「dmg>0 且 shieldAbsorbed=0 且 后续有 AFTER_DAMAGE_APPLIED」`);
    for (const h of normalHits.slice(0, 3)) console.log(`      反例：${h.unit} → ${h.target} dmg=${h.dmg} absorbed=${h.shieldAbsorbed} followedByADA=${h.followedByADA}`);
}

// —— P3：阶段 B 验收——冷谦咬的次数 === 空见推 SKILL_ACTIVATED(kongJianShield) 的次数 ——
const shieldActivations = seq.filter(s => s.signal === SIGNAL_TYPES.SKILL_ACTIVATED
    && s.payload && s.payload.skillKey === 'kongJianShield').length;
// 咬次数改成从「成长账」反推，不数战报文本：冷谦每咬一次固定抽 2 次成长
//   （mods 三条 + 闪避 state 一条，可重复），所以 咬次数 = (mods 条数 + 闪避档数) / 2。
//   数战报文本会漏——反噬播报进的是空见那一路的 outLog，不保证落在 step.log 里。
const lqSkill = ((game.characters['冷谦'] || {}).skills || {}).lengMianHanTie || {};
const growDodge = (lqSkill.params || {}).growDodge || 1;
const growMods = ['atk', 'def', 'maxHp'].reduce((n, k) =>
    n + ((((lqUnit && lqUnit._mods) || {})[k] || []).filter(m => m && m.group === 'lengQianGrow').length), 0);
const dodgePicks = Math.round((((lqUnit && lqUnit.state) || {})._lengQianDodge || 0) / growDodge);
const bites = Math.round((growMods + dodgePicks) / 2);
if (shieldActivations > 0 && bites === shieldActivations) {
    console.log(`PASS  P3 冷谦咬 ${bites} 次 = 空见挂护罩 ${shieldActivations} 次`);
} else {
    fail.push('P3');
    console.log(`FAIL  P3 冷谦咬 ${bites} 次 ≠ 空见挂护罩 ${shieldActivations} 次`);
    // 诊断：逐条列出挂护罩发生在第几回合、当时冷谦是否还活着（定位少咬的那一口）
    for (const s of seq.filter(x => x.signal === SIGNAL_TYPES.SKILL_ACTIVATED && x.payload.skillKey === 'kongJianShield')) {
        console.log(`      护罩发动 r=${s.r} ｜ 冷谦 alive=${lqUnit ? lqUnit.alive : 'null'}`);
    }
}

const passCount = 3 - fail.length;
console.log(fail.length === 0 ? `\nRESULT: PASS（${passCount}/3）` : `\nRESULT: FAIL（${fail.join(',')}）`);

process.exit(fail.length === 0 ? 0 : 1);
