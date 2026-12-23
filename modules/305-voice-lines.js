// modules/305-voice-lines.js — 角色语音台词表 + 触发规则（demo：张无忌 / 小昭·姊 / 小昭·妹 / 韦一笑）
// 生命周期：页面加载时预加载 assets/voice/*.wav → 战斗里出手命中/击杀/蝶变·飞天时触发（fx/609、fx/610 调 voiceOnTaunt）
// 播放自然化：击杀句短淡出打断；正常速度最多留 1 条待播队列（1.5s 过期丢弃）；4x/8x 不排队、8x 只留击杀句
// 预估字节数：约 8.1 KB（8075 字节）
export const VER = 'modules/305-voice-lines.js V1.3.0';

import { preloadVoice, playVoiceBuffer, isVoicePlaying } from './304-audio-manager.js';
import { GlobalStore } from '../infra/104-global-store.js';

const BASE = 'assets/voice/';

// 台词原文 → 语音文件：文字与 content.taunts 原文一致时按文本精确匹配；
// 匹配不到时按角色轮换兜底（例如 小昭·妹 暂无专用台词池，气泡走「蜘蛛」职业通用池）。
// 格式：[台词原文, 语音文件名]
const RAW = {
    '张无忌': {
        attack: [
            ['看招！太极拳！', 'zwj_attack_1.wav'],
            ['接我一招，乾坤大挪移！', 'zwj_attack_2.wav'],
            ['这一招，四两拨千斤。', 'zwj_attack_3.wav'],
        ],
        kill: [
            ['这就是太极拳的精髓！', 'zwj_kill_1.wav'],
            ['乾坤大挪移之下，无人能敌！', 'zwj_kill_2.wav'],
            ['张无忌，领教了。', 'zwj_kill_3.wav'],
        ],
    },
    '小昭·姊': {
        attack: [
            ['姊姊来陪你过两招～', 'xzz_attack_1.wav'],
            ['别怕，这一招很温柔的。', 'xzz_attack_2.wav'],
            ['蝴蝶穿花，接好了！', 'xzz_attack_3.wav'],
        ],
        kill: [
            ['乖乖睡吧，不疼的。', 'xzz_kill_1.wav'],
            ['姊姊说过，要听话哦。', 'xzz_kill_2.wav'],
        ],
    },
    '小昭·妹': {
        attack: [
            ['蛛丝已经缠上你了。', 'xzm_attack_1.wav'],
            ['妹妹可不会手软哦。', 'xzm_attack_2.wav'],
            ['别动，越动越紧。', 'xzm_attack_3.wav'],
        ],
        kill: [
            ['都说了，别乱动嘛。', 'xzm_kill_1.wav'],
            ['下一个，是谁呢？', 'xzm_kill_2.wav'],
        ],
    },
    '韦一笑': {
        attack: [
            ['青翼蝠王，来去如风！', 'wyx_attack_1.wav'],
            ['哈哈哈，抓不到我！', 'wyx_attack_2.wav'],
            ['让你尝尝蝠影汲血！', 'wyx_attack_3.wav'],
        ],
        kill: [
            ['哼，不自量力！', 'wyx_kill_1.wav'],
            ['被蝠王盯上，还想走？', 'wyx_kill_2.wav'],
            ['想抓我？下辈子吧！', 'wyx_kill_3.wav'],
        ],
    },
};

// 展开成 { 角色: { attack:[{text,file,key}], kill:[...] } }，同时发起预加载
export const VOICE_LINES = {};
for (const name of Object.keys(RAW)) {
    VOICE_LINES[name] = { attack: [], kill: [] };
    for (const kind of ['attack', 'kill']) {
        RAW[name][kind].forEach(([text, file], i) => {
            const line = { text, file, key: name + '|' + kind + '|' + i };
            VOICE_LINES[name][kind].push(line);
            preloadVoice(line.key, BASE + file);
        });
    }
}

// ── 触发规则（集中可调）──
const RULES = {
    voiceVolume: 0.85,      // 语音通道音量（独立于 BGM / 音效）
    attackGapMs: 450,       // 两句语音的最小间隔：避免紧贴抢节奏
    unitCooldownMs: 2500,   // 同一角色攻击句冷却（5v5 同一回合多次出手不必每刀都喊）
    queueTtlMs: 1500,       // 待播队列最长等待：超过即丢，不播过时台词
    fastSpeedMs: 160,       // speed ≤160（4x/8x）视为高速：不排队，忙时直接丢攻击句
    killOnlySpeedMs: 80,    // speed ≤80（8x）只留击杀句
};
let _lastAnyAt = 0;
const _lastUnitAt = new Map();
const _cursor = new Map();
let _pending = null;        // 最多 1 条待播攻击句（后来的覆盖旧的）
let _flushTimer = null;

