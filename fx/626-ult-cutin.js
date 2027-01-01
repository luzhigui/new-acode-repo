// fx/626-ult-cutin.js — 能量奥义全屏角色出招动画（华丽面板「奥义·全屏动画」开关控制，默认打开）
// 预估字节数：约 15 KB
// V2.8.0 | 2027-01-01 T-UI-1：按职责拆为 627 片源配置 / 628 Canvas 绘制 / 629 预载队列；合并远端第三批 6 条强精英片源配置与 resolveUltCutinKey 判据（已并入 627），626 只保留播放编排并经 re-export 保持原 API
// V2.7.0 | 2026-12-30 接入第三批 6 位强精英奥义片源（宋青书/胖远桥/成昆/鹿杖客/鹤笔翁/寒离飒，走通用能量奥义、大字显示角色名）
// V2.6.0 | 2026-12-30 接入后补 6 条奥义片源（小昭·姊/炎魔狮王/魔化谢逊/周芷若/灭绝师太/张三丰）并按成片动作校时；
//          删除 4 个从未生成的通用职业占位片源（gen-*.mp4，普通角色回落旧光环，不再每局 404）；
//          片子还没预载完时先插队并最多等 2s 再播，等不到才跳过（不再一刀切秒跳过）。
export const VER = 'fx/626-ult-cutin.js V2.8.0';

import { GlobalStore } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';
import { ULT_CUTIN_SPECS, resolveUltCutinKey, getUltCutinSpecMap } from './627-ult-cutin-specs.js';
import { drawUltCutinFrame, computeUltCutinCameraTransform } from './628-ult-cutin-canvas.js';
import { getPrewarmedUrl, waitPrewarmed, setUltPreloadPriorities } from './629-ult-cutin-prewarm.js';

export { resolveUltCutinKey, getUltCutinSpecMap, setUltPreloadPriorities };

let _activeSession = null;

