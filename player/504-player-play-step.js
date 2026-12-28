// player/504-player-play-step.js — 单步日志交错播放（stageAction 生命周期 + 逐条日志分发）
// 预估字节数：约 20.4 KB
// V1.3.0 | 2026-12-28 日志行播放前/后拍锚点快照（供 Bug 切片还原锚点时刻状态），并给日志 DOM 行打 battleLog 下标
// V1.2.0 | 2026-12-27 修召唤/死亡剧透：步首只补真正复活单位，不再整步 sync；召唤按日志行落位；UNIT_DEATH 按行切死亡态
import { isDeadFlag } from '../core/218-state-keys.js';
export const VER = 'player/504-player-play-step.js V1.3.0';
import { hasHeroFlag } from '../core/202-unit.js';

import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { GlobalStore, getState } from '../infra/104-global-store.js';
import { STORE_ACTION_TYPES, FLASH_TYPES, STAGE_ACTION_TYPES, DROP_TYPES, LOG_ENTRY_TYPES, FACT_TYPES, UNIT_EVENT_TYPES } from '../infra/106-battle-enums.js';

import { handleBuffSummon, handleBuffDestroy, handleHolyTokenDrop } from './502-player-buff-ui.js';
import { handleBuffText, handleInfo, handleRoundStart, handleRoundEnd, shouldStartNewGroup } from './508-event-handlers.js';
import { handleAttackGroup } from './509-attack-group.js';
import { appendLogHTML, renderSeparator, setCurrentBugLogId } from './510-renderer.js';
import { recordLogSnapshot, updateLogSnapshotAfter } from '../modules/361-error-capture-data.js';
import { setRound, syncStoreFromStep, syncRevivedUnitsFromStep, revealSummonedUnit } from './506-player-step-sync.js';
import {
    prepareLogEntry, getActionTiming, getActionFx, hasStageWork,
    applyStageActionToStore, applyStageActionToFX, applyStageActionToStoreAfter
} from './505-player-stage-actions.js';
import { voiceOnFact } from '../modules/362-voice-lines.js';

