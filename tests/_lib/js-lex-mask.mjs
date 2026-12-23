// tests/_lib/js-lex-mask.mjs | V1.5.1 | 2026-12-23 看板 #370
// 干什么：给「靠正则扫 JS 源码做静态判据」的体检脚本提供**唯一一份**保长度词法掩码 + 顶层块/属性键扫描。
// 为什么要有它：#337/#338/#340/#341/#349/#350/#351/#353/#354/#355/#356 连续 11 轮都在给不同脚本逐一补
//   「剥注释 + 单双引号 + 正则字面量 + 括号配平」，同一款假绿修一家另一家复发，口径还互不一致。
//   本件只统一**取样面**（字符串/模板/正则/注释同偏移抹空、保长度保换行、普通除法不误判），
//   不碰任何调用方的判据、阈值、基线或退码。
// 用法：
//   import { maskLexical, scanTopLevelBlock, extractTopLevelObjectKeys } from './_lib/js-lex-mask.mjs';
//   const masked = maskLexical(src);
//   const { found, cleanBlock, maskedBlock } = scanTopLevelBlock(src, /const\s+X\s*=/, '{', '}');
// 自证：node tests/_lib/js-lex-mask.mjs
// 只读普查：node tests/_lib/js-lex-mask.mjs --census
// 伪登记溯源：node tests/_lib/js-lex-mask.mjs --why <file> <token>
// V1.5.1 | 2026-12-23 看板 #370：新增 scanTopLevelBlocks(src, specs) 多声明批量定位（一次 maskLexical 返回 { key: {found, cleanBlock, maskedBlock, open, close} }），与逐个 scanTopLevelBlock 结果同形逐字一致；不改任何调用方判据/阈值/基线/退码。
// V1.5.0 | 2026-12-23 看板 #367/#372：词法内核抽到无 node 依赖的 tests/_lib/js-lex-core.js（浏览器双用 9004 也可同源 import），
//   本件只留 census/--why 的 node:* 读盘导入；模板串改用显式上下文栈修嵌套模板盲区（${ `...` }）；
//   census 排除 core 自身，isThinWrapper 认 lexScanCore/lexCleanCore 薄封装；判据/阈值/基线/退码零改。
// V1.1.0 | 2026-12-23 看板 #361：新增 maskLexicalWithOwner（逐字符归属 C/S/R/M）与 explainHits / --why 只读溯源，回答「疑似登记落在真代码还是注释/字符串/正则」。
export const VER = 'tests/_lib/js-lex-mask.mjs V1.5.1';

import { readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { lexScanCore } from './js-lex-core.js';

const REGEX_PUNCT = '(,=:[!&|?{};+-*%^<>~';
const REGEX_KEYWORDS = new Set([
    'return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of',
    'instanceof', 'yield', 'await', 'else', 'do',
]);

export const OWNER_LABEL = { C: '真代码', S: '字符串/模板', R: '正则字面量', M: '注释' };

// 保长度词法扫描内核已抽到 tests/_lib/js-lex-core.js（V1.0.0，#372）：零 node 依赖，浏览器双用 9004 同源引用同一份
//   masked/owners 实现（#367）。此处只做函数签名适配：{ mask, owners }。
function lexScan(src, withOwner = false) {
    const r = lexScanCore(String(src ?? ''), { withOwner });
    return { mask: r.masked, owners: r.owners };
}

export function maskLexical(src) {
    return lexScan(src, false).mask;
}

// #361：与 maskLexical 同源、同长度，额外给出每个字符的词法归属，供「伪登记溯源」只读报告。
export function maskLexicalWithOwner(src) {
    return lexScan(src, true);
}

// 列出 token 在源码中的每处命中及其词法归属（行/列/归属/源码行），纯只读、不改判据。
export function explainHits(src, token, owners = null) {
    const s = String(src ?? ''), t = String(token ?? '');
    if (!t) return [];
    const own = owners || maskLexicalWithOwner(s).owners;
    const hits = [];
    let pos = 0;
    while ((pos = s.indexOf(t, pos)) !== -1) {
        const line = s.slice(0, pos).split(/\r?\n/).length;
        const lineStart = s.lastIndexOf('\n', pos - 1) + 1;
        const nl = s.indexOf('\n', pos);
        const lineEnd = nl < 0 ? s.length : nl;
        const owner = own[pos] || 'C';
        hits.push({ line, col: pos - lineStart + 1, owner, label: OWNER_LABEL[owner], text: s.slice(lineStart, lineEnd).trim() });
        pos += t.length;
    }
    return hits;
}

// 在已掩码的源码上按括号配平找闭合位置；找不到返回 -1。
export function matchBracket(masked, openIdx, openCh = '{', closeCh = '}') {
    const s = String(masked ?? '');
    let depth = 0;
    for (let i = openIdx; i < s.length; i++) {
        if (s[i] === openCh) depth++;
        else if (s[i] === closeCh && --depth === 0) return i;
    }
    return -1;
}

// 在已掩码的源码上按已命中的声明正则 m 切出块；scanTopLevelBlock / scanTopLevelBlocks 共用同一份取样口径。
function blockResult(clean, masked, m, openCh = '{', closeCh = '}') {
    if (!m) return { found: false, cleanBlock: null, maskedBlock: null, open: -1, close: -1 };
    const open = masked.indexOf(openCh, m.index + m[0].length - 1);
    const close = open >= 0 ? matchBracket(masked, open, openCh, closeCh) : -1;
    if (close < 0) return { found: false, cleanBlock: null, maskedBlock: null, open, close };
    return {
        found: true,
        cleanBlock: clean.slice(open + 1, close),
        maskedBlock: masked.slice(open + 1, close),
        open, close,
    };
}

// 在 maskLexical 上定位真声明并按括号配平切片；clean 与 masked 保持同偏移，便于回读字面量原文。
export function scanTopLevelBlock(src, declRe, openCh, closeCh) {
    const clean = String(src ?? '');
    const masked = maskLexical(clean);
    const re = new RegExp(declRe.source, declRe.flags.replace('g', ''));
    return blockResult(clean, masked, re.exec(masked), openCh, closeCh);
}

// #370：多声明批量定位——整份源码只做一次 maskLexical，返回 { 声明名: { found, cleanBlock, maskedBlock, open, close } }。
//   specs 可传数组 [{ key, declRe, openCh = '{', closeCh = '}' }] 或对象 { key: { declRe, openCh, closeCh } }；
//   每个声明都与逐个 scanTopLevelBlock 同形一致；同名多声明取首个（同 scanTopLevelBlock）；不改任何调用方判据。
export function scanTopLevelBlocks(src, specs) {
    const clean = String(src ?? '');
    const masked = maskLexical(clean);
    const list = Array.isArray(specs)
        ? specs.map((s, i) => ({ key: String(s && (s.key ?? s.name) != null ? (s.key ?? s.name) : '#' + i), declRe: s && (s.declRe ?? s.re), openCh: s && s.openCh, closeCh: s && s.closeCh }))
        : Object.keys(specs || {}).map(k => { const s = specs[k] || {}; return { key: k, declRe: s.declRe ?? s.re ?? s, openCh: s.openCh, closeCh: s.closeCh }; });
    const out = {};
    for (const it of list) {
        if (!(it.declRe instanceof RegExp)) throw new TypeError('scanTopLevelBlocks: 声明 ' + it.key + ' 缺 declRe 正则');
        const re = new RegExp(it.declRe.source, it.declRe.flags.replace('g', ''));
        out[it.key] = blockResult(clean, masked, re.exec(masked), it.openCh, it.closeCh);
    }
    return out;
}

export function skipWsAt(src, i) {
    while (i < src.length && /\s/.test(src[i])) i++;
    return i;
}

export function readQuotedAt(src, i) {
    const q = src[i];
    if (q !== "'" && q !== '"') return null;
    let out = '', j = i + 1;
    while (j < src.length) {
        const c = src[j];
        if (c === '\\') { out += src[j + 1] || ''; j += 2; continue; }
        if (c === q) return { value: out, end: j + 1 };
        if (c === '\n' || c === '\r') return null;
        out += c; j++;
    }
    return null;
}

// 在 masked 真代码结构上扫顶层对象属性键，回 clean 读键原文（单/双引号/模板/合法标识符裸键）；
// 任意缩进/换行/尾逗号，字符串/正则/模板/注释里的伪键与嵌套键一律不收（#356 口径上提）。
export function extractTopLevelObjectKeys(clean, masked, start = 0, end = masked.length) {
    const keys = new Set();
    let depth = 0, expectKey = true;
    for (let i = start; i < end; i++) {
        const c = masked[i];
        if (c === '{' || c === '[' || c === '(') { depth++; continue; }
        if (c === '}' || c === ']' || c === ')') {
            if (depth === 0) break;
            depth--; continue;
        }
        if (c === ',' && depth === 0) { expectKey = true; continue; }
        if (c !== ':' || depth !== 0 || !expectKey) continue;
        let j = i - 1;
        while (j >= start && /\s/.test(clean[j])) j--;
        let key = null;
        const q = clean[j];
        if (q === "'" || q === '"' || q === '`') {
            let k = j - 1;
            while (k >= start) {
                if (clean[k] === q) {
                    let bs = 0, t = k - 1;
                    while (t >= start && clean[t] === '\\') { bs++; t--; }
                    if (bs % 2 === 0) break;
                }
                k--;
            }
            if (k >= start) {
                if (q === '`') key = clean.slice(k + 1, j);
                else {
                    const lit = readQuotedAt(clean, k);
                    if (lit && lit.end - 1 === j) key = lit.value;
                }
            }
        } else if (/[\w$]/.test(q || '')) {
            let k = j;
            while (k >= start && /[\w$]/.test(clean[k])) k--;
            if (/[A-Za-z_$]/.test(clean[k + 1] || '')) key = clean.slice(k + 1, j + 1);
        }
        if (key !== null) keys.add(key);
        expectKey = false;
    }
    return keys;
}

// #364：本地手写掩码 vs 公共 maskLexical 的逐样本等价性对拍器（纯只读，返回差异清单）。
// 每条样本比对「输出逐字一致 + 长度一致」，差异项给出首个不同下标与上下文，供收口前取证。
export function assertMaskEquivalent(localFn, samples) {
    const diffs = [];
    const list = (samples || []).map((x, i) => typeof x === 'string' ? { label: `样本${i + 1}`, src: x } : { label: x.label || `样本${i + 1}`, src: String(x.src ?? '') });
    for (const { label, src } of list) {
        const want = maskLexical(src);
        const got = String(localFn(src) ?? '');
        if (got === want) continue;
        const n = Math.min(got.length, want.length);
        let idx = -1;
        for (let i = 0; i < n; i++) { if (got[i] !== want[i]) { idx = i; break; } }
        diffs.push({
            label,
            index: idx < 0 ? n : idx,
            localLength: got.length,
            sharedLength: want.length,
            local: got.slice(Math.max(0, (idx < 0 ? n : idx) - 12), (idx < 0 ? n : idx) + 24),
            shared: want.slice(Math.max(0, (idx < 0 ? n : idx) - 12), (idx < 0 ? n : idx) + 24),
        });
    }
    return diffs;
}

// #368：一次掩码查多个 token，逐 token 给命中与 C/S/R/M 归属分布（纯只读）。
export function explainHitsMulti(src, tokens, owners = null) {
    const own = owners || maskLexicalWithOwner(src).owners;
    const uniq = [...new Set((Array.isArray(tokens) ? tokens : String(tokens || '').split(','))
        .map(t => String(t || '').trim()).filter(Boolean))];
    return uniq.map(token => {
        const hits = explainHits(src, token, own);
        const counts = { C: 0, S: 0, R: 0, M: 0 };
        for (const h of hits) counts[h.owner]++;
        return { token, hits, counts };
    });
}

const CENSUS_NAMES = new Set([
    'maskQuotedForParse', 'maskLiteralsForEnum', 'stripCommentsPreserving',
    'stripComments', 'matchBrace', 'maskComments', 'lexImportSource',
]);
const STATE_MACHINE_RE = /\bregexPunct\s*=|\bregexAllowed\s*\(|\bprevSig\b/;

// 薄封装：函数体只做一次公共件调用（无分支/循环/状态变量），不算手写扫描点（#366）。
function isThinWrapper(body) {
    const core = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').trim();
    if (/\b(?:if|for|while|switch|try|regexAllowed|regexPunct|prevSig)\b/.test(core)) return false;
    const calls = [...core.matchAll(/\b(maskLexical|maskLexicalWithOwner|stripCommentsMapped|stripCommentsPreserving|stripComments|lexScanCore|lexCleanCore|maskLexicalCore|maskLexicalWithOwnerCore)\s*\(/g)];
    if (calls.length !== 1) return false;
    return new RegExp('^(?:return\\s+)?(?:const\\s+[A-Za-z_$][\\w$]*\\s*=\\s*)?'
        + '(?:maskLexical|maskLexicalWithOwner|stripCommentsMapped|stripCommentsPreserving|stripComments|lexScanCore|lexCleanCore|maskLexicalCore|maskLexicalWithOwnerCore)\\s*\\([\\s\\S]*\\)\\s*;?$', 's').test(core);
}

// 纯函数版只读普查：区分「仅转发公共件的薄封装」与「真手写状态机」，字符串/注释里的伪函数不算。
export function censusFromSources(sources) {
    const out = [];
    for (const [rel, src0] of Object.entries(sources)) {
        if (rel === 'tests/_lib/js-lex-mask.mjs' || rel === 'tests/_lib/static-truth-slice.mjs' || rel === 'tests/_lib/js-lex-core.js') continue;
        const src = String(src0 ?? '');
        const masked = maskLexical(src);
        const fnRe = /(?:^|\n)[ \t]*(?:export\s+)?(?:async\s+)?(?:function\s+([A-Za-z_$][\w$]*)\s*\([^)]*\)\s*\{|(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*=>\s*\{)/g;
        const seen = new Set();
        let m;
        while ((m = fnRe.exec(masked))) {
            const name = m[1] || m[2];
            const open = m.index + m[0].length - 1;
            const close = matchBracket(masked, open, '{', '}');
            if (close < 0) continue;
            const body = masked.slice(open + 1, close);
            const line = masked.slice(0, m.index).split('\n').length;
            const handState = STATE_MACHINE_RE.test(body);
            if (CENSUS_NAMES.has(name) && !isThinWrapper(body)) {
                out.push({ file: rel, line, symbol: name });
                seen.add(line);
            } else if (handState && !isThinWrapper(body)) {
                out.push({ file: rel, line, symbol: `${name}(手写状态机)` });
                seen.add(line);
            }
            fnRe.lastIndex = close + 1;
        }
        const maskedLines = masked.split('\n');
        for (let i = 0; i < maskedLines.length; i++) {
            if (seen.has(i + 1)) continue;
            if (/^\s*regexPunct\s*=/.test(maskedLines[i])) {
                out.push({ file: rel, line: i + 1, symbol: 'regexPunct' });
            }
        }
    }
    return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

// 只读普查：列出 tests/ 下仍保留手写掩码/同体正则词法的扫描点，不改任何被调用方。
export async function census(rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')) {
    const sources = {};
    const visit = async (dir) => {
        for (const ent of await readdir(dir, { withFileTypes: true })) {
            const p = path.join(dir, ent.name);
            if (ent.isDirectory()) {
                if (ent.name === '_out' || ent.name === 'baselines' || ent.name === 'node_modules') continue;
                await visit(p);
                continue;
            }
            if (!/\.(?:mjs|js)$/.test(ent.name)) continue;
            const rel = path.relative(rootDir, p).replace(/\\/g, '/');
            sources[rel] = await readFile(p, 'utf8');
        }
    };
    await visit(path.join(rootDir, 'tests'));
    return censusFromSources(sources);
}

export function selfCheck() {
    const fails = [];
    let total = 0;
    const eq = (label, got, want) => {
        total++;
        if (got !== want) fails.push(`${label}: 期望 ${JSON.stringify(want)}，实得 ${JSON.stringify(got)}`);
    };
    const src = "const a = 1 / 2; // 行注释\nconst u = 'http://example.com';\n/* 块\n注释 */\nconst r = /a\\/\\/b/gi; const s = /}/; const c = /['\"]/;\n";
    const masked = maskLexical(src);
    eq('① 保长度', masked.length, src.length);
    eq('② 换行保留', masked.split('\n').length, src.split('\n').length);
    eq('③ 普通除法保留', masked.includes('1 / 2'), true);
    eq('④ 行注释抹空', masked.includes('行注释'), false);
    eq('⑤ 块注释抹空', masked.includes('块'), false);
    eq('⑥ URL 字符串抹空', masked.includes('example.com'), false);
    eq('⑦ 正则 /a\\/\\/b/gi 抹空', masked.includes('a\\/\\/b'), false);
    eq('⑧ 正则 /}/ 抹空', masked.includes('/}/'), false);
    eq('⑨ 正则 /[\'\"]/ 抹空', masked.includes("['\"]"), false);
    eq('⑩ 真代码保留', masked.includes('const a = 1 / 2;'), true);
    eq('⑪ 引号后代码保留', masked.includes('const s ='), true);

    const division = 'const x = a / b; const y = b?.c / d; return /re/g;';
    const dm = maskLexical(division);
    eq('⑫ 普通除法 a / b 保留', dm.includes('a / b'), true);
    eq('⑬ 可选链除法保留', dm.includes('b?.c / d'), true);
    eq('⑭ return 后正则识别', dm.includes('/re/g'), false);
    eq('⑮ 正则后语句保留', dm.includes('const y ='), true);

    const regexCases = [
        ['⑯ 字符类 /[}/]/', 'const r = /[}/]/; const k = 1;', 'const k = 1;'],
        ['⑰ 正则 flags /re/gimsuy', 'const r = /re/gimsuy; const k = 1;', 'const k = 1;'],
        ['⑱ URL 不判注释', 'const u = "http://a/b"; const k = 1;', 'const k = 1;'],
        ['⑲ 模板伪声明抹空', 'const t = `const X = 1;`; const k = 1;', 'const k = 1;'],
        ['⑳ 双引号伪声明抹空', 'const t = "const X = 1;"; const k = 1;', 'const k = 1;'],
        ['㉑ 单引号伪声明抹空', "const t = 'const X = 1;'; const k = 1;", 'const k = 1;'],
    ];
    for (const [label, code, keep] of regexCases) {
        eq(label, maskLexical(code).includes(keep), true);
    }

    eq('㉒ matchBracket 正则 /}/ 不截断', matchBracket(maskLexical('const O = { A: /}/g, B: 2 };'), 10), 26);
    eq('㉓ matchBracket 字符串 } 不截断', matchBracket(maskLexical('const O = { A: "}", B: 2 };'), 10), 25);
    eq('㉔ matchBracket 未闭合返回 -1', matchBracket(maskLexical('const O = { A: 1;'), 10), -1);

    const blockSrc = 'const X = { A: 1, B: /}/ }; const note = "const X = { FAKE: 1 };";';
    const b1 = scanTopLevelBlock(blockSrc, /const\s+X\s*=/, '{', '}');
    eq('㉕ scanTopLevelBlock 真声明命中', b1.found, true);
    eq('㉖ scanTopLevelBlock 真块内容', b1.cleanBlock, ' A: 1, B: /}/ ');
    const b2 = scanTopLevelBlock('/* const X = { FAKE: 1 }; */ const Y = 2;', /const\s+X\s*=/, '{', '}');
    eq('㉗ scanTopLevelBlock 块注释伪声明不命中', b2.found, false);
    const b3 = scanTopLevelBlock('const t = `const X = { FAKE: 1 };`;', /const\s+X\s*=/, '{', '}');
    eq('㉘ scanTopLevelBlock 字符串伪声明不命中', b3.found, false);

    const meta = 'export const META = {\n'
        + "\t'规则一(回归)': { tag: 'x', url: 'http://a/b', re: /}/, note: '伪键: 1' },\n"
        + '  "规则二(回归)": { tag: 2 },'
        + '        bareKey: { tag: 3 },'
        + '    // 注释伪键(回归): 1,\n'
        + '};';
    const mb = scanTopLevelBlock(meta, /export\s+const\s+META\s*=/, '{', '}');
    const keys = [...extractTopLevelObjectKeys(mb.cleanBlock, mb.maskedBlock)];
    eq('㉙ extractTopLevelObjectKeys 顶层键集合', JSON.stringify(keys), JSON.stringify(['规则一(回归)', '规则二(回归)', 'bareKey']));

    // #361：逐字符归属 + --why 只读溯源自证（12 路）
    const ownSrc = "const a = 1 / 2; // 行注释 TOKEN\nconst s = '字符串 TOKEN';\nconst t = `模板 TOKEN`;\n/* 块注释 TOKEN */\nconst r = /正则TOKEN/g;\nconst REAL = MECHANIC_TYPES.TOKEN;\n";
    const ow = maskLexicalWithOwner(ownSrc);
    eq('㉚ 归属数组与源码等长', ow.owners.length, ownSrc.length);
    eq('㉛ 归属掩码与 maskLexical 逐字一致', ow.mask, maskLexical(ownSrc));
    const hits = explainHits(ownSrc, 'TOKEN', ow.owners);
    eq('㉜ TOKEN 命中 6 处', hits.length, 6);
    eq('㉝ 行注释归属 M', hits[0].owner, 'M');
    eq('㉞ 单引号串归属 S', hits[1].owner, 'S');
    eq('㉟ 模板串归属 S', hits[2].owner, 'S');
    eq('㊱ 块注释归属 M', hits[3].owner, 'M');
    eq('㊲ 正则归属 R', hits[4].owner, 'R');
    eq('㊳ 真代码归属 C', hits[5].owner, 'C');
    eq('㊴ 真代码命中行号', hits[5].line, 6);
    eq('㊵ 普通除法两段归属 C', ownSrc.slice(ow.owners.findIndex(o => o === 'C'), ownSrc.indexOf(';')).includes('1 / 2'), true);
    eq('㊶ 归属标签非空', Object.keys(OWNER_LABEL).length, 4);
    eq('㊷ 空 token 返回空', explainHits(ownSrc, '').length, 0);

    // #366：census 薄封装排除 / 手写状态机收录正反自证（11 路）
    const censusSamples = {
        'tests/a-thin.mjs': [
            'import { stripCommentsMapped } from \'./_lib/static-truth-slice.mjs\';',
            'function stripComments(src) {',
            '    return stripCommentsMapped(src);',
            '}',
            'const maskLiteralsForEnum = (code) => maskLexical(code);',
        ].join('\n'),
        'tests/b-hand.mjs': [
            'function maskQuotedForParse(code) {',
            '    const regexPunct = \'(,=:[!&|?{};+-*%^<>~\';',
            '    let prevSig = \'\', out = \'\';',
            '    for (let i = 0; i < code.length; i++) { if (code[i] === \'/\') { out += \' \'; } }',
            '    return out;',
            '}',
            'function lexImportSource(src) {',
            '    const regexPunct = \'(,=:[!&|?{};+-*%^<>~\';',
            '    return src;',
            '}',
        ].join('\n'),
        'tests/c-pseudo.mjs': [
            'const note = "function maskComments(s) { return s; }";',
            '// function stripComments(src) { const prevSig = 1; }',
            'const real = (x) => x + 1;',
        ].join('\n'),
    };
    const censusHits = censusFromSources(censusSamples);
    eq('㊸ 薄封装不误报', censusHits.some(h => h.file === 'tests/a-thin.mjs'), false);
    eq('㊹ 手写状态机 maskQuotedForParse 收录', censusHits.some(h => h.symbol === 'maskQuotedForParse'), true);
    eq('㊺ 未知名手写状态机 lexImportSource 收录', censusHits.some(h => h.symbol === 'lexImportSource'), true);
    eq('㊻ 字符串/注释里的伪函数不收录', censusHits.some(h => h.file === 'tests/c-pseudo.mjs'), false);
    eq('㊼ 薄封装单行转发不误报', isThinWrapper(' return maskLexical(src); '), true);
    eq('㊽ 带分支的封装不算薄封装', isThinWrapper(' if (x) return maskLexical(src); return src; '), false);
    eq('㊾ 双公共件调用不算薄封装', isThinWrapper(' return stripComments(maskLexical(src)); '), false);
    eq('㊿ 手写状态机不算薄封装', isThinWrapper(' const regexPunct = "x"; return maskLexical(src); '), false);
    eq('㊿¹ 普查行号按源码计', censusHits.find(h => h.symbol === 'maskQuotedForParse').line, 1);
    eq('㊿² 公共件自身不进普查', censusHits.some(h => h.file === 'tests/_lib/js-lex-mask.mjs'), false);

    // #364：assertMaskEquivalent 等价性对拍正反自证（10 路）
    const eqSamples = [
        'const a = 1 / 2; // 行注释\nconst u = "http://a/b";',
        "const r = /a\\/\\/b/gi; const s = /}/; const c = /['\"]/;",
        'const t = `模板 ${x} 里的 // 与 /* 不算注释`; /* 块\n注释 */',
        "const s = '字符串 /* 非注释 */ 与 // 非注释';",
        'export const O = { A: /[}/]/, B: "}", C: 3 };',
    ];
    eq('㊿³ 等价转发零差异', assertMaskEquivalent(maskLexical, eqSamples).length, 0);
    eq('㊿⁴ 空样本集零差异', assertMaskEquivalent(maskLexical, []).length, 0);
    eq('㊿⁵ 仅去行注释的退化实现咬住', assertMaskEquivalent(s => s.replace(/^\s*\/\/.*$/gm, m => ' '.repeat(m.length)), eqSamples).length > 0, true);
    eq('㊿⁶ 正则不保护的退化实现咬住', assertMaskEquivalent(s => s.replace(/['"`][^'"`]*['"`]/g, m => ' '.repeat(m.length)), eqSamples).length > 0, true);
    eq('㊿⁷ 双引号漏处理的退化实现咬住', assertMaskEquivalent(s => s.replace(/'[^']*'/g, m => ' '.repeat(m.length)), eqSamples).length > 0, true);
    eq('㊿⁸ 长度塌陷的退化实现咬住', assertMaskEquivalent(s => s.replace(/\/\*[\s\S]*?\*\//g, ''), ['/* 块 */ const a = 1;']).length, 1);
    eq('㊿⁹ 差异项带首个不同下标', assertMaskEquivalent(s => s.replace(/\/\*[\s\S]*?\*\//g, ''), ['/* 块 */ const a = 1;'])[0].index, 1);
    eq('㊿¹⁰ 差异项带上下文', typeof assertMaskEquivalent(s => s.replace(/\/\*[\s\S]*?\*\//g, ''), ['/* 块 */ const a = 1;'])[0].shared, 'string');
    eq('㊿¹¹ 差异项带长度对照', assertMaskEquivalent(s => s.replace(/\/\*[\s\S]*?\*\//g, ''), ['/* 块 */ const a = 1;'])[0].localLength < assertMaskEquivalent(s => s.replace(/\/\*[\s\S]*?\*\//g, ''), ['/* 块 */ const a = 1;'])[0].sharedLength, true);
    eq('㊿¹² 带标签样本保留标签', assertMaskEquivalent(s => s.replace(/\/\*[\s\S]*?\*\//g, ''), [{ label: '块注释塌陷', src: '/* 块 */ const a = 1;' }])[0].label, '块注释塌陷');

    // #368：--why 多 token 与归属汇总正反自证（8 路）
    const multiSrc = '// TOKEN_A 注释\nconst s = "TOKEN_A 字符串";\nconst r = /TOKEN_B/;\nconst TOKEN_A = 1; const TOKEN_B = 2;\n';
    const multi = explainHitsMulti(multiSrc, 'TOKEN_A, TOKEN_B, TOKEN_A, , 不存在');
    eq('多 token 去重去空', multi.length, 3);
    eq('首 token 命中 3 处', multi[0].hits.length, 3);
    eq('首 token 归属分布', JSON.stringify(multi[0].counts), JSON.stringify({ C: 1, S: 1, R: 0, M: 1 }));
    eq('次 token 命中 2 处', multi[1].hits.length, 2);
    eq('次 token 归属分布', JSON.stringify(multi[1].counts), JSON.stringify({ C: 1, S: 0, R: 1, M: 0 }));
    eq('无命中 token 归属全 0', multi[2].hits.length + Object.values(multi[2].counts).reduce((a, b) => a + b, 0), 0);
    eq('空 token 列表返回空', explainHitsMulti(multiSrc, '').length, 0);
    eq('数组入参等价', JSON.stringify(explainHitsMulti(multiSrc, ['TOKEN_A'])), JSON.stringify(explainHitsMulti(multiSrc, 'TOKEN_A')));
// #367/#372：词法内核同源 + 嵌套模板盲区自证（7 路）
    const nt = 'const a = `outer ${ `it\'s ${x}` } tail`;\nconst X = FACT_TYPES.Y;\nconst K = BUFF_TYPES.STUN;\n';
    const nm = maskLexical(nt);
    eq('嵌套模板 masked 等长', nm.length, nt.length);
    eq('嵌套模板后真代码保留', nm.includes('FACT_TYPES.Y') && nm.includes('BUFF_TYPES.STUN'), true);
    eq('嵌套模板内层文本不漏进 masked', nm.includes("it's"), false);
    eq('嵌套模板外层文本抹空', nm.includes('outer') || nm.includes('tail'), false);
    eq('嵌套模板 owners 全 S', (() => { const o = maskLexicalWithOwner(nt).owners; const a2 = nt.indexOf('`'); const b2 = nt.indexOf(';', a2); return o.slice(a2, b2).every(x => x === 'S'); })(), true);
    eq('嵌套模板 owners 与 mask 一致', maskLexicalWithOwner(nt).mask, nm);
    const crlfT = 'const a = 1; // c\r\nconst T = `x\r\ny`; const K = 2;\r\n';
    eq('CRLF masked 等长保换行', maskLexical(crlfT).length === crlfT.length && maskLexical(crlfT).split('\n').length === crlfT.split('\n').length, true);    // #370：scanTopLevelBlocks 多声明批量定位正反自证（15 路）
    const mbSrc = "const A = { x: 1, y: { z: 2 } };\nconst B = [1, 2, { k: '}' }];\nexport const C = { re: /}/, s: \"}\", t: `}` };\n";
    const blks = scanTopLevelBlocks(mbSrc, [
        { key: 'A', declRe: /const\s+A\s*=/, openCh: '{', closeCh: '}' },
        { key: 'B', declRe: /const\s+B\s*=/, openCh: '[', closeCh: ']' },
        { key: 'C', declRe: /export\s+const\s+C\s*=/, openCh: '{', closeCh: '}' },
    ]);
    eq('blocks① 多声明 A 命中+嵌套括号完整', blks.A.found && blks.A.cleanBlock === ' x: 1, y: { z: 2 } ', true);
    eq('blocks② 多声明 B 方括号块命中', blks.B.cleanBlock, "1, 2, { k: '}' }");
    eq('blocks③ 多声明 C 不被字符串/正则/模板里的 } 截断', blks.C.found && blks.C.cleanBlock === ' re: /}/, s: "}", t: `}` ', true);
    eq('blocks④ C 的 maskedBlock 不含伪 } 而 cleanBlock 保原文', blks.C.maskedBlock.includes('}') === false && blks.C.cleanBlock.includes('/}/'), true);
    eq('blocks⑤ 批量结果与逐个 scanTopLevelBlock 同形一致(A)', JSON.stringify(blks.A), JSON.stringify(scanTopLevelBlock(mbSrc, /const\s+A\s*=/, '{', '}')));
    eq('blocks⑥ 批量结果与逐个 scanTopLevelBlock 同形一致(B)', JSON.stringify(blks.B), JSON.stringify(scanTopLevelBlock(mbSrc, /const\s+B\s*=/, '[', ']')));
    eq('blocks⑦ 批量结果与逐个 scanTopLevelBlock 同形一致(C)', JSON.stringify(blks.C), JSON.stringify(scanTopLevelBlock(mbSrc, /export\s+const\s+C\s*=/, '{', '}')));
    const pseudoSrc = "// const A = { FAKE: 1 };\nconst s = \"const A = { FAKE: 2 };\";\nconst r = /const A = { FAKE: 3 };/;\nconst t = `const A = { FAKE: 4 };`;\nconst A = { REAL: 1 };\n";
    const pseudoRes = scanTopLevelBlocks(pseudoSrc, { A: { declRe: /const\s+A\s*=/ } });
    eq('blocks⑧ 字符串/正则/注释/模板伪声明不抢先，命中真声明', pseudoRes.A.found && pseudoRes.A.cleanBlock === ' REAL: 1 ', true);
    const pseudoOnly = scanTopLevelBlocks('/* const A = { FAKE: 1 }; */ const t = `const A = { FAKE: 2 };`; const B = { OK: 1 };', [
        { key: 'A', declRe: /const\s+A\s*=/ }, { key: 'B', declRe: /const\s+B\s*=/ },
    ]);
    eq('blocks⑨ 只有伪声明时 A 不命中(found=false/null/open=-1)', pseudoOnly.A.found === false && pseudoOnly.A.cleanBlock === null && pseudoOnly.A.open === -1, true);
    eq('blocks⑩ 同源里真声明 B 照常命中', pseudoOnly.B.cleanBlock, ' OK: 1 ');
    const unclosed = scanTopLevelBlocks('const A = { x: 1; const B = { y: 2 };', [{ key: 'A', declRe: /const\s+A\s*=/ }, { key: 'B', declRe: /const\s+B\s*=/ }]);
    eq('blocks⑪ 未闭合 A found=false 且 open>=0/close=-1', unclosed.A.found === false && unclosed.A.cleanBlock === null && unclosed.A.open >= 0 && unclosed.A.close === -1, true);
    eq('blocks⑫ 未闭合不影响同源后续真声明 B', unclosed.B.cleanBlock, ' y: 2 ');
    const noOpen = scanTopLevelBlocks('const A = 1;', [{ key: 'A', declRe: /const\s+A\s*=/ }]);
    eq('blocks⑬ 缺左括号 open/close=-1 判未命中', noOpen.A.found === false && noOpen.A.open === -1 && noOpen.A.close === -1, true);
    const dupSrc = 'const A = { one: 1 }; const A = { two: 2 };';
    eq('blocks⑭ 同名多声明取首个', scanTopLevelBlocks(dupSrc, [{ key: 'A', declRe: /const\s+A\s*=/ }]).A.cleanBlock, ' one: 1 ');
    eq('blocks⑮ 缺声明键仍给 found=false 占位 / 空 specs 返回空对象', (() => { const r = scanTopLevelBlocks('const A = { x: 1 };', [{ key: 'A', declRe: /const\s+A\s*=/ }, { key: 'Z', declRe: /const\s+Z\s*=/ }]); return r.A.found === true && r.Z.found === false && JSON.stringify(scanTopLevelBlocks('x', [])) === '{}'; })(), true);

    fails.total = total;
    return fails;
}

const isMain = process.argv[1] && import.meta.url === new URL(`file:///${path.resolve(process.argv[1]).replace(/\\/g, '/')}`).href;
if (isMain) {
    if (process.argv[2] === '--census') {
        census().then(list => {
            console.log(`只读普查：tests/ 下仍有 ${list.length} 处手写词法扫描点（不改其判据）`);
            for (const x of list) console.log(`  - ${x.file}:${x.line} ${x.symbol}`);
        });
    } else if (process.argv[2] === '--why') {
        const target = process.argv[3], tokensArg = process.argv[4];
        if (!target || !tokensArg || !tokensArg.split(',').some(t => t.trim())) {
            console.error('用法：node tests/_lib/js-lex-mask.mjs --why <file> <token[,token...]>');
            process.exit(2);
        }
        const abs = path.isAbsolute(target) ? target : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..', target);
        const src = readFileSync(abs, 'utf8');
        const reports = explainHitsMulti(src, tokensArg);
        console.log(`伪登记溯源：${target} 共查 ${reports.length} 个 token（命中总数 ${reports.reduce((a, r) => a + r.hits.length, 0)}）`);
        for (const r of reports) {
            const c = r.counts;
            console.log(`  "${r.token}" 命中 ${r.hits.length} 处（真代码 ${c.C} / 字符串 ${c.S} / 正则 ${c.R} / 注释 ${c.M}）`);
            for (const h of r.hits) console.log(`    - ${h.line}:${h.col} [${h.label}] ${h.text}`);
        }
    } else {
        const fails = selfCheck();
        if (fails.length) {
            console.error(`[js-lex-mask] 自证失败 ${fails.length} 项：`);
            for (const f of fails) console.error('  ✗ ' + f);
            process.exit(1);
        }
        console.log(`公共词法扫描单点自证: ${fails.total}/${fails.total} PASS（${VER}）`);
    }
}
