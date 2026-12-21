// tests/health-rules/9183-same-round-duplicate-pass.js
// 体检规则：普通单位同回合重复 PASS（空过）检测（回归）
// 分工：rule336（9181）硬判召唤物同回合重复 PASS；本规则补普通单位（非 SUMMON_UNIT 名单）的同回合 PASS 唯一性。
// 口径（信原始 fact，不看渲染文本）：
//   ① 同一回合同一非召唤 uid 收到第 2 条及以上 PASS fact（含 core/210 组件声明 skip 的 PASS）即红；
//   ② 同回合收到复活公告「圣火不熄」的单位，其后补的 PASS 属实测合法链路（9083 注：实测 3 例同归于尽复活后补 isBlock PASS），
//      本规则对该 uid 本回合剩余 PASS 豁免，避免误杀；
//   ③ 无任何普通单位 PASS 时返回 skip；召唤物由 rule336 负责，不重复判。
// 预估字节数：约 4.0 KB（4096 字节）
// V1.0.0 | 2026-12-21 新增：普通单位同回合重复 PASS 检测（#256），121/123/124 + rule-domains 登记
export const VER = 'tests/health-rules/9183-same-round-duplicate-pass.js V1.0.0';

import { FACT_TYPES } from '../../infra/106-battle-enums.js';

export const rule338 = {
    group: '行动与目标回归',
    name: '普通单位同回合重复PASS(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length) return 'skip';

        const summons = new Set();
        let round = 0;
        let revived = new Set();      // 本回合收到圣火不熄的 uid
        const perRound = new Map();   // round|uid -> PASS 次数
        const errs = [];
        let passCount = 0;
        let ordPass = 0;

        for (const f of fs) {
            if (!f || !f.factType) continue;
            const d = f.data || {};

            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (typeof d.round === 'number') ? d.round : round + 1;
                revived = new Set();
                continue;
            }
            if (f.factType === FACT_TYPES.SUMMON_UNIT) {
                if (typeof d.summonUid === 'string' && d.summonUid) summons.add(d.summonUid);
                continue;
            }
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                if (d.skillName === '圣火不熄' && d.unitUid != null) revived.add(d.unitUid);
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
            if (n === 2 && !revived.has(uid)) {
                errs.push('第' + round + '回合 ' + (u.name || uid) + ' 重复休息 PASS（同回合第2次，无复活补手）');
            }
        }

        if (passCount === 0 || ordPass === 0) return 'skip';
        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处普通单位重复 PASS）' : '')
            };
        }
        return { fail: false, msg: '普通单位同回合 PASS 唯一性成立：核对 ' + ordPass + ' 次普通 PASS' };
    }
};