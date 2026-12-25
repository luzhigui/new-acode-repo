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
// V1.2.0（2026-12-25）｜预估 5.8 KB｜P1/P2 改读统一结算事实 payload.settlement（core/225 readAttackSettlement），旧顶层 payload.dmg 已退场；P3 发动源改读 ABILITY_EXECUTED 出招账本（旧 [发] 插桩仅剩 316 单源，无法覆盖多技能卡）
// 版本 V1.1.0（2026-12-16）｜预估 5.6 KB｜P3 改口径：只拿「冷谦存活期」发动做恒等式（B-1 定案：阵亡后不再装钩、
//   死后发动不咬属预期，不再算失败）；诊断行同步改「死后 N 次发动不咬（预期，不计入账）」
// V1.0.0（2026-12-13）｜预估 5.3 KB

// tests/hit-confirmed-probe.mjs | V1.1.0 | 2026-12-16 阶段 A 定点探针：护罩挡下 vs 常规命中
export const VER = 'tests/hit-confirmed-probe.mjs V1.2.0';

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
// 阶段 B 计数插桩：316 打 [发]、345 打 [咬]（均由 B2_INSTRUMENT 门控），这里截流成计数器
process.env.B2_INSTRUMENT = '1';
const instr = { fa: {}, yao: {}, block: {}, blockReason: {}, push: {}, zero: {} };
// 窗口期探针：跟踪 SKILL_ACTIVATED 上「此刻在册的监听器数」（clearAll 会清零、register 再加）
const hookState = { count: 0 };
const rawOn = eventBus.on.bind(eventBus);
const rawClear = eventBus.clearAll.bind(eventBus);
eventBus.on = (sig, pri, fn) => {
    if (sig === SIGNAL_TYPES.SKILL_ACTIVATED) hookState.count++;
    return rawOn(sig, pri, fn);
};
eventBus.clearAll = (...a) => { hookState.count = 0; return rawClear(...a); };
// 发动时刻的存活标记：每次 [发] 记一条 {n, key, alive}；冷谦首次被观测到阵亡时打 [亡]
const faLog = [];
let lqLive = null;
let deathSeq = null;
const origErr = console.error.bind(console);
console.error = (...a) => {
    const s = String(a[0] || '');
    if (s.startsWith('[发]')) {
        const k = s.split(' ')[1] || '?';
        const alive = !!(lqLive && lqLive.alive);
        if (!alive && deathSeq === null && lqLive) {
            deathSeq = faLog.length;
            origErr(`[亡] 第 ${faLog.length} 次发动后（冷谦阵亡）`);
        }
        faLog.push({ n: faLog.length + 1, key: k, alive, r: curRound, hook: hookState.count });
        instr.fa[k] = (instr.fa[k] || 0) + 1;
    } else if (s.startsWith('[咬]')) {
        // 只数「冷谦本人」的咬：空智会偷学冷面寒铁，造成第二个执行者（同一信号咬第二口）
        const m = /^\[咬\] (\S+) skillKey=(\S+)/.exec(s);
        if (m && m[1] === '冷谦') instr.yao[m[2]] = (instr.yao[m[2]] || 0) + 1;
    } else if (s.startsWith('[拦]')) {
        // 只认冷谦本人的拦截：空智偷学的冷面寒铁会把同阵营的发动判成 camp 拦，混进来就永远对不上账
        const m = /^\[拦\] (\S+) (\S+) skillKey=(\S+)/.exec(s);
        if (m && m[2] === '冷谦') {
            instr.block[m[3]] = (instr.block[m[3]] || 0) + 1;
            const rk = `${m[1]}:${m[3]}`;
            instr.blockReason[rk] = (instr.blockReason[rk] || 0) + 1;
        }
    } else if (s.startsWith('[零]')) {
        const m = /^\[零\] (\S+) skillKey=(\S+)/.exec(s);
        if (m) instr.zero[m[2]] = (instr.zero[m[2]] || 0) + 1;
    } else if (s.startsWith('[推]')) {
        // 全通道推送计数（305 统一出口），用来抓「没被三处插桩覆盖的第 4 个发动源」
        const m = /^\[推\] (\S+) (\S*)/.exec(s);
        if (m) instr.push[m[1]] = (instr.push[m[1]] || 0) + 1;
    } else origErr(...a);
};
const cfgMod = await import('../core/201-config-5v5-test.js');
const { Unit } = await import('../core/202-unit.js');
const { SeededRNG } = await import('../infra/102-core-utils.js');
const { createRoundStepper } = await import('../core/210-battle-round.js');
await import('../tests/_lib/install-mechanics.mjs');
const { readAttackSettlement } = await import('../core/225-damage-settlement.js');

const C = cfgMod.CONFIG;
const game = await cfgMod.loadGameData();

