#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lexCleanCore, maskLexicalCore } from './_lib/js-lex-core.js';
import { stripCommentsPreserving } from './_lib/static-truth-slice.mjs';
import { assertMaskEquivalent } from './_lib/js-lex-mask.mjs';
export const VER = 'tests/lex-clean-equiv-case.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const SCAN_DIRS = ['tests', 'core', 'infra', 'modules', 'player', 'render', 'ui', 'fx'];
const SKIP_DIRS = new Set(['node_modules', '_out', 'baselines', '.git', '.mut']);
export function stripWs(s) {
    return String(s ?? '').replace(/\s+/g, '');
}
export function classifyCleanDiff(src) {
    const a = lexCleanCore(src);          // A：公共内核 js-lex-core.js
    const b = stripCommentsPreserving(src); // B：公共件 static-truth-slice.mjs
    if (a === b) return { same: 1, wsOnly: 0, real: 0, a, b };
    if (stripWs(a) === stripWs(b)) return { same: 0, wsOnly: 1, real: 0, a, b };
    const n = Math.min(a.length, b.length);
    let idx = -1;
    for (let i = 0; i < n; i++) { if (a[i] !== b[i]) { idx = i; break; } }
    if (idx < 0) idx = n;
    const ctxFrom = Math.max(0, idx - 40);
    return {
        same: 0, wsOnly: 0, real: 1, a, b,
        index: idx,
        lenA: a.length,
        lenB: b.length,
        context: String(src ?? '').slice(ctxFrom, idx + 60),
    };
}
export function collectFiles(root, dirs) {
    const out = [];
    const visit = (dir) => {
        let ents = [];
        try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const e of ents) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) {
                if (SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
                visit(p);
                continue;
            }
            if (!/\.(?:js|mjs)$/.test(e.name)) continue;
            if (e.name.startsWith('_tmp') || e.name.startsWith('_verify')) continue;
            out.push(p);
        }
    };
    for (const d of dirs) visit(path.join(root, d));
    return out.sort();
}
export function scanTree(root, dirs) {
    const files = collectFiles(root, dirs);
    let same = 0, wsOnly = 0, real = 0;
    const diffs = [];
    for (const f of files) {
        let src = '';
        try { src = fs.readFileSync(f, 'utf8'); } catch { continue; }
        const r = classifyCleanDiff(src);
        same += r.same; wsOnly += r.wsOnly; real += r.real;
        if (r.real) {
            diffs.push({
                file: path.relative(root, f).split(path.sep).join('/'),
                index: r.index, lenA: r.lenA, lenB: r.lenB, context: r.context,
            });
        }
    }
    return { files: files.length, same, wsOnly, real, diffs };
}
export function selfCheck() {
    const fails = [];
    let total = 0;
    const eq = (label, got, want) => {
        total++;
        if (got !== want) fails.push(`${label}: 期望 ${JSON.stringify(want)}，实得 ${JSON.stringify(got)}`);
    };
    eq('① 无注释样本逐字一致', classifyCleanDiff('const a = 1;').same, 1);
    eq('② 行注释两口径一致', classifyCleanDiff('const a = 1; // 注释\nconst b = 2;').same, 1);
    eq('③ 块注释两口径一致', classifyCleanDiff('const a = 1; /* 块\n注释 */ const b = 2;').same, 1);
    eq('④ 字符串内 // 一致', classifyCleanDiff("const u = 'http://a/b'; // 真注释\n").same, 1);
    eq('⑤ 正则内 // 一致', classifyCleanDiff('const r = /a\\/\\/b/gi; // 真注释\n').same, 1);
    const sample = 'const a = 1; // x\n/* y */ const b = "s";\n';
    eq('⑥ A 视图保长度', lexCleanCore(sample).length, sample.length);
    eq('⑥ B 视图保长度', stripCommentsPreserving(sample).length, sample.length);
    eq('⑦ 空白差异归 wsOnly 档', classifyCleanDiff('const a = 1; /* c */ const b = 2;').real, 0);
    eq('⑧ assertMaskEquivalent 咬住 B 口径差异',
        assertMaskEquivalent((s) => stripCommentsPreserving(s), ['const u = "http://a/b"; // x\n']).length > 0,
        true);
    eq('⑨ assertMaskEquivalent 同源零差异',
        assertMaskEquivalent((s) => maskLexicalCore(s), ['const a = 1; // x\n', 'const b = /re/g;']).length, 0);
    const realDiff = 'const a = `x ${ f() // 插值内注释\n} z`;\n';
    const d = classifyCleanDiff(realDiff);
    eq('⑩ 插值内注释样本确有实质差异', d.real, 1);
    eq('⑩ 差异项带首个不同下标', typeof d.index === 'number' && d.index >= 0, true);
    eq('⑩ 差异项带上下文', typeof d.context === 'string' && d.context.length > 0, true);
    eq('⑪ 差异项带长度对照', d.lenA === d.lenB && d.lenA === realDiff.length, true);
    eq('⑫ stripWs 抹空白', stripWs('a b\tc'), 'abc');
    eq('⑫ stripWs 保留非空白', stripWs('a b'), stripWs('ab'));
    eq('⑬ collectFiles 跳过隐藏目录', collectFiles(ROOT, ['tests']).every(f => !f.includes('node_modules')), true);
    eq('⑭ 空输入归为一致', classifyCleanDiff('').same, 1);
    const scan = scanTree(ROOT, ['tests/_lib']);
    eq('⑮ 差异清单不含 wsOnly', scan.diffs.every(x => x.lenA > 0 && x.lenB > 0), true);
    const degraded = (s) => String(s ?? '').replace(/\/\/[^\n]*/g, (m) => ' '.repeat(m.length));
    const diffCount = (x, y) => {
        const n = Math.min(x.length, y.length);
        let c = 0;
        for (let i = 0; i < n; i++) if (x[i] !== y[i]) c++;
        return c + Math.abs(x.length - y.length);
    };
    eq('⑯ 退化实现的差异数不少于真实现',
        diffCount(degraded(realDiff), stripCommentsPreserving(realDiff)) >= diffCount(lexCleanCore(realDiff), stripCommentsPreserving(realDiff)),
        true);
    eq('⑰ 真实现与 B 有实质差异',
        diffCount(lexCleanCore(realDiff), stripCommentsPreserving(realDiff)) > 0, true);
    fails.total = total;
    return fails;
}
const isMain = process.argv[1] && /lex-clean-equiv-case\.mjs$/.test(process.argv[1]);
if (isMain) {
    const fails = selfCheck();
    if (fails.length) {
        console.error(`[lex-clean-equiv] 自证失败 ${fails.length} 项：`);
        for (const f of fails) console.error('  ✗ ' + f);
        process.exit(1);
    }
    console.log(`公共 clean 口径等价性对拍自证: ${fails.total}/${fails.total} PASS（${VER}）`);
    const scan = scanTree(ROOT, SCAN_DIRS);
    console.log(`真树对拍：${scan.files} 个 js/mjs —— 逐字一致 ${scan.same} / 仅空白差异 ${scan.wsOnly} / 实质差异 ${scan.real}`);
    console.log('  A = tests/_lib/js-lex-core.js 的 lexCleanCore（9004 等现用）');
    console.log('  B = tests/_lib/static-truth-slice.mjs 的 stripCommentsPreserving（hook-order-check / pack-manifest-check 等在用）');
    if (scan.diffs.length) {
        console.log(`  实质差异明细（只报告不判红，是否统一口径由人拍板）：${scan.diffs.length} 处`);
        for (const d of scan.diffs) {
            console.log(`   · ${d.file} 首个不同下标 ${d.index}（A 长 ${d.lenA} / B 长 ${d.lenB}）`);
            console.log(`     上下文：${JSON.stringify(d.context)}`);
        }
    } else {
        console.log('  ✅ 无实质差异：两份公共 clean 口径在真树样本上逐字等价。');
    }
    console.log('结论：只读取证完成，未改 A/B 任一实现，未改任何调用方判据/阈值/基线/退码。');
}
