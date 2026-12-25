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

function cardHtml(u) {
    const p = u.hp / u.max;
    // 2026-11-07 修手机窄屏挤爆，两处：
    //   ① 原先直接印原始浮点（132.40000000000003），改用显示层统一取整入口 fmtNum/fmtHp
    //      （只影响显示，不回写任何战斗数值）；
    //   ② 原先「攻/23/防/43/血/xxx」拆成多个 span = 多个 flex 子项，最小宽度按整排相加，
    //      把 grid 的 1fr 列顶宽、整块棋盘溢出手机屏。改成与主页面同款的整句写法，
    //      最小宽度只算最长的一个词，窄屏下自然换行。
    return '<div class="cu"><span class="cell-icon">' + u.icon + '</span><div class="cell-info">' +
        '<span class="cell-name ' + (u.tier || '') + '">' + u.name + '</span>' +
        '<span class="cell-stats">攻' + fmtNum(fmtAtk(u.atk)) + ' 防' + fmtNum(u.def) + ' <span class="' + hpCls(p) + '">血' + fmtHpText(u.hp) + '</span></span></div>' +
        '<div class="hp-bar-wrap"><div class="hp-bar-inner" style="height:' + Math.round(p * 100) + '%;background:' + hpBar(p) + ';"></div></div></div>';
}

function hpCls(p) { return p > 0.5 ? 'hp-text-green' : (p > 0.2 ? 'hp-text-orange' : 'hp-text-red'); }

function hpBar(p) { return p > 0.5 ? '#2e7d32' : (p > 0.2 ? '#daa520' : '#c0392b'); }

export { hpCls, hpBar, cardHtml, liveLook, liveOrder, tierName };
