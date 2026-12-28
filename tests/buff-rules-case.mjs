import { fileURLToPath } from 'node:url';
globalThis.fetch = async (url) => {
    const fs = await import('node:fs');
    const p = fileURLToPath(new URL(url));
    const text = fs.readFileSync(p, 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
const { loadGameData, loadHexEnhanceData, getSkillParams } = await import('../core/201-config-5v5.js');
await loadGameData();
await loadHexEnhanceData();
const { FACT_TYPES, CAMP_TYPES, BUFF_TYPES } = await import('../infra/106-battle-enums.js');
const { rule227 } = await import('./health-rules/9078-buff-lifecycle.js');
const { rule228 } = await import('./health-rules/9079-buff-effect-decl.js');
const R = (n) => ({ factType: FACT_TYPES.ROUND_START, data: { round: n } });
const S = (key, camp, rem) => ({ factType: FACT_TYPES.BUFF_SUMMARY, data: { buff: { key: key, remaining: rem, target: camp } } });
const AP = (type, uid, camp, field, ratio) => ({ factType: type, data: { unitUid: uid, unitName: uid, camp: camp, field: field, op: 'mul', ratio: ratio } });
const sisterTeam = [{ uid: 's1', name: '小昭·姊', isXiaoZhaoSister: true, alive: true }];
let bad = 0;
function isFail(got) {
    return !!(got && typeof got === 'object' && got.fail === true);
}
function expect(name, got, want) {
    const ok = got === want;
    if (!ok) bad++;
    console.log(`${ok ? '✅' : '❌'} ${name} → ${typeof got === 'object' ? JSON.stringify(got) : got}${ok ? '' : '（期望 ' + want + '）'}`);
}
function expectFail(name, got, mustContain) {
    const msg = isFail(got) ? String(got.msg || '') : '';
    const ok = isFail(got) && msg.indexOf(mustContain) >= 0;
    if (!ok) bad++;
    console.log(`${ok ? '✅' : '❌'} ${name} → ${msg || JSON.stringify(got)}`);
}
{
    const facts = [R(1), S('holyFlame', 'ally', 4), R(2), S('holyFlame', 'ally', 3), R(3), S('holyFlame', 'ally', 2), R(4), S('holyFlame', 'ally', 1), R(5)];
    expect('227 正常递减到到期消失', rule227.test({ facts: facts }), 'pass');
}
{
    const facts = [R(1), S('holyFlame', 'ally', 4), R(2), S('holyFlame', 'ally', 2)];
    expectFail('227 一回合扣多回合', rule227.test({ facts: facts }), '跳减');
}
{
    const facts = [R(1), S('holyFlame', 'ally', 4), R(2), S('holyFlame', 'ally', 3),
        R(3), S('holyFlame', 'ally', 2), R(4), S('holyFlame', 'ally', 1), R(5), S('holyFlame', 'ally', 1)];
    expectFail('227 剩余 1 仍在下一回合', rule227.test({ facts: facts }), '到期未清理');
}
{
    const facts = [R(1), S('holyFlame', 'ally', 7)];
    expectFail('227 初值超出配置时长', rule227.test({ facts: facts }), '初值');
}
{
    const facts = [R(1), S('fortify', 'ally', Infinity), R(2), S('fortify', 'ally', Infinity)];
    expect('227 无限时长不参与递减', rule227.test({ facts: facts }), 'pass');
}
{
    const facts = [R(1), S('holyFlame', 'ally', 4), R(2), S('holyFlame', 'ally', 3), R(3), R(4), S('holyFlame', 'ally', 4)];
    expect('227 到期后重新抽到 = 新实例', rule227.test({ facts: facts }), 'pass');
}
{
    const facts = [R(1), S('holyFlame', 'ally', 4), R(2), S('holyFlame', 'ally', 3), R(3), S('holyFlame', 'ally', 2), R(4), S('holyFlame', 'ally', 1), R(5), S('holyFlame', 'ally', 4)];
    expect('227 到期后紧接重抽（1→4）= 新实例', rule227.test({ facts: facts }), 'pass');
}
{
    const facts = [R(1), S('lastStand', 'ally', 4), R(2), S('lastStand', 'ally', 3)];
    expect('227 永久 buff 夹具初值 4 合法', rule227.test({ facts: facts }), 'pass');
}
{
    const facts = [
        R(1),
        S('holyFlame', 'ally', 4),
        AP(FACT_TYPES.HOLY_FLAME_APPLY, 'u1', 'ally', 'atk', 0.25),
        S('unity', 'ally', 3),
        AP(FACT_TYPES.UNITY_APPLY, 'u1', 'ally', 'atk', 0.05),
        AP(FACT_TYPES.UNITY_APPLY, 'u1', 'ally', 'def', 0.15),
        S('soulDrain', 'enemy', 4),
        AP(FACT_TYPES.SOUL_DRAIN_APPLY, 'u1', 'ally', 'atk', -0.3),
        AP(FACT_TYPES.SOUL_DRAIN_APPLY, 'u1', 'ally', 'def', -0.1),
        S('lastStand', 'ally', 35),
        AP(FACT_TYPES.LAST_STAND_APPLY, 'u2', 'ally', 'atk', 0.1),
        AP(FACT_TYPES.LAST_STAND_APPLY, 'u2', 'ally', 'def', -0.2)
    ];
    expect('228 全部合法声明', rule228.test({ facts: facts, beforeA: sisterTeam, beforeE: [] }), 'pass');
}
{
    const facts = [R(1), S('holyFlame', 'ally', 4), AP(FACT_TYPES.HOLY_FLAME_APPLY, 'u1', 'ally', 'atk', 0.3)];
    expectFail('228 姊强化被吞（圣火令仍 0.30）', rule228.test({ facts: facts, beforeA: sisterTeam, beforeE: [] }), '姊强化应为 0.25');
}
{
    const facts = [R(1), S('unity', 'ally', 3), AP(FACT_TYPES.UNITY_APPLY, 'u1', 'ally', 'atk', 0.15), AP(FACT_TYPES.UNITY_APPLY, 'u1', 'ally', 'def', 0.35)];
    expectFail('228 众志成城攻防不同档', rule228.test({ facts: facts }), '不同档');
}
{
    const facts = [R(1), R(2), S('soulDrain', 'enemy', 4), AP(FACT_TYPES.SOUL_DRAIN_APPLY, 'u1', 'ally', 'def', -0.1)];
    expectFail('228 摄魂降防回合指数没生效', rule228.test({ facts: facts }), '配置应为');
}
{
    const facts = [R(1), S('soulDrain', 'enemy', 4), AP(FACT_TYPES.SOUL_DRAIN_APPLY, 'u1', 'ally', 'atk', -0.5)];
    expect('228 摄魂姊强化栅格', rule228.test({ facts: facts, beforeA: [], beforeE: sisterTeam }), 'pass');
    const badFacts = [R(1), S('soulDrain', 'enemy', 4), AP(FACT_TYPES.SOUL_DRAIN_APPLY, 'u1', 'ally', 'atk', -0.35)];
    expectFail('228 摄魂姊强化步长错（-0.35）', rule228.test({ facts: badFacts, beforeA: [], beforeE: sisterTeam }), '配置栅格');
}
{
    const facts = [R(1), S('holyFlame', 'ally', 4), AP(FACT_TYPES.HOLY_FLAME_APPLY, 'u1', 'ally', 'atk', 0.25), AP(FACT_TYPES.HOLY_FLAME_APPLY, 'u1', 'ally', 'atk', 0.25)];
    expectFail('228 同回合重复施加', rule228.test({ facts: facts, beforeA: [], beforeE: [] }), '重复施加');
}
{
    const facts = [R(1), S('lastStand', 'ally', 35), AP(FACT_TYPES.LAST_STAND_APPLY, 'u3', 'ally', 'atk', 0.1), R(2), S('lastStand', 'ally', 34), AP(FACT_TYPES.LAST_STAND_APPLY, 'u3', 'ally', 'atk', 0.1)];
    expectFail('228 背水一战整局触发两次', rule228.test({ facts: facts }), '应仅 1 次');
}
{
    const facts = [R(1), S('holyFlame', 'ally', 4)];
    expect('228 无施加声明 → skip', rule228.test({ facts: facts }), 'skip');
}
{
    const mast = getSkillParams('小昭', 'mastery');
    const L = 2; // base 1 + 上回合 1 人 × 1 + 上上回合 0 人 × 0.5
    const CY = (uid, layers, atk, def, maxHp) => ({
        factType: FACT_TYPES.XIAO_ZHAO_CARRY_APPLY,
        data: { unitUid: uid, unitName: '小昭·妹', camp: 'ally', layers: layers, atk: atk, def: def, maxHp: maxHp }
    });
    expect('228 妹carry 合法叠层', rule228.test({ facts: [R(1), S('holyFlame', 'ally', 4), CY('b1', L, mast.atkPer * L, mast.defPer * L, mast.hpPer * L)] }), 'pass');
    expectFail('228 妹carry 层数不在配置栅格', rule228.test({ facts: [R(1), S('holyFlame', 'ally', 4), CY('b1', 2.3, mast.atkPer * 2.3, mast.defPer * 2.3, mast.hpPer * 2.3)] }), '不在配置栅格');
    expectFail('228 妹carry atk 未随层数', rule228.test({ facts: [R(1), S('holyFlame', 'ally', 4), CY('b1', L, mast.atkPer, mast.defPer * L, mast.hpPer * L)] }), '不同源');
    expectFail('228 妹carry 同回合重复挂账', rule228.test({
        facts: [R(1), S('holyFlame', 'ally', 4),
            CY('b1', L, mast.atkPer * L, mast.defPer * L, mast.hpPer * L),
            CY('b1', L, mast.atkPer * L, mast.defPer * L, mast.hpPer * L)]
    }), '重复挂账');
}
console.log(bad === 0 ? 'RESULT: 全对' : `RESULT: ${bad} 条不对`);
process.exit(bad === 0 ? 0 : 1);
