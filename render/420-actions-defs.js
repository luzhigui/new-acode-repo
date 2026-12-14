// render/420-actions-defs.js — 舞台动作演出定义（演出域）
//
// 加新 stageAction：在本文件 STAGE_ACTION_DEFS 加一条（键=STAGE_ACTION_TYPES.xxx），
// 并在 infra/56 的 STAGE_ACTION_TYPES 登记。
// V1.7.20（2026-12-05）：新增 XIE_XUN_BETRAY（谢逊反噬：狮影扑击 + 爪痕 + 红闪 + 震屏，约 1.6s）。
import { clock } from '../infra/103-clock.js';
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { GlobalStore } from '../infra/104-global-store.js';
// markGridShake 从它的真身模块直取（不走 32-grid-render 全链，避开 37/90 依赖链——任务书坑1的稳妥解）
import { markGridShake } from './405-grid-cells.js';
import { isFxSkipped } from '../infra/111-fx-gate.js';
import { getSkillParams } from '../core/201-config-5v5-test.js';
import { AudioManager } from '../modules/304-audio-manager.js';
import { STAGE_ACTION_TYPES, STORE_ACTION_TYPES, UNIT_EVENT_TYPES, ROLE_TYPES, BUFF_EFFECT_TYPES, BUFF_SUBTYPES, FLY_MODE_TYPES, CAMP_TYPES, SKILL_CUE_KINDS } from '../infra/106-battle-enums.js';
// V1.7.21（2026-12-08）：宋青书舔狗形态：周芷若登场自动转换 + 性奋反转/命中+3攻/护主反击
export const VER = 'render/420-actions-defs.js V1.7.22';

// 被动出手徽章文案（ATTACK/MISS/DODGE 三处出手帧共用）。reason 由 core/10 runExtraAttackRequests
//   写进 state._linkReason → core/12 attack fact → render/38 透传 → 此处按 reason 出头顶飘字。
const LINK_FX_TEXT = {
    counterAttack: '⚔️反击！', followAttack: '👣跟随', lionFollow: '🦁随动',
    xuanmingLink: '☯️联动', liangYiLink: '☯️两仪', lickerCounter: '🐶护主！', chaseAttack: '⚡追击',
    doubleStrike: '⚡连击！', brotherLastStrike: '⚡连击！', bloodthirst: '🗡️嗜血！', xiaoZhaoDoubleMiss: '🕷️双击！'
};

// 业火浮层：挂在 #battlefield 上的绝对定位层，格子每帧重绘（resetCell 清 className）也碰不到它
let _burnToken = 0;
function ensureBurnLayer() {
    const bf = document.getElementById('battlefield');
    if (!bf) return null;
    for (const el of bf.children) {
        if (el.classList && el.classList.contains('burn-layer')) return el;
    }
    const layer = document.createElement('div');
    layer.className = 'burn-layer';
    bf.appendChild(layer);
    return layer;
}

// 先查 store 权威单位，再回退 UI 快照
function findUnitByUidLocal(c, uid) {
    if (!uid) return null;
    if (c && c.store) {
        const su = c.store.getState().units.find(u => u.uid === uid);
        if (su) return su;
    }
    const ui = (c && c.UI) || {};
    const all = (ui.allyTeam || []).concat(ui.enemyTeam || []);
    return all.find(u => u.uid === uid) || null;
}

