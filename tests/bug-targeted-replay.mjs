// tests/bug-targeted-replay.mjs — 定向回放覆盖自检：强制 carry 空 5 号位，专测「雄鹰/雌鹰」稀有组合
// 解决：常规 18 场基线抽不到 carry 鹰局，规则 skip 被误当 pass 的盲区。
// 跑法：node tests/bug-targeted-replay.mjs → 至少 1 场命中雄鹰/雌鹰且 9183 不红则 EXIT=0；没抽到也算 FAIL（不允许假绿）。
// 预估字节数：约 16.2 KB（16605 字节）
// V1.2.0 | 2026-12-28 追加三组定向回归：毒爆/喂毒钩子经 clearAll 后存活并生效、周颠源头癫传染后自身保留且各实例补缺、木桩代受合并池不串敌方且清非目标残留标记
// V1.1.0 | 2026-12-28 追加同名寒离飒双实例自检：众志补员召出第二只时两张技能卡必须各绑各，防九阳/寒冰双触发双回血
// V1.0.0 | 2026-12-28 新增：定向回放覆盖（carry 雄鹰/雌鹰）+ 9183 来源归属规则复核
export const VER = 'tests/bug-targeted-replay.mjs V1.2.0';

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

// —— 2026-12-28 追加三组最小回归：海克斯钩子跨 clearAll 存活 / 周颠源头癫常驻 / 木桩代受不串敌我 ——
const { installRoundMechanics, prepareRoundSpawns } = await import('../core/227-battle-round-prep.js');
const { eventBus } = await import('../infra/101-event-bus.js');
const { setBattleRng, getBattleRng } = await import('../core/214-battle-shared.js');
const { buildTargetCandidates } = await import('../core/207-target-strategies.js');
const { prepareAttackTarget } = await import('../core/256-attack-target-prep.js');
const prevBattleRng = getBattleRng();
function mkU(name, camp, pos, rng) {
    const m = (game.characters && game.characters[name] && game.characters[name].m) || 100;
    const u = new Unit(name, m, roleOf(name, rng), camp);
    u.init(rng); u.applyBonus(); u.pos = pos;
    return u;
}
function prepRound(A, B, buffs = [], seed = 20261228) {
    const rng = new SeededRNG(seed);
    setBattleRng(rng);
    A._activeBuffs = []; B._activeBuffs = [];
    const state = { activeBuffs: buffs, round: 1 };
    const ctx = { log: [], round: 1, rng, ui: false };
    prepareRoundSpawns(A, B, state, ctx);
    installRoundMechanics(A, B, state, ctx, { unitUids: [], enemyUids: [] });
}

function testPoisonHexHooksSurviveClearAll() {
    const rng = new SeededRNG(31);
    const A = [mkU('金毛狮王谢逊', CAMP_TYPES.ALLY, 1, rng)];
    const B = [mkU('鹿杖客', CAMP_TYPES.ENEMY, 1, rng), mkU('鹤笔翁', CAMP_TYPES.ENEMY, 2, rng)];
    prepRound(A, B, [
        { key: BUFF_TYPES.LU_POISON_BURST, target: CAMP_TYPES.ENEMY, remaining: 99 },
        { key: BUFF_TYPES.HE_FEED_POISON, target: CAMP_TYPES.ENEMY, remaining: 99 }
    ]);
    const hc = eventBus._listeners[SIGNAL_TYPES.HIT_CONFIRMED] || [];
    const feed = hc.find(l => l.key === 'heBiWengFeedPoison');
    const burst = hc.find(l => l.key === 'luZhangKePoisonBurst');
    if (!feed || !burst) return { ok: false, why: `clearAll 后缺钩子 feed=${!!feed} burst=${!!burst}` };
    const tgt = A[0];
    tgt.hp = tgt.maxHp;
    tgt.state._xuanmingPoison = { remaining: 2, stacks: 3, dotPercents: [10] };
    const data = { unit: B[1], target: tgt, dmg: 10, declarations: [], log: [], A, B, enemySide: A, allySide: B };
    feed.callback(data);
    const afterFeed = tgt.state._xuanmingPoison ? tgt.state._xuanmingPoison.stacks : 0;
    const hpBefore = tgt.hp;
    burst.callback({ ...data, unit: B[0] });
    const burstDmg = hpBefore - tgt.hp;
    const cleared = tgt.state._xuanmingPoison === null;
    return { ok: afterFeed === 4 && burstDmg > 0 && cleared, why: `喂毒层数=${afterFeed}(期望4) 毒爆扣血=${burstDmg} 毒清空=${cleared}` };
}

