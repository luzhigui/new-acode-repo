// modules/362-voice-lines.js — 角色语音台词表 + 触发规则（攻击/击杀 + 精英特殊事件）
// 生命周期：台词表只登记 assets/voice/*.wav 地址（懒加载）→ 战斗里命中/击杀/特殊事件首次触发时按需加载并播放（fx/610、player/504 调 voiceOnTaunt / voiceOnEvent / voiceOnFact）
// 播放自然化：击杀句短淡出打断；正常速度最多留 1 条待播队列（1.5s 过期丢弃）；特殊事件句优先于攻击句，自带事件冷却；4x/8x 不排队、8x 只留击杀句
// 台词同步：实际起播时通过 FX_SIGNALS.DANMAKU 在角色头顶弹同句台词气泡；609 已弹过同句时跳过避免双气泡
// 战报记录：实际起播时回调 setVoicePlayHook 注入的记录器（player/513 写入当前战报步 voiceLines）
// 台词表真源：content/004-voice-lines.json（本文件只留加载/触发/播放规则）
// 预估字节数：约 20 KB
export const VER = 'modules/362-voice-lines.js V1.9.0';

import { registerVoice, ensureVoiceLoaded, isVoiceLoaded, isVoiceOutputEnabled, playVoiceBuffer, isVoicePlaying } from './304-audio-manager.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';

const BASE = 'assets/voice/';

// 台词原文 → 语音文件：文字与 content.taunts 原文一致时按文本精确匹配；
// 匹配不到时按角色轮换兜底（例如 小昭·妹 暂无专用台词池，气泡走「蜘蛛」职业通用池）。
// 格式：[台词原文, 语音文件名]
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

// ── 触发规则（集中可调）──
const RULES = {
    voiceVolume: 0.85,      // 语音通道音量（独立于 BGM / 音效）
    attackGapMs: 450,       // 两句语音的最小间隔：避免紧贴抢节奏
    unitCooldownMs: 2500,   // 同一角色攻击句冷却（5v5 同一回合多次出手不必每刀都喊）
    queueTtlMs: 1500,       // 待播队列最长等待：超过即丢，不播过时台词
    eventCooldownMs: 6000,  // 同一角色同一特殊事件的默认冷却
    fastSpeedMs: 160,       // speed ≤160（4x/8x）视为高速：不排队，忙时直接丢攻击句
    killOnlySpeedMs: 80,    // speed ≤80（8x）只留击杀句
};
// 高频事件单独拉长冷却，避免刷屏
const EVENT_COOLDOWNS = {
    dodge: 9000, shield: 10000, rebound: 7000, combo: 4000,
    yehuo: 10000, burst: 7000, poison: 5000, hit: 5000, bagAlly: 9000, bagEnemy: 9000,
    inspire: 12000, summon: 12000, round3: 18000, attach: 15000, ascend: 15000, strike: 8000,
    mimic: 9000, trick: 8000, rage: 8000, reveal: 8000, undying: 8000, execute: 6000,
};
let _lastAnyAt = 0;
const _lastUnitAt = new Map();
const _lastEventAt = new Map();
const _seenFacts = new WeakSet();
const _cursor = new Map();
let _pending = null;        // 最多 1 条待播句（后来的覆盖旧的；事件句优先于攻击句）
let _flushTimer = null;
let _playToken = 0;         // 懒加载回调判新旧：新句起播后旧的回调作废

function getSpeedMs() {
    try { return Number(GlobalStore.get('speed')) || 300; } catch (e) { return 300; }
}

// 台词对应的实时单位：战报事件入口常只传 { name }，气泡需要带 uid/camp/pos 的真实单位对象
function resolveLiveUnit(unit) {
    if (!unit) return null;
    let units = [];
    try {
        const bs = GlobalStore.get('battleStore');
        const st = bs && typeof bs.getState === 'function' ? bs.getState() : null;
        units = (st && st.units) || [];
    } catch (e) {}
    if (unit.uid != null) {
        const byUid = units.find(u => u && u.uid === unit.uid);
        if (byUid) return byUid;
    }
    if (unit.name) {
        const byName = units.find(u => u && u.name === unit.name && u.pos != null && u.camp != null);
        if (byName) return byName;
    }
    return (unit.pos != null && unit.camp != null) ? unit : null;
}