export async function playStepInterleaved(c, step, isFirstAttackRef) {
    const pendingDeaths = [];
    const actions = step.stageActions || [];
    const log = step.log || [];

    // 「提示跑到上一个攻击组」根治（2026-11-19）：报幕事实若紧跟在本人的攻击事实之前，
    //   它就是这一手的开场白（年轻气盛/智取/国字脸…），必须在它前面画分隔线独立起组；
    //   否则播放器只会把它粘到上一组末尾，看起来像上一个人的日志。
    //   判据只看事实序列，不认具体技能名：往后跳过非动作事实与同一人的连串报幕，
    //   遇到的第一个动作若是本人攻击 → 这一串报幕的第一条起组。
    const _leadAnnounce = new Set();
    for (let _i = 0; _i < log.length; _i++) {
        const _f = log[_i];
        if (!_f || _f.factType !== FACT_TYPES.SKILL_ANNOUNCE) continue;
        const _uid = _f.data && _f.data.unitUid;
        if (!_uid) continue;
        // 同一人的连串报幕：前一条已判过，后续不再各自起组（否则会出现空组）
        const _prev = log[_i - 1];
        if (_prev && _prev.factType === FACT_TYPES.SKILL_ANNOUNCE && _prev.data && _prev.data.unitUid === _uid) continue;
        // 刚打完/刚挨打的反应报幕（吸血、护盾吸收、寒气入体…）留在那一组里，不拆组：
        //   看上一条非报幕事实是本人出手（attacker）还是本人挨打（target/dodger）
        let _prevAct = null;
        for (let _p = _i - 1; _p >= 0; _p--) {
            const _pf = log[_p];
            if (!_pf) continue;
            if (_pf.factType === FACT_TYPES.SKILL_ANNOUNCE) continue;
            _prevAct = _pf;
            break;
        }
        if (_prevAct && _prevAct.data) {
            const _pd = _prevAct.data;
            const _paUid = _pd.attacker && _pd.attacker.uid;
            const _pdUid = (_pd.target && _pd.target.uid) || (_pd.defender && _pd.defender.uid) || (_pd.dodger && _pd.dodger.uid);
            if (_paUid === _uid || _pdUid === _uid) continue;
        }
        for (let _k = _i + 1; _k < log.length; _k++) {
            const _nf = log[_k];
            if (!_nf) continue;
            if (_nf.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                if (_nf.data && _nf.data.unitUid === _uid) continue;   // 同一人的开场白连串
                break;                                                  // 别人的报幕 → 不是本人开场
            }
            const _atkUid = _nf.data && _nf.data.attacker && _nf.data.attacker.uid;
            if (_atkUid) {
                if (_atkUid === _uid) _leadAnnounce.add(_i);
                break;
            }
            // 其余非动作事实（破防/挂状态等）跳过，继续找第一个动作
        }
    }
    // Bug5 同组横幅判据按 factIndex 记，而 factIndex 是「每步内」索引，跨步会重号。
    //   每步开头清一次，避免上一步末尾的 PUSH 和本步第一个 PUSH 恰好同号时
    //   被误判成同一组、横幅被跳过。
    c._lastPangBannerGroupKey = null;

    // 修复圣火不熄等「复活」在步首被 UI 忽略的问题：
    // 引擎在回合开始已经把他改活，但 UI 步末才同步。若清尸 timer 先触发，画面会先变空、再变尸体、最后才活。
    //   只补「store 原本是尸体 / 已被清尸摘掉」的真正复活单位，绝不整步 sync（新召唤不能算复活，
    //   否则雄鹰等两步召唤会连同本步死者/终局血条/站位一起在步首提前刷出）。
    const revivedCount = syncRevivedUnitsFromStep(c, step);
    if (revivedCount > 0 && typeof c.updateUI === 'function') c.updateUI(); // 强制重绘网格

    // 原始 fact 累积：供 ui/705 的走势分析直接消费（不经渲染层反推）
    const _bf = GlobalStore.get('battleFacts');
    const _factBase = Array.isArray(_bf) ? _bf.length : 0;
    if (Array.isArray(_bf)) { for (const _e of log) _bf.push(_e); }

    // 回合数写入唯一账本（battleStore），渲染层经 readRound 现取
    const roundEntry = log.find(e => e && e.factType === 'roundStart');
    if (roundEntry && roundEntry.data && roundEntry.data.round) setRound(c, roundEntry.data.round);

    const actionsByFactIndex = new Map();
    for (const action of actions) {
        const idx = action.factIndex;
        if (!actionsByFactIndex.has(idx)) actionsByFactIndex.set(idx, []);
        actionsByFactIndex.get(idx).push(action);
    }
    const processedBeforeIndexes = new Set();
    const processedAfterIndexes = new Set();

    // action 完整生命周期：store(前置) → fx(演出) → storeAfter(收尾)
    const runAction = async (action) => {
        applyStageActionToStore(c, action, pendingDeaths);
        // 同一 factIndex 内连续多条 PUSH：只弹一次 banner。
        //   8 号位特例产生 3 条 PUSH（崩飞 u5/u2 + 轰飞 victim），原逻辑每条都弹 1.5s 横幅，
        //   三连弹 4.5s 就是「磨蹭」的主要来源。
        const prev = c._lastPangBannerGroupKey;
        const key = action.kind === STAGE_ACTION_TYPES.PUSH && action.factIndex != null ? action.factIndex : null;
        if (getActionFx(action) !== 'none') {
            if (action.kind === STAGE_ACTION_TYPES.PUSH && key === prev) {
                // 同组内的第 2/3 条 PUSH：跳过 banner，只走位移（fx 里 banner 与位移是分开的两段）
                await applyStageActionToFX(c, { ...action, skipBanner: true });
            } else {
                await applyStageActionToFX(c, action);
                c._lastPangBannerGroupKey = key;
            }
        }
        applyStageActionToStoreAfter(c, action, pendingDeaths);
    };

    for (let i = 0; i < log.length; i++) {
        const rawEntry = log[i];
        // 角色特殊事件台词：按原始 fact 触发（与战报行同步；嵌套在攻击组里的报幕也会扫到）
        try {
            voiceOnFact(rawEntry, (uid) => {
                const units = (c && c.store && typeof c.store.getState === 'function')
                    ? ((c.store.getState() && c.store.getState().units) || []) : [];
                const u = units.find(x => x && x.uid === uid);
                return u ? u.name : '';
            });
        } catch (e) {}
        let entries = prepareLogEntry(rawEntry);
        if (entries === null || entries === undefined) {
            const factIndex = i;
            const beforeActions = (actionsByFactIndex.get(factIndex) || []).filter(a => hasStageWork(a) && getActionTiming(a) === 'beforeText');
            for (const action of beforeActions) await runAction(action);
            const afterActions = (actionsByFactIndex.get(factIndex) || []).filter(a => hasStageWork(a) && getActionTiming(a) === 'afterText');
            for (const action of afterActions) await runAction(action);
            continue;
        }
        if (!Array.isArray(entries)) entries = [entries];
        // 本人出手的开场报幕：强制在本条之前画分隔线（独立起组，不再粘上一组）
        if (_leadAnnounce.has(i) && entries.length > 0 && entries[0]) entries[0].needsSeparator = true;
        const _battleLog = GlobalStore.get('battleLog');
        const _logBase = Array.isArray(_battleLog) ? _battleLog.length : 0;
        if (Array.isArray(_battleLog)) { for (const entry of entries) { if (entry) _battleLog.push(entry); } }

        for (let j = 0; j < entries.length; j++) {
            const entry = entries[j];
            const factIndex = i;

            if (!processedBeforeIndexes.has(factIndex)) {
                processedBeforeIndexes.add(factIndex);
                const beforeActions = (actionsByFactIndex.get(factIndex) || []).filter(a => hasStageWork(a) && getActionTiming(a) === 'beforeText');
                for (const action of beforeActions) {
                    applyStageActionToStore(c, action, pendingDeaths);
                    if (action.nonBlocking) applyStageActionToFX(c, action);
                    else await applyStageActionToFX(c, action);
                    applyStageActionToStoreAfter(c, action, pendingDeaths);
                }
                // 召唤按日志行落位：前置演出（如蹦蹦残影）走完、文字出之前才把单位加入 store。
                if (rawEntry && rawEntry.factType) {
                    try { revealSummonedUnit(c, step, rawEntry); } catch (e) { console.error('[player/504] 召唤落位失败:', e); }
                }
            }

            // 特效动作：打包成 fx 回调挂到 entry，整行开始播放时统一触发（不再等文字打到某个词）
            //   触发依据是数据里的 fx 字段（[{kind, amount}]），文案怎么改都不影响。
            if (entry && typeof entry === 'object' && !entry._fxSpecs && Array.isArray(entry.fx) && entry.fx.length > 0) {
                const fxActions = (actionsByFactIndex.get(factIndex) || []).filter(a => hasStageWork(a) && getActionTiming(a) === 'anchor');
                if (fxActions.length > 0) {
                    entry._fxSpecs = fxActions.map((a) => ({
                        cb: () => {
                            applyStageActionToStore(c, a, pendingDeaths);
                            applyStageActionToFX(c, a);
                            applyStageActionToStoreAfter(c, a, pendingDeaths);
                        }
                    }));
                }
            }

            await playSingleLogEntryWithEvidence(c, entry, step, isFirstAttackRef, factIndex, _logBase + j, _factBase + i, rawEntry);

            if (!processedAfterIndexes.has(factIndex)) {
                processedAfterIndexes.add(factIndex);
                const afterActions = (actionsByFactIndex.get(factIndex) || []).filter(a => hasStageWork(a) && getActionTiming(a) === 'afterText');
                for (const action of afterActions) {
                    await runAction(action);
                }
            }
        }
    }

    for (const action of actions) {
        if (action.factIndex == null || !actionsByFactIndex.has(action.factIndex)) {
            applyStageActionToStore(c, action, pendingDeaths);
            if (getActionFx(action) !== 'none') await applyStageActionToFX(c, action);
            applyStageActionToStoreAfter(c, action, pendingDeaths);
        }
    }

    // 顺序铁律（2026-11-07）：血归零 → 死亡特效 → 结算。
    //   syncStoreFromStep 是整步血量/生死的唯一权威落账点，必须排在死亡红叉之前：
    //   先 SET_UNITS（hp=0 + alive=false），再切 DEAD 态，避免「特效先播、血条还没归零」。
    syncStoreFromStep(c, step);

    // 同格召唤（灭绝师太死亡当帧召周芷若）：尸体与召唤物同格时 render/403 优先渲尸体，
    //   若还等 corpseDelay 清尸，周芷若会一直露不出来（老板 2026-11-25 报）。
    //   本步当场摘掉该格尸体（连同未到点的清尸 timer），让召唤物立即显形。
    const summonPos = new Set();
    for (const f of log) {
        if (f && f.factType === FACT_TYPES.SUMMON_UNIT && f.data && f.data.pos != null) summonPos.add(f.data.pos);
    }
    if (summonPos.size) {
        for (const su of c.store.getState().units) {
            if (!summonPos.has(su.pos)) continue;
            if (!(su.alive === false || (su.state && isDeadFlag(su)))) continue;
            if (c._deathTimers && c._deathTimers[su.uid]) { clearTimeout(c._deathTimers[su.uid]); delete c._deathTimers[su.uid]; }
            if (c._corpseDue) c._corpseDue.delete(su.uid);
            if (c._removedUids) c._removedUids.add(su.uid);
            c.store.dispatch({ type: STORE_ACTION_TYPES.REMOVE_UNIT, uid: su.uid });
        }
    }

    for (const uid of pendingDeaths) {
        const du = c.store.getState().units.find(u => u.uid === uid);
        // 复活（圣火不熄）：引擎本步已报活，不再补死亡态
        if (du && du.alive !== false && !(du.state && isDeadFlag(du))) {
            c.store.dispatch({ type: STORE_ACTION_TYPES.SET_FLASH, uid: uid, flash: FLASH_TYPES.DEAD });
            c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: uid, _isDead: true });
        }
    }

    const hasDeathAction = actions.some(a => a.dead && (a.kind === STAGE_ACTION_TYPES.ATTACK || a.kind === STAGE_ACTION_TYPES.DEATH || a.kind === STAGE_ACTION_TYPES.DOT));
    if (hasDeathAction) {
        const logDiv = document.getElementById('log');
        if (logDiv && logDiv.lastElementChild) eventBus.emit(FX_SIGNALS.BRUSH_EFFECT, { el: logDiv.lastElementChild });
    }
}

