// modules/321-elite-mingjiao-weiyixiao.js — 明教精英「韦一笑」：组件工厂（青翼蝠王·吸血/轻功）
// 预估字节数：约 4.4 KB（4550 字节）
// V2.0.2 | 2026-12-30 第十五批：测试锁角色旗/账本迁入 core/248 效果实例并同步测试读数
// V2.0.1 | 2026-12-30 第十三批：角色私旗/关系账本迁入 core/248 效果实例
// V2.0.0 | 2026-12-27 线A：从 legacy registerElite 回合组件迁成 core/247 技能卡 weiYiXiao.qingYiFuWang（onInstall + ON_DODGE 触发器 + 全伤害吸血钩子等价）
export const VER = 'modules/321-elite-mingjiao-weiyixiao.js V2.0.3';
// V2.0.3 | 2027-01-02 第十九批：alwaysDodge 改由本模块向 219 注册提供者，core/258 不再点名具体效果实例
import { registerAbilityCard } from '../core/247-ability-context.js';
import { hasHeroFlag } from '../core/202-unit.js';
import { registerEnergyUlt } from './373-energy-ult.js';
import { getMechanicField } from '../core/201-config-5v5.js';
import { eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, MECHANIC_EFFECT_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { selfOrFindAlive } from './305-elite-helpers.js';
import { setAllDamageLeechHook } from '../core/217-effect-handlers.js';
import { applyStatChange, emitHpChange, previewHeal, addMod, refreshMaxHp, recordHpAudit, getStat, recordCombatStat } from '../core/214-battle-shared.js';
import { registerDodgeEffectHandler } from '../core/208-registry-elite.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance } from '../core/248-effect-instances.js';
import { registerAlwaysDodgeProvider } from '../core/219-mechanic-registry.js';

registerAlwaysDodgeProvider('weiyixiaoAlwaysDodge', (u) => !!getEffectInstance(u, 'alwaysDodge'));

// 闪避反击吸血结算：韦一笑专属声明 WEI_HEAL 的实现住本模块，经 core/208 通用钩子接入 core/231。
// 原逻辑在 core/231 resolveDodgeEffects 内硬编码，2026-12-25 去角色化迁回。
registerDodgeEffectHandler(EFFECT_TYPES.WEI_HEAL, (decl, { target, log }) => {
    const { heal, newMaxHp } = decl.data;
    // 词条化：27 传的 newMaxHp 已是"当前 maxHp+heal"的绝对值（不封顶），这里只算增量
    // 不再 Math.floor 基准：floor 把上限的小数尾巴抹掉，delta 会比 heal 多出零点几（体检 164 判「+2 但
    //   delta=2.325」）。newMaxHp = 当前上限 + heal（modules/321 声明），减实数基准即严格等于 heal。
    const oldMaxHp = getStat(target, 'maxHp');
    const delta = Math.max(0, newMaxHp - oldMaxHp);
    // 体检对照增量字段：decl.data 随后按引用挂到 dodgeFact.weiHeal（见上方闪避 fact 组装）
    decl.data.maxHpDelta = delta;
    decl.data.oldMaxHp = oldMaxHp;
    // 独立数值声明 fact（演出仍走 dodgeFact.weiHeal：34 日志行 + 39 飘字，此 fact 不进画面）
    log.push({ factType: FACT_TYPES.WEI_DODGE_LEECH, data: { unitName: target.name, unitUid: target.uid, heal, newMaxHp, maxHpDelta: delta } });
    if (delta > 0) {
        addMod(target, 'maxHp', { source: '韦一笑吸血', value: delta, ttl: 'permanent', group: 'weiLeech', op: 'add', kind: 'growth' });
        refreshMaxHp(target, null, '韦一笑吸血上限提升');
        // 审计账本：hp 抬升与 refreshMaxHp 同源（delta），记进 unit._audit.hp，零行为副作用
        recordHpAudit(target, 'weiDodgeHeal', delta, '韦一笑吸血');
    }
    // 与命中吸血同口径：先抬上限、再按新缺口回血（内容表「等量提升生命上限和当前血量」）；
    //   旧实现只抬上限不回血，满血时战报写「吸血+2」但血条不动（2026-12-03 老板点名）。
    const hpBefore = target.hp;
    const gap = Math.max(0, getStat(target, 'maxHp') - target.hp);
    const hpHeal = Math.min(heal, gap);
    if (hpHeal > 0) {
        applyStatChange(target, 'hp', hpHeal, null, '韦一笑吸血');
        emitHpChange(target);
    }
    decl.data.healActual = Math.max(0, Math.round(target.hp - hpBefore));
    decl.data.newMaxHp = getStat(target, 'maxHp');
    recordCombatStat(target, target, 'leech', {
        actualAmount: decl.data.healActual
    });
});
registerAbilityCard({
    id: 'weiYiXiao.qingYiFuWang',
    owner: '韦一笑',
    label: '青翼蝠王',
    onInstall(ctx) {
        const wei = ctx.holder;
        if (!wei) return;
        wei.state._neverMiss = true;
        if (!getEffectInstance(wei, 'alwaysDodge')) addEffectInstance(wei, 'alwaysDodge', { owner: wei.name, label: '轻功·行动后仍可闪避', rounds: 0 });
        wei._leechMode = 'all';
        setAllDamageLeechHook(({ source, dmg }) => {
            if (!source || source !== wei || !wei.alive) return;
            const lMin = getMechanicField('韦一笑', MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, 'minRatio');
            const lMax = getMechanicField('韦一笑', MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, 'maxRatio');
            if (typeof lMin !== 'number' || typeof lMax !== 'number') return;
            const lostPct = (wei.maxHp - wei.hp) / wei.maxHp;
            const heal = Math.max(1, Math.floor(dmg * (lMin + (lMax - lMin) * lostPct)));
            const before = wei.hp;
            applyStatChange(wei, 'hp', heal, null, '吸星');
            if (wei.hp > before) emitHpChange(wei);
        });
    },
    triggers: [
        {
            when: SIGNAL_TYPES.ON_DODGE,
            priority: L.AFTER_DAMAGE_APPLIED.LEECH,
            key: 'weiYiXiaoLeechDodge',
            handler(ctx, data) {
                const wei = ctx.holder;
                const { unit, target, reboundDmg, declarations } = data;
                if (!wei || !hasHeroFlag(target, 'isWei') || !target.alive) return;
                if (target.uid !== wei.uid) return;
                const leechMin = getMechanicField('韦一笑', MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, 'minRatio');
                const leechMax = getMechanicField('韦一笑', MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, 'maxRatio');
                if (typeof leechMin !== 'number' || typeof leechMax !== 'number') {
                    throw new Error('缺机制参数: 韦一笑.mechanics.leech.minRatio/maxRatio');
                }
                const lostPct = (target.maxHp - target.hp) / target.maxHp;
                const leechRate = leechMin + (leechMax - leechMin) * lostPct;
                const rawHeal = Math.max(1, Math.floor(reboundDmg * leechRate));
                const heal = previewHeal(target, rawHeal, true);
                const wasFullHp = (target.hp >= target.maxHp);
                const oldMaxHp = target.maxHp;
                const newMaxHp = target.maxHp + heal;
                declarations.push({
                    type: EFFECT_TYPES.WEI_HEAL,
                    data: { heal, newMaxHp, oldMaxHp, wasFullHp }
                });
            }
        }
    ]
});
// 能量奥义·青翼幻影（2026-12-25 V2.0.0 自 modules/373 迁回本模块，经 registerEnergyUlt 自注册）
registerEnergyUlt({
    key: 'wei', name: '奥义·青翼幻影', priority: 10,
    match: (u) => !!(u && hasHeroFlag(u, 'isWei')),
    cast: (unit, ctx, api) => {
        const p = api.EU().wei;
        const edInst = getEffectInstance(unit, 'energyDodge');
        const cur = (edInst || {}).value || 0;
        const next = Math.min(p.dodgeCap, cur + p.dodge);
        if (edInst) updateEffectInstance(unit, 'energyDodge', { value: next });
        else addEffectInstance(unit, 'energyDodge', { owner: unit.name, label: '青翼幻影·永久闪避', value: next, rounds: 0 });
        api.emitHpChange(unit);
        api.announce(`💨 自身闪避永久 +${Math.round(p.dodge * 100)}%（当前闪避加成 +${(next * 100).toFixed(0)}%）`);
        return true;
    }
});

// 小昭·姊
