import { FACT_TYPES } from '../../infra/106-battle-enums.js';
export const VER = 'tests/health-rules/9137-control-attacker-identity.js V1.0.0';
const TARGET_EVENTS = [FACT_TYPES.ATTACK, FACT_TYPES.MISS, FACT_TYPES.DODGE, FACT_TYPES.IMMUNE];
export const rule290 = {
    group: '控制与意识回归',
    name: '改目标后攻击者身份与加成原样(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
        const fs = facts || (ctx && ctx.facts) || [];
        if (!Array.isArray(fs) || fs.length === 0) return 'skip';
        const campByUid = new Map();
        const campByName = new Map();
        const seedCamp = (u) => {
            if (!u || !u.name || !u.camp) return;
            if (u.uid != null && !campByUid.has(u.uid)) campByUid.set(u.uid, u.camp);
            if (campByName.has(u.name) && campByName.get(u.name) !== u.camp) campByName.set(u.name, null);
            else if (!campByName.has(u.name)) campByName.set(u.name, u.camp);
        };
        for (const u of (beforeA || [])) seedCamp(u);
        for (const u of (beforeE || [])) seedCamp(u);
        let round = 0;
        const confs = [];
        const events = [];
        for (let i = 0; i < fs.length; i++) {
            const f = fs[i];
            if (!f || !f.factType) continue;
            const d = f.data || {};
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (typeof d.round === 'number') ? d.round : round + 1;
                continue;
            }
            if (f.factType === FACT_TYPES.PHANTOM_CONFUSE) {
                confs.push({ i, round, unitName: d.unitName, targetName: d.targetName });
                continue;
            }
            if (TARGET_EVENTS.indexOf(f.factType) >= 0) {
                const a = d.attacker || d.unit;
                const t = d.target || d.dodger;
                if (a && t) events.push({ i, round, type: f.factType, attacker: a, target: t, snap: d.snap || null });
            }
        }
        if (confs.length === 0) return 'skip';
        const fails = [];
        let checked = 0;
        for (const c of confs) {
            if (!c.unitName || !c.targetName) continue; // 字段缺失由 289 报
            const hits = events.filter(e =>
                e.round === c.round &&
                e.attacker && e.attacker.name === c.unitName &&
                e.target && e.target.name === c.targetName);
            if (hits.length === 0) continue; // 没有落地快照（免疫等分支），交给 291 判
            for (const e of hits) {
                checked++;
                const a = e.attacker;
                const at = '第' + e.round + '回合「' + a.name + '」改打「' + c.targetName + '」那一击';
                if (a.uid == null) {
                    fails.push(at + ' 攻击者快照没有 uid，无法归账');
                }
                const base = (a.uid != null ? campByUid.get(a.uid) : null) || campByName.get(a.name);
                if (base && a.camp && a.camp !== base) {
                    fails.push(at + ' 攻击者阵营被改写：事实里 ' + a.camp + ' ≠ 原阵营 ' + base);
                }
                if (e.type === FACT_TYPES.ATTACK && e.snap) {
                    if (typeof a.atk === 'number' && typeof e.snap.attackerAtk === 'number' &&
                        Math.floor(a.atk) !== e.snap.attackerAtk) {
                        fails.push(at + ' 攻击力与快照不一致：' + Math.floor(a.atk) + ' ≠ ' + e.snap.attackerAtk);
                    }
                    if (typeof a.def === 'number' && typeof e.snap.attackerDef === 'number' &&
                        Math.floor(a.def) !== e.snap.attackerDef) {
                        fails.push(at + ' 防御力与快照不一致：' + Math.floor(a.def) + ' ≠ ' + e.snap.attackerDef);
                    }
                }
            }
        }
        if (checked === 0) return 'skip';
        if (fails.length) {
            return { fail: true, msg: '改目标攻击者身份/加成异常 ' + fails.length + ' 处：' + fails.slice(0, 4).join('；') };
        }
        return { fail: false, msg: '改目标攻击者身份/加成原样：核对 ' + checked + ' 击' };
    }
};
