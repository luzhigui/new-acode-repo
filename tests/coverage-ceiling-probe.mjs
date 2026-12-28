import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { RULE_META } from './9005rule-recipes.js';
export const VER = 'tests/coverage-ceiling-probe.mjs V1.0.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const REPLAY = path.join(here, 'rules-replay.mjs');
const argv = process.argv.slice(2);
const jsonIdx = argv.indexOf('--json');
const JSON_OUT = jsonIdx >= 0 ? argv[jsonIdx + 1] : null;
const caseIdx = argv.indexOf('--cases');
const CASE_COUNT = caseIdx >= 0 ? Math.max(1, Number(argv[caseIdx + 1]) || 12) : 12;
const jobsIdx = argv.indexOf('--jobs');
const JOBS = jobsIdx >= 0 ? Math.max(1, Number(argv[jobsIdx + 1]) || 1) : 1;
function buildCases(n) {
    const out = [];
    for (let i = 0; out.length < n; i++) {
        const stage = (i % 7) + 1;
        const seed = Math.floor(i / 7) + 1;
        out.push({ seed, stage });
    }
    return out;
}
function staticSide() {
    const byTag = new Map();       // tag -> 规则名[]
    const generic = [];            // 无 hero 要求（generic/mechanic/未登记）
    for (const [name, meta] of Object.entries(RULE_META)) {
        const tag = (meta && meta.tag) || '';
        if (tag.startsWith('hero:') || tag.startsWith('enemy:')) {
            if (!byTag.has(tag)) byTag.set(tag, []);
            byTag.get(tag).push(name);
        } else generic.push(name);
    }
    const allyTags = [...byTag.keys()].filter(t => t.startsWith('hero:'));
    const enemyTags = [...byTag.keys()].filter(t => t.startsWith('enemy:'));
    const pick = (tags, slots) => {
        const combos = [];
        const rec = (start, cur) => {
            if (cur.length === slots) { combos.push(cur.slice()); return; }
            for (let i = start; i < tags.length; i++) { cur.push(tags[i]); rec(i + 1, cur); cur.pop(); }
        };
        rec(0, []);
        let best = null;
        for (const c of combos) {
            const cnt = c.reduce((n, t) => n + byTag.get(t).length, 0);
            if (!best || cnt > best.cnt) best = { cnt, combo: c };
        }
        return best;
    };
    const ally = pick(allyTags, 5);
    const enemy = pick(enemyTags, 5);
    return {
        metaEntries: Object.keys(RULE_META).length,
        tagRules: [...byTag.entries()].map(([tag, names]) => ({ tag, count: names.length })).sort((a, b) => b.count - a.count),
        ally,
        enemy,
        genericCount: generic.length,
        perMatchMax: ally.cnt + enemy.cnt
    };
}
function readCase(c, res) {
    const outFile = path.join(tmpDir, `stats_${c.seed}_${c.stage}.json`);
    if (!fs.existsSync(outFile)) {
        return { seed: c.seed, stage: c.stage, error: '回放未落盘（RULE_STATS_OUT）· 退出码 ' + res.code };
    }
    let stats;
    try {
        stats = JSON.parse(fs.readFileSync(outFile, 'utf8'));
    } catch (e) {
        return { seed: c.seed, stage: c.stage, error: '落盘文件解析失败：' + e.message };
    }
    const executed = [];
    const skipped = [];
    for (const [name, a] of Object.entries(stats.agg || {})) {
        if ((a.pass || 0) + (a.fail || 0) > 0) executed.push(name);
        else skipped.push(name);
    }
    const resultLine = String(res.out || '').split('\n').filter(l => l.startsWith('RESULT:')).slice(-1)[0] || '';
    return {
        seed: c.seed, stage: c.stage,
        ruleCount: stats.ruleCount,
        executedCount: executed.length,
        skippedCount: skipped.length,
        executed,
        skipped,
        replayExit: res.code,
        resultLine
    };
}
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hc-ceiling-'));
process.on('exit', () => { try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) { /* 清理失败不影响结论 */ } });
console.log('=== 单场覆盖上限实测（看板 #27）===');
const st = staticSide();
console.log('【静态侧】RULE_META 登记 ' + st.metaEntries + ' 条；带英雄标签的规则按标签分布（前 12）：');
for (const t of st.tagRules.slice(0, 12)) console.log('    ' + t.tag + ' → ' + t.count + ' 条规则');
console.log('【静态侧】最优阵容下我方 5 人可查 ' + st.ally.cnt + ' 条（' + st.ally.combo.join('、') + '），'
    + '敌方 5 人可查 ' + st.enemy.cnt + ' 条（' + st.enemy.combo.join('、') + '）');
