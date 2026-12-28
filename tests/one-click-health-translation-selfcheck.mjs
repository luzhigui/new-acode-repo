export const VER = 'tests/one-click-health-translation-selfcheck.mjs V1.3.1';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const RA = path.join(ROOT, 'tests', 'run-all.mjs');
const OCH = path.join(ROOT, 'tests', 'one-click-health.mjs');
const OUT = path.join(ROOT, 'tests', 'output', 'one-click-health-report.html');
const runall = fs.readFileSync(RA, 'utf8');
const och = fs.readFileSync(OCH, 'utf8');
const entryNames = [];
for (const m of runall.matchAll(/\{\s*name:\s*'([^']+)'/g)) entryNames.push(m[1]);
const selfcheckMounted = /\{\s*name:\s*'一键报告selfcheck',\s*script:\s*'tests\/one-click-health\.mjs',\s*args:\s*\['--selfcheck'\]/.test(runall);
if (!selfcheckMounted) {
    console.error('❌ 挂载守卫：run-all 未挂「一键报告selfcheck」——one-click 的自检会变成零调用的孤儿（#136 同款复发）');
}
const coverageSelfcheckMounted = /\{\s*name:\s*'覆盖率语义自检',\s*script:\s*'tests\/coverage-report\.mjs',\s*args:\s*\['--selfcheck'\]/.test(runall);
if (!coverageSelfcheckMounted) {
    console.error('❌ 挂载守卫：run-all 未挂「覆盖率语义自检」——coverage 两类❌语义自证会变成零调用孤儿（#136 同款复发）');
}
const meaningKeys = [];
for (const m of och.matchAll(/^\s*'([^']+)':\s*\{/gm)) meaningKeys.push(m[1]);
function meaningKey(line) {
    for (const k of meaningKeys) if (line.includes(k)) return k;
    return '其他';
}
const uncovered = entryNames.filter(n => meaningKey(n) === '其他');
console.log(`[静态预检] run-all 条目 ${entryNames.length} 条，MEANING 表 ${meaningKeys.length} 条，会翻成“其他”的条目 ${uncovered.length} 条：`);
for (const u of uncovered) console.log('  其他 ←', u);
let otherCardCount = null, dynamicNote = '';
if (fs.existsSync(OUT)) {
    const html = fs.readFileSync(OUT, 'utf8');
    otherCardCount = (html.match(/class="title">其他/g) || []).length;
    dynamicNote = `报告里“其他”标题数 = ${otherCardCount}`;
} else {
    dynamicNote = '无现成报告可读（本自检不另跑一遍，避免第二份真相）';
}
console.log('[报告段]' + dynamicNote);
if (otherCardCount > 0) {
    console.log('⚠ 人话翻译覆盖度不足：报告里还有 ' + otherCardCount + ' 项翻成“其他”，请补 MEANING 表。');
} else if (otherCardCount === 0) {
    console.log('✅ 人话翻译覆盖度 OK：报告里无“其他”标题。');
}
if (uncovered.length > 0) {
    console.log('建议：为以上 ' + uncovered.length + ' 条条目补 MEANING 表项，避免翻成“其他”。');
}
if (otherCardCount > 0 || uncovered.length > 0) {
    console.log('提示：MEANING 表需补项（静态预检 ' + uncovered.length + ' 条未覆盖' + (otherCardCount != null ? '，报告“其他”' + otherCardCount + ' 条' : '') + '）。');
}
process.exit(0);
