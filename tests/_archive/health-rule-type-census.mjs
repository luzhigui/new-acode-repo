// V1.0.1 | 2026-12-28 线C 一次性审计归档：移入 tests/_archive/（不再常驻 run-all OBSERVES），相对导入与目录路径按归档层级修正；普查口径零改。
// V1.0.0 | 2026-12-25 看板 #438：体检规则/脚本判定类型只读普查（health-rules 按实际读取数据源与判定方式分桶；run-all CHECKS/OBSERVES 按条目脚本名与用途分桶）；只读不改判据/阈值/基线/退码。
// 预估字节数：__BYTES__ 字节
export const VER = 'tests/_archive/health-rule-type-census.mjs V1.0.1';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from '../_lib/health-assert-base.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RULES_DIR = path.join(HERE, '..', 'health-rules');
const RUN_ALL = path.join(HERE, '..', 'run-all.mjs');

export function classifyRuleSource(raw, name = '') {
    const code = stripComments(String(raw ?? ''));
    if (/\bfs\b|readFileSync|readFile\s*\(|statSync|readdirSync/.test(code)) return 'static';
    if (/\bcoverage\b|覆盖率|coverage-ledger|账本对照/.test(code + name)) return 'coverage';
    if (/registry|registration|HEALTH_BOARD|run-all|元守卫|登记/.test(code + name)) return 'meta';
    if (/(?:^|[^\w$])log\s*(?:[.\[=]|\.length)|collectNodes|entryTexts|ctx\.log|for\s*\([^)]*\blog\b/.test(code)) return 'runtime';
    return 'other';
}

export function parseRunAllEntries(raw) {
    const text = stripComments(String(raw ?? ''));
    const out = [];
    for (const key of ['CHECKS', 'OBSERVES']) {
        const start = text.indexOf(`const ${key} = [`);
        if (start < 0) continue;
        const bodyStart = text.indexOf('[', start);
        let depth = 0, end = -1;
        for (let i = bodyStart; i < text.length; i++) {
            if (text[i] === '[') depth++;
            else if (text[i] === ']') { depth--; if (depth === 0) { end = i; break; } }
        }
        if (end < 0) continue;
        const body = text.slice(bodyStart, end + 1);
        const re = /\{\s*name:\s*['"]([^'"]+)['"]\s*,\s*script:\s*['"]([^'"]+)['"]/g;
        let m;
        while ((m = re.exec(body))) out.push({ bucket: key, name: m[1], script: m[2] });
    }
    return out;
}

export function classifyRunAllEntry(entry) {
    const s = String(entry.script || '');
    const n = String(entry.name || '');
    if (/coverage|ledger|fact-render|orphan|coverage-|覆盖率/i.test(s + ' ' + n)) return 'coverage';
    if (/rules-replay|9021-baseline|smoke-headless|battle-replay|replay/i.test(s + ' ' + n)) return 'runtime';
    if (/comment-ref-scan|main-number-guard|layer-direction|static-scan|esm-syntax|syntax-sweep|ver-bump|ver-drift|number-guard|code-ref|static-truth/i.test(s + ' ' + n)) return 'static';
    if (/guard|check|audit|selftest|sweep|integrity|budget|consistency|reconcile|drift|contract|registration|scope|selfcheck|link|pack/i.test(s + ' ' + n)) return 'meta';
    return 'other';
}

function selftest() {
    const fails = [];
    let total = 0;
    const check = (name, fn) => {
        total++;
        try { fn(); console.log(`✅ ${name}`); }
        catch (e) { fails.push(`${name}: ${e.message}`); console.log(`❌ ${name}: ${e.message}`); }
    };
    check('health-rule 静态源码读文件分桶', () => {
        if (classifyRuleSource("import fs from 'node:fs'; const s = fs.readFileSync('core/203.js','utf8');", 'x') !== 'static') throw new Error('未分到 static');
    });
    check('health-rule 运行时 log 扫描分桶', () => {
        if (classifyRuleSource("export const rule1 = { test(ctx, log) { for (var j = 0; j < log.length; j++) {} } };", 'x') !== 'runtime') throw new Error('未分到 runtime');
    });
    check('health-rule 元守卫/覆盖率/其他分桶', () => {
        if (classifyRuleSource("const x = 'HEALTH_BOARD registry';", '登记守门') !== 'meta') throw new Error('meta 失败');
        if (classifyRuleSource("const x = 'coverage-ledger 覆盖率';", 'x') !== 'coverage') throw new Error('coverage 失败');
        if (classifyRuleSource("export const rule = { test() { return { fail: false }; } };", 'x') !== 'other') throw new Error('other 失败');
    });
    check('run-all CHECKS/OBSERVES 括号解析与分桶', () => {
        const src = "const CHECKS = [{ name: '规则回放(20seed×7关)', script: 'tests/rules-replay.mjs', args: [] }, { name: '版本号漂移', script: 'tests/ver-drift-selftest.mjs', args: [] }];\nconst OBSERVES = [{ name: '覆盖率账本', script: 'tests/coverage-ledger.mjs', args: [] }];\n";
        const es = parseRunAllEntries(src);
        if (es.length !== 3 || es.filter(e => e.bucket === 'CHECKS').length !== 2 || es.filter(e => e.bucket === 'OBSERVES').length !== 1) throw new Error(`解析数量错：${es.length}`);
        if (classifyRunAllEntry(es[0]) !== 'runtime' || classifyRunAllEntry(es[1]) !== 'static' || classifyRunAllEntry(es[2]) !== 'coverage') throw new Error('run-all 分桶错');
    });
    check('注释里的关键词不参与 health-rule 分桶', () => {
        const src = "// fs.readFileSync 只是说明\nconst x = 'registry';";
        const b = classifyRuleSource(src, 'x');
        if (b !== 'meta') throw new Error(`注释被误算：${b}`);
    });
    console.log(`── 自测结论：${total - fails.length}/${total} ${fails.length ? 'FAIL' : 'PASS'} ──`);
    if (fails.length) process.exitCode = 1;
}

function walkRules() {
    if (!fs.existsSync(RULES_DIR)) return [];
    return fs.readdirSync(RULES_DIR).filter(f => f.endsWith('.js')).sort();
}

function main() {
    if (process.argv.includes('--selftest')) { selftest(); return; }
    const rules = walkRules().map(f => {
        const src = fs.readFileSync(path.join(RULES_DIR, f), 'utf8');
        return { file: `tests/health-rules/${f}`, bucket: classifyRuleSource(src, f) };
    });
    const runAll = parseRunAllEntries(fs.readFileSync(RUN_ALL, 'utf8')).map(e => ({ ...e, kind: e.bucket, bucket: classifyRunAllEntry(e) }));
    const ruleCounts = {}, runCounts = {};
    for (const r of rules) ruleCounts[r.bucket] = (ruleCounts[r.bucket] || 0) + 1;
    for (const r of runAll) runCounts[r.bucket] = (runCounts[r.bucket] || 0) + 1;
    if (process.argv.includes('--json')) {
        console.log(JSON.stringify({ VER, healthRules: { total: rules.length, counts: ruleCounts, items: rules }, runAll: { total: runAll.length, counts: runCounts, items: runAll } }, null, 2));
        return;
    }
    console.log('体检规则判定类型普查（只读，不改判据/阈值/基线/退码）');
    console.log(`health-rules：${rules.length} 条 → 运行时回放 ${ruleCounts.runtime || 0} · 静态源码 ${ruleCounts.static || 0} · 元守卫/登记 ${ruleCounts.meta || 0} · 覆盖率/其他 ${(ruleCounts.coverage || 0) + (ruleCounts.other || 0)}（coverage ${ruleCounts.coverage || 0} / other ${ruleCounts.other || 0}）`);
    console.log(`run-all：${runAll.length} 项（CHECKS ${runAll.filter(e => e.kind === 'CHECKS').length} / OBSERVES ${runAll.filter(e => e.kind === 'OBSERVES').length}）→ 运行时回放 ${runCounts.runtime || 0} · 静态源码 ${runCounts.static || 0} · 元守卫/登记 ${runCounts.meta || 0} · 覆盖率/其他 ${(runCounts.coverage || 0) + (runCounts.other || 0)}（coverage ${runCounts.coverage || 0} / other ${runCounts.other || 0}）`);
    for (const [label, bucket, items] of [['health-rules', 'runtime', rules], ['health-rules', 'static', rules], ['health-rules', 'meta', rules], ['health-rules', 'coverage', rules], ['health-rules', 'other', rules], ['run-all', 'runtime', runAll], ['run-all', 'static', runAll], ['run-all', 'meta', runAll], ['run-all', 'coverage', runAll], ['run-all', 'other', runAll]]) {
        const names = items.filter(x => x.bucket === bucket).map(x => x.file || x.script);
        if (names.length) console.log(`${label}/${bucket}（${names.length}）：${names.join(' | ')}`);
    }
}

if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/health-rule-type-census.mjs')) main();