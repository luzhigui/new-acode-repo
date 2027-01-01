export const VER = 'tests/health-rules/9058-damage-precision.js V1.3.4';
import { FACT_TYPES, ROLE_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG } from '../../core/201-config-5v5.js';
import { isNum } from '../_lib/health-rule-helpers.mjs';
const EPS = 1e-9;
function expectCalcDamage(atk, def) {
    if (def <= 0) return atk;
    const d = atk * (atk / (atk + def));
    return Math.max(d, atk * 0.1);
}
function floor10(v) { return Math.floor(v * 10) / 10; }
function expectDisplay(real) {
    if (!(real > 0)) return 0;
    return real >= 10 ? Math.round(real) : Math.round(real * 10) / 10;
}
function hasQianKun(d) {
    const es = (d && Array.isArray(d.entries)) ? d.entries : [];
    for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (!e) continue;
        if (e.factType === FACT_TYPES.QIAN_KUN_UPGRADED || e.factType === FACT_TYPES.QIAN_KUN_BASIC) return true;
    }
    return false;
}
function qianKunFullyAbsorbed(d, dc) {
    const es = (d && Array.isArray(d.entries)) ? d.entries : [];
    if (!isNum(dc && dc.raw)) return false;
    for (let i = 0; i < es.length; i++) {
        const e = es[i];
        if (!e) continue;
        if (e.factType !== FACT_TYPES.QIAN_KUN_UPGRADED && e.factType !== FACT_TYPES.QIAN_KUN_BASIC) continue;
        const qd = e.data || {};
        if (!isNum(qd.reducePct) || !isNum(qd.absorbed)) continue;
        const reduced = Math.round(floor10(dc.raw) * (1 - qd.reducePct));
        if (reduced > 0 && qd.absorbed >= reduced - 1e-6) return true;
    }
    return false;
}
export const rule180 = {
    group: '数值回归',
    name: '伤害下限与实数精度(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
            const d = f.data || {};
            const dc = d.dmgCalc, dr = d.dmgResult;
            if (!dc || !dr || !isNum(dr.dmg)) continue;
            checked++;
            if (dr.dmg < 1 - EPS && !qianKunFullyAbsorbed(d, dc)) {
                return { fail: true, msg: '复发：最终伤害低于下限 — ' + dr.dmg + '（应 ≥1，max(1,dmg) 被绕过或提前截断）' };
            }
            if (Math.abs(dr.dmg * 10 - Math.round(dr.dmg * 10)) > 1e-6) {
                return { fail: true, msg: '复发：最终伤害尾数未收口 — ' + dr.dmg + '（出口承诺 1 位小数，中途换了取整口径）' };
            }
            if (isNum(dc.dmg) && Math.abs(dc.dmg - dr.dmg) > 1e-6) {
                return { fail: true, msg: '复发：同组两处伤害不一致 — dmgCalc=' + dc.dmg + ' / dmgResult=' + dr.dmg };
            }
            const mult = isNum(dc.dmgMultiplier) ? dc.dmgMultiplier : 1;
            const smallMult = mult < 1 - EPS;
            if (!hasQianKun(d) && !smallMult && isNum(dc.raw)) {
                const rawFloor = floor10(dc.raw);
                if (dr.dmg < rawFloor - 1e-6) {
                    return { fail: true, msg: '复发：伤害被提前取整/截低 — raw=' + dc.raw + ' → dmg=' + dr.dmg + '（界面拿到的已是抹掉小数的值）' };
                }
            }
            if (isNum(dr._shield) && dr._shield < -EPS) {
                return { fail: true, msg: '复发：临时护盾余量为负 — ' + dr._shield };
            }
            if (isNum(dr._permShield) && dr._permShield < -EPS) {
                return { fail: true, msg: '复发：永久护盾余量为负 — ' + dr._permShield };
            }
            const snap = d.snap || {};
            const pairs = [
                ['目标', snap.targetHpAfter, snap.targetHpAfterReal],
                ['出手者', snap.attackerHp, snap.attackerHpReal]
            ];
            for (let p = 0; p < pairs.length; p++) {
                const disp = pairs[p][1], real = pairs[p][2];
                if (!isNum(disp) || !isNum(real)) continue;
                if (Math.abs(disp - expectDisplay(real)) > 1e-6) {
                    return { fail: true, msg: '复发：' + pairs[p][0] + '显示血量与实数不同源 — 显示=' + disp + ' / 实数=' + real + '（出口应统一 fmtHp，中途换了取整口径）' };
                }
            }
            if (snap.attackerRole !== ROLE_TYPES.DEFENDER && isNum(dc.blockValue) &&
                isNum(dc.atkAct) && isNum(dc.dmgMultiplier)) {
                const bonus = isNum(dc.bonusDmgTotal) ? dc.bonusDmgTotal : 0;
                const expectBlock = floor10((dc.atkAct + bonus) * dc.dmgMultiplier);
                if (Math.abs(dc.blockValue - expectBlock) > 1e-6) {
                    return { fail: true, msg: '复发：抵挡值与基础项不同源 — blockValue=' + dc.blockValue + ' / 按 floor10((atkAct+加成)×乘数)=' + expectBlock + '（atkAct=' + dc.atkAct + ', 加成=' + bonus + ', 乘数=' + dc.dmgMultiplier + '）' };
                }
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
export const rule181 = {
    group: '数值回归',
    name: '伤害公式与明细一致性(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
            const d = f.data || {};
            const dc = d.dmgCalc;
            if (!dc || !dc.formula) continue;
            const fm = dc.formula;
            if (!Array.isArray(fm.terms) || fm.terms.length === 0) continue;
            checked++;
            if (fm.kind === 'normal') {
                const expect = expectCalcDamage(dc.atkAct, dc.defAct);
                const got = fm.terms[0].value;
                if (!isNum(got) || Math.abs(got - expect) > 1e-6 * Math.max(1, Math.abs(expect))) {
                    return { fail: true, msg: '复发：公式基础项与 calcDamage 不一致 — 明细=' + got + ' / 实算=' + expect + '（atk=' + dc.atkAct + ', def=' + dc.defAct + '）' };
                }
            }
            let sum = 0, sumOk = true;
            for (let t = 0; t < fm.terms.length; t++) {
                const v = fm.terms[t] && fm.terms[t].value;
                if (!isNum(v)) { sumOk = false; break; }
                sum += v;
            }
            if (sumOk) {
                const bonus = isNum(dc.bonusDmgTotal) ? dc.bonusDmgTotal : 0;
                const mult = isNum(dc.dmgMultiplier) ? dc.dmgMultiplier : 1;
                const expectRaw = (sum + bonus) * mult;
                const tol = Math.max(0.02, 1e-6 * Math.abs(expectRaw));
                if (isNum(dc.raw) && Math.abs(dc.raw - expectRaw) > tol) {
                    return { fail: true, msg: '复发：raw 与分项不一致 — raw=' + dc.raw + ' / 分项×乘数+加成=' + expectRaw + '（中途被取整或分项漏算）' };
                }
            }
            const bEnt = Array.isArray(dc.bonusDmgEntries) ? dc.bonusDmgEntries : [];
            let bSum = 0;
            for (let b = 0; b < bEnt.length; b++) {
                if (bEnt[b] && isNum(bEnt[b].value)) bSum += bEnt[b].value;
            }
            if (isNum(dc.bonusDmgTotal) && Math.abs(bSum - dc.bonusDmgTotal) > Math.max(0.02, 1e-6 * Math.abs(dc.bonusDmgTotal))) {
                return { fail: true, msg: '复发：加成明细与总量不一致 — 明细和=' + bSum + ' / 总量=' + dc.bonusDmgTotal };
            }
            const mEnt = Array.isArray(dc.dmgMultiplierEntries) ? dc.dmgMultiplierEntries : [];
            if (mEnt.length > 0) {
                let prod = 1, pOk = true;
                for (let m = 0; m < mEnt.length; m++) {
                    // 「背水一战易伤」是在 damageModifiers 之后对最终 dmg 追加的乘区（core/231），
                    //   只进展示明细不进 dc.dmgMultiplier；比较明细积与 dmgMultiplier 时须剔除（#513）。
                    if (mEnt[m] && mEnt[m].label === '背水一战易伤') continue;
                    const v = mEnt[m] && mEnt[m].value;
                    if (!isNum(v)) { pOk = false; break; }
                    prod *= v;
                }
                if (pOk && isNum(dc.dmgMultiplier) && Math.abs(prod - dc.dmgMultiplier) > 1e-6 * Math.max(1, Math.abs(dc.dmgMultiplier))) {
                    return { fail: true, msg: '复发：乘数明细与总量不一致 — 明细积=' + prod + ' / 总量=' + dc.dmgMultiplier };
                }
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
export const rule182 = {
    group: '数值回归',
    name: '攻击防御波动与减伤边界(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        const ATK_VAR = CONFIG.ATK_VAR;
        const DEF_VAR = CONFIG.DEF_VAR;
        const H_MIN = CONFIG.HP_BONUS_MIN + 1;   // rng.nextInt(MIN+1, MAX) 的取值下界
        const H_MAX = CONFIG.HP_BONUS_MAX;
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
            const d = f.data || {};
            const dc = d.dmgCalc;
            if (!dc) continue;
            checked++;
            const av = (isNum(dc.atkAct) && isNum(dc.atkBase)) ? dc.atkAct - dc.atkBase : NaN;
            if (!isNum(av) || av < 1 - EPS || av > ATK_VAR + EPS) {
                return { fail: true, msg: '复发：攻击波动越界 — atkAct-atkBase=' + av + '（合法 1~' + ATK_VAR + '）' };
            }
            const dv = (isNum(dc.defAct) && isNum(dc.defBase)) ? dc.defAct - dc.defBase : NaN;
            if (!isNum(dv) || dv < 1 - EPS || dv > DEF_VAR + EPS) {
                return { fail: true, msg: '复发：防御波动越界 — defAct-defBase=' + dv + '（合法 1~' + DEF_VAR + '）' };
            }
            if (!isNum(dc.hpBonus) || dc.hpBonus < H_MIN - EPS || dc.hpBonus > H_MAX + EPS) {
                return { fail: true, msg: '复发：波动减伤越界 — hpBonus=' + dc.hpBonus + '（合法 ' + H_MIN + '~' + H_MAX + '）' };
            }
            if (Math.abs(av - Math.round(av)) > 1e-6 || Math.abs(dv - Math.round(dv)) > 1e-6 ||
                Math.abs(dc.hpBonus - Math.round(dc.hpBonus)) > 1e-6) {
                return { fail: true, msg: '复发：波动值非整数 — atkVar=' + av + ' defVar=' + dv + ' hpBonus=' + dc.hpBonus };
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
export const rule183 = {
    group: '数值回归',
    name: '完全挡下仍记伤害(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
            const d = f.data || {};
            const dc = d.dmgCalc, dr = d.dmgResult;
            if (!dc || !dr || !isNum(dr.dmg)) continue;
            const es = Array.isArray(d.entries) ? d.entries : [];
            let qk = null;
            for (let e = 0; e < es.length; e++) {
                const it = es[e];
                if (!it) continue;
                if (it.factType === FACT_TYPES.QIAN_KUN_UPGRADED || it.factType === FACT_TYPES.QIAN_KUN_BASIC) { qk = it; break; }
            }
            if (!qk) continue;
            const qd = qk.data || {};
            if (!isNum(qd.reducePct) || !isNum(qd.absorbed)) continue;
            if (!isNum(dc.raw)) continue;
            checked++;
            const reducedDmg = Math.round(floor10(dc.raw) * (1 - qd.reducePct));
            if (reducedDmg > 0 && qd.absorbed >= reducedDmg - 1e-6 && dr.dmg === 1 && Math.abs(dr.dmg - 1) < EPS) {
                return { fail: true, msg: '复发：完全挡下仍记 1 点伤害 — reduced=' + reducedDmg + ' 全被护盾吸收(' + qd.absorbed + ')，最终 dmg=1（下限抬升越界）' };
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
export const rule184 = {
    group: '数值回归',
    name: '暴击计数与事实一致(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        const ATK_VAR = CONFIG.ATK_VAR;
        const critByUid = {};
        const immuneCritByUid = {};   // 仅用于定性取证：免疫 fact 里也带 dmgCalc
        let attackCount = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || (f.factType !== FACT_TYPES.ATTACK && f.factType !== FACT_TYPES.IMMUNE)) continue;
            const d = f.data || {};
            const dc = d.dmgCalc;
            if (!dc || !isNum(dc.atkAct) || !isNum(dc.atkBase)) continue;
            const isCrit = dc.atkAct - dc.atkBase >= ATK_VAR - EPS;
            const uid = d.attacker && d.attacker.uid;
            if (uid === undefined || uid === null) continue;
            if (f.factType === FACT_TYPES.IMMUNE) {
                if (isCrit) immuneCritByUid[uid] = (immuneCritByUid[uid] || 0) + 1;
                continue;
            }
            attackCount++;
            if (isCrit) critByUid[uid] = (critByUid[uid] || 0) + 1;
        }
        if (attackCount === 0) return 'skip';
        const finalByUid = {};
        const collect = (arr) => {
            if (!Array.isArray(arr)) return;
            for (let i = 0; i < arr.length; i++) {
                const u = arr[i];
                if (u && u.uid !== undefined) finalByUid[u.uid] = u;
            }
        };
        collect(afterA); collect(afterE);
        const initByUid = {};
        const collectInit = (arr) => {
            if (!Array.isArray(arr)) return;
            for (let i = 0; i < arr.length; i++) {
                const u = arr[i];
                if (u && u.uid !== undefined) initByUid[u.uid] = u;
            }
        };
        collectInit(beforeA); collectInit(beforeE);
        let compared = 0;
        for (const uid in critByUid) {
            const fin = finalByUid[uid];
            if (!fin || !isNum(fin.critCount)) continue;   // 终局找不到该单位（召唤物已清场）→ 不比
            const init = initByUid[uid];
            const base = (init && isNum(init.critCount)) ? init.critCount : 0;
            compared++;
            if (fin.critCount - base !== critByUid[uid]) {
                return { fail: true, msg: '复发：暴击次数对不上 — ' + (fin.name || uid) + ' 战报记到暴击 ' + critByUid[uid] + ' 次，单位 critCount 从 ' + base + ' 涨到 ' + fin.critCount + '（多段应每段各记 1 次；免疫事实里另有暴击 ' + (immuneCritByUid[uid] || 0) + ' 次）' };
            }
        }
        if (compared === 0) return 'skip';
        return { fail: false };
    }
};
export const rule185 = {
    group: '数值回归',
    name: '溅射击中数值与目标(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || (f.factType !== FACT_TYPES.METEOR_SHOWER_SPLASH && f.factType !== FACT_TYPES.WIND_ASSAULT_SPLASH)) continue;
            const d = f.data || {};
            const targets = Array.isArray(d.targets) ? d.targets : [];
            if (targets.length === 0) continue;
            checked++;
            const val = d.splashDmg;
            if (!isNum(val) || val < 1 - EPS) {
                return { fail: true, msg: '复发：溅射伤害不是正整数 — splashDmg=' + val + '（' + targets.length + ' 个目标，应 ≥1）' };
            }
            if (Math.abs(val - Math.round(val)) > 1e-6) {
                return { fail: true, msg: '复发：溅射伤害带小数 — splashDmg=' + val + '（引擎口径 Math.floor，应为整数）' };
            }
            const seen = {};
            for (let t = 0; t < targets.length; t++) {
                const uid = targets[t] && targets[t].uid;
                if (uid === undefined || uid === null) continue;
                if (seen[uid]) {
                    return { fail: true, msg: '复发：同一段溅射重复命中同一目标 — uid=' + uid + '（' + (targets[t].name || '') + '）' };
                }
                seen[uid] = true;
            }
            if (d.defReduce !== undefined && (!isNum(d.defReduce) || d.defReduce <= 0)) {
                return { fail: true, msg: '复发：溅射降防值非法 — defReduce=' + d.defReduce + '（应为正数，负数=被溅射者反而加防）' };
            }
            if (d.defReduce !== undefined && Math.abs(d.defReduce - Math.round(d.defReduce)) > 1e-6) {
                return { fail: true, msg: '复发：溅射降防值非整数 — defReduce=' + d.defReduce + '（防御按整数档夹取，声明侧不得留小数）' };
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
export const rule186 = {
    group: '数值回归',
    name: '真伤数值与公式一致(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        const ratio = CONFIG.ZHANG_RONGHUI_RATIO;
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.RONG_HUI_BONUS) {
                if (!isNum(d.extra) || !isNum(d.targetAtk) || !isNum(d.targetDef)) continue;
                checked++;
                const expect = Math.floor(Math.abs(d.targetAtk - d.targetDef) * ratio);
                const tol = ratio * 2 + 0.5;
                if (Math.abs(d.extra - expect) > tol) {
                    return { fail: true, msg: '复发：融会贯通真伤与公式不一致 — extra=' + d.extra + ' / 按|目标攻−目标防|×比例算=' + expect + '（攻=' + d.targetAtk + ', 防=' + d.targetDef + '）' };
                }
                if (d.extra < 0 || Math.abs(d.extra - Math.round(d.extra)) > 1e-6) {
                    return { fail: true, msg: '复发：融会贯通真伤非自然数 — extra=' + d.extra };
                }
            } else if (f.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                const note = d.note;
                if (typeof note !== 'string' || note.indexOf('真伤') < 0) continue;
                const m = note.match(/受\s*([^\s]+)\s*真伤/);
                if (!m) continue;
                checked++;
                const n = Number(m[1]);
                if (!isNum(n) || n < 1 || Math.abs(n - Math.round(n)) > 1e-6) {
                    return { fail: true, msg: '复发：飞箭雨真伤不是正整数 — 文案「' + note + '」' };
                }
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
export const rule187 = {
    group: '数值回归',
    name: '护盾吸收与扣血对账(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
            const d = f.data || {};
            const dc = d.dmgCalc, dr = d.dmgResult, snap = d.snap;
            if (!dc || !dr || !snap || !isNum(dr.dmg) || !isNum(dr.hpBefore)) continue;
            const afterHp = isNum(snap.targetHpAfterReal) ? snap.targetHpAfterReal : snap.targetHpAfter;
            if (!isNum(afterHp)) continue;
            checked++;
            const tol = isNum(snap.targetHpAfterReal) ? 1e-6 : 0.6;
            const dropped = dr.hpBefore - afterHp;   // >0 表示这次攻击后血量下降
            const shieldLeft = (isNum(dr._shield) ? dr._shield : 0) + (isNum(dr._permShield) ? dr._permShield : 0);
            if (shieldLeft > EPS && dropped > tol) {
                return { fail: true, msg: '复发：护盾还有剩余却扣了血 — 剩盾=' + shieldLeft + '，本击扣血=' + dropped.toFixed(2) + '（盾应先吸满再扣血）' };
            }
            const net = Math.max(0, dr.dmg - (isNum(dc.hpBonus) ? dc.hpBonus : 0));
            if (dropped > net + tol) {
                return { fail: true, msg: '复发：本击扣血超过上报伤害 — 扣血=' + dropped.toFixed(2) + ' / 上报净伤=' + net.toFixed(2) + '（盾/上限只会少扣，多扣=重复结算）' };
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
export const rule188 = {
    group: '数值回归',
    name: '破防后伤害与减防值一致(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
            const d = f.data || {};
            const dc = d.dmgCalc;
            if (!dc) continue;
            const es = Array.isArray(d.entries) ? d.entries : [];
            let brk = null;
            for (let e = 0; e < es.length; e++) {
                if (es[e] && es[e].factType === FACT_TYPES.BREAK_DEF) { brk = es[e]; break; }
            }
            if (!brk || !brk.data || !isNum(brk.data.reduce)) continue;
            checked++;
            const reduce = brk.data.reduce;
            if (!isNum(dc.defReduced) || Math.abs(dc.defReduced - reduce) > 1e-6) {
                let prevBrk = 0, samePair = 0;
                for (let j = i - 1; j >= 0; j--) {
                    const p = facts[j];
                    if (!p || p.factType !== FACT_TYPES.ATTACK) continue;
                    const pd = p.data || {};
                    if (!pd.attacker || !pd.target || pd.attacker.uid !== d.attacker.uid || pd.target.uid !== d.target.uid) continue;
                    samePair++;
                    if ((Array.isArray(pd.entries) ? pd.entries : []).some(x => x && x.factType === FACT_TYPES.BREAK_DEF)) prevBrk++;
                }
                return { fail: true, msg: '复发：破防声明值与实算不一致 — 战报减防=' + reduce + ' / 实算 defReduced=' + dc.defReduced + '（defBase=' + dc.defBase + ', targetDef=' + (d.target && d.target.def) + ', samePair=' + samePair + ', prevBrk=' + prevBrk + '）' };
            }
            if (!isNum(dc.defBase) || dc.defBase < -EPS) {
                return { fail: true, msg: '复发：破防后基础防御为负 — defBase=' + dc.defBase + '（减防应夹到目标当前防御）' };
            }
            if (Math.abs(dc.defBase - Math.round(dc.defBase)) > 1e-6) {
                return { fail: true, msg: '复发：破防后基础防御非整数 — defBase=' + dc.defBase };
            }
            if (dc.defReduced < -EPS || Math.abs(dc.defReduced - Math.round(dc.defReduced)) > 1e-6) {
                return { fail: true, msg: '复发：减防量非整数/为负 — defReduced=' + dc.defReduced + '（整数档应 ≥0 且无小数）' };
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
export const rule189 = {
    group: '数值回归',
    name: '多段攻击段间血量链(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        const HP_RISK = {
            [FACT_TYPES.HEAL]: 1,
            [FACT_TYPES.RONG_HUI_BONUS]: 1,
            [FACT_TYPES.METEOR_SHOWER_MAIN]: 1,
            [FACT_TYPES.STAT_CHANGE_APPLY]: 1,
            [FACT_TYPES.CLAW_HIT]: 1,
            [FACT_TYPES.CLAW_EXECUTE]: 1,
            [FACT_TYPES.WARRIOR_EXECUTE]: 1,
            [FACT_TYPES.XUAN_MING_DOT]: 1,
            [FACT_TYPES.ROUND_START]: 1,
            [FACT_TYPES.ROUND_END]: 1,
            [FACT_TYPES.FORTIFY_SHIELD]: 1,
            [FACT_TYPES.SPIDER_TRANSFORM]: 1,
            [FACT_TYPES.KUAI_LE_HEAL]: 1,
            [FACT_TYPES.HOT_BLOOD_HEAL]: 1,
            [FACT_TYPES.FLYER_REGEN]: 1,
            [FACT_TYPES.BLOOD_THIRST_LEECH]: 1,
            [FACT_TYPES.WEI_LEECH]: 1,
            [FACT_TYPES.CLAW_HEAL]: 1,
            [FACT_TYPES.WEI_DODGE_LEECH]: 1,
            [FACT_TYPES.QIAN_KUN_DERIVED]: 1,
            [FACT_TYPES.ENDLESS_BREATH]: 1,
            [FACT_TYPES.PHANTOM_DISGUISE_HEAL]: 1
        };
        const atks = [];
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
            const d = f.data || {};
            const dc = d && d.dmgCalc, dr = d && d.dmgResult, snap = d && d.snap;
            if (!dc || !dr || !snap) continue;
            atks.push({
                idx: i,
                att: d.attacker && d.attacker.uid,
                tgt: d.target && d.target.uid,
                hpBefore: dr.hpBefore,
                afterReal: snap.targetHpAfterReal,
                dmg: dr.dmg,
                hpBonus: dc.hpBonus,
                attName: d.attacker && d.attacker.name,
                tgtName: d.target && d.target.name
            });
        }
        if (atks.length < 2) return 'skip';
        let checked = 0;
        for (let k = 1; k < atks.length; k++) {
            const prev = atks[k - 1], cur = atks[k];
            if (prev.att === undefined || cur.att === undefined) continue;
            if (prev.att !== cur.att || prev.tgt !== cur.tgt) continue;   // 只看同一出手者打同一目标
            if (!isNum(prev.afterReal) || !isNum(cur.hpBefore)) continue;
            let risk = false;
            for (let j = prev.idx + 1; j < cur.idx; j++) {
                const n = facts[j];
                if (!n) continue;
                if (HP_RISK[n.factType]) { risk = true; break; }
                if (n.factType === FACT_TYPES.SKILL_ANNOUNCE && n.data && typeof n.data.note === 'string') {
                    const note = n.data.note;
                    const selfHeal = (note.indexOf('回复') >= 0 || note.indexOf('恢复') >= 0) && note.indexOf('生命') >= 0
                        && (n.data.unitUid === cur.tgt || n.data.floatUid === cur.tgt);
                    if (note.indexOf('真伤') >= 0 || note.indexOf('自损') >= 0 || selfHeal) {
                        risk = true; break;
                    }
                }
            }
            if (risk) continue;
            checked++;
            const drift = cur.hpBefore - prev.afterReal;
            if (drift > 0.6) {
                const between = [];
                for (let j = prev.idx + 1; j < cur.idx; j++) {
                    const n = facts[j];
                    if (!n || !n.factType) continue;
                    const dd = n.data || {};
                    between.push(n.factType + (dd.note ? '[' + dd.note + ']' : dd.reason ? '[' + dd.reason + ']' : dd.label ? '[' + dd.label + ']' : dd.heal !== undefined ? '[heal=' + dd.heal + ']' : dd.delta !== undefined ? '[delta=' + dd.delta + ']' : ''));
                }
                return { fail: true, msg: '复发：多段攻击段间血量回升 — ' + (prev.attName || prev.att) + '→' + (prev.tgtName || prev.tgt) + ' 上一段落点=' + prev.afterReal + '，本段起始=' + cur.hpBefore + '（扣血没落地或账外回血；段间事实=' + between.join(',') + '）' };
            }
            const net = Math.max(0, (isNum(prev.dmg) ? prev.dmg : 0) - (isNum(prev.hpBonus) ? prev.hpBonus : 0));
            if (drift < -(net + 0.6)) {
                const between = [];
                for (let j = prev.idx + 1; j < cur.idx; j++) {
                    const n = facts[j];
                    if (!n || !n.factType) continue;
                    const dd = n.data || {};
                    between.push(n.factType + (dd.note ? '[' + dd.note + ']' : dd.reason ? '[' + dd.reason + ']' : dd.label ? '[' + dd.label + ']' : dd.heal !== undefined ? '[heal=' + dd.heal + ']' : dd.delta !== undefined ? '[delta=' + dd.delta + ']' : ''));
                }
                return { fail: true, msg: '复发：多段攻击段间多扣了血 — ' + (prev.attName || prev.att) + '→' + (prev.tgtName || prev.tgt) + ' 上一段落点=' + prev.afterReal + '(dmg=' + prev.dmg + ',hpBonus=' + prev.hpBonus + ')，本段起始=' + cur.hpBefore + '（上一段净伤 ' + net.toFixed(2) + '，疑似同段重复结算；段间事实=' + between.join(',') + '）' };
            }
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
