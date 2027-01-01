// modules/325-elite-mingjiao-shuobude.js — 说不得·布袋（M100 普通兵机制，数据驱动）
// 预估字节数：约 14.2 KB（14547 字节）
// 线B收尾（2026-12-29）：状态直写改走 core/218 语义函数（setUntargetable/setStateOriginalPos/setStateBase*），行为零改
// 触发：说不得每次攻击命中后按 triggerChance 触发布袋（连击/反击等额外出手独立触发）。
// 参数唯一真源：content/001-game-data.json 说不得.skills.bagTrap.params（缺哪键报哪键，不再硬编码）。
// V1.3.4 | 2026-12-29 布袋 bagTrap 变更同步 HP_CHANGE._effects 保证格子渲染当帧刷新
// V1.3.3 | 2026-12-29 布袋跨回合状态（原 _inBag）迁入 core/248 效果实例 bagTrap
// V1.3.1 | 2026-12-23 补版本日志行（VER 早已抬到 1.3.1，日志只到 1.3.0，ver-drift 断言②判 VER 领先）。本轮不改逻辑，具体改动以抬升时的提交为准。
// V1.3.0 | 2026-12-07 老板抓「本局没有说不得，空智照样装袋」：删除全局名字白名单 BAG_TRAP_OWNERS
// V1.3.2 | 2026-12-29 线B收尾同步抬升 VER 后补版本日志行（ver-drift 断言②）；仅补日志行，逻辑零改
export const VER = 'modules/325-elite-mingjiao-shuobude.js V1.3.5';
// V1.3.5 | 2027-01-01 P0 第四批：布袋捕获判据由本模块经 219 提供给 core/245 isInBag，core 不点名 bagTrap
import { isHorseUnit } from '../core/232-unit-kind.js';

import { CONFIG, getSkillParams } from '../core/201-config-5v5.js';
import { getBattleRng, applyStatChange, emitEvent, getStat, emitHpChange } from '../core/214-battle-shared.js';
import { registerSettlementHook, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, FACT_TYPES, CAMP_TYPES, UNIT_EVENT_TYPES, IMMUNE_KINDS } from '../infra/106-battle-enums.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';
// 免疫查询统一入口：袋子问「你免疫装袋吗」，免疫就换下一个（不各处硬拦）
import { isImmuneTo, isActed, setActed, setStunnedFlag, isPendingDeath, setUntargetable } from '../core/218-state-keys.js';
import { getEffectInstance, addEffectInstance, updateEffectInstance, removeEffectInstance } from '../core/248-effect-instances.js';
import { registerCapturedUnitProvider } from '../core/219-mechanic-registry.js';

// 布袋参数：缺段/缺子键当场报错，不回落硬编码（与海克斯「缺哪键报哪键」同口径）
function getBagTrapParams() {
    const p = getSkillParams('说不得', 'bagTrap');
    if (!p) throw new Error('content/001-game-data.json 缺 说不得.skills.bagTrap.params');
    for (const k of ['triggerChance', 'protectBranchChance', 'redHpThreshold', 'protectMaxHpPct', 'captureMaxHpPct']) {
        if (p[k] == null) throw new Error(`content/001-game-data.json 缺 说不得.skills.bagTrap.params.${k}`);
    }
    return p;
}

function findShuobude(A) {
    return (A || []).find(u => u.name === '说不得' && u.alive);
}

// 从队伍里找"当前 hp 绝对值最高"的存活单位
function findHighestHp(team) {
    let best = null;
    for (const u of team) {
        if (!u.alive || isPendingDeath(u) || isHorseUnit(u)) continue;
        // 免疫装袋者（寒离飒等）不进候选——袋子问「你免疫装袋吗」，免疫就换下一个。
        if (isImmuneTo(u, IMMUNE_KINDS.BAG)) continue;
        if (!best || u.hp > best.hp) best = u;
    }
    return best;
}

