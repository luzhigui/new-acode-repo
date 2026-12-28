import { STAT_MOD_KEYS as STATS, MOD_TTLS as TTLS } from '../_lib/static-truth-slice.mjs';
export const VER = 'tests/health-rules/9088-mod-entry-shape.js V1.0.2';
const OPS = ['add', 'mul'];
export const rule237 = {
    group: '属性与加成账本',
    name: '词条形态合法性(加成账本)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE) {
        const units = [...(afterA || []), ...(afterE || [])];
        let scanned = 0, entries = 0, bad = [];
        for (const u of units) {
            if (!u || !u._mods || typeof u._mods !== 'object') continue;
            scanned++;
            for (const stat of Object.keys(u._mods)) {
                if (!STATS.includes(stat)) bad.push((u.name || u.uid) + ' 词条落在未登记属性 ' + stat);
                const list = u._mods[stat] || [];
                for (const m of list) {
                    if (!m) { bad.push((u.name || u.uid) + ' ' + stat + ' 空词条'); continue; }
                    entries++;
                    const miss = [];
                    if (!TTLS.includes(m.ttl)) miss.push('ttl=' + String(m.ttl));
                    if (!OPS.includes(m.op)) miss.push('op=' + String(m.op));
                    if (!m.group) miss.push('group空');
                    if (!m.source) miss.push('source空');
                    if (typeof m.value !== 'number' || !isFinite(m.value)) miss.push('value=' + String(m.value));
                    if (miss.length) bad.push((u.name || u.uid) + ' ' + stat + ' group=' + (m.group || '?') + ' ' + miss.join(','));
                }
            }
        }
        if (!scanned) return 'skip';
        if (bad.length) {
            return { fail: true, msg: '加成词条形态违规：' + bad.slice(0, 3).join('；') + (bad.length > 3 ? '（共 ' + bad.length + ' 条）' : '') };
        }
        return { fail: false, msg: '加成词条形态成立：扫描 ' + scanned + ' 个单位、' + entries + ' 条词条，ttl/op/group/source/value 全部合法' };
    }
};
