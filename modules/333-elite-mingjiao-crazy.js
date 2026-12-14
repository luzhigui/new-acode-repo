// modules/333-elite-mingjiao-crazy.js — 周颠·癫（普通兵机制）
// 规则：初始携带「癫」，攻击随机不分敌友，命中后传给被打者；
// 死亡时传给攻击者，找不到给周颠，周颠死了随机传。
// 带「癫」时：必中，且无视目标闪避（从而不会触发闪避反击）。
// V1.1.4 | 2026-11-19 grant/revoke 导出给 311：张三丰持癫乱回后传染走同一出口
// V1.1.5 | 2026-11-22 传染拦截免疫控制者（寒离飒等）：isCCImmune 挡住，癫留在本人身上并播报（V1.2.2 已撤销）
// V1.2.0 | 2026-11-22 多来源「癫」共存：state._crazySources 记来源（周颠 / 偷·空智…），各自独立存在，
//             日志与格子图标可区分；传染互斥——目标已带任意癫则不覆盖，癫留在攻击者身上
// V1.2.1 | 2026-11-25 老板口径：癫照样能传染，但「免疫控制 / 自带选敌机制」的单位行为不受癫覆盖——
//   寒离飒（_ctrlImmune）按自身机制选敌、杨逍（_ownTargetRule）走鹰眼分层、韦一笑/宋青书靠 216 先定目标；
//   癫选敌 priority 1→20，排在 216 的 lowestHp/highestHpPct 之后，且不覆盖已定 targetResult。
// V1.2.2 | 2026-11-25 传染不再排除免疫控制者（撤 V1.1.5 的 isCCImmune 拦截）：谁都会被传染，只是免疫/自选机制者行为不受影响。
// V1.3.0 | 2026-11-25 老板新增：任何带「癫」的单位出手后，在场的周颠随机 +1 攻 / +1 防（永久累加，无上限）。
// V1.3.2 | 2026-12-06 修「不分敌友」开场白丢失：core/212 的 BEFORE_SELECT_TARGET 载荷补 log，本文件 L153
//   的 data.log 判断恢复生效（12-01 起该信号不带 log ⇒ 开场白整条不播）。
// V1.3.3 | 2026-12-14 癫变动补广播：grant/revoke 出口各补一次 emitHpChange 带 _crazySources，
//   修「同一步内传染后立刻打队友，格子上还看不到 🤪」（store 只在步末整份同步）
export const VER = 'modules/333-elite-mingjiao-crazy.js V1.3.3';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, FACT_TYPES } from '../infra/106-battle-enums.js';
import { getBattleRng, addMod } from '../core/214-battle-shared.js';
import { canBeTargeted } from '../core/203-battle-utils.js';
import { buildTargetCandidates } from '../core/207-target-strategies.js';
import { pushSkillAnnounce, emitHpChange } from './305-elite-helpers.js';
import { isCCImmune } from '../core/218-state-keys.js';

