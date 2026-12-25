#!/usr/bin/env node
// ESM 语法门禁（2026-12-25 结构优化二十五 363/377 语法拆坏事故立）：
//   用 Node 内置 vm.SourceTextModule 逐文件做纯解析（不执行、不解析依赖），进程内几百文件 <1s。
//   用法：node --experimental-vm-modules .githooks/esm-syntax-check.mjs [--stdin | files...]
//   pre-commit 传 staged 的 .js/.mjs；CI 传 `git ls-files '*.js' '*.mjs'`。
import fs from 'node:fs';
import vm from 'node:vm';

const args = process.argv.slice(2);
let files = args;
if (args.includes('--stdin')) {
    const input = fs.readFileSync(0, 'utf8');
    files = input.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}
files = [...new Set(files)].filter(f => /\.(?:js|mjs)$/.test(f) && fs.existsSync(f));
const t0 = Date.now();
const bad = [];
for (const f of files) {
    try {
        new vm.SourceTextModule(fs.readFileSync(f, 'utf8'), { identifier: f });
    } catch (err) {
        const lines = String(err && err.stack || err).split(/\r?\n/).slice(0, 5).join('\n');
        bad.push({ f, msg: err && err.message ? err.message : String(err), lines });
    }
}
const ms = Date.now() - t0;
if (bad.length) {
    console.error(`❌ esm-syntax-check：${bad.length} 个文件语法错误（共查 ${files.length} 个）`);
    for (const b of bad.slice(0, 20)) console.error(`  ${b.f}: ${b.msg}\n${b.lines.split('\n').map(l => '    ' + l).join('\n')}`);
    process.exit(1);
}
console.log(`✅ esm-syntax-check：${files.length} 个 JS/MJS 文件语法通过（${ms}ms）`);