export const VER = 'tests/health-rules/9079-buff-effect-decl.js V1.0.1';
import { FACT_TYPES, CAMP_TYPES, BUFF_TYPES } from '../../infra/106-battle-enums.js';
import { CONFIG, getSisterHexEnhance, getBrotherHexEnhance, getSkillParams } from '../../core/201-config-5v5.js';
import { normCamp, sisterCfg } from '../_lib/health-rule-helpers.mjs';
const EPS = 1e-9;
function near(a, b) {
    return typeof a === 'number' && isFinite(a) && Math.abs(a - b) <= EPS;
}
function buffCfg(key) {
    try { return CONFIG.BUFFS ? (CONFIG.BUFFS[key] || null) : null; } catch (e) { return null; }
}
function brotherCfg(key) {
    try { return getBrotherHexEnhance(key) || null; } catch (e) { return null; }
}
function masteryParams() {
    try { return getSkillParams('小昭', 'mastery') || null; } catch (e) { return null; }
}
function unitsOf(t) {
    if (Array.isArray(t)) return t;
    if (t && Array.isArray(t.units)) return t.units;
    return [];
}
function aliveSister(team) {
    return unitsOf(team).some(u => u && u.isXiaoZhaoSister && u.alive !== false);
}
export const rule228 = {
    group: 'buff加成对账',
    name: 'buff加成声明与配置真值(回归)',
    test: function (ctx, log, beforeAllies, beforeEnemies) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const fails = [];
        const entries = []; // { f, round }
        let round = 0;
        let summaryN = 0;
        let applyN = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || typeof f !== 'object') continue;
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (f.data && typeof f.data.round === 'number') ? f.data.round : round + 1;
                continue;
            }
            if (f.factType === FACT_TYPES.BUFF_SUMMARY) summaryN++;
            entries.push({ f: f, round: round });
        }
        if (summaryN === 0) return 'skip';
        const sumKeys = {}; // round|camp -> Set
        const sumSeen = {}; // round|camp|key -> count
        const aliveUids = {}; // round|camp -> Set(uid)：BUFF_SUMMARY 自带该阵营当回合存活名单
        for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            if (e.f.factType !== FACT_TYPES.BUFF_SUMMARY) continue;
            const b = e.f.data && e.f.data.buff;
            const camp0 = normCamp(b && b.target);
            if (Array.isArray(e.f.data && e.f.data.allyTeamUids)) {
                aliveUids[e.round + '|' + camp0] = new Set(e.f.data.allyTeamUids);
            }
            if (!b || typeof b.key !== 'string' || b.key === '') continue;
            if (typeof b.remaining === 'number' && !isFinite(b.remaining)) continue; // 整局假摘要（如 311 张三丰·严阵以待，remaining=Infinity）：无剩余回合语义，归 227/229
            if (typeof b.remaining === 'number' && isFinite(b.remaining) && b.remaining <= 0) continue; // 227 负责
            const camp = normCamp(b.target);
            const k1 = e.round + '|' + camp;
            if (!sumKeys[k1]) sumKeys[k1] = {};
            sumKeys[k1][b.key] = true;
            const k2 = k1 + '|' + b.key;
            sumSeen[k2] = (sumSeen[k2] || 0) + 1;
        }
        for (const k2 in sumSeen) {
            if (sumSeen[k2] > 1) {
                const parts = k2.split('|');
                fails.push(`buff加成声明：第${parts[0]}回合 ${parts[1]} 方 ${parts[2]} 摘要出现 ${sumSeen[k2]} 条（重复挂载）`);
            }
        }
        const sisterUids = new Set();
        function collectSisterUids(team) {
            unitsOf(team).forEach(u => {
                if (u && u.isXiaoZhaoSister && u.alive !== false && u.uid != null) sisterUids.add(u.uid);
            });
        }
        collectSisterUids(beforeAllies); collectSisterUids(beforeEnemies);
        collectSisterUids(ctx.beforeA); collectSisterUids(ctx.beforeE);
        collectSisterUids(ctx.UI && ctx.UI.allyTeam); collectSisterUids(ctx.UI && ctx.UI.enemyTeam);
        collectSisterUids(ctx.snapshot && ctx.snapshot.ally); collectSisterUids(ctx.snapshot && ctx.snapshot.enemy);
        function hasSister(camp, r) {
            const alive = aliveUids[r + '|' + camp];
            if (alive) return [...alive].some(uid => sisterUids.has(uid));
            const cur = camp === CAMP_TYPES.ENEMY ? (ctx.UI && ctx.UI.enemyTeam) : (ctx.UI && ctx.UI.allyTeam);
            const snap = camp === CAMP_TYPES.ENEMY ? (ctx.snapshot && ctx.snapshot.enemy) : (ctx.snapshot && ctx.snapshot.ally);
            const pos = camp === CAMP_TYPES.ENEMY ? (beforeEnemies || ctx.beforeE) : (beforeAllies || ctx.beforeA);
            return aliveSister(cur) || aliveSister(snap) || aliveSister(pos);
        }
        function holdsBuff(r, camp, key) {
            const set = sumKeys[r + '|' + camp];
            return !!(set && set[key]);
        }
        const applyDup = {}; // round|type|uid|camp|field -> count
        const lastStandByUid = {};
        const unityPair = {}; // round|uid -> { atk, def }
        const HF = buffCfg(BUFF_TYPES.HOLY_FLAME);
        const SD = buffCfg(BUFF_TYPES.SOUL_DRAIN);
        const LS = buffCfg(BUFF_TYPES.LAST_STAND);
        const UN = buffCfg(BUFF_TYPES.UNITY);
        const HF_S = sisterCfg(BUFF_TYPES.HOLY_FLAME);
        const SD_S = sisterCfg(BUFF_TYPES.SOUL_DRAIN);
        const LS_S = sisterCfg(BUFF_TYPES.LAST_STAND);
        for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            const f = e.f;
            const t = f.factType;
            const isApply = (t === FACT_TYPES.HOLY_FLAME_APPLY || t === FACT_TYPES.SOUL_DRAIN_APPLY
                || t === FACT_TYPES.LAST_STAND_APPLY || t === FACT_TYPES.UNITY_APPLY);
            if (!isApply) continue;
            applyN++;
            const d = f.data || {};
            const uid = d.unitUid;
            const camp = normCamp(d.camp);
            const field = d.field;
            if (uid == null || uid === '') {
                fails.push(`buff加成声明：第${e.round}回合 ${t} 缺 unitUid（无法判重）`);
                continue;
            }
            if (d.op !== 'mul' || typeof d.ratio !== 'number' || !isFinite(d.ratio)) {
                fails.push(`buff加成声明：第${e.round}回合 ${t} 声明形态破损（op=${d.op}, ratio=${String(d.ratio)}）`);
                continue;
            }
            const dupKey = e.round + '|' + t + '|' + uid + '|' + camp + '|' + field;
            applyDup[dupKey] = (applyDup[dupKey] || 0) + 1;
            if (t === FACT_TYPES.HOLY_FLAME_APPLY) {
                if (!HF) continue;
                const sister = hasSister(camp, e.round);
                const teamBuff = holdsBuff(e.round, camp, BUFF_TYPES.HOLY_FLAME);
                const baseVal = field === 'def' ? HF.defBonus : HF.atkBonus;
                const sisVal = HF_S ? (field === 'def' ? HF_S.defBonus : HF_S.atkBonus) : null;
                if (sister && teamBuff && sisVal != null) {
                    if (!near(d.ratio, sisVal)) {
                        fails.push(`buff加成声明：第${e.round}回合 圣火令 ${field} 声明 ${d.ratio}，姊强化应为 ${sisVal}（基础 ${baseVal}）`);
                    }
                } else if (!near(d.ratio, baseVal)) {
                    fails.push(`buff加成声明：第${e.round}回合 圣火令 ${field} 声明 ${d.ratio}，配置应为 ${baseVal}`);
                }
            } else if (t === FACT_TYPES.UNITY_APPLY) {
                if (!UN || !Array.isArray(UN.tiers)) continue;
                const vals = UN.tiers.map(x => (field === 'def' ? x.defBonus : x.atkBonus));
                if (!vals.some(v => near(d.ratio, v))) {
                    fails.push(`buff加成声明：第${e.round}回合 众志成城 ${field} 声明 ${d.ratio} 不在档位 ${vals.join('/')}`);
                }
                const pk = e.round + '|' + uid;
                if (!unityPair[pk]) unityPair[pk] = {};
                unityPair[pk][field === 'def' ? 'def' : 'atk'] = d.ratio;
            } else if (t === FACT_TYPES.SOUL_DRAIN_APPLY) {
                if (!SD) continue;
                if (field === 'def') {
                    const expect = (1 + (SD.defBonus || 0)) * Math.pow(1 + (SD.perRoundBonus || 0), e.round - 1) - 1;
                    if (!near(d.ratio, expect)) {
                        fails.push(`buff加成声明：第${e.round}回合 摄魂 def 声明 ${d.ratio}，配置应为 ${expect}`);
                    }
                } else {
                    const casterCamp = camp === CAMP_TYPES.ENEMY ? CAMP_TYPES.ALLY : CAMP_TYPES.ENEMY;
                    const useSis = holdsBuff(e.round, casterCamp, BUFF_TYPES.SOUL_DRAIN) && hasSister(casterCamp, e.round) && SD_S;
                    const base = useSis ? SD_S.atkBonus : SD.atkBonus;
                    const step = useSis ? SD_S.perUnitBonus : SD.perUnitBonus;
                    if (typeof step !== 'number' || step === 0) continue;
                    const k = (base - d.ratio) / step;
                    const kOk = k >= -EPS && Math.abs(k - Math.round(k)) <= 1e-6;
                    if (!kOk) {
                        fails.push(`buff加成声明：第${e.round}回合 摄魂 atk 声明 ${d.ratio}，配置栅格应为 ${base}−${step}×N（${useSis ? '姊版' : '基础'}）`);
                    }
                }
            } else if (t === FACT_TYPES.LAST_STAND_APPLY) {
                if (!LS) continue;
                if (field === 'def') {
                    const penalty = typeof LS.defPenalty === 'number' ? LS.defPenalty : 0.2;
                    if (!near(d.ratio, -penalty)) {
                        fails.push(`buff加成声明：第${e.round}回合 背水一战 def 声明 ${d.ratio}，配置应为 ${-penalty}`);
                    }
                } else {
                    const okBase = near(d.ratio, LS.atkBonus);
                    const okSis = LS_S && near(d.ratio, LS_S.atkBonus);
                    if (hasSister(camp, e.round) ? !(okBase || okSis) : !okBase) {
                        fails.push(`buff加成声明：第${e.round}回合 背水一战 atk 声明 ${d.ratio}，配置应为 ${LS.atkBonus}${LS_S ? ' 或 ' + LS_S.atkBonus : ''}`);
                    }
                }
                if (field !== 'def') {
                    const uk = String(uid);
                    lastStandByUid[uk] = (lastStandByUid[uk] || 0) + 1;
                }
            }
        }
        for (const k in applyDup) {
            if (applyDup[k] > 1) {
                const p = k.split('|');
                fails.push(`buff加成声明：第${p[0]}回合 ${p[1]} 对 ${p[2]}（${p[4]}）施加 ${applyDup[k]} 条（重复施加）`);
            }
        }
        for (const uk in lastStandByUid) {
            if (lastStandByUid[uk] > 1) {
                fails.push(`buff加成声明：单位 ${uk} 整局触发背水一战 ${lastStandByUid[uk]} 次（应仅 1 次）`);
            }
        }
        if (UN && Array.isArray(UN.tiers)) {
            for (const pk in unityPair) {
                const pair = unityPair[pk];
                if (pair.atk == null || pair.def == null) continue;
                const ok = UN.tiers.some(x => near(pair.atk, x.atkBonus) && near(pair.def, x.defBonus));
                if (!ok) fails.push(`buff加成声明：第${pk.split('|')[0]}回合 众志成城 攻防 ${pair.atk}/${pair.def} 不同档`);
            }
        }
        const CARRY = brotherCfg('carry');
        const MAST = masteryParams();
        const carryDup = {}; // round|uid -> count
        let carryN = 0;
        for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            if (e.f.factType !== FACT_TYPES.XIAO_ZHAO_CARRY_APPLY) continue;
            carryN++;
            const d = e.f.data || {};
            if (d.unitUid == null || d.unitUid === '') {
                fails.push(`第${e.round}回合 妹永久carry 缺 unitUid（无法判重）`);
                continue;
            }
            const ck = e.round + '|' + d.unitUid;
            carryDup[ck] = (carryDup[ck] || 0) + 1;
            if (!CARRY || typeof CARRY.layersBase !== 'number'
                || typeof CARRY.layersPerR1 !== 'number' || typeof CARRY.layersPerR2 !== 'number') {
                fails.push('002-hex-enhance.json 缺 brother.carry.layersBase/layersPerR1/layersPerR2');
                continue;
            }
            if (!MAST || typeof MAST.atkPer !== 'number' || typeof MAST.defPer !== 'number' || typeof MAST.hpPer !== 'number') {
                fails.push('小昭.mastery 缺 atkPer/defPer/hpPer（逐层加成无法对账）');
                continue;
            }
            if (typeof d.layers !== 'number' || !isFinite(d.layers) || d.layers < CARRY.layersBase) {
                fails.push(`第${e.round}回合 妹永久carry layers=${String(d.layers)} 非法（应 ≥ 基础 ${CARRY.layersBase}）`);
                continue;
            }
            let onGrid = false;
            for (let k1 = 0; k1 <= 20 && !onGrid; k1++) {
                for (let k2 = 0; k2 <= 20 && !onGrid; k2++) {
                    const v = CARRY.layersBase + k1 * CARRY.layersPerR1 + k2 * CARRY.layersPerR2;
                    if (near(v, d.layers)) onGrid = true;
                }
            }
            if (!onGrid) {
                fails.push(`第${e.round}回合 妹永久carry layers=${d.layers} 不在配置栅格（${CARRY.layersBase} + ${CARRY.layersPerR1}×r1 + ${CARRY.layersPerR2}×r2）`);
            }
            const pairs = [['atk', d.atk, MAST.atkPer], ['def', d.def, MAST.defPer], ['maxHp', d.maxHp, MAST.hpPer]];
            for (let j = 0; j < pairs.length; j++) {
                const nm = pairs[j][0], got = pairs[j][1], per = pairs[j][2];
                if (!near(got, per * d.layers)) {
                    fails.push(`第${e.round}回合 妹永久carry ${nm} 声明 ${String(got)}，应为 ${per}×${d.layers}=${per * d.layers}（逐层与层数不同源）`);
                }
            }
        }
        for (const ck in carryDup) {
            if (carryDup[ck] > 1) {
                const p = ck.split('|');
                fails.push(`第${p[0]}回合 妹永久carry 对 ${p[1]} 施加 ${carryDup[ck]} 条（重复挂账）`);
            }
        }
        if (applyN === 0 && carryN === 0) return 'skip';
        if (fails.length > 0) return { fail: true, msg: `buff加成声明与配置真值：${fails[0].slice('buff加成声明：'.length)}（共 ${fails.length} 条）` };
        return 'pass';
    }
};