console.log('【静态侧】⇒ 单场理论覆盖上限 ≈ ' + st.perMatchMax + ' 条带标签规则（另有 ' + st.genericCount + ' 条无英雄要求）');
const cases = buildCases(CASE_COUNT);
const measured = [];
let failed = 0;
async function runPool() {
    let idx = 0;
    const workers = Array.from({ length: Math.min(JOBS, cases.length) }, async () => {
        while (idx < cases.length) {
            const c = cases[idx++];
            const m = await new Promise(resolve => {
                const child = spawn(process.execPath, [REPLAY], { cwd: repoRoot, env: { ...process.env, SEEDS: String(c.seed), STAGES: String(c.stage), RULE_STATS_OUT: path.join(tmpDir, `stats_${c.seed}_${c.stage}.json`) }, stdio: ['ignore', 'pipe', 'pipe'] });
                let out = '';
                child.stdout.on('data', d => { out += d; });
                child.stderr.on('data', () => {});
                child.on('close', code => resolve({ code, out }));
            });
            const m2 = readCase(c, m);
            if (m2.error) { failed++; console.log('  ❌ seed=' + c.seed + ' stage=' + c.stage + ' ' + m2.error); }
            else {
                measured.push(m2);
                console.log('  · seed=' + c.seed + ' stage=' + c.stage + '：执行 ' + m2.executedCount + '/' + m2.ruleCount
                    + ' 条（skip ' + m2.skippedCount + '）' + (m2.resultLine ? ' · ' + m2.resultLine : ''));
            }
        }
    });
    await Promise.all(workers);
}
await runPool();
if (!measured.length) {
    console.log('❌ 一场都没跑起来，测量不成立（不是结论，是环境阻塞）');
    process.exit(1);
}
const counts = measured.map(m => m.executedCount).sort((a, b) => b - a);
const max = counts[0], min = counts[counts.length - 1];
const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
const union = new Set();
for (const m of measured) for (const n of m.executed) union.add(n);
const ruleCount = measured[0].ruleCount;
console.log('\n【实测侧】单场执行条数：max ' + max + ' / 中位 ' + counts[Math.floor(counts.length / 2)] + ' / min ' + min
    + ' / 均值 ' + avg.toFixed(1) + '（规则总数 ' + ruleCount + '）');
console.log('【实测侧】' + measured.length + ' 场轮换的并集覆盖 = ' + union.size + '/' + ruleCount
    + ' 条（' + (union.size / ruleCount * 100).toFixed(1) + '%）');
const sorted = measured.slice().sort((a, b) => b.executedCount - a.executedCount);
const seen = new Set();
const curve = [];
for (const m of sorted) {
    for (const n of m.executed) seen.add(n);
    curve.push({ seed: m.seed, stage: m.stage, cum: seen.size });
}
console.log('【实测侧】贪心累计曲线（按单场执行条数降序累加）：'
    + curve.map((p, i) => (i + 1) + '场→' + p.cum).join('，'));
const never = [...(measured[0].skipped)].filter(n => !union.has(n));
console.log('\n【实测侧】本样本轮换后**仍未执行**的规则 ' + never.length + ' 条：');
for (const n of never) {
    const meta = RULE_META[n];
    console.log('    · ' + n + (meta && meta.tag ? '  [' + meta.tag + ']' : '  [无标签登记]')
        + (meta && meta.note ? '  —— ' + String(meta.note).slice(0, 60) : ''));
}
const report = {
    ver: VER,
    static: { metaEntries: st.metaEntries, perMatchMax: st.perMatchMax, ally: st.ally, enemy: st.enemy, genericCount: st.genericCount, tagRules: st.tagRules },
    measured: measured.map(m => ({ seed: m.seed, stage: m.stage, executedCount: m.executedCount, ruleCount: m.ruleCount })),
    singleMatch: { max, min, avg: Number(avg.toFixed(2)), ruleCount },
    unionCoverage: { covered: union.size, total: ruleCount, cases: measured.length },
    curve,
    neverCovered: never
};
if (JSON_OUT) {
    fs.writeFileSync(JSON_OUT, JSON.stringify(report, null, 2), 'utf8');
    console.log('\n📄 已落盘：' + JSON_OUT);
}
console.log('\n' + (failed ? '⚠️ ' + failed + ' 场没跑起来（环境阻塞），上面的统计只含跑成的 ' + measured.length + ' 场' : '✅ 全部 ' + measured.length + ' 场跑成'));
process.exit(0);
