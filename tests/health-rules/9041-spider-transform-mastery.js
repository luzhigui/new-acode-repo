export const VER = 'tests/health-rules/9041-spider-transform-mastery.js V1.0.0';
import { getRoleBonus } from '../../core/202-unit.js';
import { getSkillParams } from '../../core/201-config-5v5.js';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const rule107 = {
    group: '数值回归',
    name: '蛛变/精通数值(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.SPIDER_TRANSFORM) continue;
            const d = f.data || {};
            if (typeof d.newRole === 'undefined') continue;
            let rb = null;
            try { rb = getRoleBonus(d.newRole); } catch (e) { rb = null; }
            if (rb && typeof rb.atk === 'number') {
                if (d.atkDelta !== rb.atk || d.defDelta !== rb.def || d.maxHpDelta !== rb.maxHp) {
                    return { fail: true, msg: '复发：蛛变数值漂移（newRole=' + d.newRole + '）事实 atk/def/maxHp='
                        + d.atkDelta + '/' + d.defDelta + '/' + d.maxHpDelta + '，应=' + rb.atk + '/' + rb.def + '/' + rb.maxHp };
                }
            }
            const mg = d.masteryGain;
            if (mg && typeof mg.atk === 'number') {
                let m = null;
                try { m = getSkillParams('小昭', 'mastery'); } catch (e) { m = null; }
                if (m && typeof m.atkPer === 'number' && m.atkPer !== 0) {
                    const g = mg.atk / m.atkPer;
                    if (!isFinite(g) || g < 0 || Math.floor(g) !== g) {
                        return { fail: true, msg: '复发：精通层数差 g=' + mg.atk + '/' + m.atkPer + ' 非整数（精通结算错）' };
                    }
                    if (mg.def !== g * m.defPer || mg.hp !== g * m.hpPer) {
                        return { fail: true, msg: '复发：精通数值不成比例（atkPer:defPer:hpPer=' + m.atkPer + ':' + m.defPer + ':' + m.hpPer
                            + '），实为 ' + mg.atk + ':' + mg.def + ':' + mg.hp };
                    }
                }
            }
            if (typeof d.mastered === 'number' && d.mastered < 1) {
                return { fail: true, msg: '复发：SPIDER_TRANSFORM.mastered=' + d.mastered + '（应≥1）' };
            }
            checked++;
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
