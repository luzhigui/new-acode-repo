export const VER = 'tests/main-number-guard.mjs V1.0.1';
import { readdirSync } from 'node:fs';
import { SCAN_DIRS as DIRS } from './_lib/health-scan-dirs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const KNOWN_DUP_WHITELIST = {};
const rows = [];
for (const d of DIRS) {
    const dir = path.join(root, d);
    let names;
    try { names = readdirSync(dir).filter(f => f.endsWith('.js')); } catch { names = null; }
    if (names === null) {
        console.log(`❌ 层目录不存在，无法判重：${d}/`);
        process.exit(1);
    }
    for (const f of names) {
        const m = f.match(/^(\d+)-/);
        rows.push({ dir: d, f, num: m ? Number(m[1]) : null });
    }
}
if (rows.length === 0) {
    console.log('❌ 零触发守卫：七层未解析出任何 .js 文件');
    process.exit(1);
}
const byNum = new Map();     // "dir/N" -> [file]
const unnumbered = [];
for (const r of rows) {
    if (r.num === null) { unnumbered.push(`${r.dir}/${r.f}`); continue; }
    const k = `${r.dir}/${r.num}`;
    if (!byNum.has(k)) byNum.set(k, []);
    byNum.get(k).push(r.f);
}
const errors = [];
const notes = [];
for (const [k, list] of byNum) {
    if (list.length < 2) continue;
    const known = KNOWN_DUP_WHITELIST[k];
    const isKnown = !!known && known.length === list.length && known.every(f => list.includes(f)) && list.every(f => known.includes(f));
    if (isKnown) notes.push(`已知同号（白名单·不挪号）${k}: ${list.join(' | ')}`);
    else errors.push(`主代码编号重复 ${k}: ${list.join(' | ')}`);
}
if (unnumbered.length) {
    errors.push(`主代码存在无编号 .js（须 <N>-<名>.js）${unnumbered.length} 个: ${unnumbered.join(' | ')}`);
}
console.log(`主代码文件编号守门：七层 ${rows.length} 个 .js · 编号组 ${byNum.size} 个`);
for (const n of notes) console.log('  · ' + n);
if (errors.length) {
    console.log(`\n❌ 冲突 ${errors.length} 条：`);
    for (const e of errors) console.log('  - ' + e);
    process.exit(1);
}
console.log('✅ 无编号冲突（层内编号唯一 · 全部文件已编号）');
