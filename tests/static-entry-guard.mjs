#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';
export const VER = 'tests/static-entry-guard.mjs V1.0.0';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function auditStaticEntry({ html, entry, monitor }) {
    const fails = [];
    const htmlCode = String(html || '')
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/^\s*\/\/.*$/gm, '');
    const entryCode = stripComments(String(entry || ''));
    const monitorCode = stripComments(String(monitor || ''));
    const bindAt = htmlCode.indexOf("getElementById('btnModeStatic')");
    const awaitAt = htmlCode.indexOf('await initMonitor()');
    if (bindAt < 0) fails.push('A：120 里找不到静态按钮绑定 ⇒ 入口丢了');
    if (awaitAt < 0) fails.push('A：120 里找不到 await initMonitor() ⇒ 取样面变了，先修守门');
    if (bindAt >= 0 && awaitAt >= 0 && bindAt > awaitAt) {
        fails.push('A：静态按钮绑在 await initMonitor() 之后 ⇒ 回潮：又要等 160 个规则模块才能点');
    }
    if (/^\s*import\s*\{[^}]*initMonitor[^}]*\}\s*from\s*'\.\/9002health-monitor\.js'/m.test(htmlCode)) {
        fails.push('B：120 又改回静态 import 9002health-monitor.js ⇒ 顶层 await 会阻塞按钮绑定');
    }
    if (!/import\s*\(\s*'\.\/9002health-monitor\.js'\s*\)/.test(htmlCode)) {
        fails.push('B：120 没有动态 import 9002health-monitor.js ⇒ 运行时规则装载路径断了');
    }
    if (!/from\s*'\.\/9004static-scan\.js'/.test(entryCode)) {
        fails.push('C：静态入口没有 import 9004static-scan.js ⇒ 扫描能力断了');
    }
    if (/from\s*['"]\.\/9002health-monitor\.js['"]/.test(entryCode)) {
        fails.push('C：静态入口 import 了 9002health-monitor.js ⇒ 解耦失效，又会等 160 个模块');
    }
    if (!/setInterval|心跳/.test(entryCode)) {
        fails.push('C：静态入口没有等待心跳 ⇒ 手机端「慢」与「卡死」又分不清了');
    }
    if (/btnModeStatic/.test(monitorCode)) {
        fails.push('D：121 里仍有 btnModeStatic 引用 ⇒ 双绑定或残留变量');
    }
    if (/from\s*'\.\/9004static-scan\.js'/.test(monitorCode)) {
        fails.push('D：121 仍 import 9004static-scan.js ⇒ 静态实现又抄回第二份');
    }
    if (!/coverage\s*:/.test(monitorCode)) fails.push('E：报告缺 coverage 字段 ⇒ 自动化读不到覆盖口径');
    if (!/COVERAGE_GAP/.test(monitorCode)) fails.push('E：报告缺 COVERAGE_GAP 结论 ⇒ 覆盖不足无法判定');
    if (!/覆盖不足/.test(monitorCode)) fails.push('E：报告头不显形「覆盖不足」⇒ 又会把没覆盖写成没问题');
    return fails;
}
export function selfTest() {
    const fails = [];
    const good = {
        html: [
            "<script type=\"module\">",
            "document.getElementById('btnModeStatic').addEventListener('click', async () => {",
            "  const { runQuickStatic } = await import('./9180static-entry.js');",
            "  await runQuickStatic();",
            "});",
            "const { initMonitor } = await import('./9002health-monitor.js');",
            "await initMonitor();",
            "</script>"
        ].join('\n'),
        entry: [
            "import { runStaticScan, SCAN_FILES } from './9004static-scan.js';",
            "const timer = setInterval(() => {}, 2000);"
        ].join('\n'),
        monitor: [
            "coverage: { registered: 160, skip: 0 },",
            "verdict: x ? 'COVERAGE_GAP' : 'OK'",
            "metaDiv.textContent = '⚠ 覆盖不足：本次结论不代表没有问题';"
        ].join('\n')
    };
    if (auditStaticEntry(good).length) {
        fails.push('正路径：合规样本本应全绿，实得 ' + JSON.stringify(auditStaticEntry(good)));
    }
    const mutate = (patch, why) => {
        const r = auditStaticEntry({ ...good, ...patch });
        if (!r.length) fails.push('负路径「' + why + '」竟没报 ⇒ 假绿');
    };
    mutate({ html: good.html.replace(
        /document\.getElementById\('btnModeStatic'\)[\s\S]*?\}\);\n/, '')
        .replace('await initMonitor();',
            "await initMonitor();\ndocument.getElementById('btnModeStatic').addEventListener('click', () => {});") },
        '静态按钮绑在 await 之后');
    mutate({ html: good.html.replace("const { initMonitor } = await import('./9002health-monitor.js');",
        "import { initMonitor } from './9002health-monitor.js';") },
        '120 静态 import 121');
    mutate({ entry: good.entry + "\nimport { x } from './9002health-monitor.js';" }, '静态入口 import 121');
    mutate({ entry: good.entry.replace(/const timer = setInterval[^\n]*/, '') }, '静态入口丢心跳');
    mutate({ monitor: good.monitor + "\nif (btnModeStatic) btnModeStatic.addEventListener('click', () => {});" }, '121 双绑定');
    mutate({ monitor: good.monitor + "\nimport { runStaticScan } from './9004static-scan.js';" }, '121 抄回静态实现');
    mutate({ monitor: good.monitor.replace(/coverage[^\n]*\n/, '').replace(/verdict[^\n]*\n/, '') }, '报告缺 coverage');
    mutate({ monitor: good.monitor.replace('覆盖不足', '覆盖良好') }, '报告头不显形覆盖不足');
    return fails;
}
function main() {
    if (process.argv.includes('--self-test')) {
        const fails = selfTest();
        if (fails.length) {
            console.log('❌ 静态入口守门自证失败 ' + fails.length + ' 处：');
            for (const f of fails) console.log('  · ' + f);
            return 1;
        }
        console.log('✅ 静态入口守门自证 9 条全过（A 顺序 / B 动态 import / C 依赖链与心跳 / D 无双绑定 / E 覆盖口径）');
        return 0;
    }
    const read = (rel) => {
        try { return fs.readFileSync(path.join(ROOT, rel), 'utf8'); }
        catch (e) { return null; }
    };
    const src = {
        html: read('tests/9001test-runner.html'),
        entry: read('tests/9180static-entry.js'),
        monitor: read('tests/9002health-monitor.js')
    };
    for (const [k, v] of Object.entries(src)) {
        if (v == null) { console.log('⚠ 守卫前提失效：读不到 ' + k); return 2; }
    }
    const fails = auditStaticEntry(src);
    if (fails.length) {
        console.log('❌ 静态入口约束失守 ' + fails.length + ' 处：');
        for (const f of fails) console.log('  · ' + f);
        return 1;
    }
    console.log('✅ 静态入口约束 PASS（静态体检不等规则装载 / 无双绑定 / 报告显形覆盖缺口）');
    return 0;
}
if (process.argv[1] && /static-entry-guard\.mjs$/.test(process.argv[1])) process.exit(main());
