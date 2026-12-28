// ui/701-main-utils.js — 主界面通用工具（弹窗 / 日志复制 / 封面版本）
// 预估字节数：约 20.3 KB（20738 字节）
// V6.2.0 | 2026-12-28 日志复制改读结构化 battleLog：固定定位编号/同名①②/初始阵容/统计尾注，新增最近一回合与关键事件
// V6.1.3 | 2026-12-27 标题/复制文案兼容平局（不再显示「平局获胜」）
export const VER = 'ui/701-main-utils.js V6.2.0';

import { GlobalStore } from '../infra/104-global-store.js';
import { getBattleRecordingMeta } from '../player/513-battle-export.js';

export function showModal(text, buttons, onChoice, canMinimize, showCloseBtn) {
    let overlay = document.createElement('div'); overlay.className = 'modal-overlay'; overlay.id = 'voteModalOverlay';
    let box = document.createElement('div'); box.className = 'modal-box';
    box.style.position = 'relative';

    // 右上角关闭按钮，showCloseBtn=false 时隐藏
    if (showCloseBtn !== false) {
        let closeBtn = document.createElement('span');
        closeBtn.innerHTML = '✕';
        closeBtn.style.cssText = 'position:absolute;top:8px;right:12px;cursor:pointer;font-size:18px;color:#8b7355;font-weight:bold;z-index:10;';
        closeBtn.onclick = (e) => {
            e.stopPropagation();
            if (overlay.parentNode) overlay.remove();
            document.getElementById('voteFloat').style.display = 'none';
        };
        box.appendChild(closeBtn);
    }

    let contentDiv = document.createElement('div');
    let inner = `<div class="modal-text" style="margin-right:24px;">${text}</div>` + (canMinimize ? '<span class="modal-minimize" id="modalMinimize">∧</span>' : '') + '<div class="modal-buttons"></div>';
    contentDiv.innerHTML = inner;
    box.appendChild(contentDiv);

    let btnsDiv = box.querySelector('.modal-buttons');
    buttons.forEach(b => {
        let btn = document.createElement('button');
        btn.className = 'modal-btn ' + (b.cls || '');
        btn.textContent = b.text;
        btn.addEventListener('click', () => {
            if (overlay.parentNode) overlay.remove();
            document.getElementById('voteFloat').style.display = 'none';
            if (onChoice) onChoice(b.value);
        });
        btnsDiv.appendChild(btn);
    });
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    overlay.addEventListener('click', function(e) {
        if (e.target === overlay) {
            overlay.style.display = 'none';
            document.getElementById('voteFloat').style.display = 'flex';
        }
    });
    if (canMinimize) {
        document.getElementById('modalMinimize').addEventListener('click', () => {
            overlay.style.display = 'none';
            document.getElementById('voteFloat').style.display = 'flex';
        });
    }
}

export function showAlert(text, onOk) { let overlay = document.createElement('div'); overlay.className = 'modal-overlay'; let box = document.createElement('div'); box.className = 'modal-box'; box.innerHTML = `<div class="modal-text">${text}</div><div class="modal-buttons"><button class="modal-btn confirm">确定</button></div>`; overlay.appendChild(box); document.body.appendChild(overlay); box.querySelector('.confirm').addEventListener('click', () => { if (overlay.parentNode) overlay.remove(); if (onOk) onOk(); }); }

/**
 * 封面页传入的特殊模式初始化
 */
