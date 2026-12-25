// render/422-actions-shared.js — 舞台动作定义的公共常量与查找 helper，从 render/420 拆出
// 预估字节数：约 2.2 KB（2222 字节）
// V1.0.1 | 2026-12-25 移除 _burnToken（仅 426 BURN_FIELD 使用，已收归 426 私有）
export const VER = 'render/422-actions-shared.js V1.0.1';


// 被动出手徽章文案（ATTACK/MISS/DODGE 三处出手帧共用）。reason 由 core/209 runExtraAttackRequests
//   写进 state._linkReason → core/212 attack fact → render/416 透传 → 此处按 reason 出头顶飘字。
export const LINK_FX_TEXT = {
    counterAttack: '⚔️反击！', followAttack: '👣跟随', lionFollow: '🦁随动',
    xuanmingLink: '☯️联动', liangYiLink: '☯️两仪', lickerCounter: '🐶护主！', chaseAttack: '⚡追击',
    doubleStrike: '⚡连击！', brotherLastStrike: '⚡连击！', bloodthirst: '🗡️嗜血！', xiaoZhaoDoubleMiss: '🕷️双击！'
};

// 业火浮层：挂在 #battlefield 上的绝对定位层，格子每帧重绘（resetCell 清 className）也碰不到它
export function ensureBurnLayer() {
    const bf = document.getElementById('battlefield');
    if (!bf) return null;
    for (const el of bf.children) {
        if (el.classList && el.classList.contains('burn-layer')) return el;
    }
    const layer = document.createElement('div');
    layer.className = 'burn-layer';
    bf.appendChild(layer);
    return layer;
}

// 先查 store 权威单位，再回退 UI 快照
export function findUnitByUidLocal(c, uid) {
    if (!uid) return null;
    if (c && c.store) {
        const su = c.store.getState().units.find(u => u.uid === uid);
        if (su) return su;
    }
    const ui = (c && c.UI) || {};
    const all = (ui.allyTeam || []).concat(ui.enemyTeam || []);
    return all.find(u => u.uid === uid) || null;
}
