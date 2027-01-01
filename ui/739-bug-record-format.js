// ui/739-bug-record-format.js — Bug 记录文本格式化（列表复制/单条下载共用，从 ui/730 拆出）
// 预估字节数：约 5.3 KB（5386 字节）
// V1.1.1 | 2026-01-01 锚点快照命中 ±2 行容错时明确标注「邻近行近似（请求/实取/差几行）」，不冒充精确命中
// V1.1.0 | 2026-12-28 记录文本带生命周期状态标签、锚点快照/重复检测摘要
// V1.0.0 | 2026-12-25 从 ui/730-error-capture.js 拆出记录文本格式函数，避免复制/下载口径漂移
export const VER = 'ui/739-bug-record-format.js V1.1.1';

import { fmtTime, bugStatusLabel } from '../modules/361-error-capture-data.js';

function evidenceLines(lc) {
    const out = [];
    if (!lc) return out;
    const snap = lc.anchorSnapshot;
    if (snap) {
        const pickUnit = (arr) => (arr || []).find(u => u && u.name === lc.unit) || (arr || []).find(u => u && u.name);
        const b = pickUnit(snap.before), a = pickUnit(snap.after);
        const parts = [];
        if (snap.approx) {
            const req = snap.requestedLogNo != null ? snap.requestedLogNo : snap.logNo;
            const delta = snap.logNo != null && req != null ? (snap.approxDelta || (snap.logNo - req)) : 0;
            parts.push('邻近行近似（请求 #' + (req != null ? req + 1 : '?') + '，实取 #' +
                (snap.logNo != null ? snap.logNo + 1 : '?') + '，差 ' + Math.abs(delta) + ' 行）');
        }
        if (snap.logNo != null) parts.push('锚点行 #' + (snap.logNo + 1));
        if (snap.factType) parts.push(snap.factType);
        if (b) parts.push((b.name || '?') + ' 血 ' + (b.hp != null ? b.hp : '?') + (b.alive === false ? '/阵亡' : ''));
        if (a && b) parts.push('行后 ' + (a.hp != null ? a.hp : '?') + (a.alive === false ? '/阵亡' : ''));
        if (b && b.state && Object.keys(b.state).length) parts.push('状态 ' + Object.keys(b.state).join(','));
        out.push('   · 锚点时刻快照：' + parts.join(' · '));
    }
    const dup = lc.duplicates;
    if (dup && ((dup.log && dup.log.length) || (dup.ui && dup.ui.length))) {
        out.push('   · 重复检测：日志重复 ' + ((dup.log || []).length) + ' 处，显示事件重复 ' + ((dup.ui || []).length) + ' 处');
    }
    return out;
}

export function recordLines(r, idx, logBudget) {
    const lines = [];
    const t = fmtTime(r.createdAt);
    const manual = r.mode === 'manual';
    const status = bugStatusLabel(r.status);
    const sums = (r.entries || []).map(e => e.summary).filter(Boolean).join('；');
    if (manual) {
        lines.push((idx + 1) + '. ' + t + ' ｜ [手动]【' + status + '】 ' + (r.note || '（无描述）'));
        if ((r.units || []).length) lines.push('   角色：' + r.units.join('、'));
        if (sums) lines.push('   同时选中报错：' + sums);
    } else {
        lines.push((idx + 1) + '. ' + t + ' ｜ [自动]【' + status + '】 ' + (sums || r.note || '（无摘要）'));
        if (sums && r.note) lines.push('   备注：' + r.note);
    }
    // 日志原文：报错点前后逐字带出（▶ 为锚点行）
    const lc = r.detail && r.detail.logCtx;
    if (lc && Array.isArray(lc.log) && lc.log.length) {
        const block = [];
        const noAt = (k) => {
            if (Array.isArray(lc.nos)) return typeof lc.nos[k] === 'number' ? lc.nos[k] + 1 : '?';
            return (typeof lc.from === 'number' && isFinite(lc.from) ? lc.from : 0) + k + 1;
        };
        block.push('   ── 战斗日志原文（' + (lc.src === 'manual' ? '手动记录' : '自动抓取') +
            ' · 锚点来源：' + (lc.anchorSrc === 'user' ? '用户点选' : '自动推测（未点选）') +
            ' · 第 ' + noAt(0) + '~' + noAt(lc.log.length - 1) + ' 行 / 共 ' + lc.total +
            ' 行 · 出事单位：' + (lc.unit || '未识别') +
            ((lc.names || []).length > 1 ? ' · 出现：' + lc.names.join('、') : '') + '）');
        block.push(...evidenceLines(lc));
        lc.log.forEach((txt, k) => {
            block.push('   ' + noAt(k) + ' │ ' + (k === lc.anchor ? '▶ ' : '  ') + txt);
        });
        const cost = block.join('\n').length;
        if (cost <= logBudget) { lines.push(...block); return { lines, cost }; }
        lines.push('   （本条日志原文见列表「详情」）');
    }
    return { lines, cost: 0 };
}

export function buildSavedCopyText(list) {
    const lines = ['【Bug 记录】共 ' + list.length + ' 条', ''];
    let logBudget = 16000;                       // 复制档总量封顶，避免几十条把剪贴板撑爆
    list.forEach((r, i) => {
        const res = recordLines(r, i, logBudget);
        lines.push(...res.lines);
        logBudget -= res.cost;
    });
    return lines.join('\n');
}

// 单条复制/下载：这一条（标题行 + 角色 + 锚点 + 日志原文 + 现场切片 JSON，与列表详情框同源）
export function buildSingleRecordText(r) {
    const res = recordLines(r, 0, 16000);
    const lines = ['【Bug 记录】1 条', ''].concat(res.lines);
    if (r.hasDetail && r.detail) {
        lines.push('');
        lines.push('── 现场切片' + (r.detailBytes ? '（' + (r.detailBytes / 1024).toFixed(1) + 'KB）' : ''));
        try { lines.push(JSON.stringify(r.detail, null, 2)); }
        catch (e) { lines.push(String(r.detail)); }
    }
    return lines.join('\n');
}
