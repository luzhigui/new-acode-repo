// render/415-actions-translate.js — fact → stageAction 翻译器入口（翻译域）
// 预估字节数：约 3.9 KB（3877 字节）
import { STAGE_ACTION_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { FACT_SPECS } from '../infra/107-fact-contract.js';
import { ATTACK_TRANSLATORS } from './416-actions-translate-attack.js';
import { HEAL_TRANSLATORS } from './418-actions-translate-heal.js';
import { CONTROL_TRANSLATORS } from './417-actions-translate-control.js';
import { STAT_TRANSLATORS } from './419-actions-translate-stat.js';
export const VER = 'render/415-actions-translate.js V1.6.0';

// V1.6.0 | 2026-12-30 能量飘字同帧合并（老板报：攻击+自损双回能 +6⚡/+10⚡ 同帧重叠）：
//   同一单位紧邻的两条能量飘字（±N⚡）合并数值成一条——攻击回能与掉血回能是两条独立 fact，
//   翻译层各出一条 SKILL_FLOAT，演出时同帧同 uid 直接叠一起。合并只动显示，记账不动。
function mergeAdjacentEnergyFloats(actions) {
    const out = [];
    let lastEnergy = null;   // 最近一条未被隔断的能量飘字
    for (const a of actions) {
        const isEnergy = a && a.kind === STAGE_ACTION_TYPES.SKILL_FLOAT
            && typeof a.text === 'string' && /^[+-]\d+⚡$/.test(a.text);
        if (!isEnergy) {
            out.push(a);
            lastEnergy = null;   // 被其它动作隔断 = 不同时刻，不合并
            continue;
        }
        if (lastEnergy && lastEnergy.targetUid === a.targetUid) {
            const sum = parseInt(lastEnergy.text, 10) + parseInt(a.text, 10);
            lastEnergy.text = `${sum >= 0 ? '+' : ''}${sum}⚡`;
            continue;   // 吞掉第二条
        }
        lastEnergy = a;
        out.push(a);
    }
    return out;
}

// 把 fact 列表翻译成舞台动作；导演只读 stageActions；timing=beforeText/afterText
export function translateFactsToStageActions(log) {
    const actions = [];
    for (let i = 0; i < log.length; i++) {
        const entry = log[i];
        if (!entry || !entry.factType) continue;
        const made = translateFact(entry, i);
        if (Array.isArray(made)) actions.push(...made.filter(Boolean));
        else if (made) actions.push(made);
    }
    return mergeAdjacentEnergyFloats(actions);
}

// 合成总表：四个 fact 族文件各出一张子表，键=factType（互不重叠），本文件补回合族三条
const FACT_TRANSLATORS = {
    ...ATTACK_TRANSLATORS,
    ...HEAL_TRANSLATORS,
    ...CONTROL_TRANSLATORS,
    ...STAT_TRANSLATORS,
    [FACT_TYPES.ROUND_START]: (data, index) => ({ kind: STAGE_ACTION_TYPES.ROUND_START, round: data.round, factIndex: index, timing: 'beforeText' }),
    // 张中·召唤蹦蹦：只有带 cue 的召唤才出演出（从张中格到空位的残影 + 落点轻闪），其余召唤物不受影响
    [FACT_TYPES.SUMMON_UNIT]: (data, index) => (data && data.cue)
        ? { kind: STAGE_ACTION_TYPES.SKILL_CUE, cue: data.cue, factIndex: index, timing: 'beforeText' }
        : null,
    // 死亡登记：按日志行把目标切死亡态（不再等步末整包 sync，避免尸体/红叉提前或滞后）
    [FACT_TYPES.UNIT_DEATH]: (data, index) => ({
        kind: STAGE_ACTION_TYPES.DEATH,
        targetUid: data && data.uid != null ? data.uid : null,
        dead: true,
        sourceFact: 'unitDeath',
        factIndex: index,
        timing: 'afterText'
    }),
    [FACT_TYPES.ROUND_END]: (data, index) => ({ kind: STAGE_ACTION_TYPES.ROUND_END, round: data.round, factIndex: index, timing: 'afterText' }),
    [FACT_TYPES.PASS]: (data, index) => {
        const actions = [{
            kind: STAGE_ACTION_TYPES.REST,
            actorUid: data.unit?.uid ?? data.unitUid ?? null,
            reason: data.reason,
            factIndex: index,
            timing: 'beforeText'
        }];
        if (data.actualHeal > 0) {
            actions.push({
                kind: STAGE_ACTION_TYPES.HEAL,
                actorUid: data.unit?.uid ?? data.unitUid ?? null,
                targetUid: data.unit?.uid ?? data.unitUid ?? null,
                amount: data.actualHeal,
                factIndex: index,
                // 必须显式 afterText：HEAL 的 timing 函数只认 afterText，写 beforeText 会被当 anchor 且无 fxAnchors → 静默丢弃
                timing: 'afterText'
            });
        }
        return actions;
    }
};

// 校验：FACT_SPECS 中声明了 translateFn 的 factType 必须在 FACT_TRANSLATORS 里有对应条目，
// 漏加会立即报错，不会静默丢特效
for (const type of Object.keys(FACT_SPECS)) {
    const spec = FACT_SPECS[type];
    if (spec.translateFn && !FACT_TRANSLATORS[type]) {
        console.error(`[31] 缺翻译器: ${type}（${spec.translateFn}）`);
    }
}

function translateFact(entry, index) {
    const { factType, data } = entry;
    const translator = FACT_TRANSLATORS[factType];
    return translator ? translator(data, index) : null;
}
