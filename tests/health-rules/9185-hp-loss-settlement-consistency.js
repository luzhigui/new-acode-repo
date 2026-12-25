// tests/health-rules/9185-hp-loss-settlement-consistency.js
// 体检规则：攻击伤害结算 hpLossApplied 与血量链 / 死亡边界一致性（回归）
// 为什么补：阶段三收尾（6d8d6ebf）起 AFTER_DAMAGE_APPLIED 顶层 hpLossApplied 由 core/225
//   resolveDamageSettlement 派生的 attackSettlement 提供；fact.data.dmgResult 是同一次结算的落账真源。
//   若 hpLossApplied / hpAfterHit / dead / displayDamage 任一环脱节，信号监听器（反伤、回血、斩杀等）
//   会收到错数字，且战报与真实扣血分叉。现有 9058/9150/9153 只查精度/展示同源，未逐条核对
//   ATTACK fact 的 hpLossApplied 与 hpBefore-hpAfterHit 恒等式与死亡边界。
// 判据（以 ATTACK fact 的 dmgResult 为唯一真源，纯函数 auditHpLossSettlementFacts，离线正反
//   样本见 tests/hp-loss-settlement-selftest.mjs）：
//   ① 数值合法：hpLossApplied ≥ -0.11、cappedLoss ≥ -0.11（若有）；
//   ② 血量链恒等：|hpBefore - hpLossApplied - hpAfterHit| ≤ 0.11（实数血量，容差仅兜浮点残渣）；
//   ③ 展示守恒：displayDamage 与 hpLossApplied + shieldAbsorbed 差 ≤ 0.11（若有）；
//   ④ 死亡边界：dead 必须为布尔；dead===true 时 hpAfterHit ≤ 1e-6，dead===false 时 hpAfterHit > 0；
//   ⑤ 快照一致：snap.targetHpAfterReal 与 hpAfterHit 差 ≤ 0.11（若有）。
// 误报规避：缺 dmgResult 或缺 hpBefore/hpAfterHit/hpLossApplied 任一端点的 ATTACK fact 跳过（不可判）；
//   无任何可判 ATTACK fact 返回 'skip'。
// 返回契约：{ fail:true, msg } = 失败；'skip' / { fail:false, msg } = 通过。
// V1.0.0 | 2026-12-21 #265 新增：伤害结算 hpLossApplied 与血量链/死亡边界对账；121/123/124 + rule-domains + 8007 登记。
// V1.0.1 | 2026-12-25 看板 #442：空列表守卫接入公共断言底座 isEmptyList；判据/阈值/输出不变。
export const VER = 'tests/health-rules/9185-hp-loss-settlement-consistency.js V1.0.1';

import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { isEmptyList } from '../_lib/health-assert-base.js';

const TOL = 0.11;
const EPS_DEAD = 1e-6;
function num(x) { return typeof x === 'number' && isFinite(x); }

/**
 * 纯函数：喂 fact 数组，返回 'skip' 或 { fail, msg }。
 * 供回放 test() 与离线 selftest 共用同一份判据，杜绝两份口径分叉。
 */
export function auditHpLossSettlementFacts(facts) {
    const fs = facts || [];
    if (isEmptyList(fs)) return 'skip';
    const errs = [];
    let judged = 0;
    for (const f of fs) {
        if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
        const d = f.data || {};
        const dr = d.dmgResult;
        if (!dr || typeof dr !== 'object') continue;
        const { hpBefore, hpAfterHit, hpLossApplied, cappedLoss, dead, shieldAbsorbed, displayDamage } = dr;
        // 三端点缺一即不可判（跳过，不硬套恒等式）
        if (!num(hpBefore) || !num(hpAfterHit) || !num(hpLossApplied)) continue;
        judged++;
        const who = ((d.attacker && d.attacker.name) || '?') + '→' + ((d.target && d.target.name) || '?');

        if (hpLossApplied < -TOL) {
            errs.push('负实扣 hpLossApplied=' + hpLossApplied + '（' + who + '）');
            continue;
        }
        if (num(cappedLoss) && cappedLoss < -TOL) {
            errs.push('负上限截断 cappedLoss=' + cappedLoss + '（' + who + '）');
            continue;
        }
        // ② 血量链恒等
        const expectAfter = hpBefore - hpLossApplied;
        if (Math.abs(expectAfter - hpAfterHit) > TOL) {
            errs.push('hpLossApplied 与血量链不一致：' + who + ' hpBefore=' + hpBefore
                + ' - hpLossApplied=' + hpLossApplied + ' ≠ hpAfterHit=' + hpAfterHit
                + '（差 ' + (expectAfter - hpAfterHit).toFixed(3) + '）');
            continue;
        }
        // ③ 展示守恒
        if (num(shieldAbsorbed) && num(displayDamage)) {
            const expectDisplay = hpLossApplied + shieldAbsorbed;
            if (Math.abs(expectDisplay - displayDamage) > TOL) {
                errs.push('displayDamage 与实扣+护盾不守恒：' + who + ' display=' + displayDamage
                    + ' ≠ hpLossApplied+shieldAbsorbed=' + expectDisplay);
                continue;
            }
        }
        // ④ 死亡边界
        if (typeof dead !== 'boolean') {
            errs.push('dmgResult.dead 非布尔：' + who + ' dead=' + String(dead));
            continue;
        }
        if (dead === true && hpAfterHit > EPS_DEAD) {
            errs.push('死亡边界错误：' + who + ' dead=true 但 hpAfterHit=' + hpAfterHit + '（应 ≤0）');
            continue;
        }
        if (dead === false && hpAfterHit <= EPS_DEAD) {
            errs.push('死亡边界错误：' + who + ' dead=false 但 hpAfterHit=' + hpAfterHit + '（应 >0）');
            continue;
        }
        // ⑤ 快照血量一致
        const snap = d.snap;
        if (snap && num(snap.targetHpAfterReal) && Math.abs(snap.targetHpAfterReal - hpAfterHit) > TOL) {
            errs.push('snap.targetHpAfterReal 与 hpAfterHit 不一致：' + who + ' snap='
                + snap.targetHpAfterReal + ' hpAfterHit=' + hpAfterHit);
            continue;
        }
    }
    if (judged === 0) return 'skip';
    if (errs.length) {
        return { fail: true, msg: '伤害结算 hpLossApplied 对账异常 ' + errs.length + ' 处：'
            + errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
    }
    return { fail: false, msg: '伤害结算 hpLossApplied 血量链与死亡边界一致：核对 ' + judged + ' 条 ATTACK' };
}

export const rule340 = {
    group: '伤害结算账实同源',
    name: '伤害结算hpLossApplied与血量链一致(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const r = auditHpLossSettlementFacts(facts);
        if (r === 'skip') return 'skip';
        if (r && r.fail === true) {
            return { fail: true, msg: '伤害结算hpLossApplied对账异常：' + r.msg };
        }
        return { fail: false, msg: (r && r.msg) || '' };
    }
};