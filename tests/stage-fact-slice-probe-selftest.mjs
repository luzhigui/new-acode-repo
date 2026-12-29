// 阶段契约公共探针自检（#508）：旧代码行为抓红、纯改名零假红、切片可读
// 预估字节数：约 2.1 KB
import { auditStageContracts, buildSlices, formatSlice, classifyStage } from './_lib/stage-fact-slice-probe.mjs';
import { FACT_TYPES as T } from '../infra/106-battle-enums.js';

let bad = 0;
function check(name, cond) {
    if (cond) console.log('✅ ' + name);
    else { console.log('❌ ' + name); bad++; }
}

// 1) 旧式缺陷：死亡后同 uid 仍行动 → 必须抓红并带切片
const legacy = [
    { factType: T.ROUND_START, data: { round: 2 } },
    { factType: T.UNIT_DEATH, data: { uid: 'u6', name: '韦一笑' } },
    { factType: T.ATTACK, data: { attacker: { uid: 'u6', name: '韦一笑' } } }
];
const r1 = auditStageContracts(legacy);
check('死亡后再行动抓红', r1.ok === false && r1.violations[0].rule === '死亡后不得再行动');
check('切片含阶段与前后事实', /阶段=选敌/.test(r1.violations[0].slice) && /当前=attack/.test(r1.violations[0].slice));
check('切片输出可读', /#2 阶段=选敌/.test(formatSlice(buildSlices(legacy), 2)));

// 2) 同一因果重复 fact → 抓红
const dup = [
    { factType: T.HEAL, data: { causeId: 'c1', unitUid: 'u1' } },
    { factType: T.HEAL, data: { causeId: 'c1', unitUid: 'u1' } }
];
const r2 = auditStageContracts(dup);
check('重复因果抓红', r2.ok === false && r2.violations[0].rule === '同一因果只发一次 fact');

// 3) 纯改名 / 迁卡：只换名字与无关字段，不因文案变化误报
const renamed = [
    { factType: T.ROUND_START, data: { round: 1, title: '改名后的回合' } },
    { factType: T.UNIT_DEATH, data: { uid: 'x9', name: '任意新名字' } },
    { factType: T.UNIT_DEATH, data: { uid: 'x8', name: '另一个新名字' } }
];
check('纯改名零假红', auditStageContracts(renamed).ok === true);

// 4) 复活后允许再行动（技能公告带 reviveRatio）
const revive = [
    { factType: T.UNIT_DEATH, data: { uid: 'u2' } },
    { factType: T.SKILL_ANNOUNCE, data: { reviveRatio: 0.5, healUnitUid: 'u2' } },
    { factType: T.PASS, data: { unitUid: 'u2' } }
];
check('复活后行动不误报', auditStageContracts(revive).ok === true);

// 5) 阶段分类覆盖主流程
const stages = [
    { factType: T.ROUND_START, data: { round: 1 } },
    { factType: T.ATTACK, data: { dmgResult: {} } },
    { factType: T.UNIT_DEATH, data: {} },
    { factType: T.ROUND_END, data: {} }
].map(classifyStage);
check('主流程阶段分类', stages.join('>') === '回合开始>伤害>死亡>回合结束');

console.log(bad ? `SELFTEST FAIL：${bad} 项` : 'SELFTEST OK');
process.exit(bad ? 1 : 0);