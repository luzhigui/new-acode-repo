// modules/321-elite-mingjiao-weiyixiao.js — 明教精英「韦一笑」：组件工厂（青翼蝠王·吸血/轻功）
// V1.1.2 | 2026-12-03 闪避反击吸血上限增量改走 previewHeal(rawOnly=true)，与命中吸血同口径（不夹血量缺口）
export const VER = 'modules/321-elite-mingjiao-weiyixiao.js V1.1.2';
import { getMechanicField } from '../core/201-config-5v5-test.js';
import { eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, MECHANIC_EFFECT_TYPES } from '../infra/106-battle-enums.js';
import { selfOrFindAlive } from './305-elite-helpers.js';
import { setAllDamageLeechHook } from '../core/217-effect-handlers.js';
import { applyStatChange, emitHpChange, previewHeal } from '../core/214-battle-shared.js';
export function createWeiYixiaoComponent() {
    return {
        name: '韦一笑',
        register(eventBus, A, B, log, self) {
            // 多实例化（老板拍板「完全真技能」）：组件认 self=本实例单位；self 阵亡回退全场 find
            const wei = selfOrFindAlive(self, A, 'isWei');
            if (!wei) return;
            wei.state._neverMiss = true;
            // 行动过仍可闪避 + 不参与飞行跳前排选敌：由组件声明，core 不再认 isWei
            Object.assign(wei.state, { _canAlwaysDodge: true });

            // 韦一笑吸星：判定后推 WEI_HEAL 声明（纯函数）
            function submitWeiLeechDeclaration(data) {
                const { unit, target, reboundDmg, declarations } = data;
                if (!target.isWei || !target.alive) return;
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
            eventBus.on(SIGNAL_TYPES.ON_DODGE, L.AFTER_DAMAGE_APPLIED.LEECH, (data) => {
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

// 小昭·姊
