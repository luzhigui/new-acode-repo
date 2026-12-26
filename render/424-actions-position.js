// render/424-actions-position.js — 舞台动作定义分片 POSITION_ACTION_DEFS，从 render/420 拆出
// 预估字节数：约 9.5 KB（约 9500 字节）
// V1.0.1 | 2026-12-25 阶段 4.1：移除未使用的 modules/304 直连导入
// V1.0.0 | 2026-12-24 按动作族拆分 STAGE_ACTION_DEFS，420 只做聚合与 holdMs 注入
import { isActed } from '../core/218-state-keys.js';
export const VER = 'render/424-actions-position.js V1.0.1';

import { clock } from '../infra/103-clock.js';
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { markGridShake } from './405-grid-cells.js';
import { isFxSkipped } from '../infra/111-fx-gate.js';
import { getSkillParams } from '../core/201-config-5v5.js';
import { STAGE_ACTION_TYPES, STORE_ACTION_TYPES, UNIT_EVENT_TYPES, ROLE_TYPES, BUFF_EFFECT_TYPES, BUFF_SUBTYPES, FLY_MODE_TYPES, CAMP_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
import { playKuLianAttackFx, playMiejuePangFx, playLionInspireFx } from './421-action-character-fx.js';
import { LINK_FX_TEXT, ensureBurnLayer, findUnitByUidLocal } from './422-actions-shared.js';

export const POSITION_ACTION_DEFS = {
    [STAGE_ACTION_TYPES.POS_SWAP]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        // 位置由 fx/604 动画落定后自 dispatch POS_CHANGE（store 先改位置 = 格子瞬移后才播动画，特效纯属重播）。
        fx: async (c, action) => {
            const unitA = findUnitByUidLocal(c, action.actorUid);
            const unitB = findUnitByUidLocal(c, action.targetUid);
            if (unitA && unitB) {
                const { animatePositionSwap } = await import('../fx/608-fx-manager.js');
                await animatePositionSwap(unitA, unitB, c, {
                    oldPositions: (action.oldPosA != null && action.oldPosB != null) ? [action.oldPosA, action.oldPosB] : null,
                    connectLine: action.connectLine === true   // 红血两仪互换：走「连线→互换」专属演出
                });
            }
        }
    },
    // 标枪前压·单格滑行：把 fromPos 格的卡片沿直线滑到 toPos 格，滑完 dispatch POS_CHANGE 落定。
    //   复用换位滑行那套（fx/604 animateUnitAdvance，单人版），不新造位移演出。
    [STAGE_ACTION_TYPES.JAVELIN_MOVE]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        fx: async (c, action) => {
            if (isFxSkipped()) return;
            const u = findUnitByUidLocal(c, action.actorUid);
            if (!u) return;
            const { animateUnitAdvance } = await import('../fx/608-fx-manager.js');
            await animateUnitAdvance(u, action.fromPos, action.toPos, c);
        }
    },
    // 惑心换位·三格原地闪换：不滑行、不两两互换，三格内容原地反复闪换 → 红锁凝固 → 一次落到引擎给的终态。
    //   载荷 swaps: [{uid, fromPos, toPos}]，camp 从翻译层带过来（data.side）。
    //   落定后 fx 内部 dispatch POS_CHANGE，后续 syncStoreFromStep 会用引擎权威值重绘覆盖手动内容。
    [STAGE_ACTION_TYPES.MIND_SWAP]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        fx: async (c, action) => {
            if (isFxSkipped()) return;
            const { animateMindSwap } = await import('../fx/608-fx-manager.js');
            await animateMindSwap(action.swaps || [], action.camp, c, action.allPositions || []);
        }
    },
    // 三渡·枯禅轮回：三格同时滑行轮转（fx/604 animatePosCycle）——带阵营色描边、不闪不锁不挤压，节奏放慢。
    [STAGE_ACTION_TYPES.POS_CYCLE]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        fx: async (c, action) => {
            if (isFxSkipped()) return;
            const { animatePosCycle } = await import('../fx/608-fx-manager.js');
            // 时长由调用点定（原写死 900ms，覆盖了 fx/604 的 1700ms 默认值 → 一直显得偏快，2026-11-27 修）
            await animatePosCycle(action.cycle || [], action.camp, c, { duration: 1700 });
        }
    },
    [STAGE_ACTION_TYPES.PUSH]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        // 位置变更交给 fx 内的动画收尾（store 先改 = 格子瞬移后才播拱动画）
        fx: async (c, action) => {
            const target = findUnitByUidLocal(c, action.actorUid);
            if (!target) return;
            // 同组连续 PUSH 只弹一次 banner（8 号位特例 3 连推挤，原逻辑每条弹 1.5s 横幅，共 4.5s）
            if (!action.skipBanner) {
                await eventBus.emit(FX_SIGNALS.BANNER, { text: `${action.label || '🦅 乘风突袭'}！` });
            }
            if (action.targetUid) {
                const behind = findUnitByUidLocal(c, action.targetUid);
                if (behind) {
                    await eventBus.emit(FX_SIGNALS.PUSH_SWAP, { target, behind, c, opts: {} });
                }
            } else {
                await eventBus.emit(FX_SIGNALS.PUSH_BACK, { target, c, newPos: action.newPos, opts: {} });
            }
        }
    },
    [STAGE_ACTION_TYPES.SUMMON]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        store: (c, action, pendingDeaths) => {
            if (action.actorUid) {
                const unit = c.store.getState().units.find(u => u.uid === action.actorUid);
                if (unit) {
                    c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: unit.uid, _acted: false });
                }
            }
        },
        fx: async (c, action) => {
            // 拒马在回合开始步生成，而 store 要等本步末尾 syncStoreFromStep 才落账——
            //   旧写法 findUnitByUidLocal 此刻必落空 → 「🐴 拒马阵！」横幅整段被吞，
            //   新拒马无声出现：上一匹消散后老板以为场上没马了，后面冲它/打它全成「对空气」。
            //   横幅文案不依赖单位对象，只按 actorUid（召唤成功才有）放行。
            if (action.actorUid) {
                await eventBus.emit(FX_SIGNALS.BANNER, { text: '🐴 拒马阵！' + (action.taunt || '') });
            }
        }
    },
    // 雄鹰·恢复行动力（modules/318-elite-mingjiao-eagle 报幕 → render/419 翻出）：引擎只写账本 isActed(pick)=false，
    //   UI 判灰是「账本 _acted」或「视图镜像 _renderActed」双路取或——镜像残留仍判灰。此处按 uid 双清。
    [STAGE_ACTION_TYPES.RESTORE_ACTED]: {
        grid: 'sync', log: 'sync', timing: 'afterText',
        store: (c, action) => {
            if (c.store && action.actorUid) {
                c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: action.actorUid, _acted: false, _renderActed: null });
            }
        }
    },
    [STAGE_ACTION_TYPES.DESTROY]: {
        grid: 'sync', log: 'sync', timing: 'afterText',
        // 消散与死亡分家：引擎侧消散的马已从队伍直接移除（core/205 不设 _isDead），此处补双轨——
        //   store 立即摘格子（REMOVE_UNIT + _removedUids 防 syncStoreFromStep 灌回），fx 发「沙化消散」；
        //   被打死路径仍走 ATTACK dead 的死亡管线。
        store: (c, action, pendingDeaths) => {
            if (action.success && action.actorUid) {
                if (c._removedUids) c._removedUids.add(action.actorUid);
                if (c.store) c.store.dispatch({ type: STORE_ACTION_TYPES.REMOVE_UNIT, uid: action.actorUid });
            }
        },
        fx: async (c, action) => {
            if (action.success && action.actorUid) {
                const unit = findUnitByUidLocal(c, action.actorUid);
                if (unit && !GlobalStore.get('fastForwardActive')) {
                    eventBus.emit(FX_SIGNALS.HORSE_DISSOLVE, { unit });
                }
                await eventBus.emit(FX_SIGNALS.BANNER, { text: '🐴 拒马化沙消散' });
            }
        }
    },
    [STAGE_ACTION_TYPES.TRANSFORM]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        store: (c, action, pendingDeaths) => {
            // 张无忌切近战：解除休息态（SPIDER_TRANSFORM 无副作用）
            if (action.actorUid && action.danmaku) {
                c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: action.actorUid, _resting: false });
            }
        },
        fx: (c, action) => {
            // 变身/切形态：张无忌弹幕（zhangSwitch），蛛变无特效
            const unit = findUnitByUidLocal(c, action.actorUid);
            if (action.danmaku && unit && !GlobalStore.get('fastForwardActive')) {
                eventBus.emit(FX_SIGNALS.DANMAKU, { unit, text: action.danmaku });
            }
        }
    },
    [STAGE_ACTION_TYPES.FLY_MODE]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        // fx 必须 await emit（emit 汇聚异步监听器的 Promise）——同步发射即走会让主线不等演出完就继续，
        //   与独立时间线的缩放动画叠出「缩小→变大→顿一下才继续」。
        fx: async (c, action) => {
            const unit = findUnitByUidLocal(c, action.actorUid);
            if (!unit) return;
            // 特效按 originalFactType 区分
            if (action.originalFactType === FLY_MODE_TYPES.BUTTERFLY_ATTACH) {
                const host = findUnitByUidLocal(c, action.hostUid);
                if (host) await eventBus.emit(FX_SIGNALS.BUTTERFLY_FLY_OUT, { sister: unit, host });
            } else if (action.originalFactType === FLY_MODE_TYPES.BUTTERFLY_RETURN) {
                const host = findUnitByUidLocal(c, action.hostUid);
                if (host) await eventBus.emit(FX_SIGNALS.BUTTERFLY_FLY_BACK, { host, sister: unit });
            } else if (action.originalFactType === FLY_MODE_TYPES.SPIDER_FLY) {
                await eventBus.emit(FX_SIGNALS.SPIDER_ASCEND, { unit });
            } else if (action.originalFactType === FLY_MODE_TYPES.SPIDER_RETURN) {
                await eventBus.emit(FX_SIGNALS.SPIDER_DESCEND, { unit });
            }
        },
        // 演出收尾即交棒占位格：起飞/附身写 _renderFlyMode（纯渲染态，fx/603·85 同口径），render/403 紧接着重绘 🦋/🕷️ 占位；
        //   返程/宿亡/无宿/飞免等其余 FLY_MODE 一律清标记，回退 state._flyMode 权威源。fx/607 不再自愈格子样式（状态源唯一）。
        storeAfter: (c, action) => {
            if (!c.store || !action.actorUid) return;
            const flyVal = action.originalFactType === FLY_MODE_TYPES.BUTTERFLY_ATTACH ? 'butterfly'
                : action.originalFactType === FLY_MODE_TYPES.SPIDER_FLY ? 'spider' : null;
            c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: action.actorUid, _renderFlyMode: flyVal });
        }
    },
};
