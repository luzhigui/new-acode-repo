// modules/361-error-capture-data.js — 报错捕获数据层（错误记录/切片/报告生成/格式化），从旧报错捕获文件拆出（现 ui/730）
// 预估字节数：约 32.4 KB（33189 字节）
// V1.1.1 | 2026-01-01 锚点快照 ±2 行容错带近似标记（requestedLogNo/approx/approxDelta）；DOM 序号不冒充 battleLog 下标；切片预算 from 防 NaN
// V1.1.0 | 2026-12-28 切片证据链升级：全量单位(含召唤物/uid/状态)、锚点时刻状态环形快照、锚点步完整 fact、显示轨迹/重复检测、生命周期标签辅助
// V1.0.0 | 2026-12-23 从报错捕获旧址拆出纯数据与切片逻辑，DOM 面板与捕获挂载后迁至 ui/730
export const VER = 'modules/361-error-capture-data.js V1.1.1';

import { GlobalStore } from '../infra/104-global-store.js';

// Bug 记录：本会话错误 + 本地已保存列表
export const bugRecords = [];
export const REPORT_MAX_CHARS = 20000;
export const BUG_STORE_KEY = 'dsh_bug_records_v1';
export const MAX_SAVED = 60;
export const MAX_DETAIL_CHARS = 200000;
export const SLICE_MAX_BYTES = 16384;
export const LOG_CTX_BEFORE = 30;
export const LOG_CTX_AFTER = 5;
export const LOG_CTX_MIN_KEEP = 3;
export const LOG_TAIL_LIMIT = 40;
export const SNAP_RING_LIMIT = 120;
export const UI_TRACE_LIMIT = 80;

// Bug 记录生命周期标签（tools/8038 与后续回归台账共用同一口径）
export const BUG_STATUSES = [
    { key: 'open', label: '待处理' },
    { key: 'confirmed', label: '已确认' },
    { key: 'fixed', label: '已修复' },
    { key: 'guarded', label: '已加守门' },
    { key: 'out_of_scope', label: '自动化不在射程' },
    { key: 'wontfix', label: '不修/预期' }
];
export function normalizeBugStatus(s) {
    const hit = BUG_STATUSES.find(x => x.key === s);
    return hit ? hit.key : 'open';
}
export function bugStatusLabel(s) {
    const hit = BUG_STATUSES.find(x => x.key === normalizeBugStatus(s));
    return hit ? hit.label : '待处理';
}
// 简单稳定的状态标签/重复判定签名：同一段描述 + 同一批角色视为同一问题
export function bugSignature(rec) {
    const norm = (s) => String(s == null ? '' : s).replace(/【(应该|步骤|实际)】/g, '').replace(/\s+/g, '').toLowerCase();
    const base = norm(rec && rec.note) + '|' + (rec && Array.isArray(rec.units) ? rec.units.slice().sort().join(',') : '');
    let h = 2166136261;
    for (let i = 0; i < base.length; i++) {
        h ^= base.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return 'bug-' + (h >>> 0).toString(36);
}
export function saveBugStatus(id, status, extra) {
    const arr = loadSaved();
    const i = arr.findIndex(r => r && r.id === id);
    if (i < 0) return null;
    arr[i] = Object.assign({}, arr[i], { status: normalizeBugStatus(status), updatedAt: nowIso() }, extra || {});
    if (!persistSaved(arr)) return null;
    return arr[i];
}

export function nowIso() { return new Date().toISOString(); }
export function safeJson(v, maxLen) {
    try {
        let s = JSON.stringify(v);
        if (maxLen && s && s.length > maxLen) s = s.slice(0, maxLen) + '…(截断)';
        return s;
    } catch (e) { return String(v); }
}
function pad2(n) { return (n < 10 ? '0' : '') + n; }
export function fmtTime(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso || '');
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
        ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}
export function fmtClock(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
}

