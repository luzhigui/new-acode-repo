// modules/372-voice-catalog.js — 角色语音台词表加载/展开/地址登记/预热（从 modules/362-voice-lines.js 拆出）
// 生命周期：台词表只登记 assets/voice/*.wav 地址（懒加载）→ 战斗里首次触发时由 362 按需加载并播放
// 台词表真源：content/004-voice-lines.json
// 预估字节数：约 4.7 KB（4800 字节）
// V1.0.0 | 2026-12-25 结构优化二十：从 modules/362 拆出内容加载、VOICE_LINES 展开、registerVoice 登记与 preloadCoreVoices
export const VER = 'modules/372-voice-catalog.js V1.0.0';

import { registerVoice, ensureVoiceLoaded, isVoiceOutputEnabled } from './370-audio-voice.js';

const BASE = 'assets/voice/';

// 台词表从 content 加载（顶层 await 保证 VOICE_LINES/登记表就绪后再被调用）
const voiceResp = await fetch(new URL('../content/004-voice-lines.json', import.meta.url), { cache: 'no-store' });
if (!voiceResp.ok) throw new Error(`语音台词表加载失败：HTTP ${voiceResp.status}`);
const VOICE_DATA = await voiceResp.json();
const RAW = VOICE_DATA.raw || {};
const COMMON_KILL_RAW = VOICE_DATA.commonKillRaw || [];
const EVENT_RAW = VOICE_DATA.eventRaw || {};

// 展开成 { 角色: { attack:[{text,file,key}], kill:[...], events:{ eventId:[...] } } }，同时发起登记（默认懒加载）
export const VOICE_LINES = {};
for (const name of Object.keys(RAW)) {
    VOICE_LINES[name] = { attack: [], kill: [], events: {} };
    for (const kind of ['attack', 'kill']) {
        (RAW[name][kind] || []).forEach(([text, file], i) => {
            const line = { text, file, key: name + '|' + kind + '|' + i, name, kind };
            VOICE_LINES[name][kind].push(line);
            registerVoice(line.key, BASE + file);
        });
    }
}
export const COMMON_KILL_LINES = COMMON_KILL_RAW.map(([text, file], i) => {
    const line = { text, file, key: 'common|kill|' + i, name: 'common', kind: 'kill' };
    registerVoice(line.key, BASE + file);
    return line;
});

// 核心高频角色预加载名单：开局预热；extraNames 传入本局实际出场阵容，把当局限定精英也一起预热，其余角色仍按首次触发懒加载
export const CORE_PRELOAD_NAMES = VOICE_DATA.corePreloadNames || [];
export function preloadCoreVoices(extraNames) {
    if (!isVoiceOutputEnabled()) return 0;
    const names = new Set(CORE_PRELOAD_NAMES);
    if (Array.isArray(extraNames)) {
        for (const n of extraNames) if (typeof n === 'string' && n) names.add(n);
    }
    let count = 0;
    for (const name of names) {
        const bank = VOICE_LINES[name];
        if (!bank) continue;
        const lines = [
            ...(bank.attack || []),
            ...(bank.kill || []),
            ...Object.values(bank.events || {}).reduce((a, arr) => a.concat(arr), []),
        ];
        for (const line of lines) {
            if (!line || !line.key) continue;
            ensureVoiceLoaded(line.key);
            count++;
        }
    }
    return count;
}

for (const name of Object.keys(EVENT_RAW)) {
    if (!VOICE_LINES[name]) VOICE_LINES[name] = { attack: [], kill: [], events: {} };
    VOICE_LINES[name].events = {};
    for (const ev of Object.keys(EVENT_RAW[name])) {
        VOICE_LINES[name].events[ev] = [];
        EVENT_RAW[name][ev].forEach(([text, file], i) => {
            const line = { text, file, key: name + '|event|' + ev + '|' + i, name, kind: 'event:' + ev };
            VOICE_LINES[name].events[ev].push(line);
            registerVoice(line.key, BASE + file);
        });
    }
}