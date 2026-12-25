// modules/371-audio-sfx.js — 音效预热与播放（从 modules/304-audio-manager.js 拆出）
// 预估字节数：约 4.3 KB（4400 字节）
// V1.0.0 | 2026-12-25 从 modules/304 拆出音效缓存 / 预热 / 播放；保留 <audio> 兼容分支但 _isHttp 恒真不命中
export const VER = 'modules/371-audio-sfx.js V1.0.0';

import { CONFIG } from '../core/201-config-5v5-test.js';
import { getAudioCtx } from './369-audio-synth.js';

// ─── 环境探测：http(s) 与 file:// 一律走 WebAudio ───
// file:// 下 <audio> 对结构损坏的 bgm-chinese.mp3 报 NotSupportedError，且 file 分支把 play() 的
//   rejection 整段吞掉（.catch(()=>{})），表现为「无日志、无声」；同一环境实测 fetch(本地 mp3)+
//   decodeAudioData 正常（bgm-chinese 时长 137.04s、全曲 RMS 0.2783），所以不再按协议分流。
const _isHttp = true;

const _sfxBuffers = new Map();      // role -> AudioBuffer
// ─── <audio> 缓存与状态（file:// 下用，保留兼容但不命中） ───
const sfxEls = {};

// 音效预热（file:// 用）：只建元素，不播；浏览器据此把文件读进缓存
function preloadSfxAudio(key, url) {
    try {
        const el = new Audio(url);
        el.preload = 'auto';
        sfxEls[key] = el;
    } catch (e) {}
}

// 音效预热（http 用）：fetch + decode → AudioBuffer 缓存
async function preloadSfxWebAudio(key, url) {
    try {
        const ctx = getAudioCtx();
        const resp = await fetch(url);
        if (!resp.ok) { console.warn('[audio] 音效预加载失败 HTTP', resp.status, key); return; }
        const arr = await resp.arrayBuffer();
        const buf = await ctx.decodeAudioData(arr);
        _sfxBuffers.set(key, buf);
    } catch (e) {
        console.warn('[audio] 音效预加载失败:', key, e);
    }
}

// 初始化：预热所有 mp3 音效（http 并发 fetch+decode；file 逐个建元素）
export async function initSfx() {
    const entries = Object.entries(CONFIG.SFX || {});
    if (_isHttp) {
        await Promise.all(entries.map(([role, path]) => preloadSfxWebAudio(role, path)));
    } else {
        for (const [role, path] of entries) preloadSfxAudio(role, path);
    }
}

// 播放一个音效（http: 新建 AudioBufferSourceNode，可叠放；file: 每次新建 <audio>，可叠放）
//   opts.playbackRate：音高倍率（缺省 1.0）。只给「逐发抬升」的演出用（流星赶月 F 方案 1.0/1.06/1.12/1.18）
export function playSfxFile(key, volume, opts) {
    const v = Math.max(0, Math.min(1, volume));
    const rawRate = (opts && opts.playbackRate > 0) ? opts.playbackRate : 1.0;
    if (_isHttp) {
        const buf = _sfxBuffers.get(key);
        if (!buf) return;
        try {
            const ctx = getAudioCtx();
            if (ctx.state === 'suspended') ctx.resume();
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.playbackRate.value = rawRate;
            const g = ctx.createGain();
            g.gain.value = v;
            src.connect(g);
            g.connect(ctx.destination);
            src.start();
        } catch (e) {}
        return;
    }
    const base = sfxEls[key];
    if (!base || !base.src) return;
    try {
        const el = new Audio(base.src);
        el.volume = v;
        el.playbackRate = rawRate;
        // 浏览器若把音高夹掉（超出其支持区间），如实报出来，不静默降级
        if (Math.abs(el.playbackRate - rawRate) > 1e-3 && !playSfxFile._rateWarned) {
            playSfxFile._rateWarned = true;
            console.warn('[audio] playbackRate 被浏览器夹到', el.playbackRate, '（请求', rawRate, '）');
        }
        const p = el.play();
        if (p && p.catch) p.catch(() => {});
    } catch (e) {}
}