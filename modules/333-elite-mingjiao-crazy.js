// modules/333-elite-mingjiao-crazy.js — 周颠·癫（普通兵机制）
// 预估字节数：约 16.8 KB（17179 字节）
// V1.4.1 | 2026-12-28 修复周颠源头癫传出去后自身丢癫变白板（失去必中/无视闪避/狂性成长且被传染者活着时永不补回）：源头周颠传染改为复制副本、自身留源；按各周颠实例各自补缺（新召/第二只不再漏发）
export const VER = 'modules/333-elite-mingjiao-crazy.js V1.4.1';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, FACT_TYPES } from '../infra/106-battle-enums.js';
import { getBattleRng, addMod } from '../core/214-battle-shared.js';
import { canBeTargeted } from '../core/203-battle-utils.js';
import { buildTargetCandidates, pickTargetByRule } from '../core/207-target-strategies.js';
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
        const ownerName = decl.stolenFrom || decl.name;   // 周颠豁免/成长始终归原主周颠，偷学者不享受源头待遇
        const sourceLabel = decl.stolenBy ? `偷·${decl.stolenBy}` : decl.name;
        // 按各持有者自身补缺：旧写法只看全场有没有 sourceKey，周颠把癫传给别人后只要携带者还活着，周颠本人下回合也补不回源头；
        //   且中途新召/第二只周颠在已有同来源癫时拿不到自己的一份。这里逐只 holder 检查自身是否缺这份来源（不碰外人身上的副本）。
        for (const holder of all.filter(u => u.name === decl.name && u.alive)) {
            const cur = crazySources(holder);
            if (!cur || !cur[sourceKey]) grantCrazy(holder, sourceKey, sourceLabel);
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
                if (data.unit.name === ownerName) return;

                // 2026-11-25 老板口径：癫照样能传染，但「免疫控制 / 自带选敌机制」的单位不受癫覆盖——
                //   寒离飒（_ctrlImmune）照常按自己的机制选敌、杨逍（_ownTargetRule）走鹰眼分层；
                //   韦一笑/宋青书由下面的 targetResult 检测让 216 的 lowestHp/highestHpPct 先生效。
                if (isCCImmune(data.unit) || data.unit.state._ownTargetRule) return;
                if (data.declaration.targetResult) return;   // 自带选敌规则已定目标

                // V1.1.2：候选池统一走 core/207 出口，内部固定含 canBeTargeted + 全部引擎级过滤器，
                //   这里不再自己拼池、也不再显式跑过滤链（技能侧不记得「要过滤」也不会漏）。
                const rng = getBattleRng();
                const pool = buildTargetCandidates(data.unit, [data.allySide, data.enemySide], { rng });
                // 选敌规则走档案声明（MECHANIC_META 癫.targetRule = randomAny），统一入口 pickTargetByRule
                const picked = pickTargetByRule(meta.targetRule, data.unit, pool, { rng });
                if (picked) {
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
                //   永久累加、无上限；周颠本人带癫出手同样算。同名多只时每只在场周颠各自成长。
                const zhouDians = [...(A || []), ...(B || [])].filter(o => o && o.name === ownerName && o.alive);
                for (const zhouDian of zhouDians) {
                    const stat = getBattleRng().next() < 0.5 ? 'atk' : 'def';
                    addMod(zhouDian, stat, { source: '癫·周颠狂性', value: 1, ttl: 'permanent', op: 'add', group: 'crazyZhouDianGain', kind: 'growth' });
                    if (data.log) pushSkillAnnounce(data.log, zhouDian, '癫',
                        `🤪 周颠见 ${unit.name} 犯癫出手，狂性大发：${stat === 'atk' ? '攻击' : '防御'} +1（永久）`,
                        { floatText: stat === 'atk' ? '⚔️' : '🛡️', floatUid: zhouDian.uid });
                }
                const target = data.target;
                if (target && target.alive && target.uid !== unit.uid) {
                    // 2026-11-25 老板口径：传染不排除任何人（寒离飒等免疫控制者照样会被传染）；
                    //   只是他们感染后行为仍按自身机制走，不被「不分敌友」覆盖（见选敌 handler）。
                    const mine = crazyLabels(unit).join('/');
                    // 互斥：对方已有「癫」就不再接收（来源可以不同，同时在场但不叠加）。
                    // 2026-12-28 源头常驻：真源头周颠本人（非偷学者）传出去的是副本，自己保留源头癫（否则「必中/无视闪避/无视遮挡照常保留」落空）；
                    //   被传染的非源头持有者仍按原「移交」口径：自己身上这份递给对方。
                    let moved = false;
                    if (!decl.stolenBy && unit.name === ownerName) {
                        if (!crazySources(target)) { grantCrazy(target, sourceKey, sourceLabel); moved = true; }
                    } else {
                        moved = moveCrazy(unit, target);
                    }
                    if (!moved) {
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