// Bug 证据：每条日志行播放前后各拍一次锚点快照，并把 battleLog 下标挂到当前播放上下文（510 会写到日志 DOM 行）
async function playSingleLogEntryWithEvidence(c, entry, step, isFirstAttackRef, factIndex, logNo, factAbsIndex, rawEntry) {
    const unitsNow = () => {
        try {
            const st = c && c.store && typeof c.store.getState === 'function' ? c.store.getState() : null;
            return (st && Array.isArray(st.units)) ? st.units : [];
        } catch (e) { return []; }
    };
    const roundNow = () => {
        try {
            const st = c && c.store && typeof c.store.getState === 'function' ? c.store.getState() : null;
            return st && typeof st.round === 'number' ? st.round : null;
        } catch (e) { return null; }
    };
    try {
        recordLogSnapshot(logNo, {
            round: roundNow(),
            factIndex: factAbsIndex,
            factType: rawEntry && rawEntry.factType ? rawEntry.factType : null,
            text: entry && entry.text ? entry.text : ''
        }, unitsNow());
    } catch (e) { /* 证据快照失败不影响正常播放 */ }
    setCurrentBugLogId(logNo);
    try {
        return await playSingleLogEntry(c, entry, step, isFirstAttackRef, factIndex);
    } finally {
        setCurrentBugLogId(null);
        try { updateLogSnapshotAfter(logNo, unitsNow()); } catch (e) { /* ignore */ }
    }
}

