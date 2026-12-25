// render/403-grid-render.js — 战场九宫格渲染主循环（camp/team 装配 + buff 图标 + 展示层合成）
// 预估字节数：约 36.2 KB（38058 字节）
// V7.1.24 | 2026-12-16 格子护盾条改读本步真值 _frozen.shield（210 makeStep 已冻结三池合计）：
//   原先读界面快照里的旧盾，寒离飒蓄力刷盾那一步不刷新，要等下一家行动才补上
// V7.1.25 | 2026-12-16 状态图标 🦠/🌿/👗 与计数胶囊改读本步真值 _frozen.badge（210 已冻结）：
//   原先读快照 state，图标/胶囊同样晚一步
// V7.1.26 | 2026-12-23 补版本日志行（VER 早已抬到 7.1.26，日志只到 7.1.25，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
export const VER = 'render/403-grid-render.js V7.1.26';
import { isHorseUnit, isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';
import { hasEffectInstance } from '../core/248-effect-instances.js';

import { getUnitCol, getUnitRow, getAuraBonuses, fmtHpText, fmtAtk } from '../infra/102-core-utils.js';
import { eventBus } from '../infra/101-event-bus.js';
import { getDodgeRules } from '../core/221-registry-dodge.js';
import { CONFIG, getSkillDesc, isNamedCharacter, hasSkills } from '../core/201-config-5v5-test.js';
import { baseHeroName } from '../core/202-unit.js';
import { GlobalStore, getPlayerContext, getSideUnits } from '../infra/104-global-store.js';
import { FLASH_TYPES, CAMP_TYPES, ROLE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { getStat, getTimedShieldTotal } from '../core/214-battle-shared.js';
import { computeBuffStats } from '../core/204-buff-system.js';
import { clock } from '../infra/103-clock.js';
import { getView, setView } from '../infra/110-view-sheet.js';
import { getRoleIcon, displayNameOf, getNameColorTier } from './414-role-cards.js';

import {
    ensureGridCells, resetCell, getSlotUnits, updateHpDisplay, getShakeRemain,
    tryHorseSpawnAnim, clearGridCells, applyGridShake
} from './405-grid-cells.js';
import { buildCountBadge, getDodgeBreakdown, isUnitBenefitedByBuff } from './404-grid-badges.js';
import { isControlled } from '../core/218-state-keys.js';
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
        const corpseAtPos = team.find(c => c.pos === pos && (c.alive === false || (c.state && c.state._isDead)));
        let unit = corpseAtPos || team.find(c => c.pos === pos && c.alive) || team.find(c => c.pos === pos);
        if (unit && !unit.state) unit.state = {};
        if (unit) {
            // _renderFlyMode 是飞撞/子弹时间的纯渲染态（攻击者本身不飞行），优先于 state._flyMode
            //   曾经这里加了 !isHorseUnit(unit) 限制，导致拒马飞撞时飞态渲染被跳过，现对马也生效
            const effectiveFlyMode = getView(unit.uid, '_renderFlyMode') || (unit.state && unit.state._flyMode);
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
                    if (u.state && u.state._inBag && u.state._inBag.targetUid === unit.uid) return u.state._inBag;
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
            if (unit.state && unit.state._isDead) {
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
        let isDead = (flashVal===FLASH_TYPES.DEAD || !unit.alive || unit.state._isDead);
        let isBlocked = (unit.state && unit.state._blocked) || false;
        let isResting = (unit.state && unit.state._resting) || false;
        let isStunned = isControlled(unit);

        // 改查名片表（原为本地 7 分支 if/else 链）
        //   表迁 render/414：import 由 ui/69 改 ./414-role-cards.js，切断 render→ui 反向依赖
        //   顺序/回落与原先完全一致：😵 > 无忌(非远程)⚔️ > 拒马🐴 > 小昭·姊🦋 > 幼狮🐱 > 胖远桥嘲讽🐷 > 职业图标
        let roleIcon = getRoleIcon(unit, { isStunned, isDead, pangTaunting });

        let displayName = displayNameOf(unit);
        // 格子显示别名收口在 render/414：金毛狮王谢逊 →「金毛狮王」（全名 5 字挤爆格子）；
        // 灭绝师太 →「灭绝」：4 字名 + 出手计数徽章 + logo 挤爆格子宽度被 ellipsis 截断，
        //   缩短后 logo 能完整露出（上限仍是 2 个，本改动只是不再被截掉）。日志/弹窗/战报仍用全名
        if (unit.isMieJueShiTai) displayName = '灭绝';
        // 名字颜色分档（老板拍板 黑蓝紫金）：m≥112 金（boss 档）、m≥107 紫（精英）、m≥104 且具名 蓝（弱精英）、其余黑。
        //   张无忌/灭绝 m115 原描金特判天然并入金档；成昆幻影跟随被模仿者的 m（跟 displayName 同口径换算，不剧透本体档位）。
        let displayTierM = unit.m || 0;
        let phantomGiven = false;   // 幻影伪装是否真的接管了名字（目标找不到时不接管，回落成昆）
        if (unit.isChengKun && unit.state && unit.state._phantomTarget) {
            const allUnits = getSideUnits(ctx, 'allyTeam').concat(getSideUnits(ctx, 'enemyTeam'));
            const mimicTarget = allUnits.find(u => u.uid === unit.state._phantomTarget);
            if (mimicTarget) {
                displayName = displayNameOf(mimicTarget);
                displayTierM = mimicTarget.m || 0;
                roleIcon = mimicTarget.role===ROLE_TYPES.WARRIOR?'⚔️':(mimicTarget.role===ROLE_TYPES.DEFENDER?'🛡️':(mimicTarget.role===ROLE_TYPES.RANGED?'🏹':(mimicTarget.role===ROLE_TYPES.JAVELIN?'🪠':'🦅')));
                phantomGiven = true;
            }
        }
        // 圆真现原形 → 真变身：实体已是成昆（内部 name 仍「少林圆真」，机制声明按它克隆），显示名单独走这层。
        //   幻影伪装激活时被模仿者名字优先（2026-11-15 老板拍板：格子全跟随对面名字+技能logo，不露成昆本体）。
        //   伪装目标已死/查不到 → 回落成昆（2026-11-18 老板拍板：现原形后就是成昆，不再显示少林圆真）。
        if (unit.state && unit.state._displayName && !phantomGiven) displayName = unit.state._displayName;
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
            : (unit.state._shield || 0) + (unit.state._permShield || 0) + getTimedShieldTotal(unit);
        const shieldPct = unit.alive && shieldVal > 0 ? Math.min(100, Math.round((shieldVal / unit.maxHp) * 100)) : 0;
        const shieldHtml = shieldPct > 0 ? `<div style="position:absolute;left:0;right:0;bottom:0;height:${shieldPct}%;background:rgba(255,255,255,0.55);border-top:1px solid rgba(255,255,255,0.85);pointer-events:none;"></div>` : '';
        // 血量文本走 fmtHpText（存活下限 1）；hpPct 仍用引擎原始 hp，宽度不被夹
        let hpDisplayHtml = `${fmtHpText(unit.hp)}`;
        if ((latestUnit.state._initMaxHp !== undefined && latestUnit.state._initMaxHp > 0 && latestUnit.maxHp > latestUnit.state._initMaxHp)) {
            hpDisplayHtml = `<span style="color:var(--c-gain);font-weight:bold;">${fmtHpText(unit.hp)}</span>`;
        }

        // HP 条动画状态更新（目标 pct / 首帧直落 / 需要时启动 tick），返回本帧展示 pct —— 与原先内联段等价
        const displayPct = updateHpDisplay(unit, hpPct);

        // 能量条（2026-12-25）：仅持有奥义的角色显示（张无忌/韦一笑/小昭·姊/小昭·妹/空智）；
        //   与血条并排的 5px 竖条（青绿渐变、不加粗），满 100 变金色脉冲 + 格子金边（参数真源 CONFIG.ENERGY_ULT）
        const ENERGY_MAX = (CONFIG.ENERGY_ULT && CONFIG.ENERGY_ULT.max) || 100;
        const hasEnergyUlt = !!(unit.isZhang || unit.isWei || unit.isXiaoZhaoSister || isXiaoZhaoBrotherUnit(unit) || unit.isKongZhi);
        const energyVal = Math.max(0, Math.min(ENERGY_MAX, (latestUnit.state && latestUnit.state._energy) || 0));
        const energyPct = Math.round((energyVal / ENERGY_MAX) * 100);
        const energyReady = hasEnergyUlt && unit.alive && !isDead && energyVal >= ENERGY_MAX;
        const energyHtml = (hasEnergyUlt && unit.alive && !isDead)
            ? `<div class="energy-bar-wrap${energyReady ? ' energy-ready' : ''}"><div class="energy-bar-inner" style="height:${energyPct}%;"></div></div>`
            : '';

        // 判灰认双路：引擎真值 state._acted（步末灌入）+ 视图表镜像 _renderActed（fx 起跳/收尾写，立即生效）
        const actedFlag = (unit.state && unit.state._acted) || getView(unit.uid, '_renderActed');
        let readyClass = (!hasFlash && !actedFlag && unit.alive && !isDead) ? 'ready' : '';
        let actedClass = (!hasFlash && actedFlag && unit.alive && !isDead) ? 'acted' : '';
        const shakeRemain = getShakeRemain(unit.uid);
        let cheerClass = (hasFlash && flashVal === FLASH_TYPES.CHEER && !isDead) ? 'cell-cheer' : '';
        let restingClass = (isBlocked && unit.alive && isResting && !(unit.isZhang && unit.rangedForm) && !isDead) ? 'resting' : '';
        const div = cells[i];
        resetCell(div);
        div.className = `cell occupied ${readyClass} ${actedClass} ${cheerClass} ${restingClass}`;
        if (energyReady) div.classList.add('energy-ready');
        // 彭莹玉·双面观音女装期间：只把「未行动」格的淡绿底换成淡粉红（内联样式压过 .cell.ready 的
        //   #d4edda，但不影响 !important 的 resting/fixed-unit/受击闪色）；已行动格保持 acted 原色，
        //   褪装后 readyClass 分支不再命中，底色自动回淡绿。文字/图标/边框/血条一律不动。
        if (readyClass && hasEffectInstance(unit, 'doubleFaceDisguise', { live: true })) div.style.background = '#ffe4ec';
        // 金刚不坏护罩：淡金罩子由 CSS 伪元素画，随格子重绘自动跟随（state 清空即消失）
        // 死亡格不画罩子：毒/反伤/自损不走免疫分支，护罩没被消耗人却死了——红底✕外罩金圈很怪
        if (unit.state && unit.state._immuneShield && !isDead) div.classList.add('has-immune-shield');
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
        let buffIcons = '';
        if (ctx) {
            // 各阵营只显示自己的海克斯图标（buff.target 定归属，历史无 target 的归明教）
            const campBuffs = activeBuffs.filter(b => camp === CAMP_TYPES.ALLY
                ? (b.target === CAMP_TYPES.ALLY || !b.target)
                : b.target === camp);
            if (campBuffs.length) {
                let iconMap = {};
                campBuffs.forEach(b => {
                    let info = CONFIG.BUFFS ? CONFIG.BUFFS[b.key] : null;
                    if (info && info.icon && isUnitBenefitedByBuff(unit, b.key, team, doubleStrikeUid, campBuffs)) {
                        iconMap[info.icon] = (iconMap[info.icon] || 0) + 1;
                    }
                });
                buffIcons = Object.entries(iconMap).map(([icon, count]) => icon + (count > 1 ? 'x' + count : '')).join(' ');
            }
        }
        // 三渡阵位/个人技 logo：2 号位严阵以待 🛡️、渡难流云身法 💨
        //   两者都是单位自身 addMod/闪避规则，不在团队 activeBuffs 里，buffIcons 原本永远空着（老板报"没有 logo"）
        if (unit.alive && unit.state) {
            const sanDuIcons = [];
            if (unit.state._sanDuFortify && !buffIcons.includes('🛡️')) sanDuIcons.push('🛡️');
            if (unit.state._sanDuLiuYun && !buffIcons.includes('💨')) sanDuIcons.push('💨');
            // 渡劫·概率连击：不走轮盘抽签，step.doubleStrikeUid 里没有他，2.1.1 起用常驻旗补 ⚡
            if (unit.state._sanDuDoubleStrike && !buffIcons.includes('⚡')) sanDuIcons.push('⚡');
            if (sanDuIcons.length) buffIcons = (buffIcons ? buffIcons + ' ' : '') + sanDuIcons.join(' ');
        }
        // 小昭·妹永久海克斯 logo（老板需求）：有全局激活海克斯优先显示全局（上面 buffIcons 已填）；
        //   全局缺位时补她账本里「最新的」一个受益永久海克斯图标（_permanentBuffs 按获得顺序 push，队尾即最新）。
        //   carry/双击的永久效果直接挂妹自身（modules/323 给 bro addMod / 妹双击），不受 5 号位判定限制，恒显示。
        if (!buffIcons && isXiaoZhaoBrotherUnit(unit) && Array.isArray(unit.state._permanentBuffs)) {
            const perms = unit.state._permanentBuffs;
            for (let bi = perms.length - 1; bi >= 0; bi--) {
                const pk = perms[bi].key;
                const info = CONFIG.BUFFS ? CONFIG.BUFFS[pk] : null;
                let ok;
                if (pk === BUFF_TYPES.CARRY || pk === BUFF_TYPES.DOUBLE_STRIKE) ok = true;
                else if (pk === BUFF_TYPES.HOLY_FLAME) {
                    // 永久圣火令改命中制（core/215），账本里的旧 cols/rows 不作数，读每回合重画的 _xiaoHolyFlame
                    const hfDraw = unit.state._xiaoHolyFlame;
                    ok = !!hfDraw && ((hfDraw.rows || []).includes(getUnitRow(unit.pos))
                        || (hfDraw.cols || []).includes(getUnitCol(unit.pos)));
                } else ok = isUnitBenefitedByBuff(unit, pk, team, unit.uid, perms);
                if (info && info.icon && ok) { buffIcons = info.icon; break; }
            }
        }
        let atkStyle = totalChange > 0 ? 'color:var(--c-gain);font-weight:bold;' : '';
        let defStyle = (totalDefChange > 0 || (latestUnit.state._fortifyStacks || 0) > 0) ? 'color:var(--c-gain);font-weight:bold;' : '';
        let hpStyle = '';
        // 小昭姊/妹的身份已由左侧 roleIcon（🦋/🕷️）承担，名字后不再重复挂
        // 张三丰：进入严阵以待阶段后挂图标——他的严阵以待是组件自身 addMod（不走团队 buff），
        // activeBuffs 里没有 fortify，格子上原本毫无提示。
        // 去重：团队严阵以待在场时他作为防战已吃到团队版，buffIcons 里必有 🛡️，此处不再重复出。
        let eliteSkillIcon = (unit.isZhouZhiruo && unit.state._kuaiLeStack && unit.state._kuaiLeStack.length > 0) ? ' 💖'
            : (unit.isSongQingshu && getView(unit.uid, '_hasXingFen')) ? ' 💗'
            : (unit.isZhangSanfeng && unit.alive && unit.state._tenRoundFired && !buffIcons.includes('🛡️')) ? ' 🛡️'
            // 寒离飒蓄力：格子挂沙漏标记（蓄力中/已起手两态同图标）
            : (unit.isHanLiSa && (unit.state._hlsCharging || 0) > 0) ? ' ⏳'
            : '';
        if (!eliteSkillIcon) {
            const sisterHost = allyTeam.find(a => a.isXiaoZhaoSister && a.alive && a.state._butterflyHost === unit.uid);
            if (sisterHost) eliteSkillIcon = ' 🦋';
        }
        if (unit.isChengKun && unit.state && unit.state._phantomTarget) eliteSkillIcon += ' 🎭';
        // 寒毒统一图标（2026-11-19 老板拍板）：玄冥毒 / 寒离飒寒冰神掌 / 蹦蹦寒毒三种来源可同时挂，
        //   格子上只出一个 ❄️（旧版每源各拼一个，会看到两三个雪花）
        if ((unit.state._xuanmingPoison && unit.state._xuanmingPoison.remaining > 0)
            || (unit.state._hlsHanDu && unit.state._hlsHanDu.remaining > 0)
            || (unit.state._bengHanDu && unit.state._bengHanDu.remaining > 0)
            || (unit.state._baiGuHanDu && unit.state._baiGuHanDu.remaining > 0)) {
            eliteSkillIcon += ' ❄️';
        }
        // 防化弟子：拦毒补给 aura 单位 → 🧪 常驻徽标；任一单位 1 秒内被奶过 → 闪 🧪（2026-12-01）
        if (unit.name === '防化弟子' && unit.alive) eliteSkillIcon += ' 🧪';
        if (unit.state._antiPoisonPulse && Date.now() - unit.state._antiPoisonPulse < 1000) eliteSkillIcon += ' 🧪';
        // 班淑娴·妒心奇毒（_duJiPoison）：🦠 常驻标记，与防化弟子的 🧪 区分开。
        //   技能图标先于海克斯图标入列（下方 logoList），2 个名额上限时天然排在普通海克斯之前。
        //   毒状态是 { defDown:{layers,rounds}, atkDown:{layers,rounds} } 双层结构、顶层无 rounds；
        //   旧写法读顶层 .rounds 恒 undefined，🦠 从上线起一次没出过（2026-12-14 修）
        // V7.1.25：毒/回春/女装三个图标改读本步真值 _frozen.badge（210 makeStep 冻结），
        //   原先读快照 state，图标同样会晚一步（与护盾同源问题）
        const badgeFrozen = latestUnit._frozen?.badge;
        const duJiState = unit.state._duJiPoison;
        const duJiActive = badgeFrozen ? badgeFrozen.duJiActive
            : !!(duJiState && ((duJiState.defDown && duJiState.defDown.rounds > 0)
                || (duJiState.atkDown && duJiState.atkDown.rounds > 0)));
        if (duJiActive) eliteSkillIcon += ' 🦠';
        // 唐文亮·回春术层标记（老板需求）：🌿——不然看不出他攒着回血；层数不再显示（格子放不下），
        //   具体几层看战报行「回春术+N」
        const hasHcStacks = badgeFrozen ? badgeFrozen.hasHcStacks
            : (Array.isArray(unit.state._hcStacks) && unit.state._hcStacks.length > 0);
        if ((unit.isTangWenLiang || unit.isKongtongDisciple) && hasHcStacks) {
            eliteSkillIcon += ' 🌿';
        }

        // 彭莹玉·双面观音：女装期间（_crossdressRounds > 0）技能图标槽挂 👗 状态标记，
        //   名字保持本名不动；褪装（回合归零）图标自动消失
        const crossdressNow = badgeFrozen ? badgeFrozen.crossdress : hasEffectInstance(unit, 'doubleFaceDisguise', { live: true });
        if (crossdressNow) eliteSkillIcon += ' 👗';

        let logoList = [];
        // 金刚不坏护罩优先占位（状态性，可挂在任意单位身上；放最前避免被 buff 图标挤掉）
        if (unit.state && unit.state._immuneShield) logoList.push('🔔');
        // 周颠·癫：强制置顶（只要预算>0就绝对能看到）；多来源共存时带份数（周颠一份 / 偷·空智一份…）
        if (unit.state._isCrazy) {
            const crazyCount = Object.keys(unit.state._crazySources || {}).length;
            logoList.push(crazyCount > 1 ? `🤪×${crazyCount}` : '🤪');
        }
        
        // 技能图标按 emoji 逐个入队（老板 2026-11-27 钉死）：🦋🎭 就是 2 个图标、必须吃满 2 个名额，
        //   不允许"合并成 1 格再额外挂 1 个海克斯"——名字后面最多就是 2 个图标。
        if (eliteSkillIcon) {
            eliteSkillIcon.trim().split(/\s+/).filter(Boolean).forEach(ic => logoList.push(ic));
        }
        // 背水一战已触发（整局仅一次，含妹永久版）：紧跟在技能图标之后、海克斯图标之前。
        //   ⚠️ 不能追加到末尾：logoBudget 只留前 2 个（带计数胶囊只留 1 个），实战角色普遍有
        //   ≥2 个海克斯图标，追加末尾 100% 被 slice 截掉（V7.1.4 真机不可见的根因）。
        //   技能图标仍排第一；🩸 只挤海克斯/杂项，不反过来挤技能图标。图标读 content 配置防漂移。
        if (unit.state._lastStandTriggered || unit.state._brotherLastStandTriggered) {
            const lsIcon = (CONFIG.BUFFS && CONFIG.BUFFS.lastStand && CONFIG.BUFFS.lastStand.icon) || '🩸';
            logoList.push(lsIcon);
        }
        if (buffIcons) buffIcons.split(/\s+/).forEach(ic => { if (ic) logoList.push(ic); });
        // 何太冲重做 V3：两个「状态标记」压到 logoList 末尾——V6.5.5 的「最多留最新 2 个」按尾部优先，
        //   放末尾才能保证这两个老板点名要看的标记不会被 buff 图标挤掉：
        //   ① 🎯 箭靶标记：带标单位（_heMarkRounds > 0，何太冲命中挂标/刷新，整场存活 3 回合）；
        //   ② ☯ 两仪连接：已结连且搭档仍在场的一方（_liangyiPartnerUid 指向存活同伴）。
        //   ③ 🔻 摄魂降攻：挂有 group:'soulDrain' 的 atk 词条（ttl:'round' 每回合重挂），随降攻生灭。
        if (unit.state._heMarkRounds > 0) logoList.push('🎯');
        if (unit.state._liangyiPartnerUid && getSideUnits(ctx, unit.camp === CAMP_TYPES.ALLY ? 'allyTeam' : 'enemyTeam').some(u => u.alive && u.uid === unit.state._liangyiPartnerUid)) logoList.push('☯');
        if ((unit._mods && unit._mods.atk ? unit._mods.atk : []).some(m => m.group === 'soulDrain')) logoList.push('🔻');
        // 杨逍改版：点穴眩晕走角色图标 😵（getRoleIcon），此处只挂 ❌ 禁疗（截脉中：治疗/吸血回复减半）
        if (unit.state._jinMai && unit.state._jinMai.rounds > 0) logoList.push('❌');

        // 名字颜色分档收口：
        //   绿档 = 带有技能的 M100 角色（说不得、周颠、武当莲舟、峨眉素问等）
        //   金/紫/蓝 = 对应的精英/弱精英档位
        //   黑 = 无技能普通杂兵
        // 名字色档：唯一判据在 render/414 的 getNameColorTier（格子与冲刺克隆体共用同一套）
        const nameTier = getNameColorTier(displayName, displayTierM);
        let compressName = false;
        let displayLogos = logoList.slice();
        if (displayName.length >= 5) compressName = true;
        // 计数胶囊（灭绝 2/3、唐文亮 1/7、张无忌 1/3）也算一个 logo 名额：
        //   原先它白占宽度不进上限，3 字名 + 胶囊 + 2 个 logo 会把格子撑爆。
        //   注意 slice(-0) 会返回整个数组，必须单独处理 budget<=0。
        // 名额口径（老板 2026-11-27 钉回）：最多 2 个；有计数胶囊时胶囊占 1 格、只留 1 个。
        //   同日 5891867a 曾把 2 改 3（起因「反伤弟子 3 个只显示 2 个」），老板复查后要求恢复 2 个上限。
        const countBadgeHtml = buildCountBadge(latestUnit);
        const logoBudget = 2 - (countBadgeHtml ? 1 : 0);
        if (logoBudget <= 0) displayLogos = [];
        else if (displayLogos.length > logoBudget) {
            // 因为前面已经按优先级（精英 M 值大小 → 海克斯 → 杂项）排好了序，直接保留最前面的 N 个即可。
            displayLogos = displayLogos.slice(0, logoBudget);
        }
        let nameHtml;
        if (compressName) {
            let logoHtml = displayLogos.slice().reverse().join(' ');
            nameHtml = `<span class="cell-name ${nameTier} cell-name-long">${displayName}${countBadgeHtml}${logoHtml ? '<span class="cell-logo">' + logoHtml + '</span>' : ''}</span>`;
        } else if (displayLogos.length < logoList.length) {
            nameHtml = `<span class="cell-name ${nameTier}">${displayName}${countBadgeHtml}${displayLogos.length ? ' ' + displayLogos.join(' ') : ''}</span>`;
        } else {
            // 修 ☯/🎯/🔻 隐形：短名分支原先只拼 eliteSkillIcon+buffIcons，logoList 里的状态标记不消费
            nameHtml = `<span class="cell-name ${nameTier}">${displayName}${countBadgeHtml}${displayLogos.length ? ' ' + displayLogos.join(' ') : ''}</span>`;
        }
        div.innerHTML = `<span class="cell-icon">${isBlocked && unit.alive && isResting && !(unit.isZhang && unit.rangedForm) && !isDead && !(unit.state && unit.state._noRestMark) ? '😴' : roleIcon}</span><div class="cell-info">${nameHtml}<span class="cell-stats">攻<span style="${atkStyle}">${atkDisplayHtml}</span> 防<span style="${defStyle}">${defDisplayHtml}</span> <span class="${hpColorClass}" style="${hpStyle}">血${hpDisplayHtml}</span></span></div><div class="hp-bar-wrap"><div class="hp-bar-inner" id="hpbar-${unit.uid}" style="height:${displayPct}%;background:${barColor};"></div>${shieldHtml}</div>${energyHtml}`;
        if (isDead) {
            let deadMark = document.createElement('span'); deadMark.className = 'dead-mark'; deadMark.textContent = '✕'; div.appendChild(deadMark);
            div.style.transform = 'scale(0.8)'; div.style.opacity = '0.9';
        }
        if (isBlocked && unit.alive && isResting && !(unit.isZhang && unit.rangedForm) && !isDead && !(unit.state && unit.state._noRestMark)) {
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