// 保护分支候选（2026-11-13 老板拍板重做）：
//   找「残血 + 本回合已行动」的己方队友——已行动 = 不耽误出手，装他无副作用。
//   排除说不得自己（自己在出手）；排除召唤物/拒马；多个候选取血量百分比最低。
//   全部不满足时返回 null → 走抓敌分支（原「有红血就保护」的口径被收窄）。
function findProtectCandidate(team, redHpThreshold, excludeUid) {
    let best = null;
    for (const u of team) {
        if (!u.alive || isPendingDeath(u) || isHorseUnit(u)) continue;
        if (u.uid === excludeUid) continue;
        if (isImmuneTo(u, IMMUNE_KINDS.BAG)) continue;   // 免疫装袋者不进候选
        if (u.hp / u.maxHp >= redHpThreshold) continue;
        if (!isActed(u)) continue;   // 本回合未行动：不装（别耽误他出手）
        const pct = u.hp / u.maxHp;
        if (!best || pct < best.pct) best = { u, pct };
    }
    return best ? best.u : null;
}

// 装袋：给 target 打 _inBag 标记（真正"装谁"的字段记在说不得身上），并把它标记为不可选
// readyImmediately（2026-11-13 老板拍板）：
//   true  = 本回合末就放（装的人本回合已行动或已错过行动，关到回合末不影响他）
//   false = 下回合开始置 ready，下回合末放（耽误下回合 1 次行动）
// 核心理念：布袋只耽误 1 次行动，不长期关押。
function putInBag(caster, target, mode, log, readyImmediately = false) {
    addEffectInstance(caster, 'bagTrap', { owner: caster.name, label: '布袋', targetUid: target.uid, mode, casterUid: caster.uid, casterName: caster.name, ready: readyImmediately, rounds: 0 });
    emitHpChange(caster, { _effects: caster.state._effects });
    // 用 state._untargetable 屏蔽选敌（canBeTargeted 读它）；同时 state._stunned 屏蔽行动（core/210 跳过）
    //   _bagged：核心 203 前排/遮挡判定读它——袋中人当「被忽略」，同列后排才能补位
    Object.assign(target.state, { _untargetable: true, _stunned: true, _bagged: true });
    emitEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, {
        hp: target.hp, maxHp: target.maxHp, alive: target.alive,
        atk: getStat(target, 'atk'), def: getStat(target, 'def'),
        _untargetable: true, _stunned: true, _bagged: true
    });
    if (log) {
        const label = mode === 'protect' ? '🛍️ 保护' : '🛍️ 装袋';
        const timing = readyImmediately ? '本回合末放出' : '下一回合末放出';
        pushSkillAnnounce(log, caster, '布袋',
            `${label}：${caster.name} 把 ${target.name} 装进布袋（${timing}）`,
            {
                floatText: '🛍️', floatUid: target.uid,
                voiceCue: mode === 'protect'
                    ? { name: '说不得', event: 'bagAlly' }
                    : { name: '说不得', event: 'bagEnemy' }
            });
    }
}

// 触发判定（挂 AFTER_DAMAGE_APPLIED）：每次说不得命中后掷一次
// V1.1.0 | 2026-11-13 老板拍板重做分支：
//   保护：只装「残血 + 已行动」的己方（免得耽误出手），装完本回合末就放、回 10 血；
//   抓敌：找敌方血量最高的，已行动 → 下回合末放（拖住下回合），未行动 → 本回合末放（只拖本回合）。
//   保护/抓敌的「二选一」不再单独掷骰（原 protectBranchChance 废弃）：保护优先，保护不到才抓敌。
// 布袋携带者不再用全局名单（2026-12-07 删）：名单只加不清 → 跨回合/跨局残留，
//   本局阵容里没有说不得也能触发装袋。现在 install 只认本局真实单位，见 install()。