// 把一坨原始报错压成一句人话（面板一行一条用）
export function summarizeError(text, type) {
    const raw = String(text == null ? '' : text).replace(/\r/g, '');
    const lines = raw.split('\n').map(s => s.trim()).filter(Boolean);
    let head = '';
    for (const l of lines) {
        if (/^at\s/.test(l) || /^Caused by/.test(l)) continue;   // 跳过堆栈行
        head = l;
        break;
    }
    head = head || raw.trim() || '（空白内容）';
    head = head.replace(/^[A-Za-z]:\\[^\s:]+\s*/, '');           // 去掉绝对路径
    head = head.replace(/\(\S+:\d+:\d+\)$/, '');                // 去掉 (file:line:col)
    head = head.replace(/^[\[【][^\]】]{0,30}[\]】]\s*/, '');     // 去掉 [模块名] 前缀
    head = head.replace(/\s{2,}/g, ' ').trim();
    if (head.length > 60) head = head.slice(0, 58) + '…';

    const rules = [
        [/数据|格式|解析|schema|parse|JSON|列表|类型不对/i, '战斗数据格式报错'],
        [/网络|fetch|websocket|socket|连接|断线|超时|房间/i, '网络异常'],
        [/加载|load|资源|图片|音频|纹理|404|找不到文件/i, '资源加载失败'],
        [/undefined|null|is not a function|TypeError|类型|未定义/i, '脚本类型错误'],
        [/内存|溢出|卡死|性能|崩溃/i, '运行异常']
    ];
    let kind = type === 'warn' ? '告警' : '脚本报错';
    for (const [re, label] of rules) { if (re.test(head)) { kind = label; break; } }
    // 首行本身已经写了「报错/异常/失败」，不再叠前缀
    if (/报错|异常|失败|Error|error/.test(head)) return head;
    return kind + '：' + head;
}

export function loadSaved() {
    try {
        const raw = localStorage.getItem(BUG_STORE_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
}
export function persistSaved(arr, onError) {
    try {
        localStorage.setItem(BUG_STORE_KEY, JSON.stringify(arr));
        return true;
    } catch (e) {
        if (onError) onError();
        return false;
    }
}

// ---------- 战场日志原文：切片的核心证据 ----------
// 日志正文是 HTML（带 <span> 高亮），这里只去标签、保原文，不做摘要、不截半句。
function stripLogHtml(s) {
    return String(s == null ? '' : s)
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]*>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/[ \t\u00a0]+/g, ' ')
        .trim();
}
function flattenLogEntry(e) {
    if (!e) return '';
    if (typeof e === 'string') return stripLogHtml(e);
    if (e.quiet) return '';                       // 「只记账不上屏」的条目不算日志正文
    if (Array.isArray(e.entries)) {
        return e.entries.map(x => (x && x.text ? stripLogHtml(x.text) : '')).filter(Boolean).join(' ');
    }
    return e.text ? stripLogHtml(e.text) : '';
}
// 当前战斗日志的末尾若干行（逐字）；nos 是每行在 battleLog 里的原始下标。
//   从尾部倒着取，console.error/warn 每次都调用也不会把整本战报扫一遍。
export function captureLogTail(limit) {
    let entries = [];
    try { entries = GlobalStore.get('battleLog') || []; } catch (e) { entries = []; }
    const need = limit > 0 ? limit : entries.length;
    const lines = [];
    const nos = [];
    for (let i = entries.length - 1; i >= 0 && lines.length < need; i--) {
        const t = flattenLogEntry(entries[i]);
        if (t) { lines.unshift(t); nos.unshift(i); }
    }
    return { total: entries.length, from: nos.length ? nos[0] : entries.length, lines: lines, nos: nos };
}

