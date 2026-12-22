// 干什么：health-rules 目录 ↔ 四处元数据（9002 RULE_MODULES+allRules / 9004 SCAN_FILES /
//   9005 RULE_META / tests/_registry/rule-domains.json）逐文件、**逐 ruleNNN 导出**对账，漏登直接点名到文件+导出名。
// 为什么要有它：registration-check 只核文件存在且不核 rule-domains；旧版本件每个文件只取首个导出
//   （byFile Map + ruleName 单条），导致 9052/9054/9055/9058/9135 的 13 个次级导出漏登 121/RULE_META 仍判绿。
// 预估字节数：约 20.7 KB
// V2.3.0 | 2026-12-22 看板 #340：parseMetaKeys 改为顶层对象属性扫描（任意缩进/单双引号/合法标识符裸键；字符串内 fake: 1 与注释/坏键不误收），parseMonitor 支持单/双引号字段与 allRules B("...")；补 2 正样本 + 3 反例自证；不改判据/阈值/基线。
// V2.2.0 | 2026-12-22 看板 #338：元数据解析统一复用 `_lib/static-truth-slice.mjs` 的公共 stripComments（剥块/行注释不伤字符串），ruleExports/hasExport 也先剥注释；补块注释假冒 RULE_MODULES/SCAN_FILES/RULE_META/rule 导出 4 类反例 + 正样本自证；不改判据/阈值/基线。
// V2.1.0 | 2026-12-22 看板 #336：checkFourWay 增补 RULE_META 孤儿键审计清单（只报不判红；不对应任何规则 name/静态守卫名，
//   不改 issues/counts/退出码），补“规则名/静态守卫名不误报 + 孤儿键上报但不判红”正反自证；判据/阈值/基线零改。
// V2.0.0 | 2026-12-21 #277：改为逐 ruleNNN 导出对账（121 RULE_MODULES 按 from+export 匹配、allRules 按 local 引用、
//   124 RULE_META 按每个导出对象的 name 匹配），补多导出正样本与漏次级导出反例自证；判据/阈值/基线零改。
// 运行：node tests/health-meta-reconcile.mjs
export const VER = 'tests/health-meta-reconcile.mjs V2.3.0';

import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';

const readBlock = (src, re) => {
    const m = stripComments(src).match(re);
    return m ? m[1] : '';
};

// 规则文件里每个顶层 ruleNNN 导出及其中文 name（只认含非 ASCII 中文字面的字面 name）。
export function ruleExports(code) {
    const src = stripComments(String(code || ''));
    const out = [];
    const re = /export\s+(?:const|let|var)\s+(rule\d+)\s*=\s*\{([\s\S]*?)\n\};/g;
    let m;
    while ((m = re.exec(src))) {
        const nm = m[2].match(/(?:^|[\s,])name:\s*['"]([^'"]*[\u4e00-\u9fff][^'"]*)['"]/m);
        out.push({ export: m[1], name: nm ? nm[1] : null });
    }
    return out;
}

// 兼容旧调用：取文件首个规则导出的中文名。
export function ruleName(code) {
    const list = ruleExports(code);
    return list.length ? list[0].name : null;
}

function parseMonitor(src) {
    const t = stripComments(src);
    const tableBlock = readBlock(t, /const\s+RULE_MODULES\s*=\s*\[([\s\S]*?)\n\];/);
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
    const arrBlock = readBlock(t, /const\s+allRules\s*=\s*\[([\s\S]*?)\];/)
        || readBlock(t, /const\s+allRules\s*=\s*\[([\s\S]*?)\]/);
    const used = new Set();
    const bRe = /B\(\s*(?:'([^']+)'|"([^"]+)")\s*\)/g;
    for (const m of arrBlock.matchAll(bRe)) used.add(m[1] || m[2]);
    const withoutB = arrBlock.replace(/B\(\s*(?:'[^']+'|"[^"]+")\s*\)/g, ' ');
    for (const m of withoutB.matchAll(/\b(rule\d+)\b/g)) used.add(m[1]);
    return { rowsByFile, used };
}

function parseScanPaths(src) {
    const block = readBlock(src, /export\s+const\s+SCAN_FILES\s*=\s*\[([\s\S]*?)\];/);
    const paths = new Set();
    for (const m of block.matchAll(/['"]([^'"]+)['"]/g)) paths.add(m[1]);
    return paths;
}

// 把字符串内容抹成空格（保留换行/长度），用于定位不在字符串里的对象字面量声明。
function maskStringsForDecl(code) {
    let out = '', i = 0;
    while (i < code.length) {
        const c = code[i];
        if (c === '"' || c === "'" || c === '`') {
            const q = c;
            out += ' '; i++;
            while (i < code.length) {
                const d = code[i];
                if (d === '\\') { out += '  '; i += 2; continue; }
                if (d === q) { out += ' '; i++; break; }
                out += d === '\n' ? '\n' : ' ';
                i++;
            }
            continue;
        }
        out += c; i++;
    }
    return out;
}

// #340：按顶层属性切分 object 字面量（跟踪字符串与 {}[]() 深度）——键支持任意缩进、单/双引号、合法标识符裸键；
//   字符串值里的 `fake: 1`、注释与 `123:`/`bad-key:` 这类坏键不会被误收（旧实现 `^ {4}` 硬编码缩进）。
function extractTopLevelObjectKeys(clean, declRe) {
    const masked = maskStringsForDecl(clean);
    const dm = declRe.exec(masked);
    if (!dm) return new Set();
    const bodyStart = dm.index + dm[0].length;
    let depth = 1, quote = null, end = clean.length;
    for (let i = bodyStart; i < clean.length; i++) {
        const c = clean[i];
        if (quote) {
            if (c === '\\') { i++; continue; }
            if (c === quote) quote = null;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
        if (c === '{') depth++;
        else if (c === '}') { depth--; if (depth === 0) { end = i; break; } }
    }
    const body = clean.slice(bodyStart, end);
    const props = [];
    let start = 0, dep = 0;
    quote = null;
    for (let j = 0; j < body.length; j++) {
        const c = body[j];
        if (quote) {
            if (c === '\\') { j++; continue; }
            if (c === quote) quote = null;
            continue;
        }
        if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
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
    const src = stripComments(String(code || ''));
    const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('export\\s+(?:async\\s+)?(?:function|const|let|class)\\s+' + n + '\\b').test(src)
        || new RegExp('export\\s*\\{[^}]*\\b' + n + '\\b').test(src);
}

// 静态守卫名：守卫文件名（含/不含 .js）、导出的函数/常量名、以及守卫对象里的 name 字面量。
function collectGuardNames(ruleFiles, ruleCodes) {
    const names = new Set();
    for (const f of ruleFiles) {
        if (!/-guard\.js$/.test(f)) continue;
        names.add(f);
        names.add(f.replace(/\.js$/, ''));
        const code = ruleCodes[f] || '';
        for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/g)) {
            if (m[1] !== 'VER') names.add(m[1]);
        }
        for (const m of code.matchAll(/(?:^|[\s,])name:\s*['"]([^'"]+)['"]/gm)) names.add(m[1]);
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
    console.log(`正反自证: 1 正样本 PASS（含多导出两规则 + 静态守卫名免报孤儿），${bad.length} 反例全红；孤儿键审计: 孤儿键只报不判红 PASS；块注释假冒 RULE_MODULES/SCAN_FILES/RULE_META/rule 导出 4 类反例全拒 PASS；格式解析: parseMonitor 双引号 PASS，parseMetaKeys 2 正样本(4空格/2空格/Tab+双引号/bare key) + 3 反例(字符串/注释/坏键) PASS`);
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