// render/426-actions-special.js — 舞台动作定义分片 SPECIAL_ACTION_DEFS，从 render/420 拆出
// 预估字节数：约 28.4 KB（29080 字节）
// V1.2.1 | 2026-12-30 奥义动画改走 fx:ultCutin 信号（不再直接 import fx/626），预载改 blob 直取（#488）
// V1.2.0 | 2026-12-29 能量奥义接入全屏角色出招动画（fx/626-ult-cutin，开关 fxUltAnim 默认开，舞台 await 播完再落伤害）
// V1.1.1 | 2026-12-26 能量奥义释放反馈加强版：格子短促金光 + 两圈金环 + 顶部金色横幅 1.2s + 现成 sfx_fly/sfx_melee 叠播（经 infra/117）
// V1.1.0 | 2026-12-25 阶段 4.1：音效播放改经 infra/117 表现层音频端口，不再直连 modules/304
// V1.0.1 | 2026-12-25 业火浮层令牌 _burnToken 收归本模块私有（原误留 422，BURN_FIELD 运行期 ReferenceError）
export const VER = 'render/426-actions-special.js V1.2.1';
import { hasHeroFlag } from '../core/202-unit.js';

import { clock } from '../infra/103-clock.js';
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { markGridShake } from './405-grid-cells.js';
import { isFxSkipped } from '../infra/111-fx-gate.js';
import { getSkillParams } from '../core/201-config-5v5.js';
import { playSfx } from '../infra/117-presentation-audio.js';
import { STAGE_ACTION_TYPES, STORE_ACTION_TYPES, UNIT_EVENT_TYPES, ROLE_TYPES, BUFF_EFFECT_TYPES, BUFF_SUBTYPES, FLY_MODE_TYPES, CAMP_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { playKuLianAttackFx, playMiejuePangFx, playLionInspireFx } from './421-action-character-fx.js';
import { LINK_FX_TEXT, ensureBurnLayer, findUnitByUidLocal } from './422-actions-shared.js';

// 业火浮层清屏令牌：只在本文件 BURN_FIELD.fx 内递增/比较（422 不引用，不能留在 422）
let _burnToken = 0;

// 能量奥义「加强版」顶部金色横幅开关：先上线试效果；不行改成 false 即关闭横幅（格子金光/金环/音效/飘字/战报都不受影响）
const ULT_BANNER_ENABLED = true;

// 能量奥义释放瞬间（加强版）：格子短促金光 + 两圈金环扩散 + 可选 1.2s 顶部金色横幅。
//   画在 #battlefield 独立浮层（不挂格子 class，避免 resetCell 每帧 className='cell' 抹掉）；快进已由调用方 isFxSkipped 拦。
function showEnergyUltCastFx(cell, unitName, skillName) {
    const bf = document.getElementById('battlefield');
    if (!bf || !cell) return;
    const bfRect = bf.getBoundingClientRect();
    const r = cell.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const x = r.left - bfRect.left;
    const y = r.top - bfRect.top;
    const layer = document.createElement('div');
    layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:60;overflow:visible';
    bf.appendChild(layer);

    const flash = document.createElement('div');
    flash.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${r.width}px;height:${r.height}px;box-sizing:border-box;border-radius:6px;pointer-events:none;`;
    layer.appendChild(flash);
    flash.animate([
        { transform:'scale(1)', background:'rgba(255,244,191,0)', borderColor:'rgba(255,213,74,0)', boxShadow:'0 0 0 rgba(255,200,50,0)' },
        { transform:'scale(1.065)', background:'rgba(255,244,191,.9)', borderColor:'rgba(255,213,74,1)', boxShadow:'0 0 18px 4px rgba(255,205,60,.95)', offset:.12 },
        { transform:'scale(1.03)', background:'rgba(255,233,138,.75)', borderColor:'rgba(255,207,51,1)', boxShadow:'0 0 14px 2px rgba(255,205,60,.72)', offset:.48 },
        { transform:'scale(1)', background:'rgba(255,244,191,0)', borderColor:'rgba(255,213,74,0)', boxShadow:'0 0 0 rgba(255,200,50,0)' }
    ], { duration:860, easing:'cubic-bezier(.22,.9,.3,1)', fill:'forwards' });

    [[0, 'rgba(255,213,74,.95)', '0 0 10px rgba(255,205,60,.85), inset 0 0 8px rgba(255,225,120,.55)'],
     [80, 'rgba(255,236,170,.75)', 'none']].forEach(([delay, color, shadow]) => {
        const ring = document.createElement('div');
        ring.style.cssText = `position:absolute;left:${x - 2}px;top:${y - 2}px;width:${r.width + 4}px;height:${r.height + 4}px;box-sizing:border-box;border-radius:8px;border:2px solid ${color};box-shadow:${shadow};pointer-events:none;`;
        layer.appendChild(ring);
        ring.animate([
            { opacity:.95, transform:'scale(1)' },
            { opacity:0, transform:'scale(1.36)' }
        ], { duration:680, delay, easing:'ease-out', fill:'forwards' });
    });

    if (ULT_BANNER_ENABLED) {
        const banner = document.createElement('div');
        banner.textContent = `⚡ ${unitName || ''} · ${skillName || '奥义'}`;
        banner.style.cssText = 'position:absolute;left:50%;top:24%;transform:translate(-50%,-50%) scale(.9);opacity:0;pointer-events:none;padding:7px 20px;border-radius:99px;background:linear-gradient(135deg, rgba(255,242,180,.98), rgba(255,203,66,.98));border:1.5px solid #fff6c8;color:#4a2c00;font-weight:800;font-size:13px;letter-spacing:.5px;white-space:nowrap;max-width:94%;box-shadow:0 0 28px rgba(255,200,60,.95), 0 6px 18px rgba(0,0,0,.35);';
        layer.appendChild(banner);
        banner.animate([
            { opacity:0, transform:'translate(-50%,-50%) scale(.9)' },
            { opacity:1, transform:'translate(-50%,-50%) scale(1.03)', offset:.16 },
            { opacity:1, transform:'translate(-50%,-50%) scale(1)', offset:.24 },
            { opacity:1, transform:'translate(-50%,-50%) scale(1)', offset:.82 },
            { opacity:0, transform:'translate(-50%,-50%) scale(1)' }
        ], { duration:1250, easing:'ease-out', fill:'forwards' });
    }
    setTimeout(() => layer.remove(), 1300);
}

export const SPECIAL_ACTION_DEFS = {
    [STAGE_ACTION_TYPES.BUFF_EFFECT]: {
        grid: 'none', log: 'sync',
        timing: (action) => {
            if (!action) return 'afterText';
            // 子效果显式标记 afterText 时优先（ATTACK 内的衍生效果不能走 anchor）
            if (action.timing === 'afterText') return 'afterText';
            const t = action.effectType;
            if (t === BUFF_EFFECT_TYPES.XIN_HUN) return 'beforeText';
            if (t === BUFF_EFFECT_TYPES.ATK_BUFF) return 'anchor';
            return 'afterText';
        },
        fx: async (c, action) => {
            const attacker = findUnitByUidLocal(c, action.attackerUid);
            const target = findUnitByUidLocal(c, action.targetUid);
            const primary = findUnitByUidLocal(c, action.primaryUid);
            // 溅射血账延迟落点（attack-group 摘出来挂在这里）：箭矢/风爪真正命中后才掉血，
            //   8 倍速/快进下动画被跳过时也保证落账（无动作入口的路径由步末 sync 兜底）。
            const applyDeferredHp = () => {
                if (action._deferredHpEvents && action._deferredHpEvents.length > 0 && c.store) {
                    c.store.dispatch({ type: STORE_ACTION_TYPES.APPLY_EVENTS, events: action._deferredHpEvents });
                    action._deferredHpEvents = null;
                }
            };
            if (action.effectType === BUFF_EFFECT_TYPES.SPLASH && attacker && primary && action.splashUids && action.splashUids.length > 0) {
                const splashTargets = action.splashUids.map(uid => findUnitByUidLocal(c, uid)).filter(u => u);
                if (splashTargets.length > 0) {
                    // 乘风突袭：风爪 + 专属横幅，不放箭、不延时；否则走流星箭雨
                    if (action.buffType === BUFF_SUBTYPES.WIND_ASSAULT) {
                        await eventBus.emit(FX_SIGNALS.BANNER, { text: '🦅 乘风突袭！' });
                        splashTargets.forEach(u => {
                            eventBus.emit(FX_SIGNALS.WIND_CLAW, { unit: u });
                            // 乘风溅射掉血飘字：伤害 core/217 SPLASH 已实扣，与流星同口径；乘风不延时，同帧飘
                            if (u.alive && !GlobalStore.get('fastForwardActive')) eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: u, dmg: action.splashDmg });
                            // 溅射减防（乘风配置无 defReduce 时为 null，不飘）
                            if (u.alive && action.splashDefReduce > 0 && !GlobalStore.get('fastForwardActive')) eventBus.emit(FX_SIGNALS.DEF_BUFF_FLOAT, { unit: u, gain: -action.splashDefReduce });
                        });
                        applyDeferredHp(); // 风爪同帧落点 → 同帧掉血
                    } else {
                        await eventBus.emit(FX_SIGNALS.BANNER, { text: '☄️ 流星赶月！' });
                        await eventBus.emit(FX_SIGNALS.SPLASH_ARROWS, { attacker, primary, targets: splashTargets });
                        // SPLASH_ARROWS 只等了 300ms 蓄力就返回，小飞箭此时才起飞（fx/602 flyDuration=350）；
                        //   这里补等飞行段，让落账与箭落点(=onHit 抖动)同帧，飞行途中血条不动、不剧透。
                        await clock.wait(350);
                        applyDeferredHp(); // 小飞箭落点后才掉血，与抖动/飘字同帧
                        splashTargets.forEach((st, i) => {
                            // 音高逐发抬升（老板拍板 F 方案）：第 i 发取 1.0/1.06/1.12/1.18，
                            //   超过 4 发的沿用最后一级（不回落、不循环）；间隔仍是 100ms，音源/音量不动
                            const RATE_STEPS = [1.0, 1.06, 1.12, 1.18];
                            const rate = RATE_STEPS[Math.min(i, RATE_STEPS.length - 1)];
                            clock.wait(i * 100).then(() => playSfx(attacker.role || ROLE_TYPES.RANGED, { playbackRate: rate }));
                            // 溅射掉血飘字：落账已在命中帧完成，这里只按落点错层 80ms 出数（不再额外晚 600ms）
                            if (st.alive) clock.wait(i * 80).then(() => {
                                if (isFxSkipped()) return;
                                eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: st, dmg: action.splashDmg });
                                // 溅射减防🛡与掉血💥同帧：右上镜像位 vs 右侧，天然错开不重叠
                                if (action.splashDefReduce > 0) eventBus.emit(FX_SIGNALS.DEF_BUFF_FLOAT, { unit: st, gain: -action.splashDefReduce });
                            });
                        });
                        await clock.wait(450);
                    }
                }
            } else if (action.effectType === BUFF_EFFECT_TYPES.BONE_CLAW && attacker && target) {
                if (action.dmg && !GlobalStore.get('fastForwardActive')) {
                    eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: target, dmg: action.dmg });
                }
                // 日志每行 500ms 已与单爪动画同步，此处不再白等 600ms
                eventBus.emit(FX_SIGNALS.BONE_CLAW, { attacker, target, opts: { isExecute: action.isExecute } });
            } else if (action.effectType === BUFF_EFFECT_TYPES.ATK_BUFF && target && action.gain) {
                // 加攻飘字比回血稍晚 200ms 冒出，形成"先回血、顿一下、再加攻"的层次
                await clock.wait(200);
                eventBus.emit(FX_SIGNALS.ATK_BUFF_FLOAT, { unit: target, gain: action.gain });
            } else if (action.effectType === BUFF_EFFECT_TYPES.XIN_HUN) {
                // 新婚：宋青书/周芷若爱心 + 扣血飘字
                const song = c.store ? c.store.getState().units.find(u => hasHeroFlag(u, 'isSongQingshu')) : null;
                const zhou = findUnitByUidLocal(c, action.targetUid);
                if (song) eventBus.emit(FX_SIGNALS.HEART_EFFECT, { unit: song });
                if (zhou) eventBus.emit(FX_SIGNALS.HEART_EFFECT, { unit: zhou });
                if (zhou && zhou.alive) eventBus.emit(FX_SIGNALS.PINK_FLASH, { unit: zhou });
                if (zhou && action.dmg && !GlobalStore.get('fastForwardActive')) {
                    eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: zhou, dmg: action.dmg });
                }
            }
        }
    },
    [STAGE_ACTION_TYPES.HP_PCT_DANMAKU]: {
        grid: 'none', log: 'sync', timing: 'afterText',
        fx: (c, action) => {
            const target = findUnitByUidLocal(c, action.targetUid);
            if (target && action.text && !GlobalStore.get('fastForwardActive')) {
                eventBus.emit(FX_SIGNALS.DANMAKU, { unit: target, text: action.text });
            }
        }
    },
    // 谢逊反噬（成昆召唤的狮影倒戈）：震屏 + 目标头顶飘「🦁-N」。
    //   不挂格子 class（resetCell 每帧清 className，挂上会被抹掉，见 17 复盘），只走浮层飘字。
    [STAGE_ACTION_TYPES.XIE_XUN_BETRAY]: {
        grid: 'none', log: 'none', timing: 'afterText',
        fx: (c, action) => {
            if (isFxSkipped()) return;
            markGridShake(action.targetUid, 300);
            if (action.dmg) {
                const u = findUnitByUidLocal(c, action.targetUid);
                if (u) eventBus.emit(FX_SIGNALS.SKILL_FLOAT, { unit: u, text: `🦁-${Math.round(action.dmg)}` });
            }
        }
    },
    [STAGE_ACTION_TYPES.BURN_FIELD]: {
        // 空闻·业火轮回：恢复初始版「每格飘 🔥+伤害」观感，但画在 #battlefield 独立浮层上——
        //   ① 不吃格子重绘（resetCell 每帧 className='cell' 会抹掉挂在格子上的 class）
        //   ② 不逐条走舞台队列（初版卡顿根因）：全员同帧一起画、一起冒（老板 2026-12-01：要「全图一起」不要快慢）
        grid: 'none', log: 'sync', timing: 'beforeText',
        fx: async (c, action) => {
            if (GlobalStore.get('fastForwardActive')) return;
            const uids = Array.isArray(action.burnUids) ? action.burnUids : [];
            if (!uids.length) return;
            // 与同一具尸体触发的护盾 +N 错开：先让护盾飘字出来，再放火浪（老板 2026-12-02）
            await clock.wait(400);
            const layer = ensureBurnLayer();
            const bf = document.getElementById('battlefield');
            if (!layer || !bf) return;
            const bfRect = bf.getBoundingClientRect();
            const dmgMap = new Map((Array.isArray(action.burnHits) ? action.burnHits : []).map(h => [h.uid, h.dmg]));
            const token = ++_burnToken;
            layer.textContent = '';   // 清掉上一批，避免连续引爆叠层
            for (const uid of uids) {
                const cell = document.querySelector(`#allyGrid [data-uid="${uid}"], #enemyGrid [data-uid="${uid}"]`);
                if (!cell) continue;
                const r = cell.getBoundingClientRect();
                if (r.width <= 0 || r.height <= 0) continue;
                const slot = document.createElement('div');
                slot.className = 'burn-slot';
                slot.style.left = (r.left - bfRect.left) + 'px';
                slot.style.top = (r.top - bfRect.top) + 'px';
                slot.style.width = r.width + 'px';
                slot.style.height = r.height + 'px';
                const flame = document.createElement('span');
                flame.className = 'burn-flame';
                flame.textContent = `🔥${dmgMap.get(uid) || ''}`;
                slot.appendChild(flame);
                layer.appendChild(slot);
            }
            setTimeout(() => { if (token === _burnToken) layer.textContent = ''; }, 1050 + 300);
        }
    },
    [STAGE_ACTION_TYPES.FAN_YAO_REVEAL]: {
        // 范遥·毁容潜伏现真身：黑雾罩格 → 炸开 → 三道金圈 → 整屏轻震。
        //   全部内联 DOM + Web Animations，画在 #battlefield 独立浮层（不碰格子 class，避免 resetCell 每帧抹掉）。
        grid: 'none', log: 'sync', timing: 'beforeText',
        fx: (c, action) => {
            if (GlobalStore.get('fastForwardActive') || isFxSkipped()) return;
            const bf = document.getElementById('battlefield');
            const cell = document.querySelector(`#allyGrid [data-uid="${action.actorUid}"], #enemyGrid [data-uid="${action.actorUid}"]`);
            if (!bf || !cell) return;
            const bfRect = bf.getBoundingClientRect();
            const r = cell.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0) return;
            const cx = r.left - bfRect.left + r.width / 2;
            const cy = r.top - bfRect.top + r.height / 2;

            const layer = document.createElement('div');
            layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:8;overflow:visible';
            bf.appendChild(layer);

            const veil = document.createElement('div');
            veil.style.cssText = `position:absolute;left:${cx}px;top:${cy}px;width:70px;height:70px;margin-left:-35px;margin-top:-35px;border-radius:50%;` +
                'background:radial-gradient(circle,rgba(10,6,20,.96),rgba(20,12,40,.85) 45%,rgba(20,12,40,0) 72%);opacity:0';
            layer.appendChild(veil);
            veil.animate([
                { opacity: .2, transform: 'scale(.5)' },
                { opacity: 1, transform: 'scale(1.05)', offset: .3 },
                { opacity: 0, transform: 'scale(3.4)' }
            ], { duration: 700, easing: 'ease-out', fill: 'forwards' });

            [[0, 'rgba(255,215,0,.95)'], [100, 'rgba(255,238,150,.8)'], [200, 'rgba(255,255,220,.55)']].forEach(([delay, color]) => {
                const ring = document.createElement('div');
                ring.style.cssText = `position:absolute;left:${cx}px;top:${cy}px;width:72px;height:72px;margin-left:-36px;margin-top:-36px;border-radius:50%;border:3px solid ${color};box-shadow:0 0 18px rgba(255,200,0,.8);opacity:0`;
                layer.appendChild(ring);
                ring.animate([
                    { opacity: 0, transform: 'scale(.2)' },
                    { opacity: 1, transform: 'scale(.55)', offset: .12 },
                    { opacity: 0, transform: 'scale(3.1)' }
                ], { duration: 1000, delay, easing: 'cubic-bezier(.16,.84,.3,1)', fill: 'forwards' });
            });

            document.body.classList.add('shake-screen');
            setTimeout(() => document.body.classList.remove('shake-screen'), 320);
            setTimeout(() => layer.remove(), 1300);
        }
    },
    [STAGE_ACTION_TYPES.XIE_XUN_BETRAY]: {
        // 谢逊反噬（第 5 回合结束）：狮影从谢逊格浮现 → 后仰蓄力 → 弧线扑向成昆格 → 三道爪痕 + 整屏红闪 + 震屏。
        //   全部内联 DOM + Web Animations，画在 #battlefield 独立浮层（不碰格子 class，避免 resetCell 每帧抹掉）。
        //   狮头全程不旋转：位移/缩放只走 transform translate/scale，不带 rotate（老板 2026-12-05 拍板）。
        //   扣血由引擎正常流程负责，这里只演出、不改血量。
        grid: 'none', log: 'sync', timing: 'beforeText',
        fx: (c, action) => {
            if (GlobalStore.get('fastForwardActive') || isFxSkipped()) return;
            const bf = document.getElementById('battlefield');
            const fromCell = document.querySelector(`#allyGrid [data-uid="${action.fromUid}"], #enemyGrid [data-uid="${action.fromUid}"]`);
            const toCell = document.querySelector(`#allyGrid [data-uid="${action.toUid}"], #enemyGrid [data-uid="${action.toUid}"]`);
            if (!bf || !fromCell || !toCell) return;
            const bfRect = bf.getBoundingClientRect();
            const r0 = fromCell.getBoundingClientRect();
            const r1 = toCell.getBoundingClientRect();
            if (r0.width <= 0 || r0.height <= 0 || r1.width <= 0 || r1.height <= 0) return;
            const x0 = r0.left - bfRect.left + r0.width / 2;
            const y0 = r0.top - bfRect.top + r0.height / 2;
            const x1 = r1.left - bfRect.left + r1.width / 2;
            const y1 = r1.top - bfRect.top + r1.height / 2;
            const dx = x1 - x0;
            const dy = y1 - y0;

            const layer = document.createElement('div');
            layer.style.cssText = 'position:absolute;inset:0;pointer-events:none;z-index:9;overflow:visible';
            bf.appendChild(layer);

            // 1) 狮影浮现（0.4 → 1.35 倍，480ms）+ 谢逊格轻微一震
            const lion = document.createElement('div');
            lion.textContent = '🦁';
            lion.style.cssText = `position:absolute;left:${x0}px;top:${y0}px;font-size:42px;line-height:1;margin:-21px 0 0 -21px;opacity:0;` +
                'filter:drop-shadow(0 0 10px rgba(255,190,60,.9))';
            layer.appendChild(lion);
            lion.animate([
                { opacity: 0, transform: 'scale(.4) translateY(8px)' },
                { opacity: 1, transform: 'scale(1.35) translateY(0)', offset: .7 },
                { opacity: 1, transform: 'scale(1.2) translateY(3px)' }
            ], { duration: 480, easing: 'ease-out', fill: 'forwards' });
            fromCell.animate([
                { transform: 'scale(1)' }, { transform: 'scale(1.05) translateY(-2px)' }, { transform: 'scale(1)' }
            ], { duration: 320, easing: 'ease-out' });

            // 2) 后仰蓄力（150ms）→ 弧线扑击（380ms，中点抬高 30px、放大到 1.55 倍；不带 rotate）
            setTimeout(() => {
                lion.animate([
                    { transform: 'scale(1.2) translateY(3px)' },
                    { transform: `scale(1.02) translate(${(-dx * .06).toFixed(1)}px,${(-dy * .06).toFixed(1)}px)` }
                ], { duration: 150, easing: 'ease-out', fill: 'forwards' });
                setTimeout(() => {
                    lion.animate([
                        { transform: 'translate(0,0) scale(1.05)', opacity: 1 },
                        { transform: `translate(${(dx * .45).toFixed(1)}px,${(dy * .45 - 30).toFixed(1)}px) scale(1.55)`, opacity: 1, offset: .45 },
                        { transform: `translate(${dx.toFixed(1)}px,${dy.toFixed(1)}px) scale(.95)`, opacity: 1 }
                    ], { duration: 380, easing: 'cubic-bezier(.5,.02,.25,1)', fill: 'forwards' });
                    // 3) 命中：狮影消失 + 三道爪痕（-20/0/20 度）+ 整屏红闪 + 棋盘震屏
                    setTimeout(() => {
                        lion.remove();
                        const claw = document.createElement('div');
                        claw.style.cssText = `position:absolute;left:${x1}px;top:${y1}px;width:58px;height:58px;margin:-29px 0 0 -29px;opacity:0`;
                        for (let i = 0; i < 3; i++) {
                            const s = document.createElement('i');
                            s.style.cssText = 'position:absolute;left:50%;top:0;width:3px;height:100%;' +
                                'background:linear-gradient(#fff,#ffb3b3);border-radius:2px;box-shadow:0 0 7px rgba(255,255,255,.95);' +
                                `transform-origin:top center;transform:rotate(${-20 + i * 20}deg)`;
                            claw.appendChild(s);
                        }
                        layer.appendChild(claw);
                        claw.animate([
                            { opacity: 0, transform: 'scale(.6)' },
                            { opacity: 1, transform: 'scale(1)', offset: .3 },
                            { opacity: 0, transform: 'scale(1.15)' }
                        ], { duration: 620, easing: 'ease-out', fill: 'forwards' });

                        // 整屏红闪：0 → 0.55 → 0（全屏覆盖层，300ms，独立于棋盘浮层）
                        const flash = document.createElement('div');
                        flash.style.cssText = 'position:fixed;inset:0;background:#ff3b30;pointer-events:none;z-index:9000;opacity:0';
                        document.body.appendChild(flash);
                        flash.animate([{ opacity: 0 }, { opacity: .55 }, { opacity: 0 }], { duration: 300, easing: 'ease-out' });
                        setTimeout(() => flash.remove(), 320);

                        // 棋盘震屏：只抖战斗舞台容器，不动整页
                        bf.animate([
                            { transform: 'translate(0,0)' }, { transform: 'translate(-6px,3px)' }, { transform: 'translate(6px,-3px)' },
                            { transform: 'translate(-3px,-2px)' }, { transform: 'translate(0,0)' }
                        ], { duration: 340, easing: 'ease-out' });
                    }, 380);
                }, 150);
            }, 480);

            // 约 1.6s 收尾：清掉本动作创建的浮层（狮影已自删，爪痕随层走）
            setTimeout(() => layer.remove(), 1680);
        }
    },
    [STAGE_ACTION_TYPES.SKILL_FLOAT]: {
        // 何太冲技能任意文本头顶飘字（破甲箭🛡-N% 飘目标格 / 昆仑合击🎯×N 飘何太冲格）：
        //   fx/610 复用「灭绝计数」的任意文本头顶上飘通道（showMiejueCountFloat），不另造字形。
        //   timing 允许动作自报：女装「不忍下手」要抢在攻击文本之前飘（默认仍是文本后）。
        grid: 'none', log: 'sync', timing: (action) => (action && action.timing) || 'afterText',
        fx: async (c, action) => {
            // 说不得·布袋：装袋/放生都用 🛍️ 飘字。格子里的布袋标记要跟着这一行立刻出现，
            //   不能等整段播完、下一次 store 同步才刷（老板 2026-11-23：效果拖到全部打完才勉强装一下）。
            //   在这里强制重推一次单位快照（state 对象与引擎共享，_inBag 已经是新值）。
            if (action.text === '🛍️' && c.store) {
                const cur = c.store.getState().units;
                if (Array.isArray(cur) && cur.length) {
                    c.store.dispatch({ type: STORE_ACTION_TYPES.SET_UNITS, units: cur.slice() });
                }
            }
            if (isFxSkipped()) return;
            const unit = findUnitByUidLocal(c, action.targetUid);
            if (unit) {
                if (action.isHighlight) {
                    // 唐文亮前压：复用现成的 cell-protected 呼吸框动画
                    const cell = document.querySelector(`#${unit.camp === CAMP_TYPES.ALLY ? 'allyGrid' : 'enemyGrid'} [data-uid="${unit.uid}"]`);
                    if (cell) {
                        cell.classList.add('cell-protected');
                        setTimeout(() => cell.classList.remove('cell-protected'), 600);
                    }
                }
                if (action.energyUlt) {
                    // 奥义全屏角色出招动画：舞台队列 await 此处，动画播完（或点击跳过/快进打断/片源不可用）后再落后续伤害与文本，
                    // 避免动画没播完伤害数字就先跳完。开关关/快进中直接零等待跳过，片源缺失 15s 内兜底放行（fx/626 V2.2.0：慢网重试+超时放宽）。
                    if (GlobalStore.get('fxUltAnim') && !isFxSkipped() && !GlobalStore.get('fastForwardActive')) {
                        // V2.1.0 跨层合规：经 fx:ultCutin 信号请 fx/626 播放，emit 返回 Promise.all ⇒ await 即等播完
                        await eventBus.emit(FX_SIGNALS.ULT_CUTIN, {
                            unit, skillName: action.skillName,
                            options: { isCancelled: () => isFxSkipped() || !!GlobalStore.get('fastForwardActive') }
                        });
                    }
                    if (isFxSkipped()) return;
                    const cell = document.querySelector(`#allyGrid [data-uid="${unit.uid}"], #enemyGrid [data-uid="${unit.uid}"]`);
                    showEnergyUltCastFx(cell, unit.name, action.skillName);
                    // 加强版音效：先用仓库现有 sfx_fly + sfx_melee 错 90ms 叠播（与 demo 一致，经 infra/117 端口）
                    playSfx(ROLE_TYPES.FLYER, { playbackRate: 0.95 });
                    clock.wait(90).then(() => playSfx(ROLE_TYPES.WARRIOR, { playbackRate: 0.92 }));
                }
                if (action.text) eventBus.emit(FX_SIGNALS.SKILL_FLOAT, { unit, text: action.text });
            }
        }
    },
    // 唐文亮冲刺：引擎侧位置已由 doDash 经 moveUnitPosition 落定（POS_CHANGE/STATE_CHANGE 走 core/214 既有链），
    //   演出层只在 storeAfter 把终位同步进 store + 清 fly 交棒。
    //   演出顺序（老板口径 2026-11-07）：克隆体从旧格飞到落点 → 收尾标枪 → 位置才写进 store 显真格 → 克隆体淡出。
    //   位置必须等演完再落：store 步先写位置，整张网格会当场跳到终位；而 fx 要先 await 动态 import
    //   （首次加载慢）才造克隆体，于是首帧先看到「已在前排」、克隆体再从旧格飞一遍——
    //   首次冲刺「瞬移后又重演」的根因。回放/从机同样按这个顺序，不依赖模块加载快慢。
};