// ---------- 锚点时刻证据：日志行快照环形缓冲 + 显示事件轨迹 ----------
// 为什么在 player/504 每条日志行播放前拍快照：
//   旧切片 units 是「保存那一刻」的 UI 十人，锚点行早已过去时血量和状态全对不上；
//   环里同时留 before/after，既能看到锚点时刻状态，也能看出这一行到底改了什么。
const _snapRing = [];
const _uiTrace = [];
function compactStateVal(v, maxLen = 80) {
    if (v === null || v === undefined) return v;
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    if (typeof v === 'string') return v.length > maxLen ? v.slice(0, maxLen) + '…' : v;
    try {
        const s = JSON.stringify(v);
        if (s && s.length <= maxLen) return v;
        return s ? s.slice(0, maxLen) + '…' : String(v);
    } catch (e) { return String(v); }
}
function compactUnitForSnapshot(u) {
    if (!u) return null;
    const out = {
        uid: u.uid != null ? u.uid : null,
        name: u.name || '',
        camp: u.camp != null ? u.camp : null,
        pos: u.pos != null ? u.pos : null,
        hp: typeof u.hp === 'number' ? u.hp : null,
        maxHp: typeof u.maxHp === 'number' ? u.maxHp : null,
        alive: u.alive !== false,
        summon: !!(u.isSummon || u.isCarryEagle || u.isEagleFemale)
    };
    const st = (u.state && typeof u.state === 'object') ? u.state : null;
    if (st) {
        const state = {};
        let n = 0;
        for (const k of Object.keys(st)) {
            const v = st[k];
            if (v === null || v === undefined || v === 0 || v === false) continue;
            if (Array.isArray(v) && !v.length) continue;
            if (typeof v === 'function') continue;
            state[k] = compactStateVal(v);
            if (++n >= 14) break;
        }
        if (Object.keys(state).length) out.state = state;
    }
    return out;
}
function compactUnitList(units) {
    const arr = Array.isArray(units) ? units : [];
    return arr.map(compactUnitForSnapshot).filter(Boolean);
}
export function clearBugEvidence() {
    _snapRing.length = 0;
    _uiTrace.length = 0;
}
export function recordLogSnapshot(logNo, meta, units) {
    if (typeof logNo !== 'number' || !isFinite(logNo)) return;
    for (let i = _snapRing.length - 1; i >= 0; i--) {
        if (_snapRing[i].logNo === logNo) _snapRing.splice(i, 1);
    }
    const m = meta || {};
    _snapRing.push({
        logNo: logNo,
        at: Date.now(),
        round: typeof m.round === 'number' ? m.round : null,
        factIndex: typeof m.factIndex === 'number' ? m.factIndex : null,
        factType: m.factType || null,
        text: stripLogHtml(m.text || '').slice(0, 260),
        before: compactUnitList(units),
        after: null
    });
    while (_snapRing.length > SNAP_RING_LIMIT) _snapRing.shift();
}
export function updateLogSnapshotAfter(logNo, units) {
    for (let i = _snapRing.length - 1; i >= 0; i--) {
        if (_snapRing[i].logNo === logNo) {
            _snapRing[i].after = compactUnitList(units);
            return true;
        }
    }
    return false;
}
function findSnapshotByText(text) {
    const norm = String(text || '').replace(/\s+/g, ' ').trim();
    if (!norm) return null;
    for (let i = _snapRing.length - 1; i >= 0; i--) {
        const t = _snapRing[i].text;
        if (t && (t === norm || norm.includes(t) || t.includes(norm))) return _snapRing[i];
    }
    return null;
}
export function getAnchorSnapshot(logNo) {
    let hit = null;
    let exact = false;
    if (typeof logNo === 'number' && isFinite(logNo)) {
        for (let i = _snapRing.length - 1; i >= 0; i--) {
            if (_snapRing[i].logNo === logNo) { hit = _snapRing[i]; exact = true; break; }
        }
        if (!hit) {
            for (let d = 1; d <= 2 && !hit; d++) {
                for (let i = _snapRing.length - 1; i >= 0; i--) {
                    if (Math.abs(_snapRing[i].logNo - logNo) <= d) { hit = _snapRing[i]; break; }
                }
            }
        }
    }
    if (!hit) return null;
    let out;
    try { out = JSON.parse(JSON.stringify(hit)); } catch (e) { out = hit; }
    if (typeof logNo === 'number' && isFinite(logNo)) {
        out.requestedLogNo = logNo;
        out.approxDelta = out.logNo - logNo;
        out.approx = !exact && out.approxDelta !== 0;
    }
    return out;
}
export function getSnapshotRingSize() { return _snapRing.length; }
export function recordUiTrace(evt) {
    if (!evt || typeof evt !== 'object') return;
    const item = {
        t: Date.now(),
        kind: String(evt.kind || 'float'),
        uid: evt.uid != null ? evt.uid : null,
        name: evt.name || null,
        text: evt.text != null ? String(evt.text).slice(0, 60) : '',
        value: (typeof evt.value === 'number' || typeof evt.value === 'string') ? evt.value : null,
        logNo: typeof evt.logNo === 'number' ? evt.logNo : null,
        domLines: typeof evt.domLines === 'number' ? evt.domLines : null
    };
    _uiTrace.push(item);
    while (_uiTrace.length > UI_TRACE_LIMIT) _uiTrace.shift();
}
export function getUiTrace(limit) {
    const n = limit > 0 ? limit : _uiTrace.length;
    return _uiTrace.slice(-n).map(x => Object.assign({}, x));
}
export function detectDuplicateLines(lines) {
    const out = [];
    const arr = Array.isArray(lines) ? lines : [];
    const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
    for (let i = 0; i < arr.length && out.length < 5; i++) {
        const cur = norm(arr[i]);
        if (cur.length < 4) continue;
        for (let gap = 1; gap <= 3 && i - gap >= 0; gap++) {
            if (cur === norm(arr[i - gap])) {
                out.push({ index: i, prevIndex: i - gap, gap: gap, text: cur.slice(0, 100) });
                break;
            }
        }
    }
    return out;
}
export function detectDuplicateUiTrace(trace) {
    const out = [];
    const arr = Array.isArray(trace) ? trace : [];
    for (let i = 1; i < arr.length && out.length < 5; i++) {
        const a = arr[i];
        for (let gap = 1; gap <= 2 && i - gap >= 0; gap++) {
            const b = arr[i - gap];
            if (!a || !b) continue;
            const sameKind = a.kind === b.kind;
            const sameUid = (a.uid != null && b.uid != null) ? a.uid === b.uid : a.name && a.name === b.name;
            const sameText = String(a.text || '') === String(b.text || '');
            const close = typeof a.t === 'number' && typeof b.t === 'number' ? Math.abs(a.t - b.t) <= 1500 : true;
            if (sameKind && sameUid && sameText && close) {
                out.push({ index: i, prevIndex: i - gap, kind: a.kind, uid: a.uid, name: a.name, text: a.text, gapMs: close ? Math.abs(a.t - b.t) : null });
                break;
            }
        }
    }
    return out;
}

