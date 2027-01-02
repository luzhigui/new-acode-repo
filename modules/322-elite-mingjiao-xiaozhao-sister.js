import { getStateBaseAtk, getStateBaseDef } from '../core/218-state-keys.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerAbilityCard } from '../core/247-ability-context.js';
// modules/322-elite-mingjiao-xiaozhao-sister.js — 明教精英「小昭·姊」：组件工厂（蝶变/蝴蝶附身全套）
// 预估字节数：约 22 KB（22444 字节）
// V1.1.6 | 2026-12-30 P0 核心去角色化：首友方回合补挂需求改由 219 钩子声明，相位标志改通用名 _firstAllyTurnFired
// V1.1.5 | 2026-12-30 第十三批：角色私旗/关系账本迁入 core/248 效果实例
// V1.1.4 | 2026-12-29 蝶变飞回 fact 补 sisterMaxHp，供体检按事件时点核对飞回血量公式（不再误用终局面板）
export const VER = 'modules/322-elite-mingjiao-xiaozhao-sister.js V1.1.8';
// V1.1.8 | 2027-01-02 第十九批：_flyMode 迁入 flightState 效果实例，HP_CHANGE 改广播 _effects（代替已退役 _flyMode/_butterflyHost 载荷）
// V1.1.7 | 2027-01-02 第十八批：_butterflyHost 迁入效果实例 butterflyHost.hostUid，并向 219 注册附身宿主提供者
import { hasHeroFlag } from '../core/202-unit.js';
import { subscribeSignal } from '../infra/101-event-bus.js';
import { createUnitFsm } from '../core/202-unit.js';

import { registerEnergyUlt } from './373-energy-ult.js';
import { isHorseUnit } from '../core/232-unit-kind.js';

