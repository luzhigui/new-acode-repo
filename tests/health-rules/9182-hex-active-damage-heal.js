// tests/health-rules/9182-hex-active-damage-heal.js
// 体检规则：圣火令主动 HEX_ACTIVE_HEAL / HEX_ACTIVE_DMG 数值与斩杀落账（回归）
// 为什么补：此前 health-rules 无任何一条覆盖圣火令主动事实。主代码 core/224-hex-actions.js
//   applyHexActive() 发的两类 fact 从不核对数值公式与落账，接线断了（例如 heal 公式写错、
//   isExecute 阈值挪了、斩杀没落 UNIT_DEATH、hpAfter 与血量差脱节）都不会有任何体检变红。
// 机制真源（core/224-hex-actions.js L41-69，只读事实、不改主代码）：
//   heal  = floor(maxHp * 0.30)                    —— HEX_ACTIVE_HEAL
//   dmg   = floor(maxHp * 0.15)                    —— HEX_ACTIVE_DMG
//   isExecute = (hpBefore / maxHp < 0.10)          —— HEX_ACTIVE_DMG
//   isExecute && target.hp>0 ⇒ killUnit('圣火令斩杀') ⇒ hp=0，并在同场落 UNIT_DEATH fact
// 判据（以 fact 流为唯一真源，纯函数 auditHexActiveFacts，离线正反样本见
//   tests/hex-active-heal-dmg-selftest.mjs）：
//   ① 字段契约：unitUid/unitName 非空、maxHp>0、hpBefore/hpAfter 有限数且 0<=hp<=maxHp；
//   ② 公式：heal === floor(maxHp*0.30)、dmg === floor(maxHp*0.15)；
//   ③ 斩杀阈值：isExecute === (hpBefore/maxHp < 0.10)（严格小于，边界 0.10 不算斩杀）；
//   ④ hpAfter 与血量差一致：
//        heal  → hpAfter ∈ [hpBefore, min(maxHp, hpBefore+heal)]
//                （下界=截脉/寒毒/禁疗/断锤保命可把实际治疗打折到 0；上界=满血封顶）
//        dmg   → 非斩杀 hpAfter ∈ [max(0, hpBefore-dmg), hpBefore]（断锤 _dmgCap/飞天免伤可少扣）；
//                斩杀   hpAfter ∈ {0, hpBefore}——0=killUnit 落账，hpBefore=飞天等免死路径；
//   ⑤ 斩杀落账：isExecute 且 hpAfter===0 时，同场 fact 流必须有该 uid 的 UNIT_DEATH。
// 误报规避：
//   - 回放/rules-replay 不触发 UI 队列（submitHexAction 只在 ui/723 拖拽时调用），
//     标准样本零 HEX_ACTIVE fact ⇒ 本规则返回 'skip'（诚实不假绿）；可咬性由离线定向注入自证；
//   - 治疗打折/满血封顶/断锤上限/飞天免死均按区间放行，不硬判 hpAfter=hpBefore±数值；
//   - 无 facts 通道（浏览器体检）直接 skip。
// 返回契约：{ fail:true, msg } = 失败；'skip' / { fail:false, msg } = 通过。
// V1.0.0 | 2026-12-21 #251 新增：圣火令主动 HEX_ACTIVE_HEAL/DMG 数值与斩杀落账；121/123/124 + rule-domains + 8007 登记。
export const VER = 'tests/health-rules/9182-hex-active-damage-heal.js V1.0.0';

import { FACT_TYPES } from '../../infra/106-battle-enums.js';

const EPS = 1e-9;

/**
 * 纯函数：喂 fact 数组，返回 'skip' 或 { fail, msg }。
 * 供回放 test() 与离线 selftest 共用同一份判据，杜绝两份口径分叉。
 */
