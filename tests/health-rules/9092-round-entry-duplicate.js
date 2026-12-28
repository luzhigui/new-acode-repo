export const VER = 'tests/health-rules/9092-round-entry-duplicate.js V1.0.0';
export const rule241 = {
    group: '属性与加成账本',
    name: '回合词条同源重复(复活残留)(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE) {
        const units = [...(afterA || []), ...(afterE || [])];
        if (!units.some(u => u && u._mods)) return 'skip';
        const bad = [];
        let scanned = 0;
        for (const u of units) {
            if (!u || !u._mods) continue;
            scanned++;
            const cnt = new Map();
            for (const stat of Object.keys(u._mods)) {
                for (const m of (u._mods[stat] || [])) {
                    if (!m || m.ttl !== 'round') continue;
                    const k = m.group + '|' + (m.source || '?') + '|' + stat;
                    const rec = cnt.get(k) || { n: 0, v: 0 };
                    rec.n++; rec.v += (m.value || 0);
                    cnt.set(k, rec);
                }
            }
            for (const [k, rec] of cnt) {
                if (rec.n > 1) {
                    const [group, source, stat] = k.split('|');
                    bad.push((u.name || u.uid) + (u.alive ? '' : '(已阵亡)') + ' ' + group + '/' + source + '/' + stat + ' ×' + rec.n + ' 合计' + rec.v);
                }
            }
        }
        if (bad.length) {
            return { fail: true, msg: '回合词条同源重复：' + bad.slice(0, 3).join('；') + (bad.length > 3 ? '（共 ' + bad.length + ' 条）' : '') + ' | 疑因阵亡跳过 round 清理、复活后叠加（待主代码修）' };
        }
        return { fail: false, msg: '回合词条无同源重复：扫描 ' + scanned + ' 个单位，round 词条每来源每属性最多 1 条' };
    }
};
