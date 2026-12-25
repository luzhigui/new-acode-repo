// tests/health-rules/9184-heal-settlement-hp-consistency.js
// 体检规则：治疗/吸血结算后 HP 与实落 heal 数值对账（回归）
// 为什么补：core/226-heal-settlement.js（2026-12-21 新落）把 HEAL / 吸血统一到同一结算结果——
//   writeHealFactData 写 factData.heal = settled.actual = round(hpAfter - hpBefore)，
//   hpBefore/hpAfter 取结算后真实血量。此前 9051 只核「实际 ≤ 声明 + 1.05」上界，
//   没有「声明 heal 但血量没跟上」的下界；core/226 落地后这条下界变得可判，本规则补上。
// 机制真源（core/226 + core/217 LEECH/HEAL handler，只读 fact、不改主代码）：
//   heal = actual = max(0, round(hpAfter - hpBefore))   —— fact 的 heal 恒为实落值
//   减疗/满血夹取由 healNominal / healMods 解释真实值 < 名义值，不影响 heal=血量差这条恒等式。
// 判据（以 fact 流为唯一真源，纯函数 auditHealSettlementFacts，离线正反样本见
//   tests/heal-settlement-hp-selftest.mjs）：
//   ① 覆盖家族：HEAL / KUAI_LE_HEAL / ENDLESS_BREATH / HOT_BLOOD_HEAL / BLOOD_THIRST_LEECH /
//      WEI_LEECH / CLAW_HEAL / FLYER_REGEN / PHANTOM_DISGUISE_HEAL / WEI_DODGE_LEECH /
//      TAIJI_PUSH_HEAL / SHAOLIN_YIJIN_HEAL（与 9051 的 HEAL_TYPES 同族）；
//   ② 仅核对 hpBefore/hpAfter/heal 三者均为有限数的条目（缺任一端点 = 不可判，跳过，
//      如 ENDLESS_BREATH 只带 hpAfter、FLYER_REGEN 只带 heal）；
//   ③ 一致性：|hpAfter - hpBefore - heal| ≤ 1.05（fmtHp 取整容差，与 9051 同档）——
//      既咬「实落超过声明」也咬「声明 heal 但血量没跟上」；
//   ④ 数值合法：heal ≥ 0、hpAfter ≥ -0.11（带血尸体 / 负血）；
//   ⑤ 死亡边界：heal > 0 却 hpAfter ≤ 0 即红（给死人回血 / 回血落账与判死脱节）。
// 误报规避（实测校准：20seed×7关 156 场、5731 条可判 HEAL fact，四项判据零命中）：
//   - 减疗（截脉/寒毒/见死不救/胡青牛）与满血夹取只改变名义值 healNominal，
//     fact.heal 已由 core/226 回写为实落值，故 hpAfter-hpBefore≈heal 仍成立；
//   - hr 小数残渣（实测 119.38→129.38 heal=10、162.5→172.5 heal=10）用 1.05 容差放过；
//   - 无三端点的事实一律跳过，不硬套恒等式。
// 返回契约：{ fail:true, msg } = 失败；'skip' / { fail:false, msg } = 通过。
// V1.0.0 | 2026-12-21 #254 新增：治疗/吸血结算后 HP 与实落 heal 对账；121/123/124 + rule-domains + 8007 登记。
// V1.0.1 | 2026-12-25 看板 #442：空列表现象接入公共断言底座 isEmptyList；判据/阈值/输出不变。
export const VER = 'tests/health-rules/9184-heal-settlement-hp-consistency.js V1.0.1';

import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { isEmptyList } from '../_lib/health-assert-base.js';

const HEAL_FAMILY = new Set([
    FACT_TYPES.HEAL, FACT_TYPES.KUAI_LE_HEAL, FACT_TYPES.ENDLESS_BREATH,
    FACT_TYPES.HOT_BLOOD_HEAL, FACT_TYPES.BLOOD_THIRST_LEECH, FACT_TYPES.WEI_LEECH,
    FACT_TYPES.CLAW_HEAL, FACT_TYPES.FLYER_REGEN, FACT_TYPES.PHANTOM_DISGUISE_HEAL,
    FACT_TYPES.WEI_DODGE_LEECH, FACT_TYPES.TAIJI_PUSH_HEAL, FACT_TYPES.SHAOLIN_YIJIN_HEAL
]);
const TOL = 1.05;

/**
 * 纯函数：喂 fact 数组，返回 'skip' 或 { fail, msg }。
 * 供回放 test() 与离线 selftest 共用同一份判据，杜绝两份口径分叉。
 */
export function auditHealSettlementFacts(facts) {
    const fs = facts || [];
    if (isEmptyList(fs)) return 'skip';

    const errs = [];
    let judged = 0;
    for (const f of fs) {
        if (!f || !HEAL_FAMILY.has(f.factType)) continue;
        const d = f.data || {};
        const hb = d.hpBefore, ha = d.hpAfter, he = d.heal;
        // ② 三端点缺一即不可判
        if (typeof hb !== 'number' || typeof ha !== 'number' || typeof he !== 'number'
            || !isFinite(hb) || !isFinite(ha) || !isFinite(he)) continue;
        judged++;
        const tag = String(f.factType);
        const who = (d.unitName || d.unitUid || '?');
        // ④ 数值合法
        if (he < 0) {
            errs.push(tag + ' 负回血 heal=' + he + '（' + who + '）');
            continue;
        }
        if (ha < -0.11) {
            errs.push(tag + ' 回血后血量<0 hpAfter=' + ha + '（' + who + '）');
            continue;
        }
        // ⑤ 死亡边界
        if (he > 0 && ha <= 0) {
            errs.push(tag + ' 回血>0 但 hpAfter≤0：' + who + ' heal=' + he + ' hpAfter=' + ha);
            continue;
        }
        // ③ 一致性（下界 + 上界）
        const diff = ha - hb;
        if (Math.abs(diff - he) > TOL) {
            errs.push(tag + ' 血量差与实落 heal 不一致：' + who + ' hp ' + hb + '→' + ha
                + '（差 ' + diff.toFixed(2) + '）≠ heal ' + he);
        }
    }

    if (judged === 0) return 'skip';
    if (errs.length) {
        return { fail: true, msg: '治疗/吸血结算 HP 对账异常 ' + errs.length + ' 处：' + errs.slice(0, 3).join('；')
            + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
    }
    return { fail: false, msg: '治疗/吸血结算 HP 对账成立：核对 ' + judged + ' 条实落 heal' };
}

export const rule339 = {
    group: '治疗结算账实同源',
    name: '治疗吸血结算HP与实落数值对账(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const r = auditHealSettlementFacts(facts);
        // 返回形状按 9004static-scan「规则 test 返回形状」守门：顶层 return 只能是对象字面量或
        // 'skip'/'pass' 状态词，不能把变量 r 原样透出。判据主体在纯函数里供离线自证复用：
        //   - 红路显式落 {fail:true} 并带静态前缀「治疗吸血结算HP对账异常」：
        //     让 rule-false-green-scan 看见 fail:true 出口，也让 rule-branch-idle-selftest 抽得到指纹；
        //   - 放行/跳过分别还原成 {fail:false} 与 'skip' 字面量，形状合法且不改判据结论。
        if (r === 'skip') return 'skip';
        if (r && r.fail === true) {
            return { fail: true, msg: '治疗吸血结算HP对账异常：' + r.msg };
        }
        return { fail: false, msg: (r && r.msg) || '' };
    }
};
