// 干什么：规则号重号守门（纯静态、零执行、只读 tests/health-rules/）。
//   A. 文件名号前缀重复（两个文件都叫 <N>-*.js）—— 硬红，无白名单。
//   B. 导出 id 重复（任意文件 export const ruleN，**含同文件多导出的次级导出**）—— 硬红；
//      唯一例外是冻结区已知同号组（9058 次级导出等历史错位，按 4.7 保留原号、由 121 用唯一 local 别名隔离）。
//   C. 文件名号 ≠ 导出号 —— 只点名不判红：123–166 历史段导出 rule70 起、175/176/177/178 历史错位，
//      全在冻结区，按 4.7 不许挪号。
//   静态守卫 *-guard.js（无 ruleNNN 导出）跳过判号，不混入规则目录计数。
// 为什么要有它：回放按导出实例装载、不去重 ⇒ 同号多个导出都能跑，重号可以长期不暴露；
//   旧版每文件只取首个导出且把 *-guard.js 当缺 id ⇒ 既漏掉 9 组次级导出重号，又因 3 个守卫恒红。
// 用法：node tests/duplicate-number-guard.mjs   （exit 0 = 无冲突；exit 1 = 有冲突）
// 预估字节数：约 4.6 KB
// V2.0.0 | 2026-12-21 #277：改为扫描每文件全部 ruleNNN 导出（补 9058 次级导出与 9055/9056/9059~9066 的 8 组隐藏重号）、
//   冻结区已知同号组精确白名单到 10 组、跳过 3 个 *-guard.js 静态守卫。
export const VER = 'tests/duplicate-number-guard.mjs V2.0.0';

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'health-rules');

// 冻结区已知同号组（4.7：不动原文件，121 用唯一 local 别名隔离）。键 = 导出 id，值 = 涉及文件的精确集合。
// 任何集合变化（多一个文件 / 少一个文件 / 换文件）都不再匹配 ⇒ 照常判红，防止白名单悄悄扩大。
const KNOWN_ALIAS_PAIRS = {
    rule179: ['9055-enemy-mix-integrity.js', '9057-hex-enhance-contract.js'],
    rule180: ['9055-enemy-mix-integrity.js', '9058-damage-precision.js'],
    rule181: ['9056-stage3-variant.js', '9058-damage-precision.js', '9059-round-sequence.js'],
    rule182: ['9058-damage-precision.js', '9060-target-validity.js'],
    rule183: ['9058-damage-precision.js', '9061-action-order.js'],
    rule184: ['9058-damage-precision.js', '9062-death-revive-rights.js'],
    rule185: ['9058-damage-precision.js', '9063-log-group-consistency.js'],
    rule186: ['9058-damage-precision.js', '9064-display-single-exit.js'],
    rule187: ['9058-damage-precision.js', '9065-damage-float-same-source.js'],
    rule188: ['9058-damage-precision.js', '9066-multi-attack-count.js']
};

const stripComments = (s) => String(s || '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

const files = readdirSync(DIR).filter(f => f.endsWith('.js')).sort();
const guardFiles = [];
const rows = [];
for (const f of files) {
    const src = stripComments(readFileSync(path.join(DIR, f), 'utf8'));
    const prefix = (f.match(/^(\d+)-/) || [])[1];
    const ids = [...new Set([...src.matchAll(/\bexport\s+const\s+(rule\d+)\b/g)].map(m => m[1]))];
    if (!ids.length && /-guard\.js$/.test(f)) {
        guardFiles.push(f);
        continue;
    }
    rows.push({ f, prefix: prefix ? Number(prefix) : null, ids });
}

// 零触发守卫：解析面为 0 = 目录/正则失配，硬红（防空跑假绿）
if (rows.length === 0) {
    console.log('❌ 零触发守卫：health-rules 下未解析出任何规则文件');
    process.exit(1);
}

const byPrefix = new Map();
const byId = new Map();
const noId = [];
const mismatch = [];
let totalExports = 0;
for (const r of rows) {
    if (!r.ids.length) { noId.push(r.f); continue; }
    if (r.prefix === null) continue;
    for (const id of r.ids) {
        totalExports++;
        if (!byPrefix.has(r.prefix)) byPrefix.set(r.prefix, new Set());
        byPrefix.get(r.prefix).add(r.f);
        if (!byId.has(id)) byId.set(id, new Set());
        byId.get(id).add(r.f);
        if (Number(id.replace('rule', '')) !== r.prefix) mismatch.push(`${r.f}[${id}]`);
    }
}

const errors = [];
const notes = [];

for (const [n, list] of byPrefix) {
    if (list.size > 1) errors.push(`文件名号重复 ${n}: ${[...list].join(' | ')}`);
}

for (const [id, set] of byId) {
    const list = [...set].sort();
    if (list.length < 2) continue;
    const known = KNOWN_ALIAS_PAIRS[id];
    const isKnown = known && known.length === list.length && known.every(f => list.includes(f)) && list.every(f => known.includes(f));
    if (isKnown) notes.push(`已知同号（冻结区·121 别名隔离）${id}: ${list.join(' | ')}`);
    else errors.push(`导出 id 重复 ${id}: ${list.join(' | ')}（未在冻结区已知白名单内）`);
}

if (totalExports === 0) {
    console.log('❌ 零触发守卫：未解析出任何 ruleNNN 导出');
    process.exit(1);
}

console.log(`规则文件 ${rows.length} 个（另跳过静态守卫 ${guardFiles.length} 个）· 规则导出 ${totalExports} 个 · 文件名号唯一 ${byPrefix.size} 组 · 导出 id ${byId.size} 组`);
if (notes.length) {
    for (const n of notes) console.log('  · ' + n);
}
if (mismatch.length) {
    // 只点名不判红：冻结区历史错位，按 4.7 不许挪号
    console.log(`  · 文件名号≠导出号 ${mismatch.length} 处（冻结区历史错位，不判红）：` +
        mismatch.slice(0, 6).join('、') + (mismatch.length > 6 ? ' 等' : ''));
}
if (noId.length) {
    console.log('❌ 取不到导出 id（无法判重）：' + noId.join('、'));
    process.exit(1);
}
if (errors.length) {
    console.log(`\n❌ 重号冲突 ${errors.length} 条：`);
    for (const e of errors) console.log('  - ' + e);
    process.exit(1);
}
console.log(`✅ 无重号冲突（文件名号唯一 · 导出 id 仅冻结区 ${notes.length} 组已知同号）`);