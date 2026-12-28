export const VER = 'tests/health-rules/9086-final-unit-consistency.js V1.0.3';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const EPS = 0.001;
function checkSide(startUnits, endUnits, camp, errs, deadKeys, lateSeen) {
    const endMap = new Map();
    const endNames = new Set();
    for (const u of endUnits || []) {
        if (!u || u.uid == null) continue;
        endMap.set(u.uid, (endMap.get(u.uid) || 0) + 1);
        if (u.name) endNames.add(u.name);
    }
    for (const u of startUnits || []) {
        if (!u || u.uid == null) continue;
        const n = endMap.get(u.uid) || 0;
        if (n === 0) {
            if (deadKeys && (deadKeys.has('uid:' + u.uid) || deadKeys.has('name:' + (u.name || '')))) continue;
            if (lateSeen && lateSeen.has(String(u.uid))) continue;
            if (u.name && endNames.has(u.name)) continue;
            errs.push((u.name || u.uid) + ' 开局在 ' + camp + '，终局名单里消失了（无死亡事实、无同名单位）');
        }
        else if (n > 1) errs.push((u.name || u.uid) + ' 在终局 ' + camp + ' 名单里出现 ' + n + ' 次');
    }
    for (const u of endUnits || []) {
        if (!u) continue;
        const label = (u.name || u.uid || '?');
        if (u.camp !== 'ally' && u.camp !== 'enemy') errs.push(label + ' 终局 camp 字段非法：' + u.camp);
        if (!(typeof u.maxHp === 'number' && isFinite(u.maxHp) && u.maxHp > 0)) {
            errs.push(label + ' 终局 maxHp 非法：' + u.maxHp);
            continue;
        }
        if (!(typeof u.hp === 'number' && isFinite(u.hp))) {
            errs.push(label + ' 终局 hp 非法：' + u.hp);
            continue;
        }
        if (u.hp > u.maxHp + EPS) errs.push(label + ' 终局 hp=' + u.hp + ' 超过 maxHp=' + u.maxHp);
        if (u.hp < -EPS) errs.push(label + ' 终局 hp=' + u.hp + ' 为负');
        if (u.alive && !(u.hp > EPS)) errs.push(label + ' 标记 alive 但 hp=' + u.hp + '（存活统计会把尸体算成活人）');
        if (!u.alive && u.hp > EPS) errs.push(label + ' 标记阵亡但 hp=' + u.hp + '（存活统计会把活人算成尸体）');
        if (u.alive && u.state && u.state._pendingDeath) errs.push(label + ' 终局 alive 但仍挂 _pendingDeath（待死未结算）');
    }
}
export const rule235 = {
    group: '行动与目标回归',
    name: '终局单位存活与名单一致性(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(beforeA) || !Array.isArray(beforeE)) return 'skip';
        if (!Array.isArray(afterA) || !Array.isArray(afterE)) return 'skip';
        if (!beforeA.length && !beforeE.length) return 'skip';
        const errs = [];
        const lateSeen = new Set();
        const fsAll = facts || [];
        const latCut = Math.floor(fsAll.length * 0.75);
        for (let fi = latCut; fi < fsAll.length; fi++) {
            const f = fsAll[fi];
            const d = f && (f.data || f);
            if (!d) continue;
            const cand = [d.unitUid, d.uid, d.attacker && d.attacker.uid, d.target && d.target.uid];
            for (const c of cand) if (c != null) lateSeen.add(String(c));
        }
        const deadKeys = new Set();
        for (const f of (facts || [])) {
            if (!f) continue;
            const ft = f.factType || (f.data && f.data.factType) || f.type;
            if (ft !== FACT_TYPES.UNIT_DEATH) continue;
            const d = f.data || f;
            if (d.uid != null) deadKeys.add('uid:' + d.uid);
            if (d.name) deadKeys.add('name:' + d.name);
        }
        checkSide(beforeA, afterA, '我方', errs, deadKeys, lateSeen);
        checkSide(beforeE, afterE, '敌方', errs, deadKeys, lateSeen);
        if (errs.length) {
            return { fail: true, msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处）' : '') };
        }
        const aliveA = afterA.filter(u => u && u.alive).length;
        const aliveE = afterE.filter(u => u && u.alive).length;
        return {
            fail: false,
            msg: '终局存活/名单一致：我方 ' + aliveA + '/' + afterA.length + ' 存活，敌方 ' + aliveE + '/' + afterE.length + ' 存活'
        };
    }
};
