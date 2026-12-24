// core/228-battle-attack-helpers.js — 攻击流程独立辅助（静默回血补账 / 标枪前压 / 混乱选目标；从 core/209 拆出）
// 预估字节数：约 5.5 KB
// V1.0.0 | 2026-12-24 新建：纯搬运，行为与 core/209 原实现一致
export const VER = 'core/228-battle-attack-helpers.js V1.0.0';

import { canBeTargeted } from './203-battle-utils.js';
import { moveUnitPosition, getBattleRng } from './214-battle-shared.js';
import { FACT_TYPES } from '../infra/106-battle-enums.js';

const HEAL_DETECT_FACT_TYPES = new Set([
    FACT_TYPES.HEAL,
    FACT_TYPES.KUAI_LE_HEAL,
    FACT_TYPES.WEI_LEECH,
    FACT_TYPES.WEI_DODGE_LEECH,
    FACT_TYPES.FLYER_REGEN,
    FACT_TYPES.BLOOD_THIRST_LEECH,
    FACT_TYPES.HOT_BLOOD_HEAL,
    FACT_TYPES.PHANTOM_DISGUISE_HEAL,
    FACT_TYPES.CLAW_HEAL,
    FACT_TYPES.ENDLESS_BREATH,
    FACT_TYPES.QIAN_KUN_DERIVED,
    FACT_TYPES.SKILL_ANNOUNCE
]);

export function findUnitByUid(A, B, uid) {
    for (const team of [A, B]) {
        if (!team) continue;
        for (const u of team) if (u && u.uid === uid) return u;
    }
    return null;
}

function entryHealsUid(e, uid) {
    if (!e || typeof e !== 'object') return false;
    if (e.isHealEntry && e.healUnitUid === uid) return true;
    if (e.factType && HEAL_DETECT_FACT_TYPES.has(e.factType)) {
        const d = e.data || {};
        if (e.factType === FACT_TYPES.SKILL_ANNOUNCE) {
            return d.unitUid === uid && /复活|回复|圣火/.test(String(d.note || '') + String(d.skillName || ''));
        }
        const owner = d.unitUid ?? d.healUnitUid ?? d.healTargetUid ?? d.targetUid ?? d.uid;
        return owner === uid;
    }
    return false;
}

export function hasLoggedHealForUid(group, log, from, uid) {
    const entries = (group && group.data && group.data.entries) || [];
    for (const e of entries) if (entryHealsUid(e, uid)) return true;
    if (Array.isArray(log)) {
        for (let i = from; i < log.length; i++) {
            const it = log[i];
            if (!it || typeof it !== 'object') continue;
            if (Array.isArray(it)) {
                for (const sub of it) if (entryHealsUid(sub, uid)) return true;
            } else if (entryHealsUid(it, uid)) return true;
        }
    }
    return false;
}

export function insertSilentHealEntry(group, entry, heal) {
    const entries = (group && group.data && group.data.entries) || [];
    const dr = group && group.data && group.data.dmgResult;
    const tgt = group && group.data && group.data.target;
    if (dr && tgt && tgt.uid === heal.uid && typeof dr.hpBefore === 'number' && dr.hpBefore >= heal.hpAfter - 1e-9) {
        entries.unshift(entry);
    } else {
        entries.push(entry);
    }
}

// 标枪打不到人 → 往前压一行（789→456，456→123），压完由调用方重选目标。
export function tryAdvanceJavelin(unit, allySide, log) {
    if (!unit || !unit.alive) return false;
    const col = (unit.pos - 1) % 3;
    let order;
    if (unit.pos >= 7) order = [4 + col, 5, 6, 4];
    else if (unit.pos >= 4) order = [1 + col, 2, 3, 1];
    else return false;
    const occupied = new Set(allySide.filter(u => u.alive && u.uid !== unit.uid).map(u => u.pos));
    const landPos = order.find(p => p >= 1 && p <= 9 && !occupied.has(p));
    if (landPos == null) return false;
    const fromPos = unit.pos;
    if (moveUnitPosition(unit, landPos, log) === false) return false;
    log.push({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
        unitName: unit.name, unitUid: unit.uid, camp: unit.camp,
        skillName: '突进', note: `🥢 ${unit.name} 射程不及，向前压至 ${landPos} 号位`,
        needsSeparator: true,
        highlight: true,
        advanceFrom: fromPos, advanceTo: landPos
    } });
    return true;
}

// 混乱打队友时挑下一个受害者（女装「不忍下手」：原队友打不了了，继续挑队友）
export function pickFriendlyVictim(unit, allySide) {
    const mates = (allySide || []).filter(u => u && u.alive && u.uid !== unit.uid && canBeTargeted(u));
    if (mates.length === 0) return null;
    return mates[getBattleRng().nextInt(0, mates.length - 1)];
}
