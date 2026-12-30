export const VER = 'fx/610-fx-subscriber.js V6.1.12';
import { subscribeSignal } from '../infra/101-event-bus.js';

import { eventBus } from '../infra/101-event-bus.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { _triggerFX, shakeTarget } from './609-fx-trigger.js';
import { showUltCutin, setUltPreloadPriorities } from './626-ult-cutin.js';
import {
    showDanmaku, showDamageFloat, showDodgeBubble, showHealFloat, showAtkBuffFloat, showDefBuffFloat,
    applyBrushEffect, showBuffBanner, showCriticalBanner, showHeartEffect, showPinkFlash,
    showKuLianEffect, showWindClaw, showSplashArrows, showBoneClaw, showMeditateEffect,
    animatePushBack, animatePushSwap, showMiejueCountFloat,
    showHorseDissolve, showPinnedBubble
} from './608-fx-manager.js';
import {
    showButterflyFlyOut, showButterflyFlyBack,
    showSpiderAscend, showSpiderDescend, showSpiderStrike
} from './607-fx-butterfly-spider.js';
import { showLionRoar } from './613-fx-lion-roar.js';
import { showPangTaunt, showPangClumsy } from './614-fx-pang-antics.js';
import { showHanLiSaBurst } from './615-fx-hanlisa-burst.js';
import { showSkillCue } from './619-skill-cues.js';
import { showSwordRain } from './620-sword-rain.js';
import { showBaguaUnity } from './621-bagua-unity.js';
import { updateHanLiSaChargeFx } from './612-hanlisa-charge.js';
import { AudioManager } from '../modules/304-audio-manager.js';
import { voiceOnEvent } from '../modules/362-voice-lines.js';
import { isFxSkipped as inFastForward } from '../infra/111-fx-gate.js';
// 重置对象池：ui/715 发 RESET_FX_POOLS 信号，本文件订阅后调这两个函数。
//   以前 ui/715 直接 import 这两个函数——ui 层引 fx 层功能函数，反向依赖。
import { resetDanmakuPool, resetFloatTables } from './601-fx-common-5v5-test.js';

// 快进判断归位于表现层：统一走 infra/111 的 isFxSkipped（顶部以同名别名 inFastForward 引入，
//   本文件十几处 inFastForward() 调用点零改动）

// fx: 信号空间内单订阅者，优先级取中位
const P = 50;

// ES Module 单例 + eventBus.on 幂等去重
subscribeSignal(eventBus, FX_SIGNALS.TRIGGER, P, (d) => {
    // return：eventBus.emit 会 Promise.all 收集异步监听器，调用方才能 await
    return _triggerFX(d.fxSnapshot, d.unitA, d.unitD, d.isDead, d.isDodge, d.isMiss, d.isBlock, d.dmg, d.waveTaunt, d.waveUnit, d.attackerRole, d.markBurst);
});

subscribeSignal(eventBus, FX_SIGNALS.BANNER, P, (d) => showBuffBanner(d.text));
subscribeSignal(eventBus, FX_SIGNALS.CRITICAL_BANNER, P, (d) => showCriticalBanner(d.text));
subscribeSignal(eventBus, FX_SIGNALS.DANMAKU, P, (d) => showDanmaku(d.unit, d.text, d.opts));
// 定点气泡：钉在指定阵营某个格子正上方（如六大派选海克斯 → 敌 8 号位上方），不飘不位移
subscribeSignal(eventBus, FX_SIGNALS.PINNED_BUBBLE, P, (d) => showPinnedBubble(d.camp, d.pos, d.text, d.opts));

