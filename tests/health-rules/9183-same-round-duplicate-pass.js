// tests/health-rules/9183-same-round-duplicate-pass.js
// 体检规则：普通单位同回合重复 PASS（空过）检测（回归）
// 分工：rule336（9181）硬判召唤物同回合重复 PASS；本规则补普通单位（非 SUMMON_UNIT 名单）的同回合 PASS 唯一性。
// 口径（信原始 fact，不看渲染文本）：
//   ① 同一回合同一非召唤 uid 收到第 2 条及以上 PASS fact（含 core/210 组件声明 skip 的 PASS）即红；
//   ② 同回合收到复活公告「圣火不熄」或行动力恢复公告（restoreActed:true，如 空智·顿悟成佛/武痴、雄鹰振翅）
//      或「额外行动」的单位，每恢复一次就多一次合法 PASS 额度（9083 注：实测 3 例同归于尽复活后补 isBlock PASS）；
//      无恢复却超过额度才判红，避免误杀合法补手链路；
//      雄鹰振翅额外核对来源归属：最近一次攻击者必须就是公告里的雄鹰 uid（2026-12-28 #477 回归：以前任何单位命中都能触发雄鹰广播）
//   ③ 无任何普通单位 PASS 时返回 skip；召唤物由 rule336 负责，不重复判。
// 预估字节数：约 5.4 KB
// V1.1.0 | 2026-12-28 雄鹰恢复行动力来源归属核对（最近攻击者≠公告雄鹰即判红，不给恢复额度）
// V1.0.0 | 2026-12-21 新增：普通单位同回合重复 PASS 检测（#256），121/123/124 + rule-domains 登记
export const VER = 'tests/health-rules/9183-same-round-duplicate-pass.js V1.1.0';

import { FACT_TYPES } from '../../infra/106-battle-enums.js';

export const rule338 = {
    group: '行动与目标回归',
    name: '普通单位同回合重复PASS(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length) return 'skip';

        const summons = new Set();
        let round = 0;
        let allowance = new Map();    // 本回合 uid -> 合法 PASS 额度（默认 1，每次复活/恢复行动力 +1）
        const perRound = new Map();   // round|uid -> PASS 次数
        const errs = [];
        let passCount = 0;
        let ordPass = 0;
        let lastAttackerUid = null;
        let lastAttackerName = null;

        for (const f of fs) {
            if (!f || !f.factType) continue;
            const d = f.data || {};

            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (typeof d.round === 'number') ? d.round : round + 1;
                allowance = new Map();
                lastAttackerUid = null;
                lastAttackerName = null;
                continue;
            }
            if (d.attacker && d.attacker.uid != null) {
                lastAttackerUid = d.attacker.uid;
                lastAttackerName = d.attacker.name || d.attacker.uid;
            } else if (d.attackerUid != null) {
                lastAttackerUid = d.attackerUid;
                lastAttackerName = d.attackerName || d.attackerUid;
            }
            if (f.factType === FACT_TYPES.SUMMON_UNIT) {
                if (typeof d.summonUid === 'string' && d.summonUid) summons.add(d.summonUid);
                continue;
            }
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                let restoreUid = null;
                const isEagle = (d.skillName === '雄鹰' || String(d.note || '').includes('雄鹰振翅'));
                if (d.skillName === '圣火不熄' && d.unitUid != null) restoreUid = d.unitUid;
                else if (d.restoreActed === true && isEagle) {
                    if (d.unitUid != null && lastAttackerUid != null && lastAttackerUid !== d.unitUid) {
                        errs.push('第' + round + '回合 雄鹰振翅恢复行动力来源不符：最近攻击者 ' + lastAttackerName +
                            ' ≠ 公告雄鹰 ' + (d.unitName || d.unitUid));
                    } else {
                        restoreUid = (d.floatUid != null ? d.floatUid : d.unitUid);
                    }
                } else if (d.restoreActed === true) restoreUid = (d.floatUid != null ? d.floatUid : d.unitUid);
                else if (d.skillName === '额外行动' && d.unitUid != null) restoreUid = d.unitUid;
                if (restoreUid != null) allowance.set(restoreUid, (allowance.get(restoreUid) || 1) + 1);
                continue;
            }
            if (f.factType !== FACT_TYPES.PASS) continue;
            const u = d.unit;
            if (!u || u.uid == null) continue;

            passCount++;
            const uid = u.uid;
            if (summons.has(uid)) continue;
            ordPass++;

            const key = round + '|' + uid;
            const n = (perRound.get(key) || 0) + 1;
            perRound.set(key, n);
            const allow = allowance.get(uid) || 1;
            if (n > allow) {
                errs.push('第' + round + '回合 ' + (u.name || uid) + ' 重复休息 PASS（同回合第' + n + '次，超出行动额度 ' + allow + '）');
            }
        }

        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处普通单位行动/PASS 异常）' : '')
            };
        }
        if (passCount === 0 || ordPass === 0) return 'skip';
        return { fail: false, msg: '普通单位同回合 PASS 唯一性成立：核对 ' + ordPass + ' 次普通 PASS' };
    }
};