// 结构化压缩 fact：优先保留归属/技能/数值/恢复行动等关键字段，不把 JSON 直接从 160 字处砍断
const FACT_PRIORITY_KEYS = [
    'unitName', 'unitUid', 'camp', 'skillName', 'label', 'note',
    'attacker', 'target', 'defender', 'dodger', 'source', 'victim',
    'heal', 'hpBefore', 'hpAfter', 'hp', 'dmg', 'damage', 'amount', 'value', 'dmgResult',
    'floatText', 'floatUid', 'restoreActed', 'reason',
    'summonName', 'summonUid', 'byName', 'byUid', 'unit', 'round', 'pos'
];
function slimFactValue(v, depth = 0) {
    if (v === null || v === undefined) return v;
    if (typeof v === 'string') return v.length > 140 ? v.slice(0, 140) + '…' : v;
    if (typeof v === 'number' || typeof v === 'boolean') return v;
    if (depth >= 2) return '[obj]';
    if (Array.isArray(v)) return v.slice(0, 4).map(x => slimFactValue(x, depth + 1));
    const out = {};
    let n = 0;
    for (const k of Object.keys(v)) {
        if (typeof v[k] === 'function') continue;
        out[k] = slimFactValue(v[k], depth + 1);
        if (++n >= 10) break;
    }
    return out;
}
export function compactFactStructured(f) {
    if (!f || !f.factType) return null;
    const d = (f.data && typeof f.data === 'object') ? f.data : {};
    const data = {};
    let n = 0;
    const used = new Set();
    for (const k of FACT_PRIORITY_KEYS) {
        if (!(k in d)) continue;
        const v = d[k];
        if (v === null || v === undefined || typeof v === 'function') continue;
        data[k] = slimFactValue(v, 0);
        used.add(k);
        if (++n >= 12) break;
    }
    for (const k of Object.keys(d)) {
        if (used.has(k) || typeof d[k] === 'function') continue;
        const v = d[k];
        if (v === null || v === undefined) continue;
        data[k] = slimFactValue(v, 0);
        if (++n >= 16) break;
    }
    return { factType: String(f.factType), data: data };
}
function flattenedFactForTrace(f) {
    const s = compactFactStructured(f);
    return s ? s : null;
}

