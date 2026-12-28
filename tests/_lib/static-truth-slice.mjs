export const VER = 'tests/_lib/static-truth-slice.mjs V2.8.0';
export const mainSourceDirs = Object.freeze(['core', 'infra', 'modules', 'player', 'render', 'ui', 'fx']);
export const FACT_TYPE_MISS = Object.freeze(['attack', 'dodge', 'immune', 'miss']);
export const STAT_MOD_KEYS = Object.freeze(['atk', 'def', 'maxHp']);
export const MOD_TTLS = Object.freeze(['permanent', 'round', 'attached']);
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export function stripComments(code) {
    const out = [];
    let mode = 'code'; // code | line | block | sq | dq | tpl
    let prevSig = '', prevPrevSig = '', lastWord = '', inWord = false, wordDot = false;
    const regexPunct = '(,=:[!&|?{};+-*%^<>~';
    const regexKeywords = new Set(['return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of', 'instanceof', 'yield', 'await', 'else', 'do']);
    const regexAllowed = () => {
        if (prevSig === '') return true;
        if (prevSig === '>' && prevPrevSig === '=') return true;
        if (lastWord && !wordDot && regexKeywords.has(lastWord)) return true;
        return regexPunct.includes(prevSig);
    };
    for (let i = 0; i < code.length; i++) {
        const c = code[i], d = code[i + 1];
        if (mode === 'code') {
            if (c === '/' && d === '/') { mode = 'line'; i++; continue; }
            if (c === '/' && d === '*') { mode = 'block'; i++; out.push(' '); continue; }
            if (c === '/' && regexAllowed()) {
                let j = i + 1, inClass = false, closed = -1;
                while (j < code.length) {
                    const ch = code[j];
                    if (ch === '\\') { j += 2; continue; }
                    if (ch === '\n' || ch === '\r') break;
                    if (ch === '[') inClass = true;
                    else if (ch === ']') inClass = false;
                    else if (ch === '/' && !inClass) { closed = j; break; }
                    j++;
                }
                if (closed !== -1) {
                    let k = closed + 1;
                    while (k < code.length && /[A-Za-z]/.test(code[k])) k++;
                    out.push(code.slice(i, k));
                    i = k - 1;
                    prevSig = ')'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false;
                    continue;
                }
            }
            if (c === "'") { mode = 'sq'; out.push(c); prevSig = ')'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; continue; }
            if (c === '"') { mode = 'dq'; out.push(c); prevSig = ')'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; continue; }
            if (c === '`') { mode = 'tpl'; out.push(c); prevSig = ')'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; continue; }
            out.push(c);
            if (c.trim() === '') {
                inWord = false;
            } else if (/[A-Za-z0-9_$]/.test(c)) {
                if (!inWord) {
                    wordDot = prevSig === '.';
                    lastWord = c;
                    inWord = true;
                } else {
                    lastWord += c;
                }
                prevPrevSig = prevSig;
                prevSig = c;
            } else {
                lastWord = ''; inWord = false; wordDot = false;
                prevPrevSig = prevSig;
                prevSig = c;
            }
            continue;
        }
        if (mode === 'line') {
            if (c === '\n') { mode = 'code'; out.push(c); }
            continue;
        }
        if (mode === 'block') {
            if (c === '*' && d === '/') { mode = 'code'; i++; out.push(' '); continue; }
            if (c === '\n') out.push(c);
            continue;
        }
        out.push(c);
        if (c === '\\') { if (i + 1 < code.length) { out.push(code[i + 1]); i++; } continue; }
        if (mode === 'sq' && c === "'") { mode = 'code'; continue; }
        if (mode === 'dq' && c === '"') { mode = 'code'; continue; }
        if (mode === 'tpl' && c === '`') { mode = 'code'; continue; }
    }
    return out.join('');
}
export function codeMask(code) {
    const lines = code.split('\n');
    const marks = new Array(lines.length).fill('comment');
    let mode = 'code';
    let li = 0;
    let prevSig = '', prevPrevSig = '', lastWord = '', inWord = false, wordDot = false;
    const regexPunct = '(,=:[!&|?{};+-*%^<>~';
    const regexKeywords = new Set(['return', 'throw', 'case', 'delete', 'void', 'typeof', 'new', 'in', 'of', 'instanceof', 'yield', 'await', 'else', 'do']);
    const regexAllowed = () => {
        if (prevSig === '') return true;
        if (prevSig === '>' && prevPrevSig === '=') return true;
        if (lastWord && !wordDot && regexKeywords.has(lastWord)) return true;
        return regexPunct.includes(prevSig);
    };
    const note = (t) => { if (marks[li] === 'comment' || t === 'code') marks[li] = t; };
    const resetContext = () => { prevSig = ')'; prevPrevSig = ''; lastWord = ''; inWord = false; wordDot = false; };
    for (let i = 0; i < code.length; i++) {
        const c = code[i], d = code[i + 1];
        if (c === '\n') { li++; if (mode === 'line') mode = 'code'; continue; }
        if (mode === 'code') {
            if (c === '/' && d === '/') { mode = 'line'; i++; continue; }
            if (c === '/' && d === '*') { mode = 'block'; i++; continue; }
            if (c === '/' && regexAllowed()) {
                let j = i + 1, inClass = false, closed = -1;
                while (j < code.length) {
                    const ch = code[j];
                    if (ch === '\\') { j += 2; continue; }
                    if (ch === '\n' || ch === '\r') break;
                    if (ch === '[') inClass = true;
                    else if (ch === ']') inClass = false;
                    else if (ch === '/' && !inClass) { closed = j; break; }
                    j++;
                }
                if (closed !== -1) {
                    let k = closed + 1;
                    while (k < code.length && /[A-Za-z]/.test(code[k])) k++;
                    note('code');
                    i = k - 1;
                    resetContext();
                    continue;
                }
            }
            if (c === "'") { mode = 'sq'; note('code'); resetContext(); continue; }
            if (c === '"') { mode = 'dq'; note('code'); resetContext(); continue; }
            if (c === '`') { mode = 'tpl'; note('code'); resetContext(); continue; }
            if (c.trim() !== '') {
                note('code');
                if (/[A-Za-z0-9_$]/.test(c)) {
                    if (!inWord) { wordDot = prevSig === '.'; lastWord = c; inWord = true; }
                    else lastWord += c;
                    prevPrevSig = prevSig; prevSig = c;
                } else {
                    lastWord = ''; inWord = false; wordDot = false;
                    prevPrevSig = prevSig; prevSig = c;
                }
            } else {
                inWord = false;
            }
            continue;
        }
        if (mode === 'line') { continue; }
        if (mode === 'block') { if (c === '*' && d === '/') { mode = 'code'; i++; } continue; }
        if (c === '\\') { i++; continue; }
        if (mode === 'sq' && c === "'") mode = 'code';
        if (mode === 'dq' && c === '"') mode = 'code';
        if (mode === 'tpl' && c === '`') mode = 'code';
    }
    return marks;
}
export function stripCommentsPreserving(src) {
    const s = String(src);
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
                out += s.slice(i, k);
                i = k;
                reset();
                continue;
            }
        }
        if (c === '"' || c === "'" || c === '`') {
            const q = c;
            out += c; i++;
            while (i < s.length) {
                const ch = s[i];
                out += ch;
                if (ch === '\\') {
                    if (i + 1 < s.length) { out += s[i + 1]; i += 2; continue; }
                    i++; break;
                }
                i++;
                if (ch === q) break;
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
export function stripCommentsMapped(src) {
    let out = '';
    const owner = [];
    let i = 0; const n = src.length;
    let state = 'code'; let prevSig = '';
    const push = (ch, idx) => { out += ch; owner.push(idx); };
    while (i < n) {
        const c = src[i], d = src[i + 1];
        if (state === 'code') {
            if (c === '/' && d === '/') { state = 'line'; i += 2; continue; }
            if (c === '/' && d === '*') { state = 'block'; i += 2; continue; }
            if (c === "'" || c === '"' || c === '`') {
                const q = c; push(c, i); i++;
                while (i < n) {
                    const ch = src[i];
                    if (ch === '\\') { push(ch, i); if (i + 1 < n) push(src[i + 1], i + 1); i += 2; continue; }
                    push(ch, i); i++;
                    if (ch === q) break;
                }
                prevSig = ')';
                continue;
            }
            if (c === '/' && '(,=:[!&|?{;'.includes(prevSig)) {
                let j = i + 1; let inClass = false;
                while (j < n) {
                    const ch = src[j];
                    if (ch === '\\') { j += 2; continue; }
                    if (ch === '[') inClass = true;
                    else if (ch === ']') inClass = false;
                    else if (ch === '/' && !inClass) break;
                    else if (ch === '\n') break;
                    j++;
                }
                for (let k = i; k <= j && k < n; k++) push(src[k], k);
                i = j + 1; prevSig = ')';
                continue;
            }
            push(c, i); i++;
            if (!' \t\r\n'.includes(c)) prevSig = c;
            continue;
        }
        if (state === 'line') { if (c === '\n') { state = 'code'; push('\n', i); } i++; continue; }
        if (c === '*' && d === '/') { state = 'code'; i += 2; continue; }
        if (c === '\n') push('\n', i);
        i++;
    }
    const lineStart = [0];
    for (let k = 0; k < src.length; k++) if (src[k] === '\n') lineStart.push(k + 1);
    const lineOf = (idx) => {
        let lo = 0, hi = lineStart.length - 1;
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lineStart[mid] <= idx) lo = mid; else hi = mid - 1; }
        return lo + 1;
    };
    return { code: out, owner, lineOf };
}
const RE_STRIP_DEF = /^\s*(?:export\s+)?(?:async\s+)?function\s+(stripComments\w*|stripComment\w*|maskStrings\w*)\s*\(/gm;
const RE_IMPORT_TRUTH = /(?:^|\n)[ \t]*import\s[\s\S]{0,300}?\bfrom\s*['"][^'"]*static-truth-slice[^'"]*['"]/;
export function isClosedOnTruth(src) {
    return RE_IMPORT_TRUTH.test(stripCommentsMapped(src).code);
}
export const STRIP_COPY_ALLOWLIST = [
    { file: '9004static-scan.js', why: '浏览器双用：tests/9002health-monitor.js 在页面里 import 它，改成 import 本公共件会牵动线上页面加载路径，故点名挂账待拍板（第 151 轮）' }
];
export const STRIP_COPY_RATCHET = 1;
export function classifyStripRecs(recs) {
    const closed = [], open = [];
    for (const r of recs) {
        if (r.skip) continue;
        const hits = [...r.src.matchAll(RE_STRIP_DEF)].map(m => m[1]);
        if (hits.length === 0) continue;
        const rec = { file: r.file, fns: hits };
        if (isClosedOnTruth(r.src)) closed.push(rec); else open.push(rec);
    }
    return { closed, open };
}
export function auditStripCopies(dir) {
    const self = path.basename(fileURLToPath(import.meta.url));
    const recs = [];
    for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js') || f.endsWith('.mjs'))) {
        recs.push({ file: f, src: fs.readFileSync(path.join(dir, f), 'utf8'), skip: f === self });
    }
    for (const d of [dir + '/_lib', dir + '/health-rules']) {
        if (!fs.existsSync(d)) continue;
        for (const f of fs.readdirSync(d).filter(x => x.endsWith('.js') || x.endsWith('.mjs'))) {
            const rel = path.basename(d) + '/' + f;
            recs.push({ file: rel, src: fs.readFileSync(path.join(d, f), 'utf8'), skip: rel === '_lib/' + self });
        }
    }
    const { closed, open } = classifyStripRecs(recs);
    const allow = new Set(STRIP_COPY_ALLOWLIST.map(a => a.file));
    const unnamed = open.filter(o => !allow.has(o.file));
    const fails = [];
    if (unnamed.length > 0) {
        for (const o of unnamed) fails.push('发现未登记的第二份剥注释实现：' + o.file + '（' + o.fns.join('/') + '）—— 请改为复用本公共件，或登记进 STRIP_COPY_ALLOWLIST 并写 why');
    }
    if (open.length > STRIP_COPY_RATCHET) {
        fails.push('第二份剥注释实现 ' + open.length + ' 条 > 棘轮上限 ' + STRIP_COPY_RATCHET + '（只降不抬；要抬须拍板）');
    }
    return { closed, open, allowlisted: open.filter(o => allow.has(o.file)), fails };
}
export const DUP_FN_ALLOWLIST = [
    { name: 'main', why: '每个可执行脚本的入口函数，属命名约定而非重复实现（实测 22 处）' },
    { name: 'selfCheck', why: '各件自证入口 —— 第 143 轮立的设计原则是「一处坏多处喊」，刻意各写一份，收口反而违背设计（3 处）' },
    { name: 'runSelfChecks', why: 'selfCheck 的实现体，同上（3 处）' },
];
export const DUP_FN_RATCHET = 4;
const RE_FN_DEF = /^[ \t]*(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm;
function extractFnSource(src, idx) {
    const open = src.indexOf('{', idx);
    if (open === -1) return null;
    let depth = 0;
    for (let i = open; i < src.length; i++) {
        if (src[i] === '{') depth++;
        else if (src[i] === '}') { depth--; if (depth === 0) return src.slice(idx, i + 1).replace(/\s+$/, ''); }
    }
    return null;
}
export function classifyDupGroups(groups, skip = new Set()) {
    const identical = [], sameNameOnly = [];
    for (const [name, list] of groups) {
        if (skip.has(name)) continue;
        const files = list.map(x => x.file);
        if (files.length < 2) continue;
        const bodies = list.map(x => x.body);
        const rec = {
            name, files, copies: files.length,
            why: bodies.every(b => b === null) ? '无法判定' : ''
        };
        const comparable = bodies.filter(b => b !== null);
        const allSame = comparable.length === bodies.length && new Set(comparable).size === 1;
        if (allSame) {
            rec.why = '函数体逐字相同 —— 铁证如山的第二份，须收口为唯一来源';
            identical.push(rec);
        } else {
            rec.why = '同名但函数体不同 —— 待人工判定：可能是巧合同名，也可能是「抄了一份又改了一点」（后者更危险：改的那点就是口径分叉）';
            sameNameOnly.push(rec);
        }
    }
    identical.sort((a, b) => b.copies - a.copies || a.name.localeCompare(b.name));
    sameNameOnly.sort((a, b) => b.copies - a.copies || a.name.localeCompare(b.name));
    return { identical, sameNameOnly };
}
export function auditDupFnNames(dir) {
    const dirs = [dir, dir + '/_lib', dir + '/health-rules'];
    const groups = new Map();
    for (const d of dirs) {
        if (!fs.existsSync(d)) continue;
        for (const f of fs.readdirSync(d).filter(x => x.endsWith('.js') || x.endsWith('.mjs'))) {
            const rel = (d === dir ? '' : path.basename(d) + '/') + f;
            const src = fs.readFileSync(path.join(d, f), 'utf8');
            const seen = new Set();
            for (const m of src.matchAll(RE_FN_DEF)) {
                const name = m[1];
                if (seen.has(name)) continue; // 同文件内重名只取第一处，避免把重载误算成"第二份"
                seen.add(name);
                if (!groups.has(name)) groups.set(name, []);
                groups.get(name).push({ file: rel, body: extractFnSource(src, m.index) });
            }
        }
    }
    const { identical, sameNameOnly } = classifyDupGroups(groups, new Set(DUP_FN_ALLOWLIST.map(a => a.name)));
    const fails = [];
    if (identical.length > DUP_FN_RATCHET) {
        fails.push('逐字重复函数 ' + identical.length + ' 组 > 棘轮上限 ' + DUP_FN_RATCHET + '（只降不抬；要抬须拍板）');
    }
    return { identical, sameNameOnly, fails };
}
export const LITERAL_MIN_SHARED = 2;    // 至少共享几个元素才进网（1 个太容易巧合）
export const LITERAL_MIN_JACCARD = 0.5; // 元素重叠度下限（交集 / 并集）
export const LITERAL_MAX_LEN = 12;      // 单条常量元素数上限：更长的属"大名单"，按设计各异，不进普查
const RE_ARR_DECL = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*\[/g;
const RE_QUOTED_ELEM = /^\s*(['"])([^'"]*)\1\s*$/;
function extractArrBody(src, openIdx) {
    let depth = 0;
    for (let i = openIdx; i < src.length; i++) {
        if (src[i] === '[') depth++;
        else if (src[i] === ']') { depth--; if (depth === 0) return src.slice(openIdx + 1, i); }
    }
    return null;
}
export function auditSharedLiteralSets(dir) {
    const dirs = [dir, dir + '/_lib', dir + '/health-rules'];
    const items = [];
    for (const d of dirs) {
        if (!fs.existsSync(d)) continue;
        for (const f of fs.readdirSync(d).filter(x => x.endsWith('.js') || x.endsWith('.mjs'))) {
            const rel = (d === dir ? '' : path.basename(d) + '/') + f;
            const src = stripComments(fs.readFileSync(path.join(d, f), 'utf8'));
            for (const m of src.matchAll(RE_ARR_DECL)) {
                const body = extractArrBody(src, m.index + m[0].length - 1);
                if (body === null) continue;
                const parts = body.split(',');
                if (parts.length < 2 || parts.length > LITERAL_MAX_LEN) continue;
                const vals = [];
                let pure = true;
                for (const p of parts) {
                    const t = p.trim();
                    if (!t) continue;
                    const mm = RE_QUOTED_ELEM.exec(t);
                    if (!mm) { pure = false; break; }
                    vals.push(mm[2]);
                }
                if (!pure || vals.length < 2) continue;
                items.push({ file: rel, name: m[1], vals: [...new Set(vals)] });
            }
        }
    }
    return { items, ...classifyLiteralSets(items) };
}
export function classifyLiteralSets(items) {
    const renamed = [], divergent = [];
    for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
            const a = items[i], b = items[j];
            const sa = new Set(a.vals), sb = new Set(b.vals);
            let shared = 0;
            for (const v of sa) if (sb.has(v)) shared++;
            if (shared < LITERAL_MIN_SHARED) continue;
            const jac = shared / new Set([...sa, ...sb]).size;
            if (jac < LITERAL_MIN_JACCARD) continue;
            const exact = sa.size === sb.size && shared === sa.size;
            const rec = {
                a: { file: a.file, name: a.name, vals: a.vals },
                b: { file: b.file, name: b.name, vals: b.vals },
                shared, jac: Math.round(jac * 100) / 100, exact,
                onlyA: a.vals.filter(v => !sb.has(v)),
                onlyB: b.vals.filter(v => !sa.has(v)),
            };
            (exact ? renamed : divergent).push(rec);
        }
    }
    const bySize = (x, y) => y.shared - x.shared || y.jac - x.jac
        || (x.a.name + x.a.file).localeCompare(y.a.name + y.a.file);
    renamed.sort(bySize);
    divergent.sort(bySize);
    const famMap = new Map();
    for (const r of renamed) {
        const sig = [...new Set(r.a.vals)].slice().sort().join('\u0001');
        if (!famMap.has(sig)) famMap.set(sig, { vals: r.a.vals.slice().sort(), decls: [] });
        const fam = famMap.get(sig);
        for (const d of [r.a, r.b]) {
            if (!fam.decls.some(x => x.file === d.file && x.name === d.name)) {
                fam.decls.push({ file: d.file, name: d.name });
            }
        }
    }
    const renamedFamilies = [...famMap.values()]
        .map(f => ({ vals: f.vals, decls: f.decls.sort((x, y) => (x.file + x.name).localeCompare(y.file + y.name)) }))
        .filter(f => f.decls.length >= 2)
        .sort((x, y) => y.decls.length - x.decls.length || y.vals.length - x.vals.length);
    return { renamed, divergent, renamedFamilies, fails: [] };
}
const RE_BLOCK_HEAD = /^export\s+const\s+([A-Z][A-Z0-9_]*)\s*=\s*Object\.freeze\(\{\s*$/;
const RE_BLOCK_TAIL = /^\}\);/;
const RE_KV = /([A-Z][A-Z0-9_]+)\s*:\s*'([^']+)'/g;
export function parseEnumBlocks(src) {
    const lines = src.split('\n');
    const order = [];
    const blocks = new Map();
    let cur = null;
    for (let i = 0; i < lines.length; i++) {
        const ln = lines[i];
        if (!cur) {
            const h = RE_BLOCK_HEAD.exec(ln);
            if (h) cur = { name: h[1], startLine: i, endLine: -1, keys: [] };
            continue;
        }
        if (RE_BLOCK_TAIL.test(ln)) { cur.endLine = i; order.push(cur.name); blocks.set(cur.name, cur); cur = null; continue; }
        let m;
        RE_KV.lastIndex = 0;
        while ((m = RE_KV.exec(ln)) !== null) cur.keys.push({ key: m[1], val: m[2], line: i + 1 });
    }
    return { order, blocks };
}
export function attributeSlice(sliceText, defaultOwner) {
    const lines = sliceText.split('\n');
    const rows = [];
    let owner = defaultOwner;
    for (const line of lines) {
        const decl = /^export const ([A-Z][A-Z0-9_]*) = Object\.freeze/.exec(line);
        if (decl) { owner = decl[1]; continue; }
        let m;
        RE_KV.lastIndex = 0;
        while ((m = RE_KV.exec(line)) !== null) rows.push({ owner, key: m[1], val: m[2] });
    }
    const ownerCount = {};
    const keyCount = {};
    for (const r of rows) { ownerCount[r.owner] = (ownerCount[r.owner] || 0) + 1; keyCount[r.key] = (keyCount[r.key] || 0) + 1; }
    return {
        rows,
        ownerCount,
        keyCount,
        foreignOwners: Object.keys(ownerCount).filter(o => o !== defaultOwner),
        foreignRows: rows.filter(r => r.owner !== defaultOwner),
        dupKeys: Object.keys(keyCount).filter(k => keyCount[k] > 1).sort(),
        dupDetail: Object.keys(keyCount).filter(k => keyCount[k] > 1).sort()
            .map(k => k + '（' + rows.filter(r => r.key === k).map(r => r.owner).join(' + ') + '）'),
    };
}
export function soloBlockKeys(src, owner) {
    const lines = src.split('\n');
    let s = -1, e = -1;
    const headRe = new RegExp(owner + '\\s*=\\s*Object\\.freeze\\(\\{');
    for (let i = 0; i < lines.length; i++) {
        if (s < 0) { if (headRe.test(lines[i])) s = i; continue; }
        if (/^\}\);/.test(lines[i])) { e = i; break; }
    }
    if (s < 0 || e <= s) return [];
    const seg = lines.slice(s, e).join('\n');
    return [...seg.matchAll(new RegExp(RE_KV.source, 'g'))].map(m => m[1]);
}
export function auditSlice(opts) {
    const src = opts.src;
    const from = src.indexOf(opts.from);
    const to = src.indexOf(opts.to);
    const slice = (from >= 0 && to > from) ? src.slice(from, to) : '';
    const attr = attributeSlice(slice, opts.owner);
    const truthKeys = opts.truthKeys || [];
    const soloKeys = soloBlockKeys(src, opts.owner);
    const extraKeys = attr.rows.map(r => r.key).filter(k => !truthKeys.includes(k));
    const missingKeys = truthKeys.filter(k => !attr.rows.some(r => r.key === k));
    const all = [...slice.matchAll(new RegExp(RE_KV.source, 'g'))].map(m => m[1]);
    return {
        slice,
        rawCount: all.length,
        ...attr,
        truthKeys,
        soloKeys,
        extraKeys: [...new Set(extraKeys)],
        missingKeys,
    };
}
export function auditValueMap(blocks, owner) {
    const flat = new Map();      // 值 → 常量名（平铺口径，既有行为）
    const own = new Map();       // 值 → 常量名（只认 owner 段）
    const collisions = [];       // 同一值被多个常量认领
    const foreign = [];          // 值根本不属于 owner 却进了 flat
    const byVal = new Map();
    for (const name of blocks.order) {
        const b = blocks.blocks.get(name);
        for (const k of b.keys) {
            if (!byVal.has(k.val)) byVal.set(k.val, []);
            byVal.get(k.val).push({ name: k.key, owner: name, line: k.line });
        }
    }
    for (const [val, list] of byVal) {
        const names = [...new Set(list.map(x => x.name))];
        if (names.length > 1) collisions.push({ val, detail: list.map(x => x.owner + '.' + x.name).sort() });
        for (const x of list) flat.set(val, x.name); // 平铺口径：后写覆盖前写（还原既有行为）
    }
    const ownerRows = blocks.blocks.get(owner) ? blocks.blocks.get(owner).keys : [];
    const ownerVals = new Set(ownerRows.map(k => k.val));
    for (const k of ownerRows) own.set(k.val, k.key);
    const ownerNames = new Set(ownerRows.map(k => k.key));
    for (const [val, name] of flat) {
        if (ownerVals.has(val)) continue;
        const src = [...blocks.order].find(n => [...(blocks.blocks.get(n)?.keys || [])].some(k => k.val === val));
        foreign.push({ val, name, realOwner: src || '?' });
    }
    return { flat, own, collisions, foreign, ownerNames, ownerRows };
}
function countOf(text, re) {
    re.lastIndex = 0;
    let n = 0;
    while (re.exec(text) !== null) n++;
    return n;
}
export function auditAnchorSites(opts) {
    const src = opts.src || '';
    const anchors = opts.anchors || [];
    const marks = codeMask(src);
    const lines = src.split('\n');
    const lineView = lines.map((ln, i) => (marks[i] === 'code' ? ln : '')).join('\n');
    const stripView = stripComments(src);
    const rows = anchors.map(a => {
        const raw = countOf(src, a.re);
        const line = countOf(lineView, a.re);
        const strip = countOf(stripView, a.re);
        return {
            id: a.id,
            raw, line, strip,
            phantomLine: raw - line,
            phantomTail: line - strip,
        };
    });
    return {
        rows,
        lines: lines.length,
        commentLines: marks.filter(m => m === 'comment').length,
        phantomTotal: rows.reduce((s, r) => s + r.phantomLine + r.phantomTail, 0),
    };
}
function countDefFiles(name) {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const re = new RegExp('\\b(?:function\\s+' + name + '\\b|(?:const|let|var)\\s+' + name + '\\s*=)');
    let n = 0;
    const walk = (dir) => {
        for (const st of fs.readdirSync(dir, { withFileTypes: true })) {
            if (st.name.startsWith('.') || st.name === 'node_modules') continue;
            const p = path.join(dir, st.name);
            if (st.isDirectory()) { walk(p); continue; }
            if (!/\.(js|mjs)$/.test(st.name)) continue;
            try { if (re.test(fs.readFileSync(p, 'utf8'))) n++; } catch (_) { /* 读不到不计入 */ }
        }
    };
    walk(root);
    return n;
}
export function checkWitnessFreshness(witnesses, countFn) {
    const out = [];
    for (const w of witnesses) {
        if (!w.expect) continue;
        const n = countFn(w.name);
        if (n < 2) {
            out.push('DUP_WITNESS 证人已过期：' + w.name + ' 全 tests 仅 ' + n
                + ' 处函数定义 ⇒ 「仍在册的重复」前提不成立，请把 expect 改 false 并写清核销依据与轮次（'
                + w.why + '）；不要去改 auditDupFnNames，它没坏');
        }
    }
    return out;
}
export function selfCheck() {
    const fails = [];
    try {
        const probe = 'const a = 1; // 行注释\n/* 块\n注释 */ const b = 2;\n';
        const kept = stripCommentsPreserving(probe);
        if (kept.length !== probe.length) fails.push('㉒ 保长度剥注释输出长度变了 ⇒ 按索引定位的调用方会错位');
        if (kept.split('\n').length !== probe.split('\n').length) fails.push('㉒ 保长度剥注释吃掉换行 ⇒ 行号会错位');
        if (kept.includes('行注释') || kept.includes('块') || kept.includes('注释 */')) fails.push('㉒ 注释没被空格覆盖 ⇒ 注释里的字样会被当成真代码');
        if (!kept.includes('const a = 1;') || !kept.includes('const b = 2;')) fails.push('㉒ 真代码被误删 ⇒ 剥注释取样面塌陷');
        if (stripComments(probe).length === probe.length) fails.push('㉒ 负路径：删除式剥注释竟与输入等长 ⇒ 两种口径没差别，保长度版没有存在理由');
        const tricky = "const u = 'http://x/*y*/';\n"
            + 'const r = /a\\/\\/b/;\n'
            + 'const q = a / b; // tail\n'
            + '/* real */ const z = 3;\n';
        const keptTricky = stripCommentsPreserving(tricky);
        if (keptTricky.length !== tricky.length || keptTricky.split('\n').length !== tricky.split('\n').length) {
            fails.push('㉒ #353 字符串/正则保护破坏等长/换行契约');
        }
        if (!keptTricky.includes("http://x/*y*/") || !keptTricky.includes('/a\\/\\/b/') || !keptTricky.includes('const q = a / b;')) {
            fails.push('㉒ #353 字符串 http:// 或正则 /a\\/\\/b/ 或普通除法被误当注释');
        }
        if (keptTricky.includes('tail') || keptTricky.includes('real') || !keptTricky.includes('const z = 3;')) {
            fails.push('㉒ #353 真注释未抹空或真代码被误伤');
        }
    } catch (e) {
        fails.push('㉒ 保长度剥注释自证抛异常（' + (e && e.message ? e.message : String(e)) + '）');
    }
    try {
        const fam = (n, decls) => ({ vals: ['v' + n], decls: Array.from({ length: decls }, (_, i) => ({ file: 'f' + i + '.mjs', name: 'C' + n })) });
        const many = Array.from({ length: 13 }, (_, i) => fam(i, 2));
        if (!auditFamilyGate(many).some(x => x.includes('族（> 12）'))) fails.push('㉓ 负路径 A：13 个互不相同的重复族竟没报族数超限 ⇒ 新口径把红洗掉了');
        if (!auditFamilyGate([fam(1, 9)]).some(x => x.includes('单族清单被复制到 9 份'))) fails.push('㉓ 负路径 B：一族抄 9 份竟没报单族超限 ⇒ 只看族数会漏');
        const edge = Array.from({ length: 12 }, (_, i) => fam(i, 8));
        if (auditFamilyGate(edge).length) fails.push('㉓ 正路径：12 族 / 单族 8 份（正好在边界）竟报红 ⇒ 假红');
        if (auditFamilyGate([]).length) fails.push('㉓ 正路径：空族集合竟报红 ⇒ 假红');
    } catch (e) {
        fails.push('㉓ 族数闸门自证抛异常（' + (e && e.message ? e.message : String(e)) + '）');
    }
    try {
        runSelfChecks(fails);
    } catch (e) {
        fails.push('静态真值口径公共件自证自身抛异常（' + (e && e.message ? e.message : String(e)) + '）⇒ 本件已不可信，用它得到的任何"口径"结论一并作废');
    }
    return fails;
}
export function auditFamilyGate(families, maxFamilies = 12, maxFan = 8) {
    const list = Array.isArray(families) ? families : [];
    const out = [];
    if (list.length > maxFamilies) {
        out.push('auditSharedLiteralSets 取值全等的重复清单聚成 ' + list.length
            + ' 族（> ' + maxFamilies + '）⇒ 重复来源确实泛滥到没法点名，请复核 LITERAL_MIN_SHARED / LITERAL_MIN_JACCARD，'
            + '并优先把「一事一源」收口：' + list.slice(0, 3)
                .map(f => (f.decls || []).map(x => x.name + '@' + x.file).join('/')).join(' ; '));
    }
    const sizes = list.map(f => (f.decls || []).length);
    const worst = sizes.length ? Math.max(...sizes) : 0;
    if (worst > maxFan) {
        const f0 = list[sizes.indexOf(worst)];
        out.push('auditSharedLiteralSets 单族清单被复制到 ' + worst + ' 份（> ' + maxFan + '）⇒ 同一份清单抄得太散，'
            + '应收成唯一来源；首族：' + (f0.decls || []).map(x => x.name + '@' + x.file).join(' / '));
    }
    return out;
}
function runSelfChecks(fails) {
    const keysOf = (blocks, name) => (blocks.blocks.get(name) ? blocks.blocks.get(name).keys : []);
    const fx1 = "const a = 'http://x.example/p'; // 行注释\nconst b = 'X';";
    const s1 = stripComments(fx1);
    if (!s1.includes("http://x.example/p")) fails.push('stripComments 把字符串里的 // 误删了（会伤及取值/URL 类的字面量证据）');
    if (s1.includes('行注释')) fails.push('stripComments 没删掉行注释（注释会被当成第二种"写法"）');
    const fx2 = "const c = 1; /* 块注释里也有 'X' */\nconst d = 2;";
    const s2 = stripComments(fx2);
    if (s2.includes('块注释里')) fails.push('stripComments 没删掉块注释（注释会被当成第二种"写法"）');
    if (!s2.includes('const d = 2;')) fails.push('stripComments 连注释后面的真代码也删了（过度清除 ⇒ 真写法被整行吞掉）');
    if (!s2.includes('const c = 1;')) fails.push('stripComments 把注释前面的真代码删了（过度清除 ⇒ 真写法被整行吞掉）');
    const fxRe = "const RE = /['\"]/;\n/* 块注释需剥 */\nconst afterRe = 1; // 行注释需剥";
    const sRe = stripComments(fxRe);
    if (!sRe.includes("const RE = /['\"]/;")) fails.push('stripComments 把正则字面量 /[\'"]/ 改坏了');
    if (sRe.includes('块注释需剥') || sRe.includes('行注释需剥')) fails.push('stripComments 遇到正则里的引号后漏剥后续注释');
    if (!sRe.includes('const afterRe = 1;')) fails.push('stripComments 遇到正则里的引号后吞掉后续真代码');
    const fxReClass = "const R = /[/*]'x\\/[\\\"y]/gi; // 尾注\nreturn /a\\/b/.test('x');";
    const sReClass = stripComments(fxReClass).replace(/\s+/g, ' ');
    if (!sReClass.includes("/[/*]'x\\/[\\\"y]/gi")) fails.push('stripComments 在正则字符类/转义里误判闭合斜杠');
    if (sReClass.includes('尾注') || !sReClass.includes("return /a\\/b/.test('x');")) fails.push('stripComments 字符类/转义正则后漏剥注释或破坏后续代码');
    const fxDiv = "const q = a / b; // 除号不是正则\nconst afterDiv = 2;";
    const sDiv = stripComments(fxDiv);
    if (!sDiv.includes('a / b') || !sDiv.includes('const afterDiv = 2;') || sDiv.includes('除号')) fails.push('stripComments 把普通除号 a / b 误当正则并吞后续');
    const mask = codeMask("// 纯注释行\nconst x = 1; // 尾巴注释\n/* 块 */");
    if (mask[0] !== 'comment') fails.push('codeMask 把纯注释行标成了代码行（去注释口径会失效）');
    if (mask[1] !== 'code') fails.push('codeMask 把含代码的行标成了注释（会漏掉真写法）');
    if (mask[2] !== 'comment') fails.push('codeMask 没识别出整块注释');
    const maskRe = codeMask("const RE = /['\"]/;\n// 纯注释行\nconst after = 1;\n/* 块\n注释 */\nconst tail = 2;");
    if (maskRe[0] !== 'code') fails.push('codeMask 正则行未标 code');
    if (maskRe[1] !== 'comment' || maskRe[2] !== 'code') fails.push('codeMask 遇 /[\'"]/ 后把真代码行误标 comment');
    if (maskRe[5] !== 'code') fails.push('codeMask 正则后块注释外的代码行未标 code');
    const maskReClass = codeMask("const R = /[/*]'x\\/[\\\"y]/gi; // tail\nconst ok = 1;");
    if (maskReClass[0] !== 'code' || maskReClass[1] !== 'code') fails.push('codeMask 字符类/转义正则后行标注错位');
    const maskDiv = codeMask("const q = a / b; // c\n// comment\nconst z = 1;");
    if (maskDiv[0] !== 'code' || maskDiv[1] !== 'comment' || maskDiv[2] !== 'code') fails.push('codeMask 把普通除法 a / b 误当正则');
    const fx3 = [
        "export const A_TYPES = Object.freeze({",
        "    K1: 'v1',",
        "});",
        "export const B_TYPES = Object.freeze({",
        "    K2: 'v2',",
        "});",
        "",
    ].join('\n');
    const b3 = parseEnumBlocks(fx3);
    if (b3.order.length !== 2) fails.push('parseEnumBlocks 没能按所有权切出两个枚举块（结构断言失效）');
    if (!b3.blocks.get('A_TYPES').keys.some(k => k.key === 'K1')) fails.push('parseEnumBlocks 漏收了 A_TYPES.K1');
    if (b3.blocks.get('A_TYPES').keys.some(k => k.key === 'K2')) fails.push('parseEnumBlocks 把 B_TYPES 的键算进了 A_TYPES（所有权串门）');
    const solo3 = soloBlockKeys(fx3, 'A_TYPES');
    if (solo3.length !== 1 || solo3[0] !== 'K1') fails.push('soloBlockKeys 独立路径失灵（真值口径掉包就再也咬不住了）');
    const fx5 = [
        "export const A_TYPES = Object.freeze({",
        "    SAME: 'dup',",
        "});",
        "export const B_TYPES = Object.freeze({",
        "    OTHER: 'dup',",
        "    ONLY_B: 'onlyb',",
        "});",
        "",
    ].join('\n');
    const v5 = auditValueMap(parseEnumBlocks(fx5), 'A_TYPES');
    if (v5.collisions.length !== 1) fails.push('auditValueMap 没报出跨枚举同值冲突（值→名映射会被静默带错）');
    if (!v5.foreign.some(f => f.realOwner === 'B_TYPES')) fails.push('auditValueMap 没标出外来条目（flat 映射的外来占比无从得知）');
    const fx6 = "export const A_TYPES = Object.freeze({\n  K1: 'v1',\n});\nexport const B_TYPES = Object.freeze({\n  K1: 'vx',\n});\nexport const ZZZ_MARK = Object.freeze({\n  K9: 'v9',\n});\n";
    const a6 = auditSlice({ src: fx6, from: 'A_TYPES', to: 'ZZZ_MARK', owner: 'A_TYPES', truthKeys: ['K1'] });
    if (a6.foreignOwners.length !== 1) fails.push('auditSlice 没识别出切片里混进来的外来枚举（这是第 144 轮那条病的本体）');
    if (a6.dupKeys.length !== 1) fails.push('auditSlice 没识别出跨枚举同名重复（重复会让分母虚增）');
    const ANCH = [{ id: 'NSX hooked', re: /\bhooked\b/g }];
    const fx7 = [
        "const real = 1; // hooked 只在行尾注释里",
        "// hooked 整行都是注释",
        "const real2 = hookedFn();",
        "",
    ].join('\n');
    const a7 = auditAnchorSites({ src: fx7, anchors: ANCH });
    if (a7.rows[0].strip !== 0) {
        fails.push('auditAnchorSites 把注释里的锚点算成了真值（stripView 应为 0，说明注释没被剔干净）');
    }
    if (a7.rows[0].phantomLine !== 1) {
        fails.push('auditAnchorSites 没数出「整行注释里的锚点」（phantomLine 应为 1，实为 ' + a7.rows[0].phantomLine + '）');
    }
    if (a7.rows[0].phantomTail !== 1) {
        fails.push('auditAnchorSites 没数出「行尾注释里的锚点」（phantomTail 应为 1，实为 ' + a7.rows[0].phantomTail + '）—— 这正是逐行 mask 的结构性盲区');
    }
    const fx8 = "/* 注释里也提一次 hooked */\nconst x = hooked;\n";
    const a8 = auditAnchorSites({ src: fx8, anchors: ANCH });
    if (a8.rows[0].strip !== 1) {
        fails.push('auditAnchorSites 把真代码里的锚点误删了（stripView 应为 1，实为 ' + a8.rows[0].strip + '）');
    }
    if (a8.rows[0].raw !== 2) {
        fails.push('auditAnchorSites 的 raw 视图漏数（应为 2，实为 ' + a8.rows[0].raw + '），三视图差值就失真了');
    }
    const m1 = stripCommentsMapped("const re = /a\\/*b/; const x = 1;");
    if (!m1.code.includes('/a\\/*b/')) {
        fails.push('stripCommentsMapped 把正则字面量里的 // 当成了注释起点（正则会被整段吞掉 ⇒ 取样面少一大块）');
    }
    if (!m1.code.includes('const x = 1;')) {
        fails.push('stripCommentsMapped 连正则后面的真代码也吞了（正则识别越界）');
    }
    const m2 = stripCommentsMapped("const a = 1;\n/* 块注释\n   第二行\n   第三行 */\nconst b = 2;");
    if ((m2.code.match(/\n/g) || []).length !== 4) {
        fails.push('stripCommentsMapped 没有保留多行块注释里的换行（行数 ' + ((m2.code.match(/\n/g) || []).length + 1) + '，应为 5）⇒ 行号回指会整体错位');
    }
    if (!m2.code.includes('const b = 2;')) {
        fails.push('stripCommentsMapped 把块注释后面的真代码删了（过度清除）');
    }
    const m3 = stripCommentsMapped("// 注释行\nconst a = 'x';\n");
    const at = m3.code.indexOf("const a");
    if (at === -1 || m3.lineOf(m3.owner[at]) !== 2) {
        fails.push('stripCommentsMapped 的 lineOf 回指错位（"const a" 应在第 2 行，实为 ' + (at === -1 ? '未找到' : m3.lineOf(m3.owner[at])) + '）⇒ 报出来的行号不可信');
    }
    const m4 = stripCommentsMapped("const u = 'http://x.example/p'; const q = 'a\\'b//c';");
    if (!m4.code.includes("http://x.example/p")) {
        fails.push('stripCommentsMapped 把字符串里的 // 误删了（URL 类字面量会被切断）');
    }
    if (!m4.code.includes("a\\'b//c")) {
        fails.push('stripCommentsMapped 没正确跳过转义引号（字符串边界判错 ⇒ 后面整段错位）');
    }
    const testsDir = path.dirname(path.dirname(fileURLToPath(import.meta.url))); // tests/_lib -> tests
    try {
        const syn15 = classifyStripRecs([
            { file: 'closed.mjs', src: "import { stripComments } from './static-truth-slice.mjs';\nfunction stripCommentsFake(s) { return s; }\n" },
            { file: 'open.mjs', src: "function stripCommentsFake(s) { return s; }\n" },
            { file: 'plain.mjs', src: "const x = 1;\n" },
        ]);
        if (syn15.closed.length !== 1 || syn15.closed[0].file !== 'closed.mjs') {
            fails.push('⑮ 合成正路径：带真 import 的剥注释实现没被判成「已收口」⇒ closed 桶检测失灵');
        }
        if (syn15.open.length !== 1 || syn15.open[0].file !== 'open.mjs') {
            fails.push('⑮ 合成负路径：没 import 的第二份没被判成「未收口」⇒ open 桶检测失灵');
        }
        if (syn15.closed.length + syn15.open.length !== 2) {
            fails.push('⑮ 合成边界：无剥注释定义的文件被误计入分桶 ⇒ 过滤口径失灵');
        }
        const a9 = auditStripCopies(testsDir);
        if (a9.open.length > STRIP_COPY_RATCHET) {
            fails.push('auditStripCopies 未收口条数 ' + a9.open.length + ' 已超棘轮上限 ' + STRIP_COPY_RATCHET + '（有人在公共件之外又写了第二份）');
        }
        for (const o of a9.open) {
            if (!STRIP_COPY_ALLOWLIST.some(x => x.file === o.file)) {
                fails.push('auditStripCopies 发现未登记的第二份：' + o.file + '（' + o.fns.join('/') + '）');
            }
        }
    } catch (e) {
        fails.push('auditStripCopies 自身抛异常（' + (e && e.message ? e.message : String(e)) + '）⇒ 第二份快照的守卫已失效');
    }
    const c16 = 'function stripCommentsFake(src) { return src; }\n// 注释里提一句 tests/_lib/static-truth-slice.mjs 不算收口\n';
    if (isClosedOnTruth(c16)) {
        fails.push('收口判据把「注释里提到的公共件路径」当成了已收口（第 151 轮那款病原样复发：注释里的东西被当成真值）');
    }
    const c17 = 'function stripCommentsFake(src) { return src; }\n/* 举个反例：\nimport { stripComments } from \'./static-truth-slice.mjs\';\n*/\n';
    if (isClosedOnTruth(c17)) {
        fails.push('收口判据把「注释里抄的完整 import 语句」当成了已收口（只认 import 字样却不剥注释，等于没收紧）');
    }
    const c18 = '// 参考 tests/_lib/static-truth-slice.mjs\nimport { stripComments } from \'./static-truth-slice.mjs\';\nfunction stripCommentsFake(src) { return stripComments(src); }\n';
    if (!isClosedOnTruth(c18)) {
        fails.push('收口判据把「真 import」漏判成未收口（剥注释过度 ⇒ 真 import 被一起删了，已收口的会凭空变红）');
    }
    const DUP_WITNESS = [
        { name: 'readIfAbs', expect: false, why: '第 165 轮(续) 收口为 tests/_lib/read-if-abs.mjs 唯一来源（contract-binding-drift / rule-binding-drift 两处内联副本消除，重复真消失；今后 tests 下若再冒出第二份同体 readIfAbs 即判回归）' },
        { name: 'parentDmgOf', expect: false, why: '2026-11-09 核销：第 152 轮点名的两份（health-rules/151 与 159）里 151 那份已不在盘，实测全 tests 仅 159 一处定义 ⇒ 重复真消失，不是检测失灵；今后若再冒出第二份同体定义，本条按「重复回归」报红' },
        { name: 'fail', expect: false, why: '2026-12-28 看板 #481 核销：第 152 轮点名的三份自检入口已各自改写，实测 identical=0 / sameNameOnly=6（fail 同名异体）⇒ 逐字重复真消失，不是检测失灵；今后若再冒出第二份同体定义，本条按「重复回归」报红' },
{ name: 'collectFacts', expect: false, why: '第 163 轮立 tests/_lib/fact-collect.mjs 为唯一收口；本轮消除 9002health-monitor.js / rules-replay.mjs 内联副本（含 121 漏 phantomFact 的口径分叉），重复真消失（不是检测失灵）' },
{ name: 'hasActiveBuff', expect: false, why: '第 171 轮立 tests/_lib/buff-state-query.mjs 为唯一收口；消除 phantom-confuse-brother-case.mjs / xiaozhao-horse-carry-case.mjs 两处内联副本（逐字相同，纯搬迁零行为变化），重复真消失（不是检测失灵）' },
{ name: 'permHas', expect: false, why: '第 171 轮立 tests/_lib/buff-state-query.mjs 为唯一收口；消除 phantom-confuse-brother-case.mjs / xiaozhao-horse-carry-case.mjs 两处内联副本（逐字相同，纯搬迁零行为变化），重复真消失（不是检测失灵）' },
{ name: 'normalizeForces', expect: false, why: '第 172 轮立 tests/_lib/forced-case-normalize.mjs 为唯一收口；消除 fact-emission-census.mjs / stat-decl-vs-actual-check.mjs 两处逐字相同副本，重复真消失（不是检测失灵）' },
{ name: 'resetForces', expect: false, why: '第 172 轮同上：三处内联副本（fact-emission-census / stat-decl-vs-actual-check / rules-replay）一并消除；★ 第三处 rules-replay 那份连函数名与实现都不同体，重复普查的两把尺子（同名 ∪ 同体）都漏，已在本轮写进文件头作为结构性盲区备忘' }
    ];
    try {
        const d9 = auditDupFnNames(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
        const names9 = new Set(d9.identical.map(x => x.name));
        for (const w of DUP_WITNESS) {
            if (w.expect && !names9.has(w.name)) {
                fails.push('auditDupFnNames 没点出已知的逐字重复函数 ' + w.name + '（' + w.why + ' ⇒ 重复检测已失灵，报告会静默变绿）');
            }
            if (!w.expect && names9.has(w.name)) {
                fails.push('auditDupFnNames 又把已核销的重复函数 ' + w.name + ' 点出来了（核销依据：' + w.why + ' ⇒ 要么重复回归、要么当初核销是误判，两边都要查）');
            }
        }
        fails.push(...checkWitnessFreshness(DUP_WITNESS, countDefFiles));
        const stale = [{ name: '__no_such_fn__', expect: true, why: '自证合成' }];
        const neg = checkWitnessFreshness(stale, () => 0);
        if (neg.length !== 1 || !neg[0].includes('证人已过期')) {
            fails.push('㉑ 负路径：合成一个已过期的证人竟没被点出 ⇒ 证人保鲜断言失效');
        }
        if (checkWitnessFreshness(stale, () => 2).length) {
            fails.push('㉑ 正路径：定义数够 2 的证人竟被报过期 ⇒ 假红');
        }
        const expectedIdentical = DUP_WITNESS.filter(w => w.expect).length;
        if (d9.identical.length < expectedIdentical) {
            fails.push('auditDupFnNames 逐字重复只点出 ' + d9.identical.length + ' 组（应 ≥ ' + expectedIdentical + '）⇒ 重复检测覆盖面塌了');
        }
        const synth = new Map([
            ['__dupSame__', [{ file: 'a.mjs', body: 'function f(){return 1;}' }, { file: 'b.mjs', body: 'function f(){return 1;}' }]],
            ['__dupDiff__', [{ file: 'c.mjs', body: 'function g(){return 1;}' }, { file: 'd.mjs', body: 'function g(){return 2;}' }]],
            ['skip', [{ file: 'e.mjs', body: 'function h(){}' }, { file: 'f.mjs', body: 'function h(){}' }]]
        ]);
        const sc = classifyDupGroups(synth, new Set(['skip']));
        if (sc.identical.length !== 1 || sc.identical[0].name !== '__dupSame__') {
            fails.push('㉑ 合成正路径：两份逐字相同函数体竟没被点成 identical ⇒ 重复检测已瞎');
        }
        if (sc.sameNameOnly.length !== 1 || sc.sameNameOnly[0].name !== '__dupDiff__') {
            fails.push('㉑ 合成负路径：同名异体竟没归入 sameNameOnly ⇒ 两桶分档失效');
        }
        if (sc.identical.some(x => x.name === 'skip')) {
            fails.push('㉑ 合成排除路径：skip 名单未生效 ⇒ 排除名单失效');
        }
    } catch (e) {
        fails.push('auditDupFnNames 自身抛异常（' + (e && e.message ? e.message : String(e)) + '）⇒ 跨文件重复函数的守卫已失效');
    }
    const MUST_SKIP = ['main', 'selfCheck', 'runSelfChecks'];
    try {
        const d10 = auditDupFnNames(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
        const seen = [...d10.identical, ...d10.sameNameOnly].map(x => x.name);
        for (const n of MUST_SKIP) {
            if (seen.includes(n)) {
                fails.push('auditDupFnNames 把「本来就该各写一份」的 ' + n + ' 点成了第二份（排除名单失效 ⇒ 报告会被噪音淹没）');
            }
        }
        const allowNames = DUP_FN_ALLOWLIST.map(x => x.name);
        for (const n of MUST_SKIP) {
            if (!allowNames.includes(n)) {
                fails.push('DUP_FN_ALLOWLIST 缺登记 ' + n + '（自证必查清单与排除名单已漂移，请同步并写明 why）');
            }
        }
        for (const n of allowNames) {
            if (!MUST_SKIP.includes(n)) {
                fails.push('DUP_FN_ALLOWLIST 多出未受自证保护的条目 ' + n + '（新增排除项必须同步进本件 MUST_SKIP，否则它不受任何断言约束）');
            }
        }
    } catch (e) {
        fails.push('auditDupFnNames 排除名单校验抛异常（' + (e && e.message ? e.message : String(e)) + '）');
    }
    try {
        const syn21 = classifyLiteralSets([
            { file: 'a.mjs', name: 'MAIN_DIRS', vals: ['core', 'modules', 'ui'] },
            { file: 'b.mjs', name: 'CORPUS_DIRS', vals: ['modules', 'ui', 'core'] },
            { file: 'c.mjs', name: 'PARTIAL_DIRS', vals: ['core', 'modules'] },
            { file: 'd.mjs', name: 'UNRELATED', vals: ['x1', 'x2'] },
        ]);
        if (syn21.renamed.length !== 1 || !syn21.renamed[0].exact
            || syn21.renamed[0].a.name !== 'MAIN_DIRS' || syn21.renamed[0].b.name !== 'CORPUS_DIRS') {
            fails.push('㉑ 合成正路径：两份取值全等、名字不同的清单没被点成 renamed ⇒ 第三条线索检测已瞎');
        }
        if (syn21.divergent.length !== 2) {
            fails.push('㉑ 合成部分重叠路径：应恰好产出 2 对 divergent（实得 ' + syn21.divergent.length + '）⇒ 口径分叉识别失灵');
        }
        if (syn21.renamedFamilies.length !== 1 || syn21.renamedFamilies[0].decls.length !== 2) {
            fails.push('㉑ 合成族聚：全等改名对没聚成 1 族 / 2 份声明 ⇒ 族数闸门会被笛卡尔积刷爆');
        }
        const syn21n = classifyLiteralSets([
            { file: 'e.mjs', name: 'LONE_A', vals: ['p1', 'p2'] },
            { file: 'f.mjs', name: 'LONE_B', vals: ['p1', 'q2'] },
        ]);
        if (syn21n.renamed.length || syn21n.divergent.length) {
            fails.push('㉑ 合成负路径：共享不足 / 重叠度低于阈值的两份清单竟被判成重复 ⇒ 判据退化成"什么都算重复"');
        }
        const d11 = auditSharedLiteralSets(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
        fails.push(...auditFamilyGate(d11.renamedFamilies));
        if (d11.items.length < 10) {
            fails.push('auditSharedLiteralSets 只扫到 ' + d11.items.length
                + ' 条字符串清单常量（应 ≥ 10）⇒ 扫描覆盖面塌了，第三条线索等于没装');
        }
        const CLOSED_RATCHET = [
            { file: 'contract-binding-drift-selftest.mjs', key: 'mainSourceDirs', vals: 'core,infra,modules,player,render,ui,fx' },
            { file: 'entry-path-guard.mjs', key: 'mainSourceDirs', vals: 'core,infra,modules,player,render,ui,fx' },
            { file: 'hp-death-exit-guard.mjs', key: 'mainSourceDirs', vals: 'core,infra,modules,player,render,ui,fx' },
            { file: 'structural-dead-branch-scan.mjs', key: 'mainSourceDirs', vals: 'core,infra,modules,player,render,ui,fx' },
            { file: 'health-rules/9060-target-validity.js', key: 'FACT_TYPE_MISS', vals: 'attack,dodge,immune,miss' },
            { file: 'health-rules/9061-action-order.js', key: 'FACT_TYPE_MISS', vals: 'attack,dodge,immune,miss' },
            { file: 'health-rules/9062-death-revive-rights.js', key: 'FACT_TYPE_MISS', vals: 'attack,dodge,immune,miss' },
            { file: 'health-rules/9066-multi-attack-count.js', key: 'FACT_TYPE_MISS', vals: 'attack,dodge,immune,miss' },
            { file: 'health-rules/9088-mod-entry-shape.js', key: 'STAT_MOD_KEYS', vals: 'atk,def,maxHp' },
            { file: 'health-rules/9093-stat-closure.js', key: 'STAT_MOD_KEYS', vals: 'atk,def,maxHp' },
            { file: 'health-rules/9122-absorb-summary-same-source.js', key: 'STAT_MOD_KEYS', vals: 'atk,def,maxHp' },
            { file: 'mod-source-closure.mjs', key: 'STAT_MOD_KEYS', vals: 'atk,def,maxHp' },
            { file: 'health-rules/9088-mod-entry-shape.js', key: 'MOD_TTLS', vals: 'permanent,round,attached' },
            { file: 'health-rules/9121-ttl-expiry-closure.js', key: 'MOD_TTLS', vals: 'permanent,round,attached' },
        ];
        const testsDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
        for (const c of CLOSED_RATCHET) {
            const p = path.join(testsDir, c.file);
            if (!fs.existsSync(p)) {
                fails.push('「一事一源」收口棘轮：' + c.file + ' 已不在盘（' + c.why + '），无法核对是否被还原成手抄');
                continue;
            }
            const src = stripComments(fs.readFileSync(p, 'utf8'));
            if (!/static-truth-slice\.mjs['"]/.test(src) || !new RegExp('\\b' + c.key + '\\b').test(src)) {
                fails.push('「一事一源」收口棘轮：' + c.file + ' 已不再 import 公共件的 ' + c.key
                    + ' ⇒ 有人把手抄还原回来了，族数会悄悄回升而闸门不报红');
            }
            {
                const want = c.vals.split(',');
                const QUOTES = '["' + String.fromCharCode(39) + ']';
                const SEP = '[\\s]*,[\\s]*';
                const reLit = new RegExp(want.map(v => QUOTES + v + QUOTES).join(SEP), 'g');
                const hits = src.match(reLit);
                if (hits) {
                    fails.push('「一事一源」收口棘轮：' + c.file + ' 里仍有一份 ' + c.key
                        + ' 的裸字面量（' + hits[0] + '）⇒ 已 import 公共件却又手抄一遍，重复源回归');
                }
            }
        }
        if (!/export\s+const\s+mainSourceDirs\s*=\s*Object\.freeze\(\s*\[[^\]]*\]\s*\)/.test(stripComments(
            fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')))) {
            fails.push('「一事一源」收口棘轮：mainSourceDirs 不再以纯字面量冻结数组导出 ⇒ 唯一来源被改成运行期构造，'
                + '静态取值定不下来，第三条线索对这份清单的覆盖等于失效');
        }
        if (!/export\s+const\s+FACT_TYPE_MISS\s*=\s*Object\.freeze\(\s*\[[^\]]*\]\s*\)/.test(stripComments(
            fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')))) {
            fails.push('「一事一源」收口棘轮：FACT_TYPE_MISS 不再以纯字面量冻结数组导出 ⇒ 同上，唯一来源被改成运行期构造');
        }
        if (!/export\s+const\s+STAT_MOD_KEYS\s*=\s*Object\.freeze\(\s*\[[^\]]*\]\s*\)/.test(stripComments(
            fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')))) {
            fails.push('「一事一源」收口棘轮：STAT_MOD_KEYS 不再以纯字面量冻结数组导出 ⇒ 同上，唯一来源被改成运行期构造');
        }
        if (!/export\s+const\s+MOD_TTLS\s*=\s*Object\.freeze\(\s*\[[^\]]*\]\s*\)/.test(stripComments(
            fs.readFileSync(fileURLToPath(import.meta.url), 'utf8')))) {
            fails.push('「一事一源」收口棘轮：MOD_TTLS 不再以纯字面量冻结数组导出 ⇒ 同上，唯一来源被改成运行期构造');
        }
        {
            const want = 'atk,def,maxHp'.split(',');
            const got = Array.isArray(STAT_MOD_KEYS) ? STAT_MOD_KEYS.slice() : [];
            if (got.length !== want.length || got.some((v, i) => v !== want[i])) {
                fails.push('「一事一源」收口棘轮：STAT_MOD_KEYS 取值被改写为 [' + got.join(', ')
                    + ']，收口前的四份手抄均为 [' + want.join(', ') + '] ⇒ 各处 import 全绿但覆盖面已静默改变');
            }
            const wantT = 'permanent,round,attached'.split(',');
            const gotT = Array.isArray(MOD_TTLS) ? MOD_TTLS.slice() : [];
            if (gotT.length !== wantT.length || gotT.some((v, i) => v !== wantT[i])) {
                fails.push('「一事一源」收口棘轮：MOD_TTLS 取值被改写为 [' + gotT.join(', ')
                    + ']，收口前两份手抄均为 [' + wantT.join(', ') + '] ⇒ 两处 ttl 校验全绿但覆盖面已静默改变');
            }
        }
    } catch (e) {
        fails.push('auditSharedLiteralSets 自身抛异常（' + (e && e.message ? e.message : String(e)) + '）⇒ 第三条线索的守卫已失效');
    }
    return fails;
}
