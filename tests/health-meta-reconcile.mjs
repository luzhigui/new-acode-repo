// 干什么：health-rules 目录 ↔ 四处元数据（9002 RULE_MODULES+allRules / 9004 SCAN_FILES /
//   9005 RULE_META / tests/_registry/rule-domains.json）逐文件、**逐 ruleNNN 导出**对账，漏登直接点名到文件+导出名。
// 为什么要有它：registration-check 只核文件存在且不核 rule-domains；旧版本件每个文件只取首个导出
//   （byFile Map + ruleName 单条），导致 9052/9054/9055/9058/9135 的 13 个次级导出漏登 121/RULE_META 仍判绿。
// 预估字节数：约 29 KB
// V2.5.0 | 2026-12-22 看板 #349：ruleExports/hasExport/collectGuardNames 改为 masked 真导出定位，object 括号配平/name: 关键字在 masked 找位并回 clean 读字面量（防模板字符串伪导出/伪守卫）；补字符串伪导出与伪守卫正反自证；不改判据/阈值/基线。
// V2.4.0 | 2026-12-22 看板 #345/#346/#347/#348：新增 lexForDecl（公共 stripComments + 正则/字符串同偏移掩码），
//   parseMonitor/parseScanPaths 在掩码副本上定位真声明并用括号配平截取数组（防字符串内伪声明与 `];` 截断）；
//   maskStringsForDecl 补正则字面量保护，extractTopLevelObjectKeys 的括号深度/顶层逗号切分改走 masked；补正反自证；不改判据/阈值/基线。
// V2.3.0 | 2026-12-22 看板 #340：parseMetaKeys 改为顶层对象属性扫描（任意缩进/单双引号/合法标识符裸键；字符串内 fake: 1 与注释/坏键不误收），parseMonitor 支持单/双引号字段与 allRules B("...")；补 2 正样本 + 3 反例自证；不改判据/阈值/基线。
// V2.2.0 | 2026-12-22 看板 #338：元数据解析统一复用 `_lib/static-truth-slice.mjs` 的公共 stripComments（剥块/行注释不伤字符串），ruleExports/hasExport 也先剥注释；补块注释假冒 RULE_MODULES/SCAN_FILES/RULE_META/rule 导出 4 类反例 + 正样本自证；不改判据/阈值/基线。
// V2.1.0 | 2026-12-22 看板 #336：checkFourWay 增补 RULE_META 孤儿键审计清单（只报不判红；不对应任何规则 name/静态守卫名，
//   不改 issues/counts/退出码），补“规则名/静态守卫名不误报 + 孤儿键上报但不判红”正反自证；判据/阈值/基线零改。
// V2.0.0 | 2026-12-21 #277：改为逐 ruleNNN 导出对账（121 RULE_MODULES 按 from+export 匹配、allRules 按 local 引用、
//   124 RULE_META 按每个导出对象的 name 匹配），补多导出正样本与漏次级导出反例自证；判据/阈值/基线零改。
// 运行：node tests/health-meta-reconcile.mjs
export const VER = 'tests/health-meta-reconcile.mjs V2.5.0';

import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';

function lexForDecl(src) {
    const clean = stripComments(String(src || ''));
    return { clean, masked: maskStringsForDecl(clean) };
}

// 在 masked（字符串/正则/注释已同偏移抹空）上定位声明与数组括号，再从 clean 同偏移取回内容。
function skipWs(src, i) {
    while (i < src.length && /\s/.test(src[i])) i++;
    return i;
}