function onShuobudeHit(data) {
    const { unit, A, B, log } = data;
    if (!unit || !unit.alive) return;
    // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
    const rng = getBattleRng();
    const p = getBagTrapParams();
    // 触发布袋
    if (rng.next() >= p.triggerChance) {
        if (log) pushSkillAnnounce(log, unit, '布袋', `🛍️ 布袋：触发判定失败`);
        return;
    }
    // 已装人 → 本次作废（一回合只提示一次：一次攻击内部会有多笔伤害结算，每笔都判一次）
    if (getEffectInstance(unit, 'bagTrap')) {
        if (log && !unit.state._bagWarned) {
            unit.state._bagWarned = true;
            pushSkillAnnounce(log, unit, '布袋', `🛍️ 布袋：袋中已有人，本次作废`);
        }
        return;
    }
    // 按携带者实际阵营取队友/敌方（偷学者在对面时不能拿错队）
    const allyTeam = (A || []).includes(unit) ? (A || []) : (B || []);
    const enemyTeam = allyTeam === (A || []) ? (B || []) : (A || []);
    // 1. 保护：优先装「残血 + 已行动」的己方队友
    //   免疫控制者（寒离飒等）已在 findProtectCandidate 候选池里排除，不会走到这里。
    const protectTarget = findProtectCandidate(allyTeam, p.redHpThreshold, unit.uid);
    if (protectTarget) {
        putInBag(unit, protectTarget, 'protect', log, true);   // 本回合末放，不耽误行动
        return;
    }
    // 2. 抓敌：装敌方血量最高的；按行动状态决定关押时长
    //   已行动 → 下回合末放（耽误下回合 1 次）；未行动 → 本回合末放（耽误本回合 1 次）
    //   免疫控制者已在 findHighestHp 候选池里排除。
    const enemyTarget = findHighestHp(enemyTeam);
    if (enemyTarget) {
        const alreadyActed = isActed(enemyTarget);
        putInBag(unit, enemyTarget, 'capture', log, !alreadyActed);
    }
}

// 回合末放出（挂 ON_ROUND_END，只认真回合末 forced:true）
// ready=false 的袋子（本回合刚套上）跳过，等下回合末再放
function releaseBag(data) {
    if (!data || !data.forced) return;
    const teams = [data.A, data.B].filter(Boolean);
    for (const team of teams) {
        for (const caster of team) {
            if (!caster || !caster.state) continue;
            const bag = getEffectInstance(caster, 'bagTrap');
            if (!bag || !bag.ready) continue;
            removeEffectInstance(caster, 'bagTrap');
            emitHpChange(caster, { _effects: caster.state._effects });
            const allUnits = [...(data.A || []), ...(data.B || [])];
            const target = allUnits.find(u => u.uid === bag.targetUid);
            if (!target || !target.alive) continue;
            // 解状态：可被选中 + 可行动
            Object.assign(target.state, { _untargetable: false, _stunned: false, _bagged: false });
            const p = getBagTrapParams();
            let captureDmg = 0;
            if (bag.mode === 'protect') {
                // 保护：回复 protectMaxHpPct × 最大生命（2026-11-19 用户拍板，原为固定 protectHeal 点；走 applyStatChange，吃截脉/寒毒打折是合理口径）
                const heal = Math.floor(target.maxHp * p.protectMaxHpPct);
                applyStatChange(target, 'hp', heal, caster, '布袋·放生');
            } else {
                // 抓敌：扣 captureMaxHpPct 最大生命值（伤害语义，source 记说不得，走死亡结算）
                const dmg = Math.floor(target.maxHp * p.captureMaxHpPct);
                if (dmg > 0) { applyStatChange(target, 'hp', -dmg, caster, '布袋·憋死'); captureDmg = dmg; }
            }
            emitEvent(target, UNIT_EVENT_TYPES.HP_CHANGE, {
                hp: target.hp, maxHp: target.maxHp, alive: target.alive,
                atk: getStat(target, 'atk'), def: getStat(target, 'def'),
                _untargetable: false, _stunned: false, _bagged: false
            });
            if (data.log) {
                const note = bag.mode === 'protect'
                    ? `🛍️ 布袋放生：${caster.name} 把 ${target.name} 放出来，回复 ${Math.round(p.protectMaxHpPct * 100)}% 最大生命（${fmtNum(Math.floor(target.maxHp * p.protectMaxHpPct))} 点）`
                    : `🛍️ 布袋憋死：${caster.name} 把 ${target.name} 放出来，扣 ${Math.round(p.captureMaxHpPct * 100)}% 最大生命（${fmtNum(Math.floor(target.maxHp * p.captureMaxHpPct))} 点真伤）`;
                pushSkillAnnounce(data.log, caster, '布袋', note, { floatText: bag.mode === 'protect' ? '🛍️' : `🛍️-${captureDmg}`, floatUid: target.uid });
            }
        }
    }
}