export function initDevFlags() {
    const xzMode = localStorage.getItem('_forceXiaoZhao');
    if (xzMode === 'sister' || xzMode === 'brother') {
        GlobalStore.set('forceXiaoZhao', xzMode);
        localStorage.removeItem('_forceXiaoZhao');
    }
    if (localStorage.getItem('_forceZhang') === '1') {
        GlobalStore.set('forceZhang', true);
        localStorage.removeItem('_forceZhang');
    }
    if (localStorage.getItem('_forceWei') === '1') {
        GlobalStore.set('forceWei', true);
        localStorage.removeItem('_forceWei');
    }
    // M97 机制弟子测试局（dev-index 按钮）：一次性消费，避免残留一直生效
    if (localStorage.getItem('_forceMechTest') === '1') {
        GlobalStore.set('forceMechTest', true);
        localStorage.removeItem('_forceMechTest');
    }
    // 新角色实战 demo（dev-index 三按钮）：
    // _forceXieXun：dev-index 写 localStorage，这里一次性消费进 GlobalStore 后清除，避免残留一直生效
    if (localStorage.getItem('_forceXieXun') === '1') {
        GlobalStore.set('forceXieXun', true);
        localStorage.removeItem('_forceXieXun');
    }
    // 寒离飒升强精英（29 V7.6.1 新增 forceHanLiSa 通道）：dev 面板按钮改走此标志，
    //   与 forceXieXun 同口径一次性消费——残留会让她每次开局都被强制上场
    if (localStorage.getItem('_forceHanLiSa') === '1') {
        GlobalStore.set('forceHanLiSa', true);
        localStorage.removeItem('_forceHanLiSa');
    }
    if (localStorage.getItem('_forcePang') === '1') {
        GlobalStore.set('forcePang', true);
        localStorage.removeItem('_forcePang');
    }
    // 第 6 关三渡阵（dev-index 🐲 按钮）：强制抽含炎魔狮王的变体，与 forcePang 同口径一次性消费
    if (localStorage.getItem('_forceSanDu') === '1') {
        GlobalStore.set('forceSanDu', true);
        localStorage.removeItem('_forceSanDu');
    }
    // 补漏：_forceWeakElite（弱精英锁定）——与上面几个同口径一次性消费。
    //   它的值是具名（如 '唐文亮'），不是 '1'；不清除会一直生效。
    const weakElite = localStorage.getItem('_forceWeakElite');
    if (weakElite) {
        GlobalStore.set('forceWeakElite', weakElite);
        localStorage.removeItem('_forceWeakElite');
    }
    // _startStage：指定开局关卡（1~7）。本函数在 DOMContentLoaded 时执行，
    // 晚于 ui/704 模块顶层的 currentStage=1，且早于用户点封面触发的首次 doInitBattle，覆盖有效。
    const startStage = parseInt(localStorage.getItem('_startStage'), 10);
    if (startStage >= 1) {
        GlobalStore.set('currentStage', startStage);
        localStorage.removeItem('_startStage');
    }
    const forceMingUnit = localStorage.getItem('_forceMingUnit');
    if (forceMingUnit) {
        GlobalStore.set('forceMingUnit', forceMingUnit);
        localStorage.removeItem('_forceMingUnit');
    }
    const forceSectUnit = localStorage.getItem('_forceSectUnit');
    if (forceSectUnit) {
        GlobalStore.set('forceSectUnit', forceSectUnit);
        localStorage.removeItem('_forceSectUnit');
    }
    // Bug 模式（dev-index 🐛 按钮）：海克斯选卡不洗牌不截断、全部可选（2026-11-10 应老板要求恢复；原版 10-31 随 demo 清理删除）
    if (localStorage.getItem('_bugMode') === '1') {
        GlobalStore.set('bugMode', true);
        localStorage.removeItem('_bugMode');
    }
}

// ── 结构化战报日志导出（2026-12-28）──
//  不再从页面 DOM 抓文本：直接读 GlobalStore.battleLog 的结构化条目，按「[R回合·本回合行号]」编号，
//  同名单位自动补 ①②…，开头带种子/关卡/阵容，结尾带统计，复制结果不受折叠/筛选状态影响。
const _CIRCLED_NUM = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫', '⑬', '⑭', '⑮', '⑯', '⑰', '⑱', '⑲', '⑳'];
const _LOG_KEY_EVENT_RE = /阵亡|死亡|复活|击杀|眩晕|混乱|魅惑|禁疗|闪避|暴击|上限|护盾|免疫|反弹|识破|现形|召唤|额外行动|恢复行动|触发/;

