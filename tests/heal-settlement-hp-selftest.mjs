export const VER = 'tests/heal-settlement-hp-selftest.mjs V1.0.0';
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { auditHealSettlementFacts } from './health-rules/9184-heal-settlement-hp-consistency.js';
const heal = (o = {}) => ({
    factType: FACT_TYPES.HEAL,
    data: { unitUid: 'u1', unitName: '张无忌', heal: 10, hpBefore: 100, hpAfter: 110, healNominal: 10, healActual: 10, ...o }
});
const leech = (o = {}) => ({
    factType: FACT_TYPES.HOT_BLOOD_HEAL,
    data: { unitUid: 'u2', unitName: '鹿杖客', heal: 5, hpBefore: 40, hpAfter: 45, healNominal: 8, healActual: 5, healMods: ['见死不救（回复-33%）'], ...o }
});
const regen = (o = {}) => ({ factType: FACT_TYPES.FLYER_REGEN, data: { heal: 10, ...o } });
const round = () => ({ factType: FACT_TYPES.ROUND_START, data: { round: 1 } });
const CASES = [
    ['P1 整数回血', [heal()], 'pass'],
    ['P2 减疗后实落 heal<名义', [leech()], 'pass'],
    ['P3 小数血量残渣（119.38→129.38）', [heal({ hpBefore: 119.38, hpAfter: 129.38, heal: 10 })], 'pass'],
    ['P4 半格血量（162.5→172.5）', [heal({ hpBefore: 162.5, hpAfter: 172.5, heal: 10 })], 'pass'],
    ['P5 取整容差内差 1', [heal({ hpBefore: 100, hpAfter: 111, heal: 10 })], 'pass'],
    ['P6 heal=0 血量不变', [heal({ heal: 0, hpBefore: 100, hpAfter: 100, healNominal: 33, healActual: 0 })], 'pass'],
    ['P7 混流多家族', [round(), heal(), leech(), regen()], 'pass'],
    ['S1 空 fact 流', [], 'skip'],
    ['S2 只有回合开始', [round()], 'skip'],
    ['S3 FLYER_REGEN 只有 heal 无端点', [regen()], 'skip'],
    ['N1 声明 heal 但血量没跟上（下界）', [heal({ hpBefore: 100, hpAfter: 103, heal: 10 })], 'fail'],
    ['N2 实落超过声明（上界）', [heal({ hpBefore: 100, hpAfter: 116, heal: 10 })], 'fail'],
    ['N3 负回血', [heal({ heal: -5, hpBefore: 100, hpAfter: 95 })], 'fail'],
    ['N4 回血后血量<0', [heal({ hpBefore: 100, hpAfter: -1, heal: 10 })], 'fail'],
    ['N5 heal>0 但 hpAfter=0（给死人回血）', [heal({ hpBefore: 100, hpAfter: 0, heal: 10 })], 'fail'],
    ['N6 吸血家族血量差脱节', [leech({ hpBefore: 40, hpAfter: 42, heal: 5 })], 'fail'],
    ['N7 超出 1.05 容差一点', [heal({ hpBefore: 100, hpAfter: 111.2, heal: 10 })], 'fail'],
    ['N8 反向血量（回血后反而下降）', [heal({ hpBefore: 100, hpAfter: 90, heal: 10 })], 'fail']
];
function verdict(facts) {
    const r = auditHealSettlementFacts(facts);
    if (r === 'skip') return 'skip';
    return r && r.fail === true ? 'fail' : 'pass';
}
let bad = 0;
for (const [name, facts, want] of CASES) {
    const got = verdict(facts);
    if (got !== want) {
        bad++;
        console.log('❌ ' + name + '：期望 ' + want + '，实得 ' + got);
    }
}
if (bad === 0) {
    const pos = CASES.filter(c => c[2] === 'pass').length;
    const skp = CASES.filter(c => c[2] === 'skip').length;
    const neg = CASES.filter(c => c[2] === 'fail').length;
    console.log('✅ 治疗吸血结算 HP 对账判据自检通过（' + CASES.length + ' 条：正向 ' + pos
        + ' 条零误报 / skip ' + skp + ' 条 / 反向 ' + neg + ' 条全咬住）');
    process.exit(0);
}
console.log('❌ 治疗吸血结算 HP 对账判据自检失败 ' + bad + ' 条');
process.exit(1);
