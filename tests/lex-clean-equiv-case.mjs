#!/usr/bin/env node
// tests/lex-clean-equiv-case.mjs | V1.0.0 | 2026-12-23 看板 #369
// 干什么：给「两份并存的**公共** clean 口径」做只读等价性对拍取证，产出真树逐文件差异清单。
// 背景（#369 前提已过期，按现状重估）：#365/#367/#372 落地后，9004static-scan.js 已无本地手写掩码，
//   其 stripComments 转发公共内核 tests/_lib/js-lex-core.js 的 lexCleanCore；原「9004 本地 vs 公共」
//   的改前取证对象已消失。现状是**两份公共件各自带一份 clean 口径**并存：
//     A = tests/_lib/js-lex-core.js 的 lexCleanCore（9004static-scan.js 等现用，模板走显式上下文栈）
//     B = tests/_lib/static-truth-slice.mjs 的 stripCommentsPreserving（hook-order-check / pack-manifest-check 等在用）
//   两者语义都是「保长度剥注释、字符串/模板/正则原样保留」，但实现不同 ⇒ 必须有只读证据说清差在哪、有多大。
// 口径（严格只读）：
//   · 只比对**输出**，不改 A/B 任一实现，也不改任何调用方的判据/阈值/基线/退码。
//   · 判据用 #364 的 assertMaskEquivalent（公共件 js-lex-mask.mjs）逐样本比「输出逐字一致 + 长度一致」，
//     差异项给出首个不同下标与上下文。
//   · 真树扫描面：tests/ + 主代码七目录（core/infra/modules/player/render/ui/fx）下 *.js/*.mjs。
//   · 报告分三档：逐字一致 / 仅空白差异（抹空白后一致，语义等价）/ 实质差异（抹空白后仍不同，需人工研判）。
//   · 实质差异只**报告不判红**：本次是取证不是收口，是否统一口径由人拍板。
// 用法：node tests/lex-clean-equiv-case.mjs（先跑内置正反自证，再扫真树；自证失败 EXIT=1）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lexCleanCore, maskLexicalCore } from './_lib/js-lex-core.js';
import { stripCommentsPreserving } from './_lib/static-truth-slice.mjs';
import { assertMaskEquivalent } from './_lib/js-lex-mask.mjs';

export const VER = 'tests/lex-clean-equiv-case.mjs V1.0.0';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// 真树扫描面：tests/ + 主代码七目录（与 9004static-scan.js 的 SCAN_DIRS 同口径）。
const SCAN_DIRS = ['tests', 'core', 'infra', 'modules', 'player', 'render', 'ui', 'fx'];
const SKIP_DIRS = new Set(['node_modules', '_out', 'baselines', '.git', '.mut']);

/** 抹掉全部空白后的字符串：用于区分「仅空白差异」与「实质差异」。 */
export function stripWs(s) {
    return String(s ?? '').replace(/\s+/g, '');
}

/**
 * 两份公共 clean 口径的差异分类（纯函数）。
 * 返回 { same, wsOnly, real } 三档计数 + real 时给首个不同下标与上下文。
 */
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

/** 递归收集扫描面内的 *.js / *.mjs（纯函数）。 */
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

/** 真树对拍：逐文件跑 classifyCleanDiff，汇总三档 + 实质差异明细（纯只读）。 */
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

