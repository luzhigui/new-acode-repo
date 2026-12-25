// V1.0.0 | 2026-12-25 看板 #435：体检守门「源码文本锚点」只读普查——扫描 tests/ 下 .js/.mjs 对主代码文件:行号、旧文件编号、易变源码文本 needle 的依赖，按风险分档排序；主跑恒 EXIT=0、只读不判红、不改既有判据/阈值/基线。
// 预估字节数：8983 字节
export const VER = 'tests/source-anchor-census.mjs V1.0.0';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const LAYERS = ['core', 'modules', 'render', 'ui', 'fx', 'infra', 'player'];

function buildLayerIndex(rootDir) {
    const fullFiles = new Map();
    const numbered = new Set();
    for (const layer of LAYERS) {
        const dir = path.join(rootDir, layer);
        if (!fs.existsSync(dir)) continue;
        for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
            if (!ent.isFile() || !ent.name.endsWith('.js')) continue;
            const rel = `${layer}/${ent.name}`;
            const text = fs.readFileSync(path.join(dir, ent.name), 'utf8');
            fullFiles.set(rel, text.split(/\r?\n/).length);
            const m = /^(\d{1,4})[-_]/.exec(ent.name);
            if (m) numbered.add(`${layer}/${Number(m[1])}`);
        }
    }
    return { fullFiles, numbered };
}

function walkTests(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) {
            if (ent.name === 'node_modules' || ent.name === '.mut' || ent.name === 'output') continue;
            walkTests(full, out);
        } else if (ent.isFile() && /\.(?:js|mjs)$/.test(ent.name)) {
            out.push(full);
        }
    }
    return out;
}

// 仅剥注释、保留字符串内容与换行；避免把注释里的历史编号算成运行期锚点风险。
function stripComments(src) {
    let out = '';
    let i = 0;
    let quote = null;
    while (i < src.length) {
        const ch = src[i];
        const nx = src[i + 1];
        if (quote) {
            out += ch;
            if (ch === '\\' && i + 1 < src.length) { out += src[i + 1]; i += 2; continue; }
            if (ch === quote) quote = null;
            i++;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; out += ch; i++; continue; }
        if (ch === '/' && nx === '/') {
            while (i < src.length && src[i] !== '\n') { out += ' '; i++; }
            continue;
        }
        if (ch === '/' && nx === '*') {
            out += '  '; i += 2;
            while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) {
                out += src[i] === '\n' ? '\n' : ' ';
                i++;
            }
            if (i < src.length) { out += '  '; i += 2; }
            continue;
        }
        out += ch;
        i++;
    }
    return out;
}

function countNumberRefs(text, index) {
    let count = 0;
    const numRe = /\b(core|modules|render|ui|fx|infra|player)\/(\d{1,4})(?![\w.-])/g;
    for (const m of text.matchAll(numRe)) {
        if (!index.numbered.has(`${m[1]}/${Number(m[2])}`)) count++;
    }
    return count;
}

