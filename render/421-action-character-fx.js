// render/421-action-character-fx.js — 舞台出手演出的角色专属分支（苦练 / 灭绝师太 / 胖远桥 / 雄狮），从 render/420 拆出
// 预估字节数：约 2.4 KB（2464 字节）
// V1.0.0 | 2026-12-24 从 render/420-actions-defs.js 的 ATTACK/DODGE/MISS 分支抽离
export const VER = 'render/421-action-character-fx.js V1.0.0';
import { isHorseUnit } from '../core/232-unit-kind.js';

import { clock } from '../infra/103-clock.js';
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { getSkillParams } from '../core/201-config-5v5-test.js';

// 苦练蓄力：宋青书每回合出手（命中/闪避/打空都算）先蓄力 1200ms
export async function playKuLianAttackFx(c, attacker) {
    if (!c || !c.store || !attacker) return;
    const team = c.store.getState().units.filter(u => u.camp === attacker.camp);
    eventBus.emit(FX_SIGNALS.KULIAN, { unit: attacker, team });
    await clock.wait(1200);
}

// 灭绝师太出手计数 + 胖远桥嘲讽/年轻气盛：锚在真正出手帧
export function playMiejuePangFx(c, action, attacker) {
    if (attacker && action.miejueCountText) {
        eventBus.emit(FX_SIGNALS.MIEJUE_COUNT, { unit: attacker, text: action.miejueCountText });
    }
    if (attacker && action.pangTaunt && !GlobalStore.get('fastForwardActive')) {
        const foes = (c.store ? c.store.getState().units : [])
            .filter(u => u.camp !== attacker.camp && u.alive && !isHorseUnit(u));
        eventBus.emit(FX_SIGNALS.PANG_TAUNT, { unit: attacker, foes });
    }
    if (attacker && action.pangClumsy && !GlobalStore.get('fastForwardActive')) {
        eventBus.emit(FX_SIGNALS.PANG_CLUMSY, { unit: attacker });
    }
}

// 雄狮振奋：命中后狮吼 + 全体「+N 攻」错帧飘字
export function playLionInspireFx(c, action, attacker) {
    if (!attacker || !attacker.isLionMale || !(action.dmg > 0) || GlobalStore.get('fastForwardActive')) return;
    const team = (c.store ? c.store.getState().units : []).filter(u => u.camp === attacker.camp && u.alive);
    eventBus.emit(FX_SIGNALS.LION_ROAR, { unit: attacker, team });
    const gain = getSkillParams('金毛狮王谢逊', 'lionInspire')?.atkPerHit ?? 0;
    if (gain > 0) {
        team.forEach((m, i) => clock.wait(i * 90).then(() => eventBus.emit(FX_SIGNALS.ATK_BUFF_FLOAT, { unit: m, gain })));
    }
}
