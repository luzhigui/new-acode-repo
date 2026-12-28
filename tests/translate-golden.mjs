export const VER = 'tests/translate-golden.mjs V1.2.0';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const SHARD_PREFIX = 'golden-translate-seed';
const shardPath = (seed) => fileURLToPath(new URL(`./${SHARD_PREFIX}${seed}.json`, import.meta.url));
const shardLabel = (seed) => `tests/${SHARD_PREFIX}${seed}.json`;
const META_NOTE = '翻译层 golden 基线：translateFactsToStageActions 输出（键递归排序后序列化）；按 seed 分片，--update 重录';
globalThis.fetch = async (url) => {
    const fs = await import('node:fs');
    const text = fs.readFileSync(fileURLToPath(new URL(url)), 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
const VOLATILE_KEYS = new Set(['_deathTime', '_antiPoisonPulse']);
function normalize(value, seen) {
    if (value === null) return null;
    const t = typeof value;
    if (t === 'number') return Number.isFinite(value) ? value : String(value);
    if (t === 'string' || t === 'boolean') return value;
    if (t === 'bigint') return String(value);
    if (t !== 'object') return undefined;
    if (seen.has(value)) return '[Circular]';
    seen.add(value);
    let out;
    if (Array.isArray(value)) {
        out = value.map(v => {
            const n = normalize(v, seen);
            return n === undefined ? null : n;
        });
    } else {
        out = {};
        for (const k of Object.keys(value).sort()) {
            if (VOLATILE_KEYS.has(k)) { out[k] = '[volatile]'; continue; }
            const n = normalize(value[k], seen);
            if (n !== undefined) out[k] = n;
        }
    }
    seen.delete(value);
    return out;
}
const norm = (v) => normalize(v, new Set());
function classifyDiffShape(gLines, tLines, fromLine) {
    const W = 200;
    const start = Math.max(0, fromLine - 1);
    let best = { offset: 0, hit: -1 };
    for (let off = -5; off <= 5; off++) {
        let hit = 0;
        let tot = 0;
        for (let k = 0; k < W; k++) {
            const g = gLines[start + k];
            const t = tLines[start + k + off];
            if (g === undefined && t === undefined) continue;
            tot++;
            if (g === t) hit++;
        }
        const rate = tot ? hit / tot : 0;
        if (rate > best.hit) best = { offset: off, hit: rate };
    }
    if (best.offset === 0 || best.hit < 0.9) return { kind: 'inline', offset: 0, onlyInOld: [], onlyInNew: [] };
    const slim = (s) => String(s).trim().replace(/,$/, '').replace(/"/g, '').slice(0, 60);
    let onlyInOld = [];
    let onlyInNew = [];
    if (best.offset !== 0) {
        let i = Math.max(0, start);
        while (i < gLines.length && i < tLines.length && gLines[i] === tLines[i]) i++;
        if (best.offset > 0 && tLines[i] !== undefined) onlyInNew = [slim(tLines[i])];
        else if (best.offset < 0 && gLines[i] !== undefined) onlyInOld = [slim(gLines[i])];
    }
    return { kind: 'offset', offset: best.offset, onlyInOld, onlyInNew };
}
function selfCheckShape() {
    const fails = [];
    try {
        const s1 = classifyDiffShape(['a', 'b', 'c'], ['a', 'b', 'X', 'c'], 3);
        if (s1.kind !== 'offset') {
            fails.push('① 差异形态分类失位：纯插入一行没被判成整体错位（实判 ' + s1.kind + '）');
        } else if (s1.onlyInNew.indexOf('X') < 0) {
            fails.push('①b 新增行点名失位：插入的那一行没被点名（实得 ' + JSON.stringify(s1.onlyInNew) + '）');
        }
        const s2 = classifyDiffShape(['a', 'b', 'c', 'd'], ['a', 'b', 'Z', 'd'], 3);
        if (s2.kind !== 'inline') {
            fails.push('② 差异形态分类失位：同行内容差异被误判成整体错位（实判 offset=' + s2.offset + '）');
        }
        const s3 = classifyDiffShape(['1', '2', '3', '4', '5', '6'], ['甲', '乙', '丙', '丁', '戊', '己'], 1);
        if (s3.kind !== 'inline') {
            fails.push('③ 差异形态分类失位：毫无共同行的两份文本被判成整体错位 —— 分类器会给所有差异发免罪牌');
        }
    } catch (e) {
        fails.push('差异形态分类自证自身抛异常（' + (e && e.message ? e.message : String(e)) + '）⇒ 形态结论一并作废');
    }
    return fails;
}
function makeSnapshot(cases, seeds, stages) {
    return {
        meta: {
            note: META_NOTE,
            seeds,
            stages
        },
        cases
    };
}
async function main() {
    const update = process.argv.includes('--update');
    const [{ CONFIG, loadGameData, loadHexEnhanceData }, { SeededRNG }, { createRoundStepper }, { initBattleTeams },
        { translateFactsToStageActions }] = await Promise.all([
        import('../core/201-config-5v5.js'),
        import('../infra/102-core-utils.js'),
        import('../core/210-battle-round.js'),
        import('../modules/330-battle-init.js'),
        import('../render/402-stage-actions.js')
    ]);
    const { tickAndPickBuffs } = await import('./_lib/buff-picker.mjs');
    await import('./_lib/install-mechanics.mjs');
    await loadGameData();
    await loadHexEnhanceData();
    const MAX_ROUND = CONFIG.MAX_ROUND || 35;
    const SEEDS = process.env.SEEDS ? process.env.SEEDS.split(',').map(Number) : [1, 2, 3, 4, 5];
    const STAGES = process.env.STAGES ? process.env.STAGES.split(',').map(Number) : [1, 2, 3, 4, 5, 6, 7];
    const NO_BUFFS = process.env.GOLDEN_NOBUFFS === '1';
    function runCase(seed, stage) {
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
        const steps = [];
        let winner = null;
        while (battleState.round <= MAX_ROUND) {
            let lastStep = null;
            for (const step of createRoundStepper(battleState)) {
                lastStep = step;
                const facts = (step.log || []).filter(e => e && e.factType).map(e => e.factType);
                steps.push({ round: battleState.round, facts, actions: norm(translateFactsToStageActions(step.log || [])) });
                if (step.winner) winner = step.winner;
            }
            if (winner || !lastStep) break;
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
        return { seed, stage, steps };
    }
    const cases = [];
    const casesBySeed = new Map();
    for (const seed of SEEDS) {
        const seedCases = [];
        for (const stage of STAGES) {
            const c = runCase(seed, stage);
            seedCases.push(c);
            cases.push(c);
        }
        casesBySeed.set(seed, seedCases);
    }
    let stepCount = 0, actionCount = 0, factCount = 0;
    const actionKinds = new Set();
    for (const c of cases) for (const s of c.steps) {
        stepCount++;
        factCount += s.facts.length;
        for (const a of s.actions || []) { actionCount++; if (a && a.kind) actionKinds.add(a.kind); }
    }
    if (update) {
        let totalBytes = 0;
        console.log(`=== 翻译层 golden 基线已重录（按 seed 分片）===`);
        for (const seed of SEEDS) {
            const seedCases = casesBySeed.get(seed);
            const shardText = JSON.stringify(makeSnapshot(seedCases, [seed], STAGES), null, 2);
            const p = shardPath(seed);
            writeFileSync(p, shardText, 'utf8');
            const bytes = Buffer.byteLength(shardText, 'utf8');
            totalBytes += bytes;
            console.log(`  分片 ${shardLabel(seed)}：${seedCases.length} 场 / ${bytes} bytes`);
        }
        console.log(`  合计 ${cases.length} 场（seeds=${SEEDS.join(',')} × stages=${STAGES.join(',')}）/ 步 ${stepCount} / fact ${factCount} / 动作 ${actionCount}（${actionKinds.size} 种 kind）`);
        console.log(`  分片合计 ${totalBytes} bytes`);
        console.log('RESULT: 基线已更新（仅在翻译层有意变更后使用）');
        return 0;
    }
    console.log('=== 翻译层 golden 对照 ===');
    console.log(`  ${cases.length} 场（seeds=${SEEDS.join(',')} × stages=${STAGES.join(',')}）/ 步 ${stepCount} / fact ${factCount} / 动作 ${actionCount}（${actionKinds.size} 种 kind）`);
    const subsetStages = !!process.env.STAGES;
    for (const seed of SEEDS) {
        const label = shardLabel(seed);
        let golden;
        try {
            golden = readFileSync(shardPath(seed), 'utf8');
        } catch (e) {
            console.log(`❌ 读不到 golden 分片 ${label} —— 先跑 node tests/translate-golden.mjs --update 生成`);
            return 1;
        }
        let goldenN = golden.replace(/\r\n/g, '\n');
        const seedCases = casesBySeed.get(seed);
        const genText = JSON.stringify(makeSnapshot(seedCases, [seed], STAGES), null, 2);
        if (subsetStages) {
            try {
                const shardObj = JSON.parse(goldenN);
                const picked = new Set(STAGES);
                const filtered = {
                    meta: { ...shardObj.meta, seeds: [seed], stages: STAGES },
                    cases: (shardObj.cases || []).filter(c => picked.has(c.stage))
                };
                goldenN = JSON.stringify(filtered, null, 2);
            } catch (e) {
                console.log(`❌ golden 分片 ${label} JSON 解析失败：${e && e.message ? e.message : e}`);
                return 1;
            }
        }
        if (goldenN === genText) continue;
        const a = Buffer.from(goldenN, 'utf8');
        const b = Buffer.from(genText, 'utf8');
        let pos = 0;
        while (pos < Math.min(a.length, b.length) && a[pos] === b[pos]) pos++;
        const gLines = goldenN.split('\n');
        const tLines = genText.split('\n');
        const gBuf = Buffer.from(goldenN, 'utf8');
        let nlCount = 0;
        for (let k = 0; k < pos && k < gBuf.length; k++) if (gBuf[k] === 0x0a) nlCount++;
        const ln2 = nlCount + 1;
        console.log(`RESULT: 有差异 ❌ [seed ${seed} / ${label}] 首个差异在字节 ${pos}（第 ${ln2} 行，长度 ${a.length} vs ${b.length}）`);
        for (let i = Math.max(0, ln2 - 3); i < Math.min(gLines.length, ln2 + 2); i++) {
            console.log(`  [基线] ${i + 1}: ${gLines[i]}`);
        }
        for (let i = Math.max(0, ln2 - 3); i < Math.min(tLines.length, ln2 + 2); i++) {
            console.log(`  [本次] ${i + 1}: ${tLines[i]}`);
        }
        const shape = classifyDiffShape(gLines, tLines, ln2);
        if (shape.kind === 'offset') {
            console.log(`  ★ 差异形态 = 整体错位（基线→本次偏移 ${shape.offset > 0 ? '+' : ''}${shape.offset} 行）：`
                + `实为插入/删除 ${Math.abs(shape.offset)} 行，不是内容整体变更 —— `
                + `长度差 ${b.length - a.length > 0 ? '+' : ''}${b.length - a.length} 字节是错位累积出来的假象，别按它估改动量`);
            if (shape.onlyInOld.length) console.log('    [基线有/本次无] ' + shape.onlyInOld.join(' / '));
            if (shape.onlyInNew.length) console.log('    [本次有/基线无] ' + shape.onlyInNew.join(' / '));
        } else {
            console.log('  · 差异形态 = 同行内容差异（非整体错位）：同一位置上的值变了，按上方上下文核对');
        }
        const shapeFails = selfCheckShape();
        for (const bad of shapeFails) console.log('  ✗ ' + bad);
        if (shapeFails.length) console.log('  ⇒ 自证未过 —— 上述差异形态分类不可信（有无差异的结论仍成立）');
        console.log('  → 若为翻译层有意变更：node tests/translate-golden.mjs --update 重录后复查');
        return 1;
    }
    console.log(`RESULT: 零差异 ✅ 与分片 ${SEEDS.map(shardLabel).join('、')} 一致（行尾归一化后）`);
    return 0;
}
process.exit(await main());
