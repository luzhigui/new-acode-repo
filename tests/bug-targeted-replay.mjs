// tests/bug-targeted-replay.mjs — 定向回放覆盖自检：强制 carry 空 5 号位，专测「雄鹰/雌鹰」稀有组合
// 解决：常规 18 场基线抽不到 carry 鹰局，规则 skip 被误当 pass 的盲区。
// 跑法：node tests/bug-targeted-replay.mjs → 至少 1 场命中雄鹰/雌鹰且 9183 不红则 EXIT=0；没抽到也算 FAIL（不允许假绿）。
// 预估字节数：约 9.3 KB
// V1.1.0 | 2026-12-28 追加同名寒离飒双实例自检：众志补员召出第二只时两张技能卡必须各绑各，防九阳/寒冰双触发双回血
// V1.0.0 | 2026-12-28 新增：定向回放覆盖（carry 雄鹰/雌鹰）+ 9183 来源归属规则复核
export const VER = 'tests/bug-targeted-replay.mjs V1.1.0';

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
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

const [{ CONFIG, loadGameData, loadHexEnhanceData }, { SeededRNG }, { createRoundStepper }, { Unit },
       { CAMP_TYPES, BUFF_TYPES, FACT_TYPES, SIGNAL_TYPES }, { rule338, VER: RULE_VER }] = await Promise.all([
    import('../core/201-config-5v5.js'),
    import('../infra/102-core-utils.js'),
    import('../core/210-battle-round.js'),
    import('../core/202-unit.js'),
    import('../infra/106-battle-enums.js'),
    import('./health-rules/9183-same-round-duplicate-pass.js')
]);
await import('./_lib/install-mechanics.mjs');
await import('../modules/319-elite-mingjiao-hanlisa.js');
const { getAbilityCard } = await import('../core/247-ability-context.js');
const game = await loadGameData();
await loadHexEnhanceData();

