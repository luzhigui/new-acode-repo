// fx/609-fx-trigger.js — 统一视觉特效入口（弹幕/箭矢/飞撞/死亡）＋ 出手命中/击杀触发角色语音
// 预估字节数：约 6.1 KB（6215 字节）
// V6.4.2 | 2027-01-01 气泡与语音同源：有语音台词的角色由 362 用「实际念出的那句」弹字幕，609 不再先弹 001 台词池的另一句；无语音角色仍回落原气泡
export const VER = 'fx/609-fx-trigger.js V6.4.2';

import { getKillTaunt } from '../core/203-battle-utils.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { AudioManager } from '../modules/304-audio-manager.js';
import { voiceOnTaunt, isVoiceReplayMode } from '../modules/362-voice-lines.js';
import { ROLE_TYPES } from '../infra/106-battle-enums.js';
import { showDanmaku, showDodgeBubble, showMarkBurst } from './601-fx-common-5v5-test.js';
import { showRangedArrow } from './602-fx-arrows-5v5-test.js';
import { showMeleeCrash, showMeleeDodge, showMeleeMiss } from './603-fx-crash-5v5-test.js';
import { markGridShake } from '../render/403-grid-render.js';
import { clock } from '../infra/103-clock.js';
import { isFxSkipped } from '../infra/111-fx-gate.js';

// 唐文亮「标枪」抛出外观（老板指正：标枪该掷矛，不该近战飞撞）：
//   起手图标沿用职业图标 🪠（与 render/414 同源），枪身木色更粗更长、枪头金属灰
const JAVELIN_SHOT_STYLE = { icon: '🪠', len: 54, thick: 4, color: '#6b4a2f', headSize: 10, headColor: '#b9c1c9' };

// 颤动规则单一入口：目前仅远程飞箭命中触发，未来调整规则只改此处
export function shakeTarget(uid, durationMs = 350) {
    if (isFxSkipped()) return;
    markGridShake(uid, durationMs);
}

// 统一视觉特效入口：弹幕/箭矢/飞撞/死亡
//   伤害飘字不在此处负责：改由 player/509 播到 damage-text 行时同帧打（原先这里等 1100ms，
//   与动画时长强绑，文字一加速就错位）。
export function _triggerFX(fxSnapshot, unitA, unitD, isDead, isDodge, isMiss, isBlock, dmg, waveTaunt, waveUnit, attackerRole, markBurst) {
    if (isFxSkipped()) return;
    const landed = !isBlock && !isMiss && !isDodge;
    let attackerVoiceHandled = false;
    if (isDead && unitA && landed) {
        if (!isVoiceReplayMode()) {
            let killTaunt = getKillTaunt(unitA);
            clock.wait(0).then(() => {
                if (isVoiceReplayMode()) return;
                // 先让语音层选句：选了哪句就由它弹同句字幕；没有语音台词的角色才回落 001 台词池的击杀气泡
                const handled = voiceOnTaunt(unitA, 'kill', killTaunt);
                if (!handled) showDanmaku(unitA, killTaunt);
            });
        }
    } else if (unitA && landed) {
        // 角色语音不再等 1/6 概率的攻击台词气泡：每次出手命中即对攻击者触发（间隔/冷却/轮换由 362 管）；
        //   若本击恰好抽中攻击者台词，把气泡原文传下去让语音与气泡逐字对齐
        attackerVoiceHandled = !!voiceOnTaunt(unitA, 'attack', waveTaunt && waveUnit === unitA ? waveTaunt : null);
    }
    if (!isDead && landed && waveTaunt && waveUnit && !isVoiceReplayMode()) {
        let delay = 0;
        if (dmg !== undefined && dmg >= 30) delay = 0;
        else if (dmg !== undefined && dmg >= 20) delay = 200;
        else delay = 400;
        // 防守方波动嘲讽：气泡显示时触发（仅当说话者不是攻击者本人，避免和上面同帧重复触发）
        const defenderSpeaks = waveUnit !== unitA;
        // 攻击者自己的台词已由语音层用同一句弹过字幕（attackerVoiceHandled）→ 不再补弹旧池子的气泡
        if (!(waveUnit === unitA && attackerVoiceHandled)) {
            clock.wait(delay).then(() => {
                if (isVoiceReplayMode()) return;
                if (defenderSpeaks) {
                    const handled = voiceOnTaunt(waveUnit, 'attack', waveTaunt);
                    if (!handled) showDanmaku(waveUnit, waveTaunt);
                } else {
                    showDanmaku(waveUnit, waveTaunt);
                }
            });
        }
    }
    if (unitA && unitD) {
        // 攻击音效与飞撞/箭矢同步触发
        if (!isBlock && !isMiss && !isDodge && unitA) {
            AudioManager.playSfx(unitA.role);
        }
        // 被闪避优先于「远程/近战」分流：远程被闪避与近战同款——克隆体冲过去被挡回。
        //   原先远程走 showRangedArrow(isMiss=true) 演成「箭射偏」，读作未命中而非闪避。
        //   开着「闪避反击·子弹时间」时子弹时间在 render/420 的 DODGE stage action 里演，这里只管关着的情况。
        if (!isBlock && isDodge) {
            if (!GlobalStore.get('fxDodgeBullet')) {
                showMeleeDodge(unitA, unitD);
            }
        // 标枪并入投射分支（老板指正：标枪该掷矛，不该近战飞撞）；蝴蝶同远程（小昭·姊保持射箭演出）
        } else if ((attackerRole === ROLE_TYPES.RANGED || attackerRole === ROLE_TYPES.JAVELIN || attackerRole === ROLE_TYPES.BUTTERFLY) && !isBlock) {
            const shotStyle = attackerRole === ROLE_TYPES.JAVELIN ? JAVELIN_SHOT_STYLE : null;
            if (isMiss) {
                showRangedArrow(unitA, unitD, false, null, true, shotStyle);
                // 射偏箭飞到中段再弹气泡（对齐近战"撞到一半才弹"的节奏，不在起手就抢跑）
                clock.wait(500).then(() => {
                    if (!isFxSkipped()) showDodgeBubble(unitA, '未命中');
                });
            } else {
                showRangedArrow(unitA, unitD, false, () => {
                    shakeTarget(unitD.uid, 350);
                    // 箭靶碎裂：命中帧炸 🎯（飘字已移交 player/509，此处不再延后）
                    if (markBurst) showMarkBurst(unitD);
                }, false, shotStyle);
            }
        } else if (!isBlock) {
            if (isMiss) {
                // return：把动画 Promise 交给调用方 await
                return showMeleeMiss(unitA, unitD, () => {
                    if (!isFxSkipped()) showDodgeBubble(unitA, '未命中');
                });
            } else {
                showMeleeCrash(unitA, unitD, () => {
                    // 箭靶碎裂：命中帧炸 🎯（飘字已移交 player/509，此处不再延后）
                    if (markBurst) showMarkBurst(unitD);
                    // 死亡态不再由这里派发：原先在撞完 1100ms 后才发 DEAD flash（远程分支压根不发），
                    //   与「死亡特效不能延后」冲突，且替死/免疫回退取消死亡时会把格子错标成尸体。
                    //   现在死亡态只认引擎状态（resolveDeaths 写 alive/_isDead），UI 当帧就上红底 ✕。
                });
            }
        }
    }
    // 伤害飘字由 player/509 播到 damage-text 行时打出，此处不重复
}
