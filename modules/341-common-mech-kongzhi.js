// modules/341-common-mech-kongzhi.js — 空智（武痴 / 偷学绝技）
// 预估字节数：约 26.8 KB（26818 字节）
// V1.8.4 | 2027-01-01 P0 第三批：武痴命中修正改由本模块向 219 注册
// V1.8.3 | 2026-12-29 奥义·醍醐灌顶 announce 补 restoreActed:true（与武痴恢复行动力同契约，供体检识别行动额度）
// V1.8.2 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.8.2（本轮核心改动为架构迁移/拆分收口）
// V1.8.1 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.8.1，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.5.4 | 2026-12-24 顿悟成佛改为按配置 rolls 掷骰（默认2次），持续4回合
// V1.6.0 | 2026-12-24 偷学去掉 stealable 白名单，按敌方实际可安装机制取池并统一走 core/216 安装；
//          技能只借一回合、已生效效果（女装/癫/断锤/潜伏等）跨回合延续，不再在 341 硬清状态
// V1.7.0 | 2026-12-25 技能交互骨架第 2 期：偷学池 = 敌方技能卡 + 未归卡的 mechanics；偷到的卡走 grantAbilityCard 由 core/247 安装；
//          legacy 机制安装套 withInstallScope（mod.fromAbility 打 @stolen 戳）；删除 _stealSources 中文名白名单与 SKILL_ACTIVATED 手动喊话
// V1.8.0 | 2026-12-25 偷学改为每回合偷两个：敌方池 1 个 + 己方队友池 1 个（先敌后友各掷一次 rng，镜像同名去重）；
//          武痴回血参数 2.5%→5% 见 content（本文件不含数值）
import { setActed, setStunnedFlag } from '../core/218-state-keys.js';
export const VER = 'modules/341-common-mech-kongzhi.js V1.8.4';
import { registerEnergyUlt } from './373-energy-ult.js';

