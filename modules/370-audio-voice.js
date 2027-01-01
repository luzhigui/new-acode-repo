// modules/370-audio-voice.js — 角色语音通道与 BGM 自动避让（从 modules/304-audio-manager.js 拆出）
// 预估字节数：约 8.6 KB（8800 字节）
// V1.1.0 | 2027-01-01 新增 getVoiceDuration(key)：给语音字幕按音频真实时长延长停留（至少覆盖整句语音）
// V1.0.0 | 2026-12-25 从 modules/304 拆出语音缓存/加载/播放/打断与 ducking；宿主 AudioManager 通过 bindVoiceHost 注入，避免模块循环依赖
export const VER = 'modules/370-audio-voice.js V1.1.0';

import { getAudioCtx } from './369-audio-synth.js';

let _host = null;
export function bindVoiceHost(host) { _host = host; }

// ─── 角色语音通道（预生成短句 → 战斗事件触发；独立 gain，与 BGM / 音效音量互不干扰）───
const _voiceBuffers = new Map();    // key -> AudioBuffer
const _voiceUrls = new Map();       // key -> url（按需加载登记）
const _voiceLoading = new Map();    // key -> Promise<boolean>（并发去重）
let _voiceNode = null;              // 当前正在播的语音源（新句可打断旧句）
let _voiceGain = null;              // 语音总音量 gain，首播时建、ctx 终身复用
let _voiceClipGain = null;          // 当前语音的独立包络 gain：被打断时单独淡出，不拖累下一句
// BGM 自动避让（ducking）：语音起播时把 BGM 经独立 duckGain 压到 35%，语音结束/被停掉后淡回 100%；
//   不改 _bgmGain，避免与用户音量滑杆/切歌淡入淡出互相覆盖
let _bgmDuckGain = null;
let _bgmDuckTarget = 1;
const BGM_DUCK_LEVEL = 0.35;
const BGM_DUCK_FADE_IN = 0.08;
const BGM_DUCK_FADE_OUT = 0.25;

// 首次播放 BGM 时由 modules/304 调用，把 bgmGain 经独立 duckGain 接到 destination
export function ensureBgmDuckGain(ctx, bgmGain) {
    if (!_bgmDuckGain) {
        _bgmDuckGain = ctx.createGain();
        _bgmDuckGain.gain.value = _bgmDuckTarget;
        bgmGain.connect(_bgmDuckGain);
        _bgmDuckGain.connect(ctx.destination);
    }
    return _bgmDuckGain;
}

export function setBgmDuck(ducked) {
    const target = ducked ? BGM_DUCK_LEVEL : 1;
    if (Math.abs(_bgmDuckTarget - target) < 0.001) return;
    _bgmDuckTarget = target;
    if (_bgmDuckGain) {
        try {
            const ctx = getAudioCtx();
            const now = ctx.currentTime;
            const g = _bgmDuckGain.gain;
            g.cancelScheduledValues(now);
            g.setValueAtTime(g.value, now);
            g.linearRampToValueAtTime(target, now + (ducked ? BGM_DUCK_FADE_IN : BGM_DUCK_FADE_OUT));
        } catch (e) {
            try { _bgmDuckGain.gain.value = target; } catch (e2) {}
        }
    }
}

// 登记语音地址但不发起请求（启动零开销；首次触发时由 ensureVoiceLoaded 按需 fetch+decode）
export function registerVoice(key, url) {
    if (key && url) _voiceUrls.set(key, url);
}

export function isVoiceLoaded(key) {
    return _voiceBuffers.has(key);
}

// 已缓存语音的真实时长（秒）；未加载/加载失败返回 0，供字幕按语音长度定停留时间
export function getVoiceDuration(key) {
    const buf = _voiceBuffers.get(key);
    return (buf && typeof buf.duration === 'number' && isFinite(buf.duration)) ? buf.duration : 0;
}

export function isVoiceOutputEnabled() {
    const host = _host;
    if (!host || !host.enabled || host.currentSource === 'mute' || host.voiceEnabled === false) return false;
    const rawVol = (typeof host.voiceVolume === 'number' && isFinite(host.voiceVolume)) ? host.voiceVolume : 0.85;
    const v = Math.max(0, Math.min(1, rawVol));
    return v > 0.001;
}

