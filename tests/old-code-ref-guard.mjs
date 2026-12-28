export const VER = 'tests/old-code-ref-guard.mjs V1.1.1';
import { readdirSync, readFileSync } from 'node:fs';
import { SCAN_DIRS as LAYERS } from './_lib/health-scan-dirs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const REF_RE = /\b(core|infra|modules|player|render|ui|fx)\/(\d+)(?!\d)/g;
const HIST_RE = /迁|搬|原/;
const OLD_LIMIT = { core: 200, infra: 100, modules: 300, player: 500, render: 400, ui: 700, fx: 600 };
function isOldRef(layer, num) {
    const lim = OLD_LIMIT[layer];
    return lim !== undefined && num < lim;
}
function commentsOf(src) {
    const out = [];
    const n = src.length;
    let i = 0, line = 1;
    let lastSig = ''; // 上一个非空白代码字符，用于判 / 是正则还是除号
    while (i < n) {
        const c = src[i], d = src[i + 1];
        if (c === '\n') { line++; i++; continue; }
        if (c === '/' && d === '/') {
            let j = i + 2;
            while (j < n && src[j] !== '\n' && src[j] !== '\r') j++;
            out.push({ line, text: src.slice(i, j) });
            i = j; continue;
        }
        if (c === '/' && d === '*') {
            const start = line;
            let j = i + 2;
            while (j < n && !(src[j] === '*' && src[j + 1] === '/')) { if (src[j] === '\n') line++; j++; }
            out.push({ line: start, text: src.slice(i, Math.min(n, j + 2)) });
            i = j + 2; continue;
        }
        if (c === '"' || c === "'") {
            const q = c; let j = i + 1;
            while (j < n && src[j] !== q) { if (src[j] === '\\') j++; if (src[j] === '\n') line++; j++; }
            i = j + 1; lastSig = q; continue;
        }
        if (c === '`') {
            let j = i + 1, depth = 0;
            while (j < n) {
                if (src[j] === '\\') { j += 2; continue; }
                if (src[j] === '\n') line++;
                if (src[j] === '`' && depth === 0) break;
                j++;
            }
            i = j + 1; lastSig = '`'; continue;
        }
        if (c === '/') {
            if (/[=(,:[!&|?{};+\-*%^~<>\n]/.test(lastSig) || lastSig === '') {
                let j = i + 1, cls = false;
                while (j < n && src[j] !== '\n') {
                    if (src[j] === '\\') { j += 2; continue; }
                    if (src[j] === '[') cls = true;
                    else if (src[j] === ']') cls = false;
                    else if (src[j] === '/' && !cls) break;
                    j++;
                }
                i = j + 1; lastSig = '/'; continue;
            }
            i++; lastSig = '/'; continue;
        }
        if (!/\s/.test(c)) lastSig = c;
        i++;
    }
    return out;
}
function scanSource(src) {
    const hits = [], exempt = [];
    for (const cm of commentsOf(src)) {
        REF_RE.lastIndex = 0;
        let m;
        while ((m = REF_RE.exec(cm.text)) !== null) {
            const layer = m[1], num = Number(m[2]);
            if (!isOldRef(layer, num)) continue;
            const rec = { line: cm.line, ref: m[0], text: cm.text.trim() };
            if (HIST_RE.test(cm.text)) exempt.push(rec); else hits.push(rec);
        }
    }
    return { hits, exempt };
}
function walk(dir, out) {
    let ents;
    try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return out; }
    for (const e of ents) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p, out);
        else if (e.isFile() && /\.(m?js)$/.test(e.name)) out.push(p);
    }
    return out;
}
const here = path.dirname(fileURLToPath(import.meta.url));
if (process.argv.includes('--selftest')) {
    const src = [
        "// 旧注释核心 core/12 选敌 core/10",           // 2 旧号 → 应命中
        "// 其它五层老号 player/42 render/35 fx/90 infra/50 ui/69", // 5 旧号 → 应命中
        "const a = '文本 core/15 在字符串里不算';",      // 字符串 → 不命中
        "const b = `模板 modules/26 也不算`;",            // 模板串 → 不命中
        "/* 块注释 modules/27 老号 */",                   // 1 旧号 → 应命中
        "// 原 core/11 的泛化（迁移说明）",               // 历史 → exempt
        "// 新号 core/212 与 modules/331 合法",           // 新号 → 不命中
        "// 新号 player/501 render/401 fx/601 infra/101 ui/701 合法", // 新号 → 不命中
        "const r = /core\\/10/;",                          // 正则字面量 → 不命中
        "const d = x / coreNum; // 除号后注释 modules/29 旧号" // 行尾注释 → 应命中
    ].join('\n');
    const { hits, exempt } = scanSource(src);
    const got = hits.map(h => h.ref).sort().join(',');
    const ok = got === 'core/10,core/12,fx/90,infra/50,modules/27,modules/29,player/42,render/35,ui/69' && exempt.length === 1 && exempt[0].ref === 'core/11';
    console.log(`selftest: ${ok ? 'PASS' : 'FAIL'} | 命中=[${got}] exempt=${exempt.length}`);
    process.exit(ok ? 0 : 1);
}
const root = path.resolve(here, '..');
let files = 0, hitCount = 0, exemptCount = 0;
const bad = [];
for (const layer of LAYERS) {
    for (const f of walk(path.join(root, layer), [])) {
        files++;
        const src = readFileSync(f, 'utf8');
        const { hits, exempt } = scanSource(src);
        exemptCount += exempt.length;
        for (const h of hits) {
            hitCount++;
            bad.push(`${path.relative(root, f).replace(/\\/g, '/')}:${h.line}  ${h.ref}  | ${h.text.slice(0, 120)}`);
        }
    }
}
if (hitCount > 0) {
    console.log(`❌ 主代码注释里仍有旧短编号 ${hitCount} 处（只看注释，基线 0）：`);
    for (const l of bad) console.log('  ' + l);
    console.log(`结果：FAIL（旧号 ${hitCount} 处；另有迁移说明豁免 ${exemptCount} 处）| ${VER}`);
    process.exit(1);
}
console.log(`✅ 主代码注释无七层旧短编号（扫 ${files} 文件；迁移说明豁免 ${exemptCount} 处）| ${VER}`);
process.exit(0);
