import { getStat } from '../../core/214-battle-shared.js';
import { STAT_MOD_KEYS as STATS } from '../_lib/static-truth-slice.mjs';
export const VER = 'tests/health-rules/9093-stat-closure.js V1.0.2';
const BASE_KEY = { atk: '_baseAtk', def: '_baseDef', maxHp: '_baseMaxHp' };
const MUL_FACTOR_FLOOR = 0.05;   // 与 core/236-stat-mods.js getStat 同口径（2026-12-09 方案 A）
export const rule242 = {
    group: '属性与加成账本',
    name: '头尾属性闭环(加成账本)(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE) {
        const head = [...(beforeA || []), ...(beforeE || [])];
        const tail = [...(afterA || []), ...(afterE || [])];
        if (!tail.some(u => u && u._mods)) return 'skip';
        const bad = [];
        let headUnits = 0, tailUnits = 0, entries = 0;
        for (const u of head) {
            if (!u) continue;
            headUnits++;
            for (const stat of STATS) {
                if (typeof u[stat] !== 'number') continue;
                const calc = getStat(u, stat);
                if (!isFinite(calc) || Math.abs(u[stat] - calc) > 1e-6) {
                    bad.push('初值 ' + (u.name || u.uid) + ' ' + stat + ' 面板' + u[stat] + ' vs getStat' + calc);
                }
            }
        }
        for (const u of tail) {
            if (!u || !u._mods) continue;
            tailUnits++;
            for (const stat of STATS) {
                const base = (u.state && u.state[BASE_KEY[stat]] != null) ? u.state[BASE_KEY[stat]] : null;
                if (base == null || typeof base !== 'number') continue;
                let add = 0, mulFactor = 1;
                for (const m of (u._mods[stat] || [])) {
                    if (!m) continue;
                    entries++;
                    if (typeof m.value !== 'number' || !isFinite(m.value)) { add = NaN; break; }
                    if (m.op === 'mul') mulFactor *= (1 + m.value); else add += m.value;
                }
                if (stat === 'maxHp' && u.state && typeof u.state._maxHpLock === 'number' && u.state._maxHpLock > 0) {
                    const calcLock = Math.max(u.state._maxHpLock, 1, (u.state._maxHpLock + add) * Math.max(MUL_FACTOR_FLOOR, mulFactor));
                    const gLock = getStat(u, stat);
                    if (!isFinite(calcLock) || !isFinite(gLock) || Math.abs(calcLock - gLock) > 1e-6) {
                        bad.push('终局 ' + (u.name || u.uid) + ' ' + stat + ' 重算' + calcLock + ' vs getStat' + gLock + '（锁定上限' + u.state._maxHpLock + '/加' + add + '/乘' + mulFactor + '）');
                    }
                    continue;
                }
                const calc = Math.max(0, (base + add) * Math.max(MUL_FACTOR_FLOOR, mulFactor));
                const g = getStat(u, stat);
                if (!isFinite(calc) || !isFinite(g) || Math.abs(calc - g) > 1e-6) {
                    bad.push('终局 ' + (u.name || u.uid) + ' ' + stat + ' 重算' + calc + ' vs getStat' + g + '（基准' + base + '/加' + add + '/乘' + mulFactor + '）');
                }
            }
        }
        if (bad.length) {
            return { fail: true, msg: '属性头尾不闭环：' + bad.slice(0, 3).join('；') + (bad.length > 3 ? '（共 ' + bad.length + ' 条）' : '') };
        }
        return { fail: false, msg: '属性头尾闭环：初值 ' + headUnits + ' 单位、终局 ' + tailUnits + ' 单位 / ' + entries + ' 条词条，重算与 getStat 0 差异' };
    }
};
