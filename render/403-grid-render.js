// render/403-grid-render.js — 战场九宫格渲染主循环（camp/team 装配 + buff 图标 + 展示层合成）
// 预估字节数：约 25.3 KB（约 25950 字节）
// V7.2.5 | 2026-12-30 第十四批：小昭妹阵亡计数/热血计数/魔化谢逊禁休旗迁入 core/248 效果实例
// V7.2.4 | 2026-12-29 护罩高亮 class 改读 kongJianShield 效果实例
// V7.2.3 | 2026-12-29 布袋格渲染改读 core/248 效果实例 bagTrap（原 _inBag）
// V7.1.24 | 2026-12-16 格子护盾条改读本步真值 _frozen.shield（210 makeStep 已冻结三池合计）：
//   原先读界面快照里的旧盾，寒离飒蓄力刷盾那一步不刷新，要等下一家行动才补上
// V7.1.25 | 2026-12-16 状态图标 🦠/🌿/👗 与计数胶囊改读本步真值 _frozen.badge（210 已冻结）：
//   原先读快照 state，图标/胶囊同样晚一步
// V7.1.26 | 2026-12-23 补版本日志行（VER 早已抬到 7.1.26，日志只到 7.1.25，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
// V7.2.1 | 2026-12-25 护盾条兜底改走 getUnitShieldTotal 四池合计（补 _shieldExtra 独立池），快照里 shield 缺失也不漏盾
// V7.2.0 | 2026-12-25 结构优化十八：单位身份/别名/名字色档/状态图标/海克斯图标裁剪拆至 render/430-grid-cell-labels.js
// V7.2.2 | 2026-12-26 能量条区分「满 100 可立即释放」（energy-ready 金色脉冲）与「满能待发」（unit._energyHold，
//   energy-hold 静态金边，如小昭·姊等待附身/远程等待攻击时机），两种状态都带 hover title 说明；满能格加对应类
export const VER = 'render/403-grid-render.js V7.2.6';
// V7.2.6 | 2027-01-02 第十九批：格子飞行形态改读 219 空中形态提供者，不再直读 state._flyMode
import { hasHeroFlag } from '../core/202-unit.js';
import { isHorseUnit, isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';
import { hasEffectInstance, getEffectInstance } from '../core/248-effect-instances.js';
import { getAirborneState } from '../core/219-mechanic-registry.js';

import { getUnitCol, getUnitRow, getAuraBonuses, fmtHpText, fmtAtk } from '../infra/102-core-utils.js';
import { eventBus } from '../infra/101-event-bus.js';
import { getDodgeRules } from '../core/221-registry-dodge.js';
import { CONFIG, getSkillDesc, isNamedCharacter, hasSkills } from '../core/201-config-5v5.js';
import { baseHeroName } from '../core/202-unit.js';
import { GlobalStore, getPlayerContext, getSideUnits } from '../infra/104-global-store.js';
import { FLASH_TYPES, CAMP_TYPES, ROLE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { getStat, getUnitShieldTotal } from '../core/214-battle-shared.js';
import { computeBuffStats } from '../core/204-buff-system.js';
import { clock } from '../infra/103-clock.js';
import { getView, setView } from '../infra/110-view-sheet.js';
import { getRoleIcon, displayNameOf, getNameColorTier } from './414-role-cards.js';

import {
    ensureGridCells, resetCell, getSlotUnits, updateHpDisplay, getShakeRemain,
    tryHorseSpawnAnim, clearGridCells, applyGridShake
} from './405-grid-cells.js';
import { buildCountBadge, getDodgeBreakdown, isUnitBenefitedByBuff } from './404-grid-badges.js';
import { resolveGridCellIdentity, buildGridCellNameHtml } from './430-grid-cell-labels.js';
import { isControlled, isActed, isDeadFlag } from '../core/218-state-keys.js';
export { getDodgeBreakdown, isUnitBenefitedByBuff };
export { markGridShake } from './405-grid-cells.js';

let _store = null;
let _subscribed = false;
let _ctx = null;

export function setGridRenderCtx(ctx) { _ctx = ctx; }
function getCtx() { return _ctx || getPlayerContext(); }

function getStore() {
    if (!_store) _store = GlobalStore.get('battleStore');
    return _store;
}
export function setGridStore(store) { _store = store; _subscribed = false; clearGridCells(); }

export function renderGrid(id, camp) {
    let grid = document.getElementById(id);
    if (!grid) return;
    const cells = ensureGridCells(grid, id);
    const slotUnits = getSlotUnits(id);

    const store = getStore();
    const ctx = getCtx();
    let team = [];
    if (store) {
        const state = store.getState();
        team = state.units.filter(u => u.camp === camp);
    } else if (ctx && ctx.UI) {
        team = getSideUnits(ctx, camp === CAMP_TYPES.ALLY ? 'allyTeam' : 'enemyTeam');
    }

    // 摆位可调权限：单机只明教；本地双人 PVP 两队都可调；联网 PVP 各管一队（房主明教 / 从机六大派）
    // 从机视角必须「同源同帧」做两件事，否则会出现「角色在7号位却显示在前排」：
    //   ① 战场上下翻转（从机执六大派，自己队伍显示在下方）→ 给 #battlefield 加 guest-view
    //   ② 每队行序镜像（靠近两队中间的一行才是前置位 pos1-3）
    // 原先 ① 在 ui/709 的 updateButtons() 里切、② 在这里算，两处时机一旦错开，上下与前后排就会对不上；
    // 现在合并到本函数，每次渲染网格都保证两者一致。
    const netRole = GlobalStore.get('netRole');
    const mirrored = netRole === 'guest';
    const bf = document.getElementById('battlefield');
    if (bf) bf.classList.toggle('guest-view', mirrored);
    // 行序 = 显示顺序。视觉上「靠近两队中间的行」是前置位(pos1-3)：
    //   房主视角：明教在自己下方、前置行在顶部 → pos由小到大排；六大派在明教上方、前置行在底部 → pos由大到小排
    //   从机视角(自己执六大派在下方)：两阵营行序互换——明教(上方、前置行在底部)pos由大到小，六大派(下方、前置行在顶部)pos由小到大
    const allyOrder = mirrored ? [7,8,9,4,5,6,1,2,3] : [1,2,3,4,5,6,7,8,9];
    const enemyOrder = mirrored ? [1,2,3,4,5,6,7,8,9] : [7,8,9,4,5,6,1,2,3];
    let displayOrder = camp === CAMP_TYPES.ALLY ? allyOrder : enemyOrder;
    let isAdjustMode = ctx ? ctx.adjustMode : false;
    let selectedPos = ctx ? ctx.selectedAdjustPos : null;
    let renderAdjust;
    if (netRole === 'host') renderAdjust = isAdjustMode && camp === CAMP_TYPES.ALLY;
    else if (netRole === 'guest') renderAdjust = isAdjustMode && camp === CAMP_TYPES.ENEMY;
    else renderAdjust = isAdjustMode && camp === CAMP_TYPES.ALLY;
    let activeBuffs = ctx ? (ctx.activeBuffs || []) : [];
    let allyTeam = (store && store.getState) ? store.getState().units.filter(u => u.camp === CAMP_TYPES.ALLY) : getSideUnits(ctx, 'allyTeam');
    // 概率连击 uid 按阵营取：明教读 currentDoubleStrikeUid（step.doubleStrikeUid），
    //   六大派读 currentEnemyDoubleStrikeUid（step.enemyDoubleStrikeUid，player/504 写入）。
    //   原先两侧共用 currentDoubleStrikeUid（只含明教 uid），六大派连击永远不显示 ⚡。
    let doubleStrikeUid = ctx
        ? (camp === CAMP_TYPES.ALLY ? ctx.currentDoubleStrikeUid : ctx.currentEnemyDoubleStrikeUid)
        : null;
    // 胖远桥·正义国字脸生效期间：本回合有敌人被锁定 → 他头顶换 🐷 嘲讽脸（回合级标记，回合开始自清）
    const pangTauntUnits = (store && store.getState) ? store.getState().units : allyTeam.concat(getSideUnits(ctx, 'enemyTeam'));
    const pangTaunting = pangTauntUnits.some(u => u && u.alive && u.state && u.state._tauntedByPang);

    for (let i = 0; i < displayOrder.length; i++) {
        // 同格「尸体 + 新单位」（周芷若在原位召唤、击退换位）：先让尸体的死亡特效播完。
        //   UI 3 秒清尸（player/506 REMOVE_UNIT）之前一律优先渲尸体，清尸触发 store 重绘后自然露出新单位；
        //   否则新单位当帧就顶掉红底 ✕，看起来像死亡特效被吃掉。无存活单位同格时行为与原先一致。
        let pos = displayOrder[i];
        const corpseAtPos = team.find(c => c.pos === pos && (c.alive === false || (c.state && isDeadFlag(c))));
        let unit = corpseAtPos || team.find(c => c.pos === pos && c.alive) || team.find(c => c.pos === pos);
        if (unit && !unit.state) unit.state = {};
        if (unit) {
            // _renderFlyMode 是飞撞/子弹时间的纯渲染态（攻击者本身不飞行），优先于 state._flyMode
            //   曾经这里加了 !isHorseUnit(unit) 限制，导致拒马飞撞时飞态渲染被跳过，现对马也生效
            const effectiveFlyMode = getView(unit.uid, '_renderFlyMode') || getAirborneState(unit).mode;
            if (effectiveFlyMode || (unit.state && (unit.state._fsmPhase === 'attached' || unit.state._fsmPhase === 'flying'))) {
                const div = cells[i];
                resetCell(div);
                div.className = 'cell occupied';
                div.dataset.pos = pos;
                div.dataset.uid = unit.uid;
                if (effectiveFlyMode === 'fly') {
                    div.style.background = 'transparent';
                    div.style.border = '2px solid transparent';
                    div.style.boxShadow = 'none';
                } else if (effectiveFlyMode === 'ghost') {
                    // 虚影分支不判眩晕/死亡（与原逻辑一致），只带嘲讽态
                    let roleIcon = getRoleIcon(unit, { isStunned: false, isDead: false, pangTaunting });
                    const ghostAtk = fmtAtk(unit._frozen?.atk !== undefined ? Math.floor(unit._frozen.atk) : Math.floor(getStat(unit,'atk')));
                    const ghostDef = unit._frozen?.def !== undefined ? Math.floor(unit._frozen.def) : Math.floor(getStat(unit,'def'));
                    div.innerHTML = `<span class="cell-icon">${roleIcon}</span><div class="cell-info"><span class="cell-name">${displayNameOf(unit)}</span><span class="cell-stats">攻${ghostAtk} 防${ghostDef} 血${fmtHpText(unit.hp)}</span></div>`;
                    div.style.opacity = '0.5';
                    div.style.background = 'rgba(30,100,255,0.28)';
                    div.style.border = '2px solid rgba(100,150,255,0.6)';
                    div.style.boxShadow = '0 0 12px rgba(100,150,255,0.5)';
                } else if (effectiveFlyMode === 'butterfly' || (unit.state && unit.state._fsmPhase === 'attached')) {
                    const crashMode = GlobalStore.get('crashMode') || 'ghost';
                    if (crashMode === 'fly') {
                        div.innerHTML = '<span class="cell-icon">🦋</span>';
                        div.style.background = 'transparent';
                        div.style.border = '2px solid transparent';
                    } else {
                        div.innerHTML = '<span class="cell-icon">🦋</span><div class="cell-info"><span class="cell-name">蝴蝶</span></div>';
                        div.style.opacity = '0.4';
                        div.style.background = 'rgba(255, 192, 203, 0.15)';
                        div.style.border = '2px solid rgba(255, 105, 180, 0.4)';
                    }
                } else if (effectiveFlyMode === 'spider' || (unit.state && unit.state._fsmPhase === 'flying')) {
                    const crashMode = GlobalStore.get('crashMode') || 'ghost';
                    if (crashMode === 'fly') {
                        div.innerHTML = '<span class="cell-icon">🕷️</span>';
                        div.style.background = 'transparent';
                        div.style.border = '2px solid transparent';
                    } else {
                        div.innerHTML = '<span class="cell-icon">🕷️</span><div class="cell-info"><span class="cell-name">蜘蛛</span></div>';
                        div.style.opacity = '0.4';
                        div.style.background = 'rgba(128, 0, 128, 0.1)';
                        div.style.border = '2px solid rgba(128, 0, 128, 0.4)';
                    }
                }
                slotUnits[i] = null;
                continue;
            }
            // 说不得·布袋：被装在袋里的单位显示布袋标记，不显示本体
            const _bagInfo = (() => {
                if (!store) return null;
                const all = store.getState().units || [];
                for (const u of all) {
                    { const bag = getEffectInstance(u, 'bagTrap'); if (bag && bag.targetUid === unit.uid) return bag; }
                }
                return null;
            })();
            if (_bagInfo) {
                const div = cells[i];
                resetCell(div);
                div.className = 'cell occupied';
                div.dataset.pos = pos;
                div.dataset.uid = unit.uid;
                const bagLabel = _bagInfo.mode === 'protect' ? '布袋（保护）' : '布袋（装敌）';
                div.innerHTML = `<span class="cell-icon">🛍️</span><div class="cell-info"><span class="cell-name">${bagLabel}</span></div>`;
                div.style.opacity = '0.6';
                div.style.background = 'rgba(139,90,43,0.18)';
                div.style.border = '2px solid rgba(139,90,43,0.5)';
                slotUnits[i] = null;
                continue;
            }
            if (unit.state && isDeadFlag(unit)) {
                unit = { ...unit, state: { ...(unit.state || {}), _resting: false, _acted: false, _blocked: false } };
            }
        }
        if (!unit) {
            const div = cells[i];
            resetCell(div);
            div.innerHTML = '<span style="color:#999;">空</span>';
            div.dataset.pos = pos;
            if (renderAdjust) div.classList.add('adjustable');
            if (renderAdjust && selectedPos === pos) div.classList.add('adjust-selected');
            slotUnits[i] = null;
            continue;
        }
        const _storeForFlash = getStore();
        const storeUnit = (_storeForFlash && _storeForFlash.getState) ? _storeForFlash.getState().units.find(u => u.uid === unit.uid) : null;
        const flashVal = getView(unit.uid, '_flash') ?? null;
        let hasFlash = !!flashVal;
        let isDead = (flashVal===FLASH_TYPES.DEAD || !unit.alive || isDeadFlag(unit));
        let isBlocked = (unit.state && unit.state._blocked) || false;
        let isResting = (unit.state && unit.state._resting) || false;
        let isStunned = isControlled(unit);

        // 显示身份（图标/别名/名字色档基准）统一走 render/430
        const { roleIcon, displayName, displayTierM } = resolveGridCellIdentity(unit, { isStunned, isDead, pangTaunting, ctx });
        let latestUnit = unit;
        if (store) {
            const state = store.getState();
            const freshUnit = state.units.find(u => u.uid === unit.uid);
            if (freshUnit) latestUnit = freshUnit;
        }

        // 状态源唯一：攻/防都优先读引擎随 step 下发的本步真值（core/210 frozenValues →
        //   player/506 挂到 store 单位 _frozen）。
        //   V7.1.23：兜底改读「活体单位」getStat(unit)——冲刺/击退/换位这类步内先改属性再重绘时，
        //   store 快照可能慢一拍（_frozen 缺失），读 store 副本会退回建队时初始攻防（老板报「格子显示初始攻防」）。
        const displayAtk = fmtAtk(latestUnit._frozen?.atk !== undefined ? Math.round(latestUnit._frozen.atk) : Math.round(getStat(unit, 'atk')));
        const initAtk = fmtAtk(latestUnit.state._initAtk !== undefined ? Math.round(latestUnit.state._initAtk) : displayAtk);
        const totalChange = displayAtk - initAtk;
        let atkDisplayHtml = `${displayAtk}`;
        if (totalChange > 0) atkDisplayHtml = `<span style="color:var(--c-gain);font-weight:bold;">${displayAtk}</span>`;
        else if (totalChange < 0) atkDisplayHtml = `<span style="color:var(--c-danger);font-weight:bold;">${displayAtk}</span>`;

        const displayDef = latestUnit._frozen?.def !== undefined ? Math.round(latestUnit._frozen.def) : Math.round(getStat(unit, 'def'));
        const initDef = latestUnit.state._initDef !== undefined ? Math.round(latestUnit.state._initDef) : displayDef;
        const totalDefChange = displayDef - initDef;
        let defDisplayHtml = `${displayDef}`;
        if (totalDefChange > 0) defDisplayHtml = `<span style="color:var(--c-gain);font-weight:bold;">${displayDef}</span>`;
        else if (totalDefChange < 0) defDisplayHtml = `<span style="color:var(--c-danger);font-weight:bold;">${displayDef}</span>`;

        let hpPct = unit.alive ? Math.floor((unit.hp / unit.maxHp) * 100) : 0;
        // 红血阈值唯一源 = CONFIG.LOW_HP_THRESHOLD（2026-11-20 统一：血条/圣火令可用门槛共用）
        const RED_PCT = Math.round(CONFIG.LOW_HP_THRESHOLD * 100);
        let hpColorClass = hpPct>70?'hp-text-green':(hpPct>RED_PCT?'hp-text-orange':'hp-text-red');
        let barColor = hpPct>70?'#4caf50':(hpPct>RED_PCT?'#ff9800':'#f44336');
        // 护盾表现（寒离飒蓄力起通用）：血条上叠一层白色半透明，厚度=剩余护盾/最大生命
        // 临时（蓄力）+ 永久（九阳溢出）+ 限时（胡青牛见死不救）三池合计显示
        // V7.1.24：优先读本步真值 _frozen.shield（210 makeStep 冻结三池合计）——原先读快照里的旧盾，
        //   寒离飒蓄力刷盾那一步不刷新，要等下一家行动才补上（老板实测「护盾刷新慢一步」）
        const shieldVal = latestUnit._frozen?.shield !== undefined
            ? latestUnit._frozen.shield
            : getUnitShieldTotal(unit);
        const shieldPct = unit.alive && shieldVal > 0 ? Math.min(100, Math.round((shieldVal / unit.maxHp) * 100)) : 0;
        const shieldHtml = shieldPct > 0 ? `<div style="position:absolute;left:0;right:0;bottom:0;height:${shieldPct}%;background:rgba(255,255,255,0.55);border-top:1px solid rgba(255,255,255,0.85);pointer-events:none;"></div>` : '';
        // 血量文本走 fmtHpText（存活下限 1）；hpPct 仍用引擎原始 hp，宽度不被夹
        let hpDisplayHtml = `${fmtHpText(unit.hp)}`;
        if ((latestUnit.state._initMaxHp !== undefined && latestUnit.state._initMaxHp > 0 && latestUnit.maxHp > latestUnit.state._initMaxHp)) {
            hpDisplayHtml = `<span style="color:var(--c-gain);font-weight:bold;">${fmtHpText(unit.hp)}</span>`;
        }

        // HP 条动画状态更新（目标 pct / 首帧直落 / 需要时启动 tick），返回本帧展示 pct —— 与原先内联段等价
        const displayPct = updateHpDisplay(unit, hpPct);

        // 能量条（2026-12-25）：全员都有奥义（5 人专属 + 其余按职业通用，modules/373）→ 存活单位都显示；
        //   与血条并排的 5px 竖条（青绿渐变、不加粗），满 100 变金色脉冲 + 格子金边（参数真源 CONFIG.ENERGY_ULT）
        const ENERGY_MAX = (CONFIG.ENERGY_ULT && CONFIG.ENERGY_ULT.max) || 100;
        // V7.1.25：优先读本步冻结真值 _frozen.energy（core/210 makeStep），缺失才退回快照 state._energy
        const rawEnergy = latestUnit._frozen?.energy !== undefined
            ? latestUnit._frozen.energy
            : ((latestUnit.state && latestUnit.state._energy) || 0);
        const energyVal = Math.max(0, Math.min(ENERGY_MAX, rawEnergy || 0));
        const energyPct = Math.round((energyVal / ENERGY_MAX) * 100);
        // V7.2.2：满 100 分两种——可立即释放（金色脉冲）/ 满能待发（静态金边，等待附身或攻击时机，unit._energyHold）
        const energyHold = unit.alive && !isDead && energyVal >= ENERGY_MAX && latestUnit._energyHold === true;
        const energyReady = unit.alive && !isDead && energyVal >= ENERGY_MAX && !energyHold;
        const energyBarCls = energyReady ? ' energy-ready' : (energyHold ? ' energy-hold' : '');
        const energyTip = energyVal >= ENERGY_MAX
            ? (energyHold ? '能量已满，等待合适时机自动释放奥义' : '能量已满，自动释放奥义')
            : `能量 ${energyVal}/${ENERGY_MAX}（满 100 自动释放奥义）`;
        const energyHtml = (unit.alive && !isDead)
            ? `<div class="energy-bar-wrap${energyBarCls}" title="${energyTip}" aria-label="${energyTip}"><div class="energy-bar-inner" style="height:${energyPct}%;"></div></div>`
            : '';

        // 判灰认双路：引擎真值 state._acted（步末灌入）+ 视图表镜像 _renderActed（fx 起跳/收尾写，立即生效）
        const actedFlag = (unit.state && isActed(unit)) || getView(unit.uid, '_renderActed');
        let readyClass = (!hasFlash && !actedFlag && unit.alive && !isDead) ? 'ready' : '';
        let actedClass = (!hasFlash && actedFlag && unit.alive && !isDead) ? 'acted' : '';
        const shakeRemain = getShakeRemain(unit.uid);
        let cheerClass = (hasFlash && flashVal === FLASH_TYPES.CHEER && !isDead) ? 'cell-cheer' : '';
        let restingClass = (isBlocked && unit.alive && isResting && !(hasHeroFlag(unit, 'isZhang') && unit.rangedForm) && !isDead) ? 'resting' : '';
        const div = cells[i];
        resetCell(div);
        div.className = `cell occupied ${readyClass} ${actedClass} ${cheerClass} ${restingClass}`;
        if (energyReady) div.classList.add('energy-ready');
        else if (energyHold) div.classList.add('energy-hold');
        // 彭莹玉·双面观音女装期间：只把「未行动」格的淡绿底换成淡粉红（内联样式压过 .cell.ready 的
        //   #d4edda，但不影响 !important 的 resting/fixed-unit/受击闪色）；已行动格保持 acted 原色，
        //   褪装后 readyClass 分支不再命中，底色自动回淡绿。文字/图标/边框/血条一律不动。
        if (readyClass && hasEffectInstance(unit, 'doubleFaceDisguise', { live: true })) div.style.background = '#ffe4ec';
        // 金刚不坏护罩：淡金罩子由 CSS 伪元素画，随格子重绘自动跟随（state 清空即消失）
        // 死亡格不画罩子：毒/反伤/自损不走免疫分支，护罩没被消耗人却死了——红底✕外罩金圈很怪
        if (hasEffectInstance(unit, 'kongJianShield') && !isDead) div.classList.add('has-immune-shield');
        // 消费抖动：只播动画、不续 deadline（等价原内联 runGridShake(div, shakeRemain)）；
        //   若改用 markGridShake 会每帧续 deadline → 抖动在连续 store 重绘下永不停
        if (shakeRemain > 0) applyGridShake(div, shakeRemain);
        if (isDead) { div.setAttribute('data-flash', FLASH_TYPES.DEAD); div.style.transition = 'none'; }
        else if (flashVal) { div.setAttribute('data-flash', flashVal); div.style.transition = 'none'; }
        div.dataset.pos = pos;
        div.dataset.uid = unit.uid;
        if (renderAdjust) {
            if (unit.fixed) div.classList.add('fixed-unit');
            else { div.classList.add('swappable'); if (selectedPos === pos) div.classList.add('adjust-selected'); }
        }
        if (getView(unit.uid, '_phantomFlash')) {
            div.style.animation = 'phantomFlash 0.4s ease-in-out 2';
            setTimeout(() => { div.style.animation = ''; setView(unit.uid, '_phantomFlash', null); }, 800);
        }
        tryHorseSpawnAnim(div, unit);
        let atkStyle = totalChange > 0 ? 'color:var(--c-gain);font-weight:bold;' : '';
        let defStyle = (totalDefChange > 0 || (latestUnit.state._fortifyStacks || 0) > 0) ? 'color:var(--c-gain);font-weight:bold;' : '';
        let hpStyle = '';
        // 技能/状态/海克斯图标列 + 名字色档 + 名额裁剪统一走 render/430
        const nameHtml = buildGridCellNameHtml({
            unit, latestUnit, ctx, team, allyTeam, activeBuffs, doubleStrikeUid, camp, displayName, displayTierM
        });
        div.innerHTML = `<span class="cell-icon">${isBlocked && unit.alive && isResting && !(hasHeroFlag(unit, 'isZhang') && unit.rangedForm) && !isDead && !hasEffectInstance(unit, 'noRestMark') ? '😴' : roleIcon}</span><div class="cell-info">${nameHtml}<span class="cell-stats">攻<span style="${atkStyle}">${atkDisplayHtml}</span> 防<span style="${defStyle}">${defDisplayHtml}</span> <span class="${hpColorClass}" style="${hpStyle}">血${hpDisplayHtml}</span></span></div>${energyHtml}<div class="hp-bar-wrap"><div class="hp-bar-inner" id="hpbar-${unit.uid}" style="height:${displayPct}%;background:${barColor};"></div>${shieldHtml}</div>`;
        if (isDead) {
            let deadMark = document.createElement('span'); deadMark.className = 'dead-mark'; deadMark.textContent = '✕'; div.appendChild(deadMark);
            div.style.transform = 'scale(0.8)'; div.style.opacity = '0.9';
        }
        if (isBlocked && unit.alive && isResting && !(hasHeroFlag(unit, 'isZhang') && unit.rangedForm) && !isDead && !hasEffectInstance(unit, 'noRestMark')) {
            let zzz = document.createElement('div'); zzz.className = 'zzz-mark'; zzz.innerHTML = '<span>z</span><span>Z</span><span>Z</span>'; div.appendChild(zzz);
        }
        // 灭绝师太的出手计数不再走格子徽章（顶个红底数字太丑），
        //   改由 fx 层在她头顶飘出「壹/貳/參」气泡消散（信号 fx:mejueCount，见 fx/610）
        div.style.cursor = 'pointer';
        // click 已在 ensureGridCells 一次性绑定，这里只登记当前单位供回调取用
        slotUnits[i] = unit;
    }
}

export function updateGridUI() {
    renderGrid('enemyGrid', CAMP_TYPES.ENEMY);
    renderGrid('allyGrid', CAMP_TYPES.ALLY);
    // 寒离飒蓄力扇形：两网格都渲完后发信号，由 fx/610 订阅转给 fx/612 画（原先是本层直接 import fx/612）。
    //   ① 本层不得直接调 fx：render → fx 是反向依赖（铁律第 6 条），改成发信号后方向变为 render → infra ← fx。
    //   ② 触发点必须留在渲染之后（扇形读的是刚渲好的格子坐标），所以不能改成「fx 自己订阅 store」——
    //      同一个 store 变化下多个订阅者的回调顺序不保证渲染先完成，会拿到 null 坐标。
    const st = getStore();
    if (st && st.getState) eventBus.emit(FX_SIGNALS.GRID_RENDERED, { units: st.getState().units });

    if (!_subscribed) {
        const store = getStore();
        if (store) {
            store.subscribe(() => {
                renderGrid('enemyGrid', CAMP_TYPES.ENEMY);
                renderGrid('allyGrid', CAMP_TYPES.ALLY);
            });
            _subscribed = true;
        }
    }
}