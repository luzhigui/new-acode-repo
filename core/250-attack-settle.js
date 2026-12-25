// core/250-attack-settle.js — 单次攻击收尾结算（补刀/反击执行、死亡登记、事件收拢、静默治疗审计；从 core/209 拆出）
// 预估字节数：约 3.6 KB（3700 字节）
export const VER = 'core/250-attack-settle.js V1.0.0';
import { isEffectivelyAlive } from './203-battle-utils.js';
import { resolveDeaths } from './211-battle-attack-steps.js';
import { flushBattleEvents } from '../infra/102-core-utils.js';
import { runExtraAttackRequests } from './234-attack-extra-requests.js';

export function settleAndRecordAttack({
    unit, target, group, dmgResult, extraRequests, deferredCounterRequests, preFrameDead,
    auditSilentHeals, A, B, log, state, allySide, enemySide, processUnitAttack
}) {
    // 打完后的连锁（双击、玄冥联动、跟随攻击）：双击判遮挡；forceUnact 保留旧账——请求者出手前先清行动权
    runExtraAttackRequests(extraRequests, { log, A, B, state, allySide, enemySide, target, group, checkBlock: true, forceUnact: true }, processUnitAttack);
    // 反击最后执行：主攻击 + 白骨爪连击 + AFTER_ATTACK 额外攻击全部落地之后才轮到反击。
    if (deferredCounterRequests.length > 0) {
        runExtraAttackRequests(deferredCounterRequests, { log, A, B, state, allySide, enemySide, target, group }, processUnitAttack);
    }

    // 死亡登记：毒/反伤/自伤/斩杀致死时，只靠 dmgResult.dead 会漏账。
    const attackerDeadAtSettle = !isEffectivelyAlive(unit);
    const targetDeadAtSettle = !isEffectivelyAlive(target);
    const deadBeforeSettle = [];
    for (const u of [...(A || []), ...(B || [])]) {
        if (!u || u.uid == null || preFrameDead.has(u.uid)) continue;
        if (!isEffectivelyAlive(u)) deadBeforeSettle.push({ uid: u.uid, name: u.name, camp: u.camp });
    }

    // 死亡结算恒传固定阵营 A/B
    resolveDeaths(A, B, log);
    // 本帧死亡结算后立刻把事件缓冲收进本组
    group._events = (group._events || []).concat(flushBattleEvents());
    // 死亡/复活段后再补一次：复活抬血、结算前后被动回血都归到本组。
    auditSilentHeals();

    if (group.data) {
        if (group.data.snap) {
            group.data.snap.attackerDeadAtSettle = attackerDeadAtSettle;
            group.data.snap.targetDeadAtSettle = targetDeadAtSettle;
        }
        const dr = group.data.dmgResult || dmgResult;
        if (dr) dr.attackerDead = attackerDeadAtSettle;
        group.data.deaths = deadBeforeSettle;
    }
    return true;
}