function emitVoiceBubble(unit, text, opts) {
    if (!text || !unit || (opts && opts.skipBubble)) return false;
    const u = resolveLiveUnit(unit);
    if (!u || u.pos == null || u.camp == null) return false;
    try {
        eventBus.emit(FX_SIGNALS.DANMAKU, { unit: u, text });
        return true;
    } catch (e) { return false; }
}

// 实际起播回调（战报记录用）：setVoicePlayHook(fn) 注入；fn 收到 { name, kind, text, at }
let _voicePlayHook = null;
export function setVoicePlayHook(fn) {
    _voicePlayHook = typeof fn === 'function' ? fn : null;
}
function notifyVoicePlayed(line, unit) {
    if (!_voicePlayHook || !line) return;
    try {
        _voicePlayHook({
            name: (unit && unit.name) || line.name || '',
            kind: line.kind || '',
            text: line.text || '',
            at: Date.now()
        });
    } catch (e) {}
}

// 播放一条台词：已缓存同步起播；首次触发按需加载，加载完成时若没被更新的句子顶掉则自动补播
// 实际起播（或懒加载补播成功）时才弹同句台词气泡，保证“听到哪句、画面就显示哪句”
function playLine(line, unit, opts) {
    const token = ++_playToken;
    if (isVoiceLoaded(line.key)) {
        const played = playVoiceBuffer(line.key, RULES.voiceVolume);
        if (played) {
            emitVoiceBubble(unit, line.text, opts);
            notifyVoicePlayed(line, unit);
        }
        return played;
    }
    if (!isVoiceOutputEnabled()) return false;
    ensureVoiceLoaded(line.key).then(ok => {
        if (ok && token === _playToken) {
            const played = playVoiceBuffer(line.key, RULES.voiceVolume);
            emitVoiceBubble(unit, line.text, opts);
            if (played) notifyVoicePlayed(line, unit);
        }
    });
    return true; // 按已起播处理：避免同一句未加载完时被连续触发堆积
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
    const ttl = p.ttl || RULES.queueTtlMs;
    if (now - p.at > ttl) {
        _pending = null;
        log({ t: now, name: p.name, kind: p.kind, text: p.text, line: p.line.text, played: false, why: 'ttl' });
        return;
    }
    if (isVoicePlaying()) { scheduleFlush(100); return; }
    const gapLeft = RULES.attackGapMs - (now - _lastAnyAt);
    if (gapLeft > 0) { scheduleFlush(Math.min(100, Math.max(30, gapLeft))); return; }
    if (!p.isEvent && now - (_lastUnitAt.get(p.name) || 0) < RULES.unitCooldownMs) {
        _pending = null;
        log({ t: now, name: p.name, kind: p.kind, text: p.text, line: p.line.text, played: false, why: 'cooldown' });
        return;
    }
    _pending = null;
    const played = playLine(p.line, p.unit, { skipBubble: p.skipBubble });
    if (played) {
        _lastAnyAt = now;
        _lastUnitAt.set(p.name, now);
    }
    log({ t: now, name: p.name, kind: p.kind, text: p.text, line: p.line.text, played, why: played ? (p.isEvent ? 'ok(queued-event)' : 'ok(queued)') : 'not-ready-or-muted' });
}

function isCommonMobUnit(unit) {
    const name = unit && unit.name;
    if (!name || name === '木桩弟子') return false;
    const bank = VOICE_LINES[name];
    return !(bank && bank.kill && bank.kill.length > 0);
}

