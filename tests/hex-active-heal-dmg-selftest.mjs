// tests/hex-active-heal-dmg-selftest.mjs | V1.0.0 | 2026-12-21 #251
//
// 干什么：给 tests/health-rules/9182-hex-active-damage-heal.js 的判据装一组**离线定向注入自检**。
//
// 为什么要有它：圣火令主动事实（HEX_ACTIVE_HEAL / HEX_ACTIVE_DMG）只由 UI 拖圣火令入队
//   （ui/723 submitHexAction → core/224 consumeHexActions）产出，rules-replay 标准样本不触发 UI 队列，
//   规则在回放里恒 skip。故不能靠回放证明"判据能咬"，按 #251 验收用定向注入喂合成 fact 流，
//   正向样本零误报、反向样本全咬住，才能证明它不是装饰品闸门。
//
// 样本全部照抄主代码真实落盘形态（core/224-hex-actions.js L41-69 applyHexActive）：
//   heal  fact.data = { unitUid, unitName, camp, heal, hpBefore, hpAfter, maxHp }
//   dmg   fact.data = { unitUid, unitName, camp, dmg, hpBefore, hpAfter, maxHp, isExecute }
//   斩杀同场另落 UNIT_DEATH fact.data = { uid, name }
//
// 退出码：0 = 全部断言通过；1 = 有断言不符（判据被改坏或改松）。
//
// V1.0.0 | 2026-12-21 #251：新建。22 条（正向 9 / skip 2 / 反向 11），
//   专咬「公式写错 / 斩杀阈值挪了 / 斩杀没落 UNIT_DEATH / hpAfter 与血量差脱节」四类退化。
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

// want: 'pass' = 判据放行（{fail:false}）；'skip' = 不适用；'fail' = 判据咬住
const CASES = [
    // ---- 正向：真实落盘形态，判据必须放行（零误报）----
    ['P1 治疗满额', [heal()], 'pass'],
    ['P2 治疗被截脉打折', [heal({ hpAfter: 72 })], 'pass'],
    ['P3 治疗满血封顶', [heal({ hpBefore: 90, hpAfter: 100 })], 'pass'],
    ['P4 治疗量 floor 为 0', [heal({ maxHp: 1, heal: 0, hpBefore: 1, hpAfter: 1 })], 'pass'],
    ['P5 打击常规', [dmg()], 'pass'],
    ['P6 打击被断锤上限截断', [dmg({ hpAfter: 45 })], 'pass'],
    ['P7 斩杀落账 hp=0 且有 UNIT_DEATH', [dmg({ hpBefore: 5, hpAfter: 0, isExecute: true }), death('u2')], 'pass'],
    ['P8 斩杀阈值命中但飞天免死', [dmg({ hpBefore: 5, hpAfter: 5, isExecute: true })], 'pass'],
    ['P9 混流（无关 fact + 治疗 + 打击 + 死亡）', [round(), heal(), dmg({ hpBefore: 5, hpAfter: 0, isExecute: true }), death('u2')], 'pass'],

    // ---- skip：无主动 fact 通道，诚实不假绿 ----
    ['S1 空 fact 流', [], 'skip'],
    ['S2 只有回合开始，无主动 fact', [round()], 'skip'],

    // ---- 反向：人为改坏，判据必须咬住 ----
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
