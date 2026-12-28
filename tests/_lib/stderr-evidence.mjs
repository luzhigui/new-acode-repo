export const VER = 'tests/_lib/stderr-evidence.mjs V1.1.0';
const NOISE_HEAD = /^\[EventBus\]|^\(node:\d+\)/;
const NOISE_ANY = [
    'MODULE_TYPELESS_PACKAGE_JSON',
    'Reparsing as ES module',
    'ExperimentalWarning',
    'DeprecationWarning',
    '--trace-warnings',
    'UnhandledPromiseRejectionWarning',
    'To eliminate this warning'
];
const CAUSE_RE = /(^|:\s*)(Error|TypeError|ReferenceError|RangeError|SyntaxError|EvalError):|状态字段未注册|对照器异常|Cannot find module|MODULE_NOT_FOUND|未在 core\/218/;
const EVENTBUS_THROW_RE = /^\[EventBus\].*监听器执行出错/;
export function stripNoise(text) {
    return String(text == null ? '' : text).split(/\r?\n/)
        .map(s => s.trim())
        .filter(s => s && !NOISE_HEAD.test(s) && !NOISE_ANY.some(k => s.includes(k)));
}
export function eventBusThrowLines(text) {
    return String(text == null ? '' : text).split(/\r?\n/)
        .map(s => s.trim())
        .filter(s => EVENTBUS_THROW_RE.test(s));
}
export function pickCause(text) {
    const kept = stripNoise(text);
    for (let i = kept.length - 1; i >= 0; i--) {
        if (CAUSE_RE.test(kept[i])) return kept[i];
    }
    const busLines = eventBusThrowLines(text);
    if (busLines.length) return busLines[busLines.length - 1];
    return '';
}
export function tailLines(text, n = 8) {
    const kept = [];
    for (const l of stripNoise(text)) {
        if (kept.length && kept[kept.length - 1] === l) continue; // 只折相邻重复，不改顺序
        kept.push(l);
    }
    return kept.slice(-n).map(s => '    ' + s.slice(0, 200)).join('\n');
}
export function evidenceBlock(text, opts = {}) {
    const n = opts.n || 8;
    const label = opts.label || '回放';
    const cause = pickCause(text);
    const tail = tailLines(text, n);
    const out = [];
    if (cause) out.push('   ↳ 真因（已剥噪，取最后一条终止原因）：', '    ' + cause.slice(0, 200));
    if (tail) out.push('   ↳ ' + label + ' stderr 尾部 ' + n + ' 行（已剥噪' + (cause ? '，含真因' : '') + '）：', tail);
    if (!cause && !tail) out.push('   ↳ ' + label + ' 无可用 stderr —— 崩溃点在 stdout 侧或信号终止，需人工复查');
    return out.join('\n');
}
export function selftestEvidence(log = console.log) {
    const teeth = [];
    const T = (name, ok) => teeth.push({ name, ok: !!ok });
    const fx = [
        '[EventBus] 信号 "afterDamageApplied" 的监听器执行出错: ReferenceError: A is not defined',
        '(node:31587) [MODULE_TYPELESS_PACKAGE_JSON] Warning: Module type of file is not specified',
        'To eliminate this warning, add "type": "module" to /workspace/repo/package.json.',
        'Error: [core/218] 状态字段未注册（小昭·姊）：_butterflyEverAttached',
        '    at assertStateFullyRegistered (file:///workspace/repo/core/218-state-keys.js:504:15)',
        'Error: Cannot find module /workspace/repo/modules/999-missing.js'
    ].join('\n');
    const kept = stripNoise(fx);
    const has = s => kept.some(l => l.includes(s));
    T('A1 [EventBus] 行被剥', !has('[EventBus]'));
    T('A2 (node:N) 告警行被剥', !has('(node:31587)'));
    T('A3 告警续行（To eliminate this warning）被剥', !has('To eliminate this warning'));
    T('A4 真因行保留', has('状态字段未注册'));
    T('A5 栈帧保留（真因落点）', has('218-state-keys.js:504'));
    T('A6 empty / null 不抛且为空', stripNoise('').length === 0 && stripNoise(null).length === 0);
    T('A7 pickCause 取最后一条终止原因（不是头一条）', pickCause(fx).includes('Cannot find module'));
    T('A8 纯 node 噪声时 pickCause 返回空串（不伪造）', pickCause('(node:1) [MODULE_TYPELESS_PACKAGE_JSON] Warning: y') === '');
    T('A9 tailLines 取尾不取头且顺序保持', tailLines(['l1', 'l2', 'l3', 'l4'].join('\n'), 2) === '    l3\n    l4');
    T('A10 tailLines 超长行截 200 字', tailLines('x'.repeat(500), 1) === '    ' + 'x'.repeat(200));
    T('A11 evidenceBlock 纯噪声时明确说无可用', evidenceBlock('(node:1) [MODULE_TYPELESS_PACKAGE_JSON] Warning: y').includes('无可用 stderr'));
    T('A12 evidenceBlock 有真因时先点名真因', /真因（已剥噪/.test(evidenceBlock(fx)));
    T('A13 相邻重复行折叠（不折非相邻）', (() => {
        const src = ['a', 'a', 'b', 'a'].join('\n');
        return tailLines(src, 8) === '    a\n    b\n    a';
    })());
    const onlyBus = '[EventBus] 信号 "afterDamageApplied" 的监听器执行出错: ReferenceError: A is not defined\n    at submitOnHitEffects (core/216:271)';
    T('A14 只有 EventBus 抛错行时回退为真因（不让真凶变噪声）', pickCause(onlyBus).includes('A is not defined'));
    T('A15 有更深真因时不回退 EventBus 行（夜间口径仍优先）', pickCause(fx).includes('Cannot find module') && !pickCause(fx).includes('A is not defined'));
    const bad = teeth.filter(t => !t.ok);
    for (const t of teeth) log((t.ok ? '  ✓ ' : '  ✗ ') + t.name);
    log(bad.length ? '结论：' + bad.length + ' 项自证失败'
        : '结论：' + teeth.length + '/' + teeth.length + ' 自证通过（剥噪四类 / 取最后一条真因 / 空与纯噪声不伪造 / 取尾有序 / 超长截断 / 相邻重复折叠 / EventBus 回退兜底）');
    return bad.length ? 1 : 0;
}
const isDirect = process.argv[1] && process.argv[1].endsWith('stderr-evidence.mjs');
if (isDirect) {
    process.exit(selftestEvidence() ? 1 : 0);
}
