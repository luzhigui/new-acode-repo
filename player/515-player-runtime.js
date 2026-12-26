// player/515-player-runtime.js — 播放层共享运行时（上下文/账本合并/步间隔/clock 桥接），从 player/503 拆出
// 预估字节数：约 5.2 KB（5300 字节）
export const VER = 'player/515-player-runtime.js V1.0.0';

import { GlobalStore, getPlayerContext } from '../infra/104-global-store.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { CAMP_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { clock } from '../infra/103-clock.js';
import { getNoTableScale } from '../core/223-perf-params.js';
import { getStageHoldMs } from './505-player-stage-actions.js';
export function getCtx() { return getPlayerContext(); }

// 引擎账 → 显示账（2026-11-27 老板拍板打通）：
//   引擎给队伍压的是 `队伍._activeBuffs`（效果用，如第6关圣火不熄的复活名额），
//   UI/徽章读的是 `activeBuffs`（显示用）；真游戏路径原先没有把两本账合并 →
//   引擎加的整局海克斯永远显示不出来。这里每步把引擎侧 permanent 条目并进显示列表。
//   规则：只并 permanent（普通海克斯仍由抽选/递减维护）、按 key+阵营去重、不写 remaining。
export function mergeEnginePermanentBuffs(list, step) {
    const merged = Array.isArray(list) ? list.slice() : [];
    const sides = [[step && step.ally, CAMP_TYPES.ALLY], [step && step.enemy, CAMP_TYPES.ENEMY]];
    for (const [team, camp] of sides) {
        const teamBuffs = team && team._activeBuffs;
        if (!Array.isArray(teamBuffs)) continue;
        for (const b of teamBuffs) {
            if (!b || !b.permanent) continue;
            if (merged.some(x => x && x.permanent && x.key === b.key && (x.target || x.camp) === camp)) continue;
            // remaining 必须是数字（infra/112 isBuff 硬校验）；permanent 条目不会递减，给个有限值避免 JSON 序列化成 null
            merged.push({ ...b, target: camp, camp, remaining: CONFIG.MAX_ROUND || 35, permanent: true });
        }
    }
    return merged;
}

// 步间隔：含吸星 cue 的步多留表演时间（2026-11-19 老板报「吸星特效和攻击特效几乎重叠」）。
//   连线 1000ms + 飘字 1700ms（全部逻辑时间、受 clock 倍速缩放），常规 300ms 步间隔读不完，
//   下一步俞莲舟的攻击立刻盖上来。这里只加「本步之后」的等待，不改演出时长、不阻塞快进档。
export function stepHoldMs(step) {
    const entries = Array.isArray(step && step.log) ? step.log : [];
    const hasAbsorbCue = entries.some(e =>
        e && e.factType === 'skillAnnounce' && e.data && e.data.cue && e.data.cue.type === SKILL_CUE_KINDS.ABSORB);
    // 智取 💡（2026-11-19）：灯泡是飘字动画，回合开始那步只有 300ms 会直接被切；同样放宽到 1200ms。
    const hasZhiQu = entries.some(e =>
        e && e.factType === 'skillAnnounce' && e.data && e.data.skillName === '智取');
    // 业火火浪（2026-12-02 老板）：火浪 0.7s + 收尾，播完再上下一组，避免「动画还在放，下一个人已经开打」
    // 动作自报 holdMs（render/420 STAGE_HOLD_MS）：不自己 await 的长动画，由本步等它播完
    const actions = Array.isArray(step && step.stageActions) ? step.stageActions : [];
    const actionHold = actions.reduce((m, a) => Math.max(m, getStageHoldMs(a && a.kind)), 0);
    const base = (hasAbsorbCue || hasZhiQu) ? 1200 : 300;
    return Math.max(base, actionHold);
}

export { clearAllEffects } from './510-renderer.js';
export { readRound } from './506-player-step-sync.js';

// clock 桥接：单机 / 从机 / 回放三条路的「倍速·暂停·快进」接线完全同构，统一收口在此。
export function installClockBridge(c) {
    clock.reset();
    clock.start();
    clock.setTimescale(c.speed === 50 ? getNoTableScale() : 600 / (c.speed || 600));
    // 自定义档（speed=50）不按 600/50 算——那是 12 倍速，会把未进表的演出拉爆。
    //   改由「未进表倍率」决定，与进表参数互不干扰。
    GlobalStore.effect('speed', (v) => {
        if (v === 50) clock.setTimescale(getNoTableScale());
        else clock.setTimescale(600 / (v || 600));
    });
    GlobalStore.effect('isPaused', (v) => { if (v) clock.pause(); else clock.resume(); });
    // 守卫：值没变不折腾。finishBattle 收尾无条件 set(false)，没开过快进的局也会走还原分支，
    // 不守会把手动 8x/4x 打完后冲回默认 2x。clock.fastForward 初始即 false，守卫安全。
    GlobalStore.effect('fastForwardActive', (isActive) => {
        if (isActive === clock.fastForward) return;
        clock.setFastForward(isActive);
        if (isActive) {
            if (!c._originalSpeed) c._originalSpeed = c.speed;
            c.speed = 1;
        } else {
            const restored = c._originalSpeed || 600;
            c.speed = restored;
            GlobalStore.set('speed', restored);   // effect('speed') 已自动 setTimescale
            c._originalSpeed = null;              // 还原后清档，防跨局捕获旧速度
            const fn = GlobalStore.getUIHandler('updateSpeedButtons'); if (fn) fn();
        }
    });
}