// 机制 handler：走 core/219 注册表（参数真源在 content/001 说不得.skills.bagTrap.params）
export const bagTrapHandler = {
    fields: {},   // 参数由 getBagTrapParams() 从 skills.bagTrap.params 读取
    install({ eventBus, A, B, decl }) {
        // 2026-12-07 老板拍板：不再登记名字白名单，只认本局真实存在的携带者。
        //   整份 gameData 构建声明时会包含未出场角色（说不得不在阵容里也会装到这儿），
        //   所以必须按 A/B 实人过滤；找不到人就不装钩子（否则空智靠历史名单照样能装袋）。
        const owner = [...(A || []), ...(B || [])].find(u => u && u.name === decl.name);
        if (!owner) return;
        const meta = MECHANIC_META[MECHANIC_TYPES.BAG_TRAP];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => {
                // 同名多实例：任何一只说不得命中各自结算自己的布袋（状态记在自己 _inBag）
                if (!data.unit || data.unit.name !== decl.name) return;
                onShuobudeHit(data);
            }
        });
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => releaseBag(data)
        });
        // 布袋跨回合维持：下回合开始时置 ready=true，并给目标重新上锁
        //   （resetStateFields 已在 ON_ROUND_START 之前把 _stunned/_untargetable 清成 false，必须重新挂）
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[2]],
            priority: meta.priority[2],
            handler: (data) => {
                const teams = [data.A, data.B].filter(Boolean);
                const all = [...(data.A || []), ...(data.B || [])];
                // 新回合重置「袋满提示只报一次」标记
                all.forEach(u => { if (u && u.state) u.state._bagWarned = false; });
                for (const team of teams) {
                    for (const u of team) {
                        const bag = getEffectInstance(u, 'bagTrap');
                        if (!bag) continue;
                        // 装袋当回合的 ON_ROUND_START 已经过去了，这里只会处理「上回合装的袋子」
                        if (!bag.ready) { updateEffectInstance(u, 'bagTrap', { ready: true }); emitHpChange(u, { _effects: u.state._effects }); }
                        // 目标重新上锁（不 emit 事件，UI 侧格子显示的是布袋，不需要 😵 标记）
                        const target = all.find(t => t.uid === bag.targetUid);
                        if (target && target.alive) {
                            setUntargetable(target, true);
                            setStunnedFlag(target, true);
                            target.state._bagged = true;
                        }
                    }
                }
            }
        });
    }
};
// P0 第四批：布袋捕获判据由本模块经 219 提供给 core/245 isInBag，core 不点名 bagTrap
registerCapturedUnitProvider('bagTrapCaptured', (units, unit) => {
    if (!unit || !Array.isArray(units)) return false;
    return units.some(c => {
        if (!c || c === unit || (c.uid != null && c.uid === unit.uid)) return false;
        const bag = getEffectInstance(c, 'bagTrap');
        return !!(bag && bag.targetUid === unit.uid);
    });
});
