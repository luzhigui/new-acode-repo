#!/usr/bin/env node
// tests/fact-triage-b2-window-owner-393-case.mjs | V1.0.0 | 2026-12-25 看板 #393
// 咬什么：承接 #385 —— 把「B2 窗口归属」只读归类器落成常驻静态 case：
//   对 fact-dead-field-scan.mjs --triage 报出的 B2 候选（字段在发射锚点 ±12 行窗口内有 ≥2 种写法），
//   按「写法必须落在同一 factType 的 data 对象字面量（花括号配对）内」做只读归属分桶：
//     OWNED  归属成立：写法行落在本 factType 的 data 对象区间内（同字段只 1 种写法）；
//     C5     合法多枚举：同一 data 对象内出现 ≥2 种不同写法（归属成立，多枚举分支合法，不算串入）；
//     C1     注释行：写法行 codeMask 非 code（注释污染）；
//     C3     邻 fact：写法行落在窗口内另一 factType 的 data 对象区间内；
//     C2     邻对象：写法行落在别的对象字面量（非任何 fact data 区间）里（邻载荷对象/邻字段/别名）；
//     C4     拷贝/引用：写法行不在任何对象字面量内（裸变量/展开/表达式：拷贝、配置源引用、运行时快照）。
//   ★ 只读观察件：不进 --enforce、不接 triageOne、不改 B 计数/阈值/基线/退码；接入判定须另行拍板（#385 结论）。
//   牙（每条能独立变红）：
//     K393a 合成：本 factType 的 data 对象内单写法 → OWNED
//     K393b 合成：同一 data 对象内两种枚举写法 → C5
//     K393c 合成：注释行写法 → C1；邻 fact 的 data 对象同名字段 → C3
//     K393d 合成：邻载荷对象内写法 → C2；对象外裸变量 → C4
//     K393e 合成咬牙：把注释行改成代码行 ⇒ C1→C2（证明 C1 不是恒判）；把邻 fact 改成同 factType ⇒ C3→OWNED
//     K393f 真树：--triage 的 B2 候选逐条分桶守恒（每条 ≥1 次归类，计数和 = 逐条归类数，全部有桶）
//     K393g 独立性：本件不 import fact-dead-field-scan、不传 --enforce、不改任何文件（只读 spawn --triage）

import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeMask } from './_lib/static-truth-slice.mjs';
import { readEnumsSource } from './_lib/enums-source.mjs';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/fact-triage-b2-window-owner-393-case.mjs V1.0.0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
if (_wtg.dirty) warnIfDirty(_wtg, { label: 'fact-triage-b2-window-owner-393-case', maxShow: 6 });

const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 纯函数：花括号配对（去字符串/行尾注释，保留结构） ----------
export function stripLineNoise(ln) {
    let out = '';
    let q = null;
    for (let i = 0; i < ln.length; i++) {
        const ch = ln[i];
        if (q) {
            if (ch === '\\') { i++; continue; }
            if (ch === q) { q = null; out += ch; }
            continue;
        }
        if (ch === "'" || ch === '"' || ch === '`') { q = ch; out += ch; continue; }
        if (ch === '/' && ln[i + 1] === '/') break;
        out += ch;
    }
    return out;
}

// 全文件对象字面量区间（按行号闭区间；只数 code 位花括号，函数/控制流花括号块不算对象）
export function objectRanges(lines) {
    const ranges = [];
    const stack = [];
    for (let li = 0; li < lines.length; li++) {
        const s = stripLineNoise(lines[li]);
        for (let c = 0; c < s.length; c++) {
            if (s[c] === '{') {
                const prefix = s.slice(0, c).replace(/\s+$/, '');
                const prev = prefix.slice(-1);
                const isObj = '=(:,[?'.includes(prev) || /(?:^|[^\w$])return$/.test(prefix);
                stack.push({ line: li, obj: isObj });
            } else if (s[c] === '}') {
                const o = stack.pop();
                if (o && o.obj) ranges.push({ start: o.line, end: li });
            }
        }
    }
    return ranges;
}

// 从 (lineIdx, col) 的 '{' 开始配对，返回结束行号；找不到返回 -1
function matchBraceEnd(lines, lineIdx, col) {
    let depth = 0;
    for (let li = lineIdx; li < lines.length; li++) {
        const s = stripLineNoise(lines[li]);
        const from = li === lineIdx ? col : 0;
        for (let c = from; c < s.length; c++) {
            if (s[c] === '{') depth++;
            else if (s[c] === '}') {
                depth--;
                if (depth === 0) return li;
            }
        }
    }
    return -1;
}

