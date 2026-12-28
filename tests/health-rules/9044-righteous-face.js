export const VER = 'tests/health-rules/9044-righteous-face.js V1.0.0';
import { getSkillParams } from '../../core/201-config-5v5.js';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const rule110 = {
    group: '数值回归',
    name: '正义国字脸叠防数值(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        if (!Array.isArray(facts) || facts.length === 0) return 'skip';
        let face = null;
        try { face = getSkillParams('胖远桥', 'righteousFace'); } catch (e) { face = null; }
        let checked = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.ATTACK) continue;
            const d = f.data || {};
            if (typeof d.pangDefGain !== 'number') continue;
            if (!isFinite(d.pangDefGain) || d.pangDefGain <= 0) {
                return { fail: true, msg: '复发：正义国字脸 pangDefGain=' + d.pangDefGain + '（非正/非数）' };
            }
            if (face && typeof face.defGain === 'number' && d.pangDefGain !== face.defGain) {
                return { fail: true, msg: '复发：正义国字脸声明值与配置不符：pangDefGain=' + d.pangDefGain
                    + '（配置 defGain=' + face.defGain + '，事实与配置不符）' };
            }
            if (d.attacker && d.attacker.name && d.attacker.name !== '胖远桥') {
                return { fail: true, msg: '复发：正义国字脸 pangDefGain 出现在非胖远桥攻击上（attacker=' + d.attacker.name + '）' };
            }
            checked++;
        }
        if (checked === 0) return 'skip';
        return { fail: false };
    }
};
