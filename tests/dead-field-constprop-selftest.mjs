#!/usr/bin/env node
// tests/dead-field-constprop-selftest.mjs | V1.0.0 | 2026-12-22 #334
// 新算法：死字段 triage 的「静态常量传播分桶」—— 把旧 triageOne 误推 B 桶的静态可证唯一值捞回来。
//
// 大框架缺口（#334 由头）：
//   tests/fact-dead-field-scan.mjs V1.4.0 的 triageOne 只认发射点「字面量写死」为 A：
//     ① DAMAGE_TYPES.FORMULA / EFFECT_TYPES.BREAK_DEF / MECHANIC_EFFECT_TYPES.ON_HIT.POISON
//        这类枚举成员引用，虽然枚举表静态可证唯一值，仍被推去 B；
//     ② 局部 const OP = 'mul' 引用同理；
//     ③ 多写法但全部收敛到同一个静态值（如 'mul' 与 OP）被判 B2；
//     ④ 注释里多出来的第二写法会污染分桶（unityApply.op 正是因此被误推 B）。
//   main 真树 63 条 B 桶人工复核清单里，有相当一部分属于上述静态可证形态。
//
// 新方法（独立判据，不改旧 triageOne 一行、不进 --enforce、不改阈值/基线/退码）：
//   ① maskComments：等长剥注释（字符串内注释符不误伤），保证行号对齐、注释不再制造假多写法；
//   ② parseEnumLiterals：花括号平衡解析 infra/*.js 的全部 export const 枚举（含嵌套对象），
//      得到「枚举点路径 → 字面量」静态真值表（不 eval、不 import 执行主代码，复用静态文本真源）；
//   ③ parseLocalConsts：从发射文件剥注释源码中解析 const 名 → 字面量；
//   ④ resolveLiteral：字面量 / 枚举点路径 / 局部 const 三路可证；三元、调用、未知变量一律 dynamic；
//   ⑤ classifyConstProp：全部发射写法静态可证且收敛到同一值、并等于实测唯一值 → A1/A2/A3；
//      否则退 B1（单写法不可证/值不符）/B2（多写法异值或含不可证）/C（无发射点）。
//   A1 = 单字面量；A2 = 单枚举/局部常量引用；A3 = 多写法同值收敛（含注释污染清洗）。
//
// 用法：
//   node tests/dead-field-constprop-selftest.mjs                       # 合成正反样本自证（默认）
//   node tests/dead-field-constprop-selftest.mjs --report <triage.txt> # 对真树 triage 输出做升级取证
//   --report 不硬编码任何绝对读数（抗并行漂移），只校验分桶守恒与证据闭合。
export const VER = 'tests/dead-field-constprop-selftest.mjs V1.0.0';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** 等长剥注释：字符串/模板字面量里的 // 与 /* 不算注释；保留换行与列宽以对齐行号。 */
export function maskComments(src) {
    const s = String(src || '');
    const out = new Array(s.length).fill(' ');
    let i = 0;
    while (i < s.length) {
        const c = s[i];
        if (c === "'" || c === '"' || c === '`') {
            const q = c;
            out[i++] = q;
            while (i < s.length) {
                const ch = s[i];
                out[i++] = ch;
                if (ch === '\\' && i < s.length) { out[i++] = s[i]; continue; }
                if (ch === q) break;
            }
            continue;
        }
        if (c === '/' && s[i + 1] === '/') {
            while (i < s.length && s[i] !== '\n') { out[i++] = ' '; }
            continue;
        }
        if (c === '/' && s[i + 1] === '*') {
            out[i++] = ' '; out[i++] = ' ';
            while (i < s.length && !(s[i] === '*' && s[i + 1] === '/')) {
                out[i++] = s[i] === '\n' ? '\n' : ' ';
            }
            if (i < s.length) { out[i++] = ' '; out[i++] = ' '; }
            continue;
        }
        out[i++] = c;
    }
    return out.join('');
}