function rosterFromUnits(list, map) {
    for (const u of list || []) {
        if (!u || !u.name) continue;
        const prev = map.get(u.name);
        if (!prev) {
            map.set(u.name, {
                uid: u.uid != null ? u.uid : null,
                name: u.name,
                camp: u.camp != null ? u.camp : prev && prev.camp,
                summon: !!(u.isSummon || u.isCarryEagle || u.isEagleFemale || (prev && prev.summon))
            });
        } else if (prev.uid == null && u.uid != null) {
            prev.uid = u.uid;
        }
    }
}
function currentStoreUnits() {
    try {
        const bs = GlobalStore.get('battleStore');
        const st = bs && typeof bs.getState === 'function' ? bs.getState() : null;
        if (st && Array.isArray(st.units)) return st.units;
    } catch (e) { /* ignore */ }
    try {
        const ui = GlobalStore.get('UI') || {};
        return [...(ui.allyTeam || []), ...(ui.enemyTeam || [])].filter(Boolean);
    } catch (e) { return []; }
}
function getBattleRoster() {
    const map = new Map();
    try {
        const fn = typeof window !== 'undefined' ? window.__BUG_UNITS__ : null;
        const list = typeof fn === 'function' ? fn() : [];
        if (Array.isArray(list)) rosterFromUnits(list, map);
    } catch (e) { /* ignore */ }
    rosterFromUnits(currentStoreUnits(), map);
    if (!map.size) {
        try {
            const ui = GlobalStore.get('UI') || {};
            rosterFromUnits([...(ui.allyTeam || []), ...(ui.enemyTeam || [])], map);
        } catch (e) { /* ignore */ }
    }
    // 锚点时刻快照里出现过、但保存时已退场的召唤物也要认得出名字
    for (const snap of _snapRing.slice(-30)) {
        rosterFromUnits((snap.before || []), map);
        rosterFromUnits((snap.after || []), map);
    }
    return [...map.values()];
}
function uniqueNames(list) {
    const out = [];
    for (const n of list || []) if (n && !out.includes(n)) out.push(n);
    return out;
}

