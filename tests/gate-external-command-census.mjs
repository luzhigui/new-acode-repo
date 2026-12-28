// tests/gate-external-command-census.mjs | V1.0.0 | 2026-12-28 看板 #489
// 只读普查：扫 HEALTH_TIERS.json gateSet（push 必绿唯一真源）的 15 项脚本及其直接 tests/_lib 依赖，
//   找出对外部二进制/命令（rg / git / python / npm / tsc 等）的调用，给可复算清单与替代形态。
//   只报不判红、不改 gateSet/判据/阈值/基线/退码；#488 已把 fact-render-audit 从 rg 改为纯 Node。
// 预估字节数：约 6 KB
export const VER = 'tests/gate-external-command-census.mjs V1.0.0';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const TIERS_REL = 'tests/_registry/HEALTH_TIERS.json';

// 匹配 execFileSync/execSync/spawnSync/spawn/exec 的首个命令参数（单/双引号）
const CALL_RE = /\b(?:execFileSync|execSync|spawnSync|spawn|exec)\s*\(\s*(['"])([^'"]+)\1/g;
// 通过 process.execPath 起 node 子进程不算外部二进制依赖
const NODE_BIN = new Set(['node', 'process.execPath']);

export function extractExternalCommands(src, stripComments = true) {
    const text = stripComments ? String(src || '').replace(/\/\*[\s\S]*?\*\/|\/\/[^\r\n]*/g, '') : String(src || '');
    const out = new Map();
    for (const m of text.matchAll(CALL_RE)) {
        let cmd = m[2].trim();
        if (!cmd || NODE_BIN.has(cmd)) continue;
        if (cmd.startsWith('node_modules/')) continue; // 受 package.json 约束的本地依赖
        const bin = path.basename(cmd).replace(/\.(exe|cmd|mjs|js)$/i, '');
        out.set(bin, (out.get(bin) || 0) + 1);
    }
    return out;
}

export function directLibImports(rel, src) {
    const out = [];
    const dir = path.dirname(rel);
    for (const m of String(src || '').matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
        const p = path.normalize(path.join(dir, m[1])).replace(/\\/g, '/');
        if (p.startsWith('tests/_lib/') && /\.(?:mjs|js)$/.test(p)) out.push(p);
    }
    return [...new Set(out)];
}

export function scanGateSet(root = ROOT) {
    const tiersPath = path.join(root, TIERS_REL);
    const tiers = JSON.parse(fs.readFileSync(tiersPath, 'utf8'));
    const rows = [];
    for (const g of (tiers.gateSet || [])) {
        const rel = g.script || '';
        if (!rel.startsWith('tests/') || !fs.existsSync(path.join(root, rel))) continue;
        const src = fs.readFileSync(path.join(root, rel), 'utf8');
        const cmds = extractExternalCommands(src);
        for (const lib of directLibImports(rel, src)) {
            const abs = path.join(root, lib);
            if (!fs.existsSync(abs)) continue;
            for (const [bin, n] of extractExternalCommands(fs.readFileSync(abs, 'utf8'))) {
                cmds.set(bin + '@' + path.basename(lib), (cmds.get(bin + '@' + path.basename(lib)) || 0) + n);
            }
        }
        if (cmds.size) rows.push({ label: g.label || rel, rel, cmds: [...cmds.entries()] });
    }
    return { gateCount: (tiers.gateSet || []).length, rows };
}

export function selftest() {
    const bad = [];
    const pos = "import { execFileSync } from 'node:child_process';\nexecFileSync('rg', ['-o', 'x']);\n// execFileSync('python', [])\n";
    const p = extractExternalCommands(pos);
    if (p.get('rg') !== 1 || p.size !== 1) bad.push('正/注释负路径：只应点出 rg 1 处，注释调用不得计入');
    const neg = "execFileSync(process.execPath, ['-e', '1']);\nimport 'node:fs';\n";
    if (extractExternalCommands(neg).size !== 0) bad.push('负路径：node 子进程与内置模块被误报为外部依赖');
    const imp = directLibImports('tests/foo.mjs', "import { x } from './_lib/bar.mjs';\nimport { y } from '../core/100.js';");
    if (imp.length !== 1 || imp[0] !== 'tests/_lib/bar.mjs') bad.push('直接依赖解析：应只收 tests/_lib 下的相对 import');
    if (bad.length) { console.log('❌ gate-external-command-census --selftest：' + bad.join('；')); process.exit(1); }
    console.log('✅ gate-external-command-census --selftest 3/3 PASS');
    process.exit(0);
}

if (process.argv.includes('--selftest')) selftest();

const { gateCount, rows } = scanGateSet();
console.log('── gateSet 硬门禁外部命令依赖普查（只读） ──');
console.log('硬门禁 ' + gateCount + ' 项 · 含外部命令 ' + rows.length + ' 项（范围：tests/ 下门禁脚本 + 直接 tests/_lib 依赖；node_modules/typescript/bin/tsc 属 package.json 显式依赖，不计 PATH 外部二进制）');
for (const r of rows) {
    for (const [bin, n] of r.cmds) {
        const alt = bin === 'rg' ? '纯 Node 逐行正则扫描（参 #488）'
            : bin === 'git' ? 'node:child_process 保留但需文件存在性前置守卫'
            : '待评估纯 Node / package.json 声明替代';
        console.log('  · ' + r.label + ' [' + r.rel + '] → ' + bin + ' ×' + n + ' ⇒ ' + alt);
    }
}
if (!rows.length) console.log('  （无：gateSet 全部不依赖外部二进制，仅 Node 内建 + package.json 显式依赖）');
console.log('✅ 只读普查完成，不改 gateSet/判据/阈值/基线/退码');