// 飘字统一闸门（2026-11-23 老板拍板「快进都不飘」）：所有 *FLOAT 一律在此拦，
//   不再依赖 emit 侧各自判 —— 原 DAMAGE_FLOAT / ATK* / DEF* 漏判，快进时照样飘，与 HEAL 不一致。
const floatGate = (fn) => (d) => { if (inFastForward()) return; return fn(d); };
subscribeSignal(eventBus, FX_SIGNALS.DAMAGE_FLOAT, P, floatGate((d) => showDamageFloat(d.unit, d.dmg)));
subscribeSignal(eventBus, FX_SIGNALS.HEAL_FLOAT, P, floatGate((d) => showHealFloat(d.unit, d.amount)));
subscribeSignal(eventBus, FX_SIGNALS.ATK_BUFF_FLOAT, P, floatGate((d) => showAtkBuffFloat(d.unit, d.gain)));
subscribeSignal(eventBus, FX_SIGNALS.DEF_BUFF_FLOAT, P, floatGate((d) => showDefBuffFloat(d.unit, d.gain)));   // 钢蓝🛡，镜像位
subscribeSignal(eventBus, FX_SIGNALS.MEDITATE, P, (d) => { if (inFastForward()) return; showMeditateEffect(d.unit); });
// 太极归一·众生平等：全屏黑幕 + 巨大八卦升起（一次性演出，快进跳过）
subscribeSignal(eventBus, FX_SIGNALS.BAGUA_UNITY, P, () => { if (inFastForward()) return; return showBaguaUnity(); });
subscribeSignal(eventBus, FX_SIGNALS.SPIDER_STRIKE, P, (d) => {
    if (inFastForward()) return;
    voiceOnEvent(d.spiderUnit, 'strike');   // 小昭·妹 落地蛛袭时开口
    return showSpiderStrike(d.spiderUnit, d.strikeTarget);
});

