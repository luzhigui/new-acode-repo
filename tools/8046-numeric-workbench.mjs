// tools/8046-numeric-workbench.mjs — 正式数值工作台 CLI（线E-1）
// 预估字节数：约 4 KB
// V1.0.0 | 2026-12-28 线E-1：把「参数旋钮清单 / 内存补丁 / 典型阵容胜率跑批」收成正式命令行工具，
//   不再依赖一次性临时脚本；口径全部复用 tools/8023-param-lab-core.js（同引擎、同 seed 混洗、同典型阵容 medoid）。
// 用法：
//   node tools/8046-numeric-workbench.mjs knobs [--filter 张无忌] [--limit 40]
//   node tools/8046-numeric-workbench.mjs bench [--stage 1] [--runs 20] [--top 3] [--base 1000] [--json]
//   node tools/8046-numeric-workbench.mjs bench --patch patch.json   # {"set":[{"path":"...","value":...}]}
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
// 环境垫片：把 content 相对路径 fetch 映射到仓库真实文件（与 8021/tests smoke 同口径）
globalThis.window = globalThis;
if (typeof globalThis.localStorage === 'undefined') {
    const _ls = new Map();
    globalThis.localStorage = { getItem: k => (_ls.has(k) ? _ls.get(k) : null), setItem: (k, v) => _ls.set(k, String(v)), removeItem: k => _ls.delete(k), clear: () => _ls.clear() };
}
globalThis.fetch = async (url) => {
    let p = typeof url === 'string' ? url : (url.pathname || String(url));
    p = decodeURIComponent(p);
    if (!/^[A-Za-z]:[\\/]/.test(p)) {
        const m = p.replace(/\\/g, '/').match(/(?:^|\/)(content\/.+)$/);
        p = m ? join(ROOT, m[1]) : join(ROOT, p.replace(/^\/+/, ''));
    }
    const text = fs.readFileSync(p, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text) };
};
const {
    ensureGameData, sampleStage, pickTypicals, runLineup, isWin,
    applyPatch, restoreGameData, listNumericKnobs
} = await import('./8023-param-lab-core.js');

const args = process.argv.slice(2);
const cmd = args[0] || 'help';
function opt(name, def) {
    const i = args.indexOf('--' + name);
    if (i < 0) return def;
    const v = args[i + 1];
    return v && !v.startsWith('--') ? v : true;
}
function usage() {
    console.log('用法: node tools/8046-numeric-workbench.mjs knobs|bench [--filter 名] [--limit N] [--stage N] [--runs N] [--top N] [--base N] [--patch file.json] [--json]');
}

if (cmd === 'help' || cmd === '--help' || cmd === '-h') {
    usage();
    process.exit(0);
}

const game = await ensureGameData();

if (cmd === 'knobs') {
    const filter = String(opt('filter', '') || '');
    const limit = Math.max(1, Number(opt('limit', 80)) || 80);
    const all = listNumericKnobs(game);
    const rows = filter ? all.filter(k => k.label.includes(filter) || k.owner.includes(filter)) : all;
    console.log(`数值旋钮：共 ${all.length} 项，筛选后 ${rows.length} 项（显示前 ${Math.min(limit, rows.length)}）`);
    for (const k of rows.slice(0, limit)) console.log(`${k.path}\t${k.value}\t${k.label}`);
    process.exit(0);
}

if (cmd === 'bench') {
    const stage = Math.max(1, Number(opt('stage', 1)) || 1);
    const runs = Math.max(1, Number(opt('runs', 20)) || 20);
    const top = Math.max(1, Number(opt('top', 3)) || 3);
    const base = Number(opt('base', 1000)) || 1000;
    const patchFile = opt('patch', null);
    if (typeof patchFile === 'string') {
        applyPatch(game, JSON.parse(fs.readFileSync(patchFile, 'utf8')));
    }
    const sample = sampleStage(stage, Math.max(60, runs * 3), base);
    const lineups = pickTypicals(sample, top);
    const report = [];
    for (const lu of lineups) {
        const results = runLineup(stage, lu, runs, base);
        const errors = results.filter(r => typeof r === 'string' && r.startsWith('ERROR:'));
        const wins = results.filter(isWin).length;
        report.push({ id: lu.id, label: lu.label, rosterCount: lu.rosterCount, runs, wins, winRate: wins / runs, errors: errors.length });
    }
    if (typeof patchFile === 'string') restoreGameData();
    if (opt('json', false)) console.log(JSON.stringify({ stage, runs, base, report }, null, 2));
    else {
        console.log(`数值工作台：第 ${stage} 关 · 每阵容 ${runs} 局 · seed 基点 ${base}`);
        for (const r of report) {
            console.log(`${r.id} ${r.label}\t${(r.winRate * 100).toFixed(1)}% (${r.wins}/${r.runs})${r.errors ? ` · 异常 ${r.errors}` : ''}`);
        }
    }
    process.exit(report.some(r => r.errors > 0) ? 2 : 0);
}

usage();
process.exit(1);
