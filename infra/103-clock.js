// infra/103-clock.js
// 消费方只调 wait()/animate()，不再自己判 fastForwardActive、不再传 getPausedFn、不再各自开 rAF
// V1.2.2 | 2026-12-02 reset 先 resolve 等待队列再清空：只清数组会让 wait()/waitReal() 永久挂起
// V1.2.3 | 2026-12-15 单帧异常不再掐死循环：_loop 的 _flush 包 try/finally 必排下一帧；onFrame 逐个
//   try/catch（抛错动画当场终止并打名字）；加时钟自愈——running 且未暂停却 8s 无心跳就重新拉起 rAF
export const VER = 'infra/103-clock.js V1.2.3';

// 逻辑时间基准：调用方传入的 ms 一律是"1x 基准时长"，实际流逝由 timescale 缩放
class Clock {
    constructor() {
        this.now = 0;              // 逻辑时间(ms)，随 timescale 推进
        this.timescale = 1;        // 1 = 基准；8 = 8倍速；0.5 = 半速
        this.fastForwardScale = 12;// 快进倍率（8x 按钮是 6；快进跳过特效，实际观感约为 8x 的 4~5 倍）
        this.paused = false;
        this.fastForward = false;
        this._realLast = 0;
        // 真实时间轴（暂停时冻结、不受倍速/快进影响）：供 minRealMs 最短时长保底
        this._realNow = 0;
        this._rafId = null;
        this._running = false;
        this._lastTickAt = 0;      // 最近一次 rAF 心跳的真实时刻（自愈判据）
        this._wdTimer = null;      // 自愈定时器（低频，只在 running 且未暂停时判心跳）
        this._waits = [];          // { dueAt, resolve }
        this._tweens = [];         // { startAt, duration, onFrame, resolve }
        // 真实时间队列（waitReal / animateReal）：按 _realNow 推进，不吃 timescale、快进直接完成
        this._realWaits = [];      // { dueAt, resolve }
        this._realTweens = [];     // { startReal, duration, onFrame, resolve }
        this._loop = this._loop.bind(this);
    }

    start() {
        if (this._running) return;
        this._running = true;
        this._realLast = performance.now();
        this._lastTickAt = Date.now();
        this._rafId = requestAnimationFrame(this._loop);
        this.ensureWatchdog();
    }

    stop() {
        this._running = false;
        if (this._rafId) { cancelAnimationFrame(this._rafId); this._rafId = null; }
        if (this._wdTimer) { clearInterval(this._wdTimer); this._wdTimer = null; }
    }

    // 重置：新一局开始时清空 now 与所有挂起任务
    //   清场前先让挂起的逐帧动画走完最后一帧并 resolve：否则各 fx 的 .then(() => el.remove())
    //   永远不会执行，一次性特效 DOM（data-fx="temporary"，如护罩碎裂闪光/碎片）以终态残留，越换关越叠。
    reset() {
        // 等待队列同样必须先 resolve 再清空：只清数组会让 await wait()/waitReal() 永久挂起
        //   （2026-12-02 冲刺演出卡死：重开一局时有人正等 waitReal，整条播放链停在原地）。
        for (const w of this._waits) { try { w.resolve(); } catch (e) {} }
        for (const w of this._realWaits) { try { w.resolve(); } catch (e) {} }
        for (const t of this._tweens) { try { t.onFrame(1); } catch (e) {} try { t.resolve(); } catch (e) {} }
        for (const t of this._realTweens) { try { t.onFrame(1); } catch (e) {} try { t.resolve(); } catch (e) {} }
        this.now = 0;
        this._realNow = 0;
        this._realLast = performance.now();
        this._waits = [];
        this._tweens = [];
        this._realWaits = [];
        this._realTweens = [];
        this.paused = false;
        this.fastForward = false;
        this.timescale = 1;
    }

    _loop(ts) {
        if (!this._running) return;
        const realDelta = Math.min(ts - this._realLast, 100);
        this._realLast = ts;
        this._lastTickAt = Date.now();   // 心跳：自愈定时器据此判循环是否还活着
        if (!this.paused) {
            this.now += realDelta * (this.fastForward ? this.fastForwardScale : this.timescale);
            this._realNow += realDelta;
        }
        // 一帧里的任何回调抛错都只丢这一帧：异常若冒出去，下一帧就排不上，整台时钟永久停摆，
        //   所有 await wait/animate 一起挂死（2026-12-15 冲刺卡死即此形态）。finally 保证续帧。
        try {
            this._flush();
        } catch (e) {
            console.error('[clock] 帧推进异常（已跳过本帧，循环继续）', e);
        } finally {
            this._rafId = requestAnimationFrame(this._loop);
        }
    }

    // 单个动画回调执行：抛错的那条动画当场收摊（resolve + 移出队列），并把名字打进控制台。
    //   不重试、不刷屏——下次再卡，这条日志就是凶手名字。
    _safeFrame(t, p, kind) {
        try {
            t.onFrame(p);
            return true;
        } catch (e) {
            console.error(`[clock] ${kind}动画回调异常，已终止该动画（时长 ${t.duration}ms）`, e);
            try { t.resolve(); } catch (e2) { /* 已收摊 */ }
            return false;
        }
    }

