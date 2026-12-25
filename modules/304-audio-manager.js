// modules/304-audio-manager.js — 音频总控（全环境统一 Web Audio，<audio> 路径仅保留不再命中）
// 预估字节数：约 25.7 KB（26330 字节）
export const VER = 'modules/304-audio-manager.js V7.5.0';

import { CONFIG } from '../core/201-config-5v5-test.js';

import { ROLE_TYPES } from '../infra/106-battle-enums.js';

// ─── 合成音（与后端无关，始终 WebAudio） ───
let audioCtx = null;
function getAudioCtx() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioCtx;
}

// 狮吼合成音效：双锯齿低吼滑落 + 颤音 LFO + 气息噪声，低通收尾（无 mp3 素材，走合成路线）
function playLionRoar(volume = 0.3) {
    const ctx = getAudioCtx();
    const now = ctx.currentTime;
    const dur = 1.15;

    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(volume, now + 0.08);
    master.gain.setValueAtTime(volume, now + 0.5);
    master.gain.exponentialRampToValueAtTime(0.001, now + dur);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(900, now);
    lp.frequency.exponentialRampToValueAtTime(250, now + dur - 0.1);

    lp.connect(master);
    master.connect(ctx.destination);

    // 颤音 LFO：吼声的"抖"
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 11;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 12;
    lfo.connect(lfoGain);

    for (const [f0, g] of [[95, 0.5], [143, 0.25]]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f0 * 1.3, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * 0.62, now + 0.9);
        lfoGain.connect(osc.frequency);
        const gain = ctx.createGain();
        gain.gain.value = g;
        osc.connect(gain);
        gain.connect(lp);
        osc.start(now);
        osc.stop(now + dur);
    }
    lfo.start(now);
    lfo.stop(now + dur);

    // 气息噪声层：带通摩擦感
    const bufferSize = ctx.sampleRate * 1.0;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const nf = ctx.createBiquadFilter();
    nf.type = 'bandpass';
    nf.frequency.value = 420;
    nf.Q.value = 0.8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.4, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.95);
    noise.connect(nf);
    nf.connect(noiseGain);
    noiseGain.connect(lp);
    noise.start(now);
    noise.stop(now + 1.0);
}

// ─── 环境探测：http(s) 与 file:// 一律走 WebAudio ───
// file:// 下 <audio> 对结构损坏的 bgm-chinese.mp3 报 NotSupportedError，且 file 分支把 play() 的
//   rejection 整段吞掉（.catch(()=>{})），表现为「无日志、无声」；同一环境实测 fetch(本地 mp3)+
//   decodeAudioData 正常（bgm-chinese 时长 137.04s、全曲 RMS 0.2783），所以不再按协议分流。
// 变量名沿用 _isHttp（全文件多处引用），语义已变为「是否走 WebAudio」，恒真；<audio> 代码保留但不再命中。
const _isHttp = true;

// ─── WebAudio 缓存与状态（全环境用） ───
const _bgmBuffers = new Map();      // trackId -> AudioBuffer
const _sfxBuffers = new Map();      // role    -> AudioBuffer
let _bgmNode = null;                // 当前播放的 AudioBufferSourceNode
let _bgmGain = null;                // BGM 独立 gain（fadeTo 用），首播时建、ctx 终身复用
let _bgmOffset = 0;                 // 暂停时记下已播进度（秒），resume 从这继续
let _bgmStartAt = 0;                // 当前 source 起播时刻（ctx.currentTime - offset）
let _bgmFetchGen = 0;               // fetch 代际号：切歌时 ++，旧 fetch 回调发现自己过期就丢弃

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

function setBgmDuck(ducked) {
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
    } else if (!_isHttp && _bgmAudio) {
        try { _bgmAudio.volume = Math.min(1, AudioManager._userVol() * target); } catch (e) {}
    }
}

// 登记语音地址但不发起请求（启动零开销；首次触发时由 ensureVoiceLoaded 按需 fetch+decode）
export function registerVoice(key, url) {
    if (key && url) _voiceUrls.set(key, url);
}

export function isVoiceLoaded(key) {
    return _voiceBuffers.has(key);
}