// 播放奥义全屏动画。返回 Promise<boolean>：true=本次播放完成（含手动跳过）；false=未播放（开关关/快进/片源不可用）。
export function showUltCutin(unitOrName, skillName, options = {}) {
    if (typeof document === 'undefined' || !document.body) return Promise.resolve(false);
    if (!GlobalStore.get('fxUltAnim')) return Promise.resolve(false);
    if (GlobalStore.get('fastForwardActive')) return Promise.resolve(false);
    if (typeof options.isCancelled === 'function' && options.isCancelled()) return Promise.resolve(false);

    // 同一时刻只留一层：新奥义先收掉旧层并结清旧 Promise，避免舞台队列卡住
    if (_activeSession) {
        try { _activeSession.finish(true); } catch (e) {}
        _activeSession = null;
    }

    const key = resolveUltCutinKey(unitOrName, skillName);
    const spec = ULT_CUTIN_SPECS[key];
    if (!spec) return Promise.resolve(false);
    const unitName = String((unitOrName && unitOrName.name) || unitOrName || '侠客').trim() || '侠客';
    const shortSkill = String(skillName || spec.fallbackTitle || '奥义')
        .replace(/^奥义\s*[·:：\-—]?\s*/, '').trim() || (spec.fallbackTitle || '奥义');
    const title = spec.titleMode === 'name' ? unitName : (shortSkill !== '奥义' ? shortSkill : spec.fallbackTitle);

    const speed = GlobalStore.get('speed') || 300;
    const baseRate = Math.max(0.5, getPerfParam('ultCutinRate', speed) || 1.35) * (spec.rateMul || 1);

    // V2.6.0 | 2026-12-30 未预载完不再秒跳过：把它插到预载队首、最多等 2s（多半正在收尾）——
    //   等到了照常播；等不到/失败才返回 false 不阻塞战斗（后台继续下，下次放奥义就能出）。
    const prewarmed = getPrewarmedUrl(spec.file);
    if (typeof prewarmed !== 'string') {
        return waitPrewarmed(spec.file, 2000).then((url) => {
            if (!url) return false;
            if (GlobalStore.get('fastForwardActive')) return false;
            if (typeof options.isCancelled === 'function' && options.isCancelled()) return false;
            return showUltCutin(unitOrName, skillName, options);
        });
    }
    const videoUrl = prewarmed;   // blob URL：零请求秒开（V2.3.0）
    // 画布按播放入口层实际视口尺寸建（层宽上限 520 居中），避免把 520×900 拉伸成窄屏椭圆
    const W = Math.min(window.innerWidth || 390, 520), H = window.innerHeight || 844;

    return new Promise((resolve) => {
        // V2.4.0 慢网跳过：blob 未就绪（null=预加载进行中/undefined=失败）→ 不现拉不黑屏，战斗不阻塞。
        //   42KB/s 下现拉 1.5MB 要 36s>15s 兜底必被掐——跳过比黑屏 15 秒观感好；预加载完成后同片源秒出。
        if (!prewarmed) { resolve(false); return; }
        let done = false, raf = 0, loadTimer = 0, hardTimer = 0;
        const layer = document.createElement('div');
        layer.id = 'ultCutinLayer';
        layer.style.cssText = [
            'position:fixed', 'left:50%', 'top:0', 'transform:translateX(-50%)',
            'width:min(100vw,520px)', 'height:100vh', 'height:100dvh',
            'z-index:100060', 'overflow:hidden', 'background:#030305',
            'opacity:0', 'transition:opacity .18s ease-out', 'cursor:pointer'
        ].join(';');

        const wrap = document.createElement('div');
        wrap.style.cssText = 'position:absolute;inset:0;will-change:transform;';
        const video = document.createElement('video');
        video.muted = true;
        video.defaultMuted = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        video.preload = 'auto';
        video.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
        wrap.appendChild(video);

        const cv = document.createElement('canvas');
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.width = Math.round(W * dpr);
        cv.height = Math.round(H * dpr);
        cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
        const ctx = cv.getContext('2d');

        const skipTip = document.createElement('div');
        skipTip.textContent = '轻触跳过';
        skipTip.style.cssText = 'position:absolute;right:14px;top:12px;z-index:4;color:rgba(255,235,200,.55);font-size:11px;letter-spacing:2px;padding:3px 8px;border:1px solid rgba(255,235,200,.18);border-radius:999px;background:rgba(0,0,0,.3);pointer-events:none;';

        layer.appendChild(wrap);
        layer.appendChild(cv);
        layer.appendChild(skipTip);

        const session = {
            finish: (played) => {
                if (done) return;
                done = true;
                if (_activeSession === session) _activeSession = null;
                cancelAnimationFrame(raf);
                clearTimeout(loadTimer);
                clearTimeout(hardTimer);
                try { video.pause(); } catch (e) {}
                layer.style.opacity = '0';
                setTimeout(() => {
                    layer.remove();
                    try { video.removeAttribute('src'); video.load(); } catch (e) {}
                }, 190);
                resolve(!!played);
            }
        };
        _activeSession = session;

        let started = false;
        const startPlayback = () => {
            if (started || done) return;
            started = true;
            clearTimeout(loadTimer);
            document.body.appendChild(layer);
            // 确保 layer 首次样式已应用再触发淡入
            requestAnimationFrame(() => { if (!done) layer.style.opacity = '1'; });

            const startT = spec.win[0], endT = spec.win[1];
            const wallDur = ((endT - startT) / baseRate) * 1000;
            hardTimer = setTimeout(() => session.finish(true), wallDur + 1800);

            const onReadyPlay = () => {
                if (done) return;
                try {
                    if (video.currentTime < startT || video.currentTime > endT) video.currentTime = startT;
                    video.playbackRate = baseRate;
                    const p = video.play();
                    // V2.2.0：慢网下元数据先到、数据流未跟上时 play() 会拒绝（readyState<2）——
                    //   旧版直接 finish(false) 掐掉整段动画（老板报「刚加载出来就被跳过」）。
                    //   现改为等数据就绪后重试，重试期间 loadTimer/hardTimer 照常兜底。
                    if (p && p.catch) p.catch(() => {
                        if (video.readyState >= 2) { session.finish(false); return; }
                        setTimeout(onReadyPlay, 250);
                    });
                } catch (e) { session.finish(false); }
            };
            if (video.readyState >= 1) onReadyPlay();
            else video.addEventListener('loadedmetadata', onReadyPlay, { once: true });

            const renderLoop = () => {
                if (done) return;
                if (GlobalStore.get('fastForwardActive') || (typeof options.isCancelled === 'function' && options.isCancelled())) {
                    session.finish(true);
                    return;
                }
                // 战斗暂停时同步暂停奥义动画，继续后原处接着播
                try {
                    if (GlobalStore.get('isPaused')) { if (!video.paused) video.pause(); }
                    else if (started && video.paused && !video.ended && (video.currentTime || 0) < endT && video.readyState >= 2) video.play().catch(() => {});
                } catch (e) {}
                if (!video.paused && !video.ended) {
                    const vt = video.currentTime || startT;
                    const dur = Math.max(0.4, endT - startT);
                    const t = Math.max(0, Math.min(dur, vt - startT));
                    const u = Math.max(0, Math.min(1, t / dur));

                    // 倍速 + 招式爆发段慢放
                    let rate = baseRate;
                    if (spec.slow && vt >= spec.slow[0] && vt <= spec.slow[1]) rate = Math.max(0.45, baseRate * spec.slow[2]);
                    if (Math.abs(video.playbackRate - rate) > 0.03) {
                        try { video.playbackRate = rate; } catch (e) {}
                    }

                    // 镜头推近 + 震动
                    wrap.style.transform = computeUltCutinCameraTransform(spec, vt, u, baseRate);
                    // 暗角/速度线/光点/招式叠加特效/大字标题统一由 628 单帧绘制
                    drawUltCutinFrame(ctx, W, H, spec, vt, t, dur, u, title, dpr);

                    if (video.ended || vt >= endT) {
                        session.finish(true);
                        return;
                    }
                }
                raf = requestAnimationFrame(renderLoop);
            };
            raf = requestAnimationFrame(renderLoop);
        };

        layer.addEventListener('click', () => session.finish(true));
        video.addEventListener('error', () => session.finish(false), { once: true });
        video.addEventListener('stalled', () => {
            // 长时间 stalled 才放弃，交给 hardTimer 兜底
        });

        // 本地相对路径加载，缓存命中几十毫秒内可播；慢网兜底 15s（预加载未完成时触发，
        //   1.5MB@122KB/s 需 ~12s——旧 3.5s 常被掐，老板报「加载不出来」。预加载 V2.1.0 后正常到不了这里）
        loadTimer = setTimeout(() => session.finish(false), 15000);
        video.addEventListener('loadeddata', startPlayback, { once: true });
        video.src = videoUrl;
        try { video.load(); } catch (e) { session.finish(false); }
    });
}