// 建「报错点附近的日志原文」：默认前 30 + 锚点 + 后 5（用户点选则窗口由 readDomAnchor 切好）。
//   domAnchor 有值 = 用户手指点的那一行；为空才退回自动推测。
export function buildLogContext(source, hintText, pickedNames, tail, domAnchor) {
    const userAnchor = (domAnchor && Array.isArray(domAnchor.lines) && domAnchor.lines.length) ? domAnchor : null;
    const base = userAnchor
        ? userAnchor
        : ((tail && Array.isArray(tail.lines) && tail.lines.length) ? tail : captureLogTail(LOG_TAIL_LIMIT));
    const lines = base.lines || [];
    if (!lines.length) return null;

    const roster = getBattleRoster();
    const allNames = uniqueNames(roster.map(u => u.name).filter(Boolean));
    const hint = String(hintText || '');
    const len = lines.length;

    let focus = (pickedNames || []).filter(Boolean).slice();
    if (!focus.length) focus = allNames.filter(n => hint.includes(n));
    const findLast = (names) => {
        if (!names.length) return -1;
        for (let i = len - 1; i >= 0; i--) {
            if (names.some(n => lines[i].includes(n))) return i;
        }
        return -1;
    };

    let body, bodyNos, anchorInSlice, bodyIndexBasis = base.indexBasis || 'dom';
    if (userAnchor) {
        body = lines;
        bodyNos = Array.isArray(base.nos) ? base.nos.slice() : null;
        anchorInSlice = typeof base.anchor === 'number' ? base.anchor : 0;
    } else {
        let anchor = findLast(focus);
        if (anchor < 0) {
            const recentNames = allNames.filter(n => lines.slice(-3).some(l => l.includes(n)));
            if (recentNames.length) { focus = recentNames; anchor = findLast(recentNames); }
        }
        if (anchor < 0) { focus = []; anchor = len - 1; }
        // 前 30 行 + 报错点 + 之后 5 行；日志不足 3 行时全带
        let start = Math.max(0, anchor - LOG_CTX_BEFORE);
        if (start > len - LOG_CTX_MIN_KEEP) start = Math.max(0, len - LOG_CTX_MIN_KEEP);
        const end = Math.max(anchor, Math.min(len - 1, anchor + LOG_CTX_AFTER));
        body = lines.slice(start, end + 1);
        bodyNos = Array.isArray(base.nos) ? base.nos.slice(start, end + 1) : null;
        anchorInSlice = anchor - start;
    }

    // 锚点对应的 battleLog 下标：优先 DOM 节点上由 player/510 打的 data-bug-log-no。
    // 旧 DOM 节点只有日志区序（indexBasis='dom'）时不能拿 DOM 下标冒充 battleLog 下标去匹配快照，
    // 否则会命中编号碰巧相近的无关快照；此时留空，由锚点文本兜底或宁可不附快照。
    const usesBattleNo = base.indexBasis !== 'dom';
    let anchorLogNo = null;
    let anchorSnapshot = null;
    if (usesBattleNo) {
        if (typeof base.logNo === 'number' && isFinite(base.logNo)) anchorLogNo = base.logNo;
        else if (bodyNos && typeof bodyNos[anchorInSlice] === 'number') anchorLogNo = bodyNos[anchorInSlice];
        anchorSnapshot = getAnchorSnapshot(anchorLogNo);
        if (!anchorSnapshot && anchorLogNo == null && body[anchorInSlice]) {
            const hit = findSnapshotByText(body[anchorInSlice]);
            if (hit) {
                anchorLogNo = hit.logNo;
                anchorSnapshot = getAnchorSnapshot(hit.logNo);
            }
        }
    }

    // 把锚点时刻快照里的单位名补进名单（召唤物退场后也在）
    if (anchorSnapshot) {
        const snapNames = [];
        for (const u of [...(anchorSnapshot.before || []), ...(anchorSnapshot.after || [])]) {
            if (u && u.name && !allNames.includes(u.name)) { allNames.push(u.name); snapNames.push(u.name); }
        }
        void snapNames;
    }

    const anchorText = body[anchorInSlice] || '';
    const namesInAnchor = allNames.filter(n => anchorText.includes(n));
    if (!focus.length) focus = namesInAnchor.slice();
    if (!focus.length) {
        const recentNames = allNames.filter(n => body.slice(-3).some(l => l.includes(n)));
        if (recentNames.length) focus = recentNames;
    }
    const names = allNames.slice();
    const unit = focus.find(n => names.includes(n) && anchorText.includes(n))
        || namesInAnchor[0]
        || focus.find(n => names.includes(n))
        || names.find(n => body.some(l => l.includes(n)))
        || names[0] || focus[0] || null;

    // 锚点时刻状态：只给焦点单位/锚点行点名单位留 state，其余只留血量和存活，避免切片超预算
    let snapshotForCtx = null;
    if (anchorSnapshot) {
        const detailNames = new Set([unit, ...focus, ...namesInAnchor].filter(Boolean));
        const slimSide = (arr) => (arr || []).map(u => {
            const out = {
                uid: u.uid, name: u.name, camp: u.camp, pos: u.pos,
                hp: u.hp, maxHp: u.maxHp, alive: u.alive,
                summon: !!u.summon
            };
            if (detailNames.has(u.name) && u.state && Object.keys(u.state).length) out.state = u.state;
            return out;
        });
        snapshotForCtx = {
            logNo: anchorSnapshot.logNo,
            requestedLogNo: anchorSnapshot.requestedLogNo != null ? anchorSnapshot.requestedLogNo : anchorSnapshot.logNo,
            approx: !!anchorSnapshot.approx,
            approxDelta: anchorSnapshot.approxDelta || 0,
            round: anchorSnapshot.round,
            factIndex: anchorSnapshot.factIndex,
            factType: anchorSnapshot.factType,
            text: anchorSnapshot.text,
            before: slimSide(anchorSnapshot.before),
            after: anchorSnapshot.after ? slimSide(anchorSnapshot.after) : null
        };
    }

    // 锚点步完整 fact（结构精简，不裸截字符串）：有快照时按 factIndex 取 ±1/后2；否则退回最近 5 条
    let anchorFacts = [];
    let anchorFactsSource = 'none';
    try {
        const allFacts = GlobalStore.get('battleFacts') || [];
        if (anchorSnapshot && typeof anchorSnapshot.factIndex === 'number' && anchorSnapshot.factIndex >= 0) {
            const a = Math.max(0, anchorSnapshot.factIndex - 1);
            const b = Math.min(allFacts.length, anchorSnapshot.factIndex + 3);
            anchorFacts = allFacts.slice(a, b).map(flattenedFactForTrace).filter(Boolean);
            if (anchorFacts.length) anchorFactsSource = 'anchor';
            else {
                anchorFacts = allFacts.slice(-5).map(flattenedFactForTrace).filter(Boolean);
                anchorFactsSource = 'recent';
            }
        } else if (allFacts.length) {
            anchorFacts = allFacts.slice(-5).map(flattenedFactForTrace).filter(Boolean);
            anchorFactsSource = 'recent';
        }
    } catch (e) { /* ignore */ }

    const trace = getUiTrace(30);
    const duplicates = {
        log: detectDuplicateLines(body),
        ui: detectDuplicateUiTrace(trace)
    };

    let battleLogLen = base.total || 0;
    try {
        const bl = GlobalStore.get('battleLog');
        if (Array.isArray(bl) && userAnchor && bodyIndexBasis === 'battleLog') battleLogLen = Math.max(battleLogLen, bl.length);
    } catch (e) { /* ignore */ }

    let firstBodyNo = null;
    if (bodyNos) {
        for (const n of bodyNos) { if (typeof n === 'number' && isFinite(n)) { firstBodyNo = n; break; } }
    }
    const fallbackFrom = typeof base.from === 'number' && isFinite(base.from) ? base.from : 0;

    return {
        src: source === 'manual' ? 'manual' : 'auto',     // 自证：这条切片是自动抓的还是手动写的
        anchorSrc: userAnchor ? 'user' : 'auto',          // 自证：锚点是用户点的还是自动推测的
        indexBasis: userAnchor ? bodyIndexBasis : 'battleLog',
        anchorLogNo: anchorLogNo,
        unit: unit,
        names: names,
        focus: focus,
        from: firstBodyNo != null ? firstBodyNo : fallbackFrom,
        total: battleLogLen,
        anchor: anchorInSlice,                            // 报错点在 log 数组里的位置
        nos: bodyNos,
        log: body,
        anchorSnapshot: snapshotForCtx,
        anchorFacts: anchorFacts,
        anchorFactsSource: anchorFactsSource,
        uiTrace: trace,
        duplicates: duplicates
    };
}
function sliceBytes(ctx) {
    try { return new Blob([JSON.stringify(ctx)]).size; }
    catch (e) { return JSON.stringify(ctx).length; }
}
// 降级顺序：① 先砍更早日志行（保留锚点行与最小窗口）② 再砍显示轨迹/锚点快照明细/锚点 facts
//   ③ 再砍单位字段 ④ 最后才压其它旁证
export function enforceSliceBudget(ctx) {
    let guard = 600;
    while (sliceBytes(ctx) > SLICE_MAX_BYTES && guard-- > 0) {
        const lc = ctx.logCtx;
        if (lc && Array.isArray(lc.log) && lc.log.length > LOG_CTX_MIN_KEEP) {
            if (typeof lc.anchor === 'number' && lc.anchor > 0) {
                lc.log.shift();
                if (Array.isArray(lc.nos) && lc.nos.length) lc.nos.shift();
                // 优先用 nos[0] 作为新的起始行号；旧切片无 nos/from 时按原值+1，避免 undefined+1 变 NaN
                if (Array.isArray(lc.nos) && lc.nos.length && typeof lc.nos[0] === 'number') lc.from = lc.nos[0];
                else lc.from = (typeof lc.from === 'number' && isFinite(lc.from) ? lc.from : 0) + 1;
                lc.anchor -= 1;
                continue;
            }
            if (typeof lc.anchor === 'number' && lc.anchor < lc.log.length - 1) {
                lc.log.pop();
                if (Array.isArray(lc.nos)) lc.nos.pop();
                continue;
            }
        }
        if (lc && Array.isArray(lc.uiTrace) && lc.uiTrace.length) {
            lc.uiTrace.shift();
            continue;
        }
        if (lc && lc.anchorSnapshot) {
            const snap = lc.anchorSnapshot;
            let dropped = false;
            for (const side of [snap.before, snap.after]) {
                if (!Array.isArray(side)) continue;
                for (const u of side) {
                    if (u && typeof u === 'object' && u.state) { delete u.state; dropped = true; break; }
                }
                if (dropped) break;
            }
            if (dropped) continue;
            if (Array.isArray(snap.before) && snap.before.length > 8) { snap.before.pop(); continue; }
            if (Array.isArray(snap.after) && snap.after.length > 8) { snap.after.pop(); continue; }
            if (snap.after) { delete snap.after; continue; }
        }
        if (lc && Array.isArray(lc.anchorFacts) && lc.anchorFacts.length > 1) {
            lc.anchorFacts.pop();
            continue;
        }
        // ③ 单位字段：先丢非出事单位，再丢状态明细
        if (lc && Array.isArray(lc.names) && lc.names.length > 1) { lc.names.pop(); continue; }
        if (Array.isArray(ctx.units) && ctx.units.length > 1) {
            const keep = lc && lc.unit;
            const idx = ctx.units.findIndex(u => {
                const n = Array.isArray(u) ? u[0] : (u && u.name);
                return n !== keep;
            });
            if (idx >= 0) { ctx.units.splice(idx, 1); continue; }
        }
        if (Array.isArray(ctx.units) && ctx.units.length === 1) {
            const u0 = ctx.units[0];
            if (u0 && typeof u0 === 'object' && !Array.isArray(u0) && u0.state) {
                delete u0.state; continue;
            }
        }
        if (Array.isArray(ctx.buffs) && ctx.buffs.length > 2) { ctx.buffs.pop(); continue; }
        if (ctx.domLogText) { delete ctx.domLogText; continue; }
        if (ctx.log) { delete ctx.log; continue; }          // 旧的「5 行 × 60 字」精简档，已被 logCtx 取代
        if (Array.isArray(ctx.actions) && ctx.actions.length > 6) {
            ctx.actions = ctx.actions.slice(-6); continue;
        }
        if (lc && Array.isArray(lc.duplicates) && lc.duplicates.log && lc.duplicates.log.length) {
            lc.duplicates.log = lc.duplicates.log.slice(0, 1); continue;
        }
        if (lc && lc.anchorSnapshot) { delete lc.anchorSnapshot; continue; }
        if (lc && Array.isArray(lc.names) && lc.names.length) { lc.names = []; continue; }
        if (Array.isArray(ctx.units) && ctx.units.length) { ctx.units = []; continue; }
        break;                                              // 已经没得砍了
    }
    return ctx;
}