subscribeSignal(eventBus, FX_SIGNALS.HORSE_DISSOLVE, P, (d) => showHorseDissolve(d.unit));          // 拒马沙化消散
subscribeSignal(eventBus, FX_SIGNALS.METEOR_RAIN, P, (d) => { if (inFastForward()) return; return showSwordRain(d.enemySide); });   // 飞箭雨
subscribeSignal(eventBus, FX_SIGNALS.DODGE_BUBBLE, P, (d) => showDodgeBubble(d.unit, d.text));
subscribeSignal(eventBus, FX_SIGNALS.BRUSH_EFFECT, P, (d) => applyBrushEffect(d.el));
subscribeSignal(eventBus, FX_SIGNALS.HEART_EFFECT, P, (d) => showHeartEffect(d.unit));
subscribeSignal(eventBus, FX_SIGNALS.PINK_FLASH, P, (d) => showPinkFlash(d.unit));
subscribeSignal(eventBus, FX_SIGNALS.KULIAN, P, (d) => showKuLianEffect(d.unit, d.team));
subscribeSignal(eventBus, FX_SIGNALS.WIND_CLAW, P, (d) => showWindClaw(d.unit));
subscribeSignal(eventBus, FX_SIGNALS.BONE_CLAW, P, (d) => showBoneClaw(d.attacker, d.target, null, d.opts));
subscribeSignal(eventBus, FX_SIGNALS.SPLASH_ARROWS, P, (d) => showSplashArrows(d.attacker, d.primary, d.targets, (st) => shakeTarget(st.uid, 300)));
subscribeSignal(eventBus, FX_SIGNALS.PUSH_SWAP, P, (d) => animatePushSwap(d.target, d.behind, d.c, d.opts));
subscribeSignal(eventBus, FX_SIGNALS.PUSH_BACK, P, (d) => animatePushBack(d.target, d.c, d.newPos, d.opts));
subscribeSignal(eventBus, FX_SIGNALS.BUTTERFLY_FLY_OUT, P, (d) => {
    showButterflyFlyOut(d.sister, d.host);
    if (!inFastForward()) voiceOnEvent(d.sister, 'attach');   // 小昭·姊 蝶变附身时开口（附身后不再出手）
});
subscribeSignal(eventBus, FX_SIGNALS.BUTTERFLY_FLY_BACK, P, (d) => showButterflyFlyBack(d.host, d.sister));
subscribeSignal(eventBus, FX_SIGNALS.SPIDER_ASCEND, P, (d) => {
    showSpiderAscend(d.unit);
    if (!inFastForward()) voiceOnEvent(d.unit, 'ascend');     // 小昭·妹 蜘蛛飞天时开口
});
subscribeSignal(eventBus, FX_SIGNALS.SPIDER_DESCEND, P, (d) => showSpiderDescend(d.unit));
// 雄狮振奋：音效 + 冲击波视觉（快进跳过）
subscribeSignal(eventBus, FX_SIGNALS.LION_ROAR, P, (d) => {
    if (inFastForward()) return;
    AudioManager.playSfxByName('lionRoar');
    return showLionRoar(d.unit, d.team);
});
// 灭绝师太出手计数：头顶飘出「壹/貳/參」气泡消散（快进跳过）
subscribeSignal(eventBus, FX_SIGNALS.MIEJUE_COUNT, P, (d) => {
    if (inFastForward()) return;
    return showMiejueCountFloat(d.unit, d.text);
});
// 胖远桥：正义国字脸（扇形金锥 + 台词气泡 + 被嘲讽者红闪）/ 年轻气盛（侧倾甩歪 + 😵）
subscribeSignal(eventBus, FX_SIGNALS.PANG_TAUNT, P, (d) => {
    if (inFastForward()) return;
    return showPangTaunt(d.unit, d.foes);
});
subscribeSignal(eventBus, FX_SIGNALS.PANG_CLUMSY, P, (d) => {
    if (inFastForward()) return;
    return showPangClumsy(d.unit);
});
// 何太冲技能任意文本头顶飘字（破甲箭🛡-N% / 昆仑合击🎯×N）：
//   复用「灭绝计数」的任意文本飘字通道 showMiejueCountFloat（头顶放大上浮消散），不另造字形（快进跳过）
subscribeSignal(eventBus, FX_SIGNALS.SKILL_FLOAT, P, (d) => {
    if (inFastForward()) return;
    return showMiejueCountFloat(d.unit, d.text, d.small);
});
// 奥义片源预载优先级：开战时 modules 传参战名单 → fx/626 串行队列重排（参战片源先下）
subscribeSignal(eventBus, FX_SIGNALS.ULT_PRELOAD_PRIO, P, (d) => {
    setUltPreloadPriorities(d && d.names);
});
// 奥义·全屏出招动画（render/426 经信号请求；跨层合规：render 不 import fx）：
//   emit 返回 Promise.all 收集本回调的 Promise ⇒ 舞台队列 await emit 即 await 动画播完（V2.1.0 #488）
subscribeSignal(eventBus, FX_SIGNALS.ULT_CUTIN, P, (d) => {
    if (inFastForward()) return false;
    return showUltCutin(d.unit, d.skillName, d.options);
});
// 寒离飒·蓄力轰拳爆发：扇形冲击波 + 真伤碎冰 + 半伤冲击（快进跳过）
subscribeSignal(eventBus, FX_SIGNALS.HANLISA_BURST, P, (d) => {
    if (inFastForward()) return;
    return showHanLiSaBurst(d);
});
// 轻量技能演出（吸星连线 / 现形换脸 / 断锤数字 / 双面观音变装 / 蹦蹦挪位）：
//   一条 cue 只有一个演出者；快进统一在这里拦，不阻塞战斗节奏。
subscribeSignal(eventBus, FX_SIGNALS.SKILL_CUE, P, (d) => {
    if (inFastForward()) return;
    return showSkillCue(d);
});
// 九宫格渲完（render/403 在两网格渲染后 emit）：重算寒离飒蓄力扇形。
//   原先由 render/403 直接 import fx/612 调用，属 render → fx 反向依赖（铁律第 6 条），
//   2026-10-29 改为发信号。这里不做快进拦截——扇形是常驻指示物（蓄力期间要一直显示），
//   与一次性演出不同，快进时也应保持可见。
subscribeSignal(eventBus, FX_SIGNALS.GRID_RENDERED, P, (d) => { updateHanLiSaChargeFx(d.units); });

// 重置对象池（ui/715 跨局/跨战斗重置时发）：
//   弹幕对象池与飘字三张表按 uid 记账，跨局必须清——不能只删 DOM，池内仍持引用会让后续弹幕全部失效。
//   以前 ui/715 直接 import 清理函数；改成信号后，ui 只依赖 infra，fx/601 的清理函数只在本文件被调。
subscribeSignal(eventBus, FX_SIGNALS.RESET_FX_POOLS, P, () => {
    resetDanmakuPool();
    resetFloatTables();
});