function readQuotedValue(src, i) {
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

function findMatchingBrace(masked, open) {
    let depth = 0;
    for (let i = open; i < masked.length; i++) {
        if (masked[i] === '{') depth++;
        else if (masked[i] === '}') {
            depth--;
            if (depth === 0) return i;
        }
    }
    return -1;
}

// 在 masked 上定位 name: 属性关键字（字符串/正则/注释已抹空），再回 clean 同偏移读中文名字面量。
function findChineseNameProp(clean, masked, start, end) {
    const re = /(?:^|[\s,])name\s*:/g;
    re.lastIndex = start;
    let m;
    while ((m = re.exec(masked)) !== null && m.index < end) {
        const pos = skipWs(clean, m.index + m[0].length);
        if (pos >= end) continue;
        const lit = readQuotedValue(clean, pos);
        if (lit && lit.end <= end && /[\u4e00-\u9fff]/.test(lit.value)) return lit.value;
    }
    return null;
}

function readDeclArray(clean, masked, declRe) {
    const m = declRe.exec(masked);
    if (!m) return '';
    const open = masked.indexOf('[', m.index + m[0].length - 1);
    if (open < 0) return '';
    let depth = 0;
    for (let i = open; i < masked.length; i++) {
        if (masked[i] === '[') depth++;
        else if (masked[i] === ']') {
            depth--;
            if (depth === 0) return clean.slice(open + 1, i);
        }
    }
    return '';
}

// 规则文件里每个顶层 ruleNNN 导出及其中文 name（只认含非 ASCII 中文字面的字面 name）。
// #349：导出声明与 name: 关键字都在 masked 上定位，字符串/模板里的伪导出/伪 name 不参与。
export function ruleExports(code) {
    const { clean, masked } = lexForDecl(code);
    const out = [];
    const re = /\bexport\s+(?:const|let|var)\s+(rule\d+)\s*=\s*\{/g;
    let m;
    while ((m = re.exec(masked))) {
        const open = m.index + m[0].length - 1;
        const close = findMatchingBrace(masked, open);
        if (close < 0) continue;
        out.push({ export: m[1], name: findChineseNameProp(clean, masked, open + 1, close) });
        re.lastIndex = close + 1;
    }
    return out;
}

// 兼容旧调用：取文件首个规则导出的中文名。
export function ruleName(code) {
    const list = ruleExports(code);
    return list.length ? list[0].name : null;
}

function parseMonitor(src) {
    const { clean, masked } = lexForDecl(src);
    const tableBlock = readDeclArray(clean, masked, /const\s+RULE_MODULES\s*=/);
    const rowsByFile = new Map();
    const strProp = (e, name) => {
        const mm = e.match(new RegExp('\\b' + name + '\\s*:\\s*(?:\'([^\']*)\'|"([^"]*)")'));
        return mm ? (mm[1] !== undefined ? mm[1] : mm[2]) : undefined;
    };
    for (const m of tableBlock.matchAll(/\{[^{}]*\}/g)) {
        const e = m[0];
        const fromRaw = strProp(e, 'from');
        if (!fromRaw || !fromRaw.startsWith('./health-rules/')) continue;
        const from = fromRaw.slice('./health-rules/'.length);
        const local = strProp(e, 'local');
        const exp = strProp(e, 'export');
        if (!from) continue;
        if (!rowsByFile.has(from)) rowsByFile.set(from, []);
        rowsByFile.get(from).push({ local, export: exp });
    }
    const arrBlock = readDeclArray(clean, masked, /const\s+allRules\s*=/);
    const used = new Set();
    const bRe = /B\(\s*(?:'([^']+)'|"([^"]+)")\s*\)/g;
    for (const m of arrBlock.matchAll(bRe)) used.add(m[1] || m[2]);
    const withoutB = arrBlock.replace(/B\(\s*(?:'[^']+'|"[^"]+")\s*\)/g, ' ');
    for (const m of withoutB.matchAll(/\b(rule\d+)\b/g)) used.add(m[1]);
    return { rowsByFile, used };
}

function parseScanPaths(src) {
    const { clean, masked } = lexForDecl(src);
    const block = readDeclArray(clean, masked, /export\s+const\s+SCAN_FILES\s*=/);
    const paths = new Set();
    for (const m of block.matchAll(/['"]([^'"]+)['"]/g)) paths.add(m[1]);
    return paths;
}

// 把字符串/模板/正则字面量与注释内容抹成空格（保留换行/长度，同偏移），用于定位不在字面量里的声明。
function maskStringsForDecl(code) {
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

// #340：按顶层属性切分 object 字面量——键支持任意缩进、单/双引号、合法标识符裸键；
//   字符串值里的 `fake: 1`、注释与 `123:`/`bad-key:` 这类坏键不会被误收。
// #348：括号深度与顶层逗号切分全部在 masked 副本上做（正则/字符串/注释同偏移抹空），再从 clean 同偏移切片，
//   对象值里出现 `/['"}],/` 或模板插值也不会把深度带偏或提前截断。
function extractTopLevelObjectKeys(clean, declRe) {
    const masked = maskStringsForDecl(clean);
    const dm = declRe.exec(masked);
    if (!dm) return new Set();
    const openBrace = masked.indexOf('{', dm.index + dm[0].length - 1);
    if (openBrace < 0) return new Set();
    let depth = 0, end = clean.length;
    for (let i = openBrace; i < masked.length; i++) {
        const c = masked[i];
        if (c === '{') depth++;
        else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
    }
    const bodyStart = openBrace + 1;
    const body = clean.slice(bodyStart, end);
    const maskedBody = masked.slice(bodyStart, end);
    const props = [];
    let start = 0, dep = 0;
    for (let j = 0; j < maskedBody.length; j++) {
        const c = maskedBody[j];
        if (c === '{' || c === '[' || c === '(') dep++;
        else if (c === '}' || c === ']' || c === ')') dep--;
        else if (c === ',' && dep === 0) { props.push(body.slice(start, j)); start = j + 1; }
    }
    props.push(body.slice(start));
    const keys = new Set();
    for (const raw of props) {
        const p = raw.trim();
        if (!p) continue;
        const m1 = /^'((?:[^'\\]|\\.)*)'\s*:/.exec(p);
        const m2 = /^"((?:[^"\\]|\\.)*)"\s*:/.exec(p);
        const m3 = /^([\p{ID_Start}$_][\p{ID_Continue}$\u200C\u200D]*)\s*:/u.exec(p);
        if (m1) keys.add(m1[1]);
        else if (m2) keys.add(m2[1]);
        else if (m3) keys.add(m3[1]);
    }
    return keys;
}