// 战斗台词事件入口：kind = 'attack' | 'kill'，text = 气泡上显示的台词原文
// 规则：击杀句立即打断（304 内 45ms 淡出）并取消待播；攻击句按速度/通道/间隔/冷却决定立即播、排队或丢弃
export function voiceOnTaunt(unit, kind, text) {
    const name = unit && unit.name;
    const bank = VOICE_LINES[name];
    let pool = bank && bank[kind];
    let commonFallback = false;
    if ((!pool || pool.length === 0) && kind === 'kill' && isCommonMobUnit(unit)) {
        pool = COMMON_KILL_LINES;
        commonFallback = true;
    }
    if (!pool || pool.length === 0) return false;
    let line = pool.find(l => l.text === text);
    if (!line) {
        const ck = name + '|' + kind;
        const idx = (_cursor.get(ck) || 0) % pool.length;
        _cursor.set(ck, idx + 1);
        line = pool[idx];
    }
    const now = Date.now();
    const speed = getSpeedMs();
    // 609 已弹过同句气泡则跳过；杂兵共享短吼沿用职业击杀气泡，也不重复弹
    const skipBubble = commonFallback || (!!text && text === line.text);
    if (kind === 'kill') {
        _pending = null;
        const played = playLine(line, unit, { skipBubble });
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
        const played = playLine(line, unit, { skipBubble });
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
    if (_pending && _pending.isEvent) {
        log({ t: now, name, kind, text, line: line.text, played: false, why: 'event-queued' });
        return false;
    }
    _pending = { name, kind, text, line, at: now, unit, skipBubble };
    log({ t: now, name, kind, text, line: line.text, played: false, why: 'queued' });
    scheduleFlush(Math.min(100, Math.max(30, gapLeft > 0 ? gapLeft : 80)));
    return false;
}

// 特殊事件台词入口：unit = 角色对象（只需 name），eventId 对应 EVENT_RAW 的键
// 事件句有自己的冷却（EVENT_COOLDOWNS），且排队时优先于攻击句
export function voiceOnEvent(unit, eventId, opts) {
    const name = unit && unit.name;
    const bank = VOICE_LINES[name] && VOICE_LINES[name].events;
    const pool = bank && bank[eventId];
    if (!pool || pool.length === 0) return false;
    const now = Date.now();
    const speed = getSpeedMs();
    const cdKey = name + '|' + eventId;
    const cooldown = EVENT_COOLDOWNS[eventId] || RULES.eventCooldownMs;
    if (now - (_lastEventAt.get(cdKey) || 0) < cooldown) {
        log({ t: now, name, kind: 'event:' + eventId, text: opts && opts.text || null, line: null, played: false, why: 'event-cooldown' });
        return false;
    }
    const ck = name + '|event|' + eventId;
    const idx = (_cursor.get(ck) || 0) % pool.length;
    _cursor.set(ck, idx + 1);
    const line = (opts && opts.text && pool.find(l => l.text === opts.text)) || pool[idx];
    _lastEventAt.set(cdKey, now);
    if (speed <= RULES.killOnlySpeedMs) {
        log({ t: now, name, kind: 'event:' + eventId, text: opts && opts.text || null, line: line.text, played: false, why: 'fast-kill-only' });
        return false;
    }
    const busy = isVoicePlaying();
    const gapLeft = RULES.attackGapMs - (now - _lastAnyAt);
    if (!busy && gapLeft <= 0) {
        _pending = null;
        const played = playLine(line, unit);
        if (played) {
            _lastAnyAt = now;
            _lastUnitAt.set(name, now);
        }
        log({ t: now, name, kind: 'event:' + eventId, text: line.text, line: line.text, played, why: played ? 'ok(event)' : 'not-ready-or-muted' });
        return played;
    }
    if (speed <= RULES.fastSpeedMs) {
        log({ t: now, name, kind: 'event:' + eventId, text: line.text, line: line.text, played: false, why: 'fast-busy' });
        return false;
    }
    _pending = { name, kind: 'event:' + eventId, isEvent: true, text: line.text, line, at: now, ttl: 2500, unit };
    log({ t: now, name, kind: 'event:' + eventId, text: line.text, line: line.text, played: false, why: 'queued(event)' });
    scheduleFlush(Math.min(100, Math.max(30, gapLeft > 0 ? gapLeft : 80)));
    return false;
}

// ── 战报事实 → 特殊事件台词映射 ──
function fireEvent(name, eventId) {
    return voiceOnEvent({ name }, eventId);
}

// 结构化语音提示（非枚举属性 voiceCue: { name, event }）：优先级最高，不再靠战报文本猜事件
function fireCue(cue) {
    if (!cue || typeof cue !== 'object') return false;
    const name = cue.name || cue.unitName;
    const eventId = cue.event || cue.eventId;
    if (!name || !eventId) return false;
    fireEvent(name, eventId);
    return true;
}

function handleAnnounce(d) {
    const skill = d.skillName || '';
    const note = d.note || '';
    const who = d.unitName || '';
    switch (skill) {
        case '破障':
            if (who === '张无忌' || note.includes('张无忌')) fireEvent('张无忌', 'pozhang');
            break;
        case '弹指神通':
            if (note.includes('点中') && !note.includes('未点中') && !note.includes('霸体')) fireEvent('杨逍', 'dianxue');
            break;
        case '先机':
            if (note.includes('抢先出手')) fireEvent('杨逍', 'xianji');
            break;
        case '鹰王威压':
            fireEvent('殷天正', 'counter');
            break;
        case '蓄力':
            if (who === '寒离飒') fireEvent('寒离飒', 'charge');
            break;
        case '蓄意轰拳':
            if (who === '寒离飒') fireEvent('寒离飒', 'burst');
            break;
        case '群狮血誓':
            if (note.includes('召唤')) fireEvent('金毛狮王谢逊', 'summon');
            break;
        case '雄狮振奋':
            fireEvent('金毛狮王谢逊', 'inspire');
            break;
        case '毁容潜伏':
            fireEvent('范遥', 'reveal');
            break;
        case '断锤三式':
            if (note.includes('屹立不倒') || note.includes('锤裂人未倒')) fireEvent('庄铮', 'undying');
            break;
        case '布袋':
            if (note.includes('保护：')) fireEvent('说不得', 'bagAlly');
            else if (note.includes('装袋：')) fireEvent('说不得', 'bagEnemy');
            break;
        case '正义国字脸':
            fireEvent('胖远桥', 'face');
            break;
        case '年轻气盛':
            fireEvent('胖远桥', 'young');
            break;
        case '金刚不坏':
            if (note.includes('加持护罩')) fireEvent('空见', 'shield');
            break;
        case '逗你玩':
            fireEvent('空见', 'trick');
            break;
        case '两仪互换':
            fireEvent('何太冲', 'swap');
            break;
        case '箭靶标记':
            fireEvent('何太冲', 'mark');
            break;
        case '八卦阵':
            fireEvent('张三丰', 'bagua');
            break;
        case '业火轮回':
            if (note.includes('业火引爆')) fireEvent('空闻', 'yehuo');
            break;
        case '业火·九重':
        case '业火·二十重':
            fireEvent('空闻', 'awaken');
            break;
        case '妒心奇毒':
            if (note.includes('下了无解奇毒')) fireEvent('班淑娴', 'poison');
            break;
        case '丧夫狂怒':
            fireEvent('班淑娴', 'rage');
            break;
        case '炎爆':
            fireEvent('炎魔狮王', 'burst');
            break;
        case '魔化':
            if (note.includes('发狂') && note.includes('造成')) fireEvent('魔化谢逊', 'blast');
            break;
        case '冲刺·七伤齐发':
            fireEvent('唐文亮', 'dash');
            break;
        case '同归于尽':
            if (who === '唐文亮' || note.includes('唐文亮')) fireEvent('唐文亮', 'death');
            break;
        case '毒爆':
            fireEvent('鹿杖客', 'burst');
            break;
        case '喂毒':
            fireEvent('鹤笔翁', 'hit');
            break;
        case '圣火不熄':
            if (who === '渡厄') fireEvent('渡厄', 'revive');
            break;
        default:
            break;
    }
}

// 供 player/504 在播放每条原始战报前调用：扫描 fact 树并触发对应特殊事件台词
// resolveName(uid) 可选：把单位 uid 解析为名字（用于 FORTIFY_REBOUND 这类只带 uid 的事实）
export function voiceOnFact(entry, resolveName) {
    if (!entry || typeof entry !== 'object') return;
    if (_seenFacts.has(entry)) return;
    _seenFacts.add(entry);
    if (fireCue(entry.voiceCue)) return;
    if (Array.isArray(entry.entries)) {
        for (const child of entry.entries) voiceOnFact(child, resolveName);
    }
    const d = entry.data || {};
    if (fireCue(d.voiceCue)) return;
    if (Array.isArray(d.entries)) {
        for (const child of d.entries) voiceOnFact(child, resolveName);
    }
    const ft = entry.factType;
    if (!ft) return;
    if (ft === FACT_TYPES.SKILL_ANNOUNCE) {
        handleAnnounce(d);
        return;
    }
    switch (ft) {
        case FACT_TYPES.ZHANG_TAUNT:
            if (d.unitName === '张无忌' && String(d.taunt || '').includes('全忘光')) fireEvent('张无忌', 'ronghui');
            break;
        case FACT_TYPES.WEI_LEECH:
            if (d.unitName === '韦一笑') fireEvent('韦一笑', 'leech');
            break;
        case FACT_TYPES.DODGE: {
            const dn = (d.dodger && d.dodger.name) || d.dodgerName || '';
            if (dn === '韦一笑') fireEvent('韦一笑', 'dodge');
            else if (dn === '渡难') fireEvent('渡难', 'dodge');
            break;
        }
        case FACT_TYPES.SUMMON_UNIT:
            if (d.byName === '灭绝师太') fireEvent('灭绝师太', 'summon');
            break;
        case FACT_TYPES.WARRIOR_EXECUTE:
        case FACT_TYPES.CLAW_EXECUTE:
            if (d.unitName === '周芷若') fireEvent('周芷若', 'execute');
            break;
        case FACT_TYPES.XING_FEN_EXTRA_ATTACK:
            if (d.unitName === '宋青书') fireEvent('宋青书', 'combo');
            break;
        case FACT_TYPES.KU_LIAN_PRIORITY:
            if (d.unitName === '宋青书') fireEvent('宋青书', 'strike');
            break;
        case FACT_TYPES.PHANTOM_CONFUSE:
            if (d.deceiver === '成昆' && !d.deceiverIsSpider) fireEvent('成昆', 'confuse');
            break;
        case FACT_TYPES.XUAN_MING_POISONED:
            if (d.attackerName === '鹿杖客') fireEvent('鹿杖客', 'poison');
            break;
        case FACT_TYPES.XUAN_MING_LINK_ATTACK:
            if (d.unitName === '鹤笔翁') fireEvent('鹤笔翁', 'hit');
            break;
        case FACT_TYPES.DOUBLE_STRIKE:
            if (d.unitName === '渡劫') fireEvent('渡劫', 'combo');
            break;
        case FACT_TYPES.FORTIFY_REBOUND: {
            const dn = typeof resolveName === 'function' ? resolveName(d.unitUid) : '';
            if (dn === '渡厄') fireEvent('渡厄', 'rebound');
            break;
        }
        case FACT_TYPES.BUFF_SUMMARY:
            if (d.buff && d.buff.name === '严阵以待') fireEvent('张三丰', 'round3');
            break;
        default:
            break;
    }
}