// 按需加载一条已登记语音（并发去重；失败只告警，不影响游戏）
export function ensureVoiceLoaded(key) {
    if (_voiceBuffers.has(key)) return Promise.resolve(true);
    if (_voiceLoading.has(key)) return _voiceLoading.get(key);
    const url = _voiceUrls.get(key);
    if (!url) return Promise.resolve(false);
    const p = _loadVoice(key, url).finally(() => { _voiceLoading.delete(key); });
    _voiceLoading.set(key, p);
    return p;
}

async function _loadVoice(key, url) {
    try {
        const ctx = getAudioCtx();
        const resp = await fetch(url);
        if (!resp.ok) { console.warn('[voice] 加载失败 HTTP', resp.status, key); return false; }
        const buf = await ctx.decodeAudioData(await resp.arrayBuffer());
        _voiceBuffers.set(key, buf);
        return true;
    } catch (e) {
        console.warn('[voice] 加载失败:', key, e);
        return false;
    }
}

// 立即预加载一条语音（保留给显式预热场景；普通台词表只登记、不调用）
export async function preloadVoice(key, url) {
    registerVoice(key, url);
    return ensureVoiceLoaded(key);
}

// 打断旧句：短淡出后再 stop（避免硬切爆音）；旧句与下一句各用自己的 gain 包络
function _fadeStopVoiceNode(ctx, src, clip, fadeSec) {
    if (!src) return;
    try { src.onended = null; } catch (e) {}
    if (clip) {
        const t = ctx.currentTime;
        try {
            clip.gain.cancelScheduledValues(t);
            clip.gain.setValueAtTime(clip.gain.value, t);
            clip.gain.linearRampToValueAtTime(0, t + fadeSec);
        } catch (e) {}
    }
    try { src.stop(ctx.currentTime + fadeSec + 0.005); } catch (e) {}
}

// 播一条已缓存的语音（会打断上一句，旧句 45ms 淡出）。返回是否真的起播；静音或尚未加载完时返回 false。
export function playVoiceBuffer(key, volume) {
    const host = _host;
    if (!host || !host.enabled || host.currentSource === 'mute' || host.voiceEnabled === false) return false;
    const buf = _voiceBuffers.get(key);
    if (!buf) return false;
    try {
        const ctx = getAudioCtx();
        if (ctx.state === 'suspended') ctx.resume();
        if (!_voiceGain) { _voiceGain = ctx.createGain(); _voiceGain.connect(ctx.destination); }
        const fallback = volume === undefined ? 0.85 : volume;
        const rawVol = (typeof host.voiceVolume === 'number' && isFinite(host.voiceVolume)) ? host.voiceVolume : fallback;
        const v = Math.max(0, Math.min(1, rawVol));
        if (v <= 0.001) return false;
        _voiceGain.gain.setValueAtTime(v, ctx.currentTime);
        _fadeStopVoiceNode(ctx, _voiceNode, _voiceClipGain, 0.045);
        _voiceNode = null;
        _voiceClipGain = null;
        const src = ctx.createBufferSource();
        const clip = ctx.createGain();
        clip.gain.setValueAtTime(1, ctx.currentTime);
        src.buffer = buf;
        src.connect(clip);
        clip.connect(_voiceGain);
        src.onended = () => {
            if (_voiceNode === src) { _voiceNode = null; _voiceClipGain = null; setBgmDuck(false); }
            try { clip.disconnect(); } catch (e) {}
        };
        src.start();
        _voiceNode = src;
        _voiceClipGain = clip;
        setBgmDuck(true);   // 语音起播：BGM 快速压低，句毕自动淡回
        return true;
    } catch (e) { setBgmDuck(false); return false; }
}

export function stopVoice() {
    if (_voiceNode) { try { _voiceNode.onended = null; _voiceNode.stop(); } catch (e) {} _voiceNode = null; _voiceClipGain = null; }
    setBgmDuck(false);
}

export function isVoicePlaying() { return !!_voiceNode; }