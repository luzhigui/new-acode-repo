//   光明顶 5v5 · FX 对象池基础设施（从 fx/601 拆出）
// 预估字节数：约 2.8 KB（2861 字节）
// V1.1.0 | 2027-01-01 新增 refreshPoolDuration：对已在场对象续时长（语音字幕首次解码后按真实音频时长延长，不重建元素）
export const VER = 'fx/622-pool.js V1.1.0';

import { clock } from '../infra/103-clock.js';

export const POOL = {};
export const POOL_SIZES = { danmaku: 8, dmgFloat: 12, dodge: 4, healFloat: 4, atkBuffFloat: 4, defBuffFloat: 4, buffBanner: 2 };  // dmgFloat 6→12：反伤/连击高频小值下防池满抢位挤兑（2026-11-04）
const POOL_FACTORIES = {};

export function setPoolFallback(type, createFn) { POOL_FACTORIES[type] = createFn; }

export function initPool(type, createFn) { if (!POOL[type]) { POOL[type] = { available: [], active: [] }; for (let i = 0; i < POOL_SIZES[type]; i++) { let el = createFn(); el.style.display = 'none'; document.body.appendChild(el); POOL[type].available.push(el); } } }

export function acquireFromPool(type, setupFn, duration) {
    if (!POOL[type]) return;
    let pool = POOL[type], el;
    if (pool.available.length > 0) {
        el = pool.available.pop();
    } else if (pool.active.length > 0) {
        el = pool.active.shift();
    } else {
        // 对象池耗尽，buffBanner 允许临时补一个；其余直接放弃
        const fallback = POOL_FACTORIES[type];
        if (type === 'buffBanner' && fallback) {
            el = fallback();
        } else {
            return;
        }
    }
    if (!el) return;
    setupFn(el);
    el.style.display = '';
    pool.active.push(el);
    // 回收：用 seq token 判断是否已被复用；clock.wait 不可取消，靠 token 拦旧回调
    el._releaseSeq = (el._releaseSeq || 0) + 1;
    const seq = el._releaseSeq;
    if (duration > 0) {
        // 存活时长用真实时间：参数表填多少就是多少，不被 timescale 二次缩放
        clock.waitReal(duration).then(() => {
            if (el._releaseSeq !== seq) return;
            releaseToPool(type, el);
        });
    }
}

// 续时长：沿用同一个在播对象，重置回收计时（旧计时靠 seq 失效），用于字幕等拿到真实时长后再延长
export function refreshPoolDuration(type, el, duration) {
    if (!POOL[type] || !el) return;
    el._releaseSeq = (el._releaseSeq || 0) + 1;
    const seq = el._releaseSeq;
    if (duration > 0) {
        clock.waitReal(duration).then(() => {
            if (el._releaseSeq !== seq) return;
            releaseToPool(type, el);
        });
    }
}

export function releaseToPool(type, el) { if (!POOL[type]) return; let pool = POOL[type], idx = pool.active.indexOf(el); if (idx >= 0) { pool.active.splice(idx, 1); el.style.display = 'none'; pool.available.push(el); } }