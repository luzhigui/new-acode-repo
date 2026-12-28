import { getStateBaseAtk, getStateBaseDef, getStateBaseMaxHp, setStateBaseAtk, setStateBaseDef, setStateBaseMaxHp, setStateOriginalPos } from '../core/260-state-accessors.js';
// modules/359-battle-init-finalize.js — 建队收尾：存档还原、dev 强制补挂、fixedStats 锁值、两仪/站位校正与存档单位重建
// 预估字节数：约 10 KB
// V1.1.0 | 2026-12-27 线B：建队属性直写收口 withStatWrite（两处）。原 V1.0.0 2026-12-23 从 modules/330-battle-init.js 拆出收尾段（RNG 消耗顺序与原地逐字一致）
export const VER = 'modules/359-battle-init-finalize.js V1.1.0';
import { setHeroFlag } from '../core/202-unit.js';
import { setUnitKind, UNIT_KINDS } from '../core/232-unit-kind.js';

import { CONFIG, getGameData } from '../core/201-config-5v5.js';
import { withStatWrite } from '../core/214-battle-shared.js';
import { Unit, applyHeroFlags, getRoleBonus } from '../core/202-unit.js';
import { CAMP_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { readAllyLineup } from './354-ally-lineup-store.js';

const C = CONFIG;

// 建队收尾：输入建队中间态，返回还原/校正后的双方阵容（不改调用方 RNG 消耗顺序）。
export function finalizeBattleTeams({ allyTeam, enemyTeam, currentStage, _rng, weakAllyForced, forceWeakElite, mingWeakPool, pushWeakElite, forceMingUnit, pushForcedMingUnit }) {
// 我方阵容存档（2026-11-19 老板拍板）：只存「单位名单 + 站位」，海克斯仍随机。
//   建队抽完签后按存档重建我方名单（属性照常随机掷），下一局沿用同一套精英与站位。
//   拒马/召唤物不入档；联机从机由房主下发阵容，不会走到这里。
const _preset = readAllyLineup();
// 存档按关卡隔离（2026-12-16）：存档记录了保存时的关卡，换关后不再还原，
//   否则第1关会整队还原出第6关的敌方精英（张三丰/成昆/班淑娴混进第1关，体检判「来源不明」）。
//   旧档没存 stage（undefined）时保持原行为。
const _presetStageOk = !(_preset && typeof _preset.stage === 'number' && _preset.stage !== currentStage);
if (_presetStageOk && _preset && _preset.units.length) {
    const built = buildAllyFromLineup(_preset.units, _rng);
    if (built.length) { allyTeam.length = 0; allyTeam.push(...built); }
}
// 对面六大派也按存档还原（2026-11-20 老板拍板）：两边一起存、一起用；旧档无 enemyUnits 则对面照常随机
if (_presetStageOk && _preset && Array.isArray(_preset.enemyUnits) && _preset.enemyUnits.length) {
    const builtEnemy = buildEnemyFromLineup(_preset.enemyUnits, _rng);
    if (builtEnemy.length) { enemyTeam.length = 0; enemyTeam.push(...builtEnemy); }
}

// dev 强制补挂（2026-11-29）：阵容存档还原会整队覆盖 allyTeam，把上面的 dev 强制角色冲掉。
//   这里在存档还原之后再执行一次，保证 _forceWeakElite / _forceMingUnit 指定角色在任何关卡、任何存档下都必出；
//   满 5 人时顶掉末位并继承其站位（站位环节在上面已跑完，不能再依赖它补位）。
const devSlotVictim = () => (allyTeam.length >= 5 ? allyTeam[allyTeam.length - 1] : null);
if (weakAllyForced && !allyTeam.some(u => u.name === forceWeakElite)) {
    const w = mingWeakPool.find(x => x.name === forceWeakElite);
    if (w) pushWeakElite(w, devSlotVictim());
}
if (forceMingUnit) pushForcedMingUnit(forceMingUnit, devSlotVictim());

// content.fixedStats：跳过掷点、直接锁死攻/防/血（炎魔狮王 28/28/288）。
//   放在阵容存档还原之后，两条建队路径（正常生成 / 存档还原）都能吃到。
for (const u of enemyTeam) {
    const fs = getGameData().characters?.[u.name]?.fixedStats;
    if (!fs) continue;
    withStatWrite(u, () => { u.atk = fs.atk; u.def = fs.def; u.maxHp = fs.maxHp; u.hp = fs.maxHp; });
    setStateBaseAtk(u, fs.atk); setStateBaseDef(u, fs.def); setStateBaseMaxHp(u, fs.maxHp);
    u.state._initAtk = fs.atk; u.state._initDef = fs.def; u.state._initMaxHp = fs.maxHp;
}

// 两仪剑阵（2026-11-29 老板拍板）：班淑娴与何太冲同场 → 何太冲必战士、班淑娴必远程。
//   角色可能在抽签/混入/存档还原任意路径落定，故统一在建队末尾校正；只换职业并补差价，
//   掷骰次数照旧消耗（RNG 契约不因此改变）。
{
    const heTC = enemyTeam.find(u => u.name === '何太冲');
    const banSX = enemyTeam.find(u => u.name === '班淑娴');
    if (heTC && banSX) {
        const forceRole = (u, role) => {
            if (u.role === role) return;
            const from = getRoleBonus(u.role), to = getRoleBonus(role);
            const dAtk = to.atk - from.atk, dDef = to.def - from.def, dMax = to.maxHp - from.maxHp;
            withStatWrite(u, () => { u.atk += dAtk; u.def += dDef; u.maxHp += dMax; });
            u.hp = Math.min(u.hp + Math.max(0, dMax), u.maxHp);
            setStateBaseAtk(u, getStateBaseAtk(u) + (dAtk)); setStateBaseDef(u, getStateBaseDef(u) + (dDef)); setStateBaseMaxHp(u, getStateBaseMaxHp(u) + (dMax));
            u.state._initAtk += dAtk; u.state._initDef += dDef; u.state._initMaxHp += dMax;
            u.role = role;
        };
        forceRole(heTC, ROLE_TYPES.WARRIOR);
        forceRole(banSX, ROLE_TYPES.RANGED);
        // 站位交错位由下方「六大派站位通用校正」统一按职业档位处理（2026-12-16 老板口径：不写死个人）
    }
}

// ── 六大派站位通用校正（2026-12-16 老板口径：只约束六大派，按职业档位通用纠正，不写死个人）──
//   位置分档：前排 1~3 / 中排 4~6 / 后排 7~9。
//   职业合理区：近战（防战 / 战士）1~6；远程系（远程 / 飞行）4~9。
//   唯一要纠的错位形态：近战被摆到 7~9 后排，同时远程系被摆到 1~6 前中排 → 两两互换。
//   每条交换都是「一个站错后排的近战 ↔ 一个站错前中排的远程」，不产生新的不合理。
//   不消耗随机数（RNG 契约不变）；张三丰锁 1 号位是防战，天然不参与。
{
    const MID_FRONT = [1, 2, 3, 4, 5, 6];
    const BACK = [7, 8, 9];
    const isMelee = (r) => r === ROLE_TYPES.DEFENDER || r === ROLE_TYPES.WARRIOR;
    const isRangedSchool = (r) => r === ROLE_TYPES.RANGED || r === ROLE_TYPES.FLYER;
    const meleeInBack = enemyTeam
        .filter(u => isMelee(u.role) && BACK.includes(u.pos))
        .sort((a, b) => a.pos - b.pos);
    const rangedInFront = enemyTeam
        .filter(u => isRangedSchool(u.role) && MID_FRONT.includes(u.pos))
        .sort((a, b) => a.pos - b.pos);
    const pairs = Math.min(meleeInBack.length, rangedInFront.length);
    for (let i = 0; i < pairs; i++) {
        const melee = meleeInBack[i], ranged = rangedInFront[i];
        const meleePos = melee.pos, rangedPos = ranged.pos;
        melee.pos = rangedPos; setStateOriginalPos(melee, rangedPos);
        ranged.pos = meleePos; setStateOriginalPos(ranged, meleePos);
    }
}


    return { allyTeam, enemyTeam };
}

// 按存档名单重建单位（双方通用，2026-11-20）：属性仍按规则随机掷（存档只锁定「谁上场、站哪」）
function buildUnitsFromLineup(units, _rng, camp) {
    const out = [];
    for (const it of units) {
        if (!it || !it.name || typeof it.m !== 'number') continue;
        const unit = new Unit(it.name, it.m, it.role || C.ROLES[0], camp);
        if (camp === CAMP_TYPES.ALLY && (it.sister || it.brother)) {
            if (it.sister) setHeroFlag(unit, 'isXiaoZhaoSister', true); else setUnitKind(unit, UNIT_KINDS.XIAO_ZHAO_BROTHER);
            unit.name = it.sister ? '小昭·姊' : '小昭·妹';
            applyHeroFlags(unit);
            unit.initXiaoZhao(); unit.applyBonus(true);
            setStateBaseMaxHp(unit, unit.maxHp);
            setStateBaseAtk(unit, unit.atk);
            setStateBaseDef(unit, unit.def);
        } else {
            unit.init(_rng);
            unit.applyBonus();
        }
        unit.pos = typeof it.pos === 'number' ? it.pos : null;
        if (unit.pos != null) setStateOriginalPos(unit, unit.pos);
        out.push(unit);
    }
    return out;
}
function buildAllyFromLineup(units, _rng) { return buildUnitsFromLineup(units, _rng, CAMP_TYPES.ALLY); }
function buildEnemyFromLineup(units, _rng) { return buildUnitsFromLineup(units, _rng, CAMP_TYPES.ENEMY); }