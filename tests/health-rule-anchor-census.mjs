// V1.1.0 | 2026-12-27 看板 #467：新增第 4 类只读普查「探针 case 文件名硬编码」（fileURLToPath(new URL('…*-probe-case.mjs…', import.meta.url)) 形态，文件+符号+计数），--selftest 补正反样本；只读不判红、不改判据/阈值/基线/退码。
// V1.0.0 | 2026-12-26 看板 #462：health-rules 静态锚点三类只读普查（① srcOf helper 依赖 ② 硬编码相对路径读取 ③ 注释·行号 needle）——输出「文件(规则符号)×计数」可复算清单，供后续逐批行为化迁移选件；只读不判红、主跑恒 EXIT=0、不改判据/阈值/基线/退码。
// 预估字节数：__BYTES__ 字节
export const VER = 'tests/health-rule-anchor-census.mjs V1.1.0';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RULES_DIR = path.join(HERE, 'health-rules');

function countMatches(text, re) {
    const g = new RegExp(re.source, re.flags.replace('g', '') + 'g');
    const m = text.match(g);
    return m ? m.length : 0;
}

// 规则符号：优先 export const ruleNNN，其次首个导出函数名。
export function extractRuleSymbol(raw) {
    const code = String(raw ?? '');
    const rule = /export\s+const\s+(rule\d+)\b/.exec(code);
    if (rule) return rule[1];
    const fn = /export\s+(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/.exec(code);
    return fn ? fn[1] : '(未识别)';
}

// 注释文案 needle：代码字符串/正则里锚定「// 中文」形态的注释文案；.replace(x, '// 说明') 这类 selftest 输入数据不算。
export function countCommentNeedles(code) {
    const re = /(?:\\?\/){2}\s*[\u4e00-\u9fff]/g;
    let n = 0, m;
    while ((m = re.exec(code))) {
        const lineStart = code.lastIndexOf('\n', m.index) + 1;
        const before = code.slice(lineStart, m.index);
        if (/\.replace(?:All)?\([^)]*$/.test(before)) continue;
        n++;
    }
    return n;
}

// 纯函数：对单条健康规则源码做三类静态锚点计数（剥注释后再数，注释里提到不算）。
export function analyzeRuleSource(raw) {
    const code = stripComments(String(raw ?? ''));
    return {
        symbol: extractRuleSymbol(raw),
        srcOfUses: countMatches(code, /\bsrcOf\s*\(/),
        hardRelReads: countMatches(code, /readFileSync\s*\(\s*fileURLToPath\s*\(\s*new\s+URL\s*\(/),
        lineNoAnchors: countMatches(code, /['"`][^'"`\r\n]*\.(?:js|mjs)\s*:\s*\d+[^'"`\r\n]*['"`]/),
        commentNeedles: countCommentNeedles(code),
        probeCaseRefs: countMatches(code, /fileURLToPath\s*\(\s*new\s+URL\s*\(\s*['"`][^'"`\r\n]*probe-case\.mjs['"`]/),
        symbolLocated: countMatches(code, /\blocateExportSource\s*\(|\blocateExportDeclBlock\s*\(/),
    };
}

function selftest() {
    const checks = [
        ['① srcOf 依赖被计数', analyzeRuleSource("import { srcOf } from '../_lib/health-rule-helpers.mjs';\nexport const rule255 = { test(){ var a = srcOf(enterReview); var b = srcOf(exitReview); } };"), r => r.symbol === 'rule255' && r.srcOfUses === 2],
        ['② 硬编码相对路径读取被计数', analyzeRuleSource("import { readFileSync } from 'node:fs';\nimport { fileURLToPath } from 'node:url';\nexport const rule295 = {};\nconst s = readFileSync(fileURLToPath(new URL('../../core/209-x.js', import.meta.url)), 'utf8');"), r => r.hardRelReads === 1],
        ['② 反例：已改 String(fn) 不计', analyzeRuleSource("export const rule273 = {};\nconst src = String(enterReview);"), r => r.hardRelReads === 0 && r.srcOfUses === 0],
        ['① 反例：注释里提 srcOf 不计', analyzeRuleSource("// 历史写法 srcOf(enterReview) 已迁走\nexport const rule273 = {};\nconst s = String(enterReview);"), r => r.srcOfUses === 0],
        ['③ 行号锚点字符串被计数', analyzeRuleSource("export const rule300 = {};\nconst ref = 'core/209-battle-logic.js:123';"), r => r.lineNoAnchors === 1],
        ['③ 注释文案 needle 被计数', analyzeRuleSource("export const rule301 = {};\nconst needle = '// 已修复';"), r => r.commentNeedles >= 1],
        ['③ 反例：selftest 里 .replace 的注释样例不算', analyzeRuleSource("export const rule301 = {};\nconst raw = src.replace('// [FLAG]', '// 说明');"), r => r.commentNeedles === 0],
        ['符号定位规则被标记', analyzeRuleSource("export const rule273 = {};\nconst block = locateExportDeclBlock(raw, 'enterReview');"), r => r.symbolLocated === 1],
        ['④ 探针 case 文件名硬编码被计数', analyzeRuleSource("import { fileURLToPath } from 'node:url';\nexport const rule500 = {};\nconst PROBE = fileURLToPath(new URL('../rewind-write-probe-case.mjs', import.meta.url));"), r => r.probeCaseRefs === 1],
        ['④ 反例：普通非探针 URL 不计', analyzeRuleSource("export const rule500 = {};\nconst x = fileURLToPath(new URL('../run-all.mjs', import.meta.url));"), r => r.probeCaseRefs === 0],
    ];
    let pass = 0;
    for (const [name, got, ok] of checks) {
        const good = !!ok(got);
        console.log(`${good ? '✅' : '❌'} ${name} → ${JSON.stringify(got)}`);
        if (good) pass++;
    }
    console.log(`── 自测结论：${pass}/${checks.length} ${pass === checks.length ? 'PASS' : 'FAIL'} ──`);
    if (pass !== checks.length) process.exitCode = 1;
}

function main() {
    if (process.argv.includes('--selftest')) { selftest(); return; }
    const json = process.argv.includes('--json');
    const files = fs.readdirSync(RULES_DIR).filter(f => f.endsWith('.js')).sort();
    const rows = files.map(f => ({
        file: `tests/health-rules/${f}`,
        ...analyzeRuleSource(fs.readFileSync(path.join(RULES_DIR, f), 'utf8')),
    }));
    const buckets = [
        ['① srcOf helper 依赖', r => r.srcOfUses, r => `srcOf×${r.srcOfUses}`],
        ['② 硬编码相对路径读取', r => r.hardRelReads, r => `readFileSync(fileURLToPath(new URL()))×${r.hardRelReads}`],
        ['③ 注释·行号 needle', r => r.commentNeedles + r.lineNoAnchors, r => `注释${r.commentNeedles}/行号${r.lineNoAnchors}`],
        ['④ 探针 case 文件名硬编码', r => r.probeCaseRefs, r => `fileURLToPath(new URL(…-probe-case.mjs…))×${r.probeCaseRefs}`],
    ];
    const summary = buckets.map(([label, get, fmt]) => {
        const hit = rows.filter(r => get(r) > 0);
        return { label, files: hit.length, total: hit.reduce((s, r) => s + get(r), 0), items: hit.map(r => ({ file: r.file, symbol: r.symbol, count: get(r), detail: fmt(r) })) };
    });
    const located = rows.filter(r => r.symbolLocated > 0);
    if (json) {
        console.log(JSON.stringify({ VER, scanned: rows.length, buckets: summary, symbolLocatedFiles: located.map(r => r.file) }, null, 2));
        return;
    }
    console.log('health-rules 静态锚点普查（只读，不判红；不改判据/阈值/基线/退码）');
    console.log(`扫描 tests/health-rules/*.js 共 ${rows.length} 条规则`);
    for (const s of summary) {
        const list = s.items.map(i => `${i.file.replace('tests/health-rules/', '')}(${i.symbol})×${i.count}[${i.detail}]`).join(' | ') || '无';
        console.log(`${s.label}：${s.files} 条 / ${s.total} 处 → ${list}`);
    }
    console.log(`已用符号定位（locateExportSource/locateExportDeclBlock）：${located.length} 条 → ${located.map(r => r.file.replace('tests/health-rules/', '')).join(' | ') || '无'}`);
    console.log(`结论：四类待迁候选合计 ${summary.reduce((s, x) => s + x.files, 0)} 条（去重前）；只读普查，EXIT=0`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();