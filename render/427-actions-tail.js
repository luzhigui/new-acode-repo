// render/427-actions-tail.js — 舞台动作定义分片 TAIL_ACTION_DEFS，从 render/420 拆出
// 预估字节数：约 6.4 KB（约 6500 字节）
// V1.0.2 | 2027-01-02 金刚怒目 cue（KONG_XING_FURY）归入重型 cue，await 播完再放战报行
// V1.0.1 | 2026-12-25 阶段 4.1：移除未使用的 modules/304 直连导入
// V1.0.0 | 2026-12-24 按动作族拆分 STAGE_ACTION_DEFS，420 只做聚合与 holdMs 注入
export const VER = 'render/427-actions-tail.js V1.0.2';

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

export const TAIL_ACTION_DEFS = {
    [STAGE_ACTION_TYPES.DASH]: {
        grid: 'none', log: 'sync', timing: 'beforeText',
        storeAfter: (c, action) => {
            if (!c.store || !action.dash) return;
            const moves = (Array.isArray(action.dash.moves) && action.dash.moves.length > 0)
                ? action.dash.moves
                : [
                    action.dash.fromUid != null ? { uid: action.dash.fromUid, to: action.dash.toPos } : null,
                    action.dash.targetUid != null ? { uid: action.dash.targetUid, to: action.dash.targetToPos } : null
                ].filter(Boolean);
            // ① 演出结束才落位（APPLY_EVENTS 走 reducer 正规通道）
            const events = moves
                .filter(m => m.uid != null && m.to != null && m.to !== undefined)
                .map(m => ({ eventType: UNIT_EVENT_TYPES.POS_CHANGE, uid: m.uid, pos: m.to }));
            if (events.length > 0) c.store.dispatch({ type: STORE_ACTION_TYPES.APPLY_EVENTS, events });
            // ①.5 真伤落账先于显真格：dash.hits 带引擎真值 hpAfter，但 store 要到步末 syncStoreFromStep
            //   才同步。这里先把 hpAfter 写进 store，真格显形时与克隆体同口径（否则清 fly 那一下会先按
            //   上一步旧血画出「满/多」，步末再掉，就是「空→多→少」的最后一跳）。
            //   只写 hp（maxHp 保留原值，render/403 的百分比分母不受影响）；死亡判定交步末统一收口，
            //   这里不提前写 alive=false——否则死前反扑/反击等 if (unit.alive) 分支会被提前掐死。
            for (const h of ((action.dash && action.dash.hits) || [])) {
                if (!h || h.uid == null || h.hpAfter == null) continue;
                const payload = { hp: Math.max(0, h.hpAfter) };
                c.store.dispatch({ type: STORE_ACTION_TYPES.HP_CHANGE, unitUid: h.uid, payload });
            }
            // ② 清 fly：真格在克隆体下面显形（此时已在终位，不会出现位移闪回）
            const ids = moves.length > 0 ? moves.map(m => m.uid) : [action.dash.fromUid, action.dash.targetUid];
            for (const uid of ids) if (uid != null) c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid, _renderFlyMode: null });
            // ③ 交棒顺序（fx/603 口径）：先清 fly 让真格子显出来（在克隆体下面），克隆体随后才淡出——
            //   顺序反了会出现「旧格闪回一帧」
            if (action._dashGhosts && action._dashGhosts.length > 0) {
                import('../fx/616-tangwenliang-dash.js').then(m => m.fadeOutDashGhosts(action._dashGhosts)).catch(() => {});
            }
        },
        fx: async (c, action) => {
            if (isFxSkipped()) return;
            if (!action.dash) return;
            const fx94 = await import('../fx/616-tangwenliang-dash.js');
            // 克隆体引用交给 storeAfter：落定 → storeAfter 清 fly 显格 → 克隆体才淡出
            // 冲刺按弹窗里的「唐文亮·冲刺子弹时间」开关走慢速档（默认开）；关掉走原快版
            action._dashGhosts = await fx94.showTangWenLiangDash(action.dash, { slowMotion: !!GlobalStore.get('fxDashSlow') });
        }
    },
    [STAGE_ACTION_TYPES.HANLISA_BURST]: {
        // 蓄意轰拳爆发（回放/从机补触发通道）：主机单机由 modules/319 引擎直发同一信号，
        //   fx/615 按 seq 去重取先到者——此处只为战报回放/联机从机补上同款演出。
        //   载荷全 uid+数值（可序列化），fx/615 内部自查 DOM。
        grid: 'sync', log: 'sync', timing: 'afterText',
        fx: (c, action) => {
            if (isFxSkipped()) return;
            if (action.hlsBurst) eventBus.emit(FX_SIGNALS.HANLISA_BURST, action.hlsBurst);
        }
    },
    [STAGE_ACTION_TYPES.SKILL_CUE]: {
        // 轻量技能演出（吸星连线 / 现形换脸 / 断锤数字 / 双面观音变装 / 蹦蹦挪位）：
        //   一条 cue 只投一条信号 → 一个演出者；fx 同步发出、不阻塞日志。
        //   快进由 fx/610 订阅侧统一拦（fastForwardActive），这里不再重复判。
        // 2026-11-26 老板口径：炎爆类（炎魔 BLAZE_BURST / 魔化谢逊 DEMON_BURST、DEMON_HEAL）改为
        //   await 播完再放行——否则火球还在飞，下一条攻击/下一回合已经开始，观感「急促」。
        grid: 'none', log: 'sync',
        timing: (action) => (action && action.timing) || 'beforeText',
        fx: async (c, action) => {
            if (isFxSkipped()) return;
            if (!action || !action.cue) return;
            const k = action.cue.kind;
            const heavy = k === SKILL_CUE_KINDS.BLAZE_BURST || k === SKILL_CUE_KINDS.DEMON_BURST
                || k === SKILL_CUE_KINDS.DEMON_HEAL || k === SKILL_CUE_KINDS.ABSORB
                || k === SKILL_CUE_KINDS.KONG_XING_FURY;
            if (!heavy) { eventBus.emit(FX_SIGNALS.SKILL_CUE, action.cue); return; }
            const { showSkillCue } = await import('../fx/619-skill-cues.js');
            await showSkillCue(action.cue);
        }
    }
};
