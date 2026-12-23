#!/usr/bin/env node
// tests/dead-field-constprop-selftest.mjs | V1.3.0 | 2026-12-23 #352
// 预估字节数：约 43 KB
// 新算法：死字段 triage 的「静态常量传播分桶」—— 把旧 triageOne 误推 B 桶的静态可证唯一值捞回来。
//
// V1.3.0（#352）：
//   新增 scanFormEvidence/collectFormEvidence：±12 行窗口冒号写法在掩码行定位、值回干净行读取；
//   对象简写字段 `field,` 单独归因 shorthandHits（只读证据、不进 forms、不改 A/B/C 判定与阈值）；
//   C3 proof/--report 列出简写命中文件:行与命中数，补简写正例与字符串/注释/数组反例自证。
//
// V1.2.0（#351）：
//   matchBrace 识别正则字面量（字符类/转义/flags），保留普通除法；collectEnumBlock 改为结构扫描：
//   字符串/正则同偏移掩空后找键，值回 clean 同偏移读，避免正则/字符串里的伪键与花括号错配；
//   补正则花括号/引号/除法/伪键正反自证；A/B/C 原判定与阈值零改。
//
// V1.1.0（#342）：
//   ① 剥注释统一复用公共 `_lib/static-truth-slice.mjs` 的 stripComments（删掉本地 maskComments，
//      消除与公共口径分叉；公共件已认正则字面量 /['"]/，行号仍保齐）；
//   ② C 桶补归因：C1（代码层无发射点、仅注释提及，证据列注释文件:行）/ C2（全仓无提及）/
//      C3（代码有提及但 ±12 行窗口未定位字段写法）；A/B/C 原判定与阈值零改；
//   ③ 合成样本扩至 24 条，含 C1/C2/C3 正反自证与变异咬牙（故意改坏归因/常量表必须被咬住）。
//
// 新方法（独立判据，不改旧 triageOne 一行、不进 --enforce、不改阈值/基线/退码）：
//   ① parseEnumLiterals：花括号平衡解析 infra/*.js 的全部 export const 枚举（含嵌套对象），
//      得到「枚举点路径 → 字面量」静态真值表（不 eval、不 import 执行主代码，复用静态文本真源）；
//   ② parseLocalConsts：从发射文件剥注释源码中解析 const 名 → 字面量；
//   ③ resolveLiteral：字面量 / 枚举点路径 / 局部 const 三路可证；三元、调用、未知变量一律 dynamic；
//   ④ classifyConstProp：全部发射写法静态可证且收敛到同一值、并等于实测唯一值 → A1/A2/A3；
//      否则退 B1（单写法不可证/值不符）/B2（多写法异值或含不可证）/C（无发射点，细归因 C1/C2/C3）。
//   A1 = 单字面量；A2 = 单枚举/局部常量引用；A3 = 多写法同值收敛（含注释污染清洗）。
//
// 用法：
//   node tests/dead-field-constprop-selftest.mjs                       # 合成正反样本自证（默认，26 条）
//   node tests/dead-field-constprop-selftest.mjs --report <triage.txt> # 对真树 triage 输出做升级取证
//   --report 不硬编码任何绝对读数（抗并行漂移），只校验分桶守恒与证据闭合。
export const VER = 'tests/dead-field-constprop-selftest.mjs V1.3.0';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function skipWsAt(src, i) {
    while (i < src.length && /\s/.test(src[i])) i++;
    return i;
}

