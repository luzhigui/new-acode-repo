// render/404-grid-badges.js — 格子内展示计算（计数徽章 / 闪避分解 / buff 受益判定）
// 预估字节数：约 6.2 KB（6376 字节）
export const VER = 'render/404-grid-badges.js V1.1.4';
// V1.1.4 | 2026-12-29 灭绝出手角标兜底改读 miejueAttackCount 实例
// V1.1.3 | 2026-12-29 七伤角标兜底改读 qiShangDamage 效果实例
import { hasHeroFlag } from '../core/202-unit.js';
import { isHorseUnit } from '../core/232-unit-kind.js';

import { CONFIG } from '../core/201-config-5v5.js';
import { ROLE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { getDodgeRules } from '../core/221-registry-dodge.js';
import { computeBuffStats } from '../core/204-buff-system.js';
import { isTeamHexExcluded } from '../core/203-battle-utils.js';
import { getUnitCol, getUnitRow } from '../infra/102-core-utils.js';
import { getEffectInstance } from '../core/248-effect-instances.js';

// 计数技能进度徽章：进度型（凑 N 次触发）在角色名后显示「当前档/N」小胶囊，
//   不用头顶大红数字（旧版被否）；当前档随计数推进，满档触发后回到 1。
export function buildCountBadge(unit) {
    if (!unit || !unit.alive) return '';
    // V1.1.2：计数改读本步真值 _frozen.badge（210 makeStep 冻结）——原先读快照 state，
    //   计数推进后胶囊要等下一家行动才跟着变（与护盾/图标同源问题）
    const bd = unit._frozen && unit._frozen.badge;
    // 灭绝师太·三击：效果实例 miejueAttackCount.count=打中次数（含反击/跟随被动出手），3 档循环
    if (unit.isMieJueShiTai) {
        const n = (bd ? bd.attackCount : (getEffectInstance(unit, 'miejueAttackCount') || {}).count) || 0;
        if (n > 0) return `<span class="count-badge count-mj">${((n - 1) % 3) + 1}/3</span>`;
    }
    // 唐文亮·七伤：效果实例 qiShangDamage.count=七伤自损累计，7 档循环
    if (unit.isTangWenLiang) {
        const n = (bd ? bd.qiShangCount : (getEffectInstance(unit, 'qiShangDamage') || { count: 0 }).count) || 0;
        if (n > 0) return `<span class="count-badge count-tw">${((n - 1) % 7) + 1}/7</span>`;
    }
    // 张无忌·融会进度：命中累计到 3（ZHANG_NEAR_ATK_LIMIT）转融会贯通。
    //   武学奇才在远程形态命中同样 +1 层（modules/320），所以不再限定近战形态——
    //   原先只画近战导致远程涨层时格子上看不到（2026-12-14 老板报）。
    const nearAtk = bd ? bd.nearAtk : unit.nearAtkCount;
    if (hasHeroFlag(unit, 'isZhang') && (nearAtk || 0) > 0) {
        return `<span class="count-badge count-zw">${Math.min(nearAtk, 3)}/3</span>`;
    }
    return '';
}

export function getDodgeBreakdown(unit, activeBuffs, allyTeam) {
    const sources = [];
    const rates = [];
    let seenFlightBase = false;

    const _dodgeRules = getDodgeRules();
    for (const ruleFn of _dodgeRules) {
        const rate = ruleFn(unit, null) || 0;
        if (rate > 0) {
            let label = '';
            if (unit.role === ROLE_TYPES.FLYER && rate === 0.15 && !seenFlightBase) {
                label = '飞行基础';
                seenFlightBase = true;
            } else if (unit.role === ROLE_TYPES.FLYER && rate === 0.15 && seenFlightBase) {
                label = '青翼蝠王';
            } else if (unit.role !== ROLE_TYPES.FLYER && rate === CONFIG.BASE_DODGE_GROUND) {
                label = '地面基础';
            } else if (hasHeroFlag(unit, 'isWei') && rate !== 0.15) {
                label = '残血幻影';
            } else {
                label = '规则闪避';
            }
            sources.push({ label, value: Math.round(rate * 100) });
            rates.push(rate);
        }
    }

    // 改走 computeBuffStats 现算：buffDodgeBonus 是 V6.1.1 词条化时剥离掉的顶层字段，
    //   全库已无写入源（原读法让「流云身法」这行永远读不到值）。闪避真值本来就由本函数现算，与 core/209、core/213 同源。
    const buffStats = computeBuffStats(unit, activeBuffs || [], allyTeam);
    if (buffStats.dodgeBonus > 0) {
        sources.push({ label: '流云身法', value: Math.round(buffStats.dodgeBonus * 100) });
        rates.push(buffStats.dodgeBonus);
    }

    let combined = 0;
    if (rates.length > 0) {
        let product = 1;
        for (const r of rates) product *= (1 - r);
        combined = Math.round((1 - product) * 100);
    }

    return { sources, combined };
}

// 妹背水后不吃团队海克斯（2026-11-11 老板拍板）：受益类 logo 与实效闸（core/204 各消费点）对齐——
//   per-unit 收益的海克斯 logo 在背水后的妹格子上一律不显示（否则挂着标没效果=误导）；
//   摄魂（敌方减益）/惑心/圣火不熄（复活）不设实效闸，logo 照常显示。
const BENEFIT_HEXES = new Set([
    BUFF_TYPES.CARRY, BUFF_TYPES.METEOR_SHOWER, BUFF_TYPES.BLOODTHIRST, BUFF_TYPES.FORTIFY,
    BUFF_TYPES.WIND_ASSAULT, BUFF_TYPES.CLOUD_BODY, BUFF_TYPES.HOLY_FLAME, BUFF_TYPES.HOT_BLOOD,
    BUFF_TYPES.DOUBLE_STRIKE, BUFF_TYPES.UNITY,
]);

export function isUnitBenefitedByBuff(unit, buffKey, allyTeam, doubleStrikeUid, activeBuffs) {
    if (isTeamHexExcluded(unit) && BENEFIT_HEXES.has(buffKey)) return false;
    switch (buffKey) {
        case BUFF_TYPES.CARRY: return unit.pos === 5 && unit.alive;
        case BUFF_TYPES.METEOR_SHOWER: return unit.role === ROLE_TYPES.RANGED;
        case BUFF_TYPES.BLOODTHIRST: return unit.role === ROLE_TYPES.WARRIOR;
        case BUFF_TYPES.FORTIFY: return unit.role === ROLE_TYPES.DEFENDER;
        case BUFF_TYPES.WIND_ASSAULT: return unit.role === ROLE_TYPES.FLYER;
        case BUFF_TYPES.CLOUD_BODY: return !unit.state?._cloudBodySkip;
        case BUFF_TYPES.HOLY_FLAME: {
            if (!activeBuffs) return false;
            const holyBuffs = activeBuffs.filter(b => b.key === BUFF_TYPES.HOLY_FLAME);
            return holyBuffs.some(b => {
                const cols = b.cols || (b.col != null ? [b.col] : []);
                const rows = b.rows || (b.row != null ? [b.row] : []);
                return cols.includes(getUnitCol(unit.pos)) || rows.includes(getUnitRow(unit.pos));
            });
        }
        case BUFF_TYPES.HOT_BLOOD: return true;
        case BUFF_TYPES.DOUBLE_STRIKE: return Array.isArray(doubleStrikeUid) ? doubleStrikeUid.includes(unit.uid) : (unit.uid === doubleStrikeUid && doubleStrikeUid != null);
        case BUFF_TYPES.HORSE_FORMATION: return false;
        case BUFF_TYPES.MIND_CONTROL: {
            if (!allyTeam) return false;
            let frontUnit = allyTeam.filter(u => u.alive && !isHorseUnit(u)).sort((a, b) => a.pos - b.pos)[0];
            return frontUnit && unit.uid === frontUnit.uid;
        }
        // 众志成城：持有方全队受益（core/204 applyUnityBonus 给全队每人 addMod）。
        //   此前缺此 case → 无论明教/六大派持有，全队格子都不显示 🤝；两边都缺 = 漏项，补齐。
        case BUFF_TYPES.UNITY: {
            return unit.alive && !!(activeBuffs && activeBuffs.some(b => b.key === BUFF_TYPES.UNITY));
        }
        default: return false;
    }
}