// ui/729-hanlisa-aim-view.js — 寒离飒瞄准弹窗卡面/活格/分档文案（从 ui/720 拆出）
// 预估字节数：约 4 KB
// V1.0.0 | 2026-12-24 新建：卡面 HTML、活格现查、档位文案迁出
export const VER = 'ui/729-hanlisa-aim-view.js V1.0.0';

import { fmtHpText, fmtNum, fmtAtk } from '../infra/102-core-utils.js';

/* ================= 三、战场活格现查（图标/分档色/视觉序） ================= */
function liveLook(gridId, pos) {
    const el = document.querySelector('#' + gridId + ' [data-pos="' + pos + '"]');
    if (!el) return { icon: '⚔️', tier: '' };
    const iconEl = el.querySelector('.cell-icon');
    const nameEl = el.querySelector('.cell-name');
    let tier = '';
    if (nameEl && nameEl.className) {
        for (const c of String(nameEl.className).split(/\s+/)) if (c.indexOf('name-') === 0 && c !== 'name-') tier = c;
    }
    return { icon: (iconEl && iconEl.textContent && iconEl.textContent.trim()) || '⚔️', tier };
}
function liveOrder(gridId, fallback) {
    const g = document.getElementById(gridId);
    if (!g || !g.children.length) return fallback;
    const order = [];
    for (const c of g.children) { const p = Number(c.dataset.pos); if (p >= 1 && p <= 9) order.push(p); }
    return order.length === 9 ? order : fallback;
}
/* ================= 五、入口 ================= */
function tierName(l) {
    if (l < 0.30) return '蓄 势';
    if (l < 0.62) return '聚 力';
    if (l < 0.92) return '蓄 猛';
    return '极 限';
}

export { hpCls, hpBar, cardHtml, liveLook, liveOrder, tierName };
