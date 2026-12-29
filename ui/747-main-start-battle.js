// ui/747-main-start-battle.js — 「开始战斗」全自动/手动共用启动流程（从 ui/702 DOMContentLoaded 拆出）
// 预估字节数：约 8.6 KB（8800 字节）
// 线B收尾（2026-12-29）：状态直写改走 core/218 语义函数（setUntargetable/setStateOriginalPos/setStateBase*），行为零改
export const VER = 'ui/747-main-start-battle.js V1.0.1';
import { setStateOriginalPos } from '../core/218-state-keys.js';
export function createStartBattle(ctx) {
    const {
        GlobalStore, getState, setState, clearLogExceptFirst, fadeBGMTo, logTeamInfo, stepCountdown,
        showCountdown, TRASH_TALK_ALLY, TRASH_TALK_ENEMY, _randLocal, autoScrollLog, SeededRNG, setBattleRng,
        handlePvpBuffSelection, getPlayerContext, CAMP_TYPES, handleEnemyAutoBuffSelection, stepBuff,
        recordXiaoZhaoPermanentBuff, updateBuffSlots, S, updateButtons, playBattle, stepBattleStart, updateUI
    } = ctx;
    return async (choice) => {
            // 修原班再战走势分析串局：battleLog 只在 doInitBattle（下一关/重开）和中止时清，
            //   原班再战两口都不走，第二局的条目会接在第一局后面——走势分析按回合号并账，伤害/击杀双份。
            //   开战是所有对局的公共漏斗，在这里跟 DOM 日志（clearLogExceptFirst）一起清内存日志。
            GlobalStore.set('battleLog', []);
            GlobalStore.set('battleFacts', []);
            clearLogExceptFirst(); ctx.setHasLoggedTeam(false); fadeBGMTo(0.1,2000); logTeamInfo('初始阵容', getState.UI(), getState.gs(), ctx.battleResultForInfo, getState.activeBuffs(), ctx.getHasLoggedTeam()); ctx.setHasLoggedTeam(true);
            stepCountdown();
            await showCountdown(TRASH_TALK_ALLY, TRASH_TALK_ENEMY, _randLocal, autoScrollLog);
            let logDiv=document.getElementById('log'); logDiv.innerHTML+='<div class="separator">⚔️ 5v5对决开始 ⚔️</div>';
            autoScrollLog();
            // 选 Buff 前注入战斗 RNG：full-auto 与手动同源，保证同种子复现一致
            const _snap = getState.snapshot();
            setBattleRng(new SeededRNG(_snap?._rngSeed || Date.now()));
            // 张无忌专属（2026-11-17 改制）：开局专属三选一弹窗已删除。
            //   专属海克斯（我命由我 / 快来护驾 / 武学奇才）现在与普通海克斯等概率进普通池，
            //   任何回合都可能被抽到；抽中家族任一成员即整族一起进候选，选定后整族终身不再出现。
            //   实现收口在 modules/329（familyOf / pickBuffChoices / recordUsedBuffKey 整族登记）；
            //   「快来护驾」的召唤另在 core/204（spawnZhangRescueIfNeeded）+ core/210 回合开头执行
            //   ——中局选中时 UI 层加不进引擎队伍，必须由引擎侧做。
            if (GlobalStore.get('netRole') === 'host') {
                // 联网 PVP 阶段3：开局海克斯双向——房主统一发六大派选项，双方各选后合并
                await handlePvpBuffSelection(getPlayerContext(), getState.activeBuffs());
            } else if (getState.autoLevel() === 'full-auto') {
                const showBuffPopup = GlobalStore.getUIHandler('showBuffPopup');
                const newBuff = typeof showBuffPopup === 'function' ? await showBuffPopup(getPlayerContext(), CAMP_TYPES.ALLY, null, true, false) : null;
                if (newBuff) {
                    const buffs = getState.activeBuffs();
                    if (buffs.length >= 2) {
                        const shortest = buffs.reduce((a, b) => a.remaining < b.remaining ? a : b);
                        buffs.splice(buffs.indexOf(shortest), 1);
                    }
                    buffs.push(newBuff);
                    // 妹永久账本：开局选的 buff 也要记。原来只有每 3 回合那条路径（512）记，
                    //   开局这条完全不写——妹账本永远空、永久机制从开局就死。
                    recordXiaoZhaoPermanentBuff(newBuff);
                    updateBuffSlots(getState.activeBuffs());
                    logDiv.innerHTML += `<span class="gold">✨ 获得Buff：${newBuff.name}（${newBuff.permanent ? '整局' : '持续' + newBuff.remaining + '回合'}）</span><br>`;
                    autoScrollLog();
                }
                // 双海克斯模式：明教选完后，六大派也自动选一次（开局）
                if (GlobalStore.get('enemyAutoHex') && GlobalStore.get('netRole') !== 'host') {
                    await handleEnemyAutoBuffSelection(getPlayerContext(), getState.activeBuffs());
                }
            } else {
                stepBuff();
                // 统一走 70 弹窗（手选，且是战前状态）
                const showBuffPopup = GlobalStore.getUIHandler('showBuffPopup');
                const newBuff = typeof showBuffPopup === 'function' ? await showBuffPopup(getPlayerContext(), CAMP_TYPES.ALLY, null, false, false) : null;
                if (newBuff) {
                    const buffs = getState.activeBuffs();
                    if (buffs.length >= 2) {
                        let shortest = buffs.reduce((a, b) => a.remaining < b.remaining ? a : b);
                        buffs.splice(buffs.indexOf(shortest), 1);
                    }
                    buffs.push(newBuff);
                    // 妹永久账本：同上，开局手选这条路径也必须写
                    recordXiaoZhaoPermanentBuff(newBuff);
                    updateBuffSlots(getState.activeBuffs());
                    let logDiv = document.getElementById('log');
                    if (logDiv) {
                        logDiv.innerHTML += `<span class="gold">✨ 获得Buff：${newBuff.name}（${newBuff.permanent ? '整局' : '持续' + newBuff.remaining + '回合'}）</span><br>`;
                        autoScrollLog();
                    }
                }
                // 双海克斯模式：明教选完后，六大派也自动选一次（开局）
                if (GlobalStore.get('enemyAutoHex') && GlobalStore.get('netRole') !== 'host') {
                    await handleEnemyAutoBuffSelection(getPlayerContext(), getState.activeBuffs());
                }
            }
            await new Promise(r=>setTimeout(r,600));
            try {
                setState.gs(S.RUNNING); updateButtons(); document.getElementById('btnNext').disabled=true;
                const abortController = new AbortController();
                ctx.setAbortController(abortController);
                // 必须同步进 ctx：playBattle 读的是 c.abortController（第377行），只给局部变量的话
                // 引擎拿不到 signal，中途 abort 无效（联网断线重连要靠它把房主的战斗掐掉）
                setState.abortController(abortController);
                const snap = getState.snapshot();
                snap.ally = getState.UI().allyTeam.map(u=>u.clone());
                let occupiedPositions = new Set(snap.ally.map(u => u.pos));
                let freePositions = [1,2,3,4,5,6,7,8,9].filter(p => !occupiedPositions.has(p));
                // 与明教对称：敌方阵容取自 UI.enemyTeam，PVP 下玩家调整过的站位才能生效
                // （doInitBattle 里 snapshot.enemy 与 UI.enemyTeam 是两份独立克隆，不能读 snapshot）
                let enemyList = getState.UI().enemyTeam.map(u => u.clone());
                for (let unit of enemyList) {
                    if (unit.pos === -1 || unit.pos == null) {
                        if (freePositions.length > 0) { unit.pos = freePositions[_randLocal(0, freePositions.length - 1)]; setStateOriginalPos(unit, unit.pos); freePositions = freePositions.filter(p => p !== unit.pos); }
                        else { unit.pos = 1 + _randLocal(0, 8); setStateOriginalPos(unit, unit.pos); }
                    }
                }
                // 冻结副本，不能冻 enemyList 本身：它紧接着要交给 UI，
                //   冻结后 resetBattleRuntime 写 _flash 会抛 "read only property"
                snap.enemy = Object.freeze(enemyList.map(u => Object.freeze(u.clone())));
                setState.snapshot(snap);
                const currentUI = getState.UI();
                currentUI.enemyTeam = enemyList;
                updateUI();
                stepBattleStart();
                await playBattle();
            } catch (e) {
                // #log 可能已被移除，catch 自身不能再崩（否则真错误被吞）
                console.error('战斗异常', e);
                const logDiv = document.getElementById('log');
                if (logDiv) {
                    const errorDiv = document.createElement('div');
                    errorDiv.innerHTML = `<span class="red">❌ 战斗异常中断：${e.message || e}</span><br>`;
                    logDiv.appendChild(errorDiv);
                    logDiv.scrollTop = logDiv.scrollHeight;
                }
            } finally {
                ctx.setAbortController(null);
                setState.abortController(null);
            }
            updateButtons();
            if (getState.autoLevel() === 'full-auto' && getState.gs() === 'GAMEOVER' && !GlobalStore.get('pvpMode')) {
                setTimeout(() => {
                    if (getState.currentStage() < 8) document.getElementById('btnMain').click();
                }, 3500);
            }
    };
}
