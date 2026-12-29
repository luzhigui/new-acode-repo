export const VER = 'tests/health-rules/9162-d10-mod-mul-truth.js V1.0.1';
import { CONFIG, getSisterHexEnhance } from '../../core/201-config-5v5.js';
import { sisterCfg } from '../_lib/health-rule-helpers.mjs';
const EPS = 1e-9;
const near = (a, b) => typeof a === 'number' && isFinite(a) && Math.abs(a - b) <= EPS;
const inSet = (v, set) => set.some((x) => typeof x === 'number' && isFinite(x) && near(v, x));
function buffCfg(key) {
    try { return CONFIG.BUFFS ? (CONFIG.BUFFS[key] || null) : null; } catch (e) { return null; }
}
export const rule319 = {
    group: '词条装备与套装',
    name: '乘率词条账本vs配置真值',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE) {
        const tail = [...(afterA || []), ...(afterE || [])];
        if (!tail.some((u) => u && u._mods)) return 'skip';
        const HF = buffCfg('holyFlame');
        const SD = buffCfg('soulDrain');
        const UN = buffCfg('unity');
        const LS = buffCfg('lastStand');
        const FT = buffCfg('fortify');
        const HF_S = sisterCfg('holyFlame');
        const SD_S = sisterCfg('soulDrain');
        const LS_S = sisterCfg('lastStand');
        const soulAtk = [];
        if (SD && typeof SD.atkBonus === 'number' && typeof SD.perUnitBonus === 'number') {
            for (let n = 0; n <= 20; n++) soulAtk.push(SD.atkBonus - SD.perUnitBonus * n);
        }
        if (SD_S && typeof SD_S.atkBonus === 'number' && typeof SD_S.perUnitBonus === 'number') {
            for (let n = 0; n <= 20; n++) soulAtk.push(SD_S.atkBonus - SD_S.perUnitBonus * n);
        }
        const soulDef = [];
        const maxSoulRound = Math.max(100, (CONFIG.MAX_ROUND || 35));
        for (const c of [SD, SD_S]) {
            if (!c || typeof c.defBonus !== 'number' || typeof c.perRoundBonus !== 'number') continue;
            for (let r = 1; r <= maxSoulRound; r++) {
                soulDef.push((1 + c.defBonus) * Math.pow(1 + c.perRoundBonus, r - 1) - 1);
            }
        }
        function allowed(group, stat) {
            if (group === 'holyFlame') {
                if (!HF) return null;
                const base = stat === 'def' ? HF.defBonus : HF.atkBonus;
                const sis = HF_S ? (stat === 'def' ? HF_S.defBonus : HF_S.atkBonus) : null;
                return [base, sis].filter((x) => typeof x === 'number');
            }
            if (group === 'soulDrain') return stat === 'def' ? soulDef : soulAtk;
            if (group === 'unity') {
                if (!UN || !Array.isArray(UN.tiers)) return null;
                return UN.tiers.map((t) => (stat === 'def' ? t.defBonus : t.atkBonus)).filter((x) => typeof x === 'number');
            }
            if (group === 'lastStand') {
                if (!LS) return null;
                if (stat === 'def') {
                    const p = typeof LS.defPenalty === 'number' ? LS.defPenalty : 0.2;
                    return [-p];
                }
                return [LS.atkBonus, LS_S ? LS_S.atkBonus : null].filter((x) => typeof x === 'number');
            }
            if (group === 'brotherLastStand') {
                if (!LS) return null;
                if (stat === 'def') {
                    const p = typeof LS.defPenalty === 'number' ? LS.defPenalty : 0.2;
                    return [-p];
                }
                return typeof LS.atkBonus === 'number' ? [LS.atkBonus] : null;
            }
            if (group === 'fortify') {
                if (!FT || typeof FT.defBonus !== 'number') return null;
                return stat === 'def' ? [FT.defBonus] : null;
            }
            return null;
        }
        const bad = [];
        let scanned = 0, checked = 0;
        for (const u of tail) {
            if (!u || !u._mods || typeof u._mods !== 'object') continue;
            const who = u.name || u.uid;
            for (const stat of ['atk', 'def', 'maxHp']) {
                for (const m of (u._mods[stat] || [])) {
                    scanned++;
                    if (!m || m.op !== 'mul' || typeof m.value !== 'number' || !isFinite(m.value)) continue;
                    const set = allowed(m.group, stat);
                    if (!set || set.length === 0) continue;
                    checked++;
                    if (!inSet(m.value, set)) {
                        bad.push(`${who} ${stat}（${m.group}）账本 ${m.value} 不在配置集合 {${set.map((x) => (+x.toFixed(6))).join('/')}}`);
                    }
                }
            }
        }
        if (scanned === 0) return 'skip';
        const pf = (g) => bad.filter((x) => x.indexOf('（' + g + '）') >= 0);
        const tail4 = (part) => part.slice(0, 4).join('；') + (part.length > 4 ? `（共 ${part.length} 条）` : '');
        const detail = (part) => part.slice(0, 4).map((x) => {
            const m = x.match(/^(\S+) (atk|def|maxHp)（([^）]+)）账本 (\S+) 不在配置集合 \{(.*)\}$/);
            if (!m) return x.slice(0, 40);
            const cnt = m[4] === '' ? 0 : m[4].split('/').length;
            return m[1] + ' · ' + m[2] + ' · 账本 ' + m[3] + ' 不在 ' + cnt + ' 档配置里';
        }).join('；') + (part.length > 4 ? `（共 ${part.length} 条）` : '');
        const bHoly = pf('holyFlame');
        if (bHoly.length) return { fail: true, msg: '乘率词条与配置不同源·圣火不熄：' + detail(bHoly) };
        const bSoul = pf('soulDrain');
        if (bSoul.length) return { fail: true, msg: '乘率词条与配置不同源·摄魂：' + detail(bSoul) };
        const bUnity = pf('unity');
        if (bUnity.length) return { fail: true, msg: '乘率词条与配置不同源·众志成城：' + detail(bUnity) };
        const bLast = pf('lastStand');
        if (bLast.length) return { fail: true, msg: '乘率词条与配置不同源·背水一战：' + detail(bLast) };
        const bBro = pf('brotherLastStand');
        if (bBro.length) return { fail: true, msg: '乘率词条与配置不同源·妹永久背水：' + detail(bBro) };
        const bFort = pf('fortify');
        if (bFort.length) return { fail: true, msg: '乘率词条与配置不同源·严阵以待：' + detail(bFort) };
        if (bad.length) {
            return { fail: true, msg: '乘率词条与配置不同源：' + bad.slice(0, 4).join('；') + (bad.length > 4 ? `（共 ${bad.length} 条）` : '') };
        }
        if (checked === 0) return 'skip';
        return { fail: false, msg: `乘率词条与配置逐条一致：比对 ${checked} 条（扫描 ${scanned} 条）` };
    }
};
