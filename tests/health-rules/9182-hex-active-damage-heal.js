export const VER = 'tests/health-rules/9182-hex-active-damage-heal.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const EPS = 1e-9;
export function auditHexActiveFacts(facts) {
    const fs = facts || [];
    if (!fs.length) return 'skip';
    const hex = fs.filter(f => f && (f.factType === FACT_TYPES.HEX_ACTIVE_HEAL || f.factType === FACT_TYPES.HEX_ACTIVE_DMG));
    if (!hex.length) return 'skip';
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
            const wantHeal = Math.floor(maxHp * 0.30);
            if (!(typeof d.heal === 'number' && Number.isFinite(d.heal) && Math.abs(d.heal - wantHeal) < EPS)) {
                errs.push(tag + '@' + i + ' heal=' + String(d.heal) + ' ≠ floor(maxHp*0.30)=' + wantHeal);
            }
            const hi = Math.min(maxHp, d.hpBefore + (typeof d.heal === 'number' ? d.heal : 0));
            if (typeof d.hpAfter === 'number' && Number.isFinite(d.hpAfter)
                && (d.hpAfter < d.hpBefore - EPS || d.hpAfter > hi + EPS)) {
                errs.push(tag + '@' + i + ' hpAfter=' + String(d.hpAfter) + ' 不在回血区间 [' + d.hpBefore + ',' + hi + ']');
            }
        } else {
            const wantDmg = Math.floor(maxHp * 0.15);
            if (!(typeof d.dmg === 'number' && Number.isFinite(d.dmg) && Math.abs(d.dmg - wantDmg) < EPS)) {
                errs.push(tag + '@' + i + ' dmg=' + String(d.dmg) + ' ≠ floor(maxHp*0.15)=' + wantDmg);
            }
            const wantExec = (d.hpBefore / maxHp) < 0.10;
            if (d.isExecute !== wantExec) {
                errs.push(tag + '@' + i + ' isExecute=' + String(d.isExecute) + ' ≠ (hpBefore/maxHp<0.10)=' + wantExec);
            }
            if (d.isExecute === true) execs++;
            if (typeof d.hpAfter === 'number' && Number.isFinite(d.hpAfter)) {
                if (d.isExecute === true) {
                    if (Math.abs(d.hpAfter) > EPS && Math.abs(d.hpAfter - d.hpBefore) > EPS) {
                        errs.push(tag + '@' + i + ' 斩杀 hpAfter=' + String(d.hpAfter) + ' 既非 0 也非 hpBefore');
                    }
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
        if (r === 'skip') return 'skip';
        if (r && r.fail === true) {
            return { fail: true, msg: '圣火令主动数值/落账异常：' + r.msg };
        }
        return { fail: false, msg: (r && r.msg) || '' };
    }
};
