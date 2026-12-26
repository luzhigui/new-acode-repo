// ui/746-main-global-actions.js — 主入口全局动作（任意按钮点击/日志自动滚动/阵容换位；从 ui/702 拆出）
// 预估字节数：约 2.4 KB（2450 字节）
import { isDeadFlag } from '../core/218-state-keys.js';
export const VER = 'ui/746-main-global-actions.js V1.0.0';
import { hasHeroFlag } from '../core/202-unit.js';

export function createMainGlobalActions({ getState, updateUI, eventBus, FX_SIGNALS, GlobalStore, AudioManager, lowerBGM, getGameStarted }) {
    function onAnyButtonClick() {
        if (!getGameStarted()) return;
        if (AudioManager && AudioManager.enabled && parseFloat(localStorage.getItem('ming_bgm_volume') || '0.5') > 0.3) lowerBGM();
    }

    function autoScrollLog(userScrolled) {
        if (userScrolled) return;
        const logDiv = document.getElementById('log');
        if (logDiv) logDiv.scrollTop = logDiv.scrollHeight;
    }

    function swapAllyPositions(posA, posB) {
        const currentUI = getState.UI();
        let unitA = currentUI.allyTeam.find(u => u.pos === posA); let unitB = currentUI.allyTeam.find(u => u.pos === posB);
        if (unitA && unitA.fixed) return; if (unitB && unitB.fixed) return;
        let zhang = currentUI.allyTeam.find(u => hasHeroFlag(u, 'isZhang'));
        if (zhang && zhang.pos === 5) {
            let tempMap = {}; currentUI.allyTeam.forEach(u => { if (u.alive || isDeadFlag(u)) tempMap[u.pos] = u; });
            if (unitA) tempMap[posB] = unitA; if (unitB) tempMap[posA] = unitB;
            if (unitA && !unitB) delete tempMap[posA]; if (!unitA && unitB) delete tempMap[posB];
            if (!tempMap[2] || !tempMap[2].alive) {
                let zhangUnit = currentUI.allyTeam.find(u => hasHeroFlag(u, 'isZhang') && u.pos === 5);
                if (zhangUnit) { let zhangCell = document.querySelector(`#allyGrid .cell[data-pos="5"]`); if (zhangCell) { zhangCell.classList.add('cell-protected'); setTimeout(() => zhangCell.classList.remove('cell-protected'), 600); } eventBus.emit(FX_SIGNALS.DANMAKU, { unit: zhangUnit, text: '前方不可无人！' }); }
                return;
            }
        }
        if (unitA) { unitA.pos = posB; }
        if (unitB) { unitB.pos = posA; }
        updateUI();
    }

    GlobalStore.setUIHandler('swapAllyPositions', swapAllyPositions);
    return { onAnyButtonClick, autoScrollLog, swapAllyPositions };
}