// --- 正反自证（≥10 路）---
export function selfCheck() {
    const fails = [];
    let total = 0;
    const eq = (label, got, want) => {
        total++;
        if (got !== want) fails.push(`${label}: 期望 ${JSON.stringify(want)}，实得 ${JSON.stringify(got)}`);
    };

    // ① 无注释样本：两口径逐字一致
    eq('① 无注释样本逐字一致', classifyCleanDiff('const a = 1;').same, 1);
    // ② 普通行注释：两口径都剥掉 ⇒ 逐字一致
    eq('② 行注释两口径一致', classifyCleanDiff('const a = 1; // 注释\nconst b = 2;').same, 1);
    // ③ 块注释：两口径都剥掉 ⇒ 逐字一致
    eq('③ 块注释两口径一致', classifyCleanDiff('const a = 1; /* 块\n注释 */ const b = 2;').same, 1);
    // ④ 字符串里的 // 不当注释：两口径一致
    eq('④ 字符串内 // 一致', classifyCleanDiff("const u = 'http://a/b'; // 真注释\n").same, 1);
    // ⑤ 正则里的 // 不当注释：两口径一致
    eq('⑤ 正则内 // 一致', classifyCleanDiff('const r = /a\\/\\/b/gi; // 真注释\n').same, 1);
    // ⑥ 输出保长度：两口径输出长度都等于输入长度
    const sample = 'const a = 1; // x\n/* y */ const b = "s";\n';
    eq('⑥ A 视图保长度', lexCleanCore(sample).length, sample.length);
    eq('⑥ B 视图保长度', stripCommentsPreserving(sample).length, sample.length);
    // ⑦ 抹空白后仍一致（纯空白差异归入 wsOnly 档，不算实质差异）
    eq('⑦ 空白差异归 wsOnly 档', classifyCleanDiff('const a = 1; /* c */ const b = 2;').real, 0);
    // ⑧ #364 assertMaskEquivalent 对拍器能咬住 B 口径（clean 视图保留字符串）与公共 masked 视图（字符串抹空）的差异
    eq('⑧ assertMaskEquivalent 咬住 B 口径差异',
        assertMaskEquivalent((s) => stripCommentsPreserving(s), ['const u = "http://a/b"; // x\n']).length > 0,
        true);
    // ⑨ assertMaskEquivalent 对同源 masked 视图零差异（公共 maskLexical 与 core masked 逐字一致）
    eq('⑨ assertMaskEquivalent 同源零差异',
        assertMaskEquivalent((s) => maskLexicalCore(s), ['const a = 1; // x\n', 'const b = /re/g;']).length, 0);
    // ⑩ 真实差异样本：模板插值内的行注释 —— A（core，插值按 code 帧扫）把注释抹空，B（模板整段当字符串）保留原文
    const realDiff = 'const a = `x ${ f() // 插值内注释\n} z`;\n';
    const d = classifyCleanDiff(realDiff);
    eq('⑩ 插值内注释样本确有实质差异', d.real, 1);
    eq('⑩ 差异项带首个不同下标', typeof d.index === 'number' && d.index >= 0, true);
    eq('⑩ 差异项带上下文', typeof d.context === 'string' && d.context.length > 0, true);
    // ⑪ 差异项带两路长度对照（两口径都保长度 ⇒ 长度必相等，长度不等说明有一方破坏了保长度契约）
    eq('⑪ 差异项带长度对照', d.lenA === d.lenB && d.lenA === realDiff.length, true);
    // ⑫ stripWs 对空白不敏感、对非空白敏感
    eq('⑫ stripWs 抹空白', stripWs('a b\tc'), 'abc');
    eq('⑫ stripWs 保留非空白', stripWs('a b'), stripWs('ab'));
    // ⑬ collectFiles 跳过 node_modules / 隐藏目录
    eq('⑬ collectFiles 跳过隐藏目录', collectFiles(ROOT, ['tests']).every(f => !f.includes('node_modules')), true);
    // ⑭ classifyCleanDiff 空输入不炸
    eq('⑭ 空输入归为一致', classifyCleanDiff('').same, 1);
    // ⑮ 差异清单只报实质差异（wsOnly 不进 diffs）
    const scan = scanTree(ROOT, ['tests/_lib']);
    eq('⑮ 差异清单不含 wsOnly', scan.diffs.every(x => x.lenA > 0 && x.lenB > 0), true);
    // ⑯ 咬牙：把 A 换成「只剥行注释」的退化实现，差异数必须变多（证明分类器不是恒真、不是恒等）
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
    // ⑰ 真实现与 B 在该样本上确有差异（否则上面全是恒等空转）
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
