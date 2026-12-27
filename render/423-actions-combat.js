// render/423-actions-combat.js — 舞台动作定义分片 COMBAT_ACTION_DEFS，从 render/420 拆出
// 预估字节数：约 12.7 KB（12739 字节）
// V1.1.0 | 2026-12-27 修死亡特效剧透：UNIT_DEATH 对应 DEATH 动作按日志行切死亡态
// V1.0.1 | 2026-12-25 阶段 4.1：移除未使用的 modules/304 直连导入
// V1.0.0 | 2026-12-24 按动作族拆分 STAGE_ACTION_DEFS，420 只做聚合与 holdMs 注入
export const VER = 'render/423-actions-combat.js V1.1.0';

import { clock } from '../infra/103-clock.js';
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { markGridShake } from './405-grid-cells.js';
import { isFxSkipped } from '../infra/111-fx-gate.js';
import { getSkillParams } from '../core/201-config-5v5.js';
import { STAGE_ACTION_TYPES, STORE_ACTION_TYPES, UNIT_EVENT_TYPES, ROLE_TYPES, BUFF_EFFECT_TYPES, BUFF_SUBTYPES, FLY_MODE_TYPES, CAMP_TYPES, SKILL_CUE_KINDS, FLASH_TYPES } from '../infra/106-battle-enums.js';
import { playKuLianAttackFx, playMiejuePangFx, playLionInspireFx } from './421-action-character-fx.js';
import { LINK_FX_TEXT, ensureBurnLayer, findUnitByUidLocal } from './422-actions-shared.js';