function parseMetaKeys(src) {
    return extractTopLevelObjectKeys(stripComments(String(src || '')), /export\s+const\s+RULE_META\s*=\s*\{/);
}

function hasExport(code, name) {
    if (!name) return false;
    const { masked } = lexForDecl(code);
    const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('\\bexport\\s+(?:async\\s+)?(?:function|const|let|class)\\s+' + n + '\\b').test(masked)
        || new RegExp('\\bexport\\s*\\{[^}]*\\b' + n + '\\b').test(masked);
}

// 静态守卫名：守卫文件名（含/不含 .js）、导出的函数/常量名、以及守卫对象里的 name 字面量。
// #349：导出关键字与 name: 属性都在 masked 上定位，字符串/模板里的伪守卫不误收。
function collectGuardNames(ruleFiles, ruleCodes) {
    const names = new Set();
    for (const f of ruleFiles) {
        if (!/-guard\.js$/.test(f)) continue;
        names.add(f);
        names.add(f.replace(/\.js$/, ''));
        const { clean, masked } = lexForDecl(ruleCodes[f] || '');
        for (const m of masked.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/g)) {
            if (m[1] !== 'VER') names.add(m[1]);
        }
        const nameRe = /(?:^|[\s,])name\s*:/gm;
        let nm;
        while ((nm = nameRe.exec(masked))) {
            const pos = skipWs(clean, nm.index + nm[0].length);
            const lit = readQuotedValue(clean, pos);
            if (lit) names.add(lit.value);
        }
    }
    return names;
}

