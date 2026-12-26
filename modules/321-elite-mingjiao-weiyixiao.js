// modules/321-elite-mingjiao-weiyixiao.js — 明教精英「韦一笑」：组件工厂（青翼蝠王·吸血/轻功）
// 预估字节数：约 4.4 KB（4550 字节）
// V1.2.0 | 2026-12-25 WEI_HEAL 闪避吸血结算从 core/231 迁回本模块，经 core/208 registerDodgeEffectHandler 注册
export const VER = 'modules/321-elite-mingjiao-weiyixiao.js V1.2.1';
import { hasHeroFlag } from '../core/202-unit.js';
import { subscribeSignal } from '../infra/101-event-bus.js';
import { registerEnergyUlt } from './373-energy-ult.js';
import { getMechanicField } from '../core/201-config-5v5.js';
import { eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, MECHANIC_EFFECT_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { selfOrFindAlive } from './305-elite-helpers.js';
import { setAllDamageLeechHook } from '../core/217-effect-handlers.js';
import { applyStatChange, emitHpChange, previewHeal, addMod, refreshMaxHp, recordHpAudit, getStat, recordCombatStat } from '../core/214-battle-shared.js';
import { registerDodgeEffectHandler } from '../core/208-registry-elite.js';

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
export function createWeiYixiaoComponent() {
    return {
        name: '韦一笑',
        register(eventBus, A, B, log, self) {
            // 多实例化（老板拍板「完全真技能」）：组件认 self=本实例单位；self 阵亡回退全场 find
            const wei = selfOrFindAlive(self, A, u => !!hasHeroFlag(u, 'isWei'));
            if (!wei) return;
            wei.state._neverMiss = true;
            // 行动过仍可闪避 + 不参与飞行跳前排选敌：由组件声明，core 不再认 isWei
            Object.assign(wei.state, { _canAlwaysDodge: true });

            // 韦一笑吸星：判定后推 WEI_HEAL 声明（纯函数）
            function submitWeiLeechDeclaration(data) {
                const { unit, target, reboundDmg, declarations } = data;
                if (!hasHeroFlag(target, 'isWei') || !target.alive) return;
                if (target.uid !== wei.uid) return;   // 多实例守卫：各实例只响应自己的单位，防双韦一笑吸血声明翻倍
                // 吸血率真值唯一来源：韦一笑 mechanics 的 leech 原语（与命中吸血同源），不再另存 skills.params 副本
                const leechMin = getMechanicField('韦一笑', MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, 'minRatio');
                const leechMax = getMechanicField('韦一笑', MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, 'maxRatio');
                if (typeof leechMin !== 'number' || typeof leechMax !== 'number') {
                    throw new Error('缺机制参数: 韦一笑.mechanics.leech.minRatio/maxRatio');
                }
                const lostPct = (target.maxHp - target.hp) / target.maxHp;
                const leechRate = leechMin + (leechMax - leechMin) * lostPct;
                const rawHeal = Math.max(1, Math.floor(reboundDmg * leechRate));
                // 与命中吸血同口径（core/216 L265）：上限增量只吃减疗、不夹当前血量缺口，
                //   否则满血/带见死不救时会把增量算成 0（2026-12-03 老板报「吸血+0、上限不涨」）。
                const heal = previewHeal(target, rawHeal, true);
                const wasFullHp = (target.hp >= target.maxHp);
                const oldMaxHp = target.maxHp;
                const newMaxHp = target.maxHp + heal;
                declarations.push({
                    type: EFFECT_TYPES.WEI_HEAL,
                    data: { heal, newMaxHp, oldMaxHp, wasFullHp }
                });
            }
            subscribeSignal(eventBus, SIGNAL_TYPES.ON_DODGE, L.AFTER_DAMAGE_APPLIED.LEECH, (data) => {
                submitWeiLeechDeclaration(data);
            });

            // A 型「全伤害吸血」（2026-11-29 封版）：溅射 / DOT / 反伤 不走 AFTER_DAMAGE_APPLIED，
            //   由 core/217 钩子回调到这里补结算；比例沿用命中吸血（min%→max% 按韦一笑已损线性）。
            //   标记挂在单位对象上（不进 state、不登记 218），只是可读性标识。
            wei._leechMode = 'all';
            setAllDamageLeechHook(({ source, dmg }) => {
                if (!source || source.uid !== wei.uid || !wei.alive) return;   // 多实例守卫：只认本实例
                const lMin = getMechanicField('韦一笑', MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, 'minRatio');
                const lMax = getMechanicField('韦一笑', MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, 'maxRatio');
                if (typeof lMin !== 'number' || typeof lMax !== 'number') return;
                const lostPct = (wei.maxHp - wei.hp) / wei.maxHp;
                const heal = Math.max(1, Math.floor(dmg * (lMin + (lMax - lMin) * lostPct)));
                const before = wei.hp;
                applyStatChange(wei, 'hp', heal, null, '吸星');
                if (wei.hp > before) emitHpChange(wei);
            });
        }
    };
}

// 能量奥义·青翼幻影（2026-12-25 V2.0.0 自 modules/373 迁回本模块，经 registerEnergyUlt 自注册）
registerEnergyUlt({
    key: 'wei', name: '奥义·青翼幻影', priority: 10,
    match: (u) => !!(u && hasHeroFlag(u, 'isWei')),
    cast: (unit, ctx, api) => {
        const p = api.EU().wei;
        const cur = unit.state._energyDodge || 0;
        unit.state._energyDodge = Math.min(p.dodgeCap, cur + p.dodge);
        api.emitHpChange(unit);
        api.announce(`💨 自身闪避永久 +${Math.round(p.dodge * 100)}%（当前闪避加成 +${(unit.state._energyDodge * 100).toFixed(0)}%）`);
        return true;
    }
});

// 小昭·姊
