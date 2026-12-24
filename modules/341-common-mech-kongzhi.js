// modules/341-common-mech-kongzhi.js — 空智（武痴 / 偷学绝技）
// 预估字节数：约 27.5 KB
// V1.5.4 | 2026-12-24 顿悟成佛改为按配置 rolls 掷骰（默认2次），持续4回合
// V1.6.0 | 2026-12-24 偷学去掉 stealable 白名单，按敌方实际可安装机制取池并统一走 core/216 安装；
//          技能只借一回合、已生效效果（女装/癫/断锤/潜伏等）跨回合延续，不再在 341 硬清状态
export const VER = 'modules/341-common-mech-kongzhi.js V1.6.0';

import { registerSettlementHook, eventBus, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler, getMechanicHandler } from '../core/219-mechanic-registry.js';
import { installDeclaredSkills } from '../core/216-skill-mechanisms.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { getBattleRng, addMod, applyStatChange, refreshMaxHp, emitHpChange } from '../core/214-battle-shared.js';
import { getGameData } from '../core/201-config-5v5-test.js';
import { pushSkillAnnounce, requireSkillParams, emitSkillActivated } from './305-elite-helpers.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';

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

export const wuChiHandler = {
    fields: {},
    install({ A, B, decl }) {
        // 武痴顿悟的闪避加成接闪避规则表（221）：210 每回合先 clearEliteDodgeRules 再重装，不会重复叠加
        registerDodgeRule((target) => (target && target.alive && target.state && target.state._wuChiDodgeBonus) || 0);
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
                    unit.state._acted = false;
                    return '恢复行动力';
                case 5:
                    // 闪避加成接 221 规则表真正生效（0~1 比例，跨回合累计，封顶 75%）
                    unit.state._wuChiDodgeBonus = Math.min(P.dodgeCap, (unit.state._wuChiDodgeBonus || 0) + P.dodgePer);
                    return '闪避+1%';
                case 6:
                    // 命中加成在 203 getMissBreakdown 里抵扣未命中率（百分点，跨回合累计）
                    unit.state._wuChiHitBonus = (unit.state._wuChiHitBonus || 0) + P.hitPer;
                    return '命中+1%';
                default:
                    unit.state._stunned = true;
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
                    self.state._stunned = false;
                }
            }
        });
    }
};

