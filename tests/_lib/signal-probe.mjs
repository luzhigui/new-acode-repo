import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/_lib/signal-probe.mjs V1.1.0';
export function createSignalProbe(o) {
    const bus = o.bus;
    const signal = o.signal;
    const priority = o.priority === undefined ? 9999 : o.priority;
    const key = o.key || 'SIGNAL_PROBE_' + signal;
    const onData = o.onData || null;
    const state = { count: 0, registrations: 0, ensureCalls: 0, lastData: null };
    const listener = (data) => {
        state.count++;
        state.lastData = data;
        if (onData) onData(data);
    };
    function ensure() {
        state.ensureCalls++;
        const before = bus._listeners && bus._listeners[signal] ? bus._listeners[signal].length : -1;
        bus.on(signal, priority, listener, key);
        const after = bus._listeners && bus._listeners[signal] ? bus._listeners[signal].length : -1;
        if (after > before) state.registrations++;
    }
    return {
        ensure,
        get count() { return state.count; },
        get registrations() { return state.registrations; },   // > 1 即证明确实被 clearAll 清过
        get ensureCalls() { return state.ensureCalls; },
        get lastData() { return state.lastData; },
        state
    };
}
export function isAliveProbe(bus, probeSignal, key) {
    let got = 0;
    bus.on(probeSignal, 9999, () => { got++; }, key);
    bus.emit(probeSignal, { __probeSelfTest: true });
    return got === 1;
}
export function verifyClearAllContract(root) {
    const out = { ok: true, reasons: [], files: {} };
    const runnerpy = path.join(root, 'core', '227-battle-round-prep.js');
    const runner = path.join(root, 'core', '206-battle-runner.js');
    if (!fs.existsSync(runnerpy)) {
        out.ok = false; out.reasons.push('找不到 core/227-battle-round-prep.js，无法核对 clearAll 契约');
        return out;
    }
    const src = fs.readFileSync(runnerpy, 'utf8');
    const hasClearAll = /eventBus\.clearAll\(\s*\)/.test(src);
    out.files['core/227-battle-round-prep.js'] = { clearAll: hasClearAll };
    if (!hasClearAll) {
        out.ok = false;
        out.reasons.push('core/227-battle-round-prep.js 里找不到 eventBus.clearAll() —— 每回合清监听器的契约已变，探针登记姿势须复核');
    }
    if (fs.existsSync(runner)) {
        const rs = fs.readFileSync(runner, 'utf8');
        out.files['core/206-battle-runner.js'] = { documented: /clearAll/.test(rs) };
    }
    return out;
}
const _here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(_here, '..', '..');
