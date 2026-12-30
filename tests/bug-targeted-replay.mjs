export const VER = 'tests/bug-targeted-replay.mjs V1.2.4';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getPoisonPayload, setPoisonPayload, addEffectInstance } from '../core/248-effect-instances.js';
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
const { installRoundMechanics, prepareRoundSpawns } = await import('../core/227-battle-round-prep.js');
const { eventBus } = await import('../infra/101-event-bus.js');
const { setBattleRng, getBattleRng, getStat } = await import('../core/214-battle-shared.js');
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
    setPoisonPayload(tgt, '_xuanmingPoison', { remaining: 2, stacks: 3, dotPercents: [10] });
    const data = { unit: B[1], target: tgt, dmg: 10, declarations: [], log: [], A, B, enemySide: A, allySide: B };
    feed.callback(data);
    const xpAfter = getPoisonPayload(tgt, '_xuanmingPoison');
    const afterFeed = xpAfter ? xpAfter.stacks : 0;
    const hpBefore = tgt.hp;
    burst.callback({ ...data, unit: B[0] });
    const burstDmg = hpBefore - tgt.hp;
    const cleared = getPoisonPayload(tgt, '_xuanmingPoison') == null;
    return { ok: afterFeed === 4 && burstDmg > 0 && cleared, why: `喂毒层数=${afterFeed}(期望4) 毒爆扣血=${burstDmg} 毒清空=${cleared}` };
}
function testWoodDummyNoCrossCampOrStale() {
    const rng = new SeededRNG(33);
    const A = [mkU('木桩弟子', CAMP_TYPES.ALLY, 4, rng), mkU('胡青牛', CAMP_TYPES.ALLY, 1, rng), mkU('金毛狮王谢逊', CAMP_TYPES.ALLY, 7, rng)];
    const B = [mkU('张三丰', CAMP_TYPES.ENEMY, 1, rng), mkU('成昆', CAMP_TYPES.ENEMY, 4, rng)];
    prepRound(A, B);
    const dummy = A[0];
    dummy.state._woodShareFor = null;
    const mergedPool = buildTargetCandidates(A[1], [A, B], { rng: getBattleRng() });
    const enemyKept = mergedPool.some(u => u && u.name === '张三丰' && u.camp === CAMP_TYPES.ENEMY);
    const tagClean = !(dummy.state._woodShareFor || '').includes('张三丰') && !(dummy.state._woodShareFor || '').includes('成昆');
    dummy.state._woodShareFor = '陈旧残留名单';
    const r = prepareAttackTarget({
        unit: B[1], allySide: B, enemySide: A, log: [], A, B, state: {},
        lockedTargetUid: A[2].uid, lockCtx: null
    });
    const staleCleared = r.done === false && r.target && r.target.uid === A[2].uid && dummy.state._woodShareFor === null;
    return { ok: enemyKept && tagClean && staleCleared, why: `合并池敌张三丰保留=${enemyKept} 标记无敌方名=${tagClean} 非目标旧标记清零=${staleCleared}` };
}
function testBaiGuHanDuAntiPoison() {
    // 2026-12-29：周芷若白骨爪寒毒 × 防化弟子
    // ① 免疫目标被白骨爪命中：不写 _baiGuHanDu、当场拦毒记账、下回合开始「拦毒补给」回血（不再拖到再下一回合）
    const rng = new SeededRNG(1);
    const ally = makeTeam(['防化弟子', '冷谦'], CAMP_TYPES.ALLY, rng, CONFIG.MING_M);
    const enemy = makeTeam(['周芷若'], CAMP_TYPES.ENEMY, rng, CONFIG.ENEMY_M);
    ally.forEach(u => { u.hp = Math.max(1, Math.round(u.maxHp * 0.5)); });   // 半血进战，回血 fact 才不会被满血夹成 0
    let bs = { ally, enemy, round: 1, activeBuffs: [], allAllies: ally.map(u => u.clone()), _rng: rng };
    const facts = [];
    let blockedAnnounce = false, attachedAnnounce = false, poisonOnImmune = false, creditsSeen = 0, roundsPlayed = 0;
    for (let r = 0; r < 3; r++) {
        roundsPlayed = r + 1;
        const stepper = createRoundStepper(bs);
        let lastStep = null, winner = null;
        for (const step of stepper) {
            lastStep = step;
            for (const f of step.log || []) {
                if (!f) continue;
                facts.push(f);
                const note = f.data && f.data.note;
                if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && typeof note === 'string') {
                    if (note.includes('白骨爪寒毒未附着')) blockedAnnounce = true;
                    if (note.includes('白骨爪寒毒入体')) attachedAnnounce = true;
                }
            }
            for (const u of [...(step.ally || []), ...(step.enemy || [])]) {
                if (u && u.state) {
                    if (u.state._immunePoison && getPoisonPayload(u, '_baiGuHanDu')) poisonOnImmune = true;
                    if (u.name === '防化弟子') creditsSeen = Math.max(creditsSeen, ((u.state._effects || []).find(e => e && e.kind === 'antiPoisonCredits') || {}).count || 0);
                }
            }
            if (step.winner) winner = step.winner;
        }
        if (winner || !lastStep) break;
        bs = {
            ally: lastStep.ally.map(u => u.clone()),
            enemy: lastStep.enemy.map(u => u.clone()),
            round: bs.round + 1,
            activeBuffs: [],
            allAllies: bs.allAllies,
            _rng: rng
        };
    }
    const cashoutHeal = facts.some(f => f.factType === FACT_TYPES.HEAL && f.data && String(f.data.label || '').includes('拦毒补给'));
    // ② 防化弟子「解毒转化」清毒名单认得 _baiGuHanDu（回合开始清掉 + 播公告 + 回血）
    const rng2 = new SeededRNG(2);
    const A2 = makeTeam(['防化弟子', '冷谦'], CAMP_TYPES.ALLY, rng2, CONFIG.MING_M);
    const B2 = makeTeam(['周芷若'], CAMP_TYPES.ENEMY, rng2, CONFIG.ENEMY_M);
    A2.forEach(u => { u.hp = Math.max(1, Math.round(u.maxHp * 0.5)); });   // 半血进战，解毒转化的回血 fact 才不会被满血夹成 0
    setPoisonPayload(A2[1], '_baiGuHanDu', { remaining: 3, dotPercents: [0.04], stacks: 1 });
    const st2 = { ally: A2, enemy: B2, round: 1, activeBuffs: [], allAllies: A2.map(u => u.clone()), _rng: rng2 };
    let clearedTalk = false, clearedHeal = false, stillThere = false;
    for (const step of createRoundStepper(st2)) {
        for (const f of step.log || []) {
            if (!f) continue;
            const note = f.data && f.data.note;
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && typeof note === 'string' && note.includes('解毒转化') && note.includes('冷谦')) clearedTalk = true;
            if (f.factType === FACT_TYPES.HEAL && f.data && String(f.data.label || '').includes('解毒转化')) clearedHeal = true;
        }
        const u = (step.ally || []).find(x => x && x.name === '冷谦');
        if (u && u.state && getPoisonPayload(u, '_baiGuHanDu')) stillThere = true;
        break; // 只看第 1 回合开始的这步（解毒转化在 ON_ROUND_START priority 8）
    }
    const okA = blockedAnnounce && !attachedAnnounce && !poisonOnImmune && creditsSeen > 0 && cashoutHeal;
    const okB = clearedTalk && clearedHeal && !stillThere;
    return {
        ok: okA && okB,
        why: `①未附着公告=${blockedAnnounce} 仍播入体=${attachedAnnounce} 免疫身上有寒毒=${poisonOnImmune} 拦毒记账=${creditsSeen} 下回合拦毒补给回血=${cashoutHeal} 回合数=${roundsPlayed}；②解毒转化公告=${clearedTalk} 回血=${clearedHeal} 仍在=${stillThere}`
    };
}
function testKongXingOnlyOwnHit() {
    // 2026-12-29：空性·以武会友/金刚怒目迁移技能卡丢了出手人判断 → 全场任意命中都会触发
    const rng = new SeededRNG(41);
    const A = [mkU('空性', CAMP_TYPES.ALLY, 1, rng), mkU('冷谦', CAMP_TYPES.ALLY, 2, rng)];
    const B = [mkU('少林弟子', CAMP_TYPES.ENEMY, 1, rng), mkU('崆峒弟子', CAMP_TYPES.ENEMY, 2, rng)];
    prepRound(A, B);
    const listeners = (eventBus._listeners[SIGNAL_TYPES.HIT_CONFIRMED] || []).filter(l => String(l.key || '').includes('kongXing'));
    if (!listeners.length) return { ok: false, why: 'HIT_CONFIRMED 未找到空性技能卡监听' };
    const fireHit = (unit, target) => {
        const data = { unit, target, log: [], A, B, allySide: unit.camp === CAMP_TYPES.ALLY ? A : B, enemySide: target.camp === CAMP_TYPES.ALLY ? A : B, declarations: [], extraRequests: [] };
        for (const l of listeners) l.callback(data);
        return data;
    };
    const victim = B[0];
    const atkBefore = getStat(victim, 'atk'), defBefore = getStat(victim, 'def');
    const other = fireHit(A[1], victim);   // 冷谦命中：不该触发空性的技能
    const untouched = getStat(victim, 'atk') === atkBefore && getStat(victim, 'def') === defBefore;
    const nextVictim = B[1];
    const nAtkBefore = getStat(nextVictim, 'atk'), nDefBefore = getStat(nextVictim, 'def');
    const own = fireHit(A[0], nextVictim);   // 空性本人命中：应正常成长
    const grown = getStat(nextVictim, 'atk') === nAtkBefore + 4 && getStat(nextVictim, 'def') === nDefBefore + 4;
    const hasGrowFact = (own.log || []).some(f => f && f.factType === FACT_TYPES.HEAL && String((f.data && f.data.label) || '').includes('以武会友'));
    return { ok: untouched && grown && hasGrowFact && !(other.log || []).length, why: `他人命中不触发=${untouched} 空性命中成长=${grown} 成长日志=${hasGrowFact}` };
}
function testChengKunRevealBonus() {
    // 2026-12-29：被成昆模仿的人本人攻击成昆识破时，本次伤害 ×1.1（content revealDmgMul）
    const rng = new SeededRNG(43);
    const A = [mkU('冷谦', CAMP_TYPES.ALLY, 1, rng)];
    const B = [mkU('成昆', CAMP_TYPES.ENEMY, 2, rng)];
    prepRound(A, B);
    const hook = (eventBus._listeners[SIGNAL_TYPES.BEFORE_DAMAGE_CALC] || []).find(l => l.key === 'phantomRevealBonus');
    if (!hook) return { ok: false, why: '缺 phantomRevealBonus 钩子' };
    const chengkun = B[0], victim = A[0];
    addEffectInstance(chengkun, 'phantomTarget', { targetUid: victim.uid });
    const d1 = { unit: victim, target: chengkun, declarations: [], log: [], A, B, allySide: A, enemySide: B };
    hook.callback(d1);
    const hit = d1.declarations.find(d => d && d.type === 'dmgMultiplier');
    const matched = !!hit && hit.value === 1.1 && hit.label === '识破幻影';
    addEffectInstance(chengkun, 'phantomTarget', { targetUid: 999999 });
    const d2 = { unit: victim, target: chengkun, declarations: [], log: [], A, B, allySide: A, enemySide: B };
    hook.callback(d2);
    const noFalse = d2.declarations.length === 0;
    addEffectInstance(chengkun, 'phantomTarget', { targetUid: victim.uid });
    const d3 = { unit: victim, target: chengkun, declarations: [], log: [], A, B, allySide: A, enemySide: B };
    // 目标不是成昆本人（例如模仿关系指向别的单位）时不触发
    const otherTarget = mkU('少林弟子', CAMP_TYPES.ENEMY, 3, rng);
    addEffectInstance(otherTarget, 'phantomTarget', { targetUid: victim.uid });
    const d4 = { unit: victim, target: otherTarget, declarations: [], log: [], A, B, allySide: A, enemySide: B };
    hook.callback(d4);
    const nameGuard = d4.declarations.length === 0;
    void d3;
    return { ok: matched && noFalse && nameGuard, why: `识破倍率=${hit && hit.value} 标签=${hit && hit.label} 非模仿对象不触发=${noFalse} 非成昆不触发=${nameGuard}` };
}
const poisonHexRes = testPoisonHexHooksSurviveClearAll();
console.log('  · 毒爆/喂毒跨 clearAll 自检 ' + poisonHexRes.why);
check('毒爆/喂毒海克斯钩子经 installRoundMechanics（clearAll）后仍在位且喂毒叠层、毒爆引爆生效', poisonHexRes.ok);
const woodRes = testWoodDummyNoCrossCampOrStale();
console.log('  · 木桩代受边界自检 ' + woodRes.why);
check('木桩代受合并候选池不替换/记录敌方名字，非本次目标木桩的残留 _woodShareFor 离开选目标即清', woodRes.ok);
const baiguRes = testBaiGuHanDuAntiPoison();
console.log('  · 白骨爪寒毒×防化自检 ' + baiguRes.why);
check('白骨爪寒毒打免疫目标不挂毒、当场拦毒记账、下回合拦毒补给回血；解毒转化能清 _baiGuHanDu', baiguRes.ok);
const kongXingRes = testKongXingOnlyOwnHit();
console.log('  · 空性·以武会友出手人守卫自检 ' + kongXingRes.why);
check('空性·以武会友/金刚怒目只认空性本人命中，他人命中不再触发成长', kongXingRes.ok);
const chengKunRes = testChengKunRevealBonus();
console.log('  · 成昆·识破幻影×1.1 自检 ' + chengKunRes.why);
check('被成昆模仿者本人打正在模仿他的成昆时，伤害声明带 ×1.1（识破幻影）', chengKunRes.ok);
if (prevBattleRng) setBattleRng(prevBattleRng);
console.log(`结果：${ok} PASS / ${bad} FAIL`);
if (bad > 0) process.exit(1);
