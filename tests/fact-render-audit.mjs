import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/fact-render-audit.mjs V1.0.2';
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const quiet = process.argv.includes('--quiet');
const rg = (args) => {
    try { return execFileSync('rg', args, { encoding: 'utf8' }); }
    catch (e) { return e.status === 1 ? '' : ''; }   // rg 无匹配=exit 1，正常
};
const emit = new Set();
for (const m of rg(['-o', String.raw`factType:\s*FACT_TYPES\.([A-Z_0-9]+)`, 'modules/', 'core/', '-r', '$1', '--no-filename']).split('\n')) {
    if (m.trim()) emit.add(m.trim());
}
for (const m of rg(['-o', String.raw`factType:\s*'([a-zA-Z_0-9]+)'`, 'modules/', 'core/', '-r', '$1', '--no-filename']).split('\n')) {
    if (m.trim()) emit.add(m.trim());
}
for (const m of rg(['-o', String.raw`pushFact\([^,]+,\s*FACT_TYPES\.([A-Z_0-9]+)`, 'modules/', 'core/', 'infra/', '-r', '$1', '--no-filename']).split('\n')) {
    if (m.trim()) emit.add(m.trim());
}
const c107 = fs.readFileSync(path.join(ROOT, 'infra/107-fact-contract.js'), 'utf8');
const contract = new Map();   // key -> { hasSpec, renderFnNull }
for (const m of c107.matchAll(/\[FACT_TYPES\.([A-Z_0-9]+)\]\s*:\s*\{([^}]*)\}/g)) {
    contract.set(m[1], { hasSpec: true, renderFnNull: /renderFn:\s*null/.test(m[2]) });
}
const reg = new Set();
for (const m of rg(['-o', String.raw`registerFactRenderer\(FACT_TYPES\.([A-Z_0-9]+)`, 'render/', '-r', '$1', '--no-filename']).split('\n')) {
    if (m.trim()) reg.add(m.trim());
}
if (emit.size === 0 || reg.size === 0) {
    console.log('❌ 取样面塌方：发射类型 ' + emit.size + ' 个 / 渲染注册 ' + reg.size + ' 个（rg 是否可用？）—— 结论作废，不判绿');
    process.exit(1);
}
const red = [];    // 渲染时必炸
const warn = [];   // 不炸但体检对不上
for (const t of [...emit].sort()) {
    const c = contract.get(t);
    if (!c) {
        if (reg.has(t)) warn.push(t);
        else red.push(t);
    } else if (!c.renderFnNull && !reg.has(t)) {
        red.push(t);
    }
}
const deadContract = [...contract.keys()].filter(t => !emit.has(t));
if (!quiet) {
    console.log(`── fact 渲染差集审计 ──`);
    console.log(`发射类型 ${emit.size} 个 | 107 契约 ${contract.size} 条 | 渲染注册 ${reg.size} 条`);
    if (red.length) {
        console.log(`\n❌ 会炸「未知渲染类型」的 ${red.length} 个：${red.join('、')}`);
        console.log(`   → 补 107 契约（renderFn: null 走合法静默）或在 render/411 注册渲染器`);
    }
    if (warn.length) {
        console.log(`\n⚠ 已注册但 107 缺契约（体检对不上账）：${warn.join('、')}`);
    }
    if (!quiet && deadContract.length) {
        console.log(`\n（提示：107 有契约但全仓零发射的死条目 ${deadContract.length} 个，不挡提交）`);
    }
}
if (red.length) process.exit(1);
console.log(`✅ fact 渲染差集审计通过（${emit.size} 个发射类型全部可渲染/合法静默，警告 ${warn.length}）`);
