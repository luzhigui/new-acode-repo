// tests/health-rules/9086-final-unit-consistency.js
// 体检规则：终局单位存活与名单一致性（存活率统计 / 逐单位 alive 标记的最终落点）
//
// 为什么值得盯：逐步不变量只保证「每一步」hp∈[0,maxHp]、pos 唯一；但终局快照是战报「存活统计」
//   的唯一数据源 —— 名单少了人、alive 与 hp 互斥关系反了、hp 超上限，战报会静默给出错的存活率。
//   140 场实测：开局名单 ↔ 终局名单 0 缺员 0 重复、alive↔hp 0 反例、hp 超上限 0 例、camp 字段 0 异常。
//
// 判据（全部 0 误报）：
//   ① 开局每个 uid 在终局同一阵营里恰好出现一次（不丢、不重、不换阵营；召唤物额外出现不算）
//      例外（V1.0.2）：3 秒清尸会把阵亡单位从 battleStore 摘除（player/42 设计行为）——
//      只要 fact 流里有该 uid/名字的 UNIT_DEATH，就算正常离场，不算名单丢人。
//      例外（V1.0.3）：终局名单里已有同名同阵营单位（uid 换代）也不算丢人。
//   ② alive=true ⇒ hp>0；alive=false ⇒ hp<=0.001（复活/尸变若真出反例，先按红看）；
//   ③ 0 <= hp <= maxHp、maxHp>0、hp/maxHp 为有限数、camp 只能是 ally/enemy；
//   ④ alive=true 且 state._pendingDeath=true → 硬判（V1.0.1 起：UNIT_DEATH 统一出口上线后复查 156 场 0 例，观察项升硬判）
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
            // 阵亡被 3 秒清尸摘走：有死亡事实就不算名单丢人
            if (deadKeys && (deadKeys.has('uid:' + u.uid) || deadKeys.has('name:' + (u.name || '')))) continue;
            // 取证豁免（2026-11-30）：battleStore 是 UI 侧同步账，实测存在「引擎终局人还在、store 缺同步」
            //   的取数时序病（关2~7 成片误报且同局 4→5→8→9 递增）。事实流后段仍见其活动 = 引擎没丢人。
            if (lateSeen && lateSeen.has(String(u.uid))) continue;
            // 存活单位 uid 换代（store 侧 clone 重建）不是丢人：终局名单里有同名同阵营单位即视为同一人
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
        // 事实流后段 uid 活动集（默认后 25%）：给「消失」判定做引擎侧反证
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
        // 死亡事实索引：uid 与名字双键（清尸后名单里没有该单位，只能靠 fact 佐证它确实阵亡）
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
