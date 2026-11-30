// modules/346-elite-sixsects-kongxing.js — 空性·少林龙爪手
// 定位：M100 六大派普通兵（战士）。命中后 40% 概率擒拿，眩晕目标本回合不可行动。
//   同一目标每 2 回合最多被擒一次（_clawCd，BATTLE 级，本模块回合开始自行递减）。
//   不复用 _dianXueCd：那个只由「场上存在杨逍」时才递减（modules/327 isPrimary），
//   空性单独出场时没人递减它，冷却会永远不清 —— 故用独立字段。
// V1.0.0 | 2026-11-30 首次实装（空性从 M104 空壳改为 M100 战士，带少林龙爪手）
export const VER = 'modules/346-elite-sixsects-kongxing.js V1.0.0';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, CAMP_TYPES, STATE_CHANGE_TYPES } from '../infra/106-battle-enums.js';
import { getBattleRng } from '../core/214-battle-shared.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { isCCImmune } from '../core/218-state-keys.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';

const CLAW_PROB = 0.40;   // 命中后擒拿概率
const CLAW_CD = 2;        // 同一目标最短间隔（回合）

export const kongXingClawHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;

        // 冷却递减：全场 _clawCd 每回合 -1；只由「场上第一个存活空性」挂一次（防多实例双递减）
        const sameKong = [...(A || []), ...(B || [])]
            .filter(o => o && o.alive && o.name === decl.name)
            .sort((a, b) => (a.pos - b.pos) || (a.uid < b.uid ? -1 : 1));
        const isPrimary = sameKong.length > 0 && sameKong[0].uid === self.uid;
        if (isPrimary) {
            registerSettlementHook({
                when: SIGNAL_TYPES.ON_ROUND_START,
                priority: 21,
                handler: (data) => {
                    for (const u of [...(data.A || []), ...(data.B || [])]) {
                        if (u && u.state && u.state._clawCd > 0) u.state._clawCd -= 1;
                    }
                }
            });
        }

        registerSettlementHook({
            when: SIGNAL_TYPES.AFTER_DAMAGE_APPLIED,
            priority: L.AFTER_DAMAGE_APPLIED.DIAN_XUE - 1,
            handler: (data) => {
                if (!self.alive) return;
                if (!data || data.unit !== self) return;               // 空性自己命中才触发
                const target = data.target;
                if (!target || !target.alive || !data.dmg || data.dmg <= 0) return;
                if (target.camp === self.camp) return;                  // 只擒敌方
                if (target.state._clawCd > 0) return;                   // 冷却中
                if (isCCImmune(target)) return;                         // 霸体免疫控制
                if (getBattleRng().next() >= CLAW_PROB) return;

                target.state._stunned = true;
                target.state._clawCd = CLAW_CD;
                emitStateChange(target, STATE_CHANGE_TYPES.STUNNED, {}, data.log);
                if (data.log) {
                    pushSkillAnnounce(data.log, self, '少林龙爪手',
                        `🐉 ${self.name} 龙爪手擒拿：${target.name} 本回合无法行动`,
                        { floatText: '🐉', floatUid: target.uid });
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.KONG_XING_CLAW, kongXingClawHandler);
