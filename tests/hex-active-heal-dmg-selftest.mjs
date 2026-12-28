export const VER = 'tests/hex-active-heal-dmg-selftest.mjs V1.0.0';
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { auditHexActiveFacts } from './health-rules/9182-hex-active-damage-heal.js';
const heal = (o = {}) => ({
    factType: FACT_TYPES.HEX_ACTIVE_HEAL,
    data: { unitUid: 'u1', unitName: '反伤弟子', camp: 'A', heal: 30, hpBefore: 50, hpAfter: 80, maxHp: 100, ...o }
});
const dmg = (o = {}) => ({
    factType: FACT_TYPES.HEX_ACTIVE_DMG,
    data: { unitUid: 'u2', unitName: '明教弟子', camp: 'A', dmg: 15, hpBefore: 50, hpAfter: 35, maxHp: 100, isExecute: false, ...o }
});
const death = (uid) => ({ factType: FACT_TYPES.UNIT_DEATH, data: { uid, name: '被斩者' } });
const round = () => ({ factType: FACT_TYPES.ROUND_START, data: { round: 1 } });
const CASES = [
    ['P1 治疗满额', [heal()], 'pass'],
    ['P2 治疗被截脉打折', [heal({ hpAfter: 72 })], 'pass'],
    ['P3 治疗满血封顶', [heal({ hpBefore: 90, hpAfter: 100 })], 'pass'],
    ['P4 治疗量 floor 为 0', [heal({ maxHp: 1, heal: 0, hpBefore: 1, hpAfter: 1 })], 'pass'],
    ['P5 打击常规', [dmg()], 'pass'],
    ['P6 打击被断锤上限截断', [dmg({ hpAfter: 45 })], 'pass'],
    ['P7 斩杀落账 hp=0 且有 UNIT_DEATH', [dmg({ hpBefore: 5, hpAfter: 0, isExecute: true }), death('u2')], 'pass'],
    ['P8 斩杀阈值命中但飞天免死', [dmg({ hpBefore: 5, hpAfter: 5, isExecute: true })], 'pass'],
    ['P9 混流（无关 fact + 治疗 + 打击 + 死亡）', [round(), heal(), dmg({ hpBefore: 5, hpAfter: 0, isExecute: true }), death('u2')], 'pass'],
    ['S1 空 fact 流', [], 'skip'],
    ['S2 只有回合开始，无主动 fact', [round()], 'skip'],
    ['N1 heal 公式写错', [heal({ heal: 29 })], 'fail'],
    ['N2 治疗 hpAfter 超出上限', [heal({ hpAfter: 81 })], 'fail'],
    ['N3 治疗 hpAfter 反低于 hpBefore', [heal({ hpAfter: 49 })], 'fail'],
    ['N4 dmg 公式写错', [dmg({ dmg: 16 })], 'fail'],
    ['N5 该斩杀却标 false', [dmg({ hpBefore: 5, hpAfter: 0, isExecute: false }), death('u2')], 'fail'],
    ['N6 不该斩杀却标 true', [dmg({ hpBefore: 50, hpAfter: 0, isExecute: true }), death('u2')], 'fail'],
    ['N7 斩杀 hp=0 但无 UNIT_DEATH', [dmg({ hpBefore: 5, hpAfter: 0, isExecute: true })], 'fail'],
    ['N8 打击 hpAfter 反高于 hpBefore', [dmg({ hpAfter: 51 })], 'fail'],
    ['N9 打击 hpAfter 低于扣血下界', [dmg({ hpAfter: 34 })], 'fail'],
    ['N10 缺 unitName', [heal({ unitName: '' })], 'fail'],
    ['N11 斩杀 hpAfter 既非 0 也非 hpBefore', [dmg({ hpBefore: 5, hpAfter: 2, isExecute: true })], 'fail']
];
function verdict(facts) {
    const r = auditHexActiveFacts(facts);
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
    console.log('✅ 圣火令主动数值/斩杀落账判据自检通过（' + CASES.length + ' 条：正向 ' + pos
        + ' 条零误报 / skip ' + skp + ' 条 / 反向 ' + neg + ' 条全咬住）');
    process.exit(0);
}
console.log('❌ 圣火令主动数值/斩杀落账判据自检失败 ' + bad + ' 条');
process.exit(1);