import { getBenefitTargets } from '../core/203-battle-utils.js';
import { emitEvent, applyStatChange, refreshMaxHp, getBattleRng, addMod, removeModsByGroup, getStat, recordHpAudit, previewHeal } from '../core/214-battle-shared.js';
import { eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, SIGNAL_TYPES, STATE_CHANGE_TYPES, STATE_TRANSITION_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { registerFirstAllyTurnNeedHook, registerAttachmentHostProvider } from '../core/219-mechanic-registry.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { watchUnit, unwatchUnit } from '../core/220-unit-watch.js';
import { findAlive, requireSkillParams, emitHpChange, pushFact, setFlightState } from './305-elite-helpers.js';
import { isControlled, setActed } from '../core/218-state-keys.js';
import { calcQianKunReduce, submitXiaoZhaoQianKunDerivedDeclaration, submitClawQianKunDerived } from './378-xiaozhao-qiankun-derived.js';

// 宿主死亡观察：sister.uid -> token。宿主一死立刻触发飞回（不必等回合末的 BUTTERFLY_RETURN 声明）
const _hostWatchers = new Map();
// 附身宿主关系唯一读写口：落 core/248 效果实例 butterflyHost.hostUid（旧 state._butterflyHost 退役）
const _getButterflyHostUid = (u) => {
    const inst = getEffectInstance(u, 'butterflyHost');
    return (inst && inst.hostUid) || null;
};
const _setButterflyHost = (u, hostUid) => {
    if (!hostUid) {
        removeEffectInstance(u, 'butterflyHost');
        return null;
    }
    if (getEffectInstance(u, 'butterflyHost')) updateEffectInstance(u, 'butterflyHost', { hostUid });
    else addEffectInstance(u, 'butterflyHost', { owner: u.name, label: '蝶变附身', hostUid, rounds: 0 });
    return hostUid;
};
registerAttachmentHostProvider('xiaozhaoSisterButterflyHost', (u) => _getButterflyHostUid(u));
// 乾坤衍生减伤公式与两路声明已拆到 modules/378，本文件只保留组件装配与附身/飞回流程。

export function createXiaoZhaoSisterComponent() {
    return {
        name: '小昭·姊',
        _buildFsm(sister, A, log) {
            const comp = this;
            const states = {
                normal: {
                    onEnter() {},
                    onExit() {}
                },
                attaching: {
                    onEnter(data) {
                        comp._executeAttach(sister, A, (data && data.log) ? data.log : log);
                    },
                    onExit() {}
                },
                attached: {
                    onEnter() {
                        setActed(sister, true);
                        Object.assign(sister.state, { _untargetable: true });
                    },
                    onExit() {}
                },
                returning: {
                    onEnter(data) {
                        comp._executeReturn(sister, A, (data && data.log) ? data.log : log);
                    },
                    onExit() {}
                }
            };
            const fsm = createUnitFsm(sister, states, 'normal', {
                normal: ['attaching', 'attached'],
                attaching: ['attached'],
                attached: ['returning'],
                returning: ['normal']
            });
            return fsm;
        },
        register(eventBus, A, B, log) {
            // 从 core/11 迁入：姊在场 → 友方默认飞行方向 left（幂等 ||=；
            //   原版只在 round===1 设、无人中途清空 _flyDirection，每轮重设等价）
            A._flyDirection = A._flyDirection || 'left';
            const sister = findAlive(A, u => !!hasHeroFlag(u, 'isXiaoZhaoSister'), u => !isControlled(u));
            if (!sister) return;
            const fsm = this._buildFsm(sister, A, log);
            sister._fsm = fsm;
            const comp = this;
            // 乾坤衍生：DMG_REDUCTION 走声明，hp/atk 直改并记账
            // V1.0.9 消融子开关三件套（老板拍板分化加攻/减伤/回血三子集）：noQianKunReduce / noQianKunHeal /
            //   noQianKunAtk 各关各的，noQianKun 总闸不变（全关）。子开关只跳过「生效」，
            //   掷骰照常消耗——随机数序列逐位一致，同种子配对消融臂才干净（残血光环两半同测同款纪律）
            // 乾坤衍生两路声明已拆到 modules/378（常规 + 白骨爪逐爪）
            subscribeSignal(eventBus, SIGNAL_TYPES.BEFORE_DAMAGE_CALC, L.BEFORE_DAMAGE_CALC.WARRIOR_BREAK, (data) => {
                submitXiaoZhaoQianKunDerivedDeclaration(A, data);
            });
            // 白骨爪连锁逐爪的乾坤衍生（core/217 CLAW_CHAIN 每爪【扣血前】广播，本处写回 payload.reduce 由它落地减伤）：
            //   减伤与治疗/加攻都比照常规路径（BEFORE_DAMAGE_CALC）同式；斩杀那一刀 payload.noReduce 照杀不减，只给治疗+加攻。
            //   门槛与常规乾坤衍生一致（姊在场存活未眩晕、张无忌不在场、被爪者是友方）；
            //   受益池继续走 getBenefitTargets。条目随 payload 回传，由 core/209 落攻击组 entries。
            subscribeSignal(eventBus, SIGNAL_TYPES.CLAW_HIT_APPLIED, L.CLAW_HIT_APPLIED.XIAOZHAO_QIAN_KUN, (data) => {
                submitClawQianKunDerived(A, data);
            });
            // 蝶变附身中跳过行动
            function submitButterflySkipDeclaration(data) {
                if (!hasHeroFlag(data.unit, 'isXiaoZhaoSister') || !data.unit.alive) return;
                if (fsm.is('attached')) {
                    data.declaration.skip = true;
                }
            }
            // 蝶变回归：回合结束飞回
            function submitButterflyReturnDeclaration(data) {
                const sis = findAlive(A, u => !!hasHeroFlag(u, 'isXiaoZhaoSister'), u => _getButterflyHostUid(u));
                if (!sis || !fsm.is('attached')) return;
                if (!data.declarations) data.declarations = [];
                data.declarations.push({ type: STATE_TRANSITION_TYPES.BUTTERFLY_RETURN, sister: sis, A, log: data.log });
            }
            subscribeSignal(eventBus, SIGNAL_TYPES.BEFORE_ACTION_SELECT, L.BEFORE_ACTION.BUTTERFLY_SKIP, (data) => {
                submitButterflySkipDeclaration(data);
            });
            subscribeSignal(eventBus, SIGNAL_TYPES.ON_ROUND_END, L.ROUND_END.BUTTERFLY_RETURN, (data) => {
                submitButterflyReturnDeclaration(data);
            });
        },
        _executeAttach(sister, A, log) {
            const comp = this;
            if (_getButterflyHostUid(sister)) return null;
            const flyDirection = A._flyDirection || 'left';
            // 扫描顺序从「她当前所在位置」向外展开，不能写死 [3,2,1,…]/[5,6,7,…]——
            //   原表按 4 号位邻居硬编码，她被击退到 9 号位后仍从 3/5 起扫，就出现「人在 9 号位按 4 号位飞」。
            //   左飞 = pos 递减方向、右飞 = pos 递增方向，9 格环形（pos 从 1 到 9 循环）。
            const order = [];
            const startPos = (typeof sister.pos === 'number' && sister.pos >= 1 && sister.pos <= 9) ? sister.pos : 4;
            for (let i = 1; i < 9; i++) {
                const step = flyDirection === 'left' ? -i : i;
                const p = ((startPos - 1 + step + 18) % 9) + 1;
                if (p !== startPos) order.push(p);
            }
            let host = null;
            // 宿主门槛（2026-11-15 老板拍板）：M<25 的不考虑——众志招募兵（m15/20）这类不配当宿主，
            //   姐姐只附身正牌队员；附近全是低 M 时走「蝶变无宿主」既有分支
            for (const p of order) { const u = A.find(a => a.pos === p && a.alive && !isHorseUnit(a) && a.uid !== sister.uid && (a.m || 0) >= 25); if (u) { host = u; break; } }
            if (!host) {
                applyStatChange(sister, 'hp', -sister.hp, null, '蝶变无宿主', false);
                log.push({ factType: FACT_TYPES.BUTTERFLY_NO_HOST, data: { unitName: sister.name, sisterUid: sister.uid } });
                return null;
            }
            // 转移比例走内容表（1 = 100%）：向右飞只转攻、向左飞只转防、血量永远转
            const bp = requireSkillParams('小昭', 'butterflyAttach');
            const atkRatio = flyDirection === 'left' ? 0 : bp.atkRatioRight;
            const defRatio = flyDirection === 'left' ? bp.defRatioLeft : 0;
            const hpRatio = bp.hpRatio;
            // 与吸星同口径：引擎一律实数，0.5 比例配奇数面板不再丢 0.5；面板显示仍走显示层取整。
            const atkTransfer = getStateBaseAtk(sister) * atkRatio;
            const defTransfer = getStateBaseDef(sister) * defRatio;
            const hpTransfer = sister.hp * hpRatio;
            addMod(host, 'atk', { source: '蝶变附身', value: atkTransfer, ttl: 'attached', group: 'butterfly', op: 'add' , kind: 'mechanic' });
            addMod(host, 'def', { source: '蝶变附身', value: defTransfer, ttl: 'attached', group: 'butterfly', op: 'add' , kind: 'mechanic' });
            addMod(host, 'maxHp', { source: '蝶变附身', value: hpTransfer, ttl: 'attached', group: 'butterfly', op: 'add' , kind: 'mechanic' });
            refreshMaxHp(host, sister, '蝶变附身血上限');
            emitEvent(host, UNIT_EVENT_TYPES.HP_CHANGE, { hp:host.hp, maxHp:host.maxHp, alive:host.alive, atk:getStat(host, 'atk'), def:getStat(host, 'def'), _phantomTarget:sister.uid });
            
            // 附身只对主宿主生效（文档口径：转移给宿主一个人，不设第二个受益者）
            const aliveAllies = A.filter(a => a.alive && !isHorseUnit(a) && a.uid !== sister.uid);
            const totalHp = aliveAllies.reduce((sum,a) => sum + a.hp, 0); const totalMaxHp = aliveAllies.reduce((sum,a) => sum + a.maxHp, 0);
            if (totalMaxHp > 0) {
                const newHp = sister.maxHp * (totalHp/totalMaxHp);
                const delta = newHp - sister.hp;
                applyStatChange(sister, 'hp', delta, null, '蝶变附身血量', false, false);
            }
            // 必须同时写 flightState 效果实例，renderGrid 只读 219 空中形态提供者，
            //   否则原地格子不消失，仍显示完整单位（和飞撞残留蓝色格子同根因）。
            _setButterflyHost(sister, host.uid);
            setFlightState(sister, { mode: 'butterfly' });
            sister._fsm.transition('attached');
            emitEvent(sister, UNIT_EVENT_TYPES.HP_CHANGE, { hp:sister.hp, maxHp:sister.maxHp, alive:sister.alive, atk:sister.atk, def:sister.def, _effects: sister.state._effects });
            log.push({
                factType: FACT_TYPES.BUTTERFLY_ATTACH,
                data: {
                    sisterName: sister.name,
                    sisterUid: sister.uid,
                    hostName: host.name,
                    hostUid: host.uid,
                    flyDirection,
                    atkTransfer,
                    defTransfer,
                    hpTransfer
                }
            });
            emitStateChange(sister, STATE_CHANGE_TYPES.ATTACHED, { hostUid: host.uid }, log);
            // 宿主死亡 → 立刻飞回她当前所在的格子（不等回合末声明），并把 core/210 的
            //   「首个友方回合已触发附身」标记复位：下一位队友出手前，主循环会再跑一次
            //   onFirstAllyTurn，按原有左右取序重新挑宿主（规则不新增）。
            const prevToken = _hostWatchers.get(sister.uid);
            if (prevToken) unwatchUnit(prevToken);
            _hostWatchers.set(sister.uid, watchUnit(host, () => !host.alive, (dead, trigger) => {
                if (!dead || !sister.alive) return;
                comp.executeReturn(sister, A, (trigger && trigger.log) ? trigger.log : log);
                A._firstAllyTurnFired = false;
            }));
            return sister;
        },
        _executeReturn(sister, A, log) {
            // 正常飞回/宿主死亡飞回都走这里：注销宿主观察，避免重复触发
            const token = _hostWatchers.get(sister.uid);
            if (token) { unwatchUnit(token); _hostWatchers.delete(sister.uid); }
            if (!sister.alive || !_getButterflyHostUid(sister)) return;
            // 先存档宿主 uid：下面死主分支会清空 _butterflyHost，清完再读就恒为 null（旧 bug）
            const hostUidBeforeClear = _getButterflyHostUid(sister);
            // 宿主记录分两档：hostRec 含已阵亡（清词条要用），host 仅存活（走正常飞回分支）。
            //   旧版一步 find(... && u.alive) 拿到 undefined，死亡分支就彻底拿不到宿主对象，词条无从清理。
            const hostRec = A.find(u => u.uid === hostUidBeforeClear) || null;
            const host = (hostRec && hostRec.alive) ? hostRec : null;
            if (!host) {
                // 关窗必清宿主蝶变词条（与下方 host-alive 分支同口径）：旧版死亡分支只清 _butterflyHost，
                //   宿主的 atk/def/maxHp 三件蝶变词条永久留在账本上——被圣火不熄复活后白吃攻/防/血上限；
                //   残留 maxHp 还会抬高下面「全队 maxHp 分母」，让姐姐飞回血量偏低（156 场 26 具宿主实证）。
                //   ★ 必须在算分母之前清，否则这一场飞回血量仍然算错。
                if (hostRec) {
                    removeModsByGroup(hostRec, 'butterfly');
                    refreshMaxHp(hostRec, sister, '蝶变飞回血上限');
                }
                const allAllies = A.filter(a => !isHorseUnit(a) && a.uid !== sister.uid);
                const totalHp = allAllies.reduce((sum, a) => sum + (a.alive ? a.hp : 0), 0);
                const totalMaxHp = allAllies.reduce((sum, a) => sum + a.maxHp, 0);
                if (totalMaxHp > 0) {
                    const newHp = Math.floor(sister.maxHp * (totalHp / totalMaxHp));
                    const delta = newHp - sister.hp;
                    applyStatChange(sister, 'hp', delta, null, '蝶变飞回血量', false, false);
                } else {
                    applyStatChange(sister, 'hp', -sister.hp, null, '蝶变飞回无队友', false);
                }
                Object.assign(sister.state, { _untargetable: false });
                setFlightState(sister, { mode: null });
                _setButterflyHost(sister, null);
                sister._fsm.transition('normal');
                emitStateChange(sister, STATE_CHANGE_TYPES.RETURNED, { hostDead: true, hostUid: hostUidBeforeClear }, log);
                // 附身窗口关闭载荷（体检总框架 D3）：带上宿主 uid，渲染器据此打 windowClosed 标记
                //   用进函数时存档的 hostUidBeforeClear，不能读已被清空的 state._butterflyHost
                log.push({ factType: FACT_TYPES.BUTTERFLY_HOST_DEAD, data: { sisterName: sister.name, sisterUid: sister.uid, hostUid: hostUidBeforeClear } });
                // 让格子当帧退出蝶形态（与下面正常飞回同款），宿主一死就立刻看到人回来，不等步末 sync
                emitEvent(sister, UNIT_EVENT_TYPES.HP_CHANGE, {
                    hp: sister.hp, maxHp: sister.maxHp, alive: sister.alive,
                    atk: sister.atk, def: sister.def, _effects: sister.state._effects
                });
                return;
            }
            const allAllies = A.filter(a => !isHorseUnit(a) && a.uid !== sister.uid);
            const totalHp = allAllies.reduce((sum, a) => sum + (a.alive ? a.hp : 0), 0);
            const totalMaxHp = allAllies.reduce((sum, a) => sum + a.maxHp, 0);
            if (totalMaxHp > 0) {
                const newHp = Math.floor(sister.maxHp * (totalHp / totalMaxHp));
                const delta = newHp - sister.hp;
                applyStatChange(sister, 'hp', delta, null, '蝶变飞回血量', false, false);
            } else {
                applyStatChange(sister, 'hp', -sister.hp, null, '蝶变飞回无队友', false);
            }
            if (host && host.alive) {
                removeModsByGroup(host, 'butterfly');
                refreshMaxHp(host, sister, '蝶变飞回血上限');
                emitEvent(host, UNIT_EVENT_TYPES.HP_CHANGE, {
                    hp: host.hp, maxHp: host.maxHp, alive: host.alive,
                    atk: host.atk, def: host.def
                });
            }
            // 补清 _untargetable（对齐下方"宿主已死"路径）：此前宿主存活飞回漏清，
            //   姐姐整场不可被选 → 敌方越过的假前排同列队友，也是体检139"姐姐零承伤"的真根因
            Object.assign(sister.state, { _untargetable: false });
            setFlightState(sister, { mode: null });
            _setButterflyHost(sister, null);
            if (!A.find(a => a.uid === sister.uid)) {
                A.push(sister);
            }
            sister._fsm.transition('normal');
            emitEvent(sister, UNIT_EVENT_TYPES.HP_CHANGE, {
                hp: sister.hp, maxHp: sister.maxHp, alive: sister.alive,
                atk: sister.atk, def: sister.def, _effects: sister.state._effects
            });
            pushFact(log, FACT_TYPES.BUTTERFLY_RETURN, {
                    sisterName: sister.name,
                    sisterUid: sister.uid,
                    hostName: host ? host.name : '宿主',
                    hostUid: host ? host.uid : null,
                    sisterAtk: sister.atk,
                    sisterDef: sister.def,
                    sisterHp: sister.hp,
                    sisterMaxHp: sister.maxHp
                });
            emitStateChange(sister, STATE_CHANGE_TYPES.RETURNED, { hostUid: host ? host.uid : null }, log);
        },
        executeAttach(A, log) {
            let sister = findAlive(A, u => !!hasHeroFlag(u, 'isXiaoZhaoSister'), u => u.pos === 4 && !isControlled(u));
            if (!sister) sister = findAlive(A, u => !!hasHeroFlag(u, 'isXiaoZhaoSister'), u => !isControlled(u));
            if (!sister || _getButterflyHostUid(sister)) return null;
            const fsm = sister._fsm;
            if (fsm && fsm.is('normal') && !globalThis.MING_ABLATION?.noAttach) {
                if (!getEffectInstance(sister, 'butterflyEverAttached')) addEffectInstance(sister, 'butterflyEverAttached', { owner: sister.name, label: '曾附身', rounds: 0 });   // 附过身的姊不再被 core/210 的补挂相位重复拉去附身
                fsm.transition('attaching', { log });   // 831 消融实验室：附身关闭则保持地面形态
            }
            return sister;
        },
        executeReturn(sister, A, log) {
            if (!sister.alive || !_getButterflyHostUid(sister)) return;
            const fsm = sister._fsm;
            if (fsm && fsm.is('attached')) fsm.transition('returning', { log });
        },
        // 从 core/11 迁入的相位钩子（原蝶附身触发内联版）：
        //   首个友方回合开始时找可附身的姊（未眩晕、未附身）触发附身；
        //   返回 true = 插播了演出（主循环 yield 一步）——与原版「预检通过即 yield」口径一致
        onFirstAllyTurn(A, B, log) {
            const sisterForAttach = findAlive(A, u => !!hasHeroFlag(u, 'isXiaoZhaoSister'), u => !isControlled(u) && !_getButterflyHostUid(u));
            if (!sisterForAttach) return false;
            // 只有真能起附身（fsm=normal 且未关附身）才 yield；否则 core/210 的补挂相位会每回合空转一步
            const fsm = sisterForAttach._fsm;
            if (!fsm || !fsm.is('normal') || globalThis.MING_ABLATION?.noAttach) return false;
            this.executeAttach(A, log);
            return true;
        },
    };
}

// 小昭·妹 — 飞天三档 + 蜘蛛卵
// 三档判定·落点判据：只看本次伤害落点 hpAfter 掉进哪一档，未消费的最高档优先补——
//   被毒/反伤蹭过血线不算触发（它们不走 BEFORE_DAMAGE_APPLY），机会自动顺延到下一次正规攻击。
//   三档 = 70% / 40% / 致死；致死档两种花法：正常攻击致死 → 飞天免死，毒/反伤致死 → 蜘蛛卵。

// 能量奥义·蝶附·双飞（2026-12-25 V2.0.0 自 modules/373 迁回本模块，经 registerEnergyUlt 自注册）
//   只在附身中释放 —— 宿主立刻获得一次额外行动；未附身时放不出来（保持满能等下次）
registerEnergyUlt({
    key: 'sis', name: '奥义·蝶附·双飞', priority: 10,
    match: (u) => !!(u && hasHeroFlag(u, 'isXiaoZhaoSister')),
    cast: (unit, ctx, api) => {
        const hostUid = _getButterflyHostUid(unit);
        if (!hostUid) return false;
        const host = api.findUnit(hostUid);
        if (!host) return false;
        const eaInst = getEffectInstance(host, 'extraAction');
        if (eaInst) updateEffectInstance(host, 'extraAction', { charges: (eaInst.charges || 0) + 1 });
        else addEffectInstance(host, 'extraAction', { owner: unit.name, label: '蝶附·双飞', rounds: 0, charges: 1 });
        api.announce(`🦋 宿主 ${host.name} 立刻获得一次额外行动`);
        return true;
    }
});

registerFirstAllyTurnNeedHook('xiaozhaoSisterPendingAttach', (A) => A.some(u => u && u.alive && u.role === ROLE_TYPES.BUTTERFLY
    && !_getButterflyHostUid(u) && !getEffectInstance(u, 'butterflyEverAttached')));