// #351：注释已由 stripComments 剥掉；这里再把字符串/正则同偏移抹空（保留换行），用于枚举结构扫描。
function maskLiteralsForEnum(code) {
    const s = String(code || '');
    let out = '', i = 0;
    let prevSig = '', prevPrevSig = '', lastWord = '', inWord = false, wordDot = false;
    const regexPunct = '(,=:[!&|?{};+-*%^<>~';
    const regexKeywords = new Set(['return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of', 'instanceof', 'yield', 'await', 'else', 'do']);
    const regexAllowed = () => {
        if (!prevSig) return true;
        if (prevSig === '>' && prevPrevSig === '=') return true;
        if (lastWord && !wordDot && regexKeywords.has(lastWord)) return true;
        return regexPunct.includes(prevSig);
    };
    const reset = () => { prevSig = 'x'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; };
    while (i < s.length) {
        const c = s[i], d = s[i + 1];
        if (c === '/' && d === '/') {
            out += '  '; i += 2;
            while (i < s.length && s[i] !== '\n') { out += ' '; i++; }
            continue;
        }
        if (c === '/' && d === '*') {
            out += '  '; i += 2;
            while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) {
                out += s[i] === '\n' ? '\n' : ' '; i++;
            }
            if (i < s.length) { out += '  '; i += 2; }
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
                for (let t = i; t < k; t++) out += s[t] === '\n' ? '\n' : ' ';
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
                    out += ' ' + (e === '\n' ? '\n' : ' ');
                    i += 2; continue;
                }
                if (ch === q) { out += ' '; i++; break; }
                out += ch === '\n' ? '\n' : ' ';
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

// #351：matchBrace 识别正则字面量（字符类/转义/flags），保留普通除法（a / b）与字符串跳过。
function matchBrace(src, openIdx) {
    let depth = 0;
    let quote = null;
    let prevSig = '', prevPrevSig = '', lastWord = '', inWord = false, wordDot = false;
    const regexPunct = '(,=:[!&|?{};+-*%^<>~';
    const regexKeywords = new Set(['return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of', 'instanceof', 'yield', 'await', 'else', 'do']);
    const regexAllowed = () => {
        if (!prevSig) return true;
        if (prevSig === '>' && prevPrevSig === '=') return true;
        if (lastWord && !wordDot && regexKeywords.has(lastWord)) return true;
        return regexPunct.includes(prevSig);
    };
    const reset = () => { prevSig = 'x'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; };
    for (let i = openIdx; i < src.length; i++) {
        const c = src[i], d = src[i + 1];
        if (quote) {
            if (c === '\\') { i++; continue; }
            if (c === quote) { quote = null; reset(); }
            continue;
        }
        if (c === '/' && regexAllowed()) {
            let j = i + 1, inClass = false, closed = -1;
            while (j < src.length) {
                const ch = src[j];
                if (ch === '\\') { j += 2; continue; }
                if (ch === '\n' || ch === '\r') break;
                if (ch === '[') inClass = true;
                else if (ch === ']') inClass = false;
                else if (ch === '/' && !inClass) { closed = j; break; }
                j++;
            }
            if (closed !== -1) {
                i = closed;
                while (i + 1 < src.length && /[A-Za-z]/.test(src[i + 1])) i++;
                reset();
                continue;
            }
        }
        if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
        if (c === '{') depth++;
        else if (c === '}') {
            depth--;
            if (depth === 0) return i;
        }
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
    }
    return -1;
}

function decodeLiteral(raw) {
    const s = String(raw || '').trim();
    if (s === 'true' || s === 'false') return s;
    if (/^-?\d+(?:\.\d+)?$/.test(s)) return s;
    const m = /^(['"`])([\s\S]*)\1$/.exec(s);
    if (m) return m[2];
    return null;
}

function readEnumLiteralAt(src, pos) {
    const q = src[pos];
    if (q === "'" || q === '"' || q === '`') {
        let raw = q, j = pos + 1;
        while (j < src.length) {
            const c = src[j];
            if (c === '\\') { raw += c + (src[j + 1] || ''); j += 2; continue; }
            raw += c; j++;
            if (c === q) return { raw, end: j, value: decodeLiteral(raw) };
            if (c === '\n') return null;
        }
        return null;
    }
    const m = /^(true|false|-?\d+(?:\.\d+)?)(?![\w$.])/.exec(src.slice(pos));
    if (m) return { raw: m[1], end: pos + m[1].length, value: decodeLiteral(m[1]) };
    return null;
}

/** 递归解析一个花括号块：字面量成员 + 嵌套对象成员，产出「路径 → 字面量」。
 *  #351：键名/结构在 maskLiteralsForEnum 上扫描（字符串/正则里的伪键、花括号不参与），值回 clean 同偏移读。 */
function collectEnumBlock(body, prefix, map) {
    const clean = stripComments(body);
    const masked = maskLiteralsForEnum(clean);
    let i = 0, paren = 0, bracket = 0;
    while (i < masked.length) {
        const ch = masked[i];
        if (ch === '{') {
            const close = matchBrace(masked, i);
            if (close < 0) break;
            i = close + 1; continue;
        }
        if (ch === '(') { paren++; i++; continue; }
        if (ch === ')') { if (paren > 0) paren--; i++; continue; }
        if (ch === '[') { bracket++; i++; continue; }
        if (ch === ']') { if (bracket > 0) bracket--; i++; continue; }
        if (paren === 0 && bracket === 0 && /[A-Za-z_$]/.test(ch) && !/[\w$]/.test(masked[i - 1] || '')) {
            let j = i + 1;
            while (j < masked.length && /[\w$]/.test(masked[j])) j++;
            const key = masked.slice(i, j);
            const colon = skipWsAt(masked, j);
            if (masked[colon] === ':' && masked[colon + 1] !== ':') {
                const valPos = skipWsAt(clean, colon + 1);
                if (masked[valPos] === '{') {
                    const close = matchBrace(masked, valPos);
                    if (close > 0) {
                        collectEnumBlock(clean.slice(valPos + 1, close), prefix + '.' + key, map);
                        i = close + 1; continue;
                    }
                }
                const lit = readEnumLiteralAt(clean, valPos);
                if (lit && lit.value !== null) {
                    map.set(prefix + '.' + key, lit.value);
                    i = valPos + 1; continue;
                }
                i = j; continue;
            }
            i = j; continue;
        }
        i++;
    }
    return map;
}

/** 解析若干源码中的 export const 枚举对象（含 Object.freeze 与嵌套对象）。 */
export function parseEnumLiterals(src) {
    const clean = stripComments(src);
    const masked = maskLiteralsForEnum(clean);
    const map = new Map();
    const re = /(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\s*=\s*(?:Object\.freeze\(\s*)?\{/g;
    let m;
    while ((m = re.exec(masked))) {
        const open = m.index + m[0].length - 1;
        const close = matchBrace(masked, open);
        if (close < 0) continue;
        collectEnumBlock(clean.slice(open + 1, close), m[1], map);
        re.lastIndex = close + 1;
    }
    return map;
}

/** 解析单个发射文件里的 const 名 → 字面量（仅剥注释后的代码）。 */
export function parseLocalConsts(src) {
    const masked = stripComments(src);
    const map = new Map();
    const re = /\bconst\s+([A-Za-z_$][\w$]*)\s*=\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`|true|false|-?\d+(?:\.\d+)?)\s*(?:[,;\n]|$)/g;
    let m;
    while ((m = re.exec(masked))) {
        const val = decodeLiteral(m[2]);
        if (val !== null) map.set(m[1], val);
    }
    return map;
}

/** 把一条发射点写法解析成静态可证字面量；不可证一律 dynamic。 */
export function resolveLiteral(raw, ctx = {}) {
    const enums = ctx.enums instanceof Map ? ctx.enums : new Map();
    const localConsts = ctx.localConsts instanceof Map ? ctx.localConsts : new Map();
    const s = String(raw || '').trim().replace(/[,;}\s]+$/, '');
    if (!s) return { kind: 'dynamic', value: null, reason: '空写法' };
    const lit = decodeLiteral(s);
    if (lit !== null) return { kind: 'literal', value: lit };
    if (/^[A-Z][A-Z0-9_]*(?:\.[A-Z0-9_]+)+$/.test(s)) {
        if (enums.has(s)) return { kind: 'enum', value: enums.get(s) };
        return { kind: 'dynamic', value: null, reason: '枚举成员未解析：' + s };
    }
    if (/^[A-Za-z_$][\w$]*$/.test(s)) {
        if (localConsts.has(s)) return { kind: 'const', value: localConsts.get(s) };
        return { kind: 'dynamic', value: null, reason: '局部变量未解析：' + s };
    }
    return { kind: 'dynamic', value: null, reason: '表达式不可静态证明：' + s };
}

/**
 * 新判据：输入候选的实测唯一值 + 发射点写法集（可含注释文本），给出 A1/A2/A3/B1/B2/C 分级。
 * 只有「全部代码写法均静态可证且收敛到同一值、并等于实测唯一值」才升级为 A。
 * C 桶只增细归因 sub：C1 仅注释提及（列文件:行）/ C2 主代码七层无提及 / C3 代码有提及但窗口未定位写法；
 *   cls 仍是 'C'，不改变 A/B/C 原判定。
 */
export function classifyConstProp({ key = '', value = null, forms = [], ctx = {}, commentMentions = [], codeMentionCount = 0, shorthandHits = [] }) {
    const clean = [];
    for (const f of forms) {
        const code = stripComments(f).trim().replace(/[,;}\s]+$/, '');
        if (code && !clean.includes(code)) clean.push(code);
    }
    if (!clean.length) {
        const mentions = Array.isArray(commentMentions)
            ? commentMentions.filter(m => m && typeof m.file === 'string' && Number.isFinite(Number(m.line)))
            : [];
        const codeN = Number.isFinite(Number(codeMentionCount)) ? Number(codeMentionCount) : 0;
        if (codeN > 0) {
            const sh = Array.isArray(shorthandHits)
                ? shorthandHits.filter(h => h && typeof h.file === 'string' && Number.isFinite(Number(h.line)))
                : [];
            const refs = sh.slice(0, 4).map(h => `${h.file}:${h.line}`).join(' / ');
            const shortTail = sh.length
                ? `；简写字段命中 ${sh.length} 处（${refs}${sh.length > 4 ? ' …' : ''}；只读归因不改分级）`
                : '；简写字段命中 0 处';
            return {
                cls: 'C', sub: 'C3', key, commentMentions: mentions, shorthandHits: sh,
                proof: `代码层有 ${codeN} 处提及但 ±12 行窗口未定位冒号写法${shortTail}（不得归为仅注释提及/无提及）`,
            };
        }
        if (mentions.length) {
            const refs = mentions.slice(0, 3).map(m => `${m.file}:${m.line}`).join(' / ');
            return {
                cls: 'C', sub: 'C1', key, commentMentions: mentions,
                proof: `发射点未定位；仅注释提及 ${mentions.length} 处（${refs}${mentions.length > 3 ? ' …' : ''}）`,
            };
        }
        return { cls: 'C', sub: 'C2', key, commentMentions: [], proof: '发射点未定位；主代码七层无代码/注释提及' };
    }
    const resolved = clean.map(f => ({ form: f, ...resolveLiteral(f, ctx) }));
    const bad = resolved.find(r => r.kind === 'dynamic');
    if (bad) {
        return {
            cls: clean.length > 1 ? 'B2' : 'B1',
            proof: bad.reason,
            key,
        };
    }
    const vals = [...new Set(resolved.map(r => r.value))];
    const expected = value === null || value === undefined ? null : String(value);
    if (expected === null) {
        return { cls: clean.length > 1 ? 'B2' : 'B1', proof: '实测唯一值未提供，无法做值对账', key };
    }
    if (vals.length !== 1 || vals[0] !== expected) {
        return {
            cls: clean.length > 1 ? 'B2' : 'B1',
            proof: '静态值 [' + vals.join(' | ') + '] ≠ 实测唯一值 ' + expected,
            key,
        };
    }
    const cls = clean.length === 1
        ? (resolved[0].kind === 'literal' ? 'A1' : 'A2')
        : 'A3';
    const kinds = [...new Set(resolved.map(r => r.kind))].join('+');
    return {
        cls,
        proof: clean.join(' ≡ ') + ' → ' + vals[0] + '（' + kinds + '，实测唯一值吻合）',
        key,
    };
}

function upperSnake(s) {
    return String(s || '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
}

function factConstMap(enumSrc) {
    const m = new Map();
    for (const mm of stripComments(enumSrc).matchAll(/([A-Z0-9_]+)\s*:\s*'([A-Za-z0-9_]+)'/g)) m.set(mm[2], mm[1]);
    return m;
}

function loadRealCtx(root) {
    const infraDir = path.join(root, 'infra');
    const files = fs.readdirSync(infraDir).filter(f => f.endsWith('.js')).sort();
    let allSrc = '';
    for (const f of files) allSrc += '\n' + fs.readFileSync(path.join(infraDir, f), 'utf8');
    return { enums: parseEnumLiterals(allSrc), factConsts: factConstMap(allSrc) };
}

function linesOf(file) {
    return stripComments(fs.readFileSync(file, 'utf8')).split(/\r?\n/);
}

/**
 * #342 C 桶归因取样：原行有 constName、剥注释后同行没有 ⇒ 仅注释提及（记 file:line）；
 * 剥注释后仍有 ⇒ 代码/字符串提及（不计入 C1，防止把字符串伪提及或真代码误归成注释）。
 * files 项可传 { file, raw } 或预切好的 { file, rawLines, strippedLines }。
 */
export function scanMentions(files, constName) {
    const codeLines = [];
    const commentMentions = [];
    for (const f of files || []) {
        const rawLines = Array.isArray(f.rawLines) ? f.rawLines : String(f.raw || '').split(/\r?\n/);
        const strippedLines = Array.isArray(f.strippedLines)
            ? f.strippedLines
            : stripComments(String(f.raw || '')).split(/\r?\n/);
        for (let i = 0; i < rawLines.length; i++) {
            if (!rawLines[i].includes(constName)) continue;
            const codeHit = i < strippedLines.length && strippedLines[i].includes(constName);
            if (codeHit) codeLines.push({ file: f.file, line: i + 1 });
            else commentMentions.push({ file: f.file, line: i + 1, text: rawLines[i].trim() });
        }
    }
    return { codeLines, commentMentions };
}

const MENTION_DIRS = ['core', 'infra', 'modules', 'player', 'render', 'ui', 'fx'];
function loadMentionFiles(root) {
    const out = [];
    const walk = (dir) => {
        let ents;
        try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
        ents.sort((a, b) => a.name.localeCompare(b.name));
        for (const ent of ents) {
            const p = path.join(dir, ent.name);
            if (ent.isDirectory()) walk(p);
            else if (ent.name.endsWith('.js')) {
                const raw = fs.readFileSync(p, 'utf8');
                out.push({
                    file: path.relative(root, p).replace(/\\/g, '/'),
                    rawLines: raw.split(/\r?\n/),
                    strippedLines: stripComments(raw).split(/\r?\n/),
                });
            }
        }
    };
    for (const d of MENTION_DIRS) walk(path.join(root, d));
    return out;
}

// #352：判断某个标识符位置是否处在对象字面量花括号内（同行或跨行独立属性）；数组/调用参数不算。
function insideObjectBrace(maskedLine, idx) {
    let brace = 0, bracket = 0, paren = 0;
    for (let k = idx - 1; k >= 0; k--) {
        const ch = maskedLine[k];
        if (ch === '}') brace++;
        else if (ch === ']') bracket++;
        else if (ch === ')') paren++;
        else if (ch === '{') {
            if (brace > 0) brace--;
            else return bracket === 0 && paren === 0;
        } else if (ch === '[') {
            if (bracket > 0) bracket--;
            else return false;
        } else if (ch === '(') {
            if (paren > 0) paren--;
            else return false;
        }
    }
    return maskedLine.slice(0, idx).trim() === '';
}

/**
 * #352 只读取证：±12 行窗口内收集冒号写法的 form（进原 A/B/C 判定），
 * 同时单独归因对象简写字段 `field,`（只进 C3 证据，不进入 forms、不改 A/B/C 判定）。
 * lines=剥注释后的行，maskedLines=再掩空字符串/正则后的等长行（防字符串伪字段/伪简写）。
 */
export function scanFormEvidence(lines, maskedLines, field, constName, file = '') {
    const out = { hasMention: false, forms: [], colonHits: [], shorthandHits: [] };
    const marks = [];
    for (let i = 0; i < lines.length; i++) {
        if (lines[i].indexOf(constName) !== -1) marks.push(i);
    }
    if (!marks.length) return out;
    out.hasMention = true;
    const esc = String(field).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const colonRe = new RegExp('\\b' + esc + '\\s*:\\s*');
    const shortRe = new RegExp('\\b' + esc + '\\b', 'g');
    for (let i = 0; i < lines.length; i++) {
        if (!marks.some(m => Math.abs(m - i) <= 12)) continue;
        const cleanLine = lines[i];
        const maskedLine = maskedLines[i] || '';
        const cm = colonRe.exec(maskedLine);
        if (cm) {
            const start = cm.index + cm[0].length;
            const rest = cleanLine.slice(start);
            const end = rest.search(/[,}\n]/);
            const form = (end < 0 ? rest : rest.slice(0, end)).trim();
            if (form) {
                out.forms.push(form);
                out.colonHits.push({ file, line: i + 1, form });
            }
        }
        shortRe.lastIndex = 0;
        let sm;
        while ((sm = shortRe.exec(maskedLine))) {
            const idx = sm.index;
            const prev = maskedLine.slice(0, idx).match(/(\S)\s*$/);
            if (!prev || (prev[1] !== '{' && prev[1] !== ',')) continue;
            if (!/^\s*[,}]/.test(maskedLine.slice(idx + field.length))) continue;
            if (!insideObjectBrace(maskedLine, idx)) continue;
            out.shorthandHits.push({ file, line: i + 1 });
        }
    }
    return out;
}

export function collectFormEvidence(code, field, constName, file = '') {
    const clean = stripComments(String(code || ''));
    const lines = clean.split(/\r?\n/);
    const maskedLines = maskLiteralsForEnum(clean).split(/\r?\n/);
    return scanFormEvidence(lines, maskedLines, field, constName, file);
}

/** 与 triageOne 同口径的发射点 ±12 行窗口，只取剥注释后代码里的冒号写法。 */
export function collectForms(emitFiles, field, constName) {
    const forms = [];
    for (const f of emitFiles) {
        const clean = stripComments(fs.readFileSync(f, 'utf8'));
        const ev = scanFormEvidence(
            clean.split(/\r?\n/),
            maskLiteralsForEnum(clean).split(/\r?\n/),
            field, constName, f
        );
        forms.push(...ev.forms);
    }
    return forms;
}

function parseTriageText(text) {
    const values = new Map();
    const buckets = new Map();
    for (const ln of text.split(/\r?\n/)) {
        const vm = /^  ·\s+(\S+)\s+样本\s+\d+\s+次、唯一值\s+(.+)$/.exec(ln);
        if (vm) {
            const raw = vm[2].trim();
            values.set(vm[1], raw.startsWith('"') ? (JSON.parse(raw)) : raw);
            continue;
        }
        const bm = /^  ·\s+(\S+)\s+\d+\s+次\s+·\s+取值唯一\s+·\s+(.+)$/.exec(ln);
        if (bm) buckets.set(bm[1], bm[2].trim());
    }
    return { values, buckets };
}

function runReport(triageFile, root, jsonFile) {
    if (!triageFile || !fs.existsSync(triageFile)) {
        console.error('用法：node tests/dead-field-constprop-selftest.mjs --report <triage.txt> [scan.json]');
        process.exit(2);
    }
    const { values, buckets } = parseTriageText(fs.readFileSync(triageFile, 'utf8'));
    // --triage 文本只列前 20 条唯一值；--json 提供全量实测唯一值，避免把缺值候选误升级
    if (jsonFile && fs.existsSync(jsonFile)) {
        const j = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
        for (const c of j.constantFields || []) values.set(c.field, c.value);
    }
    const ctx = loadRealCtx(root);
    // 与 triageOne 同扫描面：core/ + modules/ 全部 js，缓存源码与局部 const
    const srcFiles = [];
    for (const d of ['core', 'modules']) {
        const dir = path.join(root, d);
        if (!fs.existsSync(dir)) continue;
        for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js')).sort()) srcFiles.push(path.join(dir, f));
    }
    const srcCache = srcFiles.map(p => {
        const raw = fs.readFileSync(p, 'utf8');
        const clean = stripComments(raw);
        return {
            p,
            lines: clean.split(/\r?\n/),
            maskedLines: maskLiteralsForEnum(clean).split(/\r?\n/),
            locals: parseLocalConsts(raw),
        };
    });
    const mentionFiles = loadMentionFiles(root);
    const counts = { A1: 0, A2: 0, A3: 0, B1: 0, B2: 0, C: 0 };
    const cSubs = { C1: 0, C2: 0, C3: 0 };
    const promoted = [];
    const c1List = [];
    const c2List = [];
    const c3ShorthandList = [];
    let c3ShorthandTotal = 0;
    let partialStatic = 0;
    let judged = 0;
    for (const [key, where] of buckets) {
        const dot = key.indexOf('.');
        if (dot < 0) continue;
        const ft = key.slice(0, dot), field = key.slice(dot + 1);
        const constName = ctx.factConsts.get(ft) || upperSnake(ft);
        const forms = [];
        const shorthandHits = [];
        const localConsts = new Map();
        for (const f of srcCache) {
            const rel = path.relative(root, f.p).replace(/\\/g, '/');
            const ev = scanFormEvidence(f.lines, f.maskedLines, field, constName, rel);
            if (!ev.hasMention) continue;
            forms.push(...ev.forms);
            shorthandHits.push(...ev.shorthandHits);
            for (const [k, v] of f.locals) localConsts.set(k, v);
        }
        const baseCtx = { enums: ctx.enums, localConsts };
        let r = classifyConstProp({ key, value: values.get(key), forms, ctx: baseCtx });
        if (r.cls === 'C') {
            const ms = scanMentions(mentionFiles, constName);
            r = classifyConstProp({
                key, value: values.get(key), forms, ctx: baseCtx,
                commentMentions: ms.commentMentions, codeMentionCount: ms.codeLines.length, shorthandHits,
            });
        }
        if (!(r.cls in counts)) throw new Error('未知分级：' + r.cls);
        counts[r.cls]++;
        judged++;
        if (r.cls === 'A2' || r.cls === 'A3') promoted.push(r);
        if (r.cls === 'C') {
            if (!(r.sub in cSubs)) throw new Error('未知 C 子归因：' + r.sub);
            cSubs[r.sub]++;
            if (r.sub === 'C1') c1List.push(r);
            if (r.sub === 'C2') c2List.push(key);
            if (r.sub === 'C3') {
                const n = Array.isArray(r.shorthandHits) ? r.shorthandHits.length : 0;
                c3ShorthandTotal += n;
                if (n > 0) {
                    if (!String(r.proof || '').includes('简写字段命中 ' + n + ' 处')) throw new Error('C3 简写证据缺失：' + r.key);
                    c3ShorthandList.push(r);
                }
            }
        }
        if (r.cls === 'B2' && forms.some(f => resolveLiteral(f, baseCtx).kind !== 'dynamic')) partialStatic++;
    }
    // 守恒与证据闭合（抗漂移：只校验结构性不变量，不硬编码任何绝对读数）
    const sum = Object.values(counts).reduce((a, b) => a + b, 0);
    if (sum !== judged || buckets.size !== judged) throw new Error('分桶守恒被破坏');
    if (counts.C !== cSubs.C1 + cSubs.C2 + cSubs.C3) throw new Error('C 桶子归因不守恒');
    for (const r of promoted) if (!r.proof || !r.proof.includes('→')) throw new Error('升级证据缺失：' + r.key);
    for (const r of c1List) if (!r.proof || !/:\d+/.test(r.proof)) throw new Error('C1 注释证据缺失文件:行：' + r.key);
    console.log(`=== 死字段 triage 静态常量传播取证 ${VER} ===`);
    console.log(`输入：${path.basename(triageFile)}｜候选 ${judged} 条（唯一值 ${values.size} 条）`);
    console.log(`分级：A1=${counts.A1} A2=${counts.A2} A3=${counts.A3} B1=${counts.B1} B2=${counts.B2} C=${counts.C}`);
    console.log(`★ 静态常量传播可从 B 桶升级 ${promoted.length} 条为静态可证 A2/A3：`);
    for (const r of promoted.slice(0, 20)) console.log(`  · [${r.cls}] ${r.key} — ${r.proof}`);
    if (promoted.length > 20) console.log(`  · …另 ${promoted.length - 20} 条`);
    console.log(`· B2 中「部分写法静态可证、另含动态写路径」${partialStatic} 条（不升级，供人工优先复核）`);
    console.log(`· C 桶归因：C1=${cSubs.C1}（仅注释提及） C2=${cSubs.C2}（主代码七层无提及） C3=${cSubs.C3}（代码提及但窗口未定位）`);
    for (const r of c1List.slice(0, 8)) console.log(`  · [C1] ${r.key} — ${r.proof}`);
    if (c1List.length > 8) console.log(`  · …C1 另 ${c1List.length - 8} 条`);
    if (c2List.length) console.log(`  · [C2] 无提及 ${c2List.length} 条：${c2List.slice(0, 8).join(' / ')}${c2List.length > 8 ? ' …' : ''}`);
    console.log(`· C3 对象简写只读归因：${c3ShorthandList.length} 条命中（共 ${c3ShorthandTotal} 处；不计入 A/B/C 判定）`);
    for (const r of c3ShorthandList.slice(0, 8)) console.log(`  · [C3/简写] ${r.key} — ${r.proof}`);
    if (c3ShorthandList.length > 8) console.log(`  · …C3 另 ${c3ShorthandList.length - 8} 条`);
    console.log('✅ 分桶守恒 + C 子归因守恒 + 升级证据闭合（不进 --enforce、不改既有 triageOne 判据）');
    return 0;
}

function selfCheck() {
    const enums = parseEnumLiterals(`
        export const DAMAGE_TYPES = Object.freeze({ FORMULA: 'formula', TRUE: 'true', DOT: 'dot' });
        export const MECHANIC_EFFECT_TYPES = Object.freeze({ ON_HIT: { POISON: 'poison', BURN: 'burn' } });
    `);
    const localConsts = parseLocalConsts(`
        // const OP = 'add';  注释里的声明不得算数
        const OP = 'mul';
        const RATE = 0.25;
    `);
    const ctx = { enums, localConsts };
    const cases = [
        // 正向：A1 / A2 / A3（含注释污染清洗）
        { name: 'A1 字符串字面量', arg: { key: 'a.op', value: 'mul', forms: ["'mul'"], ctx }, want: 'A1' },
        { name: 'A1 布尔字面量', arg: { key: 'a.alive', value: 'true', forms: ['true'], ctx }, want: 'A1' },
        { name: 'A1 数字字面量', arg: { key: 'a.ratio', value: '0.25', forms: ['0.25'], ctx }, want: 'A1' },
        { name: 'A2 枚举成员', arg: { key: 'a.damageType', value: 'formula', forms: ['DAMAGE_TYPES.FORMULA'], ctx }, want: 'A2' },
        { name: 'A2 嵌套枚举成员', arg: { key: 'a.type', value: 'poison', forms: ['MECHANIC_EFFECT_TYPES.ON_HIT.POISON'], ctx }, want: 'A2' },
        { name: 'A2 局部 const 引用', arg: { key: 'b.op', value: 'mul', forms: ['OP'], ctx }, want: 'A2' },
        { name: 'A3 多写法同值收敛', arg: { key: 'c.op', value: 'mul', forms: ["'mul'", 'OP'], ctx }, want: 'A3' },
        { name: 'A3 注释污染清洗（注释写的第二写法不得算数）', arg: { key: 'unityApply.op', value: 'mul', forms: ["'mul'", "/* op: 'add' | mul 乘法词条 */"], ctx }, want: 'A1' },
        { name: 'A3 枚举+字面量同值', arg: { key: 'd.damageType', value: 'formula', forms: ["'formula'", 'DAMAGE_TYPES.FORMULA'], ctx }, want: 'A3' },
        { name: 'C 发射点未定位', arg: { key: 'e.x', value: 1, forms: [], ctx }, want: 'C' },
        // 反向：必须留在 B（不可证 / 值不符 / 多写法异值）
        { name: 'B1 枚举解析值不符', arg: { key: 'a.damageType', value: 'splash', forms: ['DAMAGE_TYPES.FORMULA'], ctx }, want: 'B1' },
        { name: 'B1 局部 const 值不符', arg: { key: 'b.op', value: 'add', forms: ['OP'], ctx }, want: 'B1' },
        { name: 'B1 未知局部变量', arg: { key: 'b.unknown', value: 'mul', forms: ['SOME_VAR'], ctx }, want: 'B1' },
        { name: 'B1 未知枚举成员', arg: { key: 'a.type', value: 'x', forms: ['EFFECT_TYPES.UNKNOWN'], ctx }, want: 'B1' },
        { name: 'B1 三元表达式', arg: { key: 'a.flag', value: 'true', forms: ['cond ? true : false'], ctx }, want: 'B1' },
        { name: 'B1 函数调用', arg: { key: 'a.op', value: 'mul', forms: ['calcOp(x)'], ctx }, want: 'B1' },
        { name: 'B1 模板插值', arg: { key: 'a.name', value: 'x', forms: ['`${x}`'], ctx }, want: 'B1' },
        { name: 'B2 多写法异值', arg: { key: 'a.op', value: 'mul', forms: ["'mul'", "'add'"], ctx }, want: 'B2' },
        { name: 'B2 多写法含动态', arg: { key: 'a.op', value: 'mul', forms: ["'mul'", 'x'], ctx }, want: 'B2' },
        { name: 'B2 注释撑出的唯一代码写法不算多写法', arg: { key: 'a.op', value: 'add', forms: ["'mul'", "/* 'add' */ 'mul'"], ctx }, want: 'B1' },
        // #342 C 桶归因：C1 仅注释提及 / C2 全仓无提及 / C3 代码提及但窗口未定位（原 cls 仍为 C）
        { name: 'C1 仅注释提及（证据带文件:行）', arg: { key: 'f.x', value: 1, forms: [], ctx, commentMentions: [{ file: 'core/204-buff-system.js', line: 266, text: '// FACT_TYPES' }] }, want: 'C', wantSub: 'C1', proofHas: 'core/204-buff-system.js:266' },
        { name: 'C2 主代码七层无提及', arg: { key: 'g.x', value: 1, forms: [], ctx, commentMentions: [], codeMentionCount: 0 }, want: 'C', wantSub: 'C2' },
        { name: 'C3 代码有提及但窗口未定位（不得冒充 C1/C2）', arg: { key: 'h.x', value: 1, forms: [], ctx, commentMentions: [{ file: 'x.js', line: 1 }], codeMentionCount: 1 }, want: 'C', wantSub: 'C3' },
        { name: 'C1 注释型 forms 误入也仍归 C1', arg: { key: 'i.x', value: 1, forms: ['// FACT_TYPES 仅注释'], ctx, commentMentions: [{ file: 'core/a.js', line: 7, text: '// FACT_TYPES 仅注释' }] }, want: 'C', wantSub: 'C1', proofHas: 'core/a.js:7' },
        // #352 对象简写字段只读归因：仍 C3，不进 forms；证据带文件:行与命中数
        { name: 'C3 简写字段只读归因（仍 C3 不改 A/B）', arg: { key: 'j.x', value: 1, forms: [], ctx, commentMentions: [], codeMentionCount: 2, shorthandHits: [{ file: 'core/203-battle-utils.js', line: 520 }] }, want: 'C', wantSub: 'C3', proofHas: 'core/203-battle-utils.js:520' },
        { name: 'C3 无简写命中写明 0 处', arg: { key: 'j2.x', value: 1, forms: [], ctx, commentMentions: [], codeMentionCount: 1, shorthandHits: [] }, want: 'C', wantSub: 'C3', proofHas: '简写字段命中 0 处' },
    ];
    let fail = 0;
    for (const c of cases) {
        const r = classifyConstProp(c.arg);
        if (r.cls !== c.want) {
            console.log(`  ✗ ${c.name}：期望 ${c.want}，实得 ${r.cls}（${r.proof}）`);
            fail++;
        }
        if (c.wantSub && r.sub !== c.wantSub) {
            console.log(`  ✗ ${c.name}：期望 sub=${c.wantSub}，实得 ${r.sub || '(空)'}`);
            fail++;
        }
        if (c.proofHas && !String(r.proof || '').includes(c.proofHas)) {
            console.log(`  ✗ ${c.name}：证据缺少 ${c.proofHas}（实得 ${r.proof}）`);
            fail++;
        }
    }
    // 抽取器自身也要有牙：枚举表/局部 const 抽取不得被注释骗过
    // 嵌套枚举只认完整路径（ON_HIT.POISON）；旧 litRe 把嵌套子键同时拍平到父前缀的副产物不再保留。
    if (enums.size < 5 || enums.get('DAMAGE_TYPES.FORMULA') !== 'formula'
        || enums.get('MECHANIC_EFFECT_TYPES.ON_HIT.POISON') !== 'poison'
        || enums.has('MECHANIC_EFFECT_TYPES.POISON')) {
        console.log('  ✗ 枚举抽取失明（嵌套枚举未解析或旧拍平别名残留）'); fail++;
    }
    if (localConsts.get('OP') !== 'mul' || localConsts.has('add')) { console.log('  ✗ 局部 const 抽取被注释污染'); fail++; }
    if (stripComments("const x = '/* not comment */'; // real").includes('not comment') === false) {
        console.log('  ✗ 剥注释误伤字符串字面量'); fail++;
    }
    // #351 枚举解析正则/除法/伪键自证（去掉 matchBrace 正则跳过或回退 litRe 伪键匹配即红）
    const reEnums = parseEnumLiterals(`
        export const REGEX_ENUM = Object.freeze({
            A: 'alpha',
            DIV: a / b, RE: /}/g, B: 'beta',
            RE_CLASS: /[}'"]/, C: 'gamma',
            NESTED: { X: 'x', R: /}/, Y: 'y' },
            DIV2: a / b / c, D: 'delta',
        });
        export const PSEUDO_ENUM = {
            A: /FAKE_KEY: 'fake'/,
            S: "HIDDEN: 'hidden'",
            B: 'real',
        };
    `);
    const reExpect = {
        'REGEX_ENUM.A': 'alpha', 'REGEX_ENUM.B': 'beta', 'REGEX_ENUM.C': 'gamma', 'REGEX_ENUM.D': 'delta',
        'REGEX_ENUM.NESTED.X': 'x', 'REGEX_ENUM.NESTED.Y': 'y', 'PSEUDO_ENUM.B': 'real',
    };
    for (const [k, v] of Object.entries(reExpect)) {
        if (reEnums.get(k) !== v) { console.log(`  ✗ #351 枚举正则解析丢值 ${k}（实得 ${JSON.stringify(reEnums.get(k))}）`); fail++; }
    }
    if (reEnums.has('REGEX_ENUM.FAKE_KEY') || reEnums.has('PSEUDO_ENUM.FAKE_KEY') || reEnums.has('PSEUDO_ENUM.HIDDEN')) {
        console.log('  ✗ #351 正则/字符串里的伪枚举键被误收: ' + JSON.stringify([...reEnums.keys()].filter(k => /FAKE|HIDDEN/.test(k)))); fail++;
    }
    if (reEnums.get('PSEUDO_ENUM.S') !== "HIDDEN: 'hidden'") {
        console.log('  ✗ #351 字符串枚举值被正则掩码误伤: ' + JSON.stringify(reEnums.get('PSEUDO_ENUM.S'))); fail++;
    }
    // #342 scanMentions 正反自证 + 公共 stripComments 正则保护联动（变异咬牙：改坏任一侧即红）
    const mres = scanMentions([
        {
            file: 'core/a.js',
            raw: "// FACT_TYPES 只在注释\nconst FACT_TYPES = 1;\nconst s = 'FACT_TYPES 字符串不是注释';\n/* 块\nFACT_TYPES 块内\n*/\nconst n = 1;\n",
        },
        {
            file: 'core/b.js',
            raw: "const R = /['\"]/; // FACT_TYPES 正则后注释\nconst FACT_TYPES = 2;\n",
        },
    ], 'FACT_TYPES');
    const cm = mres.commentMentions.map(m => m.file + ':' + m.line).join(',');
    const cl = mres.codeLines.map(m => m.file + ':' + m.line).join(',');
    if (cm !== 'core/a.js:1,core/a.js:5,core/b.js:1') { console.log(`  ✗ scanMentions 注释提及行错（实得 ${cm}）`); fail++; }
    if (cl !== 'core/a.js:2,core/a.js:3,core/b.js:2') { console.log(`  ✗ scanMentions 代码提及行错（实得 ${cl}）`); fail++; }
    if (mres.commentMentions.some(m => m.line === 3)) { console.log('  ✗ 字符串字面量里的提及被误归为注释（C1 会假报）'); fail++; }
    if (!mres.codeLines.some(m => m.file === 'core/b.js' && m.line === 2)) { console.log('  ✗ 正则 /[\'"]/ 后代码被吞（公共 stripComments 正则保护失效）'); fail++; }
    // #352 对象简写字段只读取证自证：字符串/注释/数组反例不冒充，真简写给出文件:行且不进 forms
    const shEv = collectFormEvidence([
        'const growth = C.RANGED_GROWTH_ATK;',
        'const quoted = "{ growth, }";',
        '// { growth, }',
        'group.data.entries.push({ factType: FACT_TYPES.RANGED_GROWTH, data: { unitName: unit.name, growth, newAtk: 1 } });',
        'const tmpl = `growth,`;',
        'const arr = [other, growth, third];',
    ].join('\n'), 'growth', 'RANGED_GROWTH', 'core/203-battle-utils.js');
    if (shEv.forms.length !== 0) {
        console.log('  ✗ #352 对象简写被误并入 forms（会改 A/B/C 判定）: ' + JSON.stringify(shEv.forms)); fail++;
    }
    if (shEv.shorthandHits.length !== 1 || shEv.shorthandHits[0].file !== 'core/203-battle-utils.js'
        || shEv.shorthandHits[0].line !== 4) {
        console.log('  ✗ #352 简写命中错/被字符串注释数组污染: ' + JSON.stringify(shEv.shorthandHits)); fail++;
    }
    const colonEv = collectFormEvidence([
        'const s = "data: { growth: FAKE_STRING }";',
        'const FACT_TYPES = 1;',
        'data: { growth: C.RANGED_GROWTH },',
        'const arr = [other, growth, third];',
        'const t = `growth: FAKE_TPL`;',
        '// data: { growth: FAKE_COMMENT }',
    ].join('\n'), 'growth', 'FACT_TYPES', 'core/x.js');
    if (colonEv.forms.length !== 1 || colonEv.forms[0] !== 'C.RANGED_GROWTH'
        || colonEv.colonHits.length !== 1 || colonEv.colonHits[0].line !== 3
        || colonEv.shorthandHits.length !== 0) {
        console.log('  ✗ #352 冒号取证被字符串/模板/数组简写污染: ' + JSON.stringify(colonEv)); fail++;
    }
    // 变异咬牙：去掉 codeMentionCount 会把 C3 错归 C1，去掉注释证据会把 C1 错归 C2；两处都必须被上面的 case 咬住
    if (cases.length < 24) { console.log(`  ✗ 合成样本不足 24（实得 ${cases.length}）`); fail++; }
    console.log(`=== 死字段静态常量传播判据自检 ${VER} ===`);
    console.log(`合成样本 ${cases.length} 条：正向 ${cases.filter(c => c.want.startsWith('A') || c.want === 'C').length} / 反向 ${cases.filter(c => c.want.startsWith('B')).length}；抽取器+C归因+简写 6 路`);
    if (fail) {
        console.log(`❌ 常量传播判据自检失败 ${fail} 项`);
        return 1;
    }
    console.log(`✅ 死字段静态常量传播判据自检通过（${cases.length} 条：正向零误报 / 反向全咬住 / 抽取器+C归因+简写 6 路有牙）`);
    return 0;
}

const isMain = typeof process !== 'undefined' && process.argv[1]
    && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
    const args = process.argv.slice(2);
    if (args[0] === '--report') process.exit(runReport(args[1], ROOT, args[2]));
    else process.exit(selfCheck());
}