// 纯函数：入参全部是源码/数据，供主流程与正反自证共用。
// 返回 { issues: [{ file, missing: [...] }], counts: { r121, r123, r124, domain }, guards, exportsTotal, orphanMetaKeys }
// orphanMetaKeys 只做审计清单（只报不判红）：不对应任何规则 name/静态守卫名的 RULE_META 键，不影响 issues/counts/退出码。
export function checkFourWay({ ruleFiles, ruleCodes, monitorSrc, staticSrc, recipesSrc, domains }) {
    const monitor = parseMonitor(monitorSrc);
    const scanPaths = parseScanPaths(staticSrc);
    const metaKeys = parseMetaKeys(recipesSrc);
    const domFiles = (domains && domains.files) || {};
    const ruleNames = new Set();
    for (const f of ruleFiles) {
        if (/-guard\.js$/.test(f)) continue;
        for (const ex of ruleExports(ruleCodes[f] || '')) if (ex.name) ruleNames.add(ex.name);
    }
    const guardNames = collectGuardNames(ruleFiles, ruleCodes);
    const orphanMetaKeys = [...metaKeys]
        .filter(k => !ruleNames.has(k) && !guardNames.has(k))
        .sort();
    const issues = [];
    const counts = { r121: 0, r123: 0, r124: 0, domain: 0 };
    let guards = 0;
    let exportsTotal = 0;

    for (const f of ruleFiles) {
        const missing = [];
        const guard = /-guard\.js$/.test(f);
        if (guard) guards++;

        if (!scanPaths.has('./health-rules/' + f)) missing.push('123 SCAN_FILES');
        else counts.r123++;

        if (!guard) {
            const code = ruleCodes[f] || '';
            const exps = ruleExports(code);
            if (!exps.length) missing.push('规则导出缺失(未发现 export const ruleNNN = { ... }; 对象)');
            const rows = monitor.rowsByFile.get(f) || [];
            for (const ex of exps) {
                exportsTotal++;
                const matches = rows.filter(r => r.export === ex.export);
                if (!matches.length) {
                    missing.push(`121 RULE_MODULES(${ex.export})`);
                } else {
                    const unregisteredExport = !hasExport(code, ex.export);
                    if (unregisteredExport) missing.push(`121 export(${ex.export} 不存在)`);
                    const usedRows = matches.filter(r => r.local && monitor.used.has(r.local));
                    if (!usedRows.length) {
                        missing.push(`121 allRules(${ex.export} 未引用 ${matches.map(r => r.local || 'local?').join('/')})`);
                    } else if (!unregisteredExport) {
                        counts.r121++;
                    }
                }
                if (!ex.name) missing.push(`124 规则名缺失(${ex.export})`);
                else if (!metaKeys.has(ex.name)) missing.push(`124 RULE_META「${ex.name}」`);
                else counts.r124++;
            }
        }

        if (!Object.prototype.hasOwnProperty.call(domFiles, f)) missing.push('rule-domains 映射');
        else counts.domain++;

        if (missing.length) issues.push({ file: f, missing });
    }
    return { issues, counts, guards, exportsTotal, orphanMetaKeys };
}

