import { readdir } from 'node:fs/promises';
import { collectFacts } from './_lib/fact-collect.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
globalThis.fetch = async (url) => {
    const fs = await import('node:fs');
    const p = fileURLToPath(new URL(url));
    const text = fs.readFileSync(p, 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
const factContractWarns = new Map(); // key: "type|field" -> count
const _origConsoleError = console.error.bind(console);
console.error = function (...args) {
    _origConsoleError(...args);
    try {
        const first = args[0];
        if (typeof first === 'string' && first.startsWith('[fact契约] ')) {
            const m = first.match(/^\[fact契约\]\s+(\S+)\s+缺字段:\s+(\S+)/);
            const key = m ? (m[1] + '|' + m[2]) : first.slice(0, 80);
            factContractWarns.set(key, (factContractWarns.get(key) || 0) + 1);
        }
    } catch (e) {}
};
export const VER = 'tests/rules-replay.mjs V6.16.7';
// V6.16.7 | 2027-01-02 第十八批：_butterflyHost 测试读数改读 butterflyHost 效果实例
const HERE = new URL('.', import.meta.url);
const [{ CONFIG, loadGameData, loadHexEnhanceData, getSisterHexEnhance }, { SeededRNG }, { createRoundStepper }, { initBattleTeams },
    { renderLog }, { createStore, battleReducer }, { createInitialState }, { GlobalStore },
    { STORE_ACTION_TYPES, CAMP_TYPES, BUFF_TYPES, FACT_TYPES },
    { tickAndPickBuffs: _sharedTickAndPickBuffs }] = await Promise.all([
        import('../core/201-config-5v5.js'),
        import('../infra/102-core-utils.js'),
        import('../core/210-battle-round.js'),
        import('../modules/330-battle-init.js'),
        import('../render/401-fact-renderer.js'),
        import('../modules/306-battle-store.js'),
        import('../core/218-state-keys.js'),
        import('../infra/104-global-store.js'),
        import('../infra/106-battle-enums.js'),
        import('./_lib/buff-picker.mjs')
    ]);
const { hasCarryTarget } = await import('../modules/329-buff-tools.js');
await import('./_lib/install-mechanics.mjs');
const { eventBus } = await import('../infra/101-event-bus.js');
eventBus.resetErrorTracker();
await loadGameData();
await loadHexEnhanceData();
const { getFactRenderer, allFactRenderers } = await import('../render/406-fact-registry.js');
const { FACT_SPECS } = await import('../infra/107-fact-contract.js');
const registryProblems = new Set();
{
    const _renderers = allFactRenderers();
    for (const [type, spec] of Object.entries(FACT_SPECS)) {
        if (spec.renderFn && !_renderers.has(type)) registryProblems.add(`[注册] ${type} 58 声明 ${spec.renderFn} 但 33 未注册渲染器`);
    }
    for (const t of _renderers.keys()) if (!FACT_SPECS[t]) registryProblems.add(`[注册] renderer ${t} 已注册但 58 未声明（死注册）`);
}
const { checkUnitHpValidity, checkActionRights } = await import('./9003health-utils.js');
const ruleDir = fileURLToPath(new URL('./health-rules/', import.meta.url));
const files = (await readdir(ruleDir)).filter(f => f.endsWith('.js')).sort();
const rules = [];
const LOAD_FAILURES = [];
for (const f of files) {
    let mod;
    try {
        mod = await import(new URL('./health-rules/' + f, HERE).href);
    } catch (e) {
        LOAD_FAILURES.push({ file: f, why: String((e && e.message) || e) });
        continue;
    }
    for (const k of Object.keys(mod)) {
        if (/^rule\d+$/.test(k) && mod[k] && typeof mod[k].test === 'function') rules.push(mod[k]);
    }
}
const MAX_ROUND = CONFIG.MAX_ROUND || 35;
const SEEDS = process.env.SEEDS ? process.env.SEEDS.split(',').map(Number)
    : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
const STAGES = process.env.STAGES ? process.env.STAGES.split(',').map(Number) : [1, 2, 3, 4, 5, 6, 7];
const KEYWORDS = process.env.KEYWORDS ? process.env.KEYWORDS.split('|') : [];
const NOBUFFS = process.env.NOBUFFS === '1';
const ENEMY_HEX = process.env.ENEMY_HEX === '0' ? false : true;
const dualStats = { enemyPicks: 0, enemyActiveRounds: 0 };
const _wtg = checkWorktreeClean(import.meta.url);
if (_wtg.dirty) {
    warnIfDirty(_wtg, { label: 'rules-replay', maxShow: 6 });
    console.log('⚠️ 脏树警告：当前工作树非干净，恒空转/假绿/覆盖不足结论作废，请在干净 detached worktree 重跑后再下判定。');
    process.exit(1);
}
import { forcesOfEntry, resetForces } from './_lib/forced-case-normalize.mjs';
const DIRECTED_CASES = [
    { seed: 17, stage: 1, force: 'brother' },
    { seed: 17, stage: 4, force: 'brother' },
    { seed: 8, stage: 1, force: 'sister' },
    { seed: 8, stage: 2, force: 'sister' },
    { seed: 8, stage: 3, force: 'sister' },
    { seed: 8, stage: 4, force: 'sister' },
    { seed: 15, stage: 6, forces: { forceWei: true } },
    { seed: 14, stage: 2, forces: { forceWei: true } },
    { seed: 20, stage: 6, forces: { forceWei: true } },
    { seed: 13, stage: 6, forces: { forceWei: true } },
    { seed: 8, stage: 1, force: 'sister', buffs: BUFF_TYPES.HOT_BLOOD },
    { seed: 8, stage: 3, force: 'sister', buffs: BUFF_TYPES.WIND_ASSAULT },
    { seed: 8, stage: 5, force: 'sister', buffs: BUFF_TYPES.UNITY },
    { seed: 9, stage: 2, force: 'sister', buffs: BUFF_TYPES.HOT_BLOOD },
    { seed: 9, stage: 4, force: 'sister', buffs: BUFF_TYPES.WIND_ASSAULT },
    { seed: 9, stage: 6, force: 'sister', buffs: BUFF_TYPES.UNITY }
];
function tickAndPickBuffs(activeBuffs, ally, enemy, round, seed, pickNew, forcePick = null) {
    var next = (activeBuffs || []).map(function (b) { return { ...b, remaining: b.remaining - 1 }; })
        .filter(function (b) { return b.remaining > 0; });
    if (NOBUFFS || !pickNew) return next;
    const beforeKeys = new Set((activeBuffs || []).map(function (b) { return b.key + '|' + (b.target || CAMP_TYPES.ALLY); }));
    const out = _sharedTickAndPickBuffs(activeBuffs, ally, enemy, round, seed, pickNew, ENEMY_HEX, forcePick);
    if (ENEMY_HEX && out.some(function (b) { return (b.target || CAMP_TYPES.ALLY) === CAMP_TYPES.ENEMY && !beforeKeys.has(b.key + '|' + b.target); })) {
        dualStats.enemyPicks++;
    }
    return out;
}
const invIssues = new Set();
const invUnmappedTypes = new Set();
let invUnmappedCount = 0;
function assertInvariants(units, round, seed, stage) {
    if (!Array.isArray(units)) return;
    const seenPos = new Map();
    const seenPosObj = new Map();
    for (const u of units) {
        if (!u) continue;
        const tag = `[seed=${seed} stage=${stage} round=${round}] `;
        for (const msg of checkUnitHpValidity(u)) invIssues.add(tag + msg);
        const isPendingDeath = !!(u.state && u.state._pendingDeath);
        const isButterflyAttached = !!(u.state && Array.isArray(u.state._effects) && u.state._effects.some(e => e && e.kind === 'butterflyHost' && e.hostUid));
        if (u.alive === true && !(u.hp > 0) && !isPendingDeath && !isButterflyAttached) {
            invIssues.add(tag + (u.name || u.uid) + ' 空血却未标记待死（死亡结算断链）：hp=' + u.hp);
        }
        if (u.alive === false && u.hp > 0) {
            invIssues.add(tag + (u.name || u.uid) + ' 已阵亡但 hp>0：' + u.hp);
        }
        for (const k of ['dmgDealt', 'dmgTaken', 'healDone']) {
            if (typeof u[k] === 'number' && u[k] < 0) {
                invIssues.add(tag + (u.name || u.uid) + ' 累计 ' + k + ' 为负：' + u[k]);
            }
        }
        if (u.pos != null && u.alive !== false) {
            const key = (u.camp || '?') + '#pos' + u.pos;
            if (seenPos.has(key)) {
                const prev = seenPosObj.get(key);
                invIssues.add(tag + (u.name || u.uid) + ' pos 冲突: 格 ' + u.pos + ' 与 ' + seenPos.get(key) + ' 重叠');
                console.error('[PROBE pos] cur=', JSON.stringify({name:u.name,pos:u.pos,alive:u.alive,camp:u.camp,isSis:!!u.isXiaoZhaoSister,fly:u.state&&((u.state._effects||[]).find(e=>e&&e.kind==='flightState')||{}).mode,host:u.state&&((u.state._effects||[]).find(e=>e&&e.kind==='butterflyHost')||{}).hostUid,stun:u.state&&u.state._stunned}), ' prev=', JSON.stringify({name:prev&&prev.name,pos:prev&&prev.pos,alive:prev&&prev.alive,isSis:prev&&!!prev.isXiaoZhaoSister,fly:prev&&prev.state&&((prev.state._effects||[]).find(e=>e&&e.kind==='flightState')||{}).mode,host:prev&&prev.state&&((prev.state._effects||[]).find(e=>e&&e.kind==='butterflyHost')||{}).hostUid}));
            }
            else { seenPos.set(key, u.name || u.uid); seenPosObj.set(key, u); }
        }
    }
}
const SISTER_BUFF_KEYS = {
    [BUFF_TYPES.HOT_BLOOD]: 'hotBlood',
    [BUFF_TYPES.WIND_ASSAULT]: 'windAssault',
    [BUFF_TYPES.UNITY]: 'unity'
};
const sisterBuffCover = { hotBlood: 0, windAssault: 0, unity: 0 };
function sisterExtraFor(key) {
    const enhKey = SISTER_BUFF_KEYS[key];
    if (!enhKey) return null;
    const enh = getSisterHexEnhance(enhKey);
    return (enh && typeof enh.extraDuration === 'number') ? enh.extraDuration : null;
}
function appendPermanentSummaries(allyUnits, roundFacts, facts) {
    const bro = (allyUnits || []).find(function (u) { return u && u.isXiaoZhaoBrother; });
    const list = bro && bro.state && Array.isArray(bro.state._permanentBuffs) ? bro.state._permanentBuffs : null;
    if (!list || !list.length) return 0;
    const teamKeys = new Set();
    for (const f of (roundFacts || [])) {
        if (!f || f.factType !== FACT_TYPES.BUFF_SUMMARY) continue;
        const b = f.data && f.data.buff;
        if (b && b.key) teamKeys.add((b.target || CAMP_TYPES.ALLY) + '|' + b.key);
    }
    let n = 0;
    for (const pb of list) {
        if (!pb || !pb.key) continue;
        const camp = pb.target || CAMP_TYPES.ALLY;
        if (teamKeys.has(camp + '|' + pb.key)) continue;
        facts.push({
            factType: FACT_TYPES.BUFF_SUMMARY,
            data: {
                buff: {
                    key: pb.key, target: camp, remaining: CONFIG.MAX_ROUND,
                    name: pb.name || pb.key, permanent: true
                },
                allyTeamUids: (allyUnits || []).filter(function (u) { return u && u.alive; }).map(function (u) { return u.uid; })
            }
        });
        n++;
    }
    return n;
}
function runCase(seed, stage, forces, forcePick = null) {
    resetForces(GlobalStore);
    for (const k of Object.keys(forces || {})) GlobalStore.set(k, forces[k]);
    const rng = new SeededRNG(seed);
    const store = createStore({ ...createInitialState(), units: [] }, battleReducer);
    GlobalStore.set('battleStore', store);
    const { allyTeam, enemyTeam, encounterVariant, rngContractVersion } = initBattleTeams(stage, rng);
    const beforeA = allyTeam.map(u => ({ ...u }));
    const beforeE = enemyTeam.map(u => ({ ...u }));
    let battleState = {
        ally: allyTeam.map(u => u.clone()),
        enemy: enemyTeam.map(u => u.clone()),
        round: 1, activeBuffs: [],
        allAllies: allyTeam.map(u => u.clone()), _rng: rng
    };
    battleState.activeBuffs = tickAndPickBuffs([], battleState.ally, battleState.enemy, 1, seed, true, forcePick);
    {
        const sis = battleState.ally.some(u => u && u.alive && u.isXiaoZhaoSister);
        for (const b of battleState.activeBuffs) {
            if ((b.target || CAMP_TYPES.ALLY) !== CAMP_TYPES.ALLY) continue;
            const extra = sisterExtraFor(b.key);
            if (extra == null || !sis) continue;
            const cfg = CONFIG.BUFFS[b.key] || {};
            const base = cfg.duration || CONFIG.BUFF_DURATION || 4;
            sisterBuffCover[SISTER_BUFF_KEYS[b.key]]++;
            if (b.remaining !== base + extra) {
                invIssues.add(`[seed=${seed} stage=${stage}] ${b.key} 首挂剩余=${b.remaining}，姊在场应为 ${base}+${extra}=${base + extra}`);
            }
        }
    }
    const log = [];
    const facts = [];   // Step 0：本场原始 fact 全流（含嵌套），喂给规则做数值对账
    let winner = null, lastStep = null;
    while (battleState.round <= MAX_ROUND) {
        try {
            store.dispatch({ type: STORE_ACTION_TYPES.SET_UNITS, units: [...battleState.ally, ...battleState.enemy].map(u => ({ ...u })) });
            store.dispatch({ type: STORE_ACTION_TYPES.SET_ROUND, round: battleState.round });
        } catch (e) { /* 状态同步失败不影响回放 */ }
        const roundFacts = [];
        for (const step of createRoundStepper(battleState)) {
            lastStep = step;
            for (const f of step.log || []) {
                if (!f || !f.factType) continue;
                roundFacts.push(f);
                try {
                    const e = renderLog(f.factType, f.data);
                    {
                        const _spec = FACT_SPECS[f.factType];
                        if (!_spec) {
                            invUnmappedCount++;
                            invUnmappedTypes.add(f.factType + '(58未声明)');
                        } else if (_spec.renderFn && !getFactRenderer(f.factType)) {
                            invUnmappedCount++;
                            invUnmappedTypes.add(f.factType + '(声明渲染但未注册)');
                        }
                    }
                    if (Array.isArray(e)) { for (const one of e) { if (one) log.push(one); } }
                    else if (e) log.push(e);
                } catch (e) { /* 单条渲染失败不阻断 */ }
            }
            collectFacts(step.log, facts);   // Step 0：收集本步原始 fact（含嵌套）供规则对账
            assertInvariants([...(step.ally || []), ...(step.enemy || [])], battleState.round, seed, stage);
            if (step.winner) winner = step.winner;
        }
        appendPermanentSummaries((lastStep || {}).ally, roundFacts, facts);
        for (const msg of checkActionRights(roundFacts,
            [...((lastStep || {}).ally || []), ...((lastStep || {}).enemy || [])])) {
            invIssues.add(`[seed=${seed} stage=${stage} round=${battleState.round}] ` + msg);
        }
        if (!winner && lastStep) {
            for (const u of [...(lastStep.ally || []), ...(lastStep.enemy || [])]) {
                if (!u) continue;
                const tag2 = `[seed=${seed} stage=${stage} round=${battleState.round}] `;
                const pend = !!(u.state && u.state._pendingDeath);
                const isButterflyAttached = !!(u.state && Array.isArray(u.state._effects) && u.state._effects.some(e => e && e.kind === 'butterflyHost' && e.hostUid));
                if (pend && u.alive === true) {
                    invIssues.add(tag2 + (u.name || u.uid) + ' 回合末仍存活却挂着 _pendingDeath（结算未跑完）：hp=' + u.hp);
                }
                else if (u.alive === true && !(u.hp > 0) && !isButterflyAttached) {
                    invIssues.add(tag2 + (u.name || u.uid) + ' 回合末仍存活但血空（死亡结算断链）：hp=' + u.hp);
                }
            }
        }
        if (winner || !lastStep) break;
        if (ENEMY_HEX && lastStep) {
            const eb = (lastStep.enemy && lastStep.enemy._activeBuffs) || [];
            const perUnit = (lastStep.enemy || []).reduce(function (n, u) { return n + ((u && u._activeBuffs && u._activeBuffs.length) || 0); }, 0);
            if (eb.length || perUnit) dualStats.enemyActiveRounds++;
        }
        const nextRoundNo = battleState.round + 1;
        const nextActiveBuffs = tickAndPickBuffs(battleState.activeBuffs, lastStep.ally, lastStep.enemy,
            battleState.round, seed, battleState.round % 3 === 0, forcePick);
        battleState = {
            ally: lastStep.ally.map(u => u.clone()),
            enemy: lastStep.enemy.map(u => u.clone()),
            round: nextRoundNo,
            activeBuffs: nextActiveBuffs,
            allAllies: battleState.allAllies,
            _rng: rng
        };
    }
    const afterA = (lastStep ? lastStep.ally : battleState.ally).map(u => ({ ...u }));
    const afterE = (lastStep ? lastStep.enemy : battleState.enemy).map(u => ({ ...u }));
    const ctx = {
        gs: 'GAMEOVER', currentStage: stage,
        encounterVariant: encounterVariant,
        rngContractVersion: rngContractVersion,
        activeBuffs: battleState.activeBuffs || [],
        snapshot: { ally: beforeA, enemy: beforeE },
        UI: { allyTeam: afterA, enemyTeam: afterE },
        _enhancedBattleLog: log,
        facts: facts   // Step 0：原始 fact 全流（规则可经 ctx.facts 取用，独立于渲染文案）
    };
    return { seed, stage, ctx, log, facts, beforeA, beforeE, afterA, afterE, winner, rounds: battleState.round };
}
const agg = {}, kwHit = {};
const OBSERVATIONS = new Map(); // ruleName -> Set(msg)
const BRANCH_MSGS = process.env.RULE_MSGS_OUT ? new Map() : null;
let cases = 0;
for (const { seed, stage, force, forces: entryForces, buffs: entryBuffs } of [...SEEDS.flatMap(seed => STAGES.map(stage => ({ seed, stage }))),
    ...DIRECTED_CASES.map(c => ({ seed: c.seed, stage: c.stage, force: c.force, forces: c.forces, buffs: c.buffs }))]) {
    const forces = forcesOfEntry({ force, forces: entryForces });
    const c = runCase(seed, stage, forces, entryBuffs || null);
    cases++;
    if (process.env.STATS) {
        var lossOf = function (b, a) { var n = 0; for (var i = 0; i < b.length; i++) { var u = b[i], v = a[i]; n += Math.max(0, (u && u.hp || 0) - (v && v.hp || 0)); } return n; };
        console.log('[指纹] seed=' + c.seed + ' stage=' + c.stage + ' winner=' + (c.winner || 'null')
            + ' rounds=' + c.rounds + ' allyLoss=' + Math.round(lossOf(c.beforeA, c.afterA) * 10) / 10
            + ' enemyLoss=' + Math.round(lossOf(c.beforeE, c.afterE) * 10) / 10);
    }
        if (process.env.DUMP && process.env.DUMP === seed + ':' + stage) {
            console.log('--- DUMP ' + process.env.DUMP + ' 共 ' + c.log.length + ' 条 ---');
            c.log.forEach(function (e, i) {
                if (!e) return;
                if (e.type === 'buff-push') console.log(i + ' [push] ' + (e.text || '').replace(/<[^>]+>/g, '') + ' || pushUid=' + e.pushTargetUid + ' behindUid=' + e.behindUid + ' old=' + e.oldPos + ' new=' + e.newPos + ' behindOld=' + e.behindOldPos);
                else if (e.type === 'buff-swap') console.log(i + ' [swap] ' + (e.text || '').replace(/<[^>]+>/g, '') + ' || A=' + e.uidA + ' B=' + e.uidB + ' posA=' + e.oldPosA + ' posB=' + e.oldPosB);
                else if (e.type === 'attack-group' && e._fxSnapshot) console.log(i + ' [atk ] A=' + e.uidA + '@' + e._fxSnapshot.attackerPos + ' D=' + e.uidD + '@' + e._fxSnapshot.defenderPos);
                else if (typeof e.text === 'string' && e.text) console.log(i + ' [txt ] ' + e.text.replace(/<[^>]+>/g, ''));
            });
        }
        for (const kw of KEYWORDS) {
            for (const e of c.log) {
                if (e && typeof e.text === 'string' && e.text.indexOf(kw) !== -1) kwHit[kw] = (kwHit[kw] || 0) + 1;
            }
        }
        for (const r of rules) {
            let res;
            try {
                res = r.test(c.ctx, c.log, c.beforeA, c.beforeE, c.afterA, c.afterE, c.facts);
            } catch (e) {
                res = { fail: true, msg: '规则抛异常: ' + (e.message || e) };
            }
            let st;
            if (res === 'skip') st = 'skip';
            else if (res === 'pass') st = 'pass';   // 显式成功状态词，语义明确
            else if (res && typeof res === 'object') st = res.fail ? 'fail' : 'pass';
            else {
                st = 'fail';
                res = { fail: true, msg: '返回值形状非法（只认 {fail:boolean,msg} 或 "skip"）：' + String(res).slice(0, 120) };
            }
            const a = agg[r.name] || (agg[r.name] = { pass: 0, fail: 0, skip: 0, msgs: [] });
            a[st]++;
            if (res && res.observe) {
                let s = OBSERVATIONS.get(r.name);
                if (!s) { s = new Set(); OBSERVATIONS.set(r.name, s); }
                if (s.size < 20) s.add(`[seed=${seed} stage=${stage}] ${String(res.observe).slice(0, 180)}`);
            }
            if (st === 'fail' && a.msgs.length < 3) a.msgs.push(`[seed=${seed} stage=${stage}] ${(res.msg || '').slice(0, 160)}`);
            if (BRANCH_MSGS && st === 'fail') {
                let s = BRANCH_MSGS.get(r.name);
                if (!s) { s = new Set(); BRANCH_MSGS.set(r.name, s); }
                if (s.size < 400) s.add(String((res && res.msg) || ''));
            }
        }
}
resetForces(GlobalStore);
console.log('=== 不变量（逐步断言）===');
if (factContractWarns.size) {
    const total = [...factContractWarns.values()].reduce((a, b) => a + b, 0);
    console.log(`  ❌ fact 契约违规：${factContractWarns.size} 类（去重），共 ${total} 次`);
    for (const [k, cnt] of [...factContractWarns.entries()].slice(0, 8)) {
        console.log(`      - ${k}  ×${cnt}`);
    }
}
if (invUnmappedCount) {
    console.log(`  ❌ facts 映射缺口：${invUnmappedCount} 条（58 未登记 / 声明渲染但未注册），涉及类型：${[...invUnmappedTypes].join(', ')}`);
}
if (registryProblems.size) {
    console.log(`  ❌ fact 注册一致性 ${registryProblems.size} 类（33 ↔ 58）：`);
    for (const m of registryProblems) console.log('      ' + m);
}
const hookErrorCount = eventBus.getErrorCount();
if (hookErrorCount) {
    console.log(`  ❌ eventBus 监听器运行时错误：${hookErrorCount} 次（无 DOM 环境计数，明细最多列 8 条）`);
    for (const e of eventBus.getRecentErrors().slice(0, 8)) console.log(`      - [${e.signal}] ${(e.message || '').slice(0, 160)}`);
}
if (invIssues.size) {
    const arr = [...invIssues];
    for (const m of arr.slice(0, 12)) console.log('  ❌ ' + m);
    if (arr.length > 12) console.log(`  … 另有 ${arr.length - 12} 条同类`);
} else if (!factContractWarns.size && !invUnmappedCount && !registryProblems.size && !hookErrorCount) {
    console.log('  ✅ hp∈[0,maxHp] / maxHp>0 / pos 唯一 / facts 映射完整 / 注册一致 / fact 契约无缺字段 / hook 无运行时错误 —— 全部通过');
}
console.log(`=== 规则回放自检：${cases} 场 / ${rules.length} 条规则 ===`);
if (LOAD_FAILURES.length) {
    console.log(`=== 规则装载失败 ${LOAD_FAILURES.length} 条（依赖模块被删/改名，未混进执行数组）===`);
    for (const f of LOAD_FAILURES) console.log(`  ✗ ${f.file}：${f.why}`);
}
if (ENEMY_HEX) {
    console.log(`=== 双海克斯覆盖：敌方补选 ${dualStats.enemyPicks} 次 / 敌方身上生效 ${dualStats.enemyActiveRounds} 回合 ===`);
    if (dualStats.enemyPicks === 0) console.log('  ❌ 双档开启但敌方从未补到 buff（双海克斯等于没跑）');
} else {
    console.log('=== 单海克斯对照口径（ENEMY_HEX=0）：只给明教补选 ===');
}
console.log(`=== 姊强化时长覆盖：热血奋战 ${sisterBuffCover.hotBlood} / 乘风突袭 ${sisterBuffCover.windAssault} / 众志成城 ${sisterBuffCover.unity} ===`);
const sisterBuffZero = !NOBUFFS && (sisterBuffCover.hotBlood + sisterBuffCover.windAssault + sisterBuffCover.unity) === 0;
if (sisterBuffZero) console.log('  ❌ 三键姊强化零样本（定向场次未生效：forcePick 不在候选池或姊未在场）');
const KNOWN_TRANSFERS = (() => {
    try {
        const txt = readFileSync(new URL('./known-transfers.md', import.meta.url), 'utf8');
        const names = new Set();
        for (const line of txt.split(/\r?\n/)) {
            const m = line.match(/^\|\s*([^|]+?)\s*\|/);
            if (!m) continue;
            const cell = m[1].trim();
            if (cell && cell !== '规则/检查项' && cell !== '检查项' && !cell.startsWith('---')) names.add(cell);
        }
        return names;
    } catch (e) { return new Set(); }
})();
let fails = 0, dead = 0, transferred = 0;
const redNames = []; // V6.16.5 #113：红项规则名清单（纯呈现，不改计数/退码）
let KNOWN_GAPS = [];
try { KNOWN_GAPS = (JSON.parse(readFileSync(fileURLToPath(new URL('./_registry/KNOWN_CRITERIA_GAPS.json', import.meta.url)), 'utf8')).gaps) || []; } catch (e) { /* 清单坏了不影响回放 */ }
for (const name of Object.keys(agg)) {
    const a = agg[name];
    const isTransfer = a.fail > 0 && KNOWN_TRANSFERS.has(name);
    const isMetaLike = a.fail > 0 && a.pass === 0 && a.skip === 0;
    if (a.fail > 0 && !isTransfer) { fails++; redNames.push(name); }
    else if (isTransfer) transferred++;
    else if (a.pass === 0) dead++; // 恒 skip = 空转规则，值得单独盯
    const tag = a.fail > 0 ? (isTransfer ? '⚠️ ' : '❌') : (a.pass > 0 ? '✅' : '⏭ ');
    console.log(`${tag} ${name}  pass=${a.pass} fail=${a.fail} skip=${a.skip}${isTransfer ? '  【已转交·等主代码】' : ''}${isMetaLike ? '  ⚠️ 疑似元规则/环境错位(恒失败,非业务红;先查适用性)' : ''}`);
    for (const m of a.msgs) console.log(`      ${m}`);
}
if (OBSERVATIONS.size) {
    console.log('=== 观察项（不计红 / 不计退码，仅供研判） ===');
    for (const [name, set] of OBSERVATIONS) {
        console.log(`  🔎 ${name}  ${set.size} 例`);
        for (const m of set) console.log(`      ${m}`);
    }
}
if (KEYWORDS.length) {
    console.log('=== 关键字命中 ===');
    for (const kw of KEYWORDS) console.log(`  ${kw}: ${kwHit[kw] || 0}`);
}
const invFail = invIssues.size + (invUnmappedCount ? 1 : 0) + factContractWarns.size + registryProblems.size + (hookErrorCount ? 1 : 0) + ((ENEMY_HEX && dualStats.enemyPicks === 0) ? 1 : 0) + (sisterBuffZero ? 1 : 0);
if (redNames.length) {
    console.log('=== 红项规则名清单（fail>0，不含已转交；四类人话打标）===');
    for (const n of redNames) {
        const gap = KNOWN_GAPS.find(g => (g.name && n.includes(g.name)) || (g.rule && n.includes(g.rule.replace(/\.js$/, ''))));
        const a = agg[n] || {};
        const meta = a.fail > 0 && a.pass === 0 && a.skip === 0;
        const label = gap ? '【已知口径 ' + gap.id + '·别改主代码，改规则判据】'
            : meta ? '【元规则/环境错位·非业务红】'
            : '【未分类·待诊断，可能是真缺陷】';
        console.log('  · ' + n + '  ' + label);
    }
}
const replayRed = !(fails === 0 && invFail === 0);
console.log(`${replayRed ? '❌ ' : '✅ '}RESULT: ${fails === 0 ? '无失败规则' : fails + ' 条规则报失败'}${transferred ? `；转交中 ${transferred} 条（⚠️ 不计退出码，见 tests/known-transfers.md）` : ''}；恒 skip(空转)规则 ${dead} 条` +
    `；不变量违规 ${invIssues.size} 类${invUnmappedCount ? ' / facts 映射缺口 ' + invUnmappedCount + ' 条' : ''}` +
    `${factContractWarns.size ? ' / fact 契约违规 ' + factContractWarns.size + ' 类' : ''}` +
    `${registryProblems.size ? ' / 注册一致性 ' + registryProblems.size + ' 类' : ''}` +
    `${hookErrorCount ? ' / hook 运行时错误 ' + hookErrorCount + ' 次' : ''}`);
if (process.env.RULE_STATS_OUT) {
    try {
        writeFileSync(
            process.env.RULE_STATS_OUT,
            JSON.stringify({ cases, ruleCount: rules.length, agg, knownTransfers: [...KNOWN_TRANSFERS] })
        );
    } catch (e) {
        console.error('RULE_STATS_OUT 落盘失败: ' + (e && e.message ? e.message : e));
    }
}
if (BRANCH_MSGS) {
    try {
        const branchMsgs = {};
        for (const [k, v] of BRANCH_MSGS) branchMsgs[k] = [...v];
        writeFileSync(
            process.env.RULE_MSGS_OUT,
            JSON.stringify({ cases, ruleCount: rules.length, branchMsgs })
        );
    } catch (e) {
        console.error('RULE_MSGS_OUT 落盘失败: ' + (e && e.message ? e.message : e));
    }
}
process.exit((fails === 0 && invFail === 0) ? 0 : 1);