import { registerSettlementHook, eventBus, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler, getMechanicHandler } from '../core/219-mechanic-registry.js';
import { installDeclaredSkills } from '../core/216-skill-mechanisms.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { getBattleRng, addMod, applyStatChange, refreshMaxHp, emitHpChange } from '../core/214-battle-shared.js';
import { getGameData } from '../core/201-config-5v5.js';
import { pushSkillAnnounce, requireSkillParams } from './305-elite-helpers.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { withAbilityFrame, grantAbilityCard, withInstallScope, getAbilityCardsByOwner, getAbilityCardByMechanicType } from '../core/247-ability-context.js';
import { hasEffectInstance, getEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';
import { registerMissChanceModifierProvider } from '../core/219-mechanic-registry.js';

const teamOf = (data, camp) => ((camp === CAMP_TYPES.ALLY ? (data && data.A) : (data && data.B)) || []);
const allOf = (data) => [...((data && data.A) || []), ...((data && data.B) || [])];

// ---------- 武痴：场上其他单位攻防单次变化 ≥2 时，30% 概率随机顿悟一种效果 ----------
// 只认「永久」攻防变化（老板 2026-11-23 拍板）：临时加成（圣火令/严阵以待/正义国字脸/流云…）
//   不再触发顿悟。mod 登记在 unit._mods[stat]，ttl='permanent' 才是永久；
//   'round' / 'attached' 一律视为临时，不参与判定。
function permanentStat(unit, stat) {
    if (!unit) return 0;
    const baseKey = '_base' + stat.charAt(0).toUpperCase() + stat.slice(1);
    const base = unit.state?.[baseKey] ?? unit[stat] ?? 0;
    const mods = (unit._mods && unit._mods[stat]) || [];
    let addSum = 0;
    let mulSum = 0;
    for (const m of mods) {
        if (m.ttl !== 'permanent') continue;
        if (m.op === 'mul') mulSum += m.value;
        else addSum += m.value;
    }
    return Math.max(0, (base + addSum) * (1 + mulSum));
}

const addWuChiBonus = (unit, dDodge, dHit, cap) => {
    const cur = getEffectInstance(unit, 'wuChiBonus') || { dodge: 0, hit: 0 };
    addEffectInstance(unit, 'wuChiBonus', { owner: '空智', label: '武痴顿悟', dodge: Math.min(cap, (cur.dodge || 0) + dDodge), hit: (cur.hit || 0) + dHit });
};

export const wuChiHandler = {
    fields: {},
    install({ A, B, decl }) {
        // 武痴顿悟的闪避加成接闪避规则表（221）：210 每回合先 clearEliteDodgeRules 再重装，不会重复叠加
        registerDodgeRule((target) => { const wb = target && target.alive ? getEffectInstance(target, 'wuChiBonus') : null; return (wb && wb.dodge) || 0; });
        // 每回合 install 重跑（210 每回合 clearAll + 重建 A/B 克隆），快照自然是当回合基线
        const P = requireSkillParams(decl.stolenFrom || decl.name, 'wuChi');
        const lastStats = new Map();
        [...(A || []), ...(B || [])].forEach(u => {
            if (u.alive) lastStats.set(u.uid, { atk: permanentStat(u, 'atk'), def: permanentStat(u, 'def') });
        });

        // 掷一次顿悟（8 种：7 种顿悟 + 1 种走火入魔），对 unit 生效，返回效果短语（不含前缀/原因）。
        //   「顿悟成佛」分支对每个同门各调 rolls 次本函数，保证每人独立掷骰（8 种全保留）。
        const rollOnce = (unit, owner) => {
            const rng = getBattleRng();
            const roll = rng.nextInt(0, 7);
            switch (roll) {
                case 0:
                    addMod(unit, 'atk', { source: '武痴', value: P.gain, ttl: 'permanent', group: 'wuChiAtk', op: 'add', kind: 'growth' });
                    return '攻击+1';
                case 1:
                    addMod(unit, 'def', { source: '武痴', value: P.gain, ttl: 'permanent', group: 'wuChiDef', op: 'add' , kind: 'growth' });
                    return '防御+1';
                case 2:
                    addMod(unit, 'maxHp', { source: '武痴', value: P.hpGain, ttl: 'permanent', group: 'wuChiHp', op: 'add' , kind: 'growth' });
                    refreshMaxHp(unit, null, '武痴');
                    return `生命上限+${P.hpGain}`;
                case 3: {
                    const heal = Math.max(1, Math.round(unit.maxHp * P.healPct));
                    applyStatChange(unit, 'hp', heal, null, '武痴');
                    return `回复${heal}点生命`;
                }
                case 4:
                    setActed(unit, false);
                    return '恢复行动力';
                case 5:
                    // 闪避加成接 221 规则表真正生效（0~1 比例，跨回合累计，封顶 75%）
                    addWuChiBonus(unit, P.dodgePer, 0, P.dodgeCap);
                    return '闪避+1%';
                case 6:
                    // 命中加成在 203 getMissBreakdown 里抵扣未命中率（百分点，跨回合累计）
                    addWuChiBonus(unit, 0, P.hitPer, Infinity);
                    return '命中+1%';
                default:
                    setStunnedFlag(unit, true);
                    // 只有空智自己有「本回合武痴失效」；同门吃了走火入魔只是眩晕
                    if (unit === owner) { unit.state._wuChiDisabled = true; return '走火入魔：眩晕且本回合武痴失效'; }
                    return '走火入魔：眩晕';
            }
        };

        const check = (data, fromRoundStart) => {
            if (!data) return;
            const all = allOf(data);
            // 同名多实例：每只存活空智各自判定（走火入魔各自失效，互不顶替）
            const activeSelves = () => all.filter(u => u.name === decl.name && u.alive && !u.state._wuChiDisabled);
            if (activeSelves().length === 0) return;
            const log = data.log;
            for (const u of all) {
                // 2026-12-07 老板抓：走火入魔已把本回合武痴关掉，同一轮剩余单位不该再判定
                //   （原来只在循环外判一次 → 后面单位照旧顿悟，甚至再掷出第二次走火入魔）
                if (activeSelves().length === 0) return;
                const atk = permanentStat(u, 'atk');
                const def = permanentStat(u, 'def');
                const last = lastStats.get(u.uid) || { atk, def };
                lastStats.set(u.uid, { atk, def });
                const dAtk = Math.abs(atk - last.atk);
                const dDef = Math.abs(def - last.def);
                if (dAtk < P.triggerDelta && dDef < P.triggerDelta) continue;
                // 触发原因写进日志（老板 2026-11-22）：谁的变化引发了顿悟，避免"看不出为什么触发"
                const dAtkSigned = Math.round(atk - last.atk);
                const dDefSigned = Math.round(def - last.def);
                const causeParts = [];
                if (Math.abs(dAtkSigned) >= P.triggerDelta) causeParts.push(`攻击${dAtkSigned > 0 ? '+' : ''}${dAtkSigned}`);
                if (Math.abs(dDefSigned) >= P.triggerDelta) causeParts.push(`防御${dDefSigned > 0 ? '+' : ''}${dDefSigned}`);
                const causeText = causeParts.length ? `（因 ${u.name} ${causeParts.join('、')}）` : '';
                for (const self of activeSelves()) {
                    if (!u.alive || u.uid === self.uid) continue;      // 不监视自己
                    // 顿悟成佛（空智专属海克斯，2026-12-07）：buff 在场 → 全体同阵营存活单位每人独立掷 rolls 次
                    //   （8 种全保留、含走火入魔；每人各 rolls 次 rng，比单人路径多消耗 N-1 次 → 基线已过期，跑批需重录）
                    const buffOn = (teamOf(data, self.camp)._activeBuffs || []).some(b => b && b.key === BUFF_TYPES.KONG_ZHI_ENLIGHTEN);
                    if (buffOn) {
                        const enlCfg = getGameData()?.buffs?.[BUFF_TYPES.KONG_ZHI_ENLIGHTEN];
                        const rolls = Math.max(1, Math.floor(enlCfg?.rolls ?? 1));
                        // 全体各掷 rolls 次：顺序无关——空智自己中途掷出走火入魔，也不能让后面还没轮到的人漏掷
                        for (const mate of teamOf(data, self.camp).filter(x => x && x.alive)) {
                            for (let r = 0; r < rolls; r++) {
                                const effect = rollOnce(mate, self);
                                pushSkillAnnounce(log, self, '顿悟成佛', `🧘 顿悟成佛：${mate.name} ${effect}${causeText}`, {
                                    floatText: '🧘',
                                    floatUid: mate.uid,
                                    needsSeparator: fromRoundStart === true || undefined,
                                    tone: (effect.indexOf('回复') >= 0 || effect.indexOf('恢复行动力') >= 0) ? 'heal' : undefined,
                                    restoreActed: effect.indexOf('恢复行动力') >= 0
                                });
                            }
                        }
                        // 全部掷完才判「本回合武痴失效」：只停止后续触发，不影响本轮已掷过的同门
                        continue;
                    }
                    // 常规：只有空智自己掷一次
                    const effect = rollOnce(self, self);
                    const text = (effect.indexOf('走火入魔') === 0 ? '😵 ' : '⚔️ 武痴顿悟：') + effect + causeText;
                    // 回复生命 / 恢复行动力 → 绿色（tone:'heal'）；恢复行动力另带 restoreActed，
                    //   由 render/419 产 RESTORE_ACTED 动作把格子从灰变回可行动绿（清 _renderActed 镜像）。
                    pushSkillAnnounce(log, self, '武痴', text, {
                        floatText: '📖',
                        floatUid: self.uid,
                        // 回合开始触发时自成一段：否则会被播放层并进下一个单位的攻击组，看着像"延后触发"（老板 2026-11-22 钉）
                        needsSeparator: fromRoundStart === true || undefined,
                        tone: (effect.indexOf('回复') >= 0 || effect.indexOf('恢复行动力') >= 0) ? 'heal' : undefined,
                        restoreActed: effect.indexOf('恢复行动力') >= 0
                    });
                }
            }
        };
        const meta = MECHANIC_META[MECHANIC_TYPES.WU_CHI];
        registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[0]], priority: meta.priority[0], handler: check });
        // 回合开始的群体加成（吸星/生生不息/严阵以待等）结算完立刻判定，不再积压到"下一刀"才被当成本次变化
        registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[1]], priority: meta.priority[1], handler: (data) => check(data, true) });
        // 行动者自己回合里造成的群体属性变化（如张三丰·生生不息转属性）在行动组末就结算；
        //   否则会积压到下一名攻击者的 afterDamageApplied，播报被并进别人的攻击组（2026-12-03 老板抓）
        registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[2]], priority: meta.priority[2], handler: (data) => check(data, false) });
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[3]],
            priority: meta.priority[3],
            handler: (data) => {
                for (const self of allOf(data).filter(u => u.name === decl.name)) {
                    self.state._wuChiDisabled = false;
                    setStunnedFlag(self, false);
                }
            }
        });
    }
};

