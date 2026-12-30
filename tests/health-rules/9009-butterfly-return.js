export const VER = 'tests/health-rules/9009-butterfly-return.js V6.1.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
// 姐姐飞回血量：按 fact 时间线核对，不拿终局 afterA 当飞回当时存活状态。
//   modules/322 公式：floor(sister.maxHp * (所有非马队友血量合计 / 所有非马队友上限合计))；
//   阵亡队友 hp 计 0、maxHp 仍计入分母。故飞回当时有队友阵亡时，飞回血量必 < sister.maxHp。
export const rule75 = {
    group: '精英技能回归',
    name: '姐姐飞回血量(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (!facts.length) return 'skip';
        const dead = new Set();
        const markDead = (u) => { if (u && u.uid != null) dead.add(String(u.uid)); };
        for (const u of (beforeA || [])) if (u && u.alive === false) markDead(u);
        let saw = 0;
        const bad = [];
        let round = 0;
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = typeof d.round === 'number' ? d.round : round + 1;
                continue;
            }
            if (f.factType === FACT_TYPES.UNIT_DEATH) {
                markDead(d);
                continue;
            }
            if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && d.reviveRatio != null) {
                const ru = d.healUnitUid != null ? d.healUnitUid : d.unitUid;
                if (ru != null) dead.delete(String(ru));
                continue;
            }
            if (f.factType !== FACT_TYPES.BUTTERFLY_RETURN) continue;
            saw++;
            const sisterUid = d.sisterUid != null ? String(d.sisterUid) : null;
            const hp = d.sisterHp;
            const maxHp = d.sisterMaxHp;
            if (typeof hp !== 'number' || typeof maxHp !== 'number' || !(maxHp > 0)) {
                bad.push(`第${round}回合 蝶变飞回 fact 缺 sisterHp/sisterMaxHp（sister=${d.sisterName || sisterUid}）`);
                continue;
            }
            if (hp > maxHp + 1e-6) {
                bad.push(`第${round}回合 ${d.sisterName || '小昭·姊'} 飞回血量 ${hp} 超过上限 ${maxHp}`);
            }
            const hasDeadAlly = !!(sisterUid && Array.from(dead).some((uid) => uid !== sisterUid));
            if (hasDeadAlly && hp >= maxHp - 1e-6) {
                bad.push(`第${round}回合 复发：姐姐飞回血量${hp} = maxHp${maxHp}（满血），但飞回当时场上有阵亡队友——应按所有队友含阵亡计算、比例<1`);
            }
        }
        if (!saw) return 'skip';
        if (bad.length) return { fail: true, msg: bad.slice(0, 4).join('；') + (bad.length > 4 ? `（共 ${bad.length} 条）` : '') };
        return { fail: false, msg: `姐姐飞回血量：${saw} 次飞回按 fact 时点核对通过` };
    }
};