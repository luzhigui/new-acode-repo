export const VER = 'tests/health-rules/9045-leech-maxhp.js V1.1.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const rule111 = {
    group: '数值回归',
    name: '吸血上限提升数值(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        const seqByUid = Object.create(null);
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f) continue;
            const t = f.factType;
            const d = f.data || {};
            if (t === FACT_TYPES.WEI_DODGE_LEECH) {
                const buid = d.unitUid || d.unitName || null;
                if (buid && typeof d.newMaxHp === 'number' && isFinite(d.newMaxHp)) {
                    const prevB = seqByUid[buid];
                    if (typeof d.heal === 'number' && d.heal > 0 && typeof d.maxHpDelta === 'number'
                        && d.maxHpDelta !== d.heal) {
                        return { fail: true, msg: '复发：闪避反击吸血 +' + d.heal + ' 但上限增量 maxHpDelta='
                            + d.maxHpDelta + '（应等量抬升；不等说明上限抬多/抬少）' };
                    }
                    seqByUid[buid] = { newMaxHp: d.newMaxHp, maxHpDelta: d.maxHpDelta, chan: 'dodge' };
                    if (prevB && d.newMaxHp < prevB.newMaxHp) {
                        seqByUid[buid] = { newMaxHp: d.newMaxHp, maxHpDelta: d.maxHpDelta, chan: 'dodge' };
                    }
                }
                continue;
            }
            if (t !== FACT_TYPES.WEI_LEECH) continue;
            if (typeof d.maxHpDelta !== 'number' || !isFinite(d.maxHpDelta) || d.maxHpDelta < 0) {
                return { fail: true, msg: '复发：吸血上限 maxHpDelta=' + d.maxHpDelta + '（应为非负有限数）' };
            }
            if (typeof d.newMaxHp !== 'number' || !isFinite(d.newMaxHp) || !Number.isInteger(d.newMaxHp) || d.newMaxHp <= 0) {
                return { fail: true, msg: '复发：吸血上限 newMaxHp=' + d.newMaxHp + '（应为正整数目标上限）' };
            }
            if (typeof d.heal === 'number' && d.heal > 0 && Math.abs(d.maxHpDelta - d.heal) > 1) {
                return { fail: true, msg: '复发：吸血上限 heal=+' + d.heal + ' 但 maxHpDelta=' + d.maxHpDelta
                    + '（core/15 decl.maxHp=maxHp+heal、core/16 delta=decl.maxHp−cur，二者应相等；'
                    + '不等说明上限抬多/抬少或增量被第三方污染）' };
            }
            const uid = d.unitUid || d.unitName || null;
            if (uid) {
                const prev = seqByUid[uid];
                if (prev && prev.chan === 'hit' && d.newMaxHp > prev.newMaxHp && d.maxHpDelta <= 0) {
                    return { fail: true, msg: '复发：吸血上限 newMaxHp 上升(' + prev.newMaxHp + '→' + d.newMaxHp
                        + ') 但 maxHpDelta=' + d.maxHpDelta + '（同一命中通道内增量漏写）' };
                }
                seqByUid[uid] = { newMaxHp: d.newMaxHp, maxHpDelta: d.maxHpDelta, chan: 'hit' };
            }
            checked++;
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
