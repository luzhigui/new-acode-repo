// tests/same-round-dup-pass-selftest.mjs
// 干什么：9183 rule338「普通单位同回合重复PASS」正反定向自证（纯 fact 夹具，不跑引擎回放）。
// 跑法：node tests/same-round-dup-pass-selftest.mjs  → 全部 PASS EXIT=0；任一不符 EXIT=1。
// 预估字节数：约 2.7 KB
// V1.0.0 | 2026-12-21 #256 新增
// V1.0.1 | 2026-12-21 补 export const VER 常量（ver-drift 断言⑩：测试文件需可追溯版本）
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { rule338, VER as RULE_VER } from './health-rules/9183-same-round-duplicate-pass.js';

export const VER = 'tests/same-round-dup-pass-selftest.mjs V1.0.1';

const F = (factType, data) => ({ factType, data });
const pass = (uid, name) => F(FACT_TYPES.PASS, { unit: { uid, name: name || uid }, reason: '被遮挡' });
const rs = (round) => F(FACT_TYPES.ROUND_START, { round });

let ok = 0, bad = 0;
function check(name, cond) {
    if (cond) { ok++; console.log('  ✅ ' + name); }
    else { bad++; console.log('  ❌ ' + name); }
}
function run(facts) { return rule338.test({}, [], null, null, null, null, facts); }

console.log('same-round-dup-pass-selftest ' + RULE_VER + ' / ' + VER);
{
    const r = run([rs(1), pass('u1', '甲'), pass('u2', '乙')]);
    check('正例：同回合不同普通单位各 PASS 一次 → 放行', r && r.fail === false);
}
{
    const r = run([rs(1), pass('u1', '甲'), pass('u1', '甲')]);
    check('反例：同回合同一普通单位两次 PASS → 判红', r && r.fail === true && String(r.msg).includes('重复休息 PASS'));
}
{
    const r = run([rs(1), pass('u1', '甲'), F(FACT_TYPES.SKILL_ANNOUNCE, { skillName: '圣火不熄', unitUid: 'u1' }), pass('u1', '甲')]);
    check('豁免：同回合圣火不熄复活后补 PASS → 放行', r && r.fail === false);
}
{
    const r = run([rs(1), pass('u1', '甲'), F(FACT_TYPES.SKILL_ANNOUNCE, { skillName: '顿悟成佛', unitUid: 'caster', floatUid: 'u1', restoreActed: true }), pass('u1', '甲')]);
    check('豁免：同回合恢复行动力(restoreActed)后补 PASS → 放行', r && r.fail === false);
}
{
    const r = run([rs(1), pass('u1', '甲'), F(FACT_TYPES.SKILL_ANNOUNCE, { skillName: '顿悟成佛', unitUid: 'caster', floatUid: 'u1', restoreActed: true }), pass('u1', '甲'), pass('u1', '甲')]);
    check('反例：仅恢复一次却 PASS 三次 → 超出额度判红', r && r.fail === true && String(r.msg).includes('超出行动额度 2'));
}
{
    const r = run([rs(1), F(FACT_TYPES.SUMMON_UNIT, { summonUid: 's1', summonName: '召唤' }), pass('s1', '召唤'), pass('s1', '召唤')]);
    check('分工：召唤物重复 PASS 不归本规则（由 rule336 管）→ skip', r === 'skip');
}
{
    const r = run([rs(1), pass('u1', '甲'), rs(2), pass('u1', '甲')]);
    check('正例：跨回合各 PASS 一次 → 放行', r && r.fail === false);
}
{
    const r = run([rs(1), pass('u1', '甲'), pass('u1', '甲'), pass('u1', '甲')]);
    check('反例：同回合三次 PASS → 判红且只报第2次重复', r && r.fail === true && String(r.msg).includes('同回合第2次'));
}
console.log(`结果：${ok} PASS / ${bad} FAIL`);
if (bad > 0) process.exit(1);