    // 时钟自愈：running 且未暂停，却连续 8s 没有 rAF 心跳 → 循环被判死，重新拉起并留证据。
    //   正常情况这个分支永远不触发；它只兜「循环被异常/浏览器节流掐死」这一种死法。
    ensureWatchdog() {
        if (this._wdTimer) return;
        this._wdTimer = setInterval(() => {
            if (!this._running || this.paused) { this._lastTickAt = Date.now(); return; }
            // 页面在后台时浏览器本来就不发 rAF，属正常，不算循环死
            if (typeof document !== 'undefined' && document.hidden) { this._lastTickAt = Date.now(); return; }
            if (Date.now() - (this._lastTickAt || 0) < 8000) return;
            console.warn('[clock] 时钟循环 8s 无心跳（running 且未暂停），自动重启',
                JSON.stringify({ tweens: this._tweens.length, realTweens: this._realTweens.length,
                                 waits: this._waits.length, realWaits: this._realWaits.length }));
            if (this._rafId) { try { cancelAnimationFrame(this._rafId); } catch (e) {} this._rafId = null; }
            this._realLast = performance.now();
            this._lastTickAt = Date.now();
            this._rafId = requestAnimationFrame(this._loop);
        }, 2000);
    }

    _flush() {
        if (this._waits.length) {
            const remain = [];
            for (const w of this._waits) {
                if (this.now >= w.dueAt) w.resolve();
                else remain.push(w);
            }
            this._waits = remain;
        }
        if (this._tweens.length) {
            const remain = [];
            for (const t of this._tweens) {
                let p = t.duration <= 0 ? 1 : Math.min(1, (this.now - t.startAt) / t.duration);
                // 最短真实时长：真实时间没走满 minRealMs 就压住进度
                if (t.minRealMs > 0) p = Math.min(p, (this._realNow - t.startReal) / t.minRealMs);
                if (!this._safeFrame(t, p, '逐帧')) continue;   // 抛错的动画已收摊，不再排队
                if (p >= 1) t.resolve();
                else remain.push(t);
            }
            this._tweens = remain;
        }
        // 真实时间 waits：按 _realNow 到点（不受 timescale 影响，暂停冻结，快进直接完成）
        if (this._realWaits.length) {
            const remain = [];
            for (const w of this._realWaits) {
                if (this.fastForward || this._realNow >= w.dueAt) w.resolve();
                else remain.push(w);
            }
            this._realWaits = remain;
        }
        // 真实时间 tweens：按 _realNow 计算进度（暂停冻结，快进直接跳到 1）
        if (this._realTweens.length) {
            const remain = [];
            for (const t of this._realTweens) {
                if (this.fastForward) {
                    try { t.onFrame(1); } catch (e) {}
                    t.resolve();
                    continue;
                }
                const p = t.duration <= 0 ? 1 : Math.min(1, (this._realNow - t.startReal) / t.duration);
                if (!this._safeFrame(t, p, '真实时间')) continue;
                if (p >= 1) t.resolve();
                else remain.push(t);
            }
            this._realTweens = remain;
        }
    }

    // 等待 ms 逻辑毫秒（1x 基准时长）。快进时不再瞬时返回，由 _loop 的 fastForwardScale 加速推进
    wait(ms) {
        if (ms <= 0) return Promise.resolve();
        return new Promise(resolve => {
            this._waits.push({ dueAt: this.now + ms, resolve });
        });
    }

    // 逐帧动画：onFrame(progress 0..1)，duration 为 1x 基准毫秒
    // 暂停时 progress 冻结；快进时按倍率快放（仍逐帧回调）
    // opts.minRealMs：最短真实时长保底。倍速把 duration 压到 100ms 时，进度仍按真实时间爬，
    //   至少走满 minRealMs 才到 1——给「关键演出」用（冲刺/轰拳/打歪），1x 下行为完全不变。
    animate(duration, onFrame, opts) {
        if (duration <= 0) {
            try { onFrame(1); } catch (e) {}
            return Promise.resolve();
        }
        return new Promise(resolve => {
            this._tweens.push({
                startAt: this.now, duration, onFrame, resolve,
                startReal: this._realNow,
                minRealMs: (opts && opts.minRealMs > 0) ? opts.minRealMs : 0
            });
        });
    }

    // 真实时间等待：ms 就是真实毫秒，不吃 timescale。暂停冻结、快进直接完成。
    //   参数表（core/23perf-params）的所有消费点都该用这个，表里填什么就是什么。
    waitReal(ms) {
        if (ms <= 0) return Promise.resolve();
        if (this.fastForward) return Promise.resolve();
        return new Promise(resolve => {
            this._realWaits.push({ dueAt: this._realNow + ms, resolve });
        });
    }

    // 真实时间动画：duration 是真实毫秒，不吃 timescale。暂停冻结、快进直接 onFrame(1)。
    animateReal(duration, onFrame) {
        if (duration <= 0) {
            try { onFrame(1); } catch (e) {}
            return Promise.resolve();
        }
        if (this.fastForward) {
            try { onFrame(1); } catch (e) {}
            return Promise.resolve();
        }
        return new Promise(resolve => {
            this._realTweens.push({
                startReal: this._realNow,
                duration,
                onFrame,
                resolve
            });
        });
    }

    setTimescale(x) { this.timescale = Math.max(0.01, x); }

    pause() { this.paused = true; }
    resume() { this.paused = false; }

    // 快进开关：只改推进倍率，不再把挂起的 wait/tween 一次性冲掉（那样等于瞬移到结算，看不到演出）
    setFastForward(on) {
        this.fastForward = !!on;
    }
}

export const clock = new Clock();