// VER-HOLD-DECL 第 136 轮：VER 刻意保持 V1.7.1，不追到 V1.7.2（Q10 瘦身误删标记，本次恢复；基线耦合说明见 ver-drift HOLD_WHITELIST）
export const VER = 'tests/9021-baseline.js V1.7.1';
import { fileURLToPath } from 'node:url';
globalThis.fetch = async (url) => {
    const path = fileURLToPath(new URL(url));
    const fs = await import('node:fs');
    const text = fs.readFileSync(path, 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
const BATTLE_PATHS = ['content', 'core', 'modules', 'render', 'fx', 'player', 'infra'];
const BALANCE_PATHS = ['content'];
async function commitsSince(isoDate) {
    const out = { battle: [], balance: [] };
    try {
        const cp = await import('node:child_process');
        const run = (paths) => {
            const s = cp.execSync(`git log --since="${isoDate}" --pretty=format:%s -- ${paths.join(' ')}`,
                { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
            return (s || '').split('\n').map(x => x.trim()).filter(Boolean);
        };
        out.battle = run(BATTLE_PATHS);
        out.balance = run(BALANCE_PATHS);
    } catch (e) { /* 取不到就保持空 */ }
    return out;
}
const SEEDS = [1, 42, 999, 12345, 777, 88888];
const STAGES = [1, 3, 5, 7];
async function main() {
    const [{ CONFIG, loadGameData, loadHexEnhanceData }, { SeededRNG }, { createRoundStepper }, { initBattleTeams },
           { CAMP_TYPES, BUFF_TYPES }] = await Promise.all([
        import('../core/201-config-5v5.js'),
        import('../infra/102-core-utils.js'),
        import('../core/210-battle-round.js'),
        import('../modules/330-battle-init.js'),
        import('../infra/106-battle-enums.js')
    ]);
    const { tickAndPickBuffs } = await import('./_lib/buff-picker.mjs');
    const { hasCarryTarget } = await import('../modules/329-buff-tools.js');
    const NO_BUFFS = process.env.BASELINE_NOBUFFS === '1';
    await import('./_lib/install-mechanics.mjs');
    await loadGameData(); // CONFIG getter/精英机制都依赖 gameData
    await loadHexEnhanceData();
    const MAX_ROUND = CONFIG.MAX_ROUND || 35;
    async function runBaselineCase(seed, stage) {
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
        const facts = [];
        let winner = null;
        let rounds = 1;
        while (battleState.round <= MAX_ROUND) {
            const stepper = createRoundStepper(battleState);
            let lastStep = null;
            for (const step of stepper) {
                lastStep = step;
                for (const e of step.log || []) {
                    if (e && e.factType) facts.push(e.factType);
                }
                if (step.winner) winner = step.winner;
            }
            if (winner) { rounds = battleState.round; break; }
            if (!lastStep) { rounds = battleState.round; break; }
            battleState = {
                ally: lastStep.ally.map(u => u.clone()),
                enemy: lastStep.enemy.map(u => u.clone()),
                round: battleState.round + 1,
                activeBuffs: tickAndPickBuffs(battleState.activeBuffs, lastStep.ally, lastStep.enemy,
                    battleState.round, seed, battleState.round % 3 === 0),
                allAllies: battleState.allAllies,
                _rng: rng
            };
            rounds = battleState.round;
        }
        return { seed, stage, winner: winner || '平局', rounds, factCount: facts.length, facts };
    }
    const rawArgs = process.argv.slice(2);
    const checkMode = rawArgs.includes('--check');
    const updateMode = rawArgs.includes('--update');
    const caseArgs = rawArgs.filter(a => a !== '--check' && a !== '--update');
    if (checkMode && updateMode) {
        console.error('[baseline] --check 与 --update 互斥：前者只读比对，后者覆写基线，不能同时给。');
        process.exit(2);
    }
    if (!checkMode && !updateMode && caseArgs.length === 0) {
        console.error('[baseline] 无参数运行已禁止 —— 旧口径会把基线整盘重写。请显式指定模式：');
        console.error('  node tests/9021-baseline.js --check     只读比对（日常红线用法，退出码 0/1）');
        console.error('  node tests/9021-baseline.js --update    业务有意变更后重录基线（覆写 baseline-v1.json，退出码 0）');
        console.error('  node tests/9021-baseline.js 1:1 42:3    只跑指定场次打印，不写基线（先验证用）');
        process.exit(2);
    }
    if (updateMode && caseArgs.length > 0) {
        console.error('[baseline] --update 不支持搭配场次过滤（会写出只有几场的不完整基线）。重录请全量跑（不带场次参数）。');
        process.exit(2);
    }
    const cases = caseArgs.length > 0
        ? caseArgs.map(s => { const [sd, st] = s.split(':'); return { seed: Number(sd), stage: Number(st) }; })
        : SEEDS.flatMap(seed => STAGES.map(stage => ({ seed, stage })));
    const results = [];
    for (const { seed, stage } of cases) {
        const r = await runBaselineCase(seed, stage);
        results.push(r);
        console.log(`seed=${seed} stage=${stage} winner=${r.winner} rounds=${r.rounds} facts=${r.factCount}`);
    }
    if (checkMode) {
        const fs = await import('node:fs');
        const base = JSON.parse(fs.readFileSync(fileURLToPath(new URL('./baselines/baseline-v1.json', import.meta.url)), 'utf8'));
        const since = await commitsSince(base.generatedAt);
        const intended = [], regressions = [];
        for (const cur of results) {
            const ref = base.cases.find(c => c.seed === cur.seed && c.stage === cur.stage);
            if (!ref) { regressions.push(`seed=${cur.seed} stage=${cur.stage}：基线中无此场`); continue; }
            const sameWinner = ref.winner === cur.winner;
            const sameRounds = ref.rounds === cur.rounds;
            const sameFacts = JSON.stringify(ref.facts) === JSON.stringify(cur.facts);
            if (sameWinner && sameRounds && sameFacts) continue;
            const line = `seed=${cur.seed} stage=${cur.stage} winner=${ref.winner}->${cur.winner} `
                + `rounds=${ref.rounds}->${cur.rounds} factsSame=${sameFacts}`;
            if (!sameWinner) regressions.push(line + '  【winner 翻转＝回归】');
            else if (since.battle.length) intended.push(line);
            else regressions.push(line + '  【基线后无业务提交，无法用有意变更解释】');
        }
        if (!intended.length && !regressions.length) {
            console.log(`BASELINE-MATCH ${results.length} 场与基线一致`);
            return;
        }
        if (intended.length) {
            console.log(`\n[预期变更] ${intended.length} 场（winner 未变，基线后业务侧有提交可解释 —— 人工核对后重录基线）`);
            for (const l of intended) console.log('  · ' + l);
            console.log('  基线生成于 ' + base.generatedAt + '；之后触达战斗代码的提交 '
                + since.battle.length + ' 条（其中数值平衡类 ' + since.balance.length + ' 条）：');
            for (const s of since.battle.slice(0, 10)) console.log('    - ' + s);
            if (since.battle.length > 10) console.log(`    … 另有 ${since.battle.length - 10} 条`);
        }
        if (regressions.length) {
            console.log(`\n[回归] ${regressions.length} 场（红线：报红，严禁重录基线）`);
            for (const l of regressions) console.log('  ✗ ' + l);
        }
        const total = results.length;
        if (regressions.length) {
            console.log(`❌ RESULT: 基线回归 ${regressions.length}/${total} 场（红线，严禁重录；明细见上）`);
        } else {
            console.log(`RESULT: 基线预期变更 ${intended.length}/${total} 场（winner 未变，待人工核对后重录）`);
        }
        if (regressions.length) process.exit(1);
        return;
    }
    if (updateMode) {
        const fs = await import('node:fs');
        const outDir = new URL('./baselines/', import.meta.url);
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(
            new URL('baseline-v1.json', outDir),
            JSON.stringify({ generatedAt: new Date().toISOString(), version: VER, cases: results }, null, 2)
        );
        console.log(`基线已写入 tests/baselines/baseline-v1.json（${results.length} 场）`);
    }
}
main().catch(e => { console.error('[baseline] 失败：', e); process.exit(1); });
