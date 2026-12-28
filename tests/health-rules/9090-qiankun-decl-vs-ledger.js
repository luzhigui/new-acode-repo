import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const VER = 'tests/health-rules/9090-qiankun-decl-vs-ledger.js V1.1.0';
export const rule239 = {
    group: '属性与加成账本',
    name: '乾坤衍生声明与账本落地同源(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || (ctx && ctx.facts) || [];
        const units = [...(afterA || []), ...(afterE || [])];
        if (!units.some(u => u && u._mods)) return 'skip';
        const presentUids = new Set(units.filter(u => u && u.uid != null).map(u => String(u.uid)));
        const decl = new Map(); // 受益 uid -> 声明加攻合计
        let count = 0;
        for (const f of fs) {
            if (!f || f.factType !== FACT_TYPES.QIAN_KUN_DERIVED || !f.data) continue;
            const d = f.data;
            if (!d.atkTargetUid) continue;
            count++;
            decl.set(String(d.atkTargetUid), (decl.get(String(d.atkTargetUid)) || 0) + (typeof d.atkGain === 'number' ? d.atkGain : 0));
        }
        const led = new Map(); // 受益 uid -> 账本加攻合计
        for (const u of units) {
            if (!u || !u._mods) continue;
            for (const m of (u._mods['atk'] || [])) {
                if (!m || m.group !== 'qianKunDerived' || m.op !== 'add') continue;
                led.set(String(u.uid), (led.get(String(u.uid)) || 0) + (m.value || 0));
            }
        }
        if (!count && !led.size) return 'skip';
        const bad = [];
        let offRoster = 0;
        for (const k of new Set([...decl.keys(), ...led.keys()])) {
            const d = decl.get(k) || 0, l = led.get(k) || 0;
            if (!presentUids.has(k) && decl.has(k) && !led.has(k)) { offRoster++; continue; }
            if (Math.abs(d - l) > 1e-6) bad.push(k + ' 声明' + d + ' vs 账本' + l);
        }
        if (bad.length) {
            return { fail: true, msg: '乾坤衍生声明与账本不同源：' + bad.slice(0, 3).join('；') + (bad.length > 3 ? '（共 ' + bad.length + ' 条）' : '') };
        }
        const observe = offRoster ? '离场受益者声明 ' + offRoster + ' 条：终局账本不可见，不判同源' : null;
        return { fail: false, observe, msg: '乾坤衍生声明与账本同源：' + count + ' 次触发、' + decl.size + ' 名受益者，0 差异'
            + (offRoster ? '；离场 ' + offRoster + ' 名不判' : '') };
    }
};
