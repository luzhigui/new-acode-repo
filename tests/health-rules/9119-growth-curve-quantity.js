export const VER = 'tests/health-rules/9119-growth-curve-quantity.js V1.0.0';
const CATS = [
    { group: 'flyerKill', label: '每次击杀' },
    { group: 'rageOnHit', label: '每次受击' },
    { group: 'lionGrow', label: '幼狮成长' },
    { group: 'lionInspire', label: '振奋' },
    { group: 'spiderMastery', label: '精通' },
    { group: 'kuLian', label: '苦练' },
    { group: 'endlessBreath', label: '生生不息' },
    { group: 'duanChuiGrow', label: '断锤三式' },
    { group: 'rangedGrowth', label: '每次命中' },
    { group: 'meteorSplashGrowth', label: '流星溅射' },
    { group: 'absorbGain', label: '吸星大法' },
    { group: 'leechMaxHp', label: '吸血上限' },
    { group: 'weiLeech', label: '韦一笑吸血' }
];
export const rule268 = {
    group: '属性与加成账本',
    name: '成长曲线量化(加成账本)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE) {
        const tail = [...(afterA || []), ...(afterE || [])];
        const groups = new Set(CATS.map(c => c.group));
        const byGroup = new Map();   // group -> { count, sum, peak, units:Set, nonPos:[] }
        for (const u of tail) {
            if (!u || !u._mods) continue;
            for (const stat of ['atk', 'def', 'maxHp']) {
                for (const m of (u._mods[stat] || [])) {
                    if (!m || !groups.has(m.group) || m.op === 'mul') continue;
                    if (typeof m.value !== 'number' || !isFinite(m.value)) continue;
                    let row = byGroup.get(m.group);
                    if (!row) { row = { count: 0, sum: 0, peak: 0, units: new Set(), stats: new Set(), nonPos: [] }; byGroup.set(m.group, row); }
                    row.count++;
                    row.sum += m.value;
                    row.units.add(u.name || u.uid);
                    row.stats.add(stat);
                    if (Math.abs(m.value) > Math.abs(row.peak)) row.peak = m.value;
                    if (m.value <= 0) row.nonPos.push((u.name || u.uid) + '/' + stat + '=' + m.value);
                }
            }
        }
        const parts = [];
        const odd = [];
        for (const c of CATS) {
            const r = byGroup.get(c.group);
            if (!r) continue;
            parts.push(c.label + '(' + c.group + ')：' + r.count + ' 次 / 合计' + +r.sum.toFixed(3)
                + ' / 单条峰值' + r.peak + ' / ' + r.units.size + ' 人 / 字段' + [...r.stats].join(','));
            if (r.nonPos.length) odd.push(r.nonPos.slice(0, 2).join(','));
        }
        if (!parts.length) return 'skip';
        return {
            fail: false,
            observe: '成长曲线：' + parts.join('；') + (odd.length ? '；⚠️ 非正成长条目：' + odd.join('；') + '（只记录，未判红）' : '')
        };
    }
};
