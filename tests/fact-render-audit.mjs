// V1.0.3 | 2026-12-28 看板 #488：去掉外部 `rg` 二进制依赖（无 rg 环境 gateSet 内取样面塌方恒红），
//   改纯 Node 按原目录/原正则逐行扫描（与 rg -o 单行语义等价），补 --selftest 合成牙；判据/阈值/退码/基线零改。
// V1.0.2 | 2026-12-19 #232：① ROOT 改 fileURLToPath（原 new URL().pathname 在 Windows 得 /D:/...%20... 拼出双盘符 ENOENT 恒红，§6.13 抽取器自瞎）；② 补 emit/reg 非空下限（rg 缺失时二者塌成 0 假绿，§6.7 相等自证塌方）。判据/阈值/退码/基线一字未动。
// V1.0.0 | 2026-12-08 第336轮：补 VER 与版本日志行，纳入版本漂移自检纳管（本件 2026-12-08 新增却漏登记，断言⑩报孤儿）。
// tests/fact-render-audit.mjs — fact 渲染差集审计（2026-12-08 事故后新增常驻审计）
// 起因：M97 弟子批次发了 factType: SECT_BOND 但 107 契约与 411 渲染注册都没登记，
//   跑批测不出（跑批不渲染）、语法检查测不出（不是错误状态，是集合里少一个元素），
//   只有浏览器渲染到那条 fact 才炸「未知渲染类型」——把差集做成机械挡死。
// 判据（照抄 render/406-fact-registry.js:92-99 的 dispatch 真逻辑）：
//   发射了 ∧ 107 无契约                          → 红（渲染时必炸）
//   发射 ∧ 107 契约 renderFn 非 null ∧ 未注册    → 红（渲染时必炸）
//   发射 ∧ 107 契约 renderFn: null              → 绿（契约声明的合法静默）
//   发射 ∧ 无契约但已 registerFactRenderer       → 警告（不炸，但体检对不上账）
// 用法：node tests/fact-render-audit.mjs            （全量）
//       node tests/fact-render-audit.mjs --quiet    （只输出结论行）
//       node tests/fact-render-audit.mjs --selftest （合成牙，不碰真树）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// V1.0.1 | 2026-12-19 #232：ROOT 用 new URL().pathname 在 Windows 得到 /D:/...%20...（含 URL 编码空格），
//   path.resolve 再拼出 D:\D:\... 双盘符 ⇒ ENOENT 恒红（§6.13 抽取器自瞎·Windows 路径分隔符失配）。改走 fileURLToPath。
export const VER = 'tests/fact-render-audit.mjs V1.0.3';

const ROOT = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const quiet = process.argv.includes('--quiet');

// 原 rg -o 的四条单行正则（逐行 matchAll，捕获组 1 即 -r '$1' 的输出）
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
    // pushFact(log, FACT_TYPES.X, ...) 形态（infra/102 pushFact 的第二参）
    for (const m of collectMatches(readSources(root, ['modules', 'core', 'infra']), RE_EMIT_PUSH)) emit.add(m);
    // render/ 里 registerFactRenderer(FACT_TYPES.X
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

// ── 1/3. 发射集与渲染注册集（纯 Node，无外部二进制依赖） ──
const { emit, reg } = scanFactSurface(ROOT);

// ── 2. 107 契约集：[FACT_TYPES.X]: { ... renderFn: null ... } ──
const c107 = fs.readFileSync(path.join(ROOT, 'infra/107-fact-contract.js'), 'utf8');
const contract = new Map();   // key -> { hasSpec, renderFnNull }
for (const m of c107.matchAll(/\[FACT_TYPES\.([A-Z_0-9]+)\]\s*:\s*\{([^}]*)\}/g)) {
    contract.set(m[1], { hasSpec: true, renderFnNull: /renderFn:\s*null/.test(m[2]) });
}

// ── 3.5 取样面非空下限（§6.7 相等自证塌方 / §7 工具没活）：emit/reg 塌成 0 ⇒ 差集空 ⇒ 假绿。
//   取样塌方必须响，不许静默通过（#488 后已不因缺 rg 而触发）。
if (emit.size === 0 || reg.size === 0) {
    console.log('❌ 取样面塌方：发射类型 ' + emit.size + ' 个 / 渲染注册 ' + reg.size + ' 个（扫描目录/文件是否可读？）—— 结论作废，不判绿');
    process.exit(1);
}

// ── 4. 差集裁决 ──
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

// ── 5. 107 契约/106 枚举有无悬空（登记了但没人发=死条目，仅提示） ──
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
