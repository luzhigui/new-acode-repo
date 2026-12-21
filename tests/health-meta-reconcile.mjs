// 干什么：health-rules 目录 ↔ 四处元数据（9002 RULE_MODULES+allRules / 9004 SCAN_FILES /
//   9005 RULE_META / tests/_registry/rule-domains.json）逐文件对账，漏登直接点名到文件+位置。
// 为什么要有它：registration-check 只报大类数量且不核 rule-domains；本件把每个规则文件 × 四处登记
//   逐个列缺口，并带正反样本自证（漏任一处必红）。只读核对，不改判据/阈值/基线。
// 预估字节数：9003 字节
// V1.0.0 | 2026-12-21 #250：新建元数据四方对账脚本（纯函数 checkFourWay + 正反自证 + CLI）。
// 运行：node tests/health-meta-reconcile.mjs
export const VER = 'tests/health-meta-reconcile.mjs V1.0.0';

import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const stripComments = (s) => String(s || '').replace(/^\s*\/\/.*$/gm, '');
const readBlock = (src, re) => {
    const m = stripComments(src).match(re);
    return m ? m[1] : '';
};

// 规则文件导出的中文名（与 registration-check 同口径：只认含非 ASCII 中文字面的 name）
export function ruleName(code) {
    const src = String(code || '');
    // 优先只在导出规则对象 { ... } 内找 name，避免把文件顶部查表常量（如 9053 的 ANCHORS）误当规则名。
    const obj = src.match(/export\s+(?:const|let|var)\s+[\w$]+\s*=\s*\{([\s\S]*?)\n\};/);
    const pool = obj ? obj[1] : src;
    const m = pool.match(/(?:^|[\s,])name:\s*['"]([^'"]*[\u4e00-\u9fff][^'"]*)['"]/m);
    return m ? m[1] : null;
}

function parseMonitor(src) {
    const t = stripComments(src);
    const tableBlock = readBlock(t, /const\s+RULE_MODULES\s*=\s*\[([\s\S]*?)\n\];/);
    const byFile = new Map();
    for (const m of tableBlock.matchAll(/\{[^{}]*\}/g)) {
        const e = m[0];
        const from = (e.match(/from:\s*'\.\/health-rules\/([^']+)'/) || [])[1];
        const local = (e.match(/local:\s*'([^']+)'/) || [])[1];
        const exp = (e.match(/export:\s*'([^']+)'/) || [])[1];
        if (from) byFile.set(from, { local, export: exp });
    }
    const arrBlock = readBlock(t, /const\s+allRules\s*=\s*\[([\s\S]*?)\];/)
        || readBlock(t, /const\s+allRules\s*=\s*\[([\s\S]*?)\]/);
    const used = new Set();
    for (const m of arrBlock.matchAll(/B\(\s*'([^']+)'\s*\)/g)) used.add(m[1]);
    const withoutB = arrBlock.replace(/B\(\s*'[^']+'\s*\)/g, ' ');
    for (const m of withoutB.matchAll(/\b(rule\d+)\b/g)) used.add(m[1]);
    return { byFile, used };
}

function parseScanPaths(src) {
    const block = readBlock(src, /export\s+const\s+SCAN_FILES\s*=\s*\[([\s\S]*?)\];/);
    const paths = new Set();
    for (const m of block.matchAll(/['"]([^'"]+)['"]/g)) paths.add(m[1]);
    return paths;
}

function parseMetaKeys(src) {
    const block = readBlock(src, /export\s+const\s+RULE_META\s*=\s*\{([\s\S]*?)\n\};/);
    const keys = new Set();
    for (const m of block.matchAll(/^ {4}(?:'([^']+)'|"([^"]+)")\s*:/gm)) keys.add(m[1] || m[2]);
    return keys;
}

function hasExport(code, name) {
    if (!name) return false;
    const n = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp('export\\s+(?:async\\s+)?(?:function|const|let|class)\\s+' + n + '\\b').test(code)
        || new RegExp('export\\s*\\{[^}]*\\b' + n + '\\b').test(code);
}

// 纯函数：入参全部是源码/数据，供主流程与正反自证共用。
// 返回 { issues: [{ file, missing: [...] }], counts: { r121, r123, r124, domain }, guards }
export function checkFourWay({ ruleFiles, ruleCodes, monitorSrc, staticSrc, recipesSrc, domains }) {
    const monitor = parseMonitor(monitorSrc);
    const scanPaths = parseScanPaths(staticSrc);
    const metaKeys = parseMetaKeys(recipesSrc);
    const domFiles = (domains && domains.files) || {};
    const issues = [];
    const counts = { r121: 0, r123: 0, r124: 0, domain: 0 };
    let guards = 0;

    for (const f of ruleFiles) {
        const missing = [];
        const guard = /-guard\.js$/.test(f);
        if (guard) guards++;

        if (!scanPaths.has('./health-rules/' + f)) missing.push('123 SCAN_FILES');
        else counts.r123++;

        if (!guard) {
            const entry = monitor.byFile.get(f);
            if (!entry) {
                missing.push('121 RULE_MODULES');
            } else {
                if (!entry.local || !monitor.used.has(entry.local)) {
                    missing.push(`121 allRules(未引用 ${entry.local || 'local?'})`);
                } else {
                    counts.r121++;
                }
                if (entry.export && !hasExport(ruleCodes[f] || '', entry.export)) {
                    missing.push(`121 export(${entry.export} 不存在)`);
                }
            }
            const nm = ruleName(ruleCodes[f] || '');
            if (!nm) missing.push('124 规则名缺失');
            else if (!metaKeys.has(nm)) missing.push(`124 RULE_META「${nm}」`);
            else counts.r124++;
        }

        if (!Object.prototype.hasOwnProperty.call(domFiles, f)) missing.push('rule-domains 映射');
        else counts.domain++;

        if (missing.length) issues.push({ file: f, missing });
    }
    return { issues, counts, guards };
}

export function selftest() {
    const demoCode = "export const rule900 = { group: 'x', name: '示例规则(回归)', test() { return 'skip'; } };";
    const guardCode = 'export function scanDemo() { return []; }';
    const base = {
        ruleFiles: ['9198-demo.js', '9199-demo-guard.js'],
        ruleCodes: { '9198-demo.js': demoCode, '9199-demo-guard.js': guardCode },
        monitorSrc: "const RULE_MODULES = [\n    { local: 'rule900', from: './health-rules/9198-demo.js', export: 'rule900' },\n];\nconst allRules = [B('rule900')];",
        staticSrc: "export const SCAN_FILES = ['./health-rules/9198-demo.js', './health-rules/9199-demo-guard.js'];",
        recipesSrc: "export const RULE_META = {\n    '示例规则(回归)': { tag: 'x' },\n};",
        domains: { files: { '9198-demo.js': 'D1', '9199-demo-guard.js': 'D15' } },
    };
    const ok = checkFourWay(base);
    if (ok.issues.length !== 0) throw new Error('正样本误报: ' + JSON.stringify(ok.issues));
    if (ok.counts.r121 !== 1 || ok.counts.r123 !== 2 || ok.counts.r124 !== 1 || ok.counts.domain !== 2) {
        throw new Error('正样本计数异常: ' + JSON.stringify(ok.counts));
    }
    const bad = [
        ['漏 121 表', { monitorSrc: base.monitorSrc.replace(/.*9198-demo.*\n/, '') }, '121 RULE_MODULES'],
        ['121 未进 allRules', { monitorSrc: base.monitorSrc.replace("[B('rule900')]", '[]') }, '121 allRules'],
        ['漏 123', { staticSrc: "export const SCAN_FILES = ['./health-rules/9199-demo-guard.js'];" }, '123 SCAN_FILES'],
        ['漏 124', { recipesSrc: "export const RULE_META = {\n    '占位(回归)': { tag: 'x' },\n};" }, '124 RULE_META'],
        ['漏 rule-domains', { domains: { files: { '9199-demo-guard.js': 'D15' } } }, 'rule-domains'],
    ];
    for (const [label, patch, expectToken] of bad) {
        const r = checkFourWay({ ...base, ...patch });
        const hit = r.issues.some(x => x.file === '9198-demo.js' && x.missing.some(m => m.includes(expectToken)));
        if (!hit) throw new Error(`反例未红（${label}）: ` + JSON.stringify(r.issues));
    }
    console.log(`正反自证: 1 正样本 PASS（含 guard 豁免 121/124），${bad.length} 反例全红`);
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
    console.log(`登记一致性（四方逐文件）：health-rules ${ruleFiles.length} 个文件 · 静态守卫 ${res.guards} 个（按既定口径仅核 123+域）`);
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