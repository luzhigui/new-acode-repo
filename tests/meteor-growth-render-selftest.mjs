export const VER = 'tests/meteor-growth-render-selftest.mjs V1.0.0';
import { rule102, assessFacts } from './health-rules/9036-meteor-growth-dup.js';
const LN = (text) => ({ text });
const run = (lines) => {
    const res = rule102.test({}, lines.map(LN), [], [], [], []);
    if (res === 'skip') return 'skip';
    return res && res.fail ? 'fail' : 'pass';
};
const CASES = [
    ['R1 成长行单位名缺失（老路径 undefined）', [
        '☄️ 流星赶月溅射：班淑娴、何太冲，各-5 ⚡ undefined 攻击+8',
        '⚡ 明教弟子3 攻击+8'
    ], 'fail'],
    ['R2 同一笔成长渲染两遍（溅射行尾 + 紧随独立行，数值相同）', [
        '☄️ 流星赶月溅射：班淑娴、何太冲，各-5 ⚡ 明教弟子3 攻击+4',
        '⚡ 明教弟子3 攻击+4'
    ], 'fail'],
    ['R3 负成长下单位名缺失也必须抓到（旧正则连认都认不到）', [
        '☄️ 流星赶月溅射：班淑娴、何太冲，各-5 ⚡ undefined 攻击-3'
    ], 'fail'],
    ['P1 正常形态：溅射行内联 + 独立行数值不同', [
        '☄️ 流星赶月溅射：班淑娴、何太冲，各-5 ⚡ 明教弟子3 攻击+4',
        '⚡ 明教弟子3 攻击+2'
    ], 'pass'],
    ['P2 没有流星成长的本场（应如实报告不可取证，而不是静默 skip）', [
        '⚔️ 张无忌 攻击 灭绝师太，造成 12 伤害'
    ], 'pass'],
    ['P3 只有负成长、无重复无缺名（第 195 轮之前会 skip）', [
        '⚡ 明教弟子3 攻击-3'
    ], 'pass'],
    ['P4 两笔数值相同的成长相隔很远（不同回合巧合，不算重复）', [
        '⚡ 明教弟子3 攻击+4',
        '⚔️ 张无忌 攻击 灭绝师太，造成 12 伤害',
        '☄️ 流星赶月溅射：班淑娴、何太冲，各-5',
        '⚡ 明教弟子3 攻击+4'
    ], 'pass']
];
const F = (unitName, growth) => ({ factType: 'meteorSplashGrowth', data: { unitName, growth } });
const FACT_CASES = [
    ['F1 fact 缺 unitName', [F(undefined, 8)], 'fail'],
    ['F2 fact unitName 为空串', [F('  ', 8)], 'fail'],
    ['F3 同一笔成长发了两遍 fact', [F('明教弟子3', 4), F('明教弟子3', 4)], 'fail'],
    ['F4 正常 fact', [F('明教弟子3', 4)], 'pass'],
    ['F5 两笔同数值但中间隔了别的成长（不同回合巧合）', [F('明教弟子3', 4), F('明教弟子1', 2), F('明教弟子3', 4)], 'pass'],
    ['F6 本场没有成长 fact（交回文本通道）', [], null]
];
let bad = 0;
for (const [name, facts, want] of FACT_CASES) {
    const r = assessFacts(facts);
    const got = r === null ? null : (r.fail ? 'fail' : 'pass');
    if (got !== want) {
        bad++;
        console.log(`❌ ${name}：期望 ${want}，实得 ${got}`);
    }
}
for (const [name, lines, want] of CASES) {
    const got = run(lines);
    if (got !== want) {
        bad++;
        console.log(`❌ ${name}：期望 ${want}，实得 ${got}`);
    }
}
if (bad === 0) {
    console.log(`✅ 流星成长渲染判据自检通过（文本 ${CASES.length} 条 + fact ${FACT_CASES.length} 条：反向全咬住 / 正向零误报 / skip 如实）`);
    process.exit(0);
}
console.log(`❌ 流星成长渲染判据自检失败 ${bad} 条`);
process.exit(1);
