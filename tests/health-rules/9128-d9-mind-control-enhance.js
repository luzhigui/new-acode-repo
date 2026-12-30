export const VER = 'tests/health-rules/9128-d9-mind-control-enhance.js V1.0.2';
import { FACT_TYPES, CAMP_TYPES } from '../../infra/106-battle-enums.js';
import { getSisterHexEnhance } from '../../core/201-config-5v5.js';
import { isNum, normCamp } from '../_lib/health-rule-helpers.mjs';
const EPS = 1e-9;
function near(a, b) { return isNum(a) && isNum(b) && Math.abs(a - b) <= EPS; }
function unitsOf(t) {
    if (Array.isArray(t)) return t;
    if (t && Array.isArray(t.units)) return t.units;
    return [];
}
function opp(camp) { return camp === CAMP_TYPES.ENEMY ? CAMP_TYPES.ALLY : CAMP_TYPES.ENEMY; }
export const rule279 = {
    group: '海克斯强化对账',
    name: '惑心换位姊强化扣血比例',
    test: function (ctx, log, beforeAllies, beforeEnemies) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const uidCamp = {};
        const sisterUids = new Set();
        const deadUids = new Set();
        const pairs = [
            [CAMP_TYPES.ALLY, unitsOf(beforeAllies), true], [CAMP_TYPES.ENEMY, unitsOf(beforeEnemies), true],
            [CAMP_TYPES.ALLY, unitsOf(ctx && ctx.beforeA), true], [CAMP_TYPES.ENEMY, unitsOf(ctx && ctx.beforeE), true],
            [CAMP_TYPES.ALLY, unitsOf(ctx && ctx.UI && ctx.UI.allyTeam), false],
            [CAMP_TYPES.ENEMY, unitsOf(ctx && ctx.UI && ctx.UI.enemyTeam), false],
            [CAMP_TYPES.ALLY, unitsOf(ctx && ctx.snapshot && ctx.snapshot.ally), true],
            [CAMP_TYPES.ENEMY, unitsOf(ctx && ctx.snapshot && ctx.snapshot.enemy), true]
        ];
        for (const [camp, units, initial] of pairs) {
            for (const u of units) {
                if (!u || u.uid == null) continue;
                uidCamp[String(u.uid)] = camp;
                if (u.isXiaoZhaoSister) sisterUids.add(String(u.uid));
                if (initial && u.alive === false) deadUids.add(String(u.uid));
            }
        }
        const SIS = getSisterHexEnhance('mindControl');
        const alive = {};
        Object.keys(uidCamp).forEach(k => { alive[k] = !deadUids.has(k); });   // 开局快照：标死的算死
        let round = 0;
        let stage = 0;          // 0=下一次换位属于第二段（己方视角），1=第一段（敌方视角）
        let sawN = 0;
        const fails = [];
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || typeof f !== 'object') continue;
            const t = f.factType;
            const d = f.data || {};
            if (t === FACT_TYPES.ROUND_START) {
                round = isNum(d.round) ? d.round : round + 1;
                stage = 0;
                continue;
            }
            if (t === FACT_TYPES.UNIT_DEATH && d.uid != null) {
                alive[String(d.uid)] = false;
                continue;
            }
            if (t === FACT_TYPES.SKILL_ANNOUNCE && d.reviveRatio != null) {
                const ru = d.healUnitUid != null ? d.healUnitUid : d.unitUid;
                if (ru != null) alive[String(ru)] = true;
                continue;
            }
            if (t === FACT_TYPES.MIND_CONTROL_BANNER) {
                stage = 1 - stage;
                continue;
            }
            if (t !== FACT_TYPES.MIND_CONTROL_SWAP) continue;
            sawN++;
            const side = normCamp(d.side);
            const holderCamp = stage === 1 ? opp(side) : side;
            let sisAlive = false;
            sisterUids.forEach(u => {
                if (uidCamp[u] === holderCamp && alive[u] === true) sisAlive = true;
            });
            const hp = d.hpPct;
            if (!isNum(hp) || hp < 0 || hp > 1) {
                fails.push(`第${round}回合 惑心换位 hpPct=${String(hp)} 非法（应为 0~1）`);
                continue;
            }
            if (sisAlive) {
                if (!SIS || !isNum(SIS.hpPctSwap)) {
                    fails.push('002 缺 sister.mindControl.hpPctSwap（姊版换位扣血无真源）');
                } else if (!near(hp, SIS.hpPctSwap)) {
                    fails.push(`第${round}回合 ${holderCamp} 方持有惑心且有存活姊，hpPct=${hp} ≠ 配置 ${SIS.hpPctSwap}`);
                }
            } else if (!near(hp, 0)) {
                fails.push(`第${round}回合 ${holderCamp} 方无存活姊，惑心换位 hpPct=${hp} ≠ 0（实际生效但配置没有）`);
            }
            const swaps = Array.isArray(d.swaps) ? d.swaps : [];
            if (swaps.length === 0) {
                fails.push(`第${round}回合 惑心换位事实 swaps 为空（无法核对扣血落地）`);
                continue;
            }
            const healBranch = stage === 0;   // 每轮第1次 BANNER 后 stage=1=敌方换位扣血；第2次 BANNER 后 stage=0=己方换位回血
            for (const s of swaps) {
                if (hp > 0) {
                    if (healBranch) {
                        const heal = s && s.healAmt;
                        if (!(isNum(heal) && heal > 0 && Math.round(heal) === heal)) {
                            fails.push(`第${round}回合 惑心声明 hpPct=${hp}，己方换位单位 ${s && s.name} healAmt=${String(heal)} 非正整数`);
                        }
                    } else {
                        const amt = s && s.dmgAmt;
                        if (!(isNum(amt) && amt > 0 && Math.round(amt) === amt)) {
                            fails.push(`第${round}回合 惑心声明 hpPct=${hp}，被换单位 ${s && s.name} dmgAmt=${String(amt)} 非正整数`);
                        }
                    }
                } else if (!healBranch && isNum(s && s.dmgAmt) && s.dmgAmt !== 0) {
                    fails.push(`第${round}回合 惑心声明 hpPct=0，被换单位 ${s && s.name} 却扣血 ${s.dmgAmt}`);
                }
            }
        }
        if (sawN === 0) return 'skip';
        const pick = (head) => fails.filter((x) => x.indexOf(head) === 0);
        const top3 = (arr) => arr.slice(0, 3).join(' | ') + (arr.length > 3 ? `（共 ${arr.length} 条）` : '');
        const CAMP_LBL = [[CAMP_TYPES.ALLY, '己方'], [CAMP_TYPES.ENEMY, '敌方']];
        const fIllegal = pick('惑心换位扣血比例非法');
        if (fIllegal.length) return { fail: true, msg: '惑心换位扣血比例越界：' + top3(fIllegal) };
        const fNoSrc = pick('惑心换位姊强化扣血比例缺真源');
        if (fNoSrc.length) return { fail: true, msg: '惑心换位姊强化比例缺真源：' + top3(fNoSrc) };
        const fMisAlly = pick('惑心换位扣血比例与配置不符').filter((x) => x.indexOf(' ' + CAMP_TYPES.ALLY + ' 方') !== -1);
        if (fMisAlly.length) return { fail: true, msg: '惑心换位姊强化比例与配置不符·己方：' + top3(fMisAlly) };
        const fMisEnemy = pick('惑心换位扣血比例与配置不符').filter((x) => x.indexOf(' ' + CAMP_TYPES.ENEMY + ' 方') !== -1);
        if (fMisEnemy.length) return { fail: true, msg: '惑心换位姊强化比例与配置不符·敌方：' + top3(fMisEnemy) };
        const fSisAlly = pick('惑心换位无姊却扣血').filter((x) => x.indexOf(' ' + CAMP_TYPES.ALLY + ' 方') !== -1);
        if (fSisAlly.length) return { fail: true, msg: '惑心换位无姊仍扣血·己方：' + top3(fSisAlly) };
        const fSisEnemy = pick('惑心换位无姊却扣血').filter((x) => x.indexOf(' ' + CAMP_TYPES.ENEMY + ' 方') !== -1);
        if (fSisEnemy.length) return { fail: true, msg: '惑心换位无姊仍扣血·敌方：' + top3(fSisEnemy) };
        const fMismatchRest = pick('惑心换位扣血比例与配置不符');
        if (fMismatchRest.length) return { fail: true, msg: '惑心换位比例不符但阵营不可知：' + top3(fMismatchRest) };
        const fNoSisRest = pick('惑心换位无姊却扣血');
        if (fNoSisRest.length) return { fail: true, msg: '惑心换位无姊扣血但阵营不可知：' + top3(fNoSisRest) };
        const fNoSwap = pick('惑心换位事实 swaps 为空');
        if (fNoSwap.length) return { fail: true, msg: '惑心换位事实无落地：' + top3(fNoSwap) };
        if (fails.length) {
            return { fail: true, msg: '惑心换位未归类病因：' + fails.slice(0, 6).join('；') };
        }
        return 'pass';
    }
};
