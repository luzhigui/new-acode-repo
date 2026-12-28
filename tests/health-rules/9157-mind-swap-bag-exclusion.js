export const VER = 'tests/health-rules/9157-mind-swap-bag-exclusion.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
import { plain } from '../9003health-utils.js';
function bagTargetOf(f) {
    const d = f && f.data;
    if (!d) return null;
    const note = plain(d.note || '');
    let m = note.match(/把\s*(\S+?)\s*装进布袋/);
    let phase = 'in';
    if (!m) {
        m = note.match(/把\s*(\S+?)\s*放出来/);
        phase = 'out';
    }
    if (!m) return null;
    return { uid: (d.floatUid != null ? d.floatUid : null), name: m[1], phase };
}
export const rule311 = {
    group: '技能效果回归',
    name: '惑心换位排除袋中单位(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        const baggedUids = new Set();
        const baggedNames = new Set();
        let sawBagIn = false, sawSwap = false;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || !f.data) continue;
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && f.data.skillName === '布袋') {
                const t = bagTargetOf(f);
                if (!t) continue;
                if (t.phase === 'in') {
                    sawBagIn = true;
                    if (t.uid != null) baggedUids.add(t.uid);
                    if (t.name) baggedNames.add(t.name);
                } else {
                    if (t.uid != null) baggedUids.delete(t.uid);
                    if (t.name) baggedNames.delete(t.name);
                }
                continue;
            }
            if (f.factType === FACT_TYPES.MIND_CONTROL_SWAP) {
                const swaps = Array.isArray(f.data.swaps) ? f.data.swaps : [];
                if (swaps.length === 0) continue;
                sawSwap = true;
                for (let k = 0; k < swaps.length; k++) {
                    const s = swaps[k];
                    if (!s) continue;
                    const hitUid = s.uid != null && baggedUids.has(s.uid);
                    const hitName = !hitUid && !!s.name && baggedNames.has(s.name);
                    if (hitUid || hitName) {
                        return {
                            fail: true,
                            msg: '复发：袋中单位 ' + (s.name || s.uid) + ' 出现在 mindControlSwap.swaps[]'
                                + '（装袋期间不可位移；core/215 shuffleThreeSlots 候选池漏 isInBag 过滤，'
                                + '敌方侧/己方侧/张三丰 PASS 旁路同走该候选池）'
                        };
                    }
                }
            }
        }
        if (!sawBagIn || !sawSwap) return 'skip';
        return { fail: false };
    }
};
