// ui/744-bug-unit-chips.js — Bug 面板「关联单位」候选按钮渲染（从 ui/730 拆出）
// 预估字节数：约 1.8 KB
// V1.1.0 | 2026-12-28 召唤物在芯片上标「（召唤）」，选中仍只记原名
// V1.0.0 | 2026-12-25 从 ui/730-error-capture.js 拆出
export const VER = 'ui/744-bug-unit-chips.js V1.1.0';

export function renderUnitChips({ chipWrap, chips }) {
    chipWrap.innerHTML = '';
    chips.clear();
    let list = [];
    try { list = (typeof window.__BUG_UNITS__ === 'function' ? window.__BUG_UNITS__() : []) || []; }
    catch (e) { list = []; }
    if (!list.length) {
        const none = document.createElement('div');
        none.textContent = '当前没有可点的角色（没开打也能直接写描述保存）';
        none.style.cssText = 'font-size:11px;color:#8d7d5f;';
        chipWrap.appendChild(none);
        return;
    }
    list.forEach(u => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = u.name + (u.summon ? '（召唤）' : '');
        b.style.cssText =
            'min-height:32px;padding:4px 10px;border-radius:16px;font-size:12px;cursor:pointer;' +
            'background:#2a1d10;color:#e8d9b5;border:1px solid #7a5c2e;';
        b.onclick = () => {
            const on = b.dataset.on === '1';
            b.dataset.on = on ? '0' : '1';
            b.style.background = on ? '#2a1d10' : '#6b4a12';
            b.style.borderColor = on ? '#7a5c2e' : '#ffd700';
            b.style.color = on ? '#e8d9b5' : '#ffe9a8';
        };
        b.title = (u.camp === 'ally' ? '明教' : '六大派') + ' · 站位 ' + (u.pos || '?') + (u.summon ? ' · 召唤物' : '');
        chipWrap.appendChild(b);
        chips.set(u.uid, { btn: b, name: u.name });
    });
}