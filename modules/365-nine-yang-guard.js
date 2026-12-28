import { getStatePermShield, setStatePermShield } from '../core/260-state-accessors.js';
// modules/365-nine-yang-guard.js — 张无忌「九阳援护」承伤代挡钩子（从 core/214 迁出，core 只留通用钩子入口）
// 预估字节数：约 2.0 KB
// V1.0.0 | 2026-12-24 新建：原 core/214 absorbNineYangShield 逻辑原样迁入，模块侧注册
export const VER = 'modules/365-nine-yang-guard.js V1.0.0';
import { hasHeroFlag } from '../core/202-unit.js';

import { pushFact } from '../infra/102-core-utils.js';
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { resolveTargetRelation } from '../core/203-battle-utils.js';
import { registerDamageAbsorbHook } from '../core/219-mechanic-registry.js';

// 九阳援护（张无忌，2026-12-02 老板）：
//   只有张无忌用「九阳满血溢出」叠出来的 _permShield 可以跨人替队友挡；
//   其他护盾（限时/临时/独立/别人的永久盾）一律不跨人。
//   只护 2/4/6/8 号位队友，且必须等队友自己的盾全部扣完、还剩伤害时才轮到它。
const NINE_YANG_GUARD_POSITIONS = [2, 4, 6, 8];

function absorbNineYangGuard(target, hpLoss, allySide, enemySide, log) {
    if (!target || !(hpLoss > 0)) return 0;
    if (!NINE_YANG_GUARD_POSITIONS.includes(target.pos)) return 0;
    const side = resolveTargetRelation(target, allySide) === 'enemy' ? enemySide : allySide;
    const zhang = (side || []).find(u => u && u.alive && hasHeroFlag(u, 'isZhang') && u.uid !== target.uid);
    if (!zhang || !zhang.state) return 0;
    const pool = getStatePermShield(zhang) || 0;
    if (!(pool > 0)) return 0;
    const a = Math.min(pool, hpLoss);
    setStatePermShield(zhang, pool - a);
    if (log) {
        pushFact(log, FACT_TYPES.SKILL_ANNOUNCE, {
            unitName: zhang.name, unitUid: zhang.uid, camp: zhang.camp,
            skillName: '九阳护盾',
            note: `🛡️ 九阳护盾：${zhang.name} 为 ${target.name} 抵挡 ${Math.round(a * 10) / 10} 点`,
            floatText: '🛡️', floatUid: target.uid
        });
    }
    return a;
}

registerDamageAbsorbHook('nineYangGuard', absorbNineYangGuard);