// 舞台动作唯一调度表；新增 stageAction 只需在此登记 + 31 翻译器产出
export const STAGE_ACTION_DEFS = {
    [STAGE_ACTION_TYPES.ATTACK]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        store: (c, action, pendingDeaths) => {
            // 死亡标记收集后由 playStep 在日志播完统一落地
            if (action.dead && action.targetUid && pendingDeaths) pendingDeaths.push(action.targetUid);
        },
        fx: async (c, action) => {
            const attacker = findUnitByUidLocal(c, action.actorUid);
            const target = findUnitByUidLocal(c, action.targetUid);
            // 苦练蓄力特效
            if (action.isKuLianAttack && attacker) {
                const team = c.store.getState().units.filter(u => u.camp === attacker.camp);
                eventBus.emit(FX_SIGNALS.KULIAN, { unit: attacker, team });
                await clock.wait(1200);
            }
            // 飞撞/箭矢/台词弹幕（统一由 fx/88 的 _triggerFX 消费）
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
            // 灭绝师太出手计数（壹/貳/參）：锚在她真正出手的这一帧之前（生成步 emit 会抢在画面前）。
            if (attacker && action.miejueCountText) {
                eventBus.emit(FX_SIGNALS.MIEJUE_COUNT, { unit: attacker, text: action.miejueCountText });
            }
            // 胖远桥·正义国字脸：朝对手张开的扇形金锥 + 「你过来啊！～」气泡 + 全体被嘲讽者红闪😤，
            //   锚在出手帧（标记由 modules/26 写进本击 fact，生成步不发，否则特效会抢在画面前）
            if (attacker && action.pangTaunt && !GlobalStore.get('fastForwardActive')) {
                const foes = (c.store ? c.store.getState().units : [])
                    .filter(u => u.camp !== attacker.camp && u.alive && !u.isHorse);
                eventBus.emit(FX_SIGNALS.PANG_TAUNT, { unit: attacker, foes });
            }
            // 胖远桥·年轻气盛（打歪）：出手前上半身侧倾甩歪 + 😵
            if (attacker && action.pangClumsy && !GlobalStore.get('fastForwardActive')) {
                eventBus.emit(FX_SIGNALS.PANG_CLUMSY, { unit: attacker });
            }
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
            // 雄狮振奋：狮吼 + 全体「+2 攻」飘字，锚在雄狮真正出手的这一帧（随动出手同样是雄狮命中，照发）。
            //   生成步 emit 会抢在画面前（随动出手演出被延后 1400ms、苦练 1200ms）。
            if (attacker && attacker.isLionMale && action.dmg > 0 && !GlobalStore.get('fastForwardActive')) {
                const team = (c.store ? c.store.getState().units : []).filter(u => u.camp === attacker.camp && u.alive);
                eventBus.emit(FX_SIGNALS.LION_ROAR, { unit: attacker, team });
                const gain = getSkillParams('金毛狮王谢逊', 'lionInspire')?.atkPerHit ?? 0;
                if (gain > 0) {
                    // 逐个错帧冒出「+N」，形成一层自雄狮向外扩散的涟漪
                    team.forEach((m, i) => clock.wait(i * 90).then(() => eventBus.emit(FX_SIGNALS.ATK_BUFF_FLOAT, { unit: m, gain })));
                }
            }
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
    [STAGE_ACTION_TYPES.DEATH]: { grid: 'sync', log: 'sync', timing: 'afterText' },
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
            // 苦练蓄力特效：被闪避（含闪避反击）同样算宋青书本回合出手（DODGE fact 带 isKuLianAttack）
            if (action.isKuLianAttack && attacker) {
                const team = c.store.getState().units.filter(u => u.camp === attacker.camp);
                eventBus.emit(FX_SIGNALS.KULIAN, { unit: attacker, team });
                await clock.wait(1200);
            }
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
                // 简单模式闪避反击：补发 TRIGGER 给 fx/88 —— 远程与近战同款「冲过去被挡回」，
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
    [STAGE_ACTION_TYPES.POS_SWAP]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        // 位置由 fx/83 动画落定后自 dispatch POS_CHANGE（store 先改位置 = 格子瞬移后才播动画，特效纯属重播）。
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
    // 雄鹰·恢复行动力（modules/27elite-mingjiao-eagle 报幕 → render/38 翻出）：引擎只写账本 pick.state._acted=false，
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
        // 消散与死亡分家：引擎侧消散的马已从队伍直接移除（core/05 不设 _isDead），此处补双轨——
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
        // 演出收尾即交棒占位格：起飞/附身写 _renderFlyMode（纯渲染态，fx/82·85 同口径），render/32 紧接着重绘 🦋/🕷️ 占位；
        //   返程/宿亡/无宿/飞免等其余 FLY_MODE 一律清标记，回退 state._flyMode 权威源。fx/86 不再自愈格子样式（状态源唯一）。
        storeAfter: (c, action) => {
            if (!c.store || !action.actorUid) return;
            const flyVal = action.originalFactType === FLY_MODE_TYPES.BUTTERFLY_ATTACH ? 'butterfly'
                : action.originalFactType === FLY_MODE_TYPES.SPIDER_FLY ? 'spider' : null;
            c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: action.actorUid, _renderFlyMode: flyVal });
        }
    },
    [STAGE_ACTION_TYPES.ROUND_START]: {
        grid: 'sync', log: 'sync', timing: 'beforeText',
        store: (c, action, pendingDeaths) => {
            c.store.getState().units.forEach(u => {
                // 镜像同清：_renderActed 由 fx 动画起跳写 true（立即变灰），其余收尾只写 true 不清 null，
                //   仅扑空/子弹时间两路会写 null → 镜像跨回合残留，render/32 判灰双路取或把未行动单位判成已行动（非绿）。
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
            // 苦练蓄力特效：打空也算宋青书本回合出手（MISS fact 带 isKuLianAttack），💪 不能因命中判定 skipped 而整段消失；
            //   节奏与 ATTACK 一致（先蓄力 1200ms 再演出）
            if (action.isKuLianAttack && attacker) {
                const team = c.store.getState().units.filter(u => u.camp === attacker.camp);
                eventBus.emit(FX_SIGNALS.KULIAN, { unit: attacker, team });
                await clock.wait(1200);
            }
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
        // 金刚不坏护罩消费：store 里的 _immuneShield 必须当帧清掉。
        //   引擎侧已置 null，但 HP_CHANGE / SKILL_ANNOUNCE 都不带这个字段，
        //   碎裂动画结束后任何一次 renderGrid 都会按 store 旧值把 🔔 挂回来——
        //   「有时残留有时不残留」就是这段窗口内有没有重绘决定的。
        //   正规攻击免疫、溅射破罩两条路最终都翻译成 IMMUNE 且 reason 含「金刚不坏」，这里一处覆盖两路。
        store: (c, action) => {
            if (!c.store || !action || action.targetUid == null) return;
            if (!action.reason || action.reason.indexOf('金刚不坏') < 0) return;
            c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: action.targetUid, _immuneShield: null });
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
                const onContact = () => AudioManager.playSfx(attacker.role);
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
                    // 溅射破罩：箭雨演出已由 fx/81 播完（同组 afterText），只补碎裂不叠飞撞
                    import('../fx/617-immune-shield-break.js').then((m) => {
                        // 音效：溅射破罩也放攻击者职业音效——此前整个免疫分支完全静音，读起来像卡帧
                        const atk = findUnitByUidLocal(c, action.actorUid);
                        if (atk) AudioManager.playSfx(atk.role);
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
                        AudioManager.playSfx(attacker.role);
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
                    const onContact = () => AudioManager.playSfx(attacker.role);
                    const isRanged = attacker.role === ROLE_TYPES.RANGED
                        || attacker.role === ROLE_TYPES.JAVELIN
                        || attacker.role === ROLE_TYPES.BUTTERFLY;
                    if (isRanged) arrows.showRangedArrow(attacker, target, false, onContact);
                    else crash.showMeleeCrash(attacker, target, onContact);
                }).catch(() => {});
            }
            // 飞天（flyData）走 core/10 原有分支：文本由 render/34 的 SPIDER_FLY 渲染，特效由飞行态 stageAction 负责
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
                const units = c.store.getState().units.filter(u => u.alive && !u.isHorse).sort((a, b) => (a.pos || 0) - (b.pos || 0));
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
                            // 乘风溅射掉血飘字：伤害 core/16 SPLASH 已实扣，与流星同口径；乘风不延时，同帧飘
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
                            clock.wait(i * 100).then(() => AudioManager.playSfx(attacker.role || ROLE_TYPES.RANGED, { playbackRate: rate }));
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
                const song = c.store ? c.store.getState().units.find(u => u.isSongQingshu) : null;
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
        //   fx/89 复用「灭绝计数」的任意文本头顶上飘通道（showMiejueCountFloat），不另造字形。
        //   timing 允许动作自报：女装「不忍下手」要抢在攻击文本之前飘（默认仍是文本后）。
        grid: 'none', log: 'sync', timing: (action) => (action && action.timing) || 'afterText',
        fx: (c, action) => {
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
                if (action.text) eventBus.emit(FX_SIGNALS.SKILL_FLOAT, { unit, text: action.text });
            }
        }
    },
    // 唐文亮冲刺：引擎侧位置已由 doDash 经 moveUnitPosition 落定（POS_CHANGE/STATE_CHANGE 走 core/13 既有链），
    //   演出层只在 storeAfter 把终位同步进 store + 清 fly 交棒。
    //   演出顺序（老板口径 2026-11-07）：克隆体从旧格飞到落点 → 收尾标枪 → 位置才写进 store 显真格 → 克隆体淡出。
    //   位置必须等演完再落：store 步先写位置，整张网格会当场跳到终位；而 fx 要先 await 动态 import
    //   （首次加载慢）才造克隆体，于是首帧先看到「已在前排」、克隆体再从旧格飞一遍——
    //   首次冲刺「瞬移后又重演」的根因。回放/从机同样按这个顺序，不依赖模块加载快慢。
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
            // ③ 交棒顺序（fx/82 口径）：先清 fly 让真格子显出来（在克隆体下面），克隆体随后才淡出——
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
        // 蓄意轰拳爆发（回放/从机补触发通道）：主机单机由 modules/27 引擎直发同一信号，
        //   fx/93 按 seq 去重取先到者——此处只为战报回放/联机从机补上同款演出。
        //   载荷全 uid+数值（可序列化），fx/93 内部自查 DOM。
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
                || k === SKILL_CUE_KINDS.DEMON_HEAL || k === SKILL_CUE_KINDS.ABSORB;
            if (!heavy) { eventBus.emit(FX_SIGNALS.SKILL_CUE, action.cue); return; }
            const { showSkillCue } = await import('../fx/619-skill-cues.js');
            await showSkillCue(action.cue);
        }
    }
};