// 单条日志独立播放出口：与主流程完全相同的播放（掉血飘字/血条/黄闪/日志打字）
export async function playSingleLogEntry(c, entry, step, isFirstAttackRef, factIndex) {
    let lastEntryType = c._lastLogType || null;
    let abortSig = c.abortController ? c.abortController.signal : null;

    // 「只记账、不上屏」的条目（如惑心「无变化」）：条目已进 battleLog 供体检/复盘读取，
    //   但战斗日志不刷这一行；直接返回、不更新 _lastLogType，分组/分隔符表现与没有这条一样。
    if (entry.quiet) return { isBattleOver: false };

    if (shouldStartNewGroup(entry, lastEntryType)) renderSeparator();

    switch (entry.type) {
        case 'info':
            if (entry.dropKind === DROP_TYPES.TOKEN) { await handleHolyTokenDrop(c, entry); lastEntryType = entry.type; break; }
            await handleInfo(c, entry); lastEntryType = entry.type; break;
        case 'buff-summon': await handleBuffSummon(c, entry, null); lastEntryType = entry.type; break;
        case 'buff-destroy': await handleBuffDestroy(c, entry, null); lastEntryType = entry.type; break;
        case 'buff-leech': case 'buff-splash': appendLogHTML(entry.text + '<br>'); lastEntryType = entry.type; break;
        case 'buff-bonus': case 'buff-swap': case 'buff-push': await handleBuffText(c, entry); lastEntryType = entry.type; break;
        case 'buff-summary':
            appendLogHTML(entry.text + '<br>');
            if (entry.buffType === 'elite_xingfen') {
                let song = c.store ? c.store.getState().units.find(u => hasHeroFlag(u, 'isSongQingshu')) : null;
                if (song) c.store.dispatch({ type: STORE_ACTION_TYPES.SET_VISUAL, uid: song.uid, _hasXingFen: true });
            }
            lastEntryType = entry.type; break;
        case 'buff-rebound-fortify': await handleBuffText(c, entry, 200); lastEntryType = entry.type; break;
        case 'round-start':
            if (step.roundResult && step.roundResult.events && step.roundResult.events.length > 0) {
                // 死亡态必须等本步对应的 UNIT_DEATH 日志行再切（按行落位），
                //   不能在这里把回合开始阶段积累的 alive=false/_isDead 一次性提前灌进画面。
                const roundEvents = step.roundResult.events.filter(ev => !(
                    ev && ev.eventType === UNIT_EVENT_TYPES.HP_CHANGE && ev.payload
                    && (ev.payload.alive === false || ev.payload._isDead === true)
                ));
                if (roundEvents.length > 0) c.store.dispatch({ type: STORE_ACTION_TYPES.APPLY_EVENTS, events: roundEvents });
                step.roundResult.events = [];
            }
            await handleRoundStart(c, entry, isFirstAttackRef);
            if (step.doubleStrikeUid) c.currentDoubleStrikeUid = step.doubleStrikeUid;
            // 六大派概率连击 uid：与明教分开存（render/403 按阵营取值），让六大派格子也能出 ⚡
            if (step.enemyDoubleStrikeUid) c.currentEnemyDoubleStrikeUid = step.enemyDoubleStrikeUid;
            lastEntryType = entry.type; break;
        case 'attack-group': {
            let result = await handleAttackGroup(c, entry, step, abortSig, isFirstAttackRef);
            lastEntryType = entry.type;
            if (result && result.isBattleOver) return result;
            break;
        }
        case 'round-end': await handleRoundEnd(c, entry, step.log || [], 0); lastEntryType = entry.type; break;

        default:
            // A3 护栏：LOG_ENTRY_TYPES 白名单里有的 type，switch 必须覆盖到 case。
            //   漏了 case → 真播不出这一行（727 回看走白名单反而有），两边漂移。
            //   去重挂在函数属性上，只在首次命中时报一次，不刷屏。
            if (LOG_ENTRY_TYPES.includes(entry.type)) {
                if (!playSingleLogEntry._warnedMissingCase) playSingleLogEntry._warnedMissingCase = new Set();
                if (!playSingleLogEntry._warnedMissingCase.has(entry.type)) {
                    playSingleLogEntry._warnedMissingCase.add(entry.type);
                    console.error(`[player/504] switch 漏了 case: '${entry.type}'（在 LOG_ENTRY_TYPES 白名单内，但本 switch 未处理，真播与回看会漂移）`);
                }
            }
            break;
    }

    c._lastLogType = lastEntryType;
    // B 方案（2026-11-12）：SKILL_ANNOUNCE entry（pushSkillAnnounce 挂的 _entryFrozen）播完立即同步攻防血，
    //   与 509 handleAttackGroup 内同款逻辑，覆盖「公告在攻击组外、走 504 单行播放」的路径。
    if (c.store && entry && entry._entryFrozen && Array.isArray(entry._entryFrozen)) {
        for (const f of entry._entryFrozen) {
            if (!f || !f.uid) continue;
            c.store.dispatch({
                type: STORE_ACTION_TYPES.HP_CHANGE,
                unitUid: f.uid,
                payload: { atk: f.atk, def: f.def, maxHp: f.maxHp, hp: f.hp, alive: f.alive, shield: f.shield }
            });
        }
    }
    return { isBattleOver: false };
}