export const COMBAT_ACTION_DEFS = {
    [STAGE_ACTION_TYPES.ATTACK]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        store: (c, action, pendingDeaths) => {
            // 死亡标记收集后由 playStep 在日志播完统一落地
            if (action.dead && action.targetUid && pendingDeaths) pendingDeaths.push(action.targetUid);
        },
        fx: async (c, action) => {
            const attacker = findUnitByUidLocal(c, action.actorUid);
            const target = findUnitByUidLocal(c, action.targetUid);
            // 苦练蓄力特效（角色专属演出见 render/421）
            if (action.isKuLianAttack && attacker) await playKuLianAttackFx(c, attacker);
            // 飞撞/箭矢/台词弹幕（统一由 fx/609 的 _triggerFX 消费）
            // 被动出手徽章：反击/跟随/随动/联动/追击出手前头顶飘字，一眼区分普攻。
            //   联动类先飘再等 1400ms（等待期正好展示）；追击等非联动类让开灭绝计数飘字 300ms 再飘
            if (attacker && action.linkReason && LINK_FX_TEXT[action.linkReason]) {
                const badge = { unit: attacker, text: LINK_FX_TEXT[action.linkReason] };
                if (action.isLinkAttack) eventBus.emit(FX_SIGNALS.SKILL_FLOAT, badge);
                else clock.wait(300).then(() => eventBus.emit(FX_SIGNALS.SKILL_FLOAT, badge));
            }
            // 联动攻击必须等主攻动画播完再起手（emit 同步不发 Promise，需显式等待）
            if (action.isLinkAttack && attacker && target && action.attackerRole) {
                await clock.wait(1400);
            }
            playMiejuePangFx(c, action, attacker);
            // 如果是唐文亮冲刺后的那一下，已经有终结一拳特效了，不再播系统默认的飞撞/射箭；
            //   但这一击把目标打死时必须放出来（2026-11-11 老板实机：拒马被冲刺后无声暴毙，
            //   观感成「冲刺直接打死拒马 + 对着空气再冲」）——补刀致死一击要让人看得见
            if (attacker && target && action.attackerRole && (!action.isDashStrikeFx || action.dead)) {
                eventBus.emit(FX_SIGNALS.TRIGGER, {
                    fxSnapshot: action.fx,
                    unitA: attacker,
                    unitD: target,
                    isDead: action.dead,
                    isDodge: false,
                    isMiss: false,
                    isBlock: false,
                    dmg: action.dmg,
                    waveTaunt: action.waveTaunt || null,
                    waveUnitUid: action.waveUnitUid || null,
                    waveUnit: action.waveUnit || null,
                    attackerRole: action.attackerRole,
                    markBurst: action.markBurst === true
                });
            }
            playLionInspireFx(c, action, attacker);
        }
    },
    [STAGE_ACTION_TYPES.REBOUND]: {
        grid: 'none', log: 'sync', timing: 'afterText',
        fx: async (c, action) => {
            // 反伤：只飘字，不触发飞撞/箭矢/音效；严阵以待带横幅（fortifyRebound）
            if (action.bannerText && !GlobalStore.get('fastForwardActive')) {
                await eventBus.emit(FX_SIGNALS.BANNER, { text: action.bannerText });
            }
            const target = findUnitByUidLocal(c, action.targetUid);
            if (target && action.dmg && !GlobalStore.get('fastForwardActive')) {
                eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: target, dmg: action.dmg });
            }
        }
    },
    [STAGE_ACTION_TYPES.HEAL]: {
        grid: 'sync', log: 'sync',
        timing: (action) => (action && action.timing === 'afterText') ? 'afterText' : 'anchor',
        // 带引擎真值 hpAfter 的回血当场落 store：血条随这一行立即刷新。
        //   否则（如生生不息在 PASS 单位回合触发）这笔回血与下一个出手单位同处一个 step，
        //   只能等步末 syncStoreFromStep 才显形 —— 老板实机：队友回血要等队友攻击才刷。
        store: (c, action) => {
            if (!c.store || action.hpAfter == null || action.targetUid == null) return;
            const payload = { hp: Math.max(0, action.hpAfter) };
            c.store.dispatch({ type: STORE_ACTION_TYPES.HP_CHANGE, unitUid: action.targetUid, payload });
        },
        fx: (c, action) => {
            const healUnit = findUnitByUidLocal(c, action.targetUid);
            if (!healUnit) return;
            // 自带技能飘字（以武会友 🐉）：格子只飘技能 logo，不飘回血数字——
            //   这类 fact 是「回血+攻防上限」的成长，用回血飘字会让玩家以为只是回血（2026-12-14 老板口径）
            if (action.floatText) {
                eventBus.emit(FX_SIGNALS.SKILL_FLOAT, { unit: healUnit, text: action.floatText });
                return;
            }
            if (action.amount) {
                eventBus.emit(FX_SIGNALS.HEAL_FLOAT, { unit: healUnit, amount: action.amount });
            }
        }
    },
    [STAGE_ACTION_TYPES.DEATH]: {
        grid: 'sync', log: 'sync', timing: 'afterText',
        store: (c, action) => {
            // 只处理 UNIT_DEATH 事实的按行死亡；XIN_HUN_DEATH 等预判事实仍走各自/步末原链路，
            //   避免替死/免疫回退时把未真正死亡的格子提前切成尸体。
            if (!c.store || action.sourceFact !== 'unitDeath' || action.targetUid == null || action.dead === false) return;
            const unit = c.store.getState().units.find(u => u.uid === action.targetUid);
            if (!unit) return;
            // 死亡按 UNIT_DEATH 日志行精准落账：血量、alive、_isDead、死亡红叉同一帧切换，
            //   不再等步末 syncStoreFromStep 整包同步（提前/滞后都会造成剧透或延迟）。
            c.store.dispatch({
                type: STORE_ACTION_TYPES.HP_CHANGE,
                unitUid: unit.uid,
                payload: { hp: 0, alive: false, _isDead: true }
            });
            c.store.dispatch({ type: STORE_ACTION_TYPES.SET_FLASH, uid: unit.uid, flash: FLASH_TYPES.DEAD });
            c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: unit.uid, _isDead: true });
        }
    },
    [STAGE_ACTION_TYPES.DODGE]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        store: (c, action, pendingDeaths) => {
            // 闪避反击后攻击者进入眩晕态并清除 flash；开着子弹时间时结束后才显示 😵
            if (action.actorUid) {
                c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: action.actorUid, _acted: true });
                c.store.dispatch({ type: STORE_ACTION_TYPES.CLEAR_UNIT_FLASH, uid: action.actorUid });
                // 「闪避反击·子弹时间」关着 → 无子弹时间，立即显示眩晕（控制免疫单位不置灰）
                if (!GlobalStore.get('fxDodgeBullet') && action.stunned !== false) {
                    c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: action.actorUid, _stunned: true });
                }
            }
            if (action.dead && action.actorUid && pendingDeaths) pendingDeaths.push(action.actorUid);
        },
        fx: async (c, action) => {
            const attacker = findUnitByUidLocal(c, action.actorUid);
            const dodger = findUnitByUidLocal(c, action.targetUid);
            // 苦练蓄力特效（角色专属演出见 render/421）
            if (action.isKuLianAttack && attacker) await playKuLianAttackFx(c, attacker);
            // 被动出手徽章：反击/跟随被闪避也认得出（锚在攻击者头顶）
            if (attacker && action.linkReason) {
                const t = LINK_FX_TEXT[action.linkReason];
                if (t) clock.wait(300).then(() => eventBus.emit(FX_SIGNALS.SKILL_FLOAT, { unit: attacker, text: t }));
            }
            // 简单模式：等冲撞演出（飞 700 + 回弹 900 = 1600ms）撤走克隆体后再发掉血飘字，
            //   否则被 z-index 99999 的克隆体压在攻击者格内看不见。华丽模式维持原帧。
            const emitReboundFloat = () => {
                if (attacker && action.reboundDmg && !GlobalStore.get('fastForwardActive')) {
                    eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: attacker, dmg: action.reboundDmg });
                }
            };
            if (GlobalStore.get('fxDodgeBullet')) emitReboundFloat();
            // 开「闪避反击·子弹时间」→ 子弹时间；关着 → 气泡 + 冲撞
            if (GlobalStore.get('fxDodgeBullet') && attacker && dodger) {
                // 冻结数据：在等 2.5 秒横幅之前，把当前人的信息和位置死锁，防止黑幕亮起时引擎已推进到下一组
                const snapA = attacker.clone ? attacker.clone() : { ...attacker, state: { ...attacker.state } };
                const snapD = dodger.clone ? dodger.clone() : { ...dodger, state: { ...dodger.state } };

                await eventBus.emit(FX_SIGNALS.CRITICAL_BANNER, { text: '✨闪避反击✨' });
                // 必须直接 await，不能走 eventBus（emit 同步不等待 Promise），否则动画并行战斗推进会踩踏
                const { showDodgeBulletTime } = await import('../fx/606-fx-dodge-bullet.js');
                await showDodgeBulletTime(snapA, snapD, action.reboundDmg || 0);
            } else if (attacker) {
                eventBus.emit(FX_SIGNALS.DODGE_BUBBLE, { unit: attacker, text: '闪避！' });
                // 简单模式闪避反击：补发 TRIGGER 给 fx/609 —— 远程与近战同款「冲过去被挡回」，
                //   不再按攻击者职业分派（原先远程会演成"箭射偏"，读作未命中，不是闪避）。
                if (dodger) {
                    eventBus.emit(FX_SIGNALS.TRIGGER, {
                        fxSnapshot: action.fx || null,
                        unitA: attacker,
                        unitD: dodger,
                        isDead: false,
                        isDodge: true,
                        isMiss: false,
                        isBlock: false,
                        dmg: action.reboundDmg || 0,
                        waveTaunt: null,
                        waveUnitUid: null,
                        waveUnit: null,
                        attackerRole: attacker.role
                    });
                }
                // 简单模式：等冲撞演出（飞 700 + 回弹 900 = 1600ms）撤走克隆体后再发掉血飘字，
                //   否则被 z-index 99999 的克隆体压在攻击者格内看不见
                clock.wait(1600).then(emitReboundFloat);
            }
            // 韦一笑闪避反击吸血：补吸血弹幕。华丽模式的子弹时间飘字会被黑幕盖住，所以放在整段演出之后发
            //   飘字用实落血量（满血 0 不飘），与战报「吸血+N」同源
            const weiHealShown = action.weiHeal ? (typeof action.weiHeal.healActual === 'number' ? action.weiHeal.healActual : action.weiHeal.heal) : 0;
            if (dodger && weiHealShown > 0) {
                eventBus.emit(FX_SIGNALS.HEAL_FLOAT, { unit: dodger, amount: weiHealShown });
            }
        }
    },
};