// 多来源「癫」：state._crazySources = { [来源键]: 显示名 }，如 { 周颠: '周颠' } / { 空智: '偷·空智' }。
//   来源键=首个持有者名字（稳定去重），显示名给战报/格子看。_isCrazy/_neverMiss/_ignoreDodge 由「来源表非空」派生，
//   现有读点（core/210 遮挡豁免、core/203 必中、render/403 图标、modules/311/312）零改动照用。
function crazySources(unit) {
    const s = unit && unit.state && unit.state._crazySources;
    return (s && typeof s === 'object') ? s : null;
}
function syncCrazyFlags(unit) {
    const has = !!crazySources(unit);
    unit.state._isCrazy = has;
    unit.state._neverMiss = has;
    unit.state._ignoreDodge = has;
}
// 供 311/日志读：当前身上所有癫的来源显示名（0 个=没癫）
export function crazyLabels(unit) {
    const s = crazySources(unit);
    return s ? Object.values(s) : [];
}
// 加一份来源（同来源幂等）。unit.state 每次整对象换新——OBJECT 字段 clone 是浅拷贝，就地改会漏到 UI 镜像。
export function grantCrazy(unit, sourceKey, label) {
    if (!unit || !unit.alive) return;
    const key = sourceKey || unit.name;
    unit.state._crazySources = { ...(crazySources(unit) || {}), [key]: label || key };
    syncCrazyFlags(unit);
    // 当帧刷格子 🤪：store 只在步末整份同步，同一步内传染后立刻打队友会看不到来源
    emitHpChange(unit, { _crazySources: unit.state._crazySources });
}
// 撤一份来源（不传 sourceKey = 全撤）
export function revokeCrazy(unit, sourceKey) {
    if (!unit) return;
    const cur = crazySources(unit);
    if (!cur || !sourceKey) {
        unit.state._crazySources = null;
        syncCrazyFlags(unit);
        emitHpChange(unit, { _crazySources: null });
        return;
    }
    const next = { ...cur };
    delete next[sourceKey];
    unit.state._crazySources = Object.keys(next).length > 0 ? next : null;
    syncCrazyFlags(unit);
    emitHpChange(unit, { _crazySources: unit.state._crazySources });
}
// 传染出口：目标已带任意癫 → 不覆盖（互斥），返回 false；否则把自己的全部来源整体搬过去。
export function moveCrazy(from, to) {
    if (!from || !to || !to.alive || to.uid === from.uid) return false;
    const src = crazySources(from);
    if (!src) return false;
    if (crazySources(to)) return false;   // 互斥：已有癫的人不再接收
    revokeCrazy(from);
    for (const [k, v] of Object.entries(src)) grantCrazy(to, k, v);
    return true;
}

function crazyAttackNote(unit, target) {
    const lbl = crazyLabels(unit).join('/');
    return `🤪 ${unit.name} 受到「癫${lbl ? '·' + lbl : ''}」的影响，不分敌友地向 ${target ? target.name : '?'} 发起攻击！`;
}

// 出手开场白必须落进本击自己的攻击组：core/209 先 log.push(group) 再发 AFTER_DAMAGE_APPLIED。
//   早期挂在 AFTER_SELECT_TARGET（组建成之前）会写进日志尾部 → 渲染成上一个攻击组的尾巴。
// 2026-11-23 老板定调：张无忌「我命由我」的手动拖选是玩家操作的技能机制，优先级高于癫——
//   手动指定目标时不播「不分敌友」这句（否则日志与实际行为不符），必中/无视闪避/传染照旧。
function isManualAimed(unit) {
    return !!(unit && unit.state && unit.state._manualTargetUid);
}
function pushCrazyOpening(data, unit) {
    if (isManualAimed(unit)) return;
    // 免疫控制 / 自带选敌机制的单位：行为不受癫覆盖，别播「不分敌友」（2026-11-25 老板）
    if (isCCImmune(unit) || (unit.state && unit.state._ownTargetRule)) return;
    const note = crazyAttackNote(unit, data.target);
    if (data.group && data.group.data && Array.isArray(data.group.data.entries)) {
        data.group.data.entries.unshift({ factType: FACT_TYPES.SKILL_ANNOUNCE, data: {
            unitName: unit.name, unitUid: unit.uid, camp: unit.camp,
            skillName: '癫', note, floatText: '🤪', floatUid: unit.uid
        } });
        return;
    }
    if (data.log) pushSkillAnnounce(data.log, unit, '癫', note, { floatText: '🤪', floatUid: unit.uid });
}