export function isVoiceOutputEnabled() {
    if (!AudioManager.enabled || AudioManager.currentSource === 'mute' || AudioManager.voiceEnabled === false) return false;
    const rawVol = (typeof AudioManager.voiceVolume === 'number' && isFinite(AudioManager.voiceVolume)) ? AudioManager.voiceVolume : 0.85;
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
    if (!AudioManager.enabled || AudioManager.currentSource === 'mute' || AudioManager.voiceEnabled === false) return false;
    const buf = _voiceBuffers.get(key);
    if (!buf) return false;
    try {
        const ctx = getAudioCtx();
        if (ctx.state === 'suspended') ctx.resume();
        if (!_voiceGain) { _voiceGain = ctx.createGain(); _voiceGain.connect(ctx.destination); }
        const fallback = volume === undefined ? 0.85 : volume;
        const rawVol = (typeof AudioManager.voiceVolume === 'number' && isFinite(AudioManager.voiceVolume)) ? AudioManager.voiceVolume : fallback;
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

// ─── <audio> 缓存与状态（file:// 下用） ───
const sfxEls = {};
let _bgmAudio = null;
let _bgmGen = 0;                    // <audio> 代际号：每次主动停播 ++，作废在飞的 ended 回调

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
function playSfxFile(key, volume, opts) {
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

export const AudioManager = {
    audio: null,
    enabled: true,
    currentSource: 'local',
    sourceBeforeMute: 'network',
    sfxVolume: 0.3,   // 音效独立音量
    voiceVolume: 0.85, // 角色语音独立音量（设置面板可调，localStorage 持久化）
    voiceEnabled: true, // 角色语音总开关
    currentBgmId: null,
    _bgmFailed: false,
    _fadeTimer: null,

    init() {
        this._bgmFailed = false;
        this.audio = null;
        try {
            const sv = parseFloat(localStorage.getItem('ming_voice_volume') || '0.85');
            this.voiceVolume = isFinite(sv) ? Math.max(0, Math.min(1, sv)) : 0.85;
            this.voiceEnabled = localStorage.getItem('ming_voice_enabled') !== '0';
        } catch (e) { this.voiceVolume = 0.85; this.voiceEnabled = true; }
        // 每次启动都从前两首默认曲目随机，不读历史选择
        let trackId = 'bgm_a';
        try {
            const defaultTracks = (CONFIG.BGM_TRACKS || []).slice(0, 2);
            if (defaultTracks.length > 0) {
                trackId = defaultTracks[Math.floor(Math.random() * defaultTracks.length)].id;
            }
        } catch (e) {}
        this.currentBgmId = trackId;
        const track = (CONFIG.BGM_TRACKS || []).find(t => t.id === trackId) || {};
        this._mountBgm(trackId, track.file || CONFIG.BGM_LOCAL);
        initSfx();
    },

    // 挂载曲目：一律 WebAudio（fetch+decode 缓存）；<audio> 分支保留但恒不命中
    _mountBgm(trackId, url) {
        if (_isHttp) this._mountBgmWebAudio(trackId, url);
        else this._mountBgmAudio(trackId, url);
    },

    // <audio> 版（file:// 分支，沿用 V6.5.1 现状）
    _mountBgmAudio(trackId, url) {
        this._stopBgm(false);
        const gen = _bgmGen;
        _bgmAudio = new Audio(url);
        _bgmAudio.preload = 'auto';
        _bgmAudio.loop = false;
        _bgmAudio.volume = this._userVol();
        _bgmAudio.onended = () => {
            if (gen !== _bgmGen) return;
            if (!this.enabled || this.currentSource === 'mute') return;
            this._nextTrack();
        };
        if (this.enabled && this.currentSource !== 'mute') this._playBgm();
    },

    // WebAudio 版（http 分支）
    async _mountBgmWebAudio(trackId, url) {
        const gen = ++_bgmFetchGen;
        this._stopBgm(false);
        this.currentBgmId = trackId;
        _bgmOffset = 0;
        _bgmStartAt = 0;
        try {
            const ctx = getAudioCtx();
            let buf = _bgmBuffers.get(trackId);
            if (!buf) {
                const resp = await fetch(url);
                if (!resp.ok) throw new Error('HTTP ' + resp.status);
                const arr = await resp.arrayBuffer();
                buf = await ctx.decodeAudioData(arr);
                if (gen !== _bgmFetchGen) return;   // 用户又切歌了，丢弃本次
                _bgmBuffers.set(trackId, buf);
            }
            if (gen !== _bgmFetchGen) return;
            if (this.enabled && this.currentSource !== 'mute') this._playBgm();
        } catch (e) {
            console.warn('[audio] BGM 加载失败:', trackId, e);
            this._bgmFailed = true;
        }
    },

    // 切换 BGM 曲目（id 来自 CONFIG.BGM_TRACKS）
    switchBgm(trackId) {
        const track = (CONFIG.BGM_TRACKS || []).find(t => t.id === trackId);
        if (!track) return;
        const prev = this.currentBgmId;
        this.currentBgmId = trackId;
        try { localStorage.setItem('ming_bgm_track', trackId); } catch (e) {}
        if (prev === trackId) return;
        this._mountBgm(trackId, track.file || CONFIG.BGM_LOCAL);
    },

    play() {
        if (!this.enabled) return;
        if (_isHttp) { this._playBgm(); return; }
        if (_bgmAudio && !this._bgmFailed) this._playBgm();
    },

    pause() {
        if (_isHttp) { this._stopBgm(true); return; }   // 留 offset，resume 从这继续
        if (_bgmAudio) { try { _bgmAudio.pause(); } catch (e) {} }
    },

    // 用户音量（0..1）：滑杆与淡入淡出共用的唯一刻度
    _userVol() {
        let v = 0.5;
        try { v = parseFloat(localStorage.getItem('ming_bgm_volume') || '0.5'); } catch (e) {}
        if (!isFinite(v)) v = 0.5;
        return Math.max(0, Math.min(1, v));
    },

    setVolume(v) {
        // 手动设音量 = 取消正在跑的淡入淡出
        if (this._fadeTimer) { clearInterval(this._fadeTimer); this._fadeTimer = null; }
        const vv = Math.max(0, Math.min(1, v));
        if (_isHttp) {
            if (_bgmGain) {
                try { _bgmGain.gain.setValueAtTime(vv, getAudioCtx().currentTime); } catch (e) {}
            }
            return;
        }
        if (_bgmAudio) _bgmAudio.volume = vv;
    },

    // 角色语音音量（0..1）：设置面板滑杆调用，持久化到 localStorage
    setVoiceVolume(v) {
        const vv = Math.max(0, Math.min(1, Number(v) || 0));
        this.voiceVolume = vv;
        try { localStorage.setItem('ming_voice_volume', String(vv)); } catch (e) {}
    },

    // 角色语音总开关：关闭时立即停掉当前正在播的语音
    setVoiceEnabled(on) {
        this.voiceEnabled = !!on;
        try { localStorage.setItem('ming_voice_enabled', on ? '1' : '0'); } catch (e) {}
        if (!on) stopVoice();
    },

    fadeTo(targetVol, durationMs) {
        const vv = Math.max(0, Math.min(1, targetVol * this._currentBoost()));
        if (_isHttp) {
            if (!_bgmGain) return;
            try {
                const ctx = getAudioCtx();
                const now = ctx.currentTime;
                const g = _bgmGain.gain;
                g.cancelScheduledValues(now);
                g.setValueAtTime(g.value, now);
                g.linearRampToValueAtTime(vv, now + Math.max(0.01, durationMs / 1000));
            } catch (e) {}
            return;
        }
        if (!_bgmAudio) return;
        if (this._fadeTimer) clearInterval(this._fadeTimer);
        const el = _bgmAudio;                    // 锁住本次元素：切歌后旧定时器不再动新曲
        const startVol = el.volume;
        const startTime = Date.now();
        const dur = Math.max(1, durationMs);
        this._fadeTimer = setInterval(() => {
            if (_bgmAudio !== el) { clearInterval(this._fadeTimer); this._fadeTimer = null; return; }
            const p = Math.min(1, (Date.now() - startTime) / dur);
            el.volume = Math.max(0, Math.min(1, startVol + (vv - startVol) * p));
            if (p >= 1) { clearInterval(this._fadeTimer); this._fadeTimer = null; }
        }, 50);
    },

    switchSource(source) {
        if (source === this.currentSource) return;
        this.currentSource = source;
        if (source === 'mute') {
            this.enabled = false;
            this.pause();
            stopVoice();
            return;
        }
        this.enabled = true;
        if (this.currentBgmId) {
            const needRemount = _isHttp ? !_bgmNode : !_bgmAudio;
            if (needRemount) {
                const track = (CONFIG.BGM_TRACKS || []).find(t => t.id === this.currentBgmId) || {};
                this._mountBgm(this.currentBgmId, track.file || CONFIG.BGM_LOCAL);
            } else {
                this._playBgm();
            }
        }
    },

    _playBgm() {
        if (_isHttp) {
            const ctx = getAudioCtx();
            try { if (ctx.state === 'suspended') ctx.resume(); } catch (e) {}
            const buf = _bgmBuffers.get(this.currentBgmId);
            if (!buf) return;                    // 还没加载完，等 _mountBgmWebAudio 的 fetch 回调再 play
            if (_bgmNode) return;                // 已在播
            if (!_bgmGain) _bgmGain = ctx.createGain();
            if (!_bgmDuckGain) {
                _bgmDuckGain = ctx.createGain();
                _bgmDuckGain.gain.value = _bgmDuckTarget;
                _bgmGain.connect(_bgmDuckGain);
                _bgmDuckGain.connect(ctx.destination);
            }
            _bgmGain.gain.setValueAtTime(Math.min(1, this._userVol() * this._currentBoost()), ctx.currentTime);
            const src = ctx.createBufferSource();
            src.buffer = buf;
            src.loop = false;
            src.connect(_bgmGain);
            const offset = _bgmOffset;
            try { src.start(0, offset); } catch (e) { return; }
            _bgmStartAt = ctx.currentTime - offset;
            _bgmNode = src;
            src.onended = () => {
                if (_bgmNode !== src) return;    // 已被替换（切歌/暂停）
                _bgmNode = null;
                _bgmOffset = 0;
                _bgmStartAt = 0;
                if (AudioManager.enabled && AudioManager.currentSource !== 'mute') {
                    AudioManager._nextTrack();
                }
            };
            return;
        }
        // file：<audio>
        if (!_bgmAudio) return;
        _bgmAudio.volume = this._userVol();
        const p = _bgmAudio.play();
        if (p && p.catch) p.catch(() => {});
    },

    // 播完自动切下一首：只在默认曲目（前两首）之间轮；隐藏曲播完自动回轮播池
    _nextTrack() {
        const all = CONFIG.BGM_TRACKS || [];
        const pool = all.slice(0, 2);
        if (pool.length === 0) return;
        const cands = pool.filter(t => t.id !== this.currentBgmId);
        const list = cands.length > 0 ? cands : pool;
        const next = list[Math.floor(Math.random() * list.length)];
        this.currentBgmId = next.id;
        this._mountBgm(next.id, next.file || CONFIG.BGM_LOCAL);
    },

    // 停播。keepOffset=true 用于暂停（保留已播进度，resume 从这继续）；false 用于切歌/主动停（从头开始）
    _stopBgm(keepOffset) {
        _bgmGen++;                               // 作废在飞的 ended 回调
        // <audio> 收尾
        if (this._fadeTimer) { clearInterval(this._fadeTimer); this._fadeTimer = null; }
        if (_bgmAudio) {
            try { _bgmAudio.onended = null; } catch (e) {}
            try { _bgmAudio.pause(); } catch (e) {}
            _bgmAudio = null;                    // 直接丢弃元素；不要置 src=''（那会让浏览器把页面 URL 当音频加载）
        }
        // WebAudio 收尾
        if (_bgmNode) {
            if (keepOffset) {
                try { _bgmOffset += getAudioCtx().currentTime - _bgmStartAt; } catch (e) { _bgmOffset = 0; }
            } else {
                _bgmOffset = 0;
            }
            try { _bgmNode.onended = null; } catch (e) {}
            try { _bgmNode.stop(); } catch (e) {}
            _bgmNode = null;
            _bgmStartAt = 0;
        } else if (!keepOffset) {
            _bgmOffset = 0;
        }
    },

    resumeAudioContext() {
        try {
            const ctx = getAudioCtx();
            if (ctx.state === 'suspended') ctx.resume();
            if (_isHttp && this.enabled && this.currentSource !== 'mute' && !_bgmNode) {
                this._playBgm();
            }
        } catch (e) {}
    },

    // 具名合成音效入口（不走角色 role 映射）：'lionRoar' → 合成狮吼
    playSfxByName(name) {
        if (!this.enabled) return;
        try {
            const ctx = getAudioCtx();
            if (ctx.state === 'suspended') { ctx.resume(); }
            if (name === 'lionRoar') {
                playLionRoar(this.sfxVolume);
            }
        } catch (e) {}
    },

    // 当前曲目的音量倍率（读 CONFIG.BGM_TRACKS 里该曲目 volBoost，缺省 1.0）。
    //   醉春风(sfx_xinai) 源文件本身响度低，用 volBoost 补偿，不改源文件。
    _currentBoost() {
        const tracks = CONFIG.BGM_TRACKS || [];
        const t = tracks.find(x => x.id === this.currentBgmId);
        return (t && typeof t.volBoost === 'number') ? t.volBoost : 1.0;
    },

    playSfx(role, opts) {
        if (!this.enabled) return;
        try {
            if (role === ROLE_TYPES.DEFENDER) role = ROLE_TYPES.WARRIOR;
            // 标枪（唐文亮）音效回落战士
            if (role === ROLE_TYPES.JAVELIN) role = ROLE_TYPES.WARRIOR;
            const sfxConfig = CONFIG.SFX || {};
            const sfx = sfxConfig[role];
            if (!sfx) return;
            const ctx = getAudioCtx();
            if (ctx.state === 'suspended') { ctx.resume(); }
            playSfxFile(role, this.sfxVolume, opts);
        } catch (e) {}
    }
};

window.AudioManager = AudioManager;
