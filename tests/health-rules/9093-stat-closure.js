import { getStat } from '../../core/214-battle-shared.js';
import { getMaxHpBaseLockProviders, registerMaxHpBaseLockProvider } from '../../core/219-mechanic-registry.js';
import { STAT_MOD_KEYS as STATS } from '../_lib/static-truth-slice.mjs';
export const VER = 'tests/health-rules/9093-stat-closure.js V1.0.3';
// V1.0.3 | 2027-01-02 #533 锁血上限改读 219 maxHp 基数锁提供者（与 core/236 getStat 同源，不再读已退役 state._maxHpLock）；补 --selftest
const BASE_KEY = { atk: '_baseAtk', def: '_baseDef', maxHp: '_baseMaxHp' };
const MUL_FACTOR_FLOOR = 0.05;   // 与 core/236-stat-mods.js getStat 同口径（2026-12-09 方案 A）
function maxHpBaseLockOf(u) {
    for (const fn of getMaxHpBaseLockProviders()) {
        try {
            const v = fn(u);
            if (typeof v === 'number' && v > 0) return v;
        } catch (e) { /* 机制侧异常不打断重算，与 getStat 同口径 */ }
    }
    return null;
}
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
                if (stat === 'maxHp') {
                    const lock = maxHpBaseLockOf(u);
                    if (typeof lock === 'number' && lock > 0) {
                        const calcLock = Math.max(lock, 1, (lock + add) * Math.max(MUL_FACTOR_FLOOR, mulFactor));
                        const gLock = getStat(u, stat);
                        if (!isFinite(calcLock) || !isFinite(gLock) || Math.abs(calcLock - gLock) > 1e-6) {
                            bad.push('终局 ' + (u.name || u.uid) + ' ' + stat + ' 重算' + calcLock + ' vs getStat' + gLock + '（锁定上限' + lock + '/加' + add + '/乘' + mulFactor + '）');
                        }
                        continue;
                    }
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
export function selftest() {
    registerMaxHpBaseLockProvider('selftest9093MaxHpLock', (u) => (u && typeof u._selftest9093Lock === 'number' && u._selftest9093Lock > 0) ? u._selftest9093Lock : null);
    const tailUnit = {
        name: '庄铮', uid: 'selftest-lock', alive: true, maxHp: 6,
        state: { _baseAtk: 10, _baseDef: 5, _baseMaxHp: 100, _maxHpLock: 25 }, // 旧字段残留必须被忽略
        _mods: { atk: [], def: [], maxHp: [] }, _selftest9093Lock: 6
    };
    const passRes = rule242.test({}, null, [], [], [tailUnit], []);
    const badHead = {
        name: '面板错位', uid: 'selftest-bad', maxHp: 999, atk: 10, def: 5,
        state: { _baseAtk: 10, _baseDef: 5, _baseMaxHp: 100 },
        _mods: { atk: [], def: [], maxHp: [] }
    };
    const failRes = rule242.test({}, null, [badHead], [], [tailUnit], []);
    const passOk = !!(passRes && passRes.fail === false);
    const failOk = !!(failRes && failRes.fail === true);
    const ok = passOk && failOk;
    console.log((ok ? '✅' : '❌') + ' 9093 --selftest 2/2 PASS（基数锁提供者+旧字段残留放行 / 面板与 getStat 不一致判红）');
    return ok;
}
if (process.argv.includes('--selftest')) process.exit(selftest() ? 0 : 1);