export const crazyHandler = {
    fields: {},
    install({ eventBus, A, B, decl }) {
        // 每个来源只发一份：周颠自带「癫」，空智偷学后另有自己的一份「癫」，两份可同时在场
        //   （decl.stolenBy 由 341 偷学时传入）——各自用来源表判重，互不占用
        const all = [...A, ...B];
        const sourceKey = decl.name;
        const sourceLabel = decl.stolenBy ? `偷·${decl.stolenBy}` : decl.name;
        const sourceExists = all.some(u => u.alive && crazySources(u) && crazySources(u)[sourceKey]);
        if (!sourceExists) {
            const holder = all.find(u => u.name === decl.name && u.alive);
            if (holder) {
                grantCrazy(holder, sourceKey, sourceLabel);
            }
        }

        // ① 选敌随机（不分敌友）
        const meta = MECHANIC_META[MECHANIC_TYPES.CRAZY];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            // 2026-11-25 老板口径：自带选敌机制凌驾于癫之上。priority 必须排在 core/216 的
            //   lowestHp/highestHpPct（PANG_TAUNT_FORCE-1≈17）之后，让韦一笑/宋青书先定目标。
            priority: meta.priority[0],
            handler: (data) => {
                if (!data.unit || !data.unit.alive || !data.unit.state._isCrazy) return;
                
                // 每次出手前确保必中和无视闪避（防止被额外攻击/连环机制重置）
                data.unit.state._neverMiss = true;
                data.unit.state._ignoreDodge = true;

                // 周颠本人豁免「不分敌友随机」（2026-11-13 老板拍板：他只是有 buff，不是真蠢）：
                //   癫在他身上只保留「传染」一条，攻击走正常选敌（打敌人），命中后仍把癫传出去。
                //   必中 / 无视闪避 / 无视遮挡（core/210 isCrazyHost）照常保留——这是癫给源头的真正面。
                //   传染后的持有者（被传染者）没有豁免，照样随机打。
                if (data.unit.name === decl.name) return;

                // 2026-11-25 老板口径：癫照样能传染，但「免疫控制 / 自带选敌机制」的单位不受癫覆盖——
                //   寒离飒（_ctrlImmune）照常按自己的机制选敌、杨逍（_ownTargetRule）走鹰眼分层；
                //   韦一笑/宋青书由下面的 targetResult 检测让 216 的 lowestHp/highestHpPct 先生效。
                if (isCCImmune(data.unit) || data.unit.state._ownTargetRule) return;
                if (data.declaration.targetResult) return;   // 自带选敌规则已定目标

                // V1.1.2：候选池统一走 core/207 出口，内部固定含 canBeTargeted + 全部引擎级过滤器，
                //   这里不再自己拼池、也不再显式跑过滤链（技能侧不记得「要过滤」也不会漏）。
                const rng = getBattleRng();
                const pool = buildTargetCandidates(data.unit, [data.allySide, data.enemySide], { rng });
                if (pool.length > 0) {
                    const picked = pool[rng.nextInt(0, pool.length - 1)];
                    data.declaration.targetResult = picked;
                    // 报幕提前到「选完目标、攻击组生成之前」：原来挂在 AFTER_DAMAGE_APPLIED，
                    //   额外攻击等场景拿不到 data.group，只能落到日志尾部 → 报幕排到攻击组后面
                    //   （2026-12-01 老板报：周颠先攻击、再单独一条「不分敌友」）
                    if (data.log) pushSkillAnnounce(data.log, data.unit, '癫', crazyAttackNote(data.unit, picked), { floatText: '🤪', floatUid: data.unit.uid });
                }
            }
        });

        // ② 攻击后：先落出手开场白（进本击攻击组），再处理传染
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1], // 最开始处理，免得死人
            handler: (data) => {
                const unit = data.unit;
                if (!unit || !unit.alive || !unit.state._isCrazy) return;
                // 开场白已在 BEFORE_SELECT_TARGET 选完目标时推送（见 ①），此处不再重复推
                // 2026-11-25 老板口径：任何带「癫」的单位出手（去打人）之后，在场的周颠随机 +1 攻 / +1 防，
                //   永久累加、无上限；周颠本人带癫出手同样算。
                const zhouDian = [...(A || []), ...(B || [])].find(o => o && o.name === decl.name && o.alive);
                if (zhouDian) {
                    const stat = getBattleRng().next() < 0.5 ? 'atk' : 'def';
                    addMod(zhouDian, stat, { source: '癫·周颠狂性', value: 1, ttl: 'permanent', op: 'add', group: 'crazyZhouDianGain' });
                    if (data.log) pushSkillAnnounce(data.log, zhouDian, '癫',
                        `🤪 周颠见 ${unit.name} 犯癫出手，狂性大发：${stat === 'atk' ? '攻击' : '防御'} +1（永久）`,
                        { floatText: stat === 'atk' ? '⚔️' : '🛡️', floatUid: zhouDian.uid });
                }
                const target = data.target;
                if (target && target.alive && target.uid !== unit.uid) {
                    // 2026-11-25 老板口径：传染不排除任何人（寒离飒等免疫控制者照样会被传染）；
                    //   只是他们感染后行为仍按自身机制走，不被「不分敌友」覆盖（见选敌 handler）。
                    const mine = crazyLabels(unit).join('/');
                    // 互斥：对方已有「癫」就不再接收（来源可以不同，同时在场但不叠加）
                    if (!moveCrazy(unit, target)) {
                        if (data.log) pushSkillAnnounce(data.log, unit, '癫', `🤪 ${unit.name} 想把「癫·${mine}」传给 ${target.name}，但对方已带「癫·${crazyLabels(target).join('/')}」，这份癫留在 ${unit.name} 身上`, { floatText: '🤪', floatUid: unit.uid });
                        return;
                    }
                    if (data.log) pushSkillAnnounce(data.log, unit, '癫', `🤪 ${unit.name} 将「癫·${mine}」传染给了 ${target.name}`, { floatText: '🤪', floatUid: target.uid });
                }
            }
        });

        // ②-b 免疫分支不建攻击组（core/209 走 IMMUNE 分支后发本信号），开场白只能落日志，
        //     紧跟免疫块之后，仍属本击自己这一段。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],
            handler: (data) => {
                const unit = data.unit;
                if (!unit || !unit.alive || !unit.state._isCrazy) return;
                if (isManualAimed(unit)) return;   // 手动指定目标：不播「不分敌友」（2026-11-23 定调）
                if (isCCImmune(unit) || unit.state._ownTargetRule) return;   // 自带机制凌驾于癫（2026-11-25）
                // 免疫分支不建攻击组，公告无组可依；打分隔线让它自成一段（同 337 断锤公告）。
                if (data.log) pushSkillAnnounce(data.log, unit, '癫', crazyAttackNote(unit, data.target), { floatText: '🤪', floatUid: unit.uid, needsSeparator: true });
            }
        });

        // ③ 死亡传递
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[3]],
            priority: meta.priority[3],
            handler: (data) => {
                for (const dead of (data.deadUnits || [])) {
                    if (!dead.state._isCrazy) continue;
                    const deadLabels = crazyLabels(dead).join('/');
                    const deadSources = { ...(crazySources(dead) || {}) };
                    revokeCrazy(dead);
                    const all = [...data.allySide, ...data.enemySide];
                    // 接收者必须身上没有「癫」（互斥）：死者这份可以整体搬给他
                    const canTake = (u) => !!u && u.alive && u.uid !== dead.uid && !crazySources(u);
                    const moveAll = (to, note) => {
                        for (const [k, v] of Object.entries(deadSources)) grantCrazy(to, k, v);
                        if (data.log) pushSkillAnnounce(data.log, dead, '癫', note, { floatText: '🤪', floatUid: to.uid });
                    };

                    // 1. 找攻击者
                    let killer = null;
                    if (dead.state._killerUid) {
                        killer = all.find(u => u.uid === dead.state._killerUid && canTake(u));
                    }
                    if (killer) {
                        moveAll(killer, `🤪 「癫·${deadLabels}」随着 ${dead.name} 的死亡传给了 ${killer.name}`);
                        continue;
                    }

                    // 2. 找不到可接的攻击者，回周颠
                    const zhouDian = all.find(u => u.name === '周颠' && canTake(u));
                    if (zhouDian) {
                        moveAll(zhouDian, `🤪 「癫·${deadLabels}」找不到可接的攻击者，回到了 ${zhouDian.name} 身上`);
                        continue;
                    }

                    // 3. 周颠也没法接，随机传给一个身上没癫的人
                    const pool = all.filter(u => canTake(u) && canBeTargeted(u));
                    if (pool.length > 0) {
                        const rnd = pool[getBattleRng().nextInt(0, pool.length - 1)];
                        moveAll(rnd, `🤪 周颠已阵亡且攻击者也带癫，「癫·${deadLabels}」随机传给了 ${rnd.name}`);
                        continue;
                    }
                    // 4. 全场都带癫了：这份癫无处可去，随死者消散（不再覆盖别人）
                    if (data.log) pushSkillAnnounce(data.log, dead, '癫', `🤪 ${dead.name} 的「癫·${deadLabels}」无人可接（全场都已带癫），随之消散`, { floatText: '🤪', floatUid: dead.uid });
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.CRAZY, crazyHandler);