// opts: { hint, mode: 'manual'|'auto', picked: [uid] }
// 带 opts 时走「对症切片」：不再带 URL/UA，只留出错相关的现场证据。
export function collectBugContext(full, opts) {
    const targeted = !!(opts && (opts.hint || opts.mode));
    const ctx = targeted ? { capturedAt: nowIso() }
        : { capturedAt: nowIso(), location: location.href, userAgent: navigator.userAgent };
    try {
        if (typeof window.__BUG_CONTEXT__ === 'function') {
            const pass = full ? { full: true }
                : (targeted ? {
                    targeted: true,
                    hint: String(opts.hint || ''),
                    mode: opts.mode === 'manual' ? 'manual' : 'auto',
                    picked: Array.isArray(opts.picked) ? opts.picked : []
                } : undefined);
            const extra = window.__BUG_CONTEXT__(pass);
            if (extra && typeof extra === 'object') Object.assign(ctx, extra);
        }
    } catch (e) { ctx._contextError = String((e && e.stack) || e); }
    if (targeted) ctx.mode = opts.mode === 'manual' ? 'manual' : 'auto';
    return ctx;
}
export function buildBugReport(kind, full) {
    const lines = [];
    lines.push('# 游戏 Bug 记录（完整版）');
    lines.push('');
    lines.push('- 记录时间：' + nowIso());
    lines.push('- 触发方式：' + (kind || '手动记录'));
    lines.push('');
    lines.push('## 错误/告警记录');
    if (!bugRecords.length) lines.push('（无）');
    else bugRecords.slice(-20).forEach((r, i) => {          // 最多 20 条，再多的老记录价值低
        lines.push('');
        lines.push(`### #${i + 1} [${r.type}] ${r.time}`);
        lines.push('```');
        lines.push(String(r.text).slice(0, 2000));          // 单条也封顶，防止一条巨长日志撑爆
        lines.push('```');
    });
    lines.push('');
    lines.push('## 记录时后台上下文');
    lines.push('```json');
    lines.push(safeJson(collectBugContext(full), full ? 0 : REPORT_MAX_CHARS));
    lines.push('```');
    let text = lines.join('\n');
    if (!full && text.length > REPORT_MAX_CHARS) {
        text = text.slice(0, REPORT_MAX_CHARS) + '\n\n…(已截断，完整版请点「下载完整报告」)';
    }
    return text;
}

// ---------- 格式化对象为可读字符串 ----------
export function formatArgs(args) {
    return args.map(arg => {
        if (arg instanceof Error) {
            return arg.stack || arg.message;
        }
        if (typeof arg === 'object' && arg !== null) {
            try {
                return JSON.stringify(arg, null, 2);
            } catch (e) {
                return String(arg);
            }
        }
        return String(arg);
    }).join(' ');
}