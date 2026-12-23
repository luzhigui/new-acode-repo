// modules/361-error-capture-data.js — 报错捕获数据层（错误记录/切片/报告生成/格式化），从 modules/303 拆出
// 预估字节数：约 18 KB
// V1.0.0 | 2026-12-23 从 modules/303-error-capture.js 拆出纯数据与切片逻辑，303 只保留 DOM 面板与捕获挂载
export const VER = 'modules/361-error-capture-data.js V1.0.0';

import { GlobalStore } from '../infra/104-global-store.js';

// Bug 记录：本会话错误 + 本地已保存列表
export const bugRecords = [];
export const REPORT_MAX_CHARS = 20000;
export const BUG_STORE_KEY = 'dsh_bug_records_v1';
export const MAX_SAVED = 60;
export const MAX_DETAIL_CHARS = 200000;
export const SLICE_MAX_BYTES = 10240;
export const LOG_CTX_BEFORE = 30;
export const LOG_CTX_AFTER = 5;
export const LOG_CTX_MIN_KEEP = 3;
export const LOG_TAIL_LIMIT = 40;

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
// 出事单位全程时间线：已按老板要求撤掉（会抄进大量无关行），只保留用户点选锚点。
function getBattleRoster() {
    try {
        const fn = window.__BUG_UNITS__;
        const list = typeof fn === 'function' ? fn() : [];
        if (Array.isArray(list) && list.length) return list;
    } catch (e) { /* 下面再取一次 */ }
    try {
        const ui = GlobalStore.get('UI') || {};
        return [...(ui.allyTeam || []), ...(ui.enemyTeam || [])]
            .filter(Boolean).map(u => ({ uid: u.uid, name: u.name, camp: u.camp }));
    } catch (e) { return []; }
}
// 建「报错点附近的日志原文」：前 8 行 + 报错点 + 之后最多 2 行，原顺序、逐字。
//   domAnchor 有值 = 用户手指点的那一行（不猜，窗口已由 readDomAnchor 切好）；
//   为空才退回自动推测（勾选角色 → 报错文字点名 → 最近出现的角色 → 最新行）。
export function buildLogContext(source, hintText, pickedNames, tail, domAnchor) {
    const userAnchor = (domAnchor && Array.isArray(domAnchor.lines) && domAnchor.lines.length) ? domAnchor : null;
    const base = userAnchor
        ? userAnchor
        : ((tail && Array.isArray(tail.lines) && tail.lines.length) ? tail : captureLogTail(LOG_TAIL_LIMIT));
    const lines = base.lines || [];
    if (!lines.length) return null;

    const roster = getBattleRoster();
    const allNames = roster.map(u => u.name).filter(Boolean);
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

    let body, bodyNos, anchorInSlice;
    if (userAnchor) {
        body = lines;
        bodyNos = base.nos;
        anchorInSlice = base.anchor;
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

    // 涉及角色口径（老板 2026-11-22）：按本局实际出场单位全量列出，不再按"这段日志提到过"过滤
    const names = allNames.slice();
    const unit = focus.find(n => names.includes(n)) || names[0] || focus[0] || null;
    return {
        src: source === 'manual' ? 'manual' : 'auto',     // 自证：这条切片是自动抓的还是手动写的
        anchorSrc: userAnchor ? 'user' : 'auto',          // 自证：锚点是用户点的还是自动推测的
        unit: unit,
        names: names,
        from: bodyNos && bodyNos.length ? bodyNos[0] : base.from,
        total: base.total,
        anchor: anchorInSlice,                            // 报错点在 log 数组里的位置
        nos: bodyNos,
        log: body
    };
}
function sliceBytes(ctx) {
    try { return new Blob([JSON.stringify(ctx)]).size; }
    catch (e) { return JSON.stringify(ctx).length; }
}
// 降级顺序：① 先砍更早的日志行（最近 3 行不动）② 再砍单位字段 ③ 最后才压其它旁证
export function enforceSliceBudget(ctx) {
    let guard = 400;
    while (sliceBytes(ctx) > SLICE_MAX_BYTES && guard-- > 0) {
        const lc = ctx.logCtx;
        if (lc && Array.isArray(lc.log) && lc.log.length > LOG_CTX_MIN_KEEP) {
            lc.log.shift();
            if (Array.isArray(lc.nos)) lc.nos.shift();
            lc.from += 1;
            if (lc.anchor > 0) lc.anchor -= 1;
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

