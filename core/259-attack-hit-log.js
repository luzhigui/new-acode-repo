// core/259-attack-hit-log.js — 攻击命中段日志补账：静默回血审计 & AFTER_ATTACK 声明条目落组
// 预估字节数：约 6 KB
// V1.0.0 | 2026-12-28 线D-1：从 core/209-battle-attack.js 拆出，纯日志/账本辅助，不参与伤害结算。
export const VER = 'core/259-attack-hit-log.js V1.0.0';
import { UNIT_EVENT_TYPES } from '../infra/106-battle-enums.js';
import { fmtHpText, fmtNum } from '../infra/102-core-utils.js';
import { hasLoggedHealForUid, findUnitByUid, insertSilentHealEntry } from './228-battle-attack-helpers.js';

function claimHealAudit(unit, hpAfter) {
    const list = unit && unit._audit && Array.isArray(unit._audit.hp) ? unit._audit.hp : null;
    if (!list || hpAfter == null) return false;
    for (let i = list.length - 1; i >= 0; i--) {
        const r = list[i];
        if (!r || r._healClaimed) continue;
        if (!(Number(r.value) > 0)) continue;
        if (r.hpAfter == null) continue;
        if (Math.abs(r.hpAfter - hpAfter) <= 0.51) { r._healClaimed = true; return true; }
    }
    return false;
}

export function createSilentHealAuditor({ group, log, A, B, healLogFrom, cursorBox, healTrace }) {
    return function auditSilentHeals() {
        const evs = group._events || [];
        const gained = [];
        for (let i = cursorBox.value; i < evs.length; i++) {
            const ev = evs[i];
            if (!ev || ev.eventType !== UNIT_EVENT_TYPES.HP_CHANGE) continue;
            const uid = ev.unitUid;
            const hp = ev.payload && ev.payload.hp;
            if (uid == null || typeof hp !== 'number' || !isFinite(hp)) continue;
            const prev = healTrace.has(uid) ? healTrace.get(uid) : { hp, maxHp: ev.payload && ev.payload.maxHp };
            if (prev.maxHp != null && ev.payload && ev.payload.maxHp != null && ev.payload.maxHp > prev.maxHp + 1e-9) {
                healTrace.set(uid, { hp: ev.payload.hp, maxHp: ev.payload.maxHp });
                continue;
            }
            if (hp > prev.hp + 1e-9 && hp > 0) gained.push({ uid, hpBefore: prev.hp, hpAfter: hp, amount: hp - prev.hp });
            healTrace.set(uid, { hp: ev.payload && ev.payload.hp, maxHp: ev.payload && ev.payload.maxHp });
        }
        cursorBox.value = evs.length;
        if (gained.length === 0 || !group.data || !group.data.entries) return;
        const merged = new Map();
        for (const h of gained) {
            const m = merged.get(h.uid);
            if (m) { m.hpAfter = h.hpAfter; m.amount += h.amount; } else merged.set(h.uid, { ...h });
        }
        for (const h of merged.values()) {
            if (hasLoggedHealForUid(group, log, healLogFrom, h.uid)) continue;
            const healed = findUnitByUid(A, B, h.uid);
            if (healed && claimHealAudit(healed, h.hpAfter)) continue;
            const name = (healed && healed.name) || '单位';
            insertSilentHealEntry(group, {
                type: 'info',
                text: `<span class="green">🩹 ${name} 静默回复+${fmtNum(h.amount)}（${fmtHpText(h.hpBefore)} → ${fmtHpText(h.hpAfter)}）</span>`,
                isHealEntry: true, healUnitUid: h.uid, healAmount: h.amount,
                hpBefore: h.hpBefore, hpAfter: h.hpAfter, isSilentHeal: true
            }, h);
        }
    };
}

export function appendAfterAttackEntries(group, clawExecuted, EFFECT_TYPES) {
    for (const decl of clawExecuted) {
        if (decl._events && decl._events.length > 0) {
            if (!group._events) group._events = [];
            group._events.push(...decl._events);
        }
        if (decl.type !== EFFECT_TYPES.CLAW_CHAIN) continue;
        if (decl.hits) {
            for (const hit of decl.hits) {
                if ((hit.logText || hit.factType) && group && group.data.entries) {
                    const e = hit.factType ? { factType: hit.factType, data: hit.data } : { type: 'info', text: hit.logText };
                    if (hit.isClawHit) { e.isClawHit = true; e.clawAttackerUid = hit.clawAttackerUid; e.clawTargetUid = hit.clawTargetUid; e.isExecute = hit.isExecute; }
                    group.data.entries.push(e);
                }
                if (hit.followEntries && hit.followEntries.length > 0 && group && group.data.entries) {
                    for (const de of hit.followEntries) group.data.entries.push({ ...de });
                }
            }
        }
        if (decl.execute && (decl.execute.logText || decl.execute.factType) && group && group.data.entries) {
            const e = decl.execute.factType ? { factType: decl.execute.factType, data: decl.execute.data } : { type: 'info', text: decl.execute.logText };
            if (decl.execute.isClawHit) { e.isClawHit = true; e.clawAttackerUid = decl.execute.clawAttackerUid; e.clawTargetUid = decl.execute.clawTargetUid; e.isExecute = true; }
            group.data.entries.push(e);
            if (decl.execute.followEntries && decl.execute.followEntries.length > 0) {
                for (const de of decl.execute.followEntries) group.data.entries.push({ ...de });
            }
        }
    }
    for (const decl of clawExecuted) {
        if (decl.type === EFFECT_TYPES.CLAW_CHAIN) continue;
        if ((decl.logText || decl.factType) && group && group.data.entries) {
            group.data.entries.push(decl.factType
                ? { factType: decl.factType, data: decl.factData }
                : { type: 'info', text: decl.logText });
        }
    }
}
