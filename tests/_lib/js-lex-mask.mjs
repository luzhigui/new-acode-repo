// tests/_lib/js-lex-mask.mjs | V1.0.0 | 2026-12-23 看板 #357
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
export const VER = 'tests/_lib/js-lex-mask.mjs V1.0.0';

import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const REGEX_PUNCT = '(,=:[!&|?{};+-*%^<>~';
const REGEX_KEYWORDS = new Set([
    'return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of',
    'instanceof', 'yield', 'await', 'else', 'do',
]);

// 保长度词法掩码：注释/字符串/模板/正则字面量逐字符换空格（保留 \n 与 \r），其余代码原样保留。
// 普通除法（a / b）、URL（http://）不误判为正则或注释；正则支持字符类、转义与 flags。
export function maskLexical(src) {
    const s = String(src ?? '');
    let out = '', i = 0;
    let prevSig = '', prevPrevSig = '', lastWord = '', inWord = false, wordDot = false;
    const regexAllowed = () => {
        if (!prevSig) return true;
        if (prevSig === '>' && prevPrevSig === '=') return true;
        if (lastWord && !wordDot && REGEX_KEYWORDS.has(lastWord)) return true;
        return REGEX_PUNCT.includes(prevSig);
    };
    const reset = () => { prevSig = 'x'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; };
    const keep = (ch) => (ch === '\n' || ch === '\r') ? ch : ' ';
    while (i < s.length) {
        const c = s[i], d = s[i + 1];
        if (c === '/' && d === '/') {
            out += '  '; i += 2;
            while (i < s.length && s[i] !== '\n' && s[i] !== '\r') { out += ' '; i++; }
            continue;
        }
        if (c === '/' && d === '*') {
            out += '  '; i += 2;
            while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) { out += keep(s[i]); i++; }
            if (i < s.length) { out += '  '; i += 2; }
            reset();
            continue;
        }
        if (c === '/' && regexAllowed()) {
            let j = i + 1, inClass = false, closed = -1;
            while (j < s.length) {
                const ch = s[j];
                if (ch === '\\') { j += 2; continue; }
                if (ch === '\n' || ch === '\r') break;
                if (ch === '[') inClass = true;
                else if (ch === ']') inClass = false;
                else if (ch === '/' && !inClass) { closed = j; break; }
                j++;
            }
            if (closed !== -1) {
                let k = closed + 1;
                while (k < s.length && /[A-Za-z]/.test(s[k])) k++;
                for (let t = i; t < k; t++) out += keep(s[t]);
                i = k;
                reset();
                continue;
            }
        }
        if (c === '"' || c === "'" || c === '`') {
            const q = c;
            out += ' '; i++;
            while (i < s.length) {
                const ch = s[i];
                if (ch === '\\') {
                    const e = s[i + 1] || '';
                    out += ' ' + keep(e);
                    i += 2; continue;
                }
                if (ch === q) { out += ' '; i++; break; }
                out += keep(ch);
                i++;
            }
            reset();
            continue;
        }
        out += c;
        if (/\s/.test(c)) {
            inWord = false;
        } else if (/[A-Za-z0-9_$]/.test(c)) {
            if (!inWord) { wordDot = prevSig === '.'; lastWord = c; inWord = true; }
            else lastWord += c;
            prevPrevSig = prevSig; prevSig = c;
        } else {
            lastWord = ''; inWord = false; wordDot = false;
            prevPrevSig = prevSig; prevSig = c;
        }
        i++;
    }
    return out;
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

// 在 maskLexical 上定位真声明并按括号配平切片；clean 与 masked 保持同偏移，便于回读字面量原文。
export function scanTopLevelBlock(src, declRe, openCh, closeCh) {
    const clean = String(src ?? '');
    const masked = maskLexical(clean);
    const re = new RegExp(declRe.source, declRe.flags.replace('g', ''));
    const m = re.exec(masked);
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

// 只读普查：列出 tests/ 下仍保留手写掩码/同体正则词法的扫描点，不改任何被调用方。
export async function census(rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')) {
    const out = [];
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
            if (rel === 'tests/_lib/js-lex-mask.mjs' || rel === 'tests/_lib/static-truth-slice.mjs') continue;
            const src = await readFile(p, 'utf8');
            const lines = src.split(/\r?\n/);
            for (let i = 0; i < lines.length; i++) {
                const m = /function\s+(maskQuotedForParse|maskLiteralsForEnum|stripCommentsPreserving|stripComments|matchBrace|maskComments)\s*\(|(?:const|let)\s+(maskQuotedForParse|maskLiteralsForEnum|maskComments)\s*=|regexPunct\s*=/.exec(lines[i]);
                if (m && !lines[i].includes('maskLexical')) out.push({ file: rel, line: i + 1, symbol: m[1] || m[2] || 'regexPunct' });
            }
        }
    };
    await visit(path.join(rootDir, 'tests'));
    return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

export function selfCheck() {
    const fails = [];
    const eq = (label, got, want) => {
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
    return fails;
}

const isMain = process.argv[1] && import.meta.url === new URL(`file:///${path.resolve(process.argv[1]).replace(/\\/g, '/')}`).href;
if (isMain) {
    if (process.argv[2] === '--census') {
        census().then(list => {
            console.log(`只读普查：tests/ 下仍有 ${list.length} 处手写词法扫描点（不改其判据）`);
            for (const x of list) console.log(`  - ${x.file}:${x.line} ${x.symbol}`);
        });
    } else {
        const fails = selfCheck();
        if (fails.length) {
            console.error(`[js-lex-mask] 自证失败 ${fails.length} 项：`);
            for (const f of fails) console.error('  ✗ ' + f);
            process.exit(1);
        }
        console.log(`公共词法扫描单点自证: 29/29 PASS（${VER}）`);
    }
}