export function analyzeSource(src, index) {
    const code = stripComments(src);
    const lineHits = [];
    const lineRe = /\b(core|modules|render|ui|fx|infra|player)\/([0-9]{1,4})-([A-Za-z0-9_.-]+\.js):(\d+)\b/g;
    for (const m of code.matchAll(lineRe)) {
        const rel = `${m[1]}/${m[2]}-${m[3]}`;
        const line = Number(m[4]);
        const max = index.fullFiles.get(rel);
        const missingFile = max === undefined;
        const outOfRange = !missingFile && (line < 1 || line > max);
        lineHits.push({ rel, line, missingFile, outOfRange });
    }
    const staleCodeRefs = countNumberRefs(code, index);
    const commentStaleRefs = Math.max(0, countNumberRefs(src, index) - staleCodeRefs);
    let textNeedles = 0;
    const needleRe = /(?:\.includes|\.indexOf)\(\s*(['"`])((?:\\.|(?!\1)[^\\]){8,})\1/g;
    for (const m of code.matchAll(needleRe)) {
        if (/=>|function\b|export\s|const\s|let\s|eventBus|register|\.js\b|\(\)|\{\}|return\s/.test(m[2])) textNeedles++;
    }
    const pathSet = new Set();
    const pathRe = /\b(?:core|modules|render|ui|fx|infra|player)\/[\w.-]+\.js\b/g;
    for (const m of code.matchAll(pathRe)) pathSet.add(m[0]);
    const mainPaths = pathSet.size;
    const lineRefs = lineHits.length;
    const outOfRange = lineHits.filter(h => h.outOfRange).length;
    const missingFiles = lineHits.filter(h => h.missingFile).length;
    const score = lineRefs * 8 + outOfRange * 15 + missingFiles * 12 + staleCodeRefs * 10 + commentStaleRefs + textNeedles * 2 + Math.min(10, mainPaths);
    let tier = 'LOW';
    if (outOfRange > 0 || missingFiles > 0 || staleCodeRefs > 0 || lineRefs >= 3 || textNeedles >= 5) tier = 'HIGH';
    else if (lineRefs > 0 || textNeedles > 0 || commentStaleRefs > 0 || mainPaths >= 6) tier = 'MEDIUM';
    return { score, tier, lineRefs, outOfRange, missingFiles, staleCodeRefs, commentStaleRefs, textNeedles, mainPaths };
}

function selftest() {
    const index = {
        fullFiles: new Map([['core/227-battle-round-prep.js', 200]]),
        numbered: new Set(['core/227']),
    };
    const cases = [
        ['行为断言不带源码锚点', "assert.ok(result.total > 0);", r => r.tier === 'LOW' && r.score === 0],
        ['行号锚点在范围内', "const ref = 'core/227-battle-round-prep.js:149';", r => r.lineRefs === 1 && r.outOfRange === 0 && r.tier === 'MEDIUM'],
        ['行号越界', "const ref = 'core/227-battle-round-prep.js:999';", r => r.outOfRange === 1 && r.tier === 'HIGH'],
        ['代码字符串引用旧文件编号', "const p = 'core/03';", r => r.staleCodeRefs === 1 && r.tier === 'HIGH'],
        ['注释里的旧编号只降为中等', "// core/03 registerDoubleStrike", r => r.commentStaleRefs === 1 && r.staleCodeRefs === 0 && r.tier === 'MEDIUM'],
        ['易变源码文本 needle', "const ok = src.includes('export function registerDoubleStrike(');", r => r.textNeedles === 1 && r.tier === 'MEDIUM'],
        ['主代码路径多但不锚行号', "const refs = ['core/a.js','core/b.js','core/c.js','core/d.js','core/e.js','core/f.js'];", r => r.mainPaths === 6 && r.tier === 'MEDIUM'],
    ];
    let pass = 0;
    for (const [name, src, judge] of cases) {
        const r = analyzeSource(src, index);
        const ok = judge(r);
        console.log(`${ok ? '✅' : '❌'} ${name} → ${JSON.stringify(r)}`);
        if (ok) pass++;
    }
    console.log(`── 自测结论：${pass}/${cases.length} ${pass === cases.length ? 'PASS' : 'FAIL'} ──`);
    return pass === cases.length;
}

function main() {
    if (process.argv.includes('--selftest')) {
        process.exit(selftest() ? 0 : 1);
    }
    const index = buildLayerIndex(root);
    const files = walkTests(here).filter(f => path.basename(f) !== 'source-anchor-census.mjs');
    const rows = [];
    for (const file of files) {
        const src = fs.readFileSync(file, 'utf8');
        const r = analyzeSource(src, index);
        rows.push({ file: path.relative(root, file).replace(/\\/g, '/'), ...r });
    }
    rows.sort((a, b) => b.score - a.score || a.file.localeCompare(b.file));
    const byTier = { HIGH: 0, MEDIUM: 0, LOW: 0 };
    const sum = { lineRefs: 0, outOfRange: 0, missingFiles: 0, staleCodeRefs: 0, commentStaleRefs: 0, textNeedles: 0, mainPaths: 0 };
    for (const r of rows) {
        byTier[r.tier]++;
        for (const k of Object.keys(sum)) sum[k] += r[k];
    }
    if (process.argv.includes('--json')) {
        console.log(JSON.stringify({ scanned: rows.length, byTier, sum, rows }, null, 2));
        return;
    }
    console.log(`源码文本锚点普查：扫描 tests/ 下 ${rows.length} 个 .js/.mjs（只读，不判红）`);
    console.log(`风险分档：HIGH ${byTier.HIGH} / MEDIUM ${byTier.MEDIUM} / LOW ${byTier.LOW}`);
    console.log(`命中合计：行号锚点 ${sum.lineRefs}（越界 ${sum.outOfRange} / 缺文件 ${sum.missingFiles}）· 旧编号(代码 ${sum.staleCodeRefs} / 注释 ${sum.commentStaleRefs}) · 文本 needle ${sum.textNeedles} · 主代码路径引用 ${sum.mainPaths}`);
    const top = rows.filter(r => r.tier !== 'LOW').slice(0, 20);
    if (top.length === 0) {
        console.log('Top 风险：无 HIGH/MEDIUM 文件');
    } else {
        console.log('Top 风险文件：');
        top.forEach((r, i) => {
            console.log(`${String(i + 1).padStart(2)}. [${r.tier} ${r.score}] ${r.file} — 行号${r.lineRefs}(越界${r.outOfRange}/缺${r.missingFiles}) 旧编号(码${r.staleCodeRefs}/注${r.commentStaleRefs}) 文本${r.textNeedles} 路径${r.mainPaths}`);
        });
    }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();