// ---------- 11门绝技：每回合安装期从敌方「技能卡 + 机制」池偷一种（本回合生效；技能只借一回合） ----------
// 2026-12-25 技能交互骨架第 2 期：
//   · 偷学池 = 敌方单位持有的技能卡（core/247 注册表）+ 敌方 mechanics 里还没被卡接管的条目
//     （已被卡接管的 type 由卡池提供；WU_CHI / STEAL_SKILL 防套娃不偷）。
//   · 偷到的卡 → grantAbilityCard 记进 state._grantedAbilities，由 247 安装器统一挂触发器/跑 onInstall；
//     已打在敌方身上的效果（女装/断锤形态/潜伏）由 core/248 效果卡实例跨回合延续，下回合卡不在了也照常走完。
//   · 偷到的 legacy mechanics → 照旧 core/216 安装，但安装期套 withInstallScope：它们自己注册的钩子与
//     落的属性词条都归到一张「偷学单」上（mod.fromAbility 戳），下回合开头按戳精确回收非 growth 词条。
const STEAL_CARD_SELF_EXCLUDE = ['kongZhi.wuChi', 'kongZhi.stealSkill'];

export const stealSkillHandler = {
    fields: {},
    install({ A, B, log, decl }) {
        const all = allOf({ A, B });
        const self = all.find(u => u && u.name === decl.name && u.alive);
        if (!self) return;
        // 偷学回收：上回合偷来的永久属性词条（fromAbility 戳为 @stolen）整批摘掉；
        //   kind:'growth' 是自己用偷来的技能打出来的成长，永久保留；
        //   已生效的效果卡实例（女装倒计时 / 断锤形态 / 潜伏）不在这里碰，由 248 每回合重挂按自身寿命走完。
        const reclaimStolenMods = () => {
            for (const u of all) {
                if (!u || !u._mods) continue;
                let touchedHp = false;
                for (const stat of Object.keys(u._mods)) {
                    const before = u._mods[stat];
                    const kept = before.filter(m => {
                        if (!m || !m.fromAbility || !String(m.fromAbility).endsWith('@stolen')) return true;
                        if (m.kind === 'growth') return true;
                        return false;
                    });
                    if (kept.length !== before.length) {
                        u._mods[stat] = kept;
                        if (stat === 'maxHp') touchedHp = true;
                    }
                }
                if (touchedHp) { refreshMaxHp(u, null, '偷学回收'); emitHpChange(u); }
            }
        };
        reclaimStolenMods();
        // 未触发就随技能结束的预挂免斩杀（断锤形态已触发则保留，由效果卡实例继续驱动）
        if (!hasEffectInstance(self, 'duanChuiForm')) self.state._immuneExecute = false;
        if (!self.alive) return;
        const enemy = teamOf({ A, B }, self.camp === CAMP_TYPES.ALLY ? CAMP_TYPES.ENEMY : CAMP_TYPES.ALLY);
        const ally = teamOf({ A, B }, self.camp);
        const gd = getGameData();
        const DECLARATIVE_KEYS = ['onHitEffects', 'beforeDamageEffects', 'attributeMods', 'dodgeRules', 'targetRule'];
        const isInstallable = (m) => {
            if (!m) return false;
            // 只防套娃：不偷同类武痴/偷学，其余一律按「敌方实际挂了什么 + 有没有可执行实现」进池
            if (m.type === MECHANIC_TYPES.WU_CHI || m.type === MECHANIC_TYPES.STEAL_SKILL) return false;
            if (m.type) {
                if (getAbilityCardByMechanicType(m.type)) return false;   // 已归技能卡接管，走卡池
                return !!getMechanicHandler(m.type);
            }
            return DECLARATIVE_KEYS.some(k => k === 'targetRule' ? !!m[k] : (Array.isArray(m[k]) && m[k].length > 0));
        };
        // 建偷学池：某方存活单位持有的技能卡 + 未被卡接管的 mechanics 条目；skipSelfUid 用于队友池排除空智自己
        const buildPool = (units, skipSelfUid) => {
            const pool = [];
            units.forEach(u => {
                if (!u || !u.alive) return;
                if (skipSelfUid && u.uid === skipSelfUid) return;
                // ① 原生技能卡
                for (const card of getAbilityCardsByOwner(u.name)) {
                    if (STEAL_CARD_SELF_EXCLUDE.indexOf(card.id) >= 0) continue;
                    pool.push({ kind: 'card', name: u.name, card, label: card.label, key: 'card:' + card.id });
                }
                // ② 还没被卡接管的 mechanics 条目
                const cfg = gd && gd.characters && gd.characters[u.name];
                if (!cfg || !Array.isArray(cfg.mechanics)) return;
                cfg.mechanics.forEach((m, index) => {
                    if (!isInstallable(m)) return;
                    pool.push({ kind: 'mech', name: u.name, index, entry: JSON.parse(JSON.stringify(m)), key: 'mech:' + u.name + ':' + (m.type || index) });
                });
            });
            return pool;
        };
        // 2026-12-25 老板拍板：每回合偷两个 —— 敌方池随机 1 个 + 己方队友池随机 1 个（先敌方、后队友，各掷一次 rng）
        const enemyPool = buildPool(enemy, null);
        const allyPool = buildPool(ally, self.uid);
        const pickedEnemy = enemyPool.length ? enemyPool[getBattleRng().nextInt(0, enemyPool.length - 1)] : null;
        const usedKeys = new Set(pickedEnemy ? [pickedEnemy.key] : []);
        const allyCandidates = allyPool.filter(p => !usedKeys.has(p.key));   // 镜像同名阵容时防偷到同一个
        const pickedAlly = allyCandidates.length ? allyCandidates[getBattleRng().nextInt(0, allyCandidates.length - 1)] : null;
        if (!pickedEnemy && !pickedAlly) return;
        const frameMeta = { abilityId: 'kongZhi.stealSkill', owner: '空智', label: '11门绝技', holder: self, log, instId: `kongZhi.stealSkill@${self.uid}` };
        // 装一次偷学结果（卡走 grantAbilityCard；旧机制嫁接 + withInstallScope），返回战报用的中文技能名
        const stealOne = (picked) => {
        let skillLabel = picked.label || '';
        if (picked.kind === 'card') {
            // 技能卡偷学：只记一张「本回合授予」的卡，触发器和 onInstall 由 247 统一安装
            withAbilityFrame(frameMeta, () => {
                grantAbilityCard(self, picked.card.id, { owner: picked.card.owner, label: picked.card.label });
            });
            skillLabel = picked.card.label;
        } else {
            const pickedType = picked.entry && picked.entry.type;
            const originCfg = gd && gd.characters && gd.characters[picked.name];
            const selfCfg = gd && gd.characters && gd.characters[self.name];
            // 战报必须写中文：原主 skills[type].name 优先；无 type 的声明式组件按 descTruth 反查所属技能；
            //   单技能角色才兜底唯一 named 段，其余退通用叫法，禁止裸枚举内部名。
            const namedSegs = originCfg && originCfg.skills ? Object.values(originCfg.skills).filter(s => s && s.name) : [];
            const effectTypes = new Set();
            for (const k of ['onHitEffects', 'beforeDamageEffects', 'attributeMods', 'dodgeRules']) {
                const arr = picked.entry && picked.entry[k];
                if (Array.isArray(arr)) for (const el of arr) if (el && el.type) effectTypes.add(el.type);
            }
            skillLabel = (pickedType && originCfg && originCfg.skills && originCfg.skills[pickedType] && originCfg.skills[pickedType].name) || '';
            if (!skillLabel && originCfg && originCfg.skills) {
                for (const [key, s] of Object.entries(originCfg.skills)) {
                    const truths = (s && s.descTruth) ? Object.values(s.descTruth) : [];
                    if (truths.some(t => t && (t.type === pickedType || effectTypes.has(t.type)))) {
                        skillLabel = s.name || key;
                        break;
                    }
                }
            }
            if (!skillLabel) skillLabel = namedSegs.length === 1 ? namedSegs[0].name : '敌方秘技';
            const undoGraft = [];
            if (originCfg && selfCfg) {
                if (pickedType && originCfg.skills && originCfg.skills[pickedType]) {
                    selfCfg.skills = selfCfg.skills || {};
                    const had = Object.prototype.hasOwnProperty.call(selfCfg.skills, pickedType);
                    const prev = selfCfg.skills[pickedType];
                    selfCfg.skills[pickedType] = originCfg.skills[pickedType];
                    undoGraft.push(() => { if (had) selfCfg.skills[pickedType] = prev; else delete selfCfg.skills[pickedType]; });
                }
                if (pickedType && Array.isArray(originCfg.mechanics)) {
                    const entry = originCfg.mechanics.find(m => m && m.type === pickedType);
                    if (entry) {
                        selfCfg.mechanics = selfCfg.mechanics || [];
                        const i = selfCfg.mechanics.findIndex(m => m && m.type === pickedType);
                        const prev = i >= 0 ? selfCfg.mechanics[i] : null;
                        if (i >= 0) selfCfg.mechanics[i] = entry; else selfCfg.mechanics.push(entry);
                        undoGraft.push(() => {
                            if (i >= 0) { selfCfg.mechanics[i] = prev; return; }
                            const j = selfCfg.mechanics.findIndex(m => m && m.type === pickedType);
                            if (j >= 0) selfCfg.mechanics.splice(j, 1);
                        });
                    }
                }
            }
            // 偷来的钩子/效果归到一张「偷学单」：回调里发生的状态变更、落下的属性词条都自动打 @stolen 戳
            const stolenInst = {
                cardId: `mech:${pickedType || 'declarative'}`,
                card: { id: `mech:${pickedType || 'declarative'}`, owner: picked.name, label: skillLabel },
                owner: picked.name,
                holder: self,
                stolen: true,
                instId: `mech:${pickedType || 'declarative'}@${self.uid}@stolen`,
                A, B, log
            };
            const stolenFrame = Object.assign({}, frameMeta, { stolen: true, instId: stolenInst.instId, label: skillLabel });
            withAbilityFrame(stolenFrame, () => {
                const stolenDecl = { ...picked.entry, name: self.name, camp: self.camp, stolenBy: self.name, stolenFrom: picked.name };
                try {
                    withInstallScope(stolenInst, () => {
                        installDeclaredSkills(eventBus, A, B, log, [stolenDecl]);
                    });
                } finally {
                    for (const undo of undoGraft.reverse()) undo();
                }
            });
        }
        return skillLabel;
        };
        // 战报中文名由 stealOne 返回；两个都偷到就并列播一条
        const parts = [];
        if (pickedEnemy) parts.push(`敌人的【${stealOne(pickedEnemy)}】`);
        if (pickedAlly) parts.push(`同门的【${stealOne(pickedAlly)}】`);
        pushSkillAnnounce(log, self, '11门绝技', `📖 空智顿悟，偷学了${parts.join('与')}！`, { floatText: '📖', floatUid: self.uid });
    }
};