export function auditHexActiveFacts(facts) {
    const fs = facts || [];
    if (!fs.length) return 'skip';

    const hex = fs.filter(f => f && (f.factType === FACT_TYPES.HEX_ACTIVE_HEAL || f.factType === FACT_TYPES.HEX_ACTIVE_DMG));
    if (!hex.length) return 'skip';

    // 同场所有 UNIT_DEATH 的 uid（斩杀落账判定用；不要求顺序，killUnit 先于本 fact 落账）
    const deathUids = new Set();
    for (const f of fs) {
        if (f && f.factType === FACT_TYPES.UNIT_DEATH && f.data && f.data.uid != null) deathUids.add(f.data.uid);
    }

    const errs = [];
    let heals = 0, dmgs = 0, execs = 0;
    for (let i = 0; i < fs.length; i++) {
        const f = fs[i];
        if (!f) continue;
        const isHeal = f.factType === FACT_TYPES.HEX_ACTIVE_HEAL;
        const isDmg = f.factType === FACT_TYPES.HEX_ACTIVE_DMG;
        if (!isHeal && !isDmg) continue;
        const tag = isHeal ? 'HEX_ACTIVE_HEAL' : 'HEX_ACTIVE_DMG';
        const d = f.data || {};

        if (isHeal) heals++; else dmgs++;

        // ① 字段契约
        if (typeof d.unitUid !== 'string' || !d.unitUid) errs.push(tag + '@' + i + ' 缺 unitUid');
        if (typeof d.unitName !== 'string' || !d.unitName) errs.push(tag + '@' + i + ' 缺 unitName');
        if (!(typeof d.maxHp === 'number' && Number.isFinite(d.maxHp) && d.maxHp > 0)) {
            errs.push(tag + '@' + i + ' maxHp 非法：' + String(d.maxHp));
            continue;
        }
        const maxHp = d.maxHp;
        if (!(typeof d.hpBefore === 'number' && Number.isFinite(d.hpBefore) && d.hpBefore >= -EPS && d.hpBefore <= maxHp + EPS)) {
            errs.push(tag + '@' + i + ' hpBefore 非法：' + String(d.hpBefore));
        }
        if (!(typeof d.hpAfter === 'number' && Number.isFinite(d.hpAfter) && d.hpAfter >= -EPS && d.hpAfter <= maxHp + EPS)) {
            errs.push(tag + '@' + i + ' hpAfter 非法：' + String(d.hpAfter));
        }

        if (isHeal) {
            // ② 公式
            const wantHeal = Math.floor(maxHp * 0.30);
            if (!(typeof d.heal === 'number' && Number.isFinite(d.heal) && Math.abs(d.heal - wantHeal) < EPS)) {
                errs.push(tag + '@' + i + ' heal=' + String(d.heal) + ' ≠ floor(maxHp*0.30)=' + wantHeal);
            }
            // ④ hpAfter 与回血差一致（区间：打折→下界 hpBefore，封顶→上界 min(maxHp, hpBefore+heal)）
            const hi = Math.min(maxHp, d.hpBefore + (typeof d.heal === 'number' ? d.heal : 0));
            if (typeof d.hpAfter === 'number' && Number.isFinite(d.hpAfter)
                && (d.hpAfter < d.hpBefore - EPS || d.hpAfter > hi + EPS)) {
                errs.push(tag + '@' + i + ' hpAfter=' + String(d.hpAfter) + ' 不在回血区间 [' + d.hpBefore + ',' + hi + ']');
            }
        } else {
            // ② 公式
            const wantDmg = Math.floor(maxHp * 0.15);
            if (!(typeof d.dmg === 'number' && Number.isFinite(d.dmg) && Math.abs(d.dmg - wantDmg) < EPS)) {
                errs.push(tag + '@' + i + ' dmg=' + String(d.dmg) + ' ≠ floor(maxHp*0.15)=' + wantDmg);
            }
            // ③ 斩杀阈值（严格小于）
            const wantExec = (d.hpBefore / maxHp) < 0.10;
            if (d.isExecute !== wantExec) {
                errs.push(tag + '@' + i + ' isExecute=' + String(d.isExecute) + ' ≠ (hpBefore/maxHp<0.10)=' + wantExec);
            }
            if (d.isExecute === true) execs++;
            // ④ hpAfter 与扣血差一致
            if (typeof d.hpAfter === 'number' && Number.isFinite(d.hpAfter)) {
                if (d.isExecute === true) {
                    // 斩杀：落账 hp=0，或免死路径保持 hpBefore；两者之外即脱节
                    if (Math.abs(d.hpAfter) > EPS && Math.abs(d.hpAfter - d.hpBefore) > EPS) {
                        errs.push(tag + '@' + i + ' 斩杀 hpAfter=' + String(d.hpAfter) + ' 既非 0 也非 hpBefore');
                    }
                    // ⑤ 斩杀落账：hp=0 必须有 UNIT_DEATH
                    if (Math.abs(d.hpAfter) <= EPS && typeof d.unitUid === 'string' && !deathUids.has(d.unitUid)) {
                        errs.push(tag + '@' + i + ' 斩杀 hp=0 但同场无该 uid(' + d.unitUid + ') 的 UNIT_DEATH');
                    }
                } else {
                    const lo = Math.max(0, d.hpBefore - (typeof d.dmg === 'number' ? d.dmg : 0));
                    if (d.hpAfter < lo - EPS || d.hpAfter > d.hpBefore + EPS) {
                        errs.push(tag + '@' + i + ' hpAfter=' + String(d.hpAfter) + ' 不在扣血区间 [' + lo + ',' + d.hpBefore + ']');
                    }
                }
            }
        }
    }

    if (errs.length) {
        return { fail: true, msg: '圣火令主动数值/落账异常 ' + errs.length + ' 处：' + errs.slice(0, 3).join('；')
            + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
    }
    return { fail: false, msg: '圣火令主动数值成立：治疗 ' + heals + ' / 打击 ' + dmgs + ' / 斩杀 ' + execs };
}

export const rule337 = {
    group: '圣火令主动',
    name: '圣火令主动伤害治疗与斩杀落账(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const r = auditHexActiveFacts(facts);
        // 返回形状按 9004static-scan「规则 test 返回形状」守门：顶层 return 只能是对象字面量或
        // 'skip'/'pass' 状态词，不能把变量 r 原样透出。判据主体在纯函数里供离线自证复用：
        //   - 红路显式落 {fail:true} 并带静态前缀「圣火令主动数值/落账异常」：
        //     让 rule-false-green-scan 看见 fail:true 出口，也让 rule-branch-idle-selftest 抽得到指纹；
        //   - 放行/跳过分别还原成 {fail:false} 与 'skip' 字面量，形状合法且不改判据结论。
        if (r === 'skip') return 'skip';
        if (r && r.fail === true) {
            return { fail: true, msg: '圣火令主动数值/落账异常：' + r.msg };
        }
        return { fail: false, msg: (r && r.msg) || '' };
    }
};