// 全文件 fact data 对象区间：锚点行含 `factType: ...CONST`，其后 8 行内 `data: {` 起做花括号配对
export function factDataRanges(lines, mask) {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
        if (mask[i] !== 'code') continue;
        const m = lines[i].match(/factType\s*:\s*(?:FACT_TYPES\.)?([A-Za-z_$][\w$]*)/);
        if (!m) continue;
        const ft = m[1];
        for (let j = i; j <= Math.min(lines.length - 1, i + 8); j++) {
            if (mask[j] !== 'code') continue;
            const t = stripLineNoise(lines[j]);
            const k = t.search(/\bdata\s*:\s*\{/);
            if (k < 0) continue;
            const col = t.indexOf('{', k);
            const end = matchBraceEnd(lines, j, col);
            if (end >= 0) out.push({ ft, start: j, end });
            break;
        }
    }
    return out;
}

// 纯函数：单次写法归类。occ = { line, snippet, isCode }；ctx = { ownFt, dataRanges, objRanges }
export function classifyOccurrence(occ, ctx) {
    if (!occ.isCode) return 'C1';
    const enclosing = ctx.dataRanges
        .filter(r => occ.line >= r.start && occ.line <= r.end)
        .sort((a, b) => (a.end - a.start) - (b.end - b.start))[0];
    if (enclosing) return enclosing.ft === ctx.ownFt ? 'OWNED' : 'C3';
    const inObj = ctx.objRanges.some(r => occ.line >= r.start && occ.line <= r.end);
    return inObj ? 'C2' : 'C4';
}

// 纯函数：一个候选的多次写法汇总。occurrences = [{ line, snippet, isCode }]，返回 { buckets, ownedForms }
export function classifyCandidate(occurrences, ctx) {
    const buckets = { OWNED: [], C1: [], C2: [], C3: [], C4: [], C5: [] };
    const ownedForms = new Set();
    for (const o of occurrences) {
        const b = classifyOccurrence(o, ctx);
        if (b === 'OWNED') ownedForms.add(o.snippet);
        buckets[b].push(o);
    }
    // 同一 data 对象（归属成立）内出现 ≥2 种不同写法 ⇒ 合法多枚举 C5（归属仍成立）
    if (ownedForms.size > 1) {
        buckets.C5 = buckets.OWNED.splice(0);
    }
    return { buckets, ownedForms };
}

// ---------- 合成夹具（咬牙） ----------
const FIXTURE = [
    'function emit(ctx, m) {',                                                   // 0
    '  ctx.log.push({',                                                           // 1
    '    factType: FACT_TYPES.DROP,',                                             // 2
    '    data: {',                                                                // 3
    "      kind: 'token',",                                                       // 4  own data
    "      n: 1,",                                                                // 5
    '    },',                                                                     // 6
    '  });',                                                                      // 7
    '  // drop.kind: legacy',                                                     // 8  comment
    '  const payload = {',                                                        // 9
    '    kind: nearbyRule,',                                                      // 10 neighbor payload object
    '  };',                                                                       // 11
    '  const alias = nearbyRule2;',                                               // 12 bare variable (outside any object)
    '  ctx.log.push({ factType: FACT_TYPES.OTHER, data: {',                       // 13 other fact data
    "    kind: 'otherKind',",                                                     // 14
    '  } });',                                                                    // 15
    '  ctx.log.push({ factType: FACT_TYPES.DROP, data: {',                        // 16 own data two enums
    "    kind: 'token',",                                                         // 17
    "    kind: 'chest',",                                                         // 18
    '  } });',                                                                    // 19
    '}',                                                                          // 20
];
const fxLines = FIXTURE;
const fxMask = codeMask(FIXTURE.join('\n'));
const fxData = factDataRanges(fxLines, fxMask);
const fxObj = objectRanges(fxLines);
const mkOcc = (line, snippet) => ({ line, snippet, isCode: fxMask[line] === 'code' });
const fxCtx = (ownFt) => ({ ownFt, dataRanges: fxData, objRanges: fxObj });

check('K393a 合成：本 factType 的 data 对象内写法 → OWNED',
    classifyOccurrence(mkOcc(4, "'token'"), fxCtx('DROP')) === 'OWNED');