function matchBrace(src, openIdx) {
    let depth = 0;
    let quote = null;
    for (let i = openIdx; i < src.length; i++) {
        const c = src[i];
        if (quote) {
            if (c === '\\') { i++; continue; }
            if (c === quote) quote = null;
            continue;
        }
        if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
        if (c === '{') depth++;
        else if (c === '}') {
            depth--;
            if (depth === 0) return i;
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

/** 递归解析一个花括号块：字面量成员 + 嵌套对象成员，产出「路径 → 字面量」。 */
function collectEnumBlock(body, prefix, map) {
    const masked = maskComments(body);
    const litRe = /([A-Za-z_$][\w$]*)\s*:\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`[^`]*`|true|false|-?\d+(?:\.\d+)?)/g;
    let m;
    while ((m = litRe.exec(masked))) {
        const val = decodeLiteral(m[2]);
        if (val !== null) map.set(prefix + '.' + m[1], val);
    }
    const nestRe = /([A-Za-z_$][\w$]*)\s*:\s*\{/g;
    while ((m = nestRe.exec(masked))) {
        const open = m.index + m[0].length - 1;
        const close = matchBrace(masked, open);
        if (close < 0) continue;
        collectEnumBlock(masked.slice(open + 1, close), prefix + '.' + m[1], map);
        nestRe.lastIndex = close + 1;
    }
    return map;
}

/** 解析若干源码中的 export const 枚举对象（含 Object.freeze 与嵌套对象）。 */
export function parseEnumLiterals(src) {
    const masked = maskComments(src);
    const map = new Map();
    const re = /(?:export\s+)?const\s+([A-Z][A-Z0-9_]*)\s*=\s*(?:Object\.freeze\(\s*)?\{/g;
    let m;
    while ((m = re.exec(masked))) {
        const open = m.index + m[0].length - 1;
        const close = matchBrace(masked, open);
        if (close < 0) continue;
        collectEnumBlock(masked.slice(open + 1, close), m[1], map);
        re.lastIndex = close + 1;
    }
    return map;
}

/** 解析单个发射文件里的 const 名 → 字面量（仅剥注释后的代码）。 */
export function parseLocalConsts(src) {
    const masked = maskComments(src);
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
 */
export function classifyConstProp({ key = '', value = null, forms = [], ctx = {} }) {
    const clean = [];
    for (const f of forms) {
        const code = maskComments(f).trim().replace(/[,;}\s]+$/, '');
        if (code && !clean.includes(code)) clean.push(code);
    }
    if (!clean.length) return { cls: 'C', proof: '发射点未定位', key };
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
    for (const mm of maskComments(enumSrc).matchAll(/([A-Z0-9_]+)\s*:\s*'([A-Za-z0-9_]+)'/g)) m.set(mm[2], mm[1]);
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
    return maskComments(fs.readFileSync(file, 'utf8')).split(/\r?\n/);
}

/** 与 triageOne 同口径的发射点 ±12 行窗口，但只取剥注释后的代码写法。 */
function collectForms(emitFiles, field, constName) {
    const forms = [];
    for (const f of emitFiles) {
        const lines = linesOf(f);
        const marks = [];
        for (let i = 0; i < lines.length; i++) if (lines[i].indexOf(constName) !== -1) marks.push(i);
        if (!marks.length) continue;
        const re = new RegExp('\\b' + field + '\\s*:\\s*([^,}\\n]+)');
        for (let i = 0; i < lines.length; i++) {
            if (!marks.some(m => Math.abs(m - i) <= 12)) continue;
            const mm = lines[i].match(re);
            if (mm) forms.push(mm[1].trim());
        }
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
    const srcCache = srcFiles.map(p => ({ p, lines: linesOf(p), locals: parseLocalConsts(fs.readFileSync(p, 'utf8')) }));
    const counts = { A1: 0, A2: 0, A3: 0, B1: 0, B2: 0, C: 0 };
    const promoted = [];
    const cKeys = [];
    let partialStatic = 0;
    let judged = 0;
    for (const [key, where] of buckets) {
        const dot = key.indexOf('.');
        if (dot < 0) continue;
        const ft = key.slice(0, dot), field = key.slice(dot + 1);
        const constName = ctx.factConsts.get(ft) || upperSnake(ft);
        const forms = [];
        const localConsts = new Map();
        for (const f of srcCache) {
            const marks = [];
            for (let i = 0; i < f.lines.length; i++) if (f.lines[i].indexOf(constName) !== -1) marks.push(i);
            if (!marks.length) continue;
            const re = new RegExp('\\b' + field + '\\s*:\\s*([^,}\\n]+)');
            for (let i = 0; i < f.lines.length; i++) {
                if (!marks.some(m => Math.abs(m - i) <= 12)) continue;
                const mm = f.lines[i].match(re);
                if (mm) forms.push(mm[1].trim());
            }
            for (const [k, v] of f.locals) localConsts.set(k, v);
        }
        const r = classifyConstProp({ key, value: values.get(key), forms, ctx: { enums: ctx.enums, localConsts } });
        if (!(r.cls in counts)) throw new Error('未知分级：' + r.cls);
        counts[r.cls]++;
        judged++;
        if (r.cls === 'A2' || r.cls === 'A3') promoted.push(r);
        if (r.cls === 'C') cKeys.push(key);
        if (r.cls === 'B2' && forms.some(f => resolveLiteral(f, { enums: ctx.enums, localConsts }).kind !== 'dynamic')) partialStatic++;
    }
    // 守恒与证据闭合（抗漂移：只校验结构性不变量，不硬编码任何绝对读数）
    const sum = Object.values(counts).reduce((a, b) => a + b, 0);
    if (sum !== judged || buckets.size !== judged) throw new Error('分桶守恒被破坏');
    for (const r of promoted) if (!r.proof || !r.proof.includes('→')) throw new Error('升级证据缺失：' + r.key);
    console.log(`=== 死字段 triage 静态常量传播取证 ${VER} ===`);
    console.log(`输入：${path.basename(triageFile)}｜候选 ${judged} 条（唯一值 ${values.size} 条）`);
    console.log(`分级：A1=${counts.A1} A2=${counts.A2} A3=${counts.A3} B1=${counts.B1} B2=${counts.B2} C=${counts.C}`);
    console.log(`★ 静态常量传播可从 B 桶升级 ${promoted.length} 条为静态可证 A2/A3：`);
    for (const r of promoted.slice(0, 20)) console.log(`  · [${r.cls}] ${r.key} — ${r.proof}`);
    if (promoted.length > 20) console.log(`  · …另 ${promoted.length - 20} 条`);
    console.log(`· B2 中「部分写法静态可证、另含动态写路径」${partialStatic} 条（不升级，供人工优先复核）`);
    console.log(`· 代码层无发射点（旧 triage 靠注释提及维持 C=0）${cKeys.length} 条：${cKeys.slice(0, 8).join(' / ')}${cKeys.length > 8 ? ' …' : ''}`);
    console.log('✅ 分桶守恒 + 升级证据闭合（不进 --enforce、不改既有 triageOne 判据）');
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
    ];
    let fail = 0;
    for (const c of cases) {
        const r = classifyConstProp(c.arg);
        if (r.cls !== c.want) {
            console.log(`  ✗ ${c.name}：期望 ${c.want}，实得 ${r.cls}（${r.proof}）`);
            fail++;
        }
    }
    // 抽取器自身也要有牙：枚举表/局部 const 抽取不得被注释骗过
    if (enums.size < 6) { console.log('  ✗ 枚举抽取失明（嵌套枚举未解析）'); fail++; }
    if (localConsts.get('OP') !== 'mul' || localConsts.has('add')) { console.log('  ✗ 局部 const 抽取被注释污染'); fail++; }
    if (maskComments("const x = '/* not comment */'; // real").includes('not comment') === false) {
        console.log('  ✗ 剥注释误伤字符串字面量'); fail++;
    }
    console.log(`=== 死字段静态常量传播判据自检 ${VER} ===`);
    console.log(`合成样本 ${cases.length} 条：正向 ${cases.filter(c => c.want.startsWith('A') || c.want === 'C').length} / 反向 ${cases.filter(c => c.want.startsWith('B')).length}；抽取器反例 3 路`);
    if (fail) {
        console.log(`❌ 常量传播判据自检失败 ${fail} 项`);
        return 1;
    }
    console.log(`✅ 死字段静态常量传播判据自检通过（${cases.length} 条：正向零误报 / 反向全咬住 / 抽取器 3 路有牙）`);
    return 0;
}

const isMain = typeof process !== 'undefined' && process.argv[1]
    && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
    const args = process.argv.slice(2);
    if (args[0] === '--report') process.exit(runReport(args[1], ROOT, args[2]));
    else process.exit(selfCheck());
}
