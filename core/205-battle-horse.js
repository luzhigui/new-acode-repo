import { setStateBaseDef, setStateBaseMaxHp, setStateOriginalPos } from './260-state-accessors.js';
// core/205-battle-horse.js — 拒马的生成、销毁、空格查询与指定格召唤
// 预估字节数：约 7.6 KB（7900 字节）
// V6.4.0 | 2026-12-27 线B：拒马生成与固定数值召唤物属性写入收口 withStatWrite
export const VER = 'core/205-battle-horse.js V6.4.0';
import { isHorseUnit, setUnitKind, UNIT_KINDS, isSummonUnit, markSummon } from './232-unit-kind.js';

import { CONFIG } from './201-config-5v5.js';
import { hasBuff } from './203-battle-utils.js';
import { query, getBattleRng, applyStatChange, emitEvent, withStatWrite } from './214-battle-shared.js';
import { Unit, getHpDmgRatio } from './202-unit.js';
import { FACT_TYPES, BUFF_TYPES, UNIT_EVENT_TYPES, ROLE_TYPES, SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { eventBus } from '../infra/101-event-bus.js';
const C = CONFIG;

// 拒马-生成：创建拒马单位并随机站位
export function spawnHorse(allyTeam, log, enemyTeam, force = false) {
    let buffs = allyTeam._activeBuffs || [];
    if (!force && !hasBuff(buffs, BUFF_TYPES.HORSE_FORMATION)) return;
    let occupiedPositions = new Set(
        allyTeam.filter(u => u.alive).map(u => u.pos)
    );
    let available = [1,2,3,4,5,6,7,8,9].filter(p => !occupiedPositions.has(p));
    if (available.length === 0) return;
    const rng = getBattleRng();
    for (let i = available.length - 1; i > 0; i--) {
        const j = rng.nextInt(0, i);
        [available[i], available[j]] = [available[j], available[i]];
    }
    let horsePos = available[0];
    // 姐姐专属海克斯（强化巨马）走独立名字，普通巨马仍叫「拒马」（2026-11-20 老板：只改名，属性一律不动）
    // 不传 log：小昭不在时底层推的“未生效”诊断不该刷进玩家战报
    const xiaoHEnhance = query('xiaoHexEnhance', allyTeam, allyTeam._activeBuffs || [], BUFF_TYPES.HORSE_FORMATION);
    let horse = new Unit(xiaoHEnhance ? '强化巨马' : '拒马', C.HORSE_M, ROLE_TYPES.DEFENDER, allyTeam[0].camp);
    withStatWrite(horse, () => { horse.atk = 0; });
    // 拒马血量系数分档：按 50% 血量占位取档，唯一来源 02unit.getHpDmgRatio（原先此处硬编码 0.06）
    horse.state._hpDmgRatio = getHpDmgRatio(0.5);
    withStatWrite(horse, () => {
        if (xiaoHEnhance) {
            horse.def = xiaoHEnhance.horseDef;
            horse.maxHp = xiaoHEnhance.horseHp;
        } else {
            horse.def = C.BUFFS.horseFormation.horseDef;
            horse.maxHp = C.BUFFS.horseFormation.horseHp;
        }
    });
    // 拒马基础防/血写入 state，供词条系统 getStat 使用；hp 直接满血
    setStateBaseDef(horse, horse.def);
    setStateBaseMaxHp(horse, horse.maxHp);
    horse.hp = horse.maxHp;
    horse.pos = horsePos; setUnitKind(horse, UNIT_KINDS.HORSE); setStateOriginalPos(horse, horsePos);
    allyTeam.push(horse);
    if (allyTeam._poisonImmuneAura) horse.state._immunePoison = true;   // 同上：拒马/强化巨马也继承免毒
            
    // 返回生成的拒马单位，让调用方自己写日志
    return horse;
}

// 查空：按 positions 顺序取第一个空位（只看存活单位占的格）；全被占返回 null
export function findFreePos(allyTeam, positions) {
    const occupied = new Set(allyTeam.filter(u => u.alive).map(u => u.pos));
    for (const p of positions) { if (p && !occupied.has(p)) return p; }
    return null;
}

// 随机空位（召唤/落点类机制的唯一样式）：占位集合 → 1~9 差集 → rng 取一格；全被占返回 null。
//   1~9 是「每方各自」的格号：传进来的必须是召唤方自己那支队伍。
//   只消耗一次 nextInt（无空位时不消耗），与各调用方原先手写的取格序列逐位一致。
export function pickFreePos(allyTeam, rng) {
    const occupied = new Set(allyTeam.filter(u => u.alive).map(u => u.pos));
    const free = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(p => !occupied.has(p));
    if (free.length === 0) return null;
    return free[rng.nextInt(0, free.length - 1)];
}

// 指定格召唤：在 pos 生成一个单位（pos 由调用方用 findFreePos 确认空闲）。
// 走 Unit.init + applyBonus，与开局单位同口径（含 _base/_init 数值与 _hpDmgRatio 分档）；
// 打 isSummon 标记便于日志/UI 区分召唤物；拒马不走这里（它有独立的随机格 + 固定数值逻辑）。
// stats 可选：{ atk, def, maxHp, skipRoleBonus? } —— 传了就把它当【基础值】写死（谢逊三狮这类固定数值召唤物），
//   随后照常叠职业加成。
//   skipRoleBonus:true = 只保留职业、不吃加成（幼狮这类特殊召唤物；与 02unit.applyBonus 同参同名）。
//   stats 分支不再自己写 _base*/_init*：applyBonus 已按最终值写好，重叠写会把加成抹掉。
// camp 显式传：召唤方阵营由调用方按队伍身份给，不再靠 allyTeam[0].camp 猜
//   （2026-11-23：池子按 find(alive).camp、建人按 [0].camp，两处猜法不一致，一旦队里有阵营异常单位就会串池）
export function spawnUnit(allyTeam, name, m, role, pos, stats = null, camp = null) {
    const unit = new Unit(name, m, role, camp || allyTeam[0].camp);
    unit.init(getBattleRng());
    if (stats) {
        withStatWrite(unit, () => {
            unit.atk = stats.atk;
            unit.def = stats.def;
            unit.maxHp = stats.maxHp;
        });
    }
    unit.applyBonus(!!(stats && stats.skipRoleBonus));
    // 防战形态按满血占比锁 z 值（防战伤害公式要用）；applyBonus 之后才定得准
    if (stats && role === ROLE_TYPES.DEFENDER) unit.state._hpDmgRatio = getHpDmgRatio(1);
    unit.pos = pos;
    setStateOriginalPos(unit, pos);
    markSummon(unit);
    allyTeam.push(unit);
    // 防化弟子光环：回合开始后才召唤的单位（幼狮/蹦蹦/雄鹰…）也要继承免毒标记，
    //   否则同回合内会被下毒（2026-12-02 修）。光环标记由 modules/340 挂免疫时写到队伍数组上。
    if (allyTeam._poisonImmuneAura) unit.state._immunePoison = true;
    // 单位登场统一信号（2026-12-08）：所有走 spawnUnit 的召唤/补员都在这里广播；
    //   放在函数最末尾发出，确保监听方读到的单位已完成落位、isSummon、免毒标记等全部初始化。
    eventBus.emit(SIGNAL_TYPES.ON_UNIT_SPAWNED, { unit, team: allyTeam, log: null });
    return unit;
}

// 拒马-销毁：回合结束概率消散拒马
export function destroyHorse(allyTeam, log) {
    // 姊强化·巨马阵 noDestroy：整局不消散。
    // 不传 log：同上，诊断信息不该出现在玩家战报里
    const horseEnh = query('xiaoHexEnhance', allyTeam, allyTeam._activeBuffs || [], BUFF_TYPES.HORSE_FORMATION);
    if (horseEnh && horseEnh.noDestroy) return;
    let horses = allyTeam.filter(u => isHorseUnit(u) && u.alive).sort((a, b) => b.pos - a.pos);
    if (horses.length === 0) return;

    // 连续销毁概率递减，失败重置。基数唯一来源 gameData.buffs.horseFormation.destroyProb
    const baseProb = Math.round(C.BUFFS?.horseFormation?.destroyProb * 100);
    let currentProb = baseProb;
    const rng = getBattleRng();
    for (const horse of horses) {
        const roll = rng.nextInt(1, 100);
        const success = roll <= currentProb;
        if (success) {
            // 消散与死亡分家（用户定调）：消散≠死亡——不再设 _isDead（那是死亡管线标记，
            //   会渲染红叉尸体+死亡画笔），直接从队伍移除，表现层用新「沙化消散」特效送走。
            //   被打死路径（ATTACK dead）不受影响，仍走死亡特效。
            log.push({ factType: FACT_TYPES.HORSE_DESTROY, data: { pos: horse.pos, success: true, prob: currentProb, roll, horseUid: horse.uid } });
            const idx = allyTeam.indexOf(horse);
            if (idx >= 0) allyTeam.splice(idx, 1);
            currentProb = Math.floor(currentProb / 2);
        } else {
            log.push({ factType: FACT_TYPES.HORSE_DESTROY, data: { pos: horse.pos, success: false, prob: currentProb, roll, horseUid: horse.uid } });
            currentProb = baseProb;
        }
    }
}