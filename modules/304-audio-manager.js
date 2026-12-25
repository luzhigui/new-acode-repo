// modules/304-audio-manager.js — 音频总控（BGM 播放/切换/淡入淡出 + 音量状态；语音/音效/合成音已拆子模块，本文件保留原导出兼容）
// 预估字节数：约 17.2 KB（约 17500 字节）
// V8.1.0 | 2026-12-25 阶段 4.1：装配时向 infra/117 表现层音频端口注入 AudioManager.playSfx，render 不再直连本模块
// V8.0.0 | 2026-12-25 结构优化十七：语音通道拆 modules/370-audio-voice.js、音效预热播放拆 modules/371-audio-sfx.js、WebAudio 上下文与合成音拆 modules/369-audio-synth.js；本文件仅留 BGM 与 AudioManager 门面并再导出原语音 API
export const VER = 'modules/304-audio-manager.js V8.1.0';

import { CONFIG } from '../core/201-config-5v5-test.js';
import { ROLE_TYPES } from '../infra/106-battle-enums.js';
import { setPresentationAudioSink } from '../infra/117-presentation-audio.js';
import { getAudioCtx, playLionRoar } from './369-audio-synth.js';
import {
    bindVoiceHost, ensureBgmDuckGain, registerVoice, isVoiceLoaded, isVoiceOutputEnabled,
    ensureVoiceLoaded, preloadVoice, playVoiceBuffer, stopVoice, isVoicePlaying
} from './370-audio-voice.js';
import { initSfx, playSfxFile } from './371-audio-sfx.js';
const _isHttp = true;   // 371 拆出时漏搬（lint no-undef ×8）：与 371 同款恒真，<audio> 兼容分支保持不命中

// 原 modules/304 的语音公开 API 保持从本文件可导入（modules/362 等旧引用无需改动）
export {
    registerVoice, isVoiceLoaded, isVoiceOutputEnabled, ensureVoiceLoaded,
    preloadVoice, playVoiceBuffer, stopVoice, isVoicePlaying, initSfx
};

// ─── WebAudio BGM 缓存与状态（全环境用） ───
const _bgmBuffers = new Map();      // trackId -> AudioBuffer
let _bgmNode = null;                // 当前播放的 AudioBufferSourceNode
let _bgmGain = null;                // BGM 独立 gain（fadeTo 用），首播时建、ctx 终身复用
let _bgmOffset = 0;                 // 暂停时记下已播进度（秒），resume 从这继续
let _bgmStartAt = 0;                // 当前 source 起播时刻（ctx.currentTime - offset）
let _bgmFetchGen = 0;               // fetch 代际号：切歌时 ++，旧 fetch 回调发现自己过期就丢弃

// ─── <audio> 缓存与状态（file:// 兼容分支，恒不命中） ───
let _bgmAudio = null;
let _bgmGen = 0;                    // <audio> 代际号：每次主动停播 ++，作废在飞的 ended 回调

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
            ensureBgmDuckGain(ctx, _bgmGain);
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
bindVoiceHost(AudioManager);
setPresentationAudioSink((role, opts) => AudioManager.playSfx(role, opts));
window.AudioManager = AudioManager;