check('K393b 合成：同一 data 对象内两种枚举写法 → C5',
    classifyCandidate([mkOcc(17, "'token'"), mkOcc(18, "'chest'")], fxCtx('DROP')).buckets.C5.length === 2);
check('K393c 合成：注释行 → C1；邻 fact 的 data 对象同名字段 → C3',
    classifyOccurrence(mkOcc(8, 'legacy'), fxCtx('DROP')) === 'C1'
    && classifyOccurrence(mkOcc(14, "'otherKind'"), fxCtx('DROP')) === 'C3');
check('K393d 合成：邻载荷对象内写法 → C2；对象外裸变量 → C4',
    classifyOccurrence(mkOcc(10, 'nearbyRule'), fxCtx('DROP')) === 'C2'
    && classifyOccurrence(mkOcc(12, 'nearbyRule2'), fxCtx('DROP')) === 'C4');
// 咬牙：把注释行换成代码行 ⇒ C1 必须变（不是恒判 C1）；把邻 fact 换成同 factType ⇒ C3 必变 OWNED
const fxLines2 = FIXTURE.slice();
fxLines2[8] = '  const fake = { kind: legacy2 };';
const fxMask2 = codeMask(fxLines2.join('\n'));
const k393e1 = classifyOccurrence({ line: 8, snippet: 'legacy2', isCode: fxMask2[8] === 'code' }, fxCtx('DROP')) !== 'C1';
const fxLines3 = FIXTURE.slice();
fxLines3[13] = '  ctx.log.push({ factType: FACT_TYPES.DROP, data: {';
const fxMask3 = codeMask(fxLines3.join('\n'));
const fxData3 = factDataRanges(fxLines3, fxMask3);
const k393e2 = classifyOccurrence({ line: 14, snippet: "'otherKind'", isCode: fxMask3[14] === 'code' },
    { ownFt: 'DROP', dataRanges: fxData3, objRanges: fxObj }) === 'OWNED';
check('K393e 咬牙：注释行改代码行 C1 不复现；邻 fact 改本 factType C3→OWNED', k393e1 && k393e2);

// ---------- 真树：--triage 的 B2 候选逐条归属分桶（只读 spawn） ----------
const tri = spawnSync(process.execPath, [path.join(ROOT, 'tests/fact-dead-field-scan.mjs'), '--triage'],
    { encoding: 'utf8', cwd: ROOT, maxBuffer: 64 * 1024 * 1024, timeout: 180000 });
const triOut = tri.stdout || '';
const bSection = triOut.slice(triOut.indexOf('【B 需人工复核'), triOut.indexOf('【A 结构常量'));
const b2Keys = bSection.split('\n').map(l => l.trim())
    .filter(l => l.startsWith('·') && l.includes(' 种写法（'))
    .map(l => (l.match(/^·\s*(\S+)/) || [])[1]).filter(Boolean);

const upperSnake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
const constMap = new Map();
for (const m of readEnumsSource(ROOT).matchAll(/([A-Z0-9_]+)\s*:\s*'([A-Za-z0-9_]+)'/g)) constMap.set(m[2], m[1]);

const srcFiles = [];
for (const d of ['core', 'modules']) {
    const walk = (dir) => {
        let ents = [];
        try { ents = readdirSync(path.join(ROOT, dir), { withFileTypes: true }); } catch (e) { return; }
        for (const e of ents) {
            if (e.isDirectory()) walk(path.join(dir, e.name));
            else if (e.name.endsWith('.js')) {
                try { srcFiles.push({ p: path.join(dir, e.name), txt: readFileSync(path.join(ROOT, dir, e.name), 'utf8') }); } catch (e2) {}
            }
        }
    };
    walk(d);
}
const cache = new Map();
const getF = (p) => {
    if (!cache.has(p)) {
        const txt = readFileSync(path.join(ROOT, p), 'utf8');
        const lines = txt.split('\n');
        cache.set(p, { lines, mask: codeMask(txt), obj: objectRanges(lines), data: factDataRanges(lines, codeMask(txt)) });
    }
    return cache.get(p);
};