registerMechanicHandler(MECHANIC_TYPES.WU_CHI, wuChiHandler);
registerMechanicHandler(MECHANIC_TYPES.STEAL_SKILL, stealSkillHandler);

// 能量奥义·醍醐灌顶（2026-12-25 V2.0.0 自 modules/373 迁回本模块，经 registerEnergyUlt 自注册）
//   武痴 7 项正面顿悟一次性全拿一遍（不走走火入魔）
registerEnergyUlt({
    key: 'kongzhi', name: '奥义·醍醐灌顶', priority: 10,
    match: (u) => !!(u && u.isKongZhi),
    cast: (unit, ctx, api) => {
        const p = api.EU().kongzhi;
        api.addMod(unit, 'atk', { source: '奥义·醍醐灌顶', value: p.atk, ttl: 'permanent', group: 'energyUltKz', op: 'add', kind: 'growth' });
        api.addMod(unit, 'def', { source: '奥义·醍醐灌顶', value: p.def, ttl: 'permanent', group: 'energyUltKz', op: 'add', kind: 'growth' });
        api.addMod(unit, 'maxHp', { source: '奥义·醍醐灌顶', value: p.maxHp, ttl: 'permanent', group: 'energyUltKz', op: 'add', kind: 'growth' });
        api.refreshMaxHp(unit, null, '奥义·醍醐灌顶');
        const healRaw = Math.max(1, Math.round(api.getStat(unit, 'maxHp') * p.healPct));
        api.applyStatChange(unit, 'hp', healRaw, unit, '奥义·醍醐灌顶');
        setActed(unit, false);   // 恢复行动力（与武痴「恢复行动力」同口径）
        addWuChiBonus(unit, p.dodge, p.hit, p.dodgeCap);
        api.emitHpChange(unit);
        api.announce(`🧘 七项顿悟全拿：攻+${p.atk} 防+${p.def} 血+${p.maxHp} 回血 ${healRaw} 恢复行动力 闪避+${Math.round(p.dodge * 100)}% 命中+${p.hit}%`, { restoreActed: true });
        return true;
    }
});

// P0 第三批：武痴命中抵扣未命中率由本模块向 219 注册，core/246 不点名具体效果实例
registerMissChanceModifierProvider('kongzhiWuChiHit', (unit) => {
    const wb = unit ? getEffectInstance(unit, 'wuChiBonus') : null;
    const hit = (wb && wb.hit) || 0;
    return hit > 0 ? { label: '武痴·命中', value: -hit } : null;
});