// ── 步末等待时长（老板 2026-12-02：动画没播完，不许下一个攻击组上来）──
//   只登记「fx 发完信号就返回、不自己 await」的长动作；普攻/闪避/横幅/换位/击退/重型 cue
//   已经在各自的 fx 里 await 播完，不在这里重复，避免叠加拖慢。
const STAGE_HOLD_MS = {
    [STAGE_ACTION_TYPES.HANLISA_BURST]: 1200,
    [STAGE_ACTION_TYPES.TRANSFORM]: 800,
    [STAGE_ACTION_TYPES.SUMMON]: 600,
    [STAGE_ACTION_TYPES.DESTROY]: 600,
    [STAGE_ACTION_TYPES.POS_SWAP]: 600,
    [STAGE_ACTION_TYPES.MIND_SWAP]: 600,
    [STAGE_ACTION_TYPES.JAVELIN_MOVE]: 600,
    [STAGE_ACTION_TYPES.SPLASH]: 500,
    [STAGE_ACTION_TYPES.SPIDER_STRIKE]: 500,
    [STAGE_ACTION_TYPES.HP_PCT_DANMAKU]: 700,
    [STAGE_ACTION_TYPES.EXECUTE]: 600,
    [STAGE_ACTION_TYPES.DEATH]: 400,
    [STAGE_ACTION_TYPES.IMMUNE]: 400,
    [STAGE_ACTION_TYPES.BURN_FIELD]: 1450,
    [STAGE_ACTION_TYPES.FAN_YAO_REVEAL]: 900,
    [STAGE_ACTION_TYPES.XIE_XUN_BETRAY]: 1650
};
for (const [kind, ms] of Object.entries(STAGE_HOLD_MS)) {
    if (STAGE_ACTION_DEFS[kind]) STAGE_ACTION_DEFS[kind].holdMs = ms;
}
