// tests/health-rules/9181-summon-action-rights.js
// 体检规则：召唤物/复制体行动权与名册一致性（回归）
// 为什么补：9110 只管 SUMMON_UNIT 的 uid 唯一/落点/名字，9170 只管阵亡出口，9171 只管统计隔离；
//   没有规则核对「召唤物何时开始有行动权、同回合是否重复行动、阵亡后是否仍参与结算」。
// 判据（原始 fact 视角）：
//   ① SUMMON_UNIT 必须带非空 summonUid/summonName，summonUid 全场唯一，pos 为 1~9 整数；
//   ② 召唤物的行动 fact（ATTACK/MISS/DODGE/IMMUNE 的 attacker，PASS 的 unit）不得早于其召唤 fact；
//   ③ 同回合同一召唤物：PASS 不得重复、PASS 与出手不得并存、非额外（无 _isLinkAttack）主行动不得 >1；
//   ④ 召唤物 UNIT_DEATH 之后（无圣火不熄复活公告）不得再作为行动者出现在任何行动 fact；
//   ⑤ 全场无 SUMMON_UNIT 时返回 skip。
// 预估字节数：约 6.2 KB（6304 字节）
// V1.0.0 | 2026-12-21 新增：召唤物/复制体行动权与名册一致性（#247），121/123/124 + rule-domains 登记
export const VER = 'tests/health-rules/9181-summon-action-rights.js V1.0.0';

import { FACT_TYPES } from '../../infra/106-battle-enums.js';

const ACTION_TYPES = new Set([
    FACT_TYPES.ATTACK, FACT_TYPES.MISS, FACT_TYPES.DODGE, FACT_TYPES.IMMUNE
]);

export const rule336 = {
    group: '召唤物生命周期',
    name: '召唤物行动权与名册一致性(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || [];
        if (!fs.length) return 'skip';

        const summons = new Map();   // uid -> { name, index, round }
        const errs = [];
        const seen = new Set();
        const dupNames = new Set();

        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || f.factType !== FACT_TYPES.SUMMON_UNIT) continue;
            const d = f.data || {};
            const uid = d.summonUid;
            const name = d.summonName;
            if (typeof uid !== 'string' || !uid) {
                errs.push('SUMMON_UNIT@' + i + ' 缺 summonUid');
                continue;
            }
            if (seen.has(uid)) {
                errs.push('召唤 uid 重复：' + uid + '（' + String(name || '?') + '）');
                dupNames.add(uid);
                continue;
            }
            seen.add(uid);
            if (typeof name !== 'string' || !name) {
                errs.push('召唤 ' + uid + ' 缺 summonName');
            }
            if (!(typeof d.pos === 'number' && Number.isInteger(d.pos) && d.pos >= 1 && d.pos <= 9)) {
                errs.push('召唤 ' + uid + ' 落点非法：pos=' + String(d.pos));
            }
            summons.set(uid, { name: name || '召唤物', index: i, round: 0 });
        }
        if (summons.size === 0) {
            if (errs.length) return { fail: true, msg: errs.slice(0, 3).join('；') };
            return 'skip';
        }

        let round = 0;
        const dead = new Map();      // uid -> UNIT_DEATH index
        const perRound = new Map();   // round|uid -> { pass, action }
        let actions = 0, deaths = 0;

        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};

            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (d && typeof d.round === 'number') ? d.round : round + 1;
                continue;
            }
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                if (d.skillName === '圣火不熄' && d.unitUid != null) dead.delete(d.unitUid);
                continue;
            }
            if (f.factType === FACT_TYPES.UNIT_DEATH) {
                if (d.uid != null && summons.has(d.uid)) {
                    dead.set(d.uid, i);
                    deaths++;
                }
                continue;
            }

            let actor = null;
            let isPass = false;
            if (f.factType === FACT_TYPES.PASS) {
                actor = d.unit && d.unit.uid;
                isPass = true;
            } else if (ACTION_TYPES.has(f.factType)) {
                actor = d.attacker && d.attacker.uid;
            } else {
                continue;
            }
            if (actor == null || !summons.has(actor)) continue;

            actions++;
            const s = summons.get(actor);
            const label = s.name + '(' + actor + ')';
            if (i < s.index) {
                errs.push(label + ' 行动@' + i + ' 早于其召唤@' + s.index);
            }
            if (dead.has(actor)) {
                errs.push(label + ' 阵亡@' + dead.get(actor) + ' 后仍参与结算@' + i);
            }

            const key = round + '|' + actor;
            if (!perRound.has(key)) perRound.set(key, { pass: 0, action: 0 });
            const slot = perRound.get(key);
            if (isPass) {
                slot.pass++;
            } else {
                const st = d.attacker && d.attacker.state;
                if (!(st && st._isLinkAttack)) slot.action++;
            }
        }

        for (const [key, slot] of perRound) {
            const parts = key.split('|');
            const label = (summons.get(parts[1]) || {}).name || parts[1];
            if (slot.pass > 1) {
                errs.push('第' + parts[0] + '回合 ' + label + ' 重复休息 PASS×' + slot.pass);
            }
            if (slot.pass > 0 && slot.action > 0) {
                errs.push('第' + parts[0] + '回合 ' + label + ' 同回合既出手又休息（出手 ' + slot.action + ' 次）');
            }
            if (slot.action > 1) {
                errs.push('第' + parts[0] + '回合 ' + label + ' 同回合主行动重复×' + slot.action);
            }
        }

        if (errs.length) {
            return {
                fail: true,
                msg: errs.slice(0, 3).join('；') + (errs.length > 3 ? '（共 ' + errs.length + ' 处召唤物行动权异常）' : '')
            };
        }
        return { fail: false, msg: '召唤物行动权成立：召唤 ' + summons.size + ' 只 / 行动 ' + actions + ' 次 / 阵亡 ' + deaths + ' 只' };
    }
};