function roleOf(name, rng) {
    const ch = game && game.characters && game.characters[name];
    const tags = (ch && ch.tags) || [];
    const hit = tags.find(t => CONFIG.ROLES.includes(t));
    if (hit) return hit;
    return CONFIG.ROLES[rng.nextInt(0, CONFIG.ROLES.length - 1)];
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

const MAX_ROUND = CONFIG.MAX_ROUND || 35;
let ok = 0, bad = 0;
function check(name, cond) {
    if (cond) { ok++; console.log('  ✅ ' + name); }
    else { bad++; console.log('  ❌ ' + name); }
}

function runEagleCase(seed, stage, solo = false) {
    const rng = new SeededRNG(seed);
    // 固定 4 人明教（空出 5 号位） vs 5 个不含平行 WIP 角色的六派对手；携带 carry 3 回合强制召雄鹰顶 5 号位
    const allyNames = CONFIG.MING_ALL.filter(n => CONFIG.MING_M[n] && n !== '灭绝师太').slice(0, 4);
    const enemyPool = Object.keys(CONFIG.ENEMY_M).filter(n => n !== '灭绝师太');
    const enemyNames = enemyPool.slice(0, 5);
    const ally = makeTeam(allyNames, CAMP_TYPES.ALLY, rng, CONFIG.MING_M);
    if (solo) ally.forEach(u => { u.alive = false; u.hp = 0; }); // 只剩雄鹰在场：无已行动队友 → 命中后必召雌鹰
    const enemy = makeTeam(enemyNames, CAMP_TYPES.ENEMY, rng, CONFIG.ENEMY_M);
    void stage;
    const carry = { key: BUFF_TYPES.CARRY, name: '你就是carry', target: CAMP_TYPES.ALLY, remaining: 3 };
    let battleState = {
        ally,
        enemy,
        round: 1,
        activeBuffs: [carry],
        allAllies: ally.map(u => u.clone()),
        _rng: rng
    };
    const facts = [];
    let winner = null;
    let rounds = 1;
    while (battleState.round <= MAX_ROUND) {
        const stepper = createRoundStepper(battleState);
        let lastStep = null;
        for (const step of stepper) {
            lastStep = step;
            for (const f of step.log || []) if (f && f.factType) facts.push(f);
            if (step.winner) winner = step.winner;
        }
        if (winner || !lastStep) break;
        battleState = {
            ally: lastStep.ally.map(u => u.clone()),
            enemy: lastStep.enemy.map(u => u.clone()),
            round: battleState.round + 1,
            activeBuffs: [carry],   // 固定 3 回合覆盖：这里只保召唤/归属覆盖，不做完整 buff 轮转
            allAllies: battleState.allAllies,
            _rng: rng
        };
        rounds = battleState.round;
    }
    return { seed, stage, winner: winner || '平局', rounds, facts };
}

console.log('bug-targeted-replay-selftest ' + VER + ' / ' + RULE_VER);
let hitEagle = false, hitFemale = false, hitRestore = false, hitAnnounce = false, ruleFails = 0;
const details = [];
for (const [seed, stage, solo = false] of [[7, 1], [42, 3], [99, 5], [131, 7], [2026, 9], [7, 0, true]]) {
    const res = runEagleCase(seed, stage, solo);
    const hasEagle = res.facts.some(f => f.factType === FACT_TYPES.SUMMON_UNIT && f.data && f.data.summonName === '雄鹰');
    const hasFemale = res.facts.some(f => f.factType === FACT_TYPES.SUMMON_UNIT && f.data && f.data.summonName === '雌鹰');
    const hasRestore = res.facts.some(f => f.factType === FACT_TYPES.SKILL_ANNOUNCE && f.data && f.data.skillName === '雄鹰' && f.data.restoreActed === true);
    const hasAnnounce = res.facts.some(f => f.factType === FACT_TYPES.SKILL_ANNOUNCE && f.data && (f.data.skillName === '雄鹰' || String(f.data.note || '').includes('雄鹰振翅')));
    const rr = rule338.test({}, [], null, null, null, null, res.facts);
    const failed = rr && rr.fail === true;
    if (failed) ruleFails++;
    if (hasEagle) hitEagle = true;
    if (hasFemale) hitFemale = true;
    if (hasRestore) hitRestore = true;
    if (hasAnnounce) hitAnnounce = true;
    details.push(`seed=${seed} stage=${stage}${solo ? ' solo' : ''} winner=${res.winner} rounds=${res.rounds} facts=${res.facts.length} 鹰召=${hasEagle} 雌鹰=${hasFemale} 振翅=${hasRestore} 9183=${failed ? 'FAIL' : 'PASS'}`);
}
function testHanlisaDuplicateInstances() {
    const card = getAbilityCard('hanLiSa.xuanMingHeiSha');
    if (!card || typeof card.onInstall !== 'function') return { ok: false, why: '寒离飒技能卡未注册' };
    const rng = new SeededRNG(101);
    const [u1, u2] = makeTeam(['寒离飒', '寒离飒'], CAMP_TYPES.ALLY, rng, CONFIG.MING_M);
    const enemy = makeTeam([Object.keys(CONFIG.ENEMY_M).find(n => n !== '灭绝师太')], CAMP_TYPES.ENEMY, rng, CONFIG.ENEMY_M);
    if (!u1 || !u2 || !u1.isHanLiSa || !u2.isHanLiSa) return { ok: false, why: '寒离飒测试单位未就绪' };
    const ls = new Map();
    const installFor = (holder) => {
        let seq = 0;
        card.onInstall({
            holder, A: [u1, u2], B: enemy, log: [],
            on(when, pri, fn, key) {
                seq += 1;
                const arr = ls.get(when) || [];
                arr.push({ pri, fn, key: key || `card:${card.id}#dyn${seq}@${holder.uid}` });
                ls.set(when, arr);
            }
        });
    };
    installFor(u1);
    installFor(u2);
    const emit = (sig, data) => { for (const l of (ls.get(sig) || []).slice()) l.fn(data); };
    let healU1 = 0, healU2 = 0, doubleHeal = false, wrongSource = false;
    for (let i = 0; i < 60; i++) {
        for (const attacker of [u1, u2]) {
            attacker.hp = Math.max(1, attacker.maxHp - 30);
            const data = { unit: attacker, target: enemy[0], declarations: [], log: [] };
            emit(SIGNAL_TYPES.HIT_CONFIRMED, data);
            const heals = (data.declarations || []).filter(d => d && d.factType === FACT_TYPES.HEAL);
            if (heals.length > 1) doubleHeal = true;
            for (const h of heals) if (h.source !== attacker) wrongSource = true;
            if (attacker === u1) healU1 += heals.length; else healU2 += heals.length;
        }
    }
    return {
        ok: healU1 > 0 && healU2 > 0 && !doubleHeal && !wrongSource,
        why: `u1Heals=${healU1} u2Heals=${healU2} double=${doubleHeal} wrongSource=${wrongSource}`
    };
}
details.forEach(d => console.log('  · ' + d));
check('定向回放命中 carry 雄鹰（不是没抽到就假绿）', hitEagle);
check('定向回放命中雄鹰振翅公告/恢复行动力链路', hitAnnounce || hitRestore);
check('定向回放顺便覆盖雌鹰召唤分支', hitFemale);
check('定向回放 9183 来源归属/重复 PASS 规则零红', ruleFails === 0);
const hlsDup = testHanlisaDuplicateInstances();
console.log('  · 双寒离飒自检 ' + hlsDup.why);
check('同名双寒离飒：各绑各的实例，单次命中至多一份九阳回血且不串到另一只', hlsDup.ok);
console.log(`结果：${ok} PASS / ${bad} FAIL`);
if (bad > 0) process.exit(1);