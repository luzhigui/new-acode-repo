// tests/hp-loss-settlement-selftest.mjs | V1.0.0 | 2026-12-21 #265
// 干什么：给 tests/health-rules/9185-hp-loss-settlement-consistency.js 的判据装离线正反自检。
// 退出码：0 = 全部断言通过；1 = 有断言不符（判据被改坏或改松）。
export const VER = 'tests/hp-loss-settlement-selftest.mjs V1.0.0';

import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { auditHpLossSettlementFacts } from './health-rules/9185-hp-loss-settlement-consistency.js';

const atk = (dr = {}, snap = {}) => ({
    factType: FACT_TYPES.ATTACK,
    data: {
        attacker: { name: '张无忌' },
        target: { name: '鹤笔翁' },
        dmgResult: { hpBefore: 100, hpAfterHit: 80, hpLossApplied: 20, cappedLoss: 0, dead: false, shieldAbsorbed: 0, displayDamage: 20, ...dr },
        snap: { targetHpAfterReal: 80, ...snap }
    }
});

const CASES = [
    ['正向·常规命中', atk(), 'pass'],
    ['正向·护盾全吸收', atk({ hpAfterHit: 100, hpLossApplied: 0, shieldAbsorbed: 20, displayDamage: 20 }, { targetHpAfterReal: 100 }), 'pass'],
    ['正向·致死溢出', atk({ hpBefore: 10, hpAfterHit: -5, hpLossApplied: 15, dead: true, displayDamage: 15 }, { targetHpAfterReal: -5 }), 'pass'],
    ['跳过·非攻击事实', { factType: FACT_TYPES.HEAL, data: {} }, 'skip'],
    ['跳过·缺 dmgResult', { factType: FACT_TYPES.ATTACK, data: {} }, 'skip'],
    ['跳过·缺端点', atk({ hpAfterHit: undefined }), 'skip'],
    ['反向·血量链不一致', atk({ hpAfterHit: 70 }, { targetHpAfterReal: 70 }), 'fail'],
    ['反向·负实扣', atk({ hpLossApplied: -5 }), 'fail'],
    ['反向·death=true 但血>0', atk({ dead: true, hpAfterHit: 80 }), 'fail'],
    ['反向·death=false 但血≤0', atk({ dead: false, hpAfterHit: -1 }, { targetHpAfterReal: -1 }), 'fail'],
    ['反向·展示不守恒', atk({ shieldAbsorbed: 5, displayDamage: 30 }), 'fail'],
    ['反向·快照血量不一致', atk({}, { targetHpAfterReal: 95 }), 'fail'],
];

let pass = 0, fail = 0;
for (const [name, fact, want] of CASES) {
    const r = auditHpLossSettlementFacts([fact]);
    const got = r === 'skip' ? 'skip' : (r && r.fail === true ? 'fail' : 'pass');
    if (got === want) { pass++; console.log('  ✅ ' + name); }
    else { fail++; console.log('  ❌ ' + name + ' 期望 ' + want + ' 实得 ' + got + ' ' + JSON.stringify(r)); }
}
console.log('结果：' + pass + ' PASS / ' + fail + ' FAIL');
process.exit(fail ? 1 : 0);