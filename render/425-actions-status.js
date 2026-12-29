// render/425-actions-status.js — 舞台动作定义分片 STATUS_ACTION_DEFS，从 render/420 拆出
// 预估字节数：约 14.8 KB（约 15100 字节）
// V1.0.2 | 2026-12-29 IMMUNE 破护罩 store 同步改从 _effects 移除 kongJianShield
// V1.0.1 | 2026-12-25 阶段 4.1：音效播放改经 infra/117 表现层音频端口，不再直连 modules/304
// V1.0.0 | 2026-12-24 按动作族拆分 STAGE_ACTION_DEFS，420 只做聚合与 holdMs 注入
export const VER = 'render/425-actions-status.js V1.0.2';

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
import { isHorseUnit } from '../core/232-unit-kind.js';

export const STATUS_ACTION_DEFS = {
    [STAGE_ACTION_TYPES.ROUND_START]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        store: (c, action, pendingDeaths) => {
            c.store.getState().units.forEach(u => {
                // 镜像同清：_renderActed 由 fx 动画起跳写 true（立即变灰），其余收尾只写 true 不清 null，
                //   仅扑空/子弹时间两路会写 null → 镜像跨回合残留，render/403 判灰双路取或把未行动单位判成已行动（非绿）。
                //   回合开始=人人未行动，随账本一并归零。
                if (u.alive) c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: u.uid, _acted: false, _renderActed: null });
            });
        }
    },
    [STAGE_ACTION_TYPES.ROUND_END]: { grid: 'sync', log: 'sync', timing: 'afterText' },
    [STAGE_ACTION_TYPES.REST]: { grid: 'sync', log: 'sync', timing: 'beforeText' },
    [STAGE_ACTION_TYPES.DOT]: {
        grid: 'sync', log: 'sync', timing: 'anchor',
        store: (c, action, pendingDeaths) => {
            if (action.dead && action.targetUid && pendingDeaths) pendingDeaths.push(action.targetUid);
        },
        fx: (c, action) => {
            const target = findUnitByUidLocal(c, action.targetUid);
            if (target && action.dmg && !GlobalStore.get('fastForwardActive')) {
                eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: target, dmg: action.dmg });
            }
        }
    },
    [STAGE_ACTION_TYPES.EXECUTE]: {
        grid: 'sync', log: 'sync', timing: 'afterText',
        store: (c, action, pendingDeaths) => {
            if (action.dead && action.targetUid && pendingDeaths) pendingDeaths.push(action.targetUid);
        },
        fx: (c, action) => {
            const target = findUnitByUidLocal(c, action.targetUid);
            if (target && action.dmg && !GlobalStore.get('fastForwardActive')) {
                eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: target, dmg: action.dmg });
            }
        }
    },
    [STAGE_ACTION_TYPES.MISS]: {
        grid: 'none', log: 'sync', timing: 'beforeText',
        fx: async (c, action) => {
            const attacker = findUnitByUidLocal(c, action.actorUid);
            const target = findUnitByUidLocal(c, action.targetUid);
            // 苦练蓄力特效：打空也算出手（角色专属演出见 render/421）
            if (action.isKuLianAttack && attacker) await playKuLianAttackFx(c, attacker);
            // 被动出手徽章：反击/跟随打空也认得出（锚在攻击者头顶）
            if (attacker && action.linkReason) {
                const t = LINK_FX_TEXT[action.linkReason];
                if (t) clock.wait(300).then(() => eventBus.emit(FX_SIGNALS.SKILL_FLOAT, { unit: attacker, text: t }));
            }
            if (attacker && !GlobalStore.get('fastForwardActive')) {
                // 近战/飞行 → 飞撞（撞到一半弹气泡）；远程 → 射偏箭（箭飞到一半偏出去）。
                // 两者都由 88 的 _triggerFX 按 attackerRole 分派，此处只需把信号发出去。
                if (target) {
                    // await：近战飞撞播完再推下一组，避免动画没完、下一组已开始
                    // （远程的 showRangedArrow 不返回 Promise，await 对它等于立即通过）
                    await eventBus.emit(FX_SIGNALS.TRIGGER, {
                        fxSnapshot: action.fx || null,
                        unitA: attacker,
                        unitD: target,
                        isDead: false,
                        isDodge: false,
                        isMiss: true,
                        isBlock: false,
                        dmg: 0,
                        waveTaunt: null,
                        waveUnitUid: null,
                        waveUnit: null,
                        attackerRole: attacker.role
                    });
                } else {
                    eventBus.emit(FX_SIGNALS.DODGE_BUBBLE, { unit: attacker, text: '未命中' });
                }
            }
        }
    },
    [STAGE_ACTION_TYPES.IMMUNE]: {
        grid: 'none', log: 'sync',
        // 函数式：动作自带 timing 优先（溅射破罩要 afterText，跟箭雨同步）；不带的维持 beforeText 原行为
        timing: (action) => (action && action.timing) || 'beforeText',
        // 金刚不坏护罩消费：store 里 kongJianShield 效果实例必须当帧清掉（正规攻击免疫、溅射破罩两路统一覆盖）。
        store: (c, action) => {
            if (!c.store || !action || action.targetUid == null) return;
            if (!action.reason || action.reason.indexOf('金刚不坏') < 0) return;
            const st = typeof c.store.getState === 'function' ? c.store.getState() : null;
            const tu = st && st.units ? st.units.find(u => u && u.uid === action.targetUid) : null;
            const nextEffects = ((tu && tu.state && Array.isArray(tu.state._effects)) ? tu.state._effects : []).filter(e => e && e.kind !== 'kongJianShield');
            c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: action.targetUid, _effects: nextEffects });
        },
        fx: async (c, action) => {
            if (isFxSkipped()) return;
            const target = findUnitByUidLocal(c, action.targetUid);
            const attacker = findUnitByUidLocal(c, action.actorUid);
            // 飞天免疫（小昭·妹）：飞天在结算前（BEFORE_DAMAGE_APPLY）就写入，本击于是产出 IMMUNE
            //   而不是 ATTACK；此前这里只认「金刚不坏」，飞天免疫直接空返回 → 攻击者的飞撞/飞剑
            //   整段没演，只剩战报行蓝光，读作「攻击演出被掐断」。
            //   老板 2026-11 定调时序：冲击/剑气接近 → 接触帧 → 妹妹起飞。此处只把进攻段演到接触帧，
            //   随后紧接着的 FLY_MODE（SPIDER_FLY）才开始升天；伤害与飞天判定一律不动。
            if (action.flyData && attacker && target) {
                const [crash, arrows] = await Promise.all([
                    import('../fx/603-fx-crash-5v5-test.js'),
                    import('../fx/602-fx-arrows-5v5-test.js')
                ]);
                const isRanged = attacker.role === ROLE_TYPES.RANGED
                    || attacker.role === ROLE_TYPES.JAVELIN
                    || attacker.role === ROLE_TYPES.BUTTERFLY;
                const onContact = () => playSfx(attacker.role);
                if (isRanged) await arrows.showRangedArrow(attacker, target, false, onContact);
                else await crash.showMeleeCrash(attacker, target, onContact);
                return;
            }
            // 金刚不坏：飞撞照常，撞上瞬间罩子碎裂（不飘伤害、不闪红——免疫分支本就走不到受击特效）
            if (action.reason && action.reason.indexOf('金刚不坏') >= 0) {
                if (!target) return;
                // 真机实锤（2026-10-23 手机端）：首次 await import 在慢网络下阻塞播放主循环——「卡一下才继续」。
                //   所以这里一律不 await：双模块并行加载，加载完再播；首载期间碎裂晚一拍可接受，卡场不可接受
                if (action.splashBreak) {
                    // 溅射破罩：箭雨演出已由 fx/602 播完（同组 afterText），只补碎裂不叠飞撞
                    import('../fx/617-immune-shield-break.js').then((m) => {
                        // 音效：溅射破罩也放攻击者职业音效——此前整个免疫分支完全静音，读起来像卡帧
                        const atk = findUnitByUidLocal(c, action.actorUid);
                        if (atk) playSfx(atk.role);
                        m.showImmuneShieldBreak(target);
                        markGridShake(target.uid, 160);
                    }).catch(() => {});
                    return;
                }
                if (!attacker) return;
                Promise.all([
                    import('../fx/603-fx-crash-5v5-test.js'),
                    import('../fx/602-fx-arrows-5v5-test.js'),
                    import('../fx/617-immune-shield-break.js')
                ]).then(([crash, arrows, shield]) => {
                    const onHit = () => {
                        // 音效：撞上罩子碎裂那一刻放攻击者职业音效（近战碰撞声/箭矢声）。
                        //   此前 IMMUNE 分支只播动画不发声——金刚不坏挡下攻击时全程静音。
                        playSfx(attacker.role);
                        shield.showImmuneShieldBreak(target);
                        markGridShake(target.uid, 160);
                    };
                    // 区分远程投射物（射箭/标枪/蝴蝶）与近战（飞撞）
                    if (attacker.role === ROLE_TYPES.RANGED || attacker.role === ROLE_TYPES.JAVELIN || attacker.role === ROLE_TYPES.BUTTERFLY) {
                        arrows.showRangedArrow(attacker, target, false, onHit);
                    } else {
                        crash.showMeleeCrash(attacker, target, onHit);
                    }
                }).catch(() => {});
                return;
            }
            // 其他免疫（庄铮断锤等）：只演接触帧飞撞/飞箭，不碎裂——攻击者确实「撞上了」，只是没穿透。
            //   此前 reason 不匹配金刚不坏也不带 flyData 时整段空返回，观感像「攻击被掐断」。
            if (attacker && target) {
                Promise.all([
                    import('../fx/603-fx-crash-5v5-test.js'),
                    import('../fx/602-fx-arrows-5v5-test.js')
                ]).then(([crash, arrows]) => {
                    const onContact = () => playSfx(attacker.role);
                    const isRanged = attacker.role === ROLE_TYPES.RANGED
                        || attacker.role === ROLE_TYPES.JAVELIN
                        || attacker.role === ROLE_TYPES.BUTTERFLY;
                    if (isRanged) arrows.showRangedArrow(attacker, target, false, onContact);
                    else crash.showMeleeCrash(attacker, target, onContact);
                }).catch(() => {});
            }
            // 飞天（flyData）走 core/209 原有分支：文本由 render/407 的 SPIDER_FLY 渲染，特效由飞行态 stageAction 负责
        }
    },
    [STAGE_ACTION_TYPES.STAT_CHANGE]: {
        grid: 'sync', log: 'sync',
        // 函数式：action 可自带 timing 覆盖（破防=beforeText，赶在箭矢/💥 前）；不带的维持 afterText 原行为
        timing: (action) => (action && action.timing) || 'afterText',
        // 生生不息攻防二选一加成飘字：atk=橙⚔左上、def=钢蓝🛡右上
        fx: (c, action) => {
            if (isFxSkipped()) return;
            const unit = findUnitByUidLocal(c, action.targetUid);
            if (!unit || !action.gain) return;
            if (action.statKind === 'atk') eventBus.emit(FX_SIGNALS.ATK_BUFF_FLOAT, { unit, gain: action.gain });
            else if (action.statKind === 'def') eventBus.emit(FX_SIGNALS.DEF_BUFF_FLOAT, { unit, gain: action.gain });
        }
    },
    [STAGE_ACTION_TYPES.BANNER]: {
        grid: 'none', log: 'sync',
        timing: (action) => (action && action.timing) || 'beforeText',
        fx: async (c, action) => {
            // 阻塞横幅：等待横幅播放完成，日志和动画按序推进
            //   warReport：战报条样式（暗底金边 + 数值副标题 + 2.4s），众志成城九人满员专用
            if (action.text && !GlobalStore.get('fastForwardActive')) {
                const { showBuffBanner } = await import('../fx/608-fx-manager.js');
                await showBuffBanner(action.text, action.warReport ? { warReport: true, subtitle: action.subtitle } : undefined);
            }
            // 全队金光：众志成城九人满员彩蛋专用（goldGlow 标记）。
            //   2026-11-19 改涟漪式：按站位每 70ms 点亮一人（复用 fx/613 的 glowPulse，unit 传 null = 只套金圈），
            //   扫完后全体齐闪收尾——「九人满员」的规模感来自全队逐个变金，而不是那行字。
            if (action.goldGlow && c.store) {
                const units = c.store.getState().units.filter(u => u.alive && !isHorseUnit(u)).sort((a, b) => (a.pos || 0) - (b.pos || 0));
                if (units.length > 0) {
                    const { showLionRoar } = await import('../fx/613-fx-lion-roar.js');
                    units.forEach((u, i) => { clock.wait(i * 70).then(() => showLionRoar(null, [u])); });
                    clock.wait(units.length * 70).then(() => showLionRoar(null, units));
                }
            }
        }
    },
    [STAGE_ACTION_TYPES.EMPTY_TARGET]: { grid: 'none', log: 'sync', timing: 'beforeText' },
    [STAGE_ACTION_TYPES.STUN]: { grid: 'sync', log: 'sync', timing: 'beforeText' },
    [STAGE_ACTION_TYPES.SPLASH]: {
        grid: 'sync', log: 'sync', timing: 'afterText',
        fx: (c, action) => {
            if (action.splashUids && action.splashDmg && !GlobalStore.get('fastForwardActive')) {
                action.splashUids.forEach(uid => {
                    const t = findUnitByUidLocal(c, uid);
                    if (t) eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: t, dmg: action.splashDmg });
                });
            }
        }
    },
    [STAGE_ACTION_TYPES.DAMAGE_FLOAT]: {
        // 纯掉血飘字：用于「伤害已由裁定器实扣、但没有自己的攻击演出动作」的场景（流星赶月 40% 加深）。
        // grid/log 都不碰——战报文本由原 fact 渲染行负责，这里只在头顶补一个 💥-N。
        grid: 'none', log: 'sync', timing: 'afterText',
        fx: (c, action) => {
            if (isFxSkipped()) return;
            const unit = findUnitByUidLocal(c, action.targetUid);
            if (unit && action.dmg > 0) eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit, dmg: action.dmg });
        }
    },
    [STAGE_ACTION_TYPES.SPIDER_STRIKE]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        store: (c, action, pendingDeaths) => {
            if (action.dead && action.targetUid && pendingDeaths) pendingDeaths.push(action.targetUid);
        },
        fx: async (c, action) => {
            const spiderUnit = findUnitByUidLocal(c, action.actorUid);
            const strikeTarget = findUnitByUidLocal(c, action.targetUid);
            if (spiderUnit && strikeTarget) {
                await eventBus.emit(FX_SIGNALS.SPIDER_STRIKE, { spiderUnit, strikeTarget });
            }
            // 掉血数字（2026-11-10 老板报"蛛袭没有掉血提示"）：蜘蛛特效后补 DAMAGE_FLOAT，与上方直伤族同款口径
            if (strikeTarget && action.dmg > 0) eventBus.emit(FX_SIGNALS.DAMAGE_FLOAT, { unit: strikeTarget, dmg: action.dmg });
        }
    },
};