// —— 记录信号序列（只包 emit，不改行为）——
const seq = [];
const abilityFa = [];
let curRound = 1;
const rawEmit = eventBus.emit.bind(eventBus);
eventBus.emit = (signal, payload) => {
    seq.push({ signal, payload, r: curRound });
    if (signal === SIGNAL_TYPES.ABILITY_EXECUTED && payload && payload.unit && payload.unit.camp === CAMP_TYPES.ENEMY) {
        abilityFa.push({ key: String(payload.skillKey || payload.abilityId || '?'), alive: !!(lqLive && lqLive.alive), r: curRound });
    }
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
// 六大派：空见（护罩）+ 空智（偷学）+ 灭绝师太（三击）三个发动源必须在场，其余补 2 人凑满
const enemyNames = ['空见', '空智', '灭绝师太',
    ...Object.keys(C.ENEMY_M).filter(n => !['空见', '空智', '灭绝师太'].includes(n)).slice(0, 2)];
const allyNames = ['冷谦', ...C.MING_ALL.filter(n => C.MING_M[n] && n !== '冷谦').slice(0, 4)];
const rng = new SeededRNG(Number(process.env.PROBE_SEED || 20261213));
const ally = makeTeam(allyNames, CAMP_TYPES.ALLY, rng, C.MING_M);
const lqUnit = ally.find(u => u.name === '冷谦');
lqLive = lqUnit;
const enemy = makeTeam(enemyNames, CAMP_TYPES.ENEMY, rng, C.ENEMY_M);

const state = { ally, enemy, round: 1, activeBuffs: [], allAllies: ally.map(u => u.clone()), _rng: rng };
const roundLogs = [];
for (let r = 0; r < 40; r++) {
    curRound = r + 1;
    const stepper = createRoundStepper(state, { ui: false });
    let last = null;
    for (const step of stepper) {
        if (step.log) roundLogs.push(step.log);
        // 每步结束后刷新「当回合的冷谦实例」（单位每回合是新克隆，初始引用读不到存活）
        const nextLq = (step.ally || []).find(u => u && u.name === '冷谦');
        if (nextLq) lqLive = nextLq;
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
    const hitSt = readAttackSettlement(seq[i].payload, 'hit-confirmed-probe');
    hits.push({
        dmg: hitSt.dmg,
        hpLossApplied: hitSt.hpLossApplied,
        shieldAbsorbed: hitSt.shieldAbsorbed,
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
// P1 护罩挡下（C 阶段口径）：HIT_CONFIRMED 有、dmg=0、shieldAbsorbed>0、且 AFTER_DAMAGE_APPLIED 也发（带 shielded）
const p1 = shieldHits.find(h => h.dmg === 0 && h.shieldAbsorbed > 0 && h.followedByADA);
if (p1) {
    console.log(`PASS  P1 护罩挡下：${p1.unit} → ${p1.target} ｜ dmg=0 shieldAbsorbed=${p1.shieldAbsorbed} ｜ 后续有 AFTER_DAMAGE_APPLIED（shielded）`);
} else {
    fail.push('P1');
    console.log(`FAIL  P1 护罩挡下：样本 ${shieldHits.length} 条，均不满足「dmg=0 且 shieldAbsorbed>0 且 后续有 AFTER_DAMAGE_APPLIED」`);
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

// —— P3：阶段 B 验收（按「冷谦存活期」过滤后严格相等） ——
//   死后的发动不比对：冷谦阵亡 → handler 的 `if (!self.alive) return` 必然不咬，属预期。
const aliveFa = {};
const deadFa = {};
for (const e of abilityFa) {
    const tgt = e.alive ? aliveFa : deadFa;
    tgt[e.key] = (tgt[e.key] || 0) + 1;
}
// —— P3：阶段 B 验收（账目恒等式：存活期发 = 咬 + 拦 + 零，逐发动源） ——
//   B-1 定案：冷谦阵亡后不再安装钩子，死后发动不咬属预期、不算漏咬 ⇒ 只拿 aliveFa（存活期）对账。
const keys = [...new Set([...Object.keys(aliveFa), ...Object.keys(instr.yao), ...Object.keys(instr.block), ...Object.keys(instr.zero)])].sort();
let p3ok = keys.length > 0;
const detail = [];
for (const k of keys) {
    const fa = aliveFa[k] || 0;
    const yao = instr.yao[k] || 0;
    const block = instr.block[k] || 0;
    const zero = instr.zero[k] || 0;
    const dead = deadFa[k] || 0;
    const ok = fa === yao + block + zero && (fa > 0 || dead === 0);
    if (!ok) p3ok = false;
    detail.push(`${k} ${fa}发 = ${yao}咬+${block}拦+${zero}零${dead ? `（另有死后 ${dead} 发，预期不咬）` : ''}${ok ? '✅' : '❌'}`);
}
console.log('  发动序列：' + faLog.map(e => `#${e.n}[r${e.r}${e.hook > 0 ? '' : ',钩子0'}${e.alive ? '' : ',✝'}]`).join(' ') + (deathSeq !== null ? `（观测到冷谦阵亡：第 ${deathSeq} 次发动后）` : '（冷谦全程存活）'));
const noHook = faLog.filter(e => e.hook === 0).length;
console.log(`  钩子数=0 的发动：${noHook} 条${noHook > 0 ? ' ← 窗口期确证' : ''}`);
const deadTotal = Object.values(deadFa).reduce((a, b) => a + b, 0);
if (deadTotal > 0) console.log(`  死后 ${deadTotal} 次发动不咬（预期，B-1：阵亡后不再装钩，不计入账）`);
if (p3ok) {
    console.log(`PASS  P3 ${detail.join('｜')}`);
} else {
    fail.push('P3');
    console.log(`FAIL  P3 ${detail.join('｜')}`);
}
// 诊断口（仅输出，不参与判绿）：推送总量 vs 三处插桩、以及拦截原因分布
console.log(`  推送[推] ${JSON.stringify(instr.push)} ｜ 插桩[发] ${JSON.stringify(instr.fa)} ｜ 拦截原因 ${JSON.stringify(instr.blockReason)}`);

const passCount = 3 - fail.length;
console.log(fail.length === 0 ? `\nRESULT: PASS（${passCount}/3）` : `\nRESULT: FAIL（${fail.join(',')}）`);

process.exit(fail.length === 0 ? 0 : 1);
