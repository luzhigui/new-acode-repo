// fx/618-fx-timeline.js — 特效时间线的唯一拼装入口
// 预估字节数：约 1.6 KB（1592 字节）
export const VER = 'fx/618-fx-timeline.js V1.0.0';

import { clock } from '../infra/103-clock.js';

export function runTimeline(steps) {
    const finished = new Set();
    let cancelled = false;
    const finish = (i) => {
        if (finished.has(i)) return;
        finished.add(i);
        const s = steps[i];
        if (s && typeof s.onDone === 'function') {
            try { s.onDone(); } catch (e) { console.error('[fx/618-fx-timeline] onDone 异常:', e); }
        }
    };
    const jobs = steps.map((s, i) => {
        const at = s.at > 0 ? s.at : 0;
        const dur = s.dur > 0 ? s.dur : 0;
        const real = s.real !== false;
        const go = () => {
            if (cancelled) { finish(i); return; }
            if (typeof s.onStart === 'function') {
                try { s.onStart(); } catch (e) { console.error('[fx/618-fx-timeline] onStart 异常:', e); }
            }
            if (dur <= 0) { finish(i); return; }
            const onFrame = typeof s.onFrame === 'function' ? s.onFrame : () => {};
            const anim = real
                ? clock.animateReal(dur, onFrame)
                : clock.animate(dur, onFrame, s.minRealMs > 0 ? { minRealMs: s.minRealMs } : undefined);
            anim.then(() => finish(i));
        };
        return (real ? clock.waitReal(at) : clock.wait(at)).then(go);
    });
    return {
        promise: Promise.all(jobs),
        cancel() { cancelled = true; steps.forEach((s, i) => finish(i)); }
    };
}
