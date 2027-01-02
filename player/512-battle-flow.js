// player/512-battle-flow.js — 回合间流程（选 Buff / 联网双向选 / 蝶变方向 / 蓄意轰拳瞄准窗口）
// 预估字节数：约 16.7 KB（17071 字节）
// 全自动选 buff 的候选门槛必须与 modules/329 generateBuffChoices、tools 同口径：众志成城要求本阵营存活 <4 人。
export const VER = 'player/512-battle-flow.js V6.5.2';
// V6.5.2 | 2027-01-02 第十八批：瞄准窗口查找改读 hlsCharging 效果实例
// V6.5.1 | 2026-12-29 张无忌手动目标（原 _manualTargetUid）迁入效果实例 manualTarget.targetUid
import { hasHeroFlag } from '../core/202-unit.js';

import { CONFIG } from '../core/201-config-5v5.js';
import { GlobalStore, getPlayerContext } from '../infra/104-global-store.js';
import { getBattleRng, getStat } from '../core/214-battle-shared.js';
import { CAMP_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { createBuffObject, buffsOfCamp, generateBuffChoices, filterAvailableBuffs, recordUsedBuffKey, recordXiaoZhaoPermanentBuff } from '../modules/329-buff-tools.js';
import { appendLogHTML } from './510-renderer.js';
import * as net from '../infra/109-net-pvp.js';
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { getEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';
// 去反向依赖：player 层不再 import ui 层，弹窗经 GlobalStore UIHandler 通道调用
// （注册方见 ui/704-main-state.js；对应 rules 原则 6：依赖方向 ui/fx → player → render/modules → core → infra）

const CAMP_LABEL = { [CAMP_TYPES.ALLY]: '明教', [CAMP_TYPES.ENEMY]: '六大派' };

// buff 选择（第3回合倍数时调用），返回更新后的 nextActiveBuffs
// camp 决定给谁选：单机固定明教；联网 PVP 下房主先给自己选、再代六大派发起
export async function handleBuffSelection(c, nextActiveBuffs, camp = CAMP_TYPES.ALLY) {
    const mainCtx2 = getPlayerContext();
    const isFullAuto = mainCtx2 && mainCtx2.autoLevel === 'full-auto';
    const label = CAMP_LABEL[camp] || '';
    appendLogHTML(`<span class="gold">✨ ${label}方请选择新的Buff</span><br>`);
    
    let newBuff = null;
    const showBuffPopup = GlobalStore.getUIHandler('showBuffPopup');
    // 姊影（2026-12-04）：本队是否处于「姐姐强化」窗口（buff 在列表里即生效，到期/妹阵亡自动失效）
    const sisterPrev = buffsOfCamp(nextActiveBuffs, camp).some(b => b && b.key === BUFF_TYPES.SISTER_SHADOW);
    if (typeof showBuffPopup === 'function') {
        // 统一走弹窗（战中），根据 isFullAuto 决定是否静默抽取
        newBuff = await showBuffPopup(c, camp, null, isFullAuto, true, sisterPrev);
    }
    
    if (isFullAuto) {
        appendLogHTML(`<span class="gold">🤖 ${label}方自动选择Buff：${newBuff ? newBuff.name : '无'}</span><br>`);
    }
    
    if (newBuff) {
        // 张无忌专属（2026-11-19 老板拍板）：他在 5 号位吃到 carry 时，默认额外持续一回合。
        if (camp === CAMP_TYPES.ALLY && newBuff.key === BUFF_TYPES.CARRY && !newBuff.permanent) {
            const zhang = ((c.UI && c.UI.allyTeam) || []).find(u => hasHeroFlag(u, 'isZhang') && u.alive && u.pos === 5);
            if (zhang) newBuff.remaining = (newBuff.remaining || 0) + 1;
        }
        nextActiveBuffs = [...(nextActiveBuffs || []), newBuff];
        recordUsedBuffKey(newBuff.key);
        appendLogHTML(`<span class="gold">✨ ${label}方获得Buff：${newBuff.name}（${newBuff.permanent ? '整局' : '持续' + newBuff.remaining + '回合'}）</span><br>`);
        // 姊影（2026-12-04）：选到后立刻补选一次，补的这张同样按姐姐强化版算
        if (camp === CAMP_TYPES.ALLY && newBuff.key === BUFF_TYPES.SISTER_SHADOW) {
            const second = await showBuffPopup(c, camp, null, isFullAuto, true, true);
            if (second) {
                nextActiveBuffs.push(second);
                recordUsedBuffKey(second.key);
                appendLogHTML(`<span class="gold">✨ 姊影补选：${second.name}（${second.permanent ? '整局' : '持续' + second.remaining + '回合'}）</span><br>`);
            }
        }
        // 妹永久海克斯写入：记进 GlobalStore 独立账本（回合末由 503 playBattle 覆盖进引擎）。
        //   不再直接写 store 里妹的 state——那会被 syncStoreFromStep 整份覆盖；
        //   也不写 activeBuffs——remaining 归零即删，双海克斯模式下还会混进六大派 buff。
        //   recordXiaoZhaoPermanentBuff 内部强制 target=ALLY 且按 key 幂等去重。
        if (camp === CAMP_TYPES.ALLY) recordXiaoZhaoPermanentBuff(newBuff);
        const mainCtx = getPlayerContext();
        if (mainCtx) {
            mainCtx.activeBuffs = nextActiveBuffs;
            if (mainCtx.updateBuffSlots) mainCtx.updateBuffSlots();
        }
    }
    return nextActiveBuffs;
}

// 联网 PVP 阶段3：双方各选各的海克斯（房主权威）。
// 房主先用引擎 RNG 算好六大派选项下发（选项单源，双方看到同一批），
// 再并发「本地弹窗选明教」+「等从机回传 buffPick」，最后把两条合并进 activeBuffs。
export async function handlePvpBuffSelection(c, nextActiveBuffs) {
    const duration = CONFIG.BUFF_DURATION || 4;
    const enemyTeam = c.store
        ? c.store.getState().units.filter(u => u.camp === CAMP_TYPES.ENEMY && u.alive)
        : ((c.UI && c.UI.enemyTeam) || []);
    // 六大派选卡时「对方阵营」是明教：28 的惑人心智门槛要它，不传等于恒剔除该项
    const allyTeam = c.store
        ? c.store.getState().units.filter(u => u.camp === CAMP_TYPES.ALLY && u.alive)
        : ((c.UI && c.UI.allyTeam) || []);
    const enemyChoices = generateBuffChoices(buffsOfCamp(nextActiveBuffs, CAMP_TYPES.ENEMY), enemyTeam, getBattleRng(), allyTeam);
    appendLogHTML(`<span class="gold">✨ 双方请选择新的Buff（持续${duration}回合）</span><br>`);
    net.sendBuffAsk(enemyChoices, duration);

    c.isPaused = true;
    const showBuffPopup = GlobalStore.getUIHandler('showBuffPopup');
    // 姊影（2026-12-04）：PVP 明教侧同样按 buff 存在与否判定强化窗口
    const sisterPrevPvp = buffsOfCamp(nextActiveBuffs, CAMP_TYPES.ALLY).some(b => b && b.key === BUFF_TYPES.SISTER_SHADOW);
    const [allyBuff, pickMsg] = await Promise.all([
        typeof showBuffPopup === 'function' ? showBuffPopup(c, CAMP_TYPES.ALLY, null, false, true, sisterPrevPvp) : Promise.resolve(null),
        net.waitForMsg('buffPick')
    ]);
    c.isPaused = false;

    let merged = nextActiveBuffs || [];
    if (allyBuff) {
        merged = [...merged, allyBuff];
        recordUsedBuffKey(allyBuff.key);
        appendLogHTML(`<span class="gold">✨ ${CAMP_LABEL[CAMP_TYPES.ALLY]}方获得Buff：${allyBuff.name}（${allyBuff.permanent ? '整局' : '持续' + allyBuff.remaining + '回合'}）</span><br>`);
        // 姊影（2026-12-04）：PVP 选到后本地补选一次（只影响明教侧，不改已下发的六大派选项）
        if (allyBuff.key === BUFF_TYPES.SISTER_SHADOW) {
            const second = await showBuffPopup(c, CAMP_TYPES.ALLY, null, false, true, true);
            if (second) {
                merged = [...merged, second];
                recordUsedBuffKey(second.key);
                appendLogHTML(`<span class="gold">✨ 姊影补选：${second.name}（${second.permanent ? '整局' : '持续' + second.remaining + '回合'}）</span><br>`);
            }
        }
    }
    const pickKey = pickMsg && pickMsg.key;
    if (pickKey && CONFIG.BUFFS[pickKey]) {
        const enemyBuff = createBuffObject(pickKey, null, CAMP_TYPES.ENEMY, enemyTeam);
        merged = [...merged, enemyBuff];
        appendLogHTML(`<span class="gold">✨ ${CAMP_LABEL[CAMP_TYPES.ENEMY]}方获得Buff：${enemyBuff.name}（${enemyBuff.permanent ? '整局' : '持续' + enemyBuff.remaining + '回合'}）</span><br>`);
    }
    const mainCtx = getPlayerContext();
    if (mainCtx) {
        mainCtx.activeBuffs = merged;
        if (mainCtx.updateBuffSlots) mainCtx.updateBuffSlots();
    }
    return merged;
}

// 六大派自动选海克斯（「六大派海克斯」单机模式专用）：规则与明教手选同源——
//   过滤可用池（同一套 filterAvailableBuffs：人数门槛/职业要求/惑心门槛）→ 洗牌取前 N 候选 →
//   从 N 候选里随机 1 个。全程消耗战斗 RNG（同种子同结果）。
export async function handleEnemyAutoBuffSelection(c, nextActiveBuffs) {
    const enemyTeam = c.store
        ? c.store.getState().units.filter(u => u.camp === CAMP_TYPES.ENEMY && u.alive)
        : ((c.UI && c.UI.enemyTeam) || []).filter(u => u.alive);
    const allyTeam = c.store
        ? c.store.getState().units.filter(u => u.camp === CAMP_TYPES.ALLY && u.alive)
        : ((c.UI && c.UI.allyTeam) || []).filter(u => u.alive);
    const activeEnemyBuffs = buffsOfCamp(nextActiveBuffs, CAMP_TYPES.ENEMY);
    const available = filterAvailableBuffs(activeEnemyBuffs, enemyTeam, { withFortifyRule: true, enemyTeam: allyTeam });
    if (available.length === 0) return nextActiveBuffs;

    const rng = getBattleRng();
    const shuffled = [...available];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = rng.nextInt(0, i);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const choices = shuffled.slice(0, CONFIG.BUFF_CHOICES || 3);
    const pick = choices[rng.nextInt(0, choices.length - 1)];
    const newBuff = createBuffObject(pick, null, CAMP_TYPES.ENEMY, enemyTeam);
    recordUsedBuffKey(newBuff.key);
    appendLogHTML(`<span class="gold">✨ 六大派 自动选择 Buff：${newBuff.name}（${newBuff.permanent ? '整局' : '持续' + newBuff.remaining + '回合'}）</span><br>`);
    // 六大派自动选对玩家不可见，补一条气泡明示。
    //   位置：钉在敌 8 号位格子正上方（7/8/9 后排三格的中间列）——位置固定不动，
    //   不再绑「第一个存活单位」（那个落到哪号位是随机的，飘来飘去没意义）。
    //   信号走 PINNED_BUBBLE（fx/601 的 showPinnedBubble：定点淡入停留淡出，不飘不移）。
    const icon = CONFIG.BUFFS?.[pick]?.icon || '🎴';
    eventBus.emit(FX_SIGNALS.PINNED_BUBBLE, {
        camp: CAMP_TYPES.ENEMY,
        pos: 8,
        text: `⚔️ 六大派选择：${icon}${newBuff.name}`,
        opts: { fontSize: '16px' }
    });
    const merged = [...(nextActiveBuffs || []), newBuff];
    const mainCtx = getPlayerContext();
    if (mainCtx) {
        // 与明教 handleBuffSelection 同款：更新 activeBuffs 让底部槽/格子 logo/camp 徽章读到
        mainCtx.activeBuffs = merged;
        if (mainCtx.updateBuffSlots) mainCtx.updateBuffSlots();
    }
    // 主动重绘：让六大派新 buff 的格子 logo 与阵营名下方全局徽章当回合就显示
    const fn = GlobalStore.getUIHandler('updateUI');
    if (typeof fn === 'function') fn();
    return merged;
}

// 蝶变方向弹窗（回合结束后、下一回合开始前调用）
export async function handleFlyDirection(c, lastStep, currentRound) {
    const nextRound = currentRound + 1;
    if (GlobalStore.get('fastForwardActive') || nextRound % 3 !== 1 || !lastStep) return;
    const hasSister = lastStep.ally && lastStep.ally.some(u => hasHeroFlag(u, 'isXiaoZhaoSister') && u.alive);
    if (!hasSister) return;
    c.isPaused = true;
    const showFlyDirectionPopup = GlobalStore.getUIHandler('showFlyDirectionPopup');
    const direction = typeof showFlyDirectionPopup === 'function'
        ? await new Promise(resolve => { showFlyDirectionPopup(resolve); })
        : 'left';
    if (!lastStep.ally._flyDirection) lastStep.ally._flyDirection = 'left';
    lastStep.ally._flyDirection = direction;
    c.isPaused = false;
}

// 蓄意轰拳瞄准窗口。
//   旧版两个病根一并修掉：①华丽开关误读 c.dodgeEffectEnabled（不存在，恒 undefined）→ 改 GlobalStore.get；
//   ②旧钩子搜 battleState（上一回合的旧克隆，_hlsCharging 停在 1）→ 弹窗永不触发 → 改搜 step.ally/enemy
//   （本回合克隆，与引擎 generator 的 A/B 同引用——写入直达随后的 ON_ROUND_END 结算）。
//   只在「华丽模式 + 玩家操控明教侧 + 非全自动/快进」弹黑幕；联网不再排除——只有房主跑引擎才进本函数，
//   从机只播 step，瞄准结果随房主的 step 下发。其余一概跳过，引擎随机前排兜底。
export async function handleZhangTargetPicker(c, step) {
    // 张无忌专属·我命由我（2026-11-13）：门控 + 调 ui/724 注册的拖拽窗，结果写 _manualTargetUid。
    //   快进/全自动/未挂 UI → 直接放行（引擎 selectAttackTarget 走正常选目标）。
    try {
        if (!step || !step.zhangTargetPickerWindow) return;
        const pool = [...(step.ally || []), ...(step.enemy || [])];
        const zhang = pool.find(u => u && hasHeroFlag(u, 'isZhang') && u.alive && u.uid === step.zhangTargetPickerWindow.zhangUid);
        if (!zhang) return;
        const interactive = zhang.camp === CAMP_TYPES.ALLY
            && !GlobalStore.get('fastForwardActive')
            && c.autoLevel !== 'full-auto'
            && GlobalStore.get('autoLevel') !== 'full-auto';
        if (!interactive) return; // 自动/快进：无手动目标，引擎正常选目标
        const showPicker = GlobalStore.getUIHandler('showZhangTargetPicker');
        if (typeof showPicker !== 'function') return; // UI 未挂（异常环境）→ 引擎兜底
        const uid = await new Promise(resolve => { showPicker(c, step, resolve); });
        if (uid) addEffectInstance(zhang, 'manualTarget', { owner: zhang.name, label: '手动指定目标', targetUid: uid, rounds: 0 });
    } catch (e) {
        console.warn('[张无忌] 选目标窗口异常，走引擎自动选目标', e);
    }
}

// 杨逍专属·左使令牌（2026-12-06）：出手后拖拽令牌给一名队友。
//   手动/半自动：弹拖拽窗，把目标 uid 写回杨逍 state._tokenTargetUid（core/210 消费后删）。
//   自动/快进/UI 未挂：随机给一名存活队友（排除自己），同样写回。
export async function handleYangxiaoTokenWindow(c, step) {
    try {
        if (!step || !step.yangxiaoTokenWindow) return;
        const pool = [...(step.ally || []), ...(step.enemy || [])];
        const yx = pool.find(u => u && hasHeroFlag(u, 'isYangXiao') && u.alive && u.uid === step.yangxiaoTokenWindow.yangxiaoUid);
        if (!yx) return;
        const interactive = yx.camp === CAMP_TYPES.ALLY
            && !GlobalStore.get('fastForwardActive')
            && c.autoLevel !== 'full-auto'
            && GlobalStore.get('autoLevel') !== 'full-auto';
        if (!interactive) {
            const mates = (step.ally || []).filter(u => u && u.alive && u.uid !== yx.uid);
            if (mates.length) yx.state._tokenTargetUid = mates[Math.floor(Math.random() * mates.length)].uid;
            return;
        }
        const showPicker = GlobalStore.getUIHandler('showYangxiaoTokenPicker');
        if (typeof showPicker !== 'function') return;
        const uid = await new Promise(resolve => { showPicker(c, step, resolve); });
        if (uid) yx.state._tokenTargetUid = uid;
    } catch (e) {
        console.warn('[杨逍] 令牌窗口异常，本次跳过', e);
    }
}

export async function handleHanlisaAimWindow(c, step) {
    try {
        if (!step || !step.hanlisaAimWindow) return;
        const pool = [...(step.ally || []), ...(step.enemy || [])];
        const hls = pool.find(u => u && u.isHanLiSa && u.alive && u.state && (((getEffectInstance(u, 'hlsCharging') || {}).phase) || 0) >= 2);
        if (!hls) return;
        const interactive = hls.camp === CAMP_TYPES.ALLY
            && !!GlobalStore.get('fxHanlisaAim')
            && !GlobalStore.get('fastForwardActive')
            && c.autoLevel !== 'full-auto'
            && GlobalStore.get('autoLevel') !== 'full-auto';
        if (!interactive) return; // 引擎侧结算自动随机前排（modules/319 兜底）
        const showAim = GlobalStore.getUIHandler('showHanlisaAim');
        if (typeof showAim !== 'function') return; // UI 未挂（异常环境）→ 引擎兜底
        // V3（demo 舞台照搬）：传敌我双方真值（卡面攻防血/血条 + 施术者格），图标/分档色由 ui/720 从战场活格现查
        const enemyTeam = hls.camp === CAMP_TYPES.ALLY ? step.enemy : step.ally;
        const allyTeam = hls.camp === CAMP_TYPES.ALLY ? step.ally : step.enemy;
        const mk = (u) => ({ pos: u.pos, hp: u.hp, maxHp: u.maxHp, name: u.name, atk: Math.round(getStat(u, 'atk')), def: Math.round(getStat(u, 'def')) });
        const enemies = (enemyTeam || []).filter(u => u && u.alive && u.pos >= 1 && u.pos <= 9).map(mk);
        const allies = (allyTeam || []).filter(u => u && u.alive && u.pos >= 1 && u.pos <= 9).map(mk);
        const choice = await new Promise(resolve => { showAim(c, hls, { enemies, allies }, resolve); });
        if (choice && typeof choice === 'object') {
            hls.state._hlsAimChosen = true;
            hls.state._hlsAim = Math.min(9, Math.max(0, choice.aim | 0));
            hls.state._hlsAimHoldMs = Math.max(0, choice.holdMs | 0);
        }
    } catch (e) {
        console.warn('[蓄意轰拳] 瞄准窗口异常，走引擎自动兜底', e);
    }
}