#!/usr/bin/env node
export const VER = 'tests/dead-field-constprop-selftest.mjs V1.3.1';
import fs from 'node:fs';
import { SCAN_DIRS as MENTION_DIRS } from './_lib/health-scan-dirs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';
import { maskLexical, matchBracket } from './_lib/js-lex-mask.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function skipWsAt(src, i) {
    while (i < src.length && /\s/.test(src[i])) i++;
    return i;
}
const maskLiteralsForEnum = (code) => maskLexical(code);
const matchBrace = (masked, openIdx) => matchBracket(masked, openIdx, '{', '}');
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
    if (jsonFile && fs.existsSync(jsonFile)) {
        const j = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
        for (const c of j.constantFields || []) values.set(c.field, c.value);
    }
    const ctx = loadRealCtx(root);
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
        { name: 'C1 仅注释提及（证据带文件:行）', arg: { key: 'f.x', value: 1, forms: [], ctx, commentMentions: [{ file: 'core/204-buff-system.js', line: 266, text: '// FACT_TYPES' }] }, want: 'C', wantSub: 'C1', proofHas: 'core/204-buff-system.js:266' },
        { name: 'C2 主代码七层无提及', arg: { key: 'g.x', value: 1, forms: [], ctx, commentMentions: [], codeMentionCount: 0 }, want: 'C', wantSub: 'C2' },
        { name: 'C3 代码有提及但窗口未定位（不得冒充 C1/C2）', arg: { key: 'h.x', value: 1, forms: [], ctx, commentMentions: [{ file: 'x.js', line: 1 }], codeMentionCount: 1 }, want: 'C', wantSub: 'C3' },
        { name: 'C1 注释型 forms 误入也仍归 C1', arg: { key: 'i.x', value: 1, forms: ['// FACT_TYPES 仅注释'], ctx, commentMentions: [{ file: 'core/a.js', line: 7, text: '// FACT_TYPES 仅注释' }] }, want: 'C', wantSub: 'C1', proofHas: 'core/a.js:7' },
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
    if (enums.size < 5 || enums.get('DAMAGE_TYPES.FORMULA') !== 'formula'
        || enums.get('MECHANIC_EFFECT_TYPES.ON_HIT.POISON') !== 'poison'
        || enums.has('MECHANIC_EFFECT_TYPES.POISON')) {
        console.log('  ✗ 枚举抽取失明（嵌套枚举未解析或旧拍平别名残留）'); fail++;
    }
    if (localConsts.get('OP') !== 'mul' || localConsts.has('add')) { console.log('  ✗ 局部 const 抽取被注释污染'); fail++; }
    if (stripComments("const x = '/* not comment */'; // real").includes('not comment') === false) {
        console.log('  ✗ 剥注释误伤字符串字面量'); fail++;
    }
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
