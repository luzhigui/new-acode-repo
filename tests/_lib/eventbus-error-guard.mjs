export const VER = 'tests/_lib/eventbus-error-guard.mjs V1.0.1';
const MARK_BUS = '[EventBus]';
const MARK_THROW = '监听器执行出错';
function toLine(args) {
    return args.map(a => {
        if (a instanceof Error) return `${a.name}: ${a.message}`;
        if (typeof a === 'string') return a;
        try { return JSON.stringify(a); } catch { return String(a); }
    }).join(' ');
}
export function isEventBusListenerError(line) {
    if (typeof line !== 'string') return false;
    return line.includes(MARK_BUS) && line.includes(MARK_THROW);
}
export function summarizeEventBusErrors(lines) {
    const seen = new Set();
    const uniq = [];
    for (const raw of lines || []) {
        const line = String(raw).replace(/\s*\r?\n\s*/g, ' ').trim();
        if (!line || seen.has(line)) continue;
        seen.add(line);
        uniq.push(line);
    }
    return { count: (lines || []).length, unique: uniq };
}
export function formatEventBusErrors(lines) {
    const { count, unique } = summarizeEventBusErrors(lines);
    if (count === 0) return '';
    const head = `❌ 引擎信号处理抛错 ${count} 次（${unique.length} 种，被 EventBus 吞掉、未计入失败前）：`;
    const body = unique.slice(0, 6).map(l => '   ↳ ' + (l.length > 160 ? l.slice(0, 160) + '…' : l));
    if (unique.length > 6) body.push(`   ↳ …另 ${unique.length - 6} 种`);
    return [head, ...body].join('\n');
}
export function installEventBusErrorTrap(sink = console) {
    const errors = [];
    const origError = sink.error ? sink.error.bind(sink) : console.error.bind(console);
    sink.error = (...args) => {
        const line = toLine(args);
        if (isEventBusListenerError(line)) errors.push(line);
        return origError(...args);
    };
    return {
        get count() { return errors.length; },
        drain() { return errors.splice(0, errors.length); },
        peek() { return errors.slice(); },
        restore() { sink.error = origError; }
    };
}
export function runSelfTest() {
    const fails = [];
    const ok = (cond, desc) => { if (!cond) fails.push(desc); };
    const real = `${MARK_BUS} 信号 "afterDamageApplied" 的监听器执行出错: ReferenceError: A is not defined`;
    ok(isEventBusListenerError(real) === true, '① 真样本应命中');
    ok(isEventBusListenerError(`[EventBus] 信号 "afterDamageApplied" 的异步监听器执行出错: Error: x`) === true, '② 异步变体应命中');
    ok(isEventBusListenerError('[EventBus] 已注册 12 个信号') === false, '③ 普通 EventBus 日志不得命中');
    ok(isEventBusListenerError('ReferenceError: A is not defined') === false, '④ 裸异常行不得命中（必须带 EventBus 标记）');
    ok(isEventBusListenerError('') === false, '⑤ 空串不得命中');
    ok(isEventBusListenerError(null) === false, '⑥ null 不得命中');
    const sum = summarizeEventBusErrors([real, real, 'other']);
    ok(sum.count === 3, '⑦ 原始次数按传入条数统计');
    ok(sum.unique.length === 2, '⑧ 去重后 2 条');
    ok(sum.unique[0] === real, '⑨ 保序（首条仍是真样本）');
    const logs = [];
    const fakeSink = { error: (...a) => logs.push(a.join(' ')) };
    const trap = installEventBusErrorTrap(fakeSink);
    fakeSink.error('[EventBus] 信号 "x" 的监听器执行出错: ReferenceError: A is not defined');
    fakeSink.error('[EventBus] 无关日志');
    ok(trap.count === 1, '⑩ 陷阱只记抛错行');
    ok(logs.length === 2, '⑪ 原输出透传（不吞日志）');
    const drained = trap.drain();
    ok(drained.length === 1 && trap.count === 0, '⑫ drain 取走即清空');
    trap.restore();
    fakeSink.error('[EventBus] 信号 "y" 的监听器执行出错: Error: z');
    ok(trap.count === 0, '⑬ restore 后不再记录');
    ok(formatEventBusErrors([]) === '', '⑭ 无错误时不出证据块');
    ok(formatEventBusErrors([real]).startsWith('❌ 引擎信号处理抛错 1 次'), '⑮ 有错误时证据块带计数');
    if (fails.length) {
        console.error('❌ eventbus-error-guard 自证失败：\n  ' + fails.join('\n  '));
        return { total: 15, fails };
    }
    console.log('✅ eventbus-error-guard 自证 15/15（真样本/异步变体/不误咬/去重保序/透传/drain/restore/空输入）');
    return { total: 15, fails };
}
const isDirect = process.argv[1] && process.argv[1].endsWith('eventbus-error-guard.mjs');
if (isDirect) {
    if (process.argv.includes('--selftest')) {
        const { fails } = runSelfTest();
        process.exit(fails.length ? 1 : 0);
    }
    console.log('用法: node tests/_lib/eventbus-error-guard.mjs --selftest');
    process.exit(0);
}