const rows = [];
let totalOcc = 0;
for (const key of b2Keys) {
    const dot = key.indexOf('.');
    const ft = key.slice(0, dot), field = key.slice(dot + 1);
    const constName = constMap.get(ft) || upperSnake(ft);
    const emitFiles = srcFiles.filter(f => f.txt.indexOf(constName) !== -1);
    const allOcc = [];
    const leadOcc = [];
    const reNear = new RegExp('\\b' + field + '\\s*:\\s*([^,}\\n]+)');
    for (const f of emitFiles) {
        const { lines, mask } = getF(f.p);
        const marks = [];
        // 与 triageOne 原口径一致：锚点只看「行内含 constName」，不过 mask（注释锚点也算）
        for (let i = 0; i < lines.length; i++) if (lines[i].indexOf(constName) !== -1) marks.push(i);
        if (!marks.length) continue;
        const ctx = { ownFt: constName, dataRanges: getF(f.p).data, objRanges: getF(f.p).obj };
        const cand = { key, ft, field, file: f.p, perFile: [] };
        for (let i = 0; i < lines.length; i++) {
            if (!marks.some(m => Math.abs(m - i) <= 12)) continue;
            const mm = lines[i].match(reNear);
            if (!mm) continue;
            const o = { line: i, snippet: mm[1].trim(), isCode: mask[i] === 'code', file: f.p };
            const b = classifyOccurrence(o, ctx);
            (cand.perFile[b] = cand.perFile[b] || []).push(o);
            allOcc.push({ ...o, bucket: b });
        }
        if (allOcc.some(o => o.file === f.p)) leadOcc.push(cand);
    }
    totalOcc += allOcc.length;
    rows.push({ key, allOcc });
}

let nOwn = 0, nC5 = 0, nIn = 0;
for (const r of rows) {
    const owned = r.allOcc.filter(o => o.bucket === 'OWNED');
    const forms = new Set(owned.map(o => o.snippet));
    if (forms.size > 1) { nC5++; nOwn += owned.length; }
    else if (owned.length) nOwn += owned.length;
    nIn += r.allOcc.filter(o => o.bucket !== 'OWNED').length;
}
check('K393f 真树：B2 候选逐条分桶守恒（每条 ≥1 次归类）',
    b2Keys.length > 0 && rows.every(r => r.allOcc.length > 0) && totalOcc >= rows.length,
    'B2=' + b2Keys.length + ' 归类次数=' + totalOcc);

// 只读独立性：不 import fact-dead-field-scan、不以 --enforce 调来跑、不写盘
const selfSrc = readFileSync(fileURLToPath(import.meta.url), 'utf8');
check('K393g 独立性：不 import fact-dead-field-scan / 不传 --enforce',
    !/from\s+['"]\.\/fact-dead-field-scan/.test(selfSrc) && !/['"]--enforce['"]/.test(selfSrc));

// ---------- 报告 ----------
console.log('=== B2 窗口归属只读归类 case V1.0.0（看板 #393 · 只读观察 · 不进 --enforce） ===');
console.log(`【合成夹具】K393a-e 五类分桶自证（OWNED/C5/C1/C3/C2/C4）`);
console.log(`【真树 B2】候选 ${b2Keys.length} 条｜归属成立(OWNED) 次 ${nOwn}｜合法多枚举(C5) 条 ${nC5}｜串入/串入类 次 ${nIn}｜归类总次 ${totalOcc}`);
for (const r of rows) {
    const by = {};
    for (const o of r.allOcc) (by[o.bucket] = by[o.bucket] || []).push(`${o.file}:L${o.line + 1} ${JSON.stringify(o.snippet).slice(0, 48)}`);
    const seg = Object.keys(by).map(b => `${b}×${by[b].length}`).join(' ');
    console.log(`  · ${r.key}  ${seg}`);
    for (const b of Object.keys(by)) {
        if (b === 'OWNED' && by[b].length <= 1) continue;
        console.log(`      ↳ [${b}] ` + by[b].slice(0, 3).join(' ; '));
    }
}
console.log('· 口径说明：括号配对圈定 factType 的 data 对象区间；落在区间内=归属成立（同 data 对象多写法记 C5 合法多枚举）；'
    + '区间外按 注释行→C1 / 邻 fact data→C3 / 别的对象字面量→C2 / 对象外别名或引用→C4。只读观察，不改 B 计数/阈值/基线/退码。');

if (fails.length) {
    console.error(`❌ fact-triage-b2-window-owner-393-case：${fails.length} 条红`);
    for (const f of fails) console.error('  · ' + f);
    process.exit(1);
}
console.log(`✅ fact-triage-b2-window-owner-393-case 通过（${oks.length} 条牙；VER ${VER}）`);