// 公共探针：阶段契约与因果事实切片（体检换轨第一块，看板 #508）
// 版本 V1.0.0 | 2026-12-29 新建：只锚定 fact 时序与类型，不读源码文本/注释/行号；纯改名/拆文件/迁技能卡零假红。
// 导出：STAGES、classifyStage、buildSlices、auditStageContracts、formatSlice
// 预估字节数：约 5.2 KB（5320 字节）
export const VER = 'tests/_lib/stage-fact-slice-probe.mjs V1.0.0';
import { FACT_TYPES as T } from '../../infra/106-battle-enums.js';

export const STAGES = ['回合开始', '行动前', '选敌', '命中', '伤害', '受击后', '死亡', '额外行动', '回合结束'];

const STAGE_BY_TYPE = {
    [T.ROUND_START]: '回合开始',
    [T.BUFF_SUMMARY]: '回合开始',
    [T.ATTACK]: '选敌',
    [T.MISS]: '命中', [T.DODGE]: '命中', [T.IMMUNE]: '命中', [T.EMPTY_TARGET]: '命中',
    [T.BREAK_DEF]: '命中', [T.PASS]: '额外行动',
    [T.UNIT_DEATH]: '死亡', [T.SUMMON_DEAD]: '死亡',
    [T.HEAL]: '受击后', [T.STAT_CHANGE_APPLY]: '受击后',
    [T.SKILL_ANNOUNCE]: '额外行动', [T.XING_FEN_EXTRA_ATTACK]: '额外行动',
    [T.DOUBLE_STRIKE]: '额外行动', [T.XING_FEN_RETRY]: '额外行动',
    [T.ROUND_END]: '回合结束'
};

const ACTION_TYPES = new Set([
    T.ATTACK, T.PASS, T.SKILL_ANNOUNCE, T.DOUBLE_STRIKE,
    T.XING_FEN_EXTRA_ATTACK, T.XING_FEN_RETRY, T.MIND_CONTROL_SWAP
]);

export function classifyStage(fact) {
    if (!fact || !fact.factType) return '未知';
    if (fact.factType === T.ATTACK && fact.data && fact.data.dmgResult) return '伤害';
    return STAGE_BY_TYPE[fact.factType] || '其他';
}

function actorUidOf(fact) {
    const d = (fact && fact.data) || {};
    const cand = [d.unitUid, d.actorUid, d.attackerUid, d.unit && d.unit.uid,
        d.attacker && d.attacker.uid];
    for (const v of cand) if (v != null && v !== '') return v;
    return null;
}

function targetUidOfDeath(fact) {
    const d = (fact && fact.data) || {};
    return d.uid != null ? d.uid : (d.unitUid != null ? d.unitUid : (d.unit && d.unit.uid));
}

function reviveUidOf(fact) {
    if (!fact || fact.factType !== T.SKILL_ANNOUNCE) return null;
    const d = fact.data || {};
    if (d.reviveRatio == null) return null;
    return d.healUnitUid != null ? d.healUnitUid : (d.unitUid != null ? d.unitUid : (d.unit && d.unit.uid));
}

/** 统一因果切片：返回含每条 fact 的阶段、主体 uid 与前 2 后 2 条上下文的描述 */
export function buildSlices(facts) {
    const fs = Array.isArray(facts) ? facts : [];
    return fs.map((f, i) => {
        const d = (f && f.data) || {};
        return {
            index: i,
            factType: f && f.factType,
            stage: classifyStage(f),
            round: typeof d.round === 'number' ? d.round : null,
            actorUid: actorUidOf(f),
            prev: fs.slice(Math.max(0, i - 2), i).map(x => x && x.factType),
            next: fs.slice(i + 1, i + 3).map(x => x && x.factType)
        };
    });
}

export function formatSlice(slices, index) {
    const s = slices && slices[index];
    if (!s) return 'slice@' + index + '=<无>';
    return `[#${s.index} 阶段=${s.stage} 回合=${s.round == null ? '?' : s.round} 主体=${s.actorUid == null ? '?' : s.actorUid} `
        + `前=${s.prev.join('>') || '∅'} 当前=${s.factType} 后=${s.next.join('>') || '∅'}]`;
}

/**
 * 审计阶段契约与因果事实：
 * 1) 死亡后不得再行动（允许经 SKILL_ANNOUNCE reviveRatio 复活的单位重新行动）
 * 2) 同一因果只发一次 fact（带 causeId/triggerId 的同类型事实不得重复）
 * 返回 { ok, violations:[{rule, index, factType, msg, slice}], slices }
 */
export function auditStageContracts(facts, opts) {
    const fs = Array.isArray(facts) ? facts : [];
    const slices = buildSlices(fs);
    const violations = [];
    const deadAt = new Map();
    const seenCause = new Map();
    for (let i = 0; i < fs.length; i++) {
        const f = fs[i];
        if (!f || !f.factType) continue;
        if (f.factType === T.UNIT_DEATH) {
            const uid = targetUidOfDeath(f);
            if (uid != null) deadAt.set(uid, i);
        }
        const rv = reviveUidOf(f);
        if (rv != null) deadAt.delete(rv);
        if (ACTION_TYPES.has(f.factType)) {
            const uid = actorUidOf(f);
            if (uid != null && deadAt.has(uid)) {
                violations.push({
                    rule: '死亡后不得再行动', index: i, factType: f.factType,
                    msg: `单位 ${uid} 在 #${deadAt.get(uid)} 死亡后仍于 #${i} 行动（${f.factType}）`,
                    slice: formatSlice(slices, i)
                });
            }
        }
        const d = f.data || {};
        const cause = d.causeId != null ? d.causeId : (d.triggerId != null ? d.triggerId : null);
        if (cause != null) {
            const key = f.factType + ':' + cause;
            if (seenCause.has(key)) {
                violations.push({
                    rule: '同一因果只发一次 fact', index: i, factType: f.factType,
                    msg: `因果 ${cause} 的 ${f.factType} 重复发出（首次 #${seenCause.get(key)}，再次 #${i}）`,
                    slice: formatSlice(slices, i)
                });
            } else seenCause.set(key, i);
        }
        if (opts && opts.forbidAfterRoundEnd && f.factType === T.ROUND_END) {
            const next = fs.slice(i + 1).find(x => x && x.factType && x.factType !== T.ROUND_END);
            if (next && next.factType === T.ATTACK) {
                const j = fs.indexOf(next);
                violations.push({
                    rule: '阶段内禁止事项', index: j, factType: next.factType,
                    msg: `回合结束后仍出现行动（${next.factType}）`,
                    slice: formatSlice(slices, j)
                });
            }
        }
    }
    return { ok: violations.length === 0, violations, slices };
}