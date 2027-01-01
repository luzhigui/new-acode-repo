// fx/601-danmaku.js — 战斗弹幕气泡（对象池/去重/显示）；从 fx/601 按职责拆出
// 预估字节数：约 4.4 KB（4479 字节）
// V1.2.0 | 2027-01-01 语音字幕首次解码后可按真实音频时长续命（opts.extend，只延长同单位同句的在播气泡）
// V1.1.0 | 2027-01-01 弹幕支持 opts.life 自定义存活时长（语音字幕按语音长度延长，不再被速度档截短）
export const VER = 'fx/601-danmaku.js V1.2.0';
import { CAMP_TYPES } from '../infra/106-battle-enums.js';
import { snapshotUnitCell } from './611-fx-ref-manager.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';
import { POOL, POOL_SIZES, initPool, acquireFromPool, releaseToPool, refreshPoolDuration } from './622-pool.js';
function createDanmakuEl() { let b = document.createElement('div'); b.className = 'danmaku-bubble'; return b; }
initPool('danmaku', createDanmakuEl);
// 同单位字幕去重：609 弹幕与 362 语音字幕同时到达时只留一个气泡；同单位异句用新句替换旧气泡
const _danmakuSeen = new Map();
function danmakuUnitKey(unit) {
    return unit && unit.uid != null ? 'u:' + unit.uid : 'p:' + (unit && unit.camp) + ':' + (unit && unit.pos);
}
// 弹幕池重置：战斗重置时必须调用，清空池内引用并重建 DOM
export function resetDanmakuPool() {
    const pool = POOL['danmaku'];
    if (!pool) return;
    _danmakuSeen.clear();
    [...pool.available, ...pool.active].forEach(el => {
        if (el.parentNode) el.parentNode.removeChild(el);
    });
    POOL['danmaku'] = { available: [], active: [] };
    for (let i = 0; i < POOL_SIZES.danmaku; i++) {
        let el = createDanmakuEl();
        el.style.display = 'none';
        document.body.appendChild(el);
        POOL['danmaku'].available.push(el);
    }
}
export function showDanmaku(unit, text, opts) {
    const dkKey = danmakuUnitKey(unit);
    const now = Date.now();
    // 语音字幕续命：首次未缓存的句子先按字数弹字幕，音频解码完成后拿到真实时长，再把同单位同句的在播气泡延长，不重建也不闪一下
    if (opts && opts.extend) {
        const newLife = Number(opts.life) || 0;
        const dkPool = POOL['danmaku'];
        if (!dkPool || newLife <= 0) return;
        const el = dkPool.active.find(e => e && e._dkKey === dkKey && e.textContent === text);
        if (!el) return;
        if (now + newLife <= (el._dkUntil || 0)) return;
        el._dkUntil = now + newLife;
        refreshPoolDuration('danmaku', el, newLife);
        _danmakuSeen.set(dkKey, { text, at: now });
        return;
    }
    const rect = snapshotUnitCell(unit);
    if (!rect) return;
    const seen = _danmakuSeen.get(dkKey);
    if (seen && seen.text === text && now - seen.at < 450) return;   // 同单位同句短窗去重（609 气泡 + 语音字幕）
    // 同单位异句：先释放旧气泡再出新句，避免叠在同一格上；以最后选中的台词为准
    const dkPool = POOL['danmaku'];
    if (dkPool) {
        for (let i = dkPool.active.length - 1; i >= 0; i--) {
            const old = dkPool.active[i];
            if (old && old._dkKey === dkKey) releaseToPool('danmaku', old);
        }
    }
    // 存活时长读参数表（bubbleLife），按当前 speed 档位；取不到回落 3500
    const speedKey = GlobalStore.get('speed') || 300;
    const baseLife = getPerfParam('bubbleLife', speedKey) || 3500;
    const optLife = opts && Number(opts.life);
    const life = (optLife > 0) ? Math.max(baseLife, optLife) : baseLife;
    acquireFromPool('danmaku', (bubble) => {
        bubble._dkKey = dkKey;
        bubble.textContent = text;
        bubble.className = 'danmaku-bubble';
        bubble.classList.add(unit.camp===CAMP_TYPES.ALLY?'ally':'enemy');
        // 可选字号（调用方要更大时传 opts.fontSize，如 '17px'）；不传清掉 inline，
        //   否则池化对象下次复用会把上次的大字号带给别的弹幕。
        bubble.style.fontSize = (opts && opts.fontSize) ? String(opts.fontSize) : '';
        bubble.style.left=(rect.left-4)+'px';
        bubble.style.top=(rect.top+rect.height*0.35)+'px';
        bubble.style.transform='translate(-100%, -50%)';
        bubble._dkUntil = now + life;
    }, life);
    _danmakuSeen.set(dkKey, { text, at: now });
}
