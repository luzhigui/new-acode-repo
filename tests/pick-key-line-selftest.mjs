import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/pick-key-line-selftest.mjs V1.0.0';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TARGETS = [
    'tests/run-all.mjs',
    'tests/orphan-selftest-sweep.mjs'
];
function extractPick(src, label) {
    const i = src.indexOf('function pickKeyLine');
    if (i < 0) throw new Error(label + ' 里找不到 function pickKeyLine');
    const j = src.indexOf('\n}', i);
    if (j < 0) throw new Error(label + ' 里 pickKeyLine 收尾大括号找不到');
    const body = src.slice(i, j + 2);
    try {
        return new Function(body + '; return pickKeyLine;')();
    } catch (e) {
        throw new Error(label + ' 的 pickKeyLine 无法编译：' + (e && e.message));
    }
}
function callArgs(src, openIdx) {
    let depth = 0, quote = null;
    for (let k = openIdx; k < src.length; k++) {
        const ch = src[k];
        if (quote) {
            if (ch === '\\') { k++; continue; }
            if (ch === quote) quote = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(') depth++;
        else if (ch === ')') { depth--; if (depth === 0) return src.slice(openIdx + 1, k); }
    }
    return null;
}
function argCount(argText) {
    if (argText.trim() === '') return 0;
    let depth = 0, quote = null, n = 1;
    for (let k = 0; k < argText.length; k++) {
        const ch = argText[k];
        if (quote) {
            if (ch === '\\') { k++; continue; }
            if (ch === quote) quote = null;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') { quote = ch; continue; }
        if (ch === '(' || ch === '[' || ch === '{') depth++;
        else if (ch === ')' || ch === ']' || ch === '}') depth--;
        else if (ch === ',' && depth === 0) n++;
    }
    return n;
}
const CASES = [
    { id: 'redTailPass', out: '检查开始\n❌ 规则123：fact 缺失 amount 字段（致命）\n✅ 规则124 子项通过\nexit=0', failed: true, must: '规则123' },
    { id: 'redTailStat', out: '❌ 契约偏差 3 处：attackGroup/uidA/roundStart\n统计: 100 项全过', failed: true, must: '契约偏差' },
    { id: 'redNoNeg', out: '检查开始\nRESULT: FAIL', failed: true, must: 'FAIL' },
    { id: 'greenNormal', out: '检查开始\n✅ 全部声明版本一致\nRESULT: PASS', failed: false, must: 'RESULT: PASS' },
    { id: 'greenNoArg', out: '检查开始\n✅ 全部通过\nexit=0', failed: undefined, must: 'exit=0' }
];
function auditBehavior(A, B) {
    const fails = [];
    for (const c of CASES) {
        let a, b;
        try { a = A(c.out, c.failed); b = B(c.out, c.failed); }
        catch (e) { fails.push(c.id + ' 调用抛错：' + (e && e.message)); continue; }
        if (typeof a !== 'string' || !a.length) fails.push(c.id + ' 返回空 ⇒ 摘要行无从显示');
        else if (c.failed === true && !a.includes(c.must)) {
            fails.push(c.id + ' 红路径未挑负向结论行：得「' + a + '」，应含「' + c.must + '」⇒ 红被说成绿');
        } else if (c.failed !== true && a !== c.must) {
            fails.push(c.id + ' 绿路径与旧口径不一致：得「' + a + '」，应为「' + c.must + '」⇒ 误伤');
        }
        if (a !== b) fails.push(c.id + ' 两处实现行为分叉：run-all「' + a + '」/ orphan「' + b + '」');
    }
    return fails;
}
function main() {
    console.log('=== 结论行挑选口径行为守门 ' + VER + ' ===');
    const fails = [];
    const srcs = {};
    for (const rel of TARGETS) {
        const p = path.join(root, rel);
        if (!fs.existsSync(p)) { fails.push(rel + ' 不在盘 ⇒ 守门空转'); continue; }
        srcs[rel] = fs.readFileSync(p, 'utf8');
    }
    if (fails.length) { for (const f of fails) console.log('  ❌ ' + f); return 1; }
    let A, B;
    try {
        A = extractPick(srcs[TARGETS[0]], TARGETS[0]);
        B = extractPick(srcs[TARGETS[1]], TARGETS[1]);
    } catch (e) { console.log('  ❌ ' + (e && e.message)); return 1; }
    for (const f of auditBehavior(A, B)) { console.log('  ❌ ' + f); fails.push(f); }
    for (const rel of TARGETS) {
        const src = srcs[rel];
        const re = /pickKeyLine\s*\(/g;
        let m, calls = 0, callBad = 0;
        while ((m = re.exec(src))) {
            const before = src.slice(Math.max(0, m.index - 12), m.index);
            if (/function\s*$/.test(before)) continue;   // 定义处
            if (/\bfunction\s+pickKeyLine\s*$/.test(src.slice(0, m.index).slice(-40))) continue;
            calls++;
            const args = callArgs(src, m.index + m[0].length - 1);
            const n = args === null ? -1 : argCount(args);
            if (n < 2) {
                callBad++;
                const msg = rel + ' 第 ' + (src.slice(0, m.index).split('\n').length) + ' 行 pickKeyLine 调用只传 ' + n + ' 个实参 ⇒ known-red 没传下来，红路径会退回「红说成绿」';
                fails.push(msg);
                console.log('  ❌ ' + msg);
            }
        }
        if (calls === 0) { fails.push(rel + ' 找不到任何 pickKeyLine 调用点 ⇒ 调用点检查空转（假绿）'); console.log('  ❌ ' + rel + ' 找不到任何 pickKeyLine 调用点 ⇒ 检查空转'); }
        else if (!callBad) console.log('  ✅ ' + rel + ' 调用点 ' + calls + ' 处，均传 known-red');
    }
    const degraded = function (out) {
        const lines = out.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        const hit = lines.filter(l =>
            /RESULT|MATCH|✅|❌|通过|无失败|issue|偏差|未覆盖|未触发|全过|失败|Error|exit/i.test(l));
        return (hit[hit.length - 1] || lines[lines.length - 1] || '').slice(0, 100);
    };
    const negFails = auditBehavior(degraded, degraded);
    if (!negFails.length) fails.push('负路径自证失败：退化版（无负向优先）竟没被咬住 ⇒ 本守门假绿');
    else console.log('  ✅ 负路径自证：退化版被咬住 ' + negFails.length + ' 条（红说成绿不会漏网）');
    if (fails.length) {
        console.log('RESULT: FAIL —— ' + fails.length + ' 条（明细见上方 ❌ 行）');
        return 1;
    }
    console.log('RESULT: PASS —— 红路径 ' + CASES.filter(c => c.failed === true).length
        + ' 样本全挑负向 / 绿路径 ' + CASES.filter(c => c.failed !== true).length
        + ' 样本零误伤 / 两处实现一致 / 调用点全传 known-red / 负路径自证咬住');
    return 0;
}
process.exit(main());
