export const VER = 'tests/registration-check.mjs V1.14.0';
import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';
import { maskLexical } from './_lib/js-lex-mask.mjs';
import { parseRuleModuleTable } from './_lib/rule-module-table.js';
const read = (rel) => readFile(new URL(rel, import.meta.url), 'utf8');
export function checkSixsectsStructure(entryCode, compSources) {
    const problems = [];
    const compNames = Object.keys(compSources);
    if (!entryCode || !entryCode.trim()) { problems.push('零触发守卫：入口源码为空'); return problems; }
    if (compNames.length === 0) { problems.push('零触发守卫：组件文件数为 0（目录扫描失效？）'); return problems; }
    const imports = new Map(); // 组件文件名 -> [{ remote, local }]
    const NAMED_IMPORT_RE = /import\s*\{([^}]*)\}\s*from\s*'\.\/(3\d{2}-elite-sixsects-[^']+)'/g;
    const SIDE_IMPORT_RE = /import\s*'\.\/(3\d{2}-elite-sixsects-[^']+)'\s*;/g;
    const addImports = (code) => {
        for (const im of code.matchAll(NAMED_IMPORT_RE)) {
            const list = [];
            for (const part of im[1].split(',')) {
                const mm = part.trim().match(/^(\w+)(?:\s+as\s+(\w+))?$/);
                if (mm) list.push({ remote: mm[1], local: mm[2] || mm[1] });
            }
            if (!imports.has(im[2])) imports.set(im[2], []);
            imports.get(im[2]).push(...list);
        }
        for (const im of code.matchAll(SIDE_IMPORT_RE)) {
            if (!imports.has(im[1])) imports.set(im[1], []);
        }
    };
    addImports(entryCode);
    const expanded = new Set();
    let grew = true;
    while (grew) {
        grew = false;
        for (const f of [...imports.keys()]) {
            if (expanded.has(f)) continue;
            expanded.add(f);
            const src = compSources[f];
            if (!src) continue;
            const before = imports.size;
            addImports(src);
            if (imports.size !== before) grew = true;
        }
    }
    if (imports.size === 0) problems.push('零触发守卫：入口未解析出任何组件 import（解析失配？）');
    for (const f of compNames) {
        if (!imports.has(f)) problems.push(`(a) 死文件：${f} 存在但入口未 import（组件没挂上注册链）`);
    }
    for (const f of imports.keys()) {
        if (!compSources[f]) problems.push(`(b) import 断裂：入口 import 的 ./${f} 不存在`);
    }
    for (const [f, code] of Object.entries(compSources)) {
        const exported = new Set();
        for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class)\s+(\w+)/g)) exported.add(m[1]);
        for (const m of code.matchAll(/export\s*\{([^}]*)\}/g)) {
            for (const p of m[1].split(',')) { const mm = p.trim().match(/^(\w+)/); if (mm) exported.add(mm[1]); }
        }
        if (exported.size === 0) { problems.push(`零触发守卫：${f} 未解析出任何导出（解析失配？）`); continue; }
        const remoteNames = new Set((imports.get(f) || []).map(x => x.remote));
        const selfRegisters = /(?<![\w$.])register(?:MechanicHandler|Elite|LinkPartners|AbilityCard)\s*\(/.test(code);
        for (const name of exported) {
            if (name === 'VER') continue; // 版本元数据不算组件逻辑
            if (selfRegisters) continue;  // 自注册组件：导出面不由入口引用决定
            if (!remoteNames.has(name)) problems.push(`(c) 死导出：${f} 的 export ${name} 未被入口引用（导出了没人用 = 逻辑没执行）`);
        }
        for (const { remote } of (imports.get(f) || [])) {
            if (!exported.has(remote)) problems.push(`(e) 漏导出：入口 import 的 ${remote} 在 ${f} 中无 export（浏览器加载即报错）`);
        }
    }
    const boundLocals = new Set();
    for (const im of entryCode.matchAll(/import\s*\{([^}]*)\}\s*from\s*'[^']+'/g)) {
        for (const part of im[1].split(',')) {
            const mm = part.trim().match(/^(\w+)(?:\s+as\s+(\w+))?$/);
            if (mm) boundLocals.add(mm[2] || mm[1]);
        }
    }
    const body = entryCode.replace(/import\s*\{[^}]*\}\s*from\s*'[^']+'\s*;?/g, '');
    for (const api of ['registerElite', 'registerMechanicHandler', 'registerLinkPartners']) {
        if (new RegExp('(?<![\\w$.])' + api + '\\s*\\(').test(body) && !boundLocals.has(api)) {
            problems.push(`(d) 漏 import：入口正文使用了 ${api}(...)，但 import 列表里没有它`);
        }
    }
    return problems;
}
function lexForRegDecl(src) {
    const clean = stripComments(String(src || ''));
    return { clean, masked: maskLexical(clean) };
}
function readDeclPair(clean, masked, declRe, openCh, closeCh) {
    const m = declRe.exec(masked);
    if (!m) return null;
    const open = masked.indexOf(openCh, m.index + m[0].length - 1);
    if (open < 0) return null;
    let depth = 0;
    for (let i = open; i < masked.length; i++) {
        if (masked[i] === openCh) depth++;
        else if (masked[i] === closeCh && --depth === 0) {
            return { cleanBlock: clean.slice(open + 1, i), maskedBlock: masked.slice(open + 1, i) };
        }
    }
    return null;
}
function readDeclBlock(clean, masked, declRe, openCh, closeCh) {
    const pair = readDeclPair(clean, masked, declRe, openCh, closeCh);
    return pair ? pair.cleanBlock : null;
}
function findStrProp(clean, start, end, key, accept = () => true) {
    let i = start;
    while (i < end) {
        const c = clean[i];
        if (c === "'" || c === '"' || c === '`') {
            if (c === '`') {
                i++;
                while (i < end && clean[i] !== '`') { if (clean[i] === '\\') i++; i++; }
                i++; continue;
            }
            const lit = readQuotedAt(clean, i);
            if (!lit || lit.end > end) break;
            const colon = skipWsAt(clean, lit.end);
            if (clean[colon] === ':') {
                if (lit.value === key) {
                    const val = readQuotedAt(clean, skipWsAt(clean, colon + 1));
                    if (val && val.end <= end && accept(val.value)) return val.value;
                }
                i = colon + 1; continue;
            }
            i = lit.end; continue;
        }
        if (/[A-Za-z_$]/.test(c)) {
            let j = i + 1;
            while (j < end && /[\w$]/.test(clean[j])) j++;
            const colon = skipWsAt(clean, j);
            if (clean[colon] === ':') {
                if (clean.slice(i, j) === key) {
                    const val = readQuotedAt(clean, skipWsAt(clean, colon + 1));
                    if (val && val.end <= end && accept(val.value)) return val.value;
                }
                i = colon + 1; continue;
            }
            i = j; continue;
        }
        i++;
    }
    return null;
}
function readStrProp(clean, start, end, key) {
    return findStrProp(clean, start, end, key);
}
function skipWsAt(src, i) {
    while (i < src.length && /\s/.test(src[i])) i++;
    return i;
}
function readQuotedAt(src, i) {
    const q = src[i];
    if (q !== "'" && q !== '"') return null;
    let out = '', j = i + 1;
    while (j < src.length) {
        const c = src[j];
        if (c === '\\') { out += src[j + 1] || ''; j += 2; continue; }
        if (c === q) return { value: out, end: j + 1 };
        if (c === '\n') return null;
        out += c; j++;
    }
    return null;
}
function findChineseNameProp(clean, _masked, start, end) {
    return findStrProp(clean, start, end, 'name', v => /[\u4e00-\u9fff]/.test(v));
}
export function parseRuleExports(code) {
    const { clean, masked } = lexForRegDecl(code);
    const out = [];
    const re = /\bexport\s+(?:const|let|var)\s+(rule\d+)\s*=\s*\{/g;
    let m;
    while ((m = re.exec(masked))) {
        const open = m.index + m[0].length - 1;
        let depth = 0, close = -1;
        for (let i = open; i < masked.length; i++) {
            if (masked[i] === '{') depth++;
            else if (masked[i] === '}' && --depth === 0) { close = i; break; }
        }
        if (close < 0) continue;
        out.push({ export: m[1], name: findChineseNameProp(clean, masked, open + 1, close) });
        re.lastIndex = close + 1;
    }
    return out;
}
export function parseRuleModuleRows(src) {
    const parsed = parseRuleModuleTable(src);
    const rows = [];
    for (const r of parsed.rows) {
        if (!r.from.startsWith('./health-rules/')) continue;
        rows.push({
            local: r.local,
            from: r.from.slice('./health-rules/'.length),
            export: r.export,
        });
    }
    return { found: parsed.found, rows };
}
export function parseAllRulesRefs(src) {
    const { clean, masked } = lexForRegDecl(src);
    const block = readDeclBlock(clean, masked, /const\s+allRules\s*=/, '[', ']');
    if (block === null) return [];
    const withoutB = block.replace(/B\(\s*'[\w$]+'\s*\)/g, ' ');
    const idents = [...withoutB.matchAll(/\b(rule\d+|deathRights184|multiAttack188)\b/g)].map(x => x[0]);
    const viaB = [...block.matchAll(/B\(\s*'([\w$]+)'\s*\)/g)].map(x => x[1]);
    return idents.concat(viaB);
}
export function parseScanFilesPaths(src) {
    const { clean, masked } = lexForRegDecl(src);
    const block = readDeclBlock(clean, masked, /export\s+const\s+SCAN_FILES\s*=/, '[', ']');
    const paths = new Set();
    if (block === null) return paths;
    for (const mm of block.matchAll(/['"]([^'"]+)['"]/g)) paths.add(mm[1]);
    return paths;
}
export function selfCheckScanFilesParse() {
    const good = "export const SCAN_FILES = [\n    './health-rules/9001-a.js',\n    \"./health-rules/9002-b.js\"\n];";
    const ok = parseScanFilesPaths(good);
    if (!ok.has('./health-rules/9001-a.js') || !ok.has('./health-rules/9002-b.js') || ok.size !== 2) {
        throw new Error('SCAN_FILES 正样本解析异常: ' + JSON.stringify([...ok]));
    }
    const blockSample = "/* export const SCAN_FILES = ['./health-rules/9003-fake.js']; */\n"
        + "export const SCAN_FILES = ['./health-rules/9001-a.js'];";
    const r1 = parseScanFilesPaths(blockSample);
    if (r1.has('./health-rules/9003-fake.js') || r1.size !== 1 || !r1.has('./health-rules/9001-a.js')) {
        throw new Error('SCAN_FILES 块注释反例未拒: ' + JSON.stringify([...r1]));
    }
    const subSample = "// './health-rules/9004-line-comment.js'\n"
        + "export const SCAN_FILES = ['./health-rules/9001-a.js.bak'];\n";
    const r2 = parseScanFilesPaths(subSample);
    if (r2.has('./health-rules/9001-a.js') || r2.has('./health-rules/9004-line-comment.js') || !r2.has('./health-rules/9001-a.js.bak')) {
        throw new Error('SCAN_FILES 子串/行注释反例未拒: ' + JSON.stringify([...r2]));
    }
    const pseudoSample = "const note = \"export const SCAN_FILES = ['./health-rules/9197-fake.js'];\";\n"
        + "const tpl = `export const SCAN_FILES = ['./health-rules/9198-fake.js'];`;\n"
        + "export const SCAN_FILES = ['./health-rules/9001-a.js'];\n";
    const r3 = parseScanFilesPaths(pseudoSample);
    if (r3.size !== 1 || !r3.has('./health-rules/9001-a.js') || r3.has('./health-rules/9197-fake.js') || r3.has('./health-rules/9198-fake.js')) {
        throw new Error('SCAN_FILES 字符串伪声明反例未拒: ' + JSON.stringify([...r3]));
    }
    console.log('SCAN_FILES 精确解析自证: 1 正样本 PASS，块注释/行注释/子串/字符串伪声明 4 类反例全拒');
    return true;
}
function extractTopLevelObjectKeys(clean, masked, start = 0, end = masked.length) {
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
export function parseRuleMetaKeys(src) {
    const { clean, masked } = lexForRegDecl(src);
    const pair = readDeclPair(clean, masked, /export\s+const\s+RULE_META\s*=/, '{', '}');
    if (pair === null) return new Set();
    return extractTopLevelObjectKeys(pair.cleanBlock, pair.maskedBlock);
}
export function selfCheckRuleCommentParse() {
    const fakeFrom = './' + 'health-rules/9197-fake.js';
    const good = [
        "const RULE_MODULES = [",
        "    { local: 'rule900', from: '" + fakeFrom + "', export: 'rule900' },",
        "];",
        "const allRules = [B('rule900')];",
        "export const RULE_META = {",
        "    '示例规则(回归)': { tag: 'x' },",
        "    '含/*非注释*/(回归)': { tag: 'x' },",
        "};",
    ].join('\n');
    const goodRows = parseRuleModuleRows(good);
    const goodRefs = parseAllRulesRefs(good);
    const goodKeys = parseRuleMetaKeys(good);
    if (!goodRows.found || goodRows.rows.length !== 1 || goodRows.rows[0].local !== 'rule900'
        || goodRows.rows[0].from !== '9197-fake.js' || goodRows.rows[0].export !== 'rule900') {
        throw new Error('规则登记解析正样本 RULE_MODULES 异常: ' + JSON.stringify(goodRows));
    }
    if (goodRefs.length !== 1 || goodRefs[0] !== 'rule900') {
        throw new Error('规则登记解析正样本 allRules 异常: ' + JSON.stringify(goodRefs));
    }
    if (goodKeys.size !== 2 || !goodKeys.has('示例规则(回归)') || !goodKeys.has('含/*非注释*/(回归)')) {
        throw new Error('规则登记解析正样本 RULE_META/字符串保留异常: ' + JSON.stringify([...goodKeys]));
    }
    const trap = [
        "/*",
        "const RULE_MODULES = [",
        "    { local: 'ruleFake', from: '" + fakeFrom + "', export: 'ruleFake' },",
        "];",
        "const allRules = [B('ruleFake')];",
        "export const RULE_META = {",
        "    '假规则(回归)': { tag: 'x' },",
        "};",
        "*/",
        "// const RULE_MODULES = [{ local: 'ruleLine', from: '" + fakeFrom + "', export: 'ruleLine' }];",
        "// const allRules = [B('ruleLine')];",
        "const RULE_MODULES = [",
        "    { local: 'rule900', from: '" + fakeFrom + "', export: 'rule900' },",
        "];",
        "const allRules = [B('rule900')];",
        "export const RULE_META = {",
        "    '示例规则(回归)': { tag: 'x' },",
        "};",
    ].join('\n');
    const trapRows = parseRuleModuleRows(trap);
    const trapRefs = parseAllRulesRefs(trap);
    const trapKeys = parseRuleMetaKeys(trap);
    if (trapRows.rows.length !== 1 || trapRows.rows[0].local !== 'rule900'
        || trapRows.rows.some(r => r.local === 'ruleFake' || r.local === 'ruleLine')) {
        throw new Error('块/行注释假冒 RULE_MODULES 反例未拒: ' + JSON.stringify(trapRows));
    }
    if (trapRefs.length !== 1 || trapRefs[0] !== 'rule900'
        || trapRefs.includes('ruleFake') || trapRefs.includes('ruleLine')) {
        throw new Error('块/行注释假冒 allRules 反例未拒: ' + JSON.stringify(trapRefs));
    }
    if (trapKeys.size !== 1 || !trapKeys.has('示例规则(回归)') || trapKeys.has('假规则(回归)')) {
        throw new Error('块注释假冒 RULE_META 反例未拒: ' + JSON.stringify([...trapKeys]));
    }
    const pseudoTrap = [
        "const note = `const RULE_MODULES = [",
        "    { local: 'ruleFake', from: '" + fakeFrom + "', export: 'ruleFake' },",
        "];",
        "const allRules = [B('ruleFake')];",
        "export const RULE_META = {",
        "    '假规则(回归)': { tag: 'x' },",
        "};`;",
        "const RULE_MODULES = [",
        "    { local: 'rule900', from: '" + fakeFrom + "', export: 'rule900' },",
        "];",
        "const allRules = [B('rule900')];",
        "export const RULE_META = {",
        "    '示例规则(回归)': { tag: 'x' },",
        "};",
    ].join('\n');
    const pseudoRows = parseRuleModuleRows(pseudoTrap);
    const pseudoRefs = parseAllRulesRefs(pseudoTrap);
    const pseudoKeys = parseRuleMetaKeys(pseudoTrap);
    if (!pseudoRows.found || pseudoRows.rows.length !== 1 || pseudoRows.rows[0].local !== 'rule900'
        || pseudoRows.rows.some(r => r.local === 'ruleFake')) {
        throw new Error('字符串伪 RULE_MODULES 反例未拒: ' + JSON.stringify(pseudoRows));
    }
    if (pseudoRefs.length !== 1 || pseudoRefs[0] !== 'rule900' || pseudoRefs.includes('ruleFake')) {
        throw new Error('字符串伪 allRules 反例未拒: ' + JSON.stringify(pseudoRefs));
    }
    if (pseudoKeys.size !== 1 || !pseudoKeys.has('示例规则(回归)') || pseudoKeys.has('假规则(回归)')) {
        throw new Error('字符串伪 RULE_META 反例未拒: ' + JSON.stringify([...pseudoKeys]));
    }
    console.log('规则登记解析自证: 1 正样本 PASS（字符串内注释符保留），块/行注释/字符串伪声明 6 类反例全拒');
    return true;
}
export function checkRuleExportReconcile({ ruleFiles, ruleCodes, monitorSrc, recipesSrc }) {
    const { rows } = parseRuleModuleRows(monitorSrc);
    const used = new Set(parseAllRulesRefs(monitorSrc));
    const metaKeys = parseRuleMetaKeys(recipesSrc);
    const miss121 = [], missArray = [], miss124 = [], noName = [], noExports = [];
    let exportCount = 0;
    for (const f of ruleFiles) {
        if (/-guard\.js$/.test(f)) continue;
        const exps = parseRuleExports(ruleCodes[f] || '');
        if (!exps.length) { noExports.push(f); continue; }
        for (const ex of exps) {
            exportCount++;
            const matches = rows.filter(r => r.from === f && r.export === ex.export);
            if (!matches.length) {
                miss121.push(`${f}#${ex.export}（121 RULE_MODULES 未登记该导出）`);
            } else if (!matches.some(r => used.has(r.local))) {
                missArray.push(`${f}#${ex.export}（121 allRules 未引用 local ${matches.map(r => r.local).join('/')}）`);
            }
            if (!ex.name) noName.push(`${f}#${ex.export}（对象内取不到中文 name）`);
            else if (!metaKeys.has(ex.name)) miss124.push(`${f}#${ex.export}（规则名「${ex.name}」未在 124 登记）`);
        }
    }
    return { miss121, missArray, miss124, noName, noExports, exportCount };
}
export function selfCheckRuleExportReconcile() {
    const demoCode = "export const rule900 = {\n    group: 'x', name: '示例规则一(回归)', test() { return 'skip'; }\n};\n"
        + "export const rule901 = {\n    group: 'x', name: '示例规则二(回归)', test() { return 'skip'; }\n};";
    const demoFrom = './' + 'health-rules/9198-demo.js';
    const base = {
        ruleFiles: ['9198-demo.js'],
        ruleCodes: { '9198-demo.js': demoCode },
        monitorSrc: "const RULE_MODULES = [\n"
            + "    { local: 'rule900', from: '" + demoFrom + "', export: 'rule900' },\n"
            + "    { local: 'rule901', from: '" + demoFrom + "', export: 'rule901' },\n"
            + "];\nconst allRules = [B('rule900'), B('rule901')];",
        recipesSrc: "export const RULE_META = {\n    '示例规则一(回归)': { tag: 'x' },\n    '示例规则二(回归)': { tag: 'x' },\n};",
    };
    const ok = checkRuleExportReconcile(base);
    const okBad = ok.miss121.length || ok.missArray.length || ok.miss124.length || ok.noName.length || ok.noExports.length;
    if (okBad || ok.exportCount !== 2) throw new Error('逐导出正样本异常: ' + JSON.stringify(ok));
    const pseudoCode = "const note = `export const rule999 = {\n    name: '伪规则(回归)',\n};`;\n" + demoCode;
    const pseudoExps = parseRuleExports(pseudoCode);
    if (pseudoExps.length !== 2 || pseudoExps.some(x => x.export === 'rule999' || x.name === '伪规则(回归)')
        || pseudoExps[0].name !== '示例规则一(回归)' || pseudoExps[1].name !== '示例规则二(回归)') {
        throw new Error('字符串伪 rule 导出未拒或真导出解析异常: ' + JSON.stringify(pseudoExps));
    }
    const bad = [
        ['漏 121 次级导出', { monitorSrc: base.monitorSrc.replace(/[^\n]*export: 'rule901'[^\n]*\n/, '') }, 'miss121', 'rule901'],
        ['121 次级导出未进 allRules', { monitorSrc: base.monitorSrc.replace(", B('rule901')", '') }, 'missArray', 'rule901'],
        ['漏 124 次级导出规则名', { recipesSrc: "export const RULE_META = {\n    '示例规则一(回归)': { tag: 'x' },\n    '占位(回归)': { tag: 'x' },\n};" }, 'miss124', '示例规则二(回归)'],
    ];
    for (const [label, patch, kind, token] of bad) {
        const r = checkRuleExportReconcile({ ...base, ...patch });
        if (!r[kind].some(x => x.includes(token))) throw new Error(`逐导出反例未红（${label}）: ` + JSON.stringify(r));
    }
    console.log(`逐导出规则自证: 1 正样本 PASS（多导出 2 规则），${bad.length} 反例全红`);
    return true;
}
export function selfCheckRuleDoubleQuotes() {
    const from = './' + 'health-rules/9198-demo.js';
    const dq = 'const RULE_MODULES = [\n'
        + '  { "local": "rule900",\t"from": "' + from + '",\n    "export" : "rule900" },\n'
        + "  { local: 'rule901', from: '" + from + "', export: 'rule901' }\n];";
    const r = parseRuleModuleRows(dq);
    if (!r.found || r.rows.length !== 2) throw new Error('双引号/Tab 正样本解析异常: ' + JSON.stringify(r));
    if (r.rows[0].local !== 'rule900' || r.rows[0].from !== '9198-demo.js' || r.rows[0].export !== 'rule900'
        || r.rows[1].local !== 'rule901') {
        throw new Error('双引号行字段取值异常: ' + JSON.stringify(r.rows));
    }
    const ruleCode = 'export const rule900 = {\n\t"group": "x",\n  "name" : "示例规则一(回归)",\n};\n'
        + "export const rule901 = { group: 'x', name: '示例规则二(回归)' };";
    const exps = parseRuleExports(ruleCode);
    if (exps.length !== 2 || exps[0].name !== '示例规则一(回归)' || exps[1].name !== '示例规则二(回归)') {
        throw new Error('双引号规则 name 正样本异常: ' + JSON.stringify(exps));
    }
    const pseudoRows = 'const RULE_MODULES = [\n'
        + '  "{\\"local\\": \\"rule999\\", \\"from\\": \\"' + from + '\\", \\"export\\": \\"rule999\\"}",\n'
        + '  { local: "rule900", from: "' + from + '", export: "rule900" }\n];';
    const pr = parseRuleModuleRows(pseudoRows);
    if (pr.rows.length !== 1 || pr.rows[0].local !== 'rule900') {
        throw new Error('字符串伪行字段未拒: ' + JSON.stringify(pr.rows));
    }
    const pseudoName = 'const note = `export const rule999 = { "name": "伪规则(回归)" };`;\n' + ruleCode;
    const pexps = parseRuleExports(pseudoName);
    if (pexps.length !== 2 || pexps.some(x => x.export === 'rule999' || x.name === '伪规则(回归)')) {
        throw new Error('字符串伪 name 未拒: ' + JSON.stringify(pexps));
    }
    console.log('双引号字段自证: 2 正样本（双引号/Tab/任意空白 + 混合引号）PASS，2 反例（字符串伪行字段/伪 name）全拒');
    return true;
}
export function selfCheckRuleMetaKeys() {
    const good = [
        'export const RULE_META = {',
        "\t'示例规则一(回归)': { tag: 'x', nested: { fakeKey: 1 } },",
        '  "示例规则二(回归)": { tag: "y" },',
        '        ruleKeyBare: { tag: \'z\' },',
        "",
        '    `模板里的伪键: 1`: { tag: 0 },',
        '};',
    ].join('\n');
    const ok = parseRuleMetaKeys(good);
    if (ok.size !== 4 || !ok.has('示例规则一(回归)') || !ok.has('示例规则二(回归)')
        || !ok.has('ruleKeyBare') || !ok.has('模板里的伪键: 1')
        || ok.has('fakeKey') || ok.has('tag')) {
        throw new Error('RULE_META 顶层键正样本解析异常: ' + JSON.stringify([...ok]));
    }
    const bad = [
        '/* export const RULE_META = { "块注释伪键(回归)": { tag: 1 } }; */',
        'const note = "export const RULE_META = { 字符串伪键(回归): { tag: 1 } };";',
        'const re = /["\']伪键(回归)["\']\\s*:/;',
        'export const RULE_META = {',
        "    '真规则(回归)': { tag: 'x', note: '前缀 伪字段(回归): 1' },",
        '    // 行注释伪键(回归): { tag: 1 },',
        '    123: { tag: 1 },',
        '};',
    ].join('\n');
    const r = parseRuleMetaKeys(bad);
    if (r.size !== 1 || !r.has('真规则(回归)')) {
        throw new Error('RULE_META 伪键/嵌套键/坏键反例未拒: ' + JSON.stringify([...r]));
    }
    console.log('RULE_META 顶层键自证: 1 正样本（2/4 空格/Tab/单双引号/裸键/尾逗号）PASS，块注释/字符串/正则/行注释/嵌套键/坏键 6 类反例全拒');
    return true;
}
export function selfCheckFormatInvariance() {
    const from = './' + 'health-rules/9198-demo.js';
    const groups = [
        {
            label: '121 RULE_MODULES',
            parse: (s) => JSON.stringify(parseRuleModuleRows(s).rows),
            variants: [
                `const RULE_MODULES = [\n    { local: 'rule900', from: '${from}', export: 'rule900' },\n    { local: 'rule901', from: '${from}', export: 'rule901' },\n];`,
                `const RULE_MODULES = [\n  { "local": "rule900",\t"from": "${from}",\n    "export" : "rule900" },\n  { 'local': 'rule901', 'from': '${from}', 'export': 'rule901' },\n];`,
                `const RULE_MODULES = [\n\t// 真登记行\n\t{ local: 'rule900', from: '${from}', export: 'rule900' },\n\t/* 真登记行 */ { local: 'rule901', from: '${from}', export: 'rule901' },\n];`,
                `const RULE_MODULES = [ { local : "rule900" , from : '${from}' , export : "rule900" }, { local:'rule901', from:"${from}", export:'rule901' } ]`,
            ],
            pseudo: `const note = "const RULE_MODULES = [{ local: 'rule999', from: '${from}', export: 'rule999' }];";\n`,
        },
        {
            label: '121 allRules',
            parse: (s) => JSON.stringify(parseAllRulesRefs(s)),
            variants: [
                "const allRules = [B('rule900'), B('rule901')];",
                'const allRules = [\n  B("rule900"),\n  B( \'rule901\' ),\n];',
                "const allRules = [\n\tB('rule900'), // 真引用\n\t/* 真引用 */ B('rule901'),\n];",
                "const allRules = [B('rule900'), B('rule901'),]",
            ],
            pseudo: "const note = `const allRules = [B('rule999')];`;\n",
        },
        {
            label: '124 RULE_META',
            parse: (s) => JSON.stringify([...parseRuleMetaKeys(s)].sort()),
            variants: [
                "export const RULE_META = {\n    '示例规则一(回归)': { tag: 'x' },\n    '示例规则二(回归)': { tag: 'y' },\n};",
                'export const RULE_META = {\n  "示例规则一(回归)": { tag: "x" },\n  "示例规则二(回归)": { tag: "y" },\n};',
                "export const RULE_META = {\n\t'示例规则一(回归)': { tag: 'x' }, // 尾注\n\t/* 真键 */ \"示例规则二(回归)\" : { tag: 'y' },\n};",
                "export const RULE_META = { '示例规则一(回归)': { tag: 1 }, \"示例规则二(回归)\": { tag: 2 } }",
            ],
            pseudo: "const note = 'export const RULE_META = { 伪规则(回归): { tag: 1 } };';\n",
        },
        {
            label: '123 SCAN_FILES',
            parse: (s) => JSON.stringify([...parseScanFilesPaths(s)].sort()),
            variants: [
                "export const SCAN_FILES = [\n    './health-rules/9001-a.js',\n    './health-rules/9002-b.js',\n];",
                'export const SCAN_FILES = [\n  "./health-rules/9001-a.js",\n  "./health-rules/9002-b.js",\n];',
                "export const SCAN_FILES = [\n\t'./health-rules/9001-a.js', // 真路径\n\t/* 真路径 */ './health-rules/9002-b.js',\n];",
                "export const SCAN_FILES = ['./health-rules/9001-a.js', \"./health-rules/9002-b.js\",]",
            ],
            pseudo: "const note = \"export const SCAN_FILES = ['./health-rules/9199-fake.js'];\";\n",
        },
        {
            label: '规则文件 name 导出',
            parse: (s) => JSON.stringify(parseRuleExports(s)),
            variants: [
                "export const rule900 = {\n    group: 'x', name: '示例规则一(回归)', test() { return 'skip'; }\n};\nexport const rule901 = {\n    group: 'x', name: '示例规则二(回归)', test() { return 'skip'; }\n};",
                'export const rule900 = {\n  "group": "x",\n  "name" : "示例规则一(回归)",\n  test() { return "skip"; }\n};\nexport const rule901 = {\n  "group": "x",\n  "name" : "示例规则二(回归)",\n  test() { return "skip"; }\n};',
                "export const rule900 = { group: 'x', /* 真名 */ name: '示例规则一(回归)' };\nexport const rule901 = { group: 'x', name: '示例规则二(回归)' };",
            ],
            pseudo: 'const note = `export const rule999 = { "name": "伪规则(回归)" };`;\n',
        },
    ];
    let assertions = 0;
    for (const g of groups) {
        const want = g.parse(g.variants[0]);
        if (want === '[]' || want === '{}') throw new Error(`格式不变性基准空跑（${g.label}）`);
        for (let i = 1; i < g.variants.length; i++) {
            assertions++;
            const got = g.parse(g.variants[i]);
            if (got !== want) throw new Error(`格式不变性失败（${g.label} 变体 ${i}）：期望 ${want}，实得 ${got}`);
        }
        assertions++;
        const withPseudo = g.parse(g.pseudo + g.variants[1]);
        if (withPseudo !== want) throw new Error(`格式不变性伪声明污染（${g.label}）：期望 ${want}，实得 ${withPseudo}`);
    }
    console.log(`登记解析格式不变性对拍: ${groups.length} 组 / ${assertions} 路 PASS（语义等价写法同结果，字符串伪声明零影响）`);
    return true;
}
async function main() {
    selfCheckRuleExportReconcile();
    selfCheckRuleDoubleQuotes();
    selfCheckRuleMetaKeys();
    selfCheckFormatInvariance();
    selfCheckRuleCommentParse();
    selfCheckScanFilesParse();
    const all = await readdir(new URL('./health-rules/', import.meta.url));
    const ruleFiles = all.filter(f => f.endsWith('.js')).sort();
    const ruleCodes = {};
    for (const f of ruleFiles) ruleCodes[f] = await read('./health-rules/' + f);
    const stripLineComments = (s) => s.replace(/^\s*\/\/.*$/gm, m => ' '.repeat(m.length));
    const t121 = stripLineComments(await read('./9002health-monitor.js'));
    const t123 = stripLineComments(await read('./9004static-scan.js'));
    const t124 = stripLineComments(await read('./9005rule-recipes.js'));
    const t106 = await read('../tools/8007-ai-pack-config.js');
    const scanPaths = parseScanFilesPaths(t123);
    const exportRecon = checkRuleExportReconcile({ ruleFiles, ruleCodes, monitorSrc: t121, recipesSrc: t124 });
    const miss121 = exportRecon.miss121, missArray = exportRecon.missArray, miss124 = exportRecon.miss124;
    const noName = exportRecon.noName, noExports = exportRecon.noExports;
    const miss123 = [], miss106 = [];
    const isStaticGuard = (f) => /-guard\.js$/.test(f);
    for (const f of ruleFiles) {
        if (!scanPaths.has('./health-rules/' + f)) miss123.push(f);
        if (isStaticGuard(f)) continue;
        if (!t106.includes('health-rules/' + f)) miss106.push(f);
    }
    const entries = [...t106.matchAll(/'([^']*tests\/[^']+)'/g)].map(m => m[1]);
    const seen = new Set(), dup106 = [];
    for (const e of entries) {
        if (seen.has(e)) dup106.push(e);
        seen.add(e);
    }
    const runners = [
        'tests/9001test-runner.html', 'tests/9021-baseline.js', 'tests/baselines/baseline-v1.json',
        'tests/rules-replay.mjs', 'tests/smoke-headless.mjs', 'tests/registration-check.mjs',
        'tests/coverage-report.mjs'
    ];
    const missRunner = runners.filter(r => !t106.includes(r));
    const imported = [];
    for (const im of t121.matchAll(/import\s*\{([^}]*)\}\s*from\s*'\.\/health-rules\//g)) {
        for (const part of im[1].split(',')) {
            const mm = part.match(/(rule\d+)(?:\s+as\s+(rule\d+))?/);
            if (mm) imported.push(mm[2] || mm[1]); // 有别名取本地绑定名，否则取原名
        }
    }
    const tableLocals = parseRuleModuleRows(t121).rows.map(r => r.local);
    const importedUnion = [...new Set(imported.concat(tableLocals))];
    const inArray = parseAllRulesRefs(t121);
    const inArrayUniq = [...new Set(inArray)];
    const dangling = importedUnion.filter(r => !inArrayUniq.includes(r));   // import 了但不执行
    const orphan = inArrayUniq.filter(r => !importedUnion.includes(r));     // 执行了但没 import（会崩）
    const dupArray = inArray.filter((r, i) => inArray.indexOf(r) !== i);
    const modDir = new URL('../modules/', import.meta.url);
    const modFiles = (await readdir(modDir)).filter(f => /^3\d{2}-elite-sixsects-.+\.js$/.test(f)).sort();
    const compSources = {};
    for (const f of modFiles) compSources[f] = stripLineComments(await readFile(new URL(f, modDir), 'utf8'));
    const entry26 = stripLineComments(await read('../modules/308-elite-sixsects.js')) + '\n' + stripLineComments(await read('../modules/301-reg-mechanics.js'));
    const sixProblems = checkSixsectsStructure(entry26, compSources);
    const hard = [];
    if (miss121.length) hard.push(['9002health-monitor.js RULE_MODULES 未登记规则导出', miss121]);
    if (missArray.length) hard.push(['121 RULE_MODULES 已登记但 allRules 未引用', missArray]);
    if (dangling.length) hard.push(['121 内 import 了但未进 allRules 数组（浏览器侧从不执行）', dangling]);
    if (orphan.length) hard.push(['allRules 数组引用了未 import 的规则（运行时必报未定义）', orphan]);
    if (dupArray.length) hard.push(['allRules 数组内同一规则被登记多次', [...new Set(dupArray)]]);
    if (miss123.length) hard.push(['9004static-scan.js SCAN_FILES 未登记', miss123]);
    if (miss124.length) hard.push(['9005rule-recipes.js RULE_META 未登记', miss124]);
    if (noName.length) hard.push(['规则文件取不到中文 name（无法核 124）', noName]);
    if (noExports.length) hard.push(['规则文件未解析出 ruleNNN 导出（解析失配？）', noExports]);
    if (sixProblems.length) hard.push(['modules/301 拆分结构对账失败（死文件/断裂/死导出/漏 import/漏导出）', sixProblems]);
    console.log(`登记一致性：health-rules ${ruleFiles.length} 个文件 / 规则导出 ${exportRecon.exportCount} 条 · 打包清单含 tests 条目 ${entries.length} 条 · modules/301 入口 + ${modFiles.length} 个组件文件`);
    if (hard.length) {
        console.log(`\n[硬失败] tests/ 侧登记缺失（体检侧自修，共 ${hard.length} 类）：`);
        for (const [why, list] of hard) {
            console.log('  ✗ ' + why + '（' + list.length + '）');
            for (const x of list) console.log('      - ' + x);
        }
    } else {
        console.log(`✅ 121 / 123 / 124 三处登记齐全（逐 ruleNNN 导出核对 ${exportRecon.exportCount} 条 + 121 内 import↔allRules 数组一致：${inArray.length} 条规则进执行数组）· modules/301 拆分结构一致（入口 + ${modFiles.length} 组件，死文件/断裂/死导出/漏 import/漏导出 均无）`);
    }
    const diff106 = miss106.length + missRunner.length + new Set(dup106).size;
    if (diff106 > 0) {
        console.log(`ℹ tools/806 复制包清单与 tests/ 现有 ${diff106} 处差异（新规则/runner 未纳入或重复）——复制包有意不全，属预期内，不核对`);
    }
    if (hard.length) process.exit(1);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch(e => { console.error('[registration-check] 失败：', e); process.exit(1); });
}
