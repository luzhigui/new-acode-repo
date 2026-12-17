#!/usr/bin/env node
// tools/8033-battle-replay.mjs
// 版本：V1.0.0 | 2026-12-17 | 看板 #216：页面报告红项「定点回放」单场入口
// 干什么：给定 seed + stage，调 tests/rules-replay.mjs（SEEDS/STAGES 单场模式）重跑一场真实引擎对战
//         → 收集 fact → 渲染战报 → 喂全部 tests/health-rules/ 规则，原样透传输出与退出码。
// 用法：
//   node tools/8033-battle-replay.mjs 1 1                 ← 位置参数：seed stage
//   node tools/8033-battle-replay.mjs --seed=1 --stage=4
//   node tools/8033-battle-replay.mjs --from-report=体检报告.txt [--pick=1] [--stage=6]
//   node tools/8033-battle-replay.mjs --dry-run 1 1        ← 只打印将执行的命令（不真跑）
// 口径（务必看）：
//   · 本入口的 seed = 「阵容种子」（new SeededRNG(seed) → initBattleTeams(stage,rng) → 战斗同一条流），
//     与 tests/rules-replay.mjs 的 SEEDS 完全同口径。
//   · 页面体检切片里打印的 seed = 「开战刻 RNG 状态」（ui/706 在 initBattleTeams 之后写
//     snapshot._rngSeed = _rng.getState()；player/503 再用它 new SeededRNG 开战）。
//     拿切片 seed 当阵容种子重抽阵容会不同 ⇒ 只能用来「定性规则/复现机制」，不保证复现页面同一局阵容。
//     要精确复现同一局，需在 ui/706 保留开战前初始种子（属主代码，待拍板，不在本工具范围）。
// 红线：纯 tools/ 入口，不改引擎与判据；底层 rules-replay 自带的脏树守卫/退出码原样生效。
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPLAY = resolve(ROOT, 'tests', 'rules-replay.mjs');

function usage(code = 0) {
    console.log([
        '用法: node tools/8033-battle-replay.mjs <seed> <stage>',
        '      node tools/8033-battle-replay.mjs --seed=<n> --stage=<n>',
        '      node tools/8033-battle-replay.mjs --from-report=<报告.txt> [--pick=1] [--stage=<n>]',
        '      node tools/8033-battle-replay.mjs --dry-run <seed> <stage>',
    ].join('\n'));
    process.exit(code);
}

const args = process.argv.slice(2);
const opt = { seed: null, stage: null, report: null, pick: 1, dry: false };
const pos = [];
for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--help' || a === '-h') usage(0);
    else if (a === '--dry-run') opt.dry = true;
    else if (a.startsWith('--seed=')) opt.seed = a.slice(7);
    else if (a.startsWith('--stage=')) opt.stage = a.slice(8);
    else if (a.startsWith('--from-report=')) opt.report = a.slice(14);
    else if (a.startsWith('--pick=')) opt.pick = Number(a.slice(7));
    else pos.push(a);
}
if (opt.seed == null && pos[0] != null) opt.seed = pos[0];
if (opt.stage == null && pos[1] != null) opt.stage = pos[1];

// --from-report：从 health_auto_check.py 输出/页面报告里抓 (seed, stage) 候选行
if (opt.report && opt.seed == null) {
    if (!existsSync(opt.report)) { console.error(`❌ 报告文件不存在: ${opt.report}`); process.exit(2); }
    const txt = readFileSync(opt.report, 'utf8');
    const cands = [];
    for (const line of txt.split(/\r?\n/)) {
        const m = line.match(/seed=(\d+)/);
        if (!m) continue;
        const st = line.match(/第(\d+)关/) || line.match(/stage=(\d+)/);
        cands.push({ seed: m[1], stage: st ? st[1] : null, line: line.trim().slice(0, 120) });
    }
    if (!cands.length) { console.error('❌ 报告里没找到 seed= 数字'); process.exit(2); }
    const pk = Math.max(1, Math.floor(opt.pick || 1));
    const c = cands[Math.min(pk, cands.length) - 1];
    console.log(`报告内 seed 候选 ${cands.length} 条，取第 ${Math.min(pk, cands.length)} 条：${c.line}`);
    opt.seed = opt.seed ?? c.seed;
    if (opt.stage == null) opt.stage = c.stage;
}
if (opt.seed == null || opt.stage == null) {
    console.error('❌ 需要 seed 与 stage（缺 stage 时用 --stage=N 指定；从报告抓取且同行为「第N关」时自动带出）');
    usage(2);
}
if (!/^\d+$/.test(String(opt.seed)) || !/^\d+$/.test(String(opt.stage))) {
    console.error(`❌ seed/stage 必须是正整数：seed=${opt.seed} stage=${opt.stage}`);
    process.exit(2);
}
const stageN = Number(opt.stage);
if (stageN < 1 || stageN > 7) { console.error(`❌ stage 必须在 1~7：${stageN}`); process.exit(2); }

const env = { ...process.env, SEEDS: String(opt.seed), STAGES: String(opt.stage) };
console.log(`▶ 定点回放（单场）：seed=${opt.seed} stage=${opt.stage}`);
console.log(`  命令：SEEDS=${opt.seed} STAGES=${opt.stage} node tests/rules-replay.mjs`);
if (opt.dry) { console.log('  --dry-run 模式：不执行'); process.exit(0); }

const r = spawnSync(process.execPath, [REPLAY], { cwd: ROOT, env, stdio: 'inherit' });
if (r.error) { console.error('❌ 启动 rules-replay 失败:', r.error.message); process.exit(2); }
process.exit(typeof r.status === 'number' ? r.status : 1);