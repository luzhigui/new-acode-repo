// fx/627-dodge-voice.js — 闪避反击·子弹时间三句漫画台词配音（开打开打 / 一个能打的都没有 / 我一定会回来的）
// 资源：assets/voice/dodge_open.wav、dodge_grin.wav、dodge_return.wav（24k 单声道 16bit，与角色语音同规格）
// 播放走 modules/370 语音通道：受设置里的「角色语音」开关/音量控制，BGM 自动压低；进入子弹时间时先预取，避免首播延迟
// 排队：三句按顺序播，前一句没播完下一句等它收尾，避免后一句把前一句拦腰切断
// 预估字节数：约 3.3 KB（3260 字节）
// V1.0.0 | 2027-01-02 新增
export const VER = 'fx/627-dodge-voice.js V1.0.0';

import { registerVoice, ensureVoiceLoaded, isVoiceOutputEnabled, isVoiceLoaded, playVoiceBuffer, stopVoice, getVoiceDuration } from '../modules/370-audio-voice.js';

const KEYS = {
    open: 'dodgeBullet|open',
    grin: 'dodgeBullet|grin',
    back: 'dodgeBullet|back',
};
const URLS = {
    open: 'assets/voice/dodge_open.wav',
    grin: 'assets/voice/dodge_grin.wav',
    back: 'assets/voice/dodge_return.wav',
};
for (const k of Object.keys(KEYS)) registerVoice(KEYS[k], URLS[k]);

let _token = 0;
let _playing = false;
let _activeUntil = 0;
let _timer = null;

// 子弹时间开场先预取三句（不阻塞演出；没开语音开关时干脆不请求）
export function preloadDodgeVoices() {
    if (!isVoiceOutputEnabled()) return;
    for (const k of Object.keys(KEYS)) {
        try { ensureVoiceLoaded(KEYS[k]); } catch (e) {}
    }
}

function startVoice(key, isAlive, token) {
    const delay = Math.max(0, _activeUntil - Date.now());
    const fire = () => {
        _timer = null;
        if (token !== _token) return;
        if (typeof isAlive === 'function' && !isAlive()) return;
        if (!playVoiceBuffer(key, 0.85)) return;
        _playing = true;
        const durMs = Math.round((getVoiceDuration(key) || 0) * 1000);
        _activeUntil = Date.now() + Math.max(durMs, 400);
    };
    if (_timer) { clearTimeout(_timer); _timer = null; }
    if (delay > 30) _timer = setTimeout(fire, delay);
    else fire();
}

// 播放一句：已缓存立即起播（或排在前一句后）；未缓存先加载，加载完若这句仍是当前句且演出还在才补播（不播过时台词）
// isAlive 由调用方传入：返回 false（跳过/已结束）时不补播
export function playDodgeVoice(name, isAlive) {
    const key = KEYS[name];
    if (!key || !isVoiceOutputEnabled()) return false;
    const token = ++_token;
    if (isVoiceLoaded(key)) {
        if (typeof isAlive === 'function' && !isAlive()) return false;
        startVoice(key, isAlive, token);
        return true;
    }
    ensureVoiceLoaded(key).then(ok => {
        if (!ok || token !== _token) return;
        if (typeof isAlive === 'function' && !isAlive()) return;
        startVoice(key, isAlive, token);
    });
    return true;
}

// 演出被跳过/异常中止：清掉排队并只停本模块起播的那句；正常演完不调用，让最后一句自然说完
export function stopDodgeVoice() {
    _token++;
    if (_timer) { clearTimeout(_timer); _timer = null; }
    _activeUntil = 0;
    if (!_playing) return;
    _playing = false;
    stopVoice();
}