// ---------- 11门绝技：每回合安装期从敌方 mechanic 声明池偷一种装上（本回合全程生效） ----------
// 2026-12-02 修「偷学不生效」两层根因：
//   ① 原实现装在 ON_ROUND_START 钩子里，而 eventBus.emit 先 listeners.slice() 拍快照 →
//      被偷机制自带的 ON_ROUND_START 钩子当回合收不到信号；改到 install()（installFromGameData 阶段，
//      早于 prepareSoulDrain 的 ON_ROUND_START 广播）安装，钩子当回合就能吃到全部信号。
//   ② 原实现用整场级 _stolenTypes 去重，而钩子每回合 clearAll → 同一 type 只在第一次被偷那回合装一次，
//      之后重抽到直接跳过、钩子却已清空 = 白抽。install 每回合只跑一次，去重已无意义，整段删除。
export const stealSkillHandler = {
    fields: {},
    install({ A, B, log, decl }) {
        const all = allOf({ A, B });
        const self = all.find(u => u && u.name === decl.name && u.alive);
        if (!self) return;
        // 偷学回收（2026-12-12 老板抓）：偷到的永久属性（殷天正莽撞、冷谦寒铁、空性以武会友…）
        //   此前 addMod 写死 ttl:'permanent'，回合结束没人摘 →「只保一回合」实际变成整局永久收益。
        //   口径：本回合开头摘掉上一轮带 stealEpoch 戳的永久词条（武痴自身成长 group=wuChi* 除外），
        //   再把 epoch +1；本回合偷到的词条带新戳，下回合开头统一回收。戳只打在空智身上（见 core/214 addMod）。
        const reclaimStolenMods = () => {
            const next = (self.state._stealEpoch || 0) + 1;
            for (const u of all) {
                if (!u || !u._mods) continue;
                let touchedHp = false;
                for (const stat of Object.keys(u._mods)) {
                    const before = u._mods[stat];
                    const kept = before.filter(m => {
                        if (!m || m.stealEpoch == null) return true;
                        if (m.kind === 'growth') return true;   // 2026-12-23 通用化：kind=growth 全豁免，不再只认 wuChi 前缀
                        // 断锤三式成长保留（2026-12-23 修）：成长是空智用偷来的断锤自己打出来的，
                        //   不是「偷来的属性」；此前 source 撞了白名单被每回合清掉，而减半词条（'断锤三式·减半'）
                        //   没撞名一直留着 → 只扣不还、越偷越弱。
                        if (m.group === 'duanChuiGrow') return true;
                        // 2026-12-24 效果延续：已触发的断锤形态（减半）与范遥现身爆发（+100%攻）
                        //   属于技能产生后留在场上的效果，不随技能过期回收。
                        if (m.group === 'duanChuiHalve' || m.group === 'fanYaoReveal') return true;
                        return false;
                    });
                    if (kept.length !== before.length) {
                        u._mods[stat] = kept;
                        if (stat === 'maxHp') touchedHp = true;
                    }
                }
                if (touchedHp) { refreshMaxHp(u, null, '偷学回收'); emitHpChange(u); }
            }
            self.state._stealEpoch = next;
        };
        reclaimStolenMods();
        // 2026-12-24 技能/效果分离：下回合只卸载偷来的技能入口，不再硬清女装、潜伏、断锤形态等
        //   已经生效的效果状态——他们由各自效果规则跨回合延续（modules/338/337/345 全局驱动）。
        //   唯一要收的是「未触发就随技能结束」的预挂免斩杀：断锤没触发过时，下回合不应白留 _immuneExecute。
        if (!self.state._duanChuiTriggered) self.state._immuneExecute = false;
        if (!self.alive) return;
        const enemy = teamOf({ A, B }, self.camp === CAMP_TYPES.ALLY ? CAMP_TYPES.ENEMY : CAMP_TYPES.ALLY);
        const gd = getGameData();
        const DECLARATIVE_KEYS = ['onHitEffects', 'beforeDamageEffects', 'attributeMods', 'dodgeRules', 'targetRule'];
        const isInstallable = (m) => {
            if (!m) return false;
            // 只防套娃：不偷同类武痴/偷学，其余一律按「敌方实际挂了什么 + 有没有可执行实现」进池
            if (m.type === MECHANIC_TYPES.WU_CHI || m.type === MECHANIC_TYPES.STEAL_SKILL) return false;
            if (m.type) return !!getMechanicHandler(m.type);
            return DECLARATIVE_KEYS.some(k => k === 'targetRule' ? !!m[k] : (Array.isArray(m[k]) && m[k].length > 0));
        };
        const pool = [];
        enemy.forEach(u => {
            if (!u || !u.alive) return;
            const cfg = gd && gd.characters && gd.characters[u.name];
            if (!cfg || !Array.isArray(cfg.mechanics)) return;
            cfg.mechanics.forEach((m, index) => {
                if (!isInstallable(m)) return;
                pool.push({ name: u.name, index, entry: JSON.parse(JSON.stringify(m)) });
            });
        });
        if (pool.length === 0) return;
        const picked = pool[getBattleRng().nextInt(0, pool.length - 1)];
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
        let skillLabel = (pickedType && originCfg && originCfg.skills && originCfg.skills[pickedType] && originCfg.skills[pickedType].name) || '';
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
        self.state._stealSources = [skillLabel];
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
        // 统一走 core/216 安装：带 type 的机制交给注册表，九阳等声明式组件交给 onHit/beforeDamage 管线，
        //   不再为九阳在 341 单开一套状态与钩子。
        const stolenDecl = { ...picked.entry, name: self.name, camp: self.camp, stolenBy: self.name, stolenFrom: picked.name };
        try {
            installDeclaredSkills(eventBus, A, B, log, [stolenDecl]);
        } finally {
            for (const undo of undoGraft.reverse()) undo();
        }
        // 阶段 B2（2026-12-13）：偷学「真的嫁接完成」这一刻推技能发动（try 正常走完才算成功，抛错不会到这里）
        if ((typeof process !== 'undefined' && process.env.B2_INSTRUMENT)) console.error(`[发] kongZhiSteal ${self.name}`);
        emitSkillActivated(self, 'kongZhiSteal', log);
        // 战报必须写中文已在上方求好（skillLabel），此处只负责播报
        pushSkillAnnounce(log, self, '11门绝技', `📖 空智顿悟，偷学了敌人的【${skillLabel}】！`, { floatText: '📖', floatUid: self.uid });
    }
};

registerMechanicHandler(MECHANIC_TYPES.WU_CHI, wuChiHandler);
registerMechanicHandler(MECHANIC_TYPES.STEAL_SKILL, stealSkillHandler);