function testZhouDianSourceRetain() {
    const rng = new SeededRNG(32);
    const A = [mkU('周颠', CAMP_TYPES.ALLY, 1, rng), mkU('周颠', CAMP_TYPES.ALLY, 2, rng)];
    const B = [mkU('空见', CAMP_TYPES.ENEMY, 1, rng), mkU('张三丰', CAMP_TYPES.ENEMY, 2, rng)];
    prepRound(A, B);
    const [z1, z2] = A;
    const initBoth = !!(z1.state._isCrazy && z2.state._isCrazy);
    const priOne = (eventBus._listeners[SIGNAL_TYPES.HIT_CONFIRMED] || []).filter(l => l.priority === 1);
    const emitHit = (unit, target) => {
        const data = { unit, target, dmg: 5, declarations: [], log: [], A, B, allySide: A, enemySide: B };
        for (const l of priOne) { try { l.callback(data); } catch { /* 非癫钩子不干扰来源表断言 */ } }
    };
    emitHit(z1, B[0]);   // 源头周颠1 传染给空见：周颠1 自身保留源头，空见获副本
    const srcKept = !!(z1.state._isCrazy && z1.state._neverMiss && z1.state._ignoreDodge);
    const copyGiven = !!(B[0].state._crazySources && B[0].state._crazySources['周颠']);
    emitHit(B[0], B[1]); // 非源头空见把癫传给张三丰：移交语义，空见自身痊愈
    const transferOut = !!(!B[0].state._isCrazy && B[1].state._isCrazy);
    prepRound(A, B);     // 下一回合重装：张三丰带副本活着时，两只周颠仍各有自己的源头癫
    const nextRoundKeep = !!(z1.state._isCrazy && z2.state._isCrazy);
    return { ok: initBoth && srcKept && copyGiven && transferOut && nextRoundKeep,
        why: `初始双源=${initBoth} 周颠留源=${srcKept} 目标获副本=${copyGiven} 非源头移交=${transferOut} 次回合双周颠在=${nextRoundKeep}` };
}

function testWoodDummyNoCrossCampOrStale() {
    const rng = new SeededRNG(33);
    // 木桩 pos4（列0），同列队友胡青牛 pos1、金毛狮王 pos7；敌方张三丰 pos1、成昆 pos4 与木桩同列但不同阵营
    const A = [mkU('木桩弟子', CAMP_TYPES.ALLY, 4, rng), mkU('胡青牛', CAMP_TYPES.ALLY, 1, rng), mkU('金毛狮王谢逊', CAMP_TYPES.ALLY, 7, rng)];
    const B = [mkU('张三丰', CAMP_TYPES.ENEMY, 1, rng), mkU('成昆', CAMP_TYPES.ENEMY, 4, rng)];
    prepRound(A, B);
    const dummy = A[0];
    dummy.state._woodShareFor = null;
    const mergedPool = buildTargetCandidates(A[1], [A, B], { rng: getBattleRng() });
    const enemyKept = mergedPool.some(u => u && u.name === '张三丰' && u.camp === CAMP_TYPES.ENEMY);
    const tagClean = !(dummy.state._woodShareFor || '').includes('张三丰') && !(dummy.state._woodShareFor || '').includes('成昆');
    // 非本次目标木桩的旧标记在 prepareAttackTarget 出口被清掉（锁定打金毛狮王，不经过木桩 filter）
    dummy.state._woodShareFor = '陈旧残留名单';
    const r = prepareAttackTarget({
        unit: B[1], allySide: B, enemySide: A, log: [], A, B, state: {},
        lockedTargetUid: A[2].uid, lockCtx: null
    });
    const staleCleared = r.done === false && r.target && r.target.uid === A[2].uid && dummy.state._woodShareFor === null;
    return { ok: enemyKept && tagClean && staleCleared, why: `合并池敌张三丰保留=${enemyKept} 标记无敌方名=${tagClean} 非目标旧标记清零=${staleCleared}` };
}

const poisonHexRes = testPoisonHexHooksSurviveClearAll();
console.log('  · 毒爆/喂毒跨 clearAll 自检 ' + poisonHexRes.why);
check('毒爆/喂毒海克斯钩子经 installRoundMechanics（clearAll）后仍在位且喂毒叠层、毒爆引爆生效', poisonHexRes.ok);
const zdRes = testZhouDianSourceRetain();
console.log('  · 周颠源头癫常驻自检 ' + zdRes.why);
check('周颠源头癫传染副本给目标但自身保留必中/无视闪避，非源头仍移交，次回合多周颠各自有源', zdRes.ok);
const woodRes = testWoodDummyNoCrossCampOrStale();
console.log('  · 木桩代受边界自检 ' + woodRes.why);
check('木桩代受合并候选池不替换/记录敌方名字，非本次目标木桩的残留 _woodShareFor 离开选目标即清', woodRes.ok);
if (prevBattleRng) setBattleRng(prevBattleRng);

console.log(`结果：${ok} PASS / ${bad} FAIL`);
if (bad > 0) process.exit(1);