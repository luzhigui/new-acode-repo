#!/usr/bin/env node
// ESM 语法门禁（2026-12-25 结构优化二十五 363/377 语法拆坏事故立）：
//   用 Node 内置 vm.SourceTextModule 逐文件做纯解析（不执行、不解析依赖），进程内几百文件 <1s。
//   用法：node --experimental-vm-modules .githooks/esm-syntax-check.mjs [--stdin | files...]
//   pre-commit 传 staged 的 .js/.mjs；CI 传 `git ls-files '*.js' '*.mjs'`。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const args = process.argv.slice(2);

// --link：扫主代码 7 目录，用 SourceTextModule.link 静态校验相对 import 目标存在 + 请求的导出名真实存在
//   （2026-12-25 ui/741 拆出漏 export PV、ui/740 漏 export PV_MS、ui/732 fallbackCopy 未导出 这类错，
//    语法检查/标识符审计都看不到，浏览器模板加载期直接 SyntaxError/ReferenceError）。
async function linkMainDirs() {
    const dirs = ['core', 'modules', 'render', 'ui', 'fx', 'infra', 'player'];
    const files = [];
    const walk = (rel) => {
        for (const ent of fs.readdirSync(rel, { withFileTypes: true })) {
            const r = path.join(rel, ent.name).replace(/\\/g, '/');
            if (ent.isDirectory()) walk(r);
            else if (/\.(?:js|mjs)$/.test(ent.name)) files.push(r);
        }
    };
    for (const d of dirs) if (fs.existsSync(d)) walk(d);
    const t0 = Date.now();
    const mods = new Map();
    const bad = [];
    for (const f of files) {
        try { mods.set(f, new vm.SourceTextModule(fs.readFileSync(f, 'utf8'), { identifier: f })); }
        catch (err) { bad.push(`[parse] ${f}: ${err && err.message || err}`); }
    }
    const linker = async (specifier, referencingModule) => {
        if (!specifier.startsWith('.')) throw new Error(`非相对依赖不支持静态链接：${specifier}（${referencingModule.identifier}）`);
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(referencingModule.identifier), specifier));
        const mod = mods.get(target);
        if (!mod) throw new Error(`导入目标不存在或解析失败：${specifier}（${referencingModule.identifier}）`);
        return mod;
    };
    for (const [f, mod] of mods) {
        try { await mod.link(linker); }
        catch (err) {
            const msg = err && err.stack || String(err);
            if (!/already been linked/.test(msg)) bad.push(`[link] ${f}: ${msg.split('\n')[0]}`);
        }
    }
    if (bad.length) {
        console.error(`❌ esm-syntax-check --link：${bad.length} 处模块链接/导出名错误（共查 ${files.length} 个主代码模块）`);
        for (const b of bad.slice(0, 20)) console.error('  ' + b);
        process.exit(1);
    }
    console.log(`✅ esm-syntax-check --link：${files.length} 个主代码模块导入导出链接通过（${Date.now() - t0}ms）`);
}

if (args.includes('--link')) {
    await linkMainDirs();
    process.exit(0);
}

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