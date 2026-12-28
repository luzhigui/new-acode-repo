globalThis.fetch = async (url) => {
    const { fileURLToPath } = await import('node:url');
    const { readFileSync } = await import('node:fs');
    const p = fileURLToPath(new URL(url));
    const text = readFileSync(p, 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, loadGameData, loadHexEnhanceData } from '../core/201-config-5v5.js';
import { SeededRNG } from '../infra/102-core-utils.js';
import { createRoundStepper } from '../core/210-battle-round.js';
import { initBattleTeams } from '../modules/330-battle-init.js';
import { tickAndPickBuffs } from './_lib/buff-picker.mjs';
import { installEventBusErrorTrap, formatEventBusErrors } from './_lib/eventbus-error-guard.mjs';
import { FACT_TYPES } from '../infra/106-battle-enums.js';
const VER = 'tests/isdead-fix-guard.mjs V1.0.5';
const argv = process.argv.slice(2);
const N_SEEDS = Number(process.env.SEEDS_N || (argv.includes('--seeds') ? argv[argv.indexOf('--seeds') + 1] : 30));
const SEEDS = Array.from({ length: N_SEEDS }, (_, i) => i + 1);
const STAGES = [1, 2, 3, 4, 5, 6, 7];
const MIN_HITS = Number(process.env.MIN_HITS || (argv.includes('--min') ? argv[argv.indexOf('--min') + 1] : 2));
const MAX_ROUND = CONFIG.MAX_ROUND || 35;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = [FACT_TYPES.SPIDER_STRIKE, FACT_TYPES.XUAN_MING_DOT];
function* walkFacts(nodes) {
    for (const n of (nodes || [])) {
        if (!n || typeof n !== 'object') continue;
        if (n.factType) yield n;
        if (n.data && n.data.phantomFact) yield* walkFacts([n.data.phantomFact]);
        const inner = (n.data && Array.isArray(n.data.entries)) ? n.data.entries
            : (Array.isArray(n.entries) ? n.entries : null);
        if (inner) yield* walkFacts(inner);
    }
}
function uidOf(fact) {
    return fact.factType === FACT_TYPES.SPIDER_STRIKE ? fact.data.targetUid : fact.data.uidD;
}
async function main() {
    await import('./_lib/install-mechanics.mjs');
    await loadGameData();
    await loadHexEnhanceData();
    const busTrap = installEventBusErrorTrap();   // 第30轮：捞被 EventBus 吞掉的监听器异常
    const trueHits = [];                 // isDead===true 的命中明细
    const deadUids = new Set();          // 跨所有 step 累积的死亡 uid（一旦死即记）
    let battles = 0, scanned = 0;
    for (const seed of SEEDS) {
        for (const stage of STAGES) {
            const rng = new SeededRNG(seed);
            const { allyTeam, enemyTeam } = initBattleTeams(stage, rng);
            let battleState = {
                ally: allyTeam.map(u => u.clone()),
                enemy: enemyTeam.map(u => u.clone()),
                round: 1,
                activeBuffs: tickAndPickBuffs([], allyTeam, enemyTeam, 1, seed, true),
                allAllies: allyTeam.map(u => u.clone()),
                _rng: rng
            };
            let winner = null, lastStep = null;
            while (battleState.round <= MAX_ROUND) {
                const stepper = createRoundStepper(battleState);
                for (const step of stepper) {
                    lastStep = step;
                    for (const u of (step.ally || []).concat(step.enemy || [])) {
                        if (!u.alive || (u.state && u.state._isDead)) deadUids.add(u.uid);
                    }
                    for (const f of walkFacts(step.log)) {
                        if (!TYPES.includes(f.factType)) continue;
                        scanned++;
                        if (f.data && f.data.isDead === true) {
                            trueHits.push({ type: f.factType, uid: uidOf(f), seed, stage, round: battleState.round });
                        }
                    }
                    if (step.winner) winner = step.winner;
                }
                if (winner) break;
                if (!lastStep) break;
                battleState = {
                    ally: lastStep.ally.map(u => u.clone()),
                    enemy: lastStep.enemy.map(u => u.clone()),
                    round: battleState.round + 1,
                    activeBuffs: tickAndPickBuffs(battleState.activeBuffs, lastStep.ally, lastStep.enemy,
                        battleState.round, seed, battleState.round % 3 === 0),
                    allAllies: battleState.allAllies,
                    _rng: rng
                };
            }
            battles++;
        }
    }
    const mismatch = trueHits.filter(h => !deadUids.has(h.uid));
    const trueCount = trueHits.length;
    const byType = {};
    for (const h of trueHits) byType[h.type] = (byType[h.type] || 0) + 1;
    console.log(`[${VER}] 样本 ${battles} 场 / 扫描 ${scanned} 条蛛袭·寒毒事实`);
    console.log(`  isDead===true 命中：${trueCount}（下限 MIN_HITS=${MIN_HITS}） ` +
        `蛛袭=${byType[FACT_TYPES.SPIDER_STRIKE] || 0} 寒毒=${byType[FACT_TYPES.XUAN_MING_DOT] || 0}`);
    if (mismatch.length > 0) {
        console.log(`  ⚠ 诊断告警：isDead===true 但目标未死亡 ${mismatch.length} 例（疑似飞天免疫误判边界）：`);
        for (const m of mismatch.slice(0, 5)) {
            console.log(`    - ${(m.type === FACT_TYPES.SPIDER_STRIKE ? '蛛袭' : '寒毒')} seed=${m.seed} stage=${m.stage} r${m.round} uid=${m.uid}`);
        }
    } else {
        console.log('  ✅ 诊断：所有 isDead===true 的目标确认死亡态，无误判');
    }
    const busErrs = busTrap.drain();
    if (busErrs.length) {
        console.log(formatEventBusErrors(busErrs));
        console.log(`RESULT: isDead护栏 引擎信号处理抛错${busErrs.length}次（异常被 EventBus 吞掉，样本结论不可信）`);
        process.exit(1);
    }
    if (trueCount < MIN_HITS) {
        console.log(`RESULT: isDead回归 真值命中${trueCount} < 下限${MIN_HITS}（修复可能已退回恒false）`);
        process.exit(1);
    }
    console.log(`RESULT: isDead修复护栏通过 真值命中${trueCount} ≥ 下限${MIN_HITS}（蛛袭${byType[FACT_TYPES.SPIDER_STRIKE] || 0}/寒毒${byType[FACT_TYPES.XUAN_MING_DOT] || 0}）`);
    process.exit(0);
}
main().catch(e => {
    const msg = (e && e.message) ? String(e.message) : String(e);
    const msgOne = msg.replace(/\s*\r?\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
    const stackLines = String((e && e.stack) || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const firstFrame = stackLines.find(l => /^at\s/.test(l)) || '';
    const frameShort = (firstFrame.match(/([\w.-]+\.js:\d+:\d+)/) || [])[1]
        || (firstFrame ? firstFrame.replace(/^at\s+/, '').slice(0, 40) : '无栈帧（非 Error 抛出）');
    console.error('护栏运行异常:', e);
    console.error('   ↳ 证据块（message + 栈尾 6 行，相邻重复行已折叠）：');
    console.error('    ' + msgOne.slice(0, 200));
    const tail = [];
    for (const l of stackLines.slice(-6)) {
        if (tail.length && tail[tail.length - 1] === l) continue;
        tail.push(l);
    }
    if (tail.length) console.error(tail.map(l => '    ' + l.slice(0, 200)).join('\n'));
    console.error(`RESULT: isDead护栏异常(exit=2) @ ${frameShort.slice(0, 30)} ${msgOne.slice(0, 40)}`);
    process.exit(2);
});