function getSpeedMs() {
    try { return Number(GlobalStore.get('speed')) || 300; } catch (e) { return 300; }
}

// 调试/验收用：最近 50 条语音触发记录（window.__voiceLog 可直接在控制台看）
export const voiceLog = [];
function log(entry) {
    voiceLog.push(entry);
    if (voiceLog.length > 50) voiceLog.shift();
}
try { if (typeof window !== 'undefined') window.__voiceLog = voiceLog; } catch (e) {}

function scheduleFlush(delay) {
    if (_flushTimer) return;
    _flushTimer = setTimeout(() => { _flushTimer = null; flushPending(); }, delay);
}

// 待播队列只有一个槽位：当前句播完/间隔够了就补播；过期/冷却则丢弃
function flushPending() {
    if (!_pending) return;
    const p = _pending;
    const now = Date.now();
    if (now - p.at > RULES.queueTtlMs) {
        _pending = null;
        log({ t: now, name: p.name, kind: p.kind, text: p.text, line: p.line.text, played: false, why: 'ttl' });
        return;
    }
    if (isVoicePlaying()) { scheduleFlush(100); return; }
    const gapLeft = RULES.attackGapMs - (now - _lastAnyAt);
    if (gapLeft > 0) { scheduleFlush(Math.min(100, Math.max(30, gapLeft))); return; }
    if (now - (_lastUnitAt.get(p.name) || 0) < RULES.unitCooldownMs) {
        _pending = null;
        log({ t: now, name: p.name, kind: p.kind, text: p.text, line: p.line.text, played: false, why: 'cooldown' });
        return;
    }
    _pending = null;
    const played = playVoiceBuffer(p.line.key, RULES.voiceVolume);
    if (played) {
        _lastAnyAt = now;
        _lastUnitAt.set(p.name, now);
    }
    log({ t: now, name: p.name, kind: p.kind, text: p.text, line: p.line.text, played, why: played ? 'ok(queued)' : 'not-ready-or-muted' });
}

// 战斗台词事件入口：kind = 'attack' | 'kill'，text = 气泡上显示的台词原文
// 规则：击杀句立即打断（304 内 45ms 淡出）并取消待播；攻击句按速度/通道/间隔/冷却决定立即播、排队或丢弃
export function voiceOnTaunt(unit, kind, text) {
    const name = unit && unit.name;
    const bank = VOICE_LINES[name];
    if (!bank || !bank[kind] || bank[kind].length === 0) return false;
    const pool = bank[kind];
    let line = pool.find(l => l.text === text);
    if (!line) {
        const ck = name + '|' + kind;
        const idx = (_cursor.get(ck) || 0) % pool.length;
        _cursor.set(ck, idx + 1);
        line = pool[idx];
    }
    const now = Date.now();
    const speed = getSpeedMs();
    if (kind === 'kill') {
        _pending = null;
        const played = playVoiceBuffer(line.key, RULES.voiceVolume);
        if (played) _lastAnyAt = now;
        log({ t: now, name, kind, text, line: line.text, played, why: played ? 'ok' : 'not-ready-or-muted' });
        return played;
    }
    if (speed <= RULES.killOnlySpeedMs) {
        log({ t: now, name, kind, text, line: line.text, played: false, why: 'fast-kill-only' });
        return false;
    }
    if (now - (_lastUnitAt.get(name) || 0) < RULES.unitCooldownMs) {
        log({ t: now, name, kind, text, line: line.text, played: false, why: 'cooldown' });
        return false;
    }
    const busy = isVoicePlaying();
    const gapLeft = RULES.attackGapMs - (now - _lastAnyAt);
    if (!busy && gapLeft <= 0) {
        _pending = null;
        const played = playVoiceBuffer(line.key, RULES.voiceVolume);
        if (played) {
            _lastAnyAt = now;
            _lastUnitAt.set(name, now);
        }
        log({ t: now, name, kind, text, line: line.text, played, why: played ? 'ok' : 'not-ready-or-muted' });
        return played;
    }
    if (speed <= RULES.fastSpeedMs) {
        log({ t: now, name, kind, text, line: line.text, played: false, why: 'fast-busy' });
        return false;
    }
    _pending = { name, kind, text, line, at: now };
    log({ t: now, name, kind, text, line: line.text, played: false, why: 'queued' });
    scheduleFlush(Math.min(100, Math.max(30, gapLeft > 0 ? gapLeft : 80)));
    return false;
}