export function selftest() {
    const demoCode = "export const rule900 = {\n    group: 'x', name: '示例规则(回归)', test() { return 'skip'; }\n};\n"
        + "export const rule901 = {\n    group: 'x', name: '示例规则二(回归)', test() { return 'skip'; }\n};";
    const guardCode = 'export function scanDemo() { return []; }';
    const base = {
        ruleFiles: ['9198-demo.js', '9199-demo-guard.js'],
        ruleCodes: { '9198-demo.js': demoCode, '9199-demo-guard.js': guardCode },
        monitorSrc: "const RULE_MODULES = [\n"
            + "    { local: 'rule900', from: './health-rules/9198-demo.js', export: 'rule900' },\n"
            + "    { local: 'rule901', from: './health-rules/9198-demo.js', export: 'rule901' },\n"
            + "];\n"
            + "const allRules = [B('rule900'), B('rule901')];",
        staticSrc: "export const SCAN_FILES = ['./health-rules/9198-demo.js', './health-rules/9199-demo-guard.js'];",
        recipesSrc: "export const RULE_META = {\n    '示例规则(回归)': { tag: 'x' },\n    '示例规则二(回归)': { tag: 'x' },\n    'scanDemo': { tag: 'x' },\n};",
        domains: { files: { '9198-demo.js': 'D1', '9199-demo-guard.js': 'D15' } },
    };
    const ok = checkFourWay(base);
    if (ok.issues.length !== 0) throw new Error('正样本误报: ' + JSON.stringify(ok.issues));
    if (ok.counts.r121 !== 2 || ok.counts.r123 !== 2 || ok.counts.r124 !== 2 || ok.counts.domain !== 2 || ok.exportsTotal !== 2) {
        throw new Error('正样本计数异常: ' + JSON.stringify({ counts: ok.counts, exportsTotal: ok.exportsTotal }));
    }
    if (!Array.isArray(ok.orphanMetaKeys) || ok.orphanMetaKeys.length !== 0) {
        throw new Error('正样本孤儿键误报（规则名/静态守卫名）: ' + JSON.stringify(ok.orphanMetaKeys));
    }
    const orphanCase = checkFourWay({
        ...base,
        recipesSrc: base.recipesSrc.replace(
            "    'scanDemo': { tag: 'x' },\n};",
            "    'scanDemo': { tag: 'x' },\n    '占位孤儿(回归)': { tag: 'x' },\n};"
        ),
    });
    if (JSON.stringify(orphanCase.orphanMetaKeys) !== JSON.stringify(['占位孤儿(回归)'])) {
        throw new Error('孤儿键未上报或误报: ' + JSON.stringify(orphanCase.orphanMetaKeys));
    }
    if (orphanCase.issues.length !== 0 || orphanCase.counts.r121 !== ok.counts.r121 || orphanCase.counts.r124 !== ok.counts.r124) {
        throw new Error('孤儿键反向判红/改计数: ' + JSON.stringify({ issues: orphanCase.issues, counts: orphanCase.counts }));
    }
    // #338 块注释假冒四类元数据反例：RULE_MODULES/SCAN_FILES/RULE_META/rule 导出均不得被当真。
    const blockCommented = {
        ...base,
        ruleCodes: {
            ...base.ruleCodes,
            '9198-demo.js': "/*\nexport const rule999 = {\n    group: 'x', name: '假规则(回归)'\n};\n*/\n" + demoCode,
        },
        monitorSrc: "/*\nconst RULE_MODULES = [\n    { local: 'rule999', from: './health-rules/9198-demo.js', export: 'rule999' },\n];\nconst allRules = [B('rule999')];\n*/\n" + base.monitorSrc,
        staticSrc: "/*\nexport const SCAN_FILES = ['./health-rules/9198-fake.js'];\n*/\n" + base.staticSrc,
        recipesSrc: "/*\nexport const RULE_META = {\n    '假规则(回归)': { tag: 'x' },\n};\n*/\n" + base.recipesSrc,
    };
    const bc = checkFourWay(blockCommented);
    if (bc.issues.length !== 0 || bc.exportsTotal !== 2 || bc.counts.r121 !== 2 || bc.counts.r123 !== 2 || bc.counts.r124 !== 2 || bc.orphanMetaKeys.length !== 0) {
        throw new Error('块注释假冒元数据未被剥离（RULE_MODULES/SCAN_FILES/RULE_META/rule 导出）: ' + JSON.stringify({ issues: bc.issues, counts: bc.counts, exportsTotal: bc.exportsTotal, orphans: bc.orphanMetaKeys }));
    }
    const fakeRuleExps = ruleExports(blockCommented.ruleCodes['9198-demo.js']);
    if (fakeRuleExps.length !== 2 || fakeRuleExps.some(e => e.export === 'rule999' || e.name === '假规则(回归)')) {
        throw new Error('块注释里的假 rule 导出被 ruleExports 当成真: ' + JSON.stringify(fakeRuleExps));
    }
    // #340 正样本 2：2空格/Tab+双引号/bare key 的 RULE_META；parseMonitor 单双引号等价。
    const dqMonitor = checkFourWay({ ...base, monitorSrc: base.monitorSrc.replace(/'/g, '"') });
    if (dqMonitor.issues.length !== 0 || dqMonitor.counts.r121 !== 2) {
        throw new Error('parseMonitor 双引号支持失败: ' + JSON.stringify({ issues: dqMonitor.issues, counts: dqMonitor.counts }));
    }
    const metaPos = parseMetaKeys("export const RULE_META = {\n    '规则甲(回归)': { tag: 'x' },\n  \"规则乙(回归)\": { tag: 'x' },\n\t规则丙: { tag: 'x' },\n};");
    const metaWant = ['规则甲(回归)', '规则乙(回归)', '规则丙'].sort().join('|');
    if ([...metaPos].sort().join('|') !== metaWant) {
        throw new Error('parseMetaKeys 格式正样本漏键/多键: ' + JSON.stringify([...metaPos]));
    }
    // 反例 3 类：字符串内伪键、注释伪键、坏键（数字开头/连字符）。
    const metaNeg = parseMetaKeys("export const RULE_META = {\n    /* '注释伪键(回归)': { tag: 'x' }, */\n    '真规则(回归)': { note: '字符串内伪键(回归): 1', tag: 'x' },\n    123: { tag: 'x' },\n    bad-key: { tag: 'x' },\n};");
    if (metaNeg.size !== 1 || !metaNeg.has('真规则(回归)')) {
        throw new Error('parseMetaKeys 反例误收（字符串/注释/坏键）: ' + JSON.stringify([...metaNeg]));
    }
    // #345/#346：字符串里的伪 RULE_MODULES/allRules/SCAN_FILES 声明不得抢在真声明前被解析。
    const monitorPseudo = [
        "const note = `const RULE_MODULES = [",
        "    { local: 'ruleFake', from: './health-rules/9198-fake.js', export: 'ruleFake' },",
        "];",
        "const allRules = [B('ruleFake')];`;",
        base.monitorSrc,
    ].join('\n');
    const pm = checkFourWay({ ...base, monitorSrc: monitorPseudo });
    if (pm.issues.length !== 0 || pm.counts.r121 !== 2) {
        throw new Error('#345 字符串伪 RULE_MODULES/allRules 抢解析: ' + JSON.stringify({ issues: pm.issues, counts: pm.counts }));
    }
    const staticPseudo = "const note = `export const SCAN_FILES = ['./health-rules/9198-fake.js'];`;\n" + base.staticSrc;
    const ps = checkFourWay({ ...base, staticSrc: staticPseudo });
    if (ps.issues.length !== 0 || ps.counts.r123 !== 2) {
        throw new Error('#346 字符串伪 SCAN_FILES 抢解析: ' + JSON.stringify({ issues: ps.issues, counts: ps.counts }));
    }
    // #347：maskStringsForDecl 认正则字面量，正则里的引号不吞后续代码、普通除法不被误当正则。
    const mSrc = "const RE = /['\"]/;\nconst q = a / b; // tail\nconst T = `x`;";
    const mOut = maskStringsForDecl(mSrc);
    if (mOut.length !== mSrc.length || !mOut.includes('a / b') || !mOut.includes('const RE = ') || mOut.includes('tail')) {
        throw new Error('#347 maskStringsForDecl 正则/除法保护失败: ' + JSON.stringify(mOut));
    }
    // #348：RULE_META 值里含正则/模板（可能带引号、}、逗号）时，顶层键仍能完整切出；字符串伪声明不抢真声明。
    const metaRegex = parseMetaKeys(
        "const note = 'export const RULE_META = { fake: 1 }';\n"
        + "export const RULE_META = {\n"
        + "    '规则甲(回归)': { note: /['\"}],/, nested: [1, 2] },\n"
        + "    '规则乙(回归)': { tag: `x${1}` },\n"
        + "};"
    );
    if (metaRegex.size !== 2 || !metaRegex.has('规则甲(回归)') || !metaRegex.has('规则乙(回归)')) {
        throw new Error('#348 RULE_META 含正则/模板时顶层键切分错: ' + JSON.stringify([...metaRegex]));
    }
    // #349：模板字符串里的伪 rule 导出 / 伪守卫导出与 name 属性不得被当真；真导出/中文名/注释隔断仍正常。
    const pseudoRuleCode = "const note = `export const rule999 = {\n    group: 'x', name: '伪规则(回归)',\n};`;\n" + demoCode;
    const pseudoExps = ruleExports(pseudoRuleCode);
    if (pseudoExps.length !== 2 || pseudoExps.some(x => x.export === 'rule999' || x.name === '伪规则(回归)')) {
        throw new Error('#349 字符串伪 rule 导出误收: ' + JSON.stringify(pseudoExps));
    }
    if (pseudoExps[0].name !== '示例规则(回归)' || pseudoExps[1].name !== '示例规则二(回归)') {
        throw new Error('#349 真导出/中文名解析异常: ' + JSON.stringify(pseudoExps));
    }
    const trickyRule = "export const rule902 = {\n    note: \"xx name: '伪名(回归)'\",\n    name: '真名(回归)',\n};";
    const trickyOut = ruleExports(trickyRule);
    if (trickyOut.length !== 1 || trickyOut[0].name !== '真名(回归)') {
        throw new Error('#349 字符串内伪 name 抢占: ' + JSON.stringify(trickyOut));
    }
    const commentedRule = "/* export const rule998 = { name: '注释假名(回归)' }; */\nexport const rule903 = {\n    /* name: '注释名(回归)', */\n    name: '注释隔断真名(回归)',\n};";
    const commentedOut = ruleExports(commentedRule);
    if (commentedOut.length !== 1 || commentedOut[0].export !== 'rule903' || commentedOut[0].name !== '注释隔断真名(回归)') {
        throw new Error('#349 注释隔断导出/name 解析异常: ' + JSON.stringify(commentedOut));
    }
    if (hasExport("const s = 'export const rule999 = {};';\n" + demoCode, 'rule999') || !hasExport(demoCode, 'rule900')) {
        throw new Error('#349 hasExport 字符串伪导出或真导出误判');
    }
    const pseudoGuardCode = "const note = \"export function scanFake() { name: '伪守卫名(回归)'; }\";\n"
        + "const obj = { name: '真守卫名(回归)' };\n" + guardCode;
    const gn = collectGuardNames(['9199-demo-guard.js'], { '9199-demo-guard.js': pseudoGuardCode });
    if (gn.has('scanFake') || gn.has('伪守卫名(回归)')) {
        throw new Error('#349 字符串伪守卫误收: ' + JSON.stringify([...gn]));
    }
    if (!gn.has('scanDemo') || !gn.has('真守卫名(回归)')) {
        throw new Error('#349 真守卫导出/name 漏收: ' + JSON.stringify([...gn]));
    }
    const bad = [
        ['漏 121 首个导出', { monitorSrc: base.monitorSrc.replace(/.*export: 'rule900'.*\n/, '') }, '121 RULE_MODULES(rule900)'],
        ['漏 121 次级导出', { monitorSrc: base.monitorSrc.replace(/.*export: 'rule901'.*\n/, '') }, '121 RULE_MODULES(rule901)'],
        ['121 未进 allRules 次级导出', { monitorSrc: base.monitorSrc.replace(", B('rule901')", '') }, '121 allRules(rule901'],
        ['漏 123', { staticSrc: "export const SCAN_FILES = ['./health-rules/9199-demo-guard.js'];" }, '123 SCAN_FILES'],
        ['漏 124 首个导出', { recipesSrc: "export const RULE_META = {\n    '占位(回归)': { tag: 'x' },\n    '示例规则二(回归)': { tag: 'x' },\n};" }, '124 RULE_META「示例规则(回归)」'],
        ['漏 124 次级导出', { recipesSrc: "export const RULE_META = {\n    '示例规则(回归)': { tag: 'x' },\n    '占位(回归)': { tag: 'x' },\n};" }, '124 RULE_META「示例规则二(回归)」'],
        ['漏 rule-domains', { domains: { files: { '9199-demo-guard.js': 'D15' } } }, 'rule-domains'],
    ];
    for (const [label, patch, expectToken] of bad) {
        const r = checkFourWay({ ...base, ...patch });
        const hit = r.issues.some(x => x.file === '9198-demo.js' && x.missing.some(m => m.includes(expectToken)));
        if (!hit) throw new Error(`反例未红（${label}）: ` + JSON.stringify(r.issues));
    }
    console.log(`正反自证: 1 正样本 PASS（含多导出两规则 + 静态守卫名免报孤儿），${bad.length} 反例全红；孤儿键审计: 孤儿键只报不判红 PASS；块注释假冒 RULE_MODULES/SCAN_FILES/RULE_META/rule 导出 4 类反例全拒 PASS；格式解析: parseMonitor 双引号 PASS，parseMetaKeys 2 正样本(4空格/2空格/Tab+双引号/bare key) + 3 反例(字符串/注释/坏键) PASS；V2.4.0: 字符串伪 RULE_MODULES/SCAN_FILES 定位 PASS，maskStringsForDecl 正则/除法保护 PASS，RULE_META 含正则/模板顶层键切分 PASS；V2.5.0: ruleExports/hasExport/collectGuardNames 字符串伪导出/伪守卫拒绝 + 真导出/中文名/注释隔断 PASS`);
    return true;
}

async function main() {
    selftest();
    const read = (rel) => readFile(new URL(rel, import.meta.url), 'utf8');
    const all = await readdir(new URL('./health-rules/', import.meta.url));
    const ruleFiles = all.filter(f => f.endsWith('.js')).sort();
    const ruleCodes = {};
    for (const f of ruleFiles) ruleCodes[f] = await read('./health-rules/' + f);
    const [monitorSrc, staticSrc, recipesSrc, domainsRaw] = await Promise.all([
        read('./9002health-monitor.js'), read('./9004static-scan.js'),
        read('./9005rule-recipes.js'), read('./_registry/rule-domains.json'),
    ]);
    const res = checkFourWay({ ruleFiles, ruleCodes, monitorSrc, staticSrc, recipesSrc, domains: JSON.parse(domainsRaw) });
    console.log(`登记一致性（四方逐文件逐导出）：health-rules ${ruleFiles.length} 个文件 / 规则导出 ${res.exportsTotal} 条 · 静态守卫 ${res.guards} 个（按既定口径仅核 123+域）`);
    if (res.orphanMetaKeys.length) {
        console.log(`ℹ RULE_META 孤儿键审计（只报不判红）：${res.orphanMetaKeys.length} 个不对应任何规则 name/静态守卫名：`);
        for (const k of res.orphanMetaKeys) console.log(`  · ${k}`);
    } else {
        console.log('ℹ RULE_META 孤儿键审计（只报不判红）：0 个');
    }
    if (res.issues.length) {
        console.log(`❌ 发现 ${res.issues.length} 个文件存在元数据缺口：`);
        for (const it of res.issues) console.log(`  ✗ ${it.file}：缺 ${it.missing.join(' / ')}`);
        process.exit(1);
    }
    console.log(`✅ 元数据四方对账一致：121 RULE_MODULES+allRules ${res.counts.r121} · 123 SCAN_FILES ${res.counts.r123} · 124 RULE_META ${res.counts.r124} · rule-domains ${res.counts.domain}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    main().catch(e => { console.error('[health-meta-reconcile] 失败：', e); process.exit(1); });
}