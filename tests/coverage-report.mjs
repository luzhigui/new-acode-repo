export const VER = 'tests/coverage-report.mjs V1.1.3';
import { readFileSync } from 'node:fs';
import { evidenceBlock } from './_lib/stderr-evidence.mjs';
if (process.argv.includes('--selfcheck')) {
    const src = readFileSync(new URL(import.meta.url), 'utf8');
    const oc = readFileSync(new URL('./one-click-health.mjs', import.meta.url), 'utf8');
    const errs = [];
    if (!/工具没活\/数据链断/.test(src)) errs.push('S1 缺「工具没活/数据链断」标签（无规则结果分支）');
    if (!/真0触发\/空转/.test(src)) errs.push('S2 缺「真0触发/空转」标签（zero 分支）');
    if (!/回放器抛出异常/.test(src)) errs.push('S3 缺异常分支标签');
    const exit1 = (src.match(/process\.exitCode\s*=\s*1/g) || []).length;
    if (exit1 < 3) errs.push('S4 退码口径漂移：exitCode=1 仅 ' + exit1 + ' 处（应 3：无结果/0触发/异常）');
    const ocLine = (oc.match(/'覆盖率\/空转红线':\s*\{[^\n]*/) || [''])[0];
    if (!/没解析到任何规则结果/.test(ocLine)) errs.push('S5 one-click 文案缺「数据链断」语义');
    if (!/全程未触发/.test(ocLine)) errs.push('S6 one-click 文案缺「0触发空转」语义');
    if (errs.length) { errs.forEach(e => console.error('❌ ' + e)); process.exit(1); }
    console.log('RESULT: PASS —— coverage 语义自证 6/6（3标签 + 退码口径 + one-click 文案对齐2证）');
    process.exit(0);
}
const WARN_RATE = 0.10; // 触发率低于 10% 列为「覆盖偏薄」
function loadIdleWhitelist() {
    const names = new Set();
    try {
        const src = readFileSync(new URL('./rule-idle-selftest.mjs', import.meta.url), 'utf8');
        const block = src.match(/const IDLE_WHITELIST = \[([\s\S]*?)\n\];/);
        if (block) for (const m of block[1].matchAll(/name:\s*'([^']+)'/g)) names.add(m[1].replace(/[（(]回归[)）]\s*$/, '').trim());
    } catch (e) { /* 读不到白名单 = 不放宽：全部照旧当 0 触发红 */ }
    return names;
}
const IDLE_WHITELIST = loadIdleWhitelist();
const lines = [];
const origLog = console.log.bind(console);
console.log = (...a) => { lines.push(a.map(String).join(' ')); };
let printed = false;
function buildReport() {
    if (printed) return;
    printed = true;
    console.log = origLog;
    const out = lines.join('\n');
    const totalM = out.match(/规则回放自检：(\d+)\s*场/);
    const total = totalM ? Number(totalM[1]) : 0;
    const rows = [];
    for (const line of lines) {
        const m = line.match(/^(.+?)\(回归\)\s+pass=(\d+) fail=(\d+) skip=(\d+)/);
        if (!m) continue;
        const pass = Number(m[2]), fail = Number(m[3]), skip = Number(m[4]);
        rows.push({ name: m[1].trim(), pass, fail, skip, trig: pass + fail });
    }
    if (!rows.length) {
        console.error('[coverage] ❌ [语义:工具没活/数据链断] 没解析到任何规则结果 —— 回放器输出格式变了或回放本身失败；结论不作数（不是业务红，别当规则空转）');
        console.error(evidenceBlock(out, { n: 8, label: '回放' }));
        process.exitCode = 1;
        return;
    }
    rows.sort((a, b) => a.trig - b.trig);
    const normName = (n) => String(n || '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/[（(]回归[)）]\s*$/, '').trim();
    const zeroAll = rows.filter(x => x.trig === 0);
    const zeroExempt = zeroAll.filter(x => IDLE_WHITELIST.has(normName(x.name)));
    const zero = zeroAll.filter(x => !IDLE_WHITELIST.has(normName(x.name)));
    const thin = rows.filter(x => x.trig > 0 && total && x.trig / total < WARN_RATE);
    // V1.1.3：判红（行内 ❌ 来自 rules-replay 的 fail>0 且未转交）与零触发（空转）必须分列计数，
    //          否则报告一眼看过去会把「规则判红」误读成「覆盖缺口」（#490/#497 已连续两轮误读）。
    const redAll = rows.filter(x => /^❌/.test(x.name));
    const transferAll = rows.filter(x => /^⚠️/.test(x.name));
    console.log(`规则覆盖度：${rows.length} 条规则 / ${total} 场（触发 = pass + fail）`);
    console.log(`  · 判红 ${redAll.length} 条（规则自身 fail>0）  · 已转交 ${transferAll.length} 条  · 零触发 ${zeroAll.length} 条  · 覆盖偏薄 ${thin.length} 条`);
    console.log('  （行内 ❌ = 判红；行尾 ⏭白名单 = 结构性零触发；行尾 ⚠ = 覆盖偏薄）\n');
    console.log('  触发   占比    pass/fail/skip    规则');
    for (const x of rows) {
        const rate = total ? (x.trig / total * 100).toFixed(1) + '%' : '-';
        const flag = x.trig === 0 ? (IDLE_WHITELIST.has(normName(x.name)) ? ' ⏭白名单' : ' ❌') : (total && x.trig / total < WARN_RATE ? ' ⚠' : '');
        console.log(String(x.trig).padStart(5), String(rate).padStart(7),
            String(x.pass + '/' + x.fail + '/' + x.skip).padEnd(15), x.name + flag);
    }
    if (zeroExempt.length) {
        console.log(`\n⏭ 白名单内结构性零触发 ${zeroExempt.length} 条（rule-idle-selftest 已取证登记，不算空转；不改退码）：`);
        for (const x of zeroExempt) console.log('   · ' + x.name);
    }
    if (thin.length) {
        console.log(`\n⚠ 覆盖偏薄（触发率 < ${WARN_RATE * 100}%）${thin.length} 条 ——`
            + ' 经放大样本取证属"机制本身罕见"，非判据失效；要提高覆盖就加大 SEEDS（触发数按比例增长）');
        for (const x of thin) console.log('   · ' + x.name + '（' + x.trig + '/' + total + '）');
    }
    if (zero.length) {
        console.log(`\n❌ [语义:真0触发/空转] 全程未触发 ${zero.length} 条（等价恒 skip，规则白挂着）：`);
        for (const x of zero) console.log('   · ' + x.name);
        process.exitCode = 1;
    }
    console.log('\n提示：加大样本 SEEDS=1,2,...,40 node tests/coverage-report.mjs');
}
process.on('exit', buildReport);
try {
    await import('./rules-replay.mjs');
} catch (e) {
    console.log = origLog;
    console.error('[coverage] ❌ [语义:工具没活/回放器异常] 回放器抛出异常：', e && e.message, '—— 结论不作数（不是业务红）');
    process.exitCode = 1;
}
buildReport();
