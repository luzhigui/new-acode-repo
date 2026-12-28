import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/fact-render-audit.mjs V1.0.3';
const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const quiet = process.argv.includes('--quiet');
export const RE_EMIT_TYPED = /factType:\s*FACT_TYPES\.([A-Z_0-9]+)/g;
export const RE_EMIT_LITERAL = /factType:\s*'([a-zA-Z_0-9]+)'/g;
export const RE_EMIT_PUSH = /pushFact\([^,]+,\s*FACT_TYPES\.([A-Z_0-9]+)/g;
export const RE_REG = /registerFactRenderer\(FACT_TYPES\.([A-Z_0-9]+)/g;
export function readSources(root, dirs) {
    const out = [];
    for (const d of dirs) {
        const abs = path.join(root, d);
        if (!fs.existsSync(abs)) continue;
        for (const f of fs.readdirSync(abs).filter(x => x.endsWith('.js'))) {
            out.push(fs.readFileSync(path.join(abs, f), 'utf8'));
        }
    }
    return out;
}
export function collectMatches(sources, re) {
    const out = new Set();
    for (const src of sources) {
        for (const line of String(src).split(/\r?\n/)) {
            for (const m of line.matchAll(re)) {
                const v = m[1] && m[1].trim();
                if (v) out.add(v);
            }
        }
    }
    return out;
}
export function scanFactSurface(root) {
    const emit = new Set();
    const mc = readSources(root, ['modules', 'core']);
    for (const m of collectMatches(mc, RE_EMIT_TYPED)) emit.add(m);
    for (const m of collectMatches(mc, RE_EMIT_LITERAL)) emit.add(m);
    for (const m of collectMatches(readSources(root, ['modules', 'core', 'infra']), RE_EMIT_PUSH)) emit.add(m);
    const reg = collectMatches(readSources(root, ['render']), RE_REG);
    return { emit, reg };
}
function selftest() {
    const bad = [];
    const fixture = [
        "emit('factType: FACT_TYPES.ROUND_START');",
        "emit(\"factType: 'CUSTOM_FACT'\");",
        'pushFact(log, FACT_TYPES.UNIT_DEATH, data);',
        'registerFactRenderer(FACT_TYPES.ROUND_START, renderRoundStartFact);',
        'const unrelated = 1; factType: FACT_TYPES.BAD_MULTILINE'
    ].join('\n');
    const emit = new Set([
        ...collectMatches([fixture], RE_EMIT_TYPED),
        ...collectMatches([fixture], RE_EMIT_LITERAL),
        ...collectMatches([fixture], RE_EMIT_PUSH)
    ]);
    const reg = collectMatches([fixture], RE_REG);
    const wantEmit = ['ROUND_START', 'CUSTOM_FACT', 'UNIT_DEATH', 'BAD_MULTILINE'];
    if (emit.size !== wantEmit.length || wantEmit.some(x => !emit.has(x))) {
        bad.push('合成正路径：四条发射形态未全命中 ⇒ 纯 Node 抽取与 rg 不等价');
    }
    if (reg.size !== 1 || !reg.has('ROUND_START')) {
        bad.push('合成正路径：registerFactRenderer 抽取失配');
    }
    if (collectMatches([], RE_REG).size !== 0) {
        bad.push('合成空路径：空取样面竟产出非空结果');
    }
    if (bad.length) {
        console.log('❌ fact-render-audit --selftest：' + bad.join('；'));
        process.exit(1);
    }
    console.log('✅ fact-render-audit --selftest 3/3 PASS（四条发射形态 + 渲染注册 + 空取样面）');
    process.exit(0);
}
if (process.argv.includes('--selftest')) selftest();
const { emit, reg } = scanFactSurface(ROOT);
const c107 = fs.readFileSync(path.join(ROOT, 'infra/107-fact-contract.js'), 'utf8');
const contract = new Map();   // key -> { hasSpec, renderFnNull }
for (const m of c107.matchAll(/\[FACT_TYPES\.([A-Z_0-9]+)\]\s*:\s*\{([^}]*)\}/g)) {
    contract.set(m[1], { hasSpec: true, renderFnNull: /renderFn:\s*null/.test(m[2]) });
}
if (emit.size === 0 || reg.size === 0) {
    console.log('❌ 取样面塌方：发射类型 ' + emit.size + ' 个 / 渲染注册 ' + reg.size + ' 个（扫描目录/文件是否可读？）—— 结论作废，不判绿');
    process.exit(1);
}
const red = [];    // 渲染时必炸
const warn = [];   // 不炸但体检对不上
for (const t of [...emit].sort()) {
    const c = contract.get(t);
    if (!c) {
        if (reg.has(t)) warn.push(t);
        else red.push(t);
    } else if (!c.renderFnNull && !reg.has(t)) {
        red.push(t);
    }
}
const deadContract = [...contract.keys()].filter(t => !emit.has(t));
if (!quiet) {
    console.log(`── fact 渲染差集审计 ──`);
    console.log(`发射类型 ${emit.size} 个 | 107 契约 ${contract.size} 条 | 渲染注册 ${reg.size} 条`);
    if (red.length) {
        console.log(`\n❌ 会炸「未知渲染类型」的 ${red.length} 个：${red.join('、')}`);
        console.log(`   → 补 107 契约（renderFn: null 走合法静默）或在 render/411 注册渲染器`);
    }
    if (warn.length) {
        console.log(`\n⚠ 已注册但 107 缺契约（体检对不上账）：${warn.join('、')}`);
    }
    if (!quiet && deadContract.length) {
        console.log(`\n（提示：107 有契约但全仓零发射的死条目 ${deadContract.length} 个，不挡提交）`);
    }
}
if (red.length) process.exit(1);
console.log(`✅ fact 渲染差集审计通过（${emit.size} 个发射类型全部可渲染/合法静默，警告 ${warn.length}）`);
