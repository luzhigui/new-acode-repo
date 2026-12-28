// 干什么：跑规则回放 → 解析每条规则的 pass/fail/skip → 按**触发次数（pass+fail）**升序排 → 标出低覆盖的。
// 为什么要有它：只看「0 fail / 恒 skip 0」会漏掉一种弱覆盖 —— 一条规则 120 场里只触发 6 次，
//   它"通过"了，但它几乎没在测东西。覆盖度是体检自身质量的指标，与"恒 skip"红线互补。
// 取证结论（第 28 轮，写在这里免得以后重趟）：低覆盖规则**不是**判据坏了 ——
//   把种子数 20→40（120→240 场）后，触发数按比例增长（流云 6→15、未命中重试 11→20、
//   苦练 13→20、生生不息 15→32）。判据若真坏了，数字不会随样本放大，会停在 0 附近。
//   根因是**出场随机性**：触发次数 ≈ 20 × 「该机制所属角色出现在几个关卡」。
// 实现要点：本环境 spawnSync 启 node 子进程会 EBUSY，故改为**进程内直接 import 回放器**，
//   并拦下 console.log 收集输出；回放器失败时会 process.exit，故报告挂在 process.on('exit') 上打印。
// 退出码：默认 0（本报告性质上是对照表）。仅当某条规则**一次都没触发**（触发=0）时退 1 ——
//   那等价"恒 skip"，是真正的空转，不该静默。
// 运行：node tests/coverage-report.mjs
//      SEEDS=1,2,3 STAGES=2,4 node tests/coverage-report.mjs   （环境变量同样作用于回放器）
// V1.1.2 | 2026-12-28 线 C P1：口径回源 rule-idle-selftest 的 IDLE_WHITELIST（唯一真源，不另立名单）——
//        | 已取证登记的「结构性恒空转」规则（如 9182 圣火令主动：HEX_ACTIVE 仅 UI 拖拽产出，回放结构性不可达）
//        | 不再重复计 ❌ 空转（而是单列 ⏭ 白名单内结构性零触发）；白名单外 0 触发照旧 EXIT=1，阈值/判据一字未动。
// V1.1.1 | 2026-12-04 第93轮 #137：两种 ❌ 在本脚本 stdout 里加显眼语义标签（此前只在 one-click 翻译层区分）。
//        | 「工具没活/数据链断」=回放器输出格式变了或回放失败、结论不作数，别当规则空转；
//        | 「真0触发/空转」=规则真的一次都没判到，白挂着。标签词与 one-click MEANING 对齐。
//        | 加 --selfcheck 早退自证（挂 run-all OBSERVES，防 #136 零调用）；退码口径不变（3 种情形仍退1），
//        | WARN_RATE 与全部判据一字未动——纯呈现 + 自证。
// V1.1.0 | 2026-11-20 第31轮（移植夜间第242轮成果）：空结果/异常时打「证据块」——把被吞掉的真因点名出来，
//        | 而不是只说「格式可能变了」。走 tests/_lib/stderr-evidence.mjs 公共件（V1.1.0 补 EventBus 回退口径）。
//        | 只改呈现：退码口径不变（触发=0 仍 1、异常仍 1），WARN_RATE 与全部判据一字未动。
// V1.0.0 | 取证结论：低覆盖规则不是判据坏了 —— 放大样本后触发数按比例增长。
export const VER = 'tests/coverage-report.mjs V1.1.2';

import { readFileSync } from 'node:fs';
import { evidenceBlock } from './_lib/stderr-evidence.mjs';

// #137 --selfcheck：早退，不 import 回放器、不建树。核对两类 ❌ 标签在源码里、措辞不同、
//   退码口径未变，且与 one-click「覆盖率/空转红线」文案对齐（防翻译层与脚本层任一侧漂移）。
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

// 结构性恒空转白名单：唯一真源 = tests/rule-idle-selftest.mjs 的 IDLE_WHITELIST（只读解析，不另立名单）。
//   回放结构性不可达的规则（例如 9182 圣火令主动：HEX_ACTIVE 只由 UI 拖拽入队产出）已在那里取证登记，
//   可咬性由离线 selftest 自证；本脚本不再把它重复计成「❌ 空转」，白名单外的 0 触发仍照旧退 1。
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
        // 第31轮：真因就在手边的 lines 里（回放器的 console.error / 栈帧被进程内 import 一起收进来了），
        // 旧版只说「格式可能变了」把它扔掉，汇总层读成「工具坏了」。改成点名真因 + 证据块，仍退 1、不放行。
        console.error('[coverage] ❌ [语义:工具没活/数据链断] 没解析到任何规则结果 —— 回放器输出格式变了或回放本身失败；结论不作数（不是业务红，别当规则空转）');
        console.error(evidenceBlock(out, { n: 8, label: '回放' }));
        process.exitCode = 1;
        return;
    }
    rows.sort((a, b) => a.trig - b.trig);

    console.log(`规则覆盖度：${rows.length} 条规则 / ${total} 场（触发 = pass + fail）\n`);
    console.log('  触发   占比    pass/fail/skip    规则');
    const normName = (n) => String(n || '').replace(/^[^\p{L}\p{N}]+/u, '').replace(/[（(]回归[)）]\s*$/, '').trim();
    for (const x of rows) {
        const rate = total ? (x.trig / total * 100).toFixed(1) + '%' : '-';
        const flag = x.trig === 0 ? (IDLE_WHITELIST.has(normName(x.name)) ? ' ⏭白名单' : ' ❌') : (total && x.trig / total < WARN_RATE ? ' ⚠' : '');
        console.log(String(x.trig).padStart(5), String(rate).padStart(7),
            String(x.pass + '/' + x.fail + '/' + x.skip).padEnd(15), x.name + flag);
    }

    const zeroAll = rows.filter(x => x.trig === 0);
    const zeroExempt = zeroAll.filter(x => IDLE_WHITELIST.has(normName(x.name)));
    const zero = zeroAll.filter(x => !IDLE_WHITELIST.has(normName(x.name)));
    const thin = rows.filter(x => x.trig > 0 && total && x.trig / total < WARN_RATE);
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

// 回放器若 process.exit（有失败时），以下 import 之后的代码不会执行 —— 故报告挂在 exit 上兜底
process.on('exit', buildReport);

try {
    await import('./rules-replay.mjs');
} catch (e) {
    console.log = origLog;
    console.error('[coverage] ❌ [语义:工具没活/回放器异常] 回放器抛出异常：', e && e.message, '—— 结论不作数（不是业务红）');
    process.exitCode = 1;
}
buildReport();