function _logPlainLines(html) {
    if (html == null) return [];
    return String(html)
        .split(/<br\s*\/?>/gi)
        .map(seg => seg
            .replace(/<[^>]*>/g, '')
            .replace(/&nbsp;/gi, ' ')
            .replace(/&lt;/gi, '<')
            .replace(/&gt;/gi, '>')
            .replace(/&quot;/gi, '"')
            .replace(/&#39;/g, "'")
            .replace(/&amp;/gi, '&')
            .replace(/\s+/g, ' ')
            .trim())
        .filter(Boolean);
}

function _copyTextToClipboard(text, okMsg) {
    const fallbackCopy = (txt) => {
        const ta = document.createElement('textarea');
        ta.value = txt;
        ta.style.cssText = 'position:fixed;left:0;top:0;opacity:0;';
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        let ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { }
        document.body.removeChild(ta);
        showAlert(ok ? okMsg : '复制失败，请长按文本手动复制');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(() => showAlert(okMsg)).catch(() => fallbackCopy(text));
    } else {
        fallbackCopy(text);
    }
}

function _getBattleExportRoster(meta, report) {
    if (meta && Array.isArray(meta.lineup) && meta.lineup.length) return meta.lineup;
    if (report && Array.isArray(report.ally) && Array.isArray(report.enemy)) {
        return [
            ...report.ally.map(u => ({ ...u, camp: 'ally' })),
            ...report.enemy.map(u => ({ ...u, camp: 'enemy' }))
        ];
    }
    try {
        const bs = GlobalStore.get('battleStore');
        const st = bs && typeof bs.getState === 'function' ? bs.getState() : null;
        if (st && Array.isArray(st.units)) return st.units;
    } catch (e) { /* 读取失败不影响导出 */ }
    return [];
}

function _makeNameBook(roster) {
    const counts = new Map();
    (roster || []).forEach(u => { if (u && u.name) counts.set(u.name, (counts.get(u.name) || 0) + 1); });
    const used = new Map();
    const map = new Map();
    (roster || []).forEach(u => {
        if (!u || !u.name || u.uid == null) return;
        const total = counts.get(u.name) || 1;
        let display = u.name;
        if (total > 1) {
            const n = (used.get(u.name) || 0) + 1;
            used.set(u.name, n);
            display = u.name + (_CIRCLED_NUM[n - 1] || ('#' + n));
        }
        map.set(u.uid, { base: u.name, display });
    });
    return { map, counts };
}

function _collectLineUids(entry, child) {
    const uids = [];
    const push = uid => { if (uid != null) uids.push(uid); };
    if (entry) { push(entry.uidA); push(entry.uidD); }
    const e = child || entry;
    if (e) {
        push(e.unitUid); push(e.hitTargetUid); push(e.healUnitUid);
        push(e.clawAttackerUid); push(e.clawTargetUid); push(e.phantomFlashUid);
        if (Array.isArray(e.splashUids)) e.splashUids.forEach(push);
    }
    return uids;
}

function _applyNumberedNames(text, uids, book) {
    let out = text;
    let cursor = 0;
    const seen = new Set();
    for (const uid of (uids || [])) {
        if (uid == null || seen.has(uid)) continue;
        const info = book.map.get(uid);
        if (!info || info.display === info.base) continue;
        seen.add(uid);
        const idx = out.indexOf(info.base, cursor);
        if (idx < 0) continue;
        out = out.slice(0, idx) + info.display + out.slice(idx + info.base.length);
        cursor = idx + info.display.length;
    }
    return out;
}

function _buildStructuredLogLines(roster) {
    const raw = GlobalStore.get('battleLog');
    if (!Array.isArray(raw) || raw.length === 0) return [];
    const book = _makeNameBook(roster);
    const lines = [];
    let round = 0, no = 0;
    const pushLine = (type, text, uids) => {
        no++;
        lines.push({ round: round || 1, no, type: type || 'info', text: _applyNumberedNames(text, uids, book) });
    };
    for (const entry of raw) {
        if (!entry) continue;
        if (entry.type === 'round-start') {
            const plain = _logPlainLines(entry.text)[0] || '';
            const m = /第\s*(\d+)\s*回合/.exec(plain);
            round = m ? parseInt(m[1], 10) : (round + 1);
            no = 0;
            if (plain) pushLine(entry.type, plain, []);
            continue;
        }
        if (round === 0) round = 1;
        if (entry.type === 'attack-group') {
            const children = Array.isArray(entry.entries) ? entry.entries : [];
            for (const child of children) {
                if (!child || child.text == null) continue;
                for (const seg of _logPlainLines(child.text)) {
                    pushLine(child.type || entry.type, seg, _collectLineUids(entry, child));
                }
            }
            continue;
        }
        if (entry.text != null) {
            for (const seg of _logPlainLines(entry.text)) {
                pushLine(entry.type, seg, _collectLineUids(null, entry));
            }
        }
    }
    return lines;
}

function _buildLogHeaderLines(meta, report, roster, includeLineup, lastRoundNo) {
    const out = ['⚔️ 光明顶5v5对决 · 战报日志 ⚔️'];
    const metaBits = [];
    if (meta && meta.seed != null) metaBits.push(`种子 ${meta.seed}`);
    if (meta && meta.stage != null) metaBits.push(`关卡 ${meta.stage}`);
    if (meta && meta.mode) metaBits.push(`模式 ${meta.mode}`);
    if (lastRoundNo != null) metaBits.push(`回合 ${lastRoundNo}`);
    else if (meta && meta.rounds != null) metaBits.push(`回合 ${meta.rounds}`);
    if (report && report.winner) metaBits.push(`结果 ${report.winner === '平局' ? '平局' : report.winner + '获胜'}`);
    if (metaBits.length) out.push(metaBits.join('  '));
    if (includeLineup && roster && roster.length) {
        const book = _makeNameBook(roster);
        const nameOf = u => (book.map.get(u.uid) && book.map.get(u.uid).display) || u.name || '?';
        out.push('📋 初始阵容');
        [['ally', '明教'], ['enemy', '六大派']].forEach(([campKey, campName]) => {
            const rows = roster.filter(u => u && (u.camp === campKey || (campKey === 'enemy' && u.camp !== 'ally')));
            if (!rows.length) return;
            out.push(`【${campName}】`);
            rows.forEach(u => {
                const pos = u.pos == null ? '?' : u.pos;
                out.push(`  ${nameOf(u)}(${u.role || '?'}) 站位${pos}`);
            });
        });
    }
    return out;
}

/** 统计摘要（战报弹窗「复制统计」与日志尾部共用；同名单位自动带①②） */
export function buildStatsSummaryText(ally, enemy, winner) {
    const a = Array.isArray(ally) ? ally : [];
    const e = Array.isArray(enemy) ? enemy : [];
    const roster = [...a.map(u => ({ ...u, camp: 'ally' })), ...e.map(u => ({ ...u, camp: 'enemy' }))];
    const book = _makeNameBook(roster);
    const nameOf = u => (book.map.get(u.uid) && book.map.get(u.uid).display) || u.name || '?';
    const resultText = winner === '平局' ? '平局' : (winner ? winner + '获胜' : '未知');
    let text = '战斗结果：' + resultText + '\n\n';
    text += '--- 明教 ---\n';
    a.forEach(u => {
        text += `${nameOf(u)}(${u.role || '?'}) 输出${Math.round(u.dmgDealt || 0)} 承伤${Math.round(u.dmgTaken || 0)} 治疗${Math.round(u.healDone || 0)} 闪避${Math.round(u.dodgeCount || 0)} 暴击${Math.round(u.critCount || 0)} ${u.alive ? '存活' : '阵亡'}\n`;
    });
    text += '\n--- 六大派 ---\n';
    e.forEach(u => {
        text += `${nameOf(u)}(${u.role || '?'}) 输出${Math.round(u.dmgDealt || 0)} 承伤${Math.round(u.dmgTaken || 0)} 治疗${Math.round(u.healDone || 0)} 闪避${Math.round(u.dodgeCount || 0)} 暴击${Math.round(u.critCount || 0)} ${u.alive ? '存活' : '阵亡'}\n`;
    });
    return text;
}

export function copyLogToClipboard(choice) {
    if (choice === 'detailed') choice = 'all';
    if (choice === 'brief') choice = 'normal';
    const meta = getBattleRecordingMeta() || {};
    const report = GlobalStore.get('battleResultForInfo');
    const roster = _getBattleExportRoster(meta, report);
    const allLines = _buildStructuredLogLines(roster);
    if (allLines.length === 0) {
        // 兼容：还没进入结构化日志（旧流程/回放/异常）时退回 DOM 抓取
        _copyLogFromDom(choice);
        return;
    }
    let picked;
    if (choice === 'recent15') {
        picked = allLines.slice(-15);
    } else if (choice === 'lastRound') {
        const lastRound = allLines[allLines.length - 1].round;
        picked = allLines.filter(l => l.round === lastRound && l.type !== 'detail');
    } else if (choice === 'key') {
        picked = allLines.filter(l => l.type !== 'detail' && _LOG_KEY_EVENT_RE.test(l.text));
    } else if (choice === 'normal') {
        picked = allLines.filter(l => l.type !== 'detail');
    } else {
        picked = allLines;
    }
    if (!picked.length) { showAlert('没有匹配的日志'); return; }
    const includeLineup = choice !== 'recent15' && choice !== 'lastRound';
    const includeStats = !!report && (choice === 'normal' || choice === 'all' || choice === 'key');
    const lastRoundNo = allLines.length ? allLines[allLines.length - 1].round : null;
    const out = _buildLogHeaderLines(meta, report, roster, includeLineup, lastRoundNo);
    out.push('--- 战斗日志 ---');
    picked.forEach(l => out.push(`[R${l.round}·${String(l.no).padStart(2, '0')}] ${l.text}`));
    if (includeStats) {
        out.push('');
        out.push(buildStatsSummaryText(report.ally, report.enemy, report.winner));
    }
    const msg = choice === 'recent15' ? '最新15行日志已复制'
        : choice === 'lastRound' ? '最近一回合日志已复制'
        : choice === 'key' ? '关键事件日志已复制'
        : '日志已复制';
    _copyTextToClipboard(out.join('\n'), msg);
}

function _copyLogFromDom(choice) {
    let logDiv = document.getElementById('log');
    let lines = [];
    let seen = new Set();
    if (choice === 'detailed') choice = 'all';
    if (choice === 'brief') choice = 'normal';
    if (choice === 'lastRound' || choice === 'key') choice = 'normal';

    if (choice === 'recent15') {
        const allDivs = Array.from(logDiv.children);
        const recent = allDivs.slice(-15);
        let text = recent.map(div => (div.textContent || '').trim()).filter(t => t).join('\n');
        if (!text.trim()) { showAlert('没有匹配的日志'); return; }
        _copyTextToClipboard(text, '最新15行日志已复制');
        return;
    }
    const allChildren = Array.from(logDiv.children);
    allChildren.forEach(child => {
        if (child.classList.contains('detail-hidden')) return;
        let t = child.textContent || '';
        t = t.trim();
        if (!t) return;
        if (t.includes('获得Buff') || t.includes('🗯️') || t.includes('🗣️')) {
            if (choice === 'normal' || choice === 'all') lines.push(t);
            return;
        }
        if (t.includes('回合开始') || t.includes('回合结束')) {
            let key = t.substring(0, 20);
            if (seen.has(key)) return;
            seen.add(key);
        }
        if (t.includes('初始阵容') || t.includes('阵容详情')) {
            let key = t.substring(0, 15);
            if (seen.has(key)) return;
            seen.add(key);
        }
        if (choice === 'health') {
            if (t.includes('[体检]')) lines.push(t);
        } else if (choice === 'normal') {
            if (!t.includes('[体检]') && !t.includes('[版本信息]') && !t.includes('[子模块]')) lines.push(t);
        } else {
            lines.push(t);
        }
    });
    let text = lines.join('\n');
    if (!text.trim()) { showAlert('没有匹配的日志'); return; }
    _copyTextToClipboard(text, '日志已复制');
}

// 版本列表从 window.ALL_VERS 动态生成（61 启动时写入），避免各处版本号与硬编码列表脱节
// 追加页面文件时间：GitHub Pages 上是最后部署时间，刷新一眼即可判断线上是否最新版
export function updateCoverVersion() {
    const el = document.getElementById('coverVersion');
    if (!el) return;
    const vers = (typeof window !== 'undefined' && window.ALL_VERS) || {};
    const keys = Object.keys(vers);
    if (keys.length === 0) return;
    const d = document.lastModified ? new Date(document.lastModified) : null;
    const stamp = (d && !isNaN(d.getTime()) && d.getFullYear() > 2000)
        ? '🕒 ' + d.toLocaleString('zh-CN', { hour12: false }) + '<br>'
        : '';
    el.innerHTML = stamp + keys.map(k => '✅ ' + vers[k]).join('<br>');
}