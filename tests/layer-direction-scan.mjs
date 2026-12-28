import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripCommentsMapped } from './_lib/static-truth-slice.mjs';
export const VER = 'tests/layer-direction-scan.mjs V0.4.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..');
const BASELINE_FILE = path.join(here, 'layer-direction-baseline.json');
const RANK = {
    infra: 0,
    core: 1,
    'modules-mechanic': 2,
    'modules-facility': 2,
    render: 3,
    player: 4,
    ui: 5,
    fx: 5,
    tools: 6,
    tests: 9,
    scripts: 9
};
const OBSERVER = 9;
const CHAIN_OUT = 6; // tools
const RANK_NOTE = {
    infra: '地基：不依赖任何层',
    core: '引擎：只依赖 infra（不认具体英雄/表现）',
    'modules-mechanic': '机制：可依赖 core',
    'modules-facility': '表现设施（如音频）：与机制同 rank，被表现层依赖是合法的向下',
    render: '渲染：可读 core/modules 的纯函数与枚举；不得依赖 fx/player/ui',
    player: '播放器：可编排 render/fx；不得依赖 ui/tools',
    ui: 'UI：薄外壳，最高层之一',
    fx: '特效：最高层之一（与 ui 并列），可读 render 等下层',
    tools: '离线工具/打包器：链外旁支，可读全仓；链内不得依赖它',
    tests: '体检：观察者，豁免',
    scripts: '脚本：观察者，豁免'
};
const DIR_LAYER = {
    infra: 'infra', core: 'core', render: 'render', player: 'player',
    fx: 'fx', ui: 'ui', tools: 'tools', tests: 'tests', scripts: 'scripts'
};
const MODULE_FACILITY = new Set([
    '304-audio-manager.js', // 音频播放：纯表现设施
    '303-error-capture.js', // 错误面板：诊断设施（归此仅为语义清晰）
    '361-error-capture-data.js', // 错误捕获切片/报告数据层：303 的从属设施，归 facility 防机制↔设施环
    '332-career-log.js'    // 生涯记录运行时：本地存储读写设施，不属于英雄机制
]);
function layerOf(absFile) {
    const seg = path.relative(ROOT, absFile).split(path.sep).join('/').split('/');
    if (seg.length < 2) return null;
    if (seg[0] === 'modules') return MODULE_FACILITY.has(seg[1]) ? 'modules-facility' : 'modules-mechanic';
    return DIR_LAYER[seg[0]] || null;
}
const relOf = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');
function extractStaticDeps(code) {
    const clean = stripCommentsMapped(code).code;
    const patterns = [
        { re: /^[ \t]*import[ \t]*\{[^}]*\}[ \t\r\n]*from[ \t\r\n]*['"]([^'"]+)['"]/gm, kind: 'named' },
        { re: /^[ \t]*import[ \t\r\n]+\*[ \t\r\n]+as[ \t\r\n]+[\w$]+[ \t\r\n]*from[ \t\r\n]*['"]([^'"]+)['"]/gm, kind: 'namespace' },
        { re: /^[ \t]*import[ \t\r\n]+[\w$]+[ \t\r\n]*(?:,[ \t\r\n]*\{[^}]*\})?[ \t\r\n]*from[ \t\r\n]*['"]([^'"]+)['"]/gm, kind: 'default' },
        { re: /^[ \t]*import[ \t\r\n]*['"]([^'"]+)['"]/gm, kind: 'side-effect' },
        { re: /^[ \t]*export[ \t\r\n]*(?:\*|\{[^}]*\})[ \t\r\n]*from[ \t\r\n]*['"]([^'"]+)['"]/gm, kind: 're-export' }
    ];
    const found = [];
    patterns.forEach(({ re, kind }, prio) => {
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(clean))) {
            found.push({
                spec: m[1], index: m.index, end: m.index + m[0].length,
                line: clean.slice(0, m.index).split('\n').length,
                crossLine: m[0].includes('\n'), kind, prio
            });
        }
    });
    found.sort((a, b) => a.index - b.index || a.prio - b.prio);
    const deps = [];
    let lastEnd = -1;
    for (const f of found) {
        if (f.index < lastEnd) continue;
        deps.push({ spec: f.spec, line: f.line, kind: f.kind, crossLine: f.crossLine });
        lastEnd = f.end;
    }
    return deps;
}
export function extractSelfCheck() {
    const issues = [];
    const sample = [
        "// import { bogus } from '../evil.js';",
        "import { A, ", "         B } from '../infra/102-core-utils.js';",
        "import Def, { C,",
        "              D } from '../core/201-config-5v5.js';",
        "export { E,",
        "         F } from '../render/401-fact-renderer.js';",
        "import * as NS from '../fx/608-fx-manager.js';",
        "import '../ui/702-main-5v5-test.js';",
        ''
    ].join('\n');
    let deps;
    try { deps = extractStaticDeps(sample); }
    catch (e) { return [`解析器自证抛错：${e.message}`]; }
    const specs = deps.map(d => d.spec);
    const want = [
        '../infra/102-core-utils.js', '../core/201-config-5v5.js',
        '../render/401-fact-renderer.js', '../fx/608-fx-manager.js',
        '../ui/702-main-5v5-test.js'
    ];
    if (specs.length !== want.length || want.some((s, i) => specs[i] !== s)) {
        issues.push(`解析器自证失败：应解析 ${want.length} 条依赖且顺序一致，实得 ${JSON.stringify(specs)}`);
    }
    const cross = deps.filter(d => d.crossLine).length;
    if (cross !== 3) issues.push(`解析器自证失败：跨行语句应有 3 条，实得 ${cross}`);
    const kinds = deps.map(d => d.kind).join(','); if (kinds !== 'named,default,re-export,namespace,side-effect') issues.push(`解析器自证失败：五形态归属应为 named,default,re-export,namespace,side-effect，实得 ${kinds}`); if (specs.includes('../evil.js')) issues.push('解析器自证失败：注释里的 import 被误判为真实依赖');
    if (deps[0] && deps[0].line !== 2) issues.push(`解析器自证失败：首条跨行 import 行号应为 2，实得 ${deps[0].line}`);
    return issues;
}
const SKIP_DIRS = new Set(['node_modules', '.git', 'vendor', '展示与CG', '文件汇总20260730', '.workbuddy', 'assets', 'docs']);
function walk(dir, acc) {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
    for (const e of ents) {
        if (e.isDirectory()) {
            if (SKIP_DIRS.has(e.name)) continue;
            if (e.name.startsWith('.')) continue;
            walk(path.join(dir, e.name), acc);
        } else if (/\.(js|mjs)$/.test(e.name)) {
            acc.push(path.join(dir, e.name));
        }
    }
    return acc;
}
export function collect() {
    const files = walk(ROOT, []).filter(f => !!layerOf(f));
    const edges = [];
    const unresolved = [];
    for (const f of files) {
        const fromLayer = layerOf(f);
        let code;
        try { code = fs.readFileSync(f, 'utf8'); } catch { continue; }
        for (const d of extractStaticDeps(code)) {
            if (!d.spec.startsWith('.')) continue;
            const targetAbs = path.resolve(path.dirname(f), d.spec);
            if (!fs.existsSync(targetAbs)) {
                unresolved.push({ from: relOf(f), line: d.line, spec: d.spec });
                continue;
            }
            const toLayer = layerOf(targetAbs);
            if (!toLayer) continue;
            edges.push({
                from: relOf(f), fromLayer, to: relOf(targetAbs), toLayer,
                line: d.line, kind: d.kind, spec: d.spec, crossLine: !!d.crossLine
            });
        }
    }
    return { files, edges, unresolved };
}
export function judgeReverse(edges) {
    const out = [];
    for (const e of edges) {
        if (e.fromLayer === e.toLayer) continue;
        const rf = RANK[e.fromLayer], rt = RANK[e.toLayer];
        if (rf === OBSERVER) continue;                 // 观察者豁免
        if (rt === CHAIN_OUT && rf !== CHAIN_OUT) {    // 链内依赖链外工具
            out.push({ ...e, why: '链内层依赖链外工具 tools（工具可读全仓，反向不可）' });
            continue;
        }
        if (rf > rt && rt !== CHAIN_OUT) continue;     // 合法：上层读下层（rank 大 → rank 小）
        if (rf < rt) {                                  // 下层指向更高层 = 反向
            out.push({ ...e, why: `反向：${e.fromLayer}(rank ${rf}) → ${e.toLayer}(rank ${rt})` });
        }
    }
    return out;
}
export function findLayerCycles(edges) {
    const adj = {};
    for (const e of edges) {
        if (e.fromLayer === e.toLayer) continue;
        if (RANK[e.fromLayer] === OBSERVER || RANK[e.toLayer] === OBSERVER) continue;
        (adj[e.fromLayer] = adj[e.fromLayer] || new Set()).add(e.toLayer);
    }
    const nodes = Object.keys(RANK).filter(l => RANK[l] !== OBSERVER);
    for (const e of edges) {
        if (!(e.fromLayer in adj)) adj[e.fromLayer] = adj[e.fromLayer] || new Set();
    }
    let index = 0;
    const idx = {}, low = {}, onStack = {}, stack = [], sccs = [];
    const strong = (v) => {
        idx[v] = low[v] = index++;
        stack.push(v); onStack[v] = true;
        for (const w of (adj[v] || [])) {
            if (idx[w] === undefined) { strong(w); low[v] = Math.min(low[v], low[w]); }
            else if (onStack[w]) { low[v] = Math.min(low[v], idx[w]); }
        }
        if (low[v] === idx[v]) {
            const comp = [];
            let w;
            do { w = stack.pop(); onStack[w] = false; comp.push(w); } while (w !== v);
            if (comp.length > 1) sccs.push(comp.sort());
        }
    };
    for (const n of nodes) if (idx[n] === undefined) strong(n);
    return sccs.map(comp => {
        const set = new Set(comp);
        const inner = edges.filter(e => set.has(e.fromLayer) && set.has(e.toLayer) && e.fromLayer !== e.toLayer);
        return { layers: comp, edges: inner };
    });
}
function matrix(edges) {
    const cell = {};
    for (const e of edges) {
        const k = e.fromLayer + '→' + e.toLayer;
        cell[k] = (cell[k] || 0) + 1;
    }
    return cell;
}
function edgeId(e) { return `${e.from} -> ${e.to}`; }
function cycleKey(c) { return c.edges.map(edgeId).sort().join(' | '); }
function emptyBaseline() { return { version: 1, knownReverse: [], knownCycles: [] }; }
function loadBaseline(file) {
    if (!fs.existsSync(file)) return { data: emptyBaseline(), error: null, exists: false };
    try {
        const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
        return {
            data: {
                version: raw.version || 1,
                knownReverse: Array.isArray(raw.knownReverse) ? raw.knownReverse.filter(x => typeof x === 'string') : [],
                knownCycles: Array.isArray(raw.knownCycles)
                    ? raw.knownCycles.filter(x => Array.isArray(x) && x.every(y => typeof y === 'string')).map(x => [...x].sort())
                    : []
            },
            error: null,
            exists: true
        };
    } catch (e) {
        return { data: emptyBaseline(), error: e.message, exists: true };
    }
}
function saveBaseline(file, rev, cycles) {
    const knownReverse = [...new Set(rev.map(edgeId))].sort();
    const knownCycles = [...new Set(cycles.map(cycleKey))]
        .map(k => k.split(' | ').sort())
        .sort((a, b) => a.join('|').localeCompare(b.join('|')));
    const out = {
        version: 1,
        note: '分层依赖扫描的存量基线：只登记本文件生成时已知的 A 类反向边与 B 类环。新增问题由 tests/layer-direction-scan.mjs --enforce 拦截；还清旧账后用 --update-baseline 收缩本文件。边 ID 不含行号，避免改代码行数就失效。',
        knownReverse,
        knownCycles
    };
    fs.writeFileSync(file, JSON.stringify(out, null, 2) + '\n', 'utf8');
    return out;
}
function diffAgainstBaseline(rev, cycles, baseline) {
    const knownRev = new Set(baseline.knownReverse || []);
    const currentRev = new Set(rev.map(edgeId));
    const knownCycleKeys = new Set((baseline.knownCycles || []).map(ids => [...ids].sort().join(' | ')));
    const currentCycleKeys = new Set(cycles.map(cycleKey));
    return {
        newReverse: rev.filter(e => !knownRev.has(edgeId(e))),
        newCycles: cycles.filter(c => !knownCycleKeys.has(cycleKey(c))),
        staleReverse: [...knownRev].filter(id => !currentRev.has(id)),
        staleCycles: [...knownCycleKeys].filter(k => !currentCycleKeys.has(k))
    };
}
export function findRefs(targetRel) {
    const targetAbs = path.resolve(ROOT, targetRel);
    const hits = { imports: [], html: [], manifest: [] };
    const jsFiles = walk(ROOT, []).filter(f => !!layerOf(f));
    for (const f of jsFiles) {
        let code;
        try { code = fs.readFileSync(f, 'utf8'); } catch { continue; }
        for (const d of extractStaticDeps(code)) {
            if (!d.spec.startsWith('.')) continue;
            if (path.resolve(path.dirname(f), d.spec) === targetAbs) {
                hits.imports.push({ file: relOf(f), line: d.line, kind: d.kind });
            }
        }
    }
    const htmlFiles = [];
    const walkHtml = (dir) => {
        let ents;
        try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
        for (const e of ents) {
            if (e.isDirectory()) {
                if (SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
                walkHtml(path.join(dir, e.name));
            } else if (/\.html?$/.test(e.name)) htmlFiles.push(path.join(dir, e.name));
        }
    };
    walkHtml(ROOT);
    const stem = targetRel.split('/').pop();
    for (const f of htmlFiles) {
        let text;
        try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
        text.split('\n').forEach((ln, i) => {
            const clean = ln.replace(/\?[^"']*/g, ''); // 剥 ?v= 缓存串
            if (clean.includes(stem)) hits.html.push({ file: relOf(f), line: i + 1, text: ln.trim().slice(0, 120) });
        });
    }
    const manifest = path.join(ROOT, 'tools/8007-ai-pack-config.js');
    if (fs.existsSync(manifest)) {
        fs.readFileSync(manifest, 'utf8').split('\n').forEach((ln, i) => {
            if (ln.includes(stem)) hits.manifest.push({ file: 'tools/8007-ai-pack-config.js', line: i + 1, text: ln.trim() });
        });
    }
    return hits;
}
export function selfCheck(files, edges, cell, crossLineCount) {
    const issues = extractSelfCheck();
    if (files.length < 150) issues.push(`只扫到 ${files.length} 个文件（下限 150）—— 目录遍历或层映射已腐烂`);
    if (edges.length < 450) issues.push(`只解析到 ${edges.length} 条边（下限 450）—— import 解析器已腐烂，A/B 类恒 0 条与不跑同形`);
    const pairCount = Object.keys(cell).filter(k => !k.endsWith(k.split('→')[0])).length;
    if (pairCount < 6) issues.push(`跨层边对只识别到 ${pairCount} 组（下限 6）—— 层映射失效`);
    if (!(crossLineCount > 0)) issues.push('跨行 import 语句解析到 0 条 —— 多行解析能力已腐烂（V0.3.0 漏报时的形态）');
    return issues;
}
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
    const enforce = process.argv.includes('--enforce');
    const asJson = process.argv.includes('--json');
    const updateBaseline = process.argv.includes('--update-baseline');
    const noBaseline = process.argv.includes('--no-baseline');
    const refsIdx = process.argv.indexOf('--refs');
    if (refsIdx > 0 && process.argv[refsIdx + 1]) {
        const target = process.argv[refsIdx + 1].replace(/^\.\//, '');
        const h = findRefs(target);
        if (asJson) {
            console.log(JSON.stringify({ target, ...h }, null, 2));
        } else {
            console.log(`=== 反向引用：${target} ===`);
            console.log(`  JS import / re-export：${h.imports.length} 处`);
            for (const x of h.imports) console.log(`    ${x.file}:${x.line}  (${x.kind})`);
            console.log(`  HTML <script>/<link>：${h.html.length} 处`);
            for (const x of h.html) console.log(`    ${x.file}:${x.line}  ${x.text}`);
            console.log(`  tools/106 打包清单：${h.manifest.length} 处`);
            for (const x of h.manifest) console.log(`    ${x.file}:${x.line}  ${x.text}`);
            console.log(`  ── 合计 ${h.imports.length + h.html.length + h.manifest.length} 处引用点`);
            console.log('  注：三类都要改，漏 HTML 入口 = 线上白屏，漏 106 = AI 包缺文件。');
        }
        process.exit(0);
    }
    const { files, edges, unresolved } = collect();
    const rev = judgeReverse(edges);
    const cycles = findLayerCycles(edges);
    const cell = matrix(edges);
    const crossLineCount = edges.filter(e => e.crossLine).length;
    const selfIssues = selfCheck(files, edges, cell, crossLineCount);
    const baselineLoad = noBaseline
        ? { data: emptyBaseline(), error: null, exists: false }
        : loadBaseline(BASELINE_FILE);
    const baseline = baselineLoad.data;
    const diff = diffAgainstBaseline(rev, cycles, baseline);
    const baselineIssues = baselineLoad.error
        ? [`基线文件无法解析（${path.basename(BASELINE_FILE)}）：${baselineLoad.error}`]
        : [];
    if (updateBaseline) {
        if (selfIssues.length) {
            console.log('拒绝写基线：自证断言未通过，当前扫描结果不可信');
            for (const s of selfIssues) console.log('  ✗ ' + s);
            process.exit(1);
        }
        const saved = saveBaseline(BASELINE_FILE, rev, cycles);
        console.log(`已写入基线 ${path.relative(ROOT, BASELINE_FILE)}：反向 ${saved.knownReverse.length} 条 / 环 ${saved.knownCycles.length} 组`);
        process.exit(0);
    }
    const hasProblem = diff.newReverse.length || diff.newCycles.length || selfIssues.length || baselineIssues.length;
    if (asJson) {
        console.log(JSON.stringify({
            ver: VER,
            files: files.length,
            crossLineImports: crossLineCount,
            edges,
            reverse: rev,
            cycles,
            selfIssues,
            unresolved,
            baseline: {
                file: noBaseline ? null : path.relative(ROOT, BASELINE_FILE),
                loaded: !noBaseline && baselineLoad.exists && !baselineLoad.error,
                knownReverse: baseline.knownReverse.length,
                knownCycles: baseline.knownCycles.length,
                newReverse: diff.newReverse.length,
                newCycles: diff.newCycles.length,
                staleReverse: diff.staleReverse,
                staleCycles: diff.staleCycles,
                error: baselineLoad.error
            }
        }, null, 2));
    } else {
        const order = ['infra', 'core', 'modules-mechanic', 'modules-facility', 'render', 'player', 'ui', 'fx', 'tools', 'tests', 'scripts'];
        const ABBR = { infra: 'inf', core: 'cor', 'modules-mechanic': 'mec', 'modules-facility': 'fac', render: 'ren', player: 'ply', ui: 'ui', fx: 'fx', tools: 'tol', tests: 'tst', scripts: 'scr' };
        const W = 6;
        console.log('=== ' + VER + ' ===');
        console.log(`扫描 ${files.length} 文件 / 静态依赖边 ${edges.length} 条（其中跨行 import ${crossLineCount} 条）/ 未解析路径 ${unresolved.length} 条`);
        console.log('判据真源：09 架构铁律 第6条 + 03 架构终态蓝图 原则6（ui/fx → player → render/modules → core → infra，无环无反向）');
        console.log(noBaseline
            ? '基线：已禁用（--no-baseline，按全量判定）'
            : `基线：${path.relative(ROOT, BASELINE_FILE)}（${baselineLoad.exists ? (baselineLoad.error ? '解析失败' : `存量反向 ${baseline.knownReverse.length} / 环 ${baseline.knownCycles.length}`) : '不存在，按全量判定'}）`);
        console.log('\n=== 层间依赖矩阵（行 import 列）===');
        for (const a of order) {
            const total = order.reduce((s, b) => s + (cell[a + '→' + b] || 0), 0);
            if (!total) continue;
            const row = order.map(b => (cell[a + '→' + b] ? String(cell[a + '→' + b]) : '·').padStart(W));
            console.log(a.padEnd(18) + row.join('') + '  | ' + total);
        }
        console.log(''.padEnd(18) + order.map(b => ABBR[b].padStart(W)).join(''));
        console.log(`\n=== A 类：反向依赖（下层 import 上层 / 链内读工具）共 ${rev.length} 条（存量 ${rev.length - diff.newReverse.length} / 新增 ${diff.newReverse.length}）===`);
        if (!rev.length) console.log('  （无）');
        const newRevIds = new Set(diff.newReverse.map(edgeId));
        for (const v of rev) {
            const mark = newRevIds.has(edgeId(v)) ? '[新增]' : '[存量]';
            console.log(`  ${mark} ${v.from}:${v.line}  →  ${v.to}   [${v.why}]`);
        }
        console.log(`\n=== B 类：层级循环依赖 共 ${cycles.length} 组（存量 ${cycles.length - diff.newCycles.length} / 新增 ${diff.newCycles.length}）===`);
        if (!cycles.length) console.log('  （无）');
        const newCycleKeys = new Set(diff.newCycles.map(cycleKey));
        for (const c of cycles) {
            const mark = newCycleKeys.has(cycleKey(c)) ? '[新增]' : '[存量]';
            console.log(`  ${mark} [${c.layers.join(' ↔ ')}] 环上共 ${c.edges.length} 条边`);
            for (const e of c.edges) console.log(`    ${e.from}:${e.line}  →  ${e.to}`);
        }
        if (unresolved.length) {
            console.log(`\n=== 未解析路径 ${unresolved.length} 条（断链或动态拼接；断链另见 123static-scan 第2类）===`);
            for (const u of unresolved) console.log(`  ${u.from}:${u.line}  →  ${u.spec}`);
        }
        if (diff.staleReverse.length || diff.staleCycles.length) {
            console.log('\n=== 基线陈旧（代码里已不存在，建议 --update-baseline 收缩）===');
            for (const id of diff.staleReverse) console.log(`  - 反向：${id}`);
            for (const k of diff.staleCycles) console.log(`  - 环：${k}`);
        }
        console.log(`\n=== 自证断言 共 ${selfIssues.length + baselineIssues.length} 条 ===`);
        if (!selfIssues.length && !baselineIssues.length) console.log('  （通过：解析器五形态/跨行能力、文件数/边数/跨层边对均在下限之上，基线可解析）');
        for (const s of selfIssues) console.log('  ✗ ' + s);
        for (const s of baselineIssues) console.log('  ✗ ' + s);
        console.log(enforce
            ? `\n模式：ENFORCE（只拦新增：反向 ${diff.newReverse.length} 条 / 环 ${diff.newCycles.length} 组；自证或基线损坏也红）`
            : '\n模式：REPORT（只报不拦，退出码 0）—— 新增问题为 0 后切 --enforce');
    }
    if (enforce && hasProblem) process.exit(1);
}
