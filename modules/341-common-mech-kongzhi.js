// modules/341-common-mech-kongzhi.js — 空智（武痴 / 偷学绝技）
// 预估字节数：约 26.0 KB（26635 字节）
// V1.0.2 | 2026-11-22 偷学播报改中文技能名（原主 skills.name 优先，禁止裸枚举 bagTrap）
// V1.5.1 | 2026-12-12 偷学可偷判定改读 MECHANIC_META.stealable（表为真源，老板拍板）；处理器侧声明暂留作备份
// V1.5.3 | 2026-12-23 偷学取池补读统一机制表的组件/技能条目（stealable:true），九阳神功可偷
// V1.5.4 | 2026-12-24 顿悟成佛改为按配置 rolls 掷骰（默认2次），持续4回合
export const VER = 'modules/341-common-mech-kongzhi.js V1.5.4';

import { registerSettlementHook, eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerMechanicHandler, installMechanicByType, getMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, BUFF_TYPES, FACT_TYPES, MECHANIC_EFFECT_TYPES } from '../infra/106-battle-enums.js';
import { getBattleRng, addMod, applyStatChange, refreshMaxHp, emitHpChange, getStat , removeModsByGroup, previewHeal } from '../core/214-battle-shared.js';
import { fmtHp } from '../infra/102-core-utils.js';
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
        // 偷学残留清理（2026-12-03 老板抓：偷学的潜伏/现身爆发跨回合残留）：偷学语义=本回合全程生效，
        //   上回合偷学范遥现身挂的整场旗（_lurking/_untargetable/永久词条）在本回合开头摘掉。
        //   不走 ROUND_SCHEMA 清理表——_untargetable 是装袋(325)跨回合关押的共享字段，全局清会改坏装袋。
        //   2026-12-03 二次修：不能只信 _stolenFanYaoActive——该标记一旦漏写（历史路径/提前 return），
        //   _lurking 就再没人清，空智会整局潜伏；改为「标记为真 或 当前仍在潜伏」都清。
        if (self.state._stolenFanYaoActive || self.state._lurking) {
            self.state._lurking = false;
            self.state._untargetable = false;
            self.state._neverMiss = false;
            self.state._ignoreDodge = false;
            self.state._fanYaoRevealed = false;
            self.state._fanYaoFeudCount = 0;
            removeModsByGroup(self, 'fanYaoReveal');
            self.state._stolenFanYaoActive = false;
        }
        // 偷学残留（2026-12-07 老板抓：换偷断锤三式后还能用双面观音女装）：
        //   女装的剩余回合只在双面观音自己的回合钩子里递减，换偷后钩子没了、计数器停在 >0，
        //   空智就永久女装。偷学只保一回合 → 换偷前先清零（没偷到女装时本来就是 0，无害）。
        self.state._crossdressRounds = 0;
        self.state._crossdressRolled = false;
        // 偷学状态旗回收（2026-12-23 修）：断锤三式 install 即挂的免斩杀/锁血/单次伤上限只在偷到那回合有效，
        //   此前只清词条不摘旗 → 换偷后空智永久免疫斩杀+锁血+伤害封顶。
        self.state._immuneExecute = false;
        self.state._dmgCap = 0;
        self.state._maxHpLock = null;
        self.state._duanChuiTriggered = false;
        self.state._duanChuiN = 0;
        self.state._duanChuiM = 0;
        self.state._duanChuiCountering = false;
        self.state._lastStandTriggered = false;
        if (!self.alive) return;
        const enemy = teamOf({ A, B }, self.camp === CAMP_TYPES.ALLY ? CAMP_TYPES.ENEMY : CAMP_TYPES.ALLY);
        const gd = getGameData();
        const pool = [];
        enemy.forEach(u => {
            if (!u.alive) return;
            const cfg = gd && gd.characters && gd.characters[u.name];
            if (!cfg) return;
            // 组件/技能条目（2026-12-23 修）：九阳等挂在统一机制表 kind:'skill' 下，不在 cfg.mechanics，
            //   取池只看 mechanics 会把张无忌整片漏掉（只剩庄铮断锤）→ 统一表里 stealable:true 的一并进池
            if (cfg.skills) {
                for (const skillKey of Object.keys(cfg.skills)) {
                    const meta = MECHANIC_META[`${u.name}.${skillKey}`];
                    if (!meta || meta.stealable !== true) continue;
                    pool.push({ name: u.name, type: `${u.name}.${skillKey}`, skillKey, kind: 'skill' });
                }
            }
            if (!Array.isArray(cfg.mechanics)) return;
            cfg.mechanics.forEach(m => {
                if (!m || !m.type) return;
                // 不偷同类机制，防无限套娃
                if (m.type === MECHANIC_TYPES.WU_CHI || m.type === MECHANIC_TYPES.STEAL_SKILL) return;
                // 真源 = MECHANIC_META（2026-12-12 老板拍板「表为真源，341 改读表」）：
                //   表里 stealable:false → 不进偷学候选池。处理器侧的 stealable 声明暂作备份保留，跑稳一轮后再清。
                //   2026-12-12 翻成白名单口径：**默认不可偷**，只有显式 stealable:true 才进池。
                //   旧版「没建档就默认可偷」= 漏一条档案等于凭空多一个可偷机制（炎魔狮王/魔化谢逊
                //   曾因此进池），表补满 36/36 后改为默认拒绝，以后新增类型忘了登记也不会漏。
                if (!MECHANIC_META[m.type] || MECHANIC_META[m.type].stealable !== true) return;
                pool.push({ name: u.name, ...m });
            });
        });
        if (pool.length === 0) return;
        const picked = pool[getBattleRng().nextInt(0, pool.length - 1)];
        // 2026-11-21 老板拍板「偷学试试吧有问题优化」：机制安装按偷学者名字读参
        //   （getSkillParams/getMechanicField 都查 characters[空智]），空智自己没那些参数 = 白偷
        //   （探针实锤：偷到彭莹玉 doubleFace 当场缺参失败）。修法=把原主的 skills[type] 与
        //   mechanics 同 type 项**临时**嫁接进偷学者配置，install 读完立刻还原——
        //   不能像旧版那样永久写入，否则下一回合 buildMechanicDeclarations 会把偷过的机制
        //   当成空智自己的机制再装一遍，跨回合无限累积。
        const originCfg = gd && gd.characters && gd.characters[picked.name];
        const selfCfg = gd && gd.characters && gd.characters[self.name];
        // 战报必须写中文：原主 skills[type].name 优先（如 bagTrap→布袋），没登记名才退回通用叫法，禁止裸枚举
        const skillCfg = originCfg && originCfg.skills && originCfg.skills[picked.kind === 'skill' ? picked.skillKey : picked.type];
        // type与skills键名错位的机制（如胡青牛 huQingNiuField↔jianSiBuJiu）按type查不到段：
        // 原主skills恰只有一个带name段时用它兜真名（明教三弟子皆单技能），多段且未命中才退通用叫法
        const namedSegs = originCfg && originCfg.skills ? Object.values(originCfg.skills).filter(s => s && s.name) : [];
        const skillLabel = (skillCfg && skillCfg.name)
            || (namedSegs.length === 1 ? namedSegs[0].name : '敌方秘技');
        // 偷学词条回收白名单（2026-12-12）：被偷机制落账时 source 一般就是原主技能中文名，
        //   core/214 addMod 只给「source 命中本名单」的词条打 stealEpoch 戳 → 下回合开头精确回收，
        //   不会误伤同队空性/胖远桥给空智的永久成长。
        self.state._stealSources = [skillLabel];
        const undoGraft = [];
        if (originCfg && selfCfg) {
            if (originCfg.skills && originCfg.skills[picked.type]) {
                selfCfg.skills = selfCfg.skills || {};
                const had = Object.prototype.hasOwnProperty.call(selfCfg.skills, picked.type);
                const prev = selfCfg.skills[picked.type];
                selfCfg.skills[picked.type] = originCfg.skills[picked.type];
                undoGraft.push(() => { if (had) selfCfg.skills[picked.type] = prev; else delete selfCfg.skills[picked.type]; });
            }
            if (Array.isArray(originCfg.mechanics)) {
                const entry = originCfg.mechanics.find(m => m && m.type === picked.type);
                if (entry) {
                    selfCfg.mechanics = selfCfg.mechanics || [];
                    const i = selfCfg.mechanics.findIndex(m => m && m.type === picked.type);
                    const prev = i >= 0 ? selfCfg.mechanics[i] : null;
                    if (i >= 0) selfCfg.mechanics[i] = entry; else selfCfg.mechanics.push(entry);
                    undoGraft.push(() => {
                        if (i >= 0) { selfCfg.mechanics[i] = prev; return; }
                        const j = selfCfg.mechanics.findIndex(m => m && m.type === picked.type);
                        if (j >= 0) selfCfg.mechanics.splice(j, 1);
                    });
                }
            }
        }
        self.state._stolenHealOnHitPct = 0;
        if (picked.kind === 'skill') {
            // 组件/技能条目（九阳神功）：从原主 mechanics.onHitEffects 取 healMaxHpPct，挂到偷学者的命中回血状态上，
            //   结算由模块底部唯一 hook 处理（不每回合新增 hook，避免叠层多回）
            const hits = (originCfg && originCfg.mechanics) || [];
            let pct = 0;
            for (const m of hits) {
                const eff = m && Array.isArray(m.onHitEffects) && m.onHitEffects.find(e => e && e.type === MECHANIC_EFFECT_TYPES.ON_HIT.HEAL_MAX_HP_PCT);
                if (eff) { pct = eff.pct; break; }
            }
            if (!(pct > 0)) return;
            self.state._stolenHealOnHitPct = pct;
            self.state._stolenHealOnHitEpoch = self.state._stealEpoch || 0;
        } else {
            try {
                installMechanicByType(eventBus, picked.type, A, B, log, { ...picked, name: self.name, camp: self.camp, stolenBy: self.name, stolenFrom: picked.name });
            } finally {
                for (const undo of undoGraft.reverse()) undo();
            }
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

// 偷学命中回血（九阳神功，2026-12-23）：与 core/216 HEAL_MAX_HP_PCT 同口径（打折 + 满血溢出转永久护盾），
//   只在「偷到且未过回合」时生效（epoch 对齐）；全场只挂这一条 hook，不随偷学次数叠层。
registerSettlementHook({
    when: SIGNAL_TYPES.HIT_CONFIRMED,
    priority: L.HIT_CONFIRMED.ON_HIT,
    handler: (data) => {
        const unit = data && data.unit;
        if (!unit || !unit.alive || !unit.state) return;
        const pct = unit.state._stolenHealOnHitPct;
        if (!(pct > 0)) return;
        if (unit.state._stolenHealOnHitEpoch !== (unit.state._stealEpoch || 0)) return;
        const rawNominal = Math.floor(unit.maxHp * pct);
        const nominal = previewHeal(unit, rawNominal, true);
        const heal = previewHeal(unit, Math.min(rawNominal, Math.max(0, unit.maxHp - unit.hp)));
        if (!data.declarations) data.declarations = [];
        data.declarations.push({ type: EFFECT_TYPES.HEAL, value: rawNominal, source: unit, factType: FACT_TYPES.HEAL, auditGroup: 'nineYangHeal', auditSource: '九阳神功治疗', overflowToShield: true, overflowValue: nominal, overflowLabel: '九阳神功', overflowIcon: '☀️', factData: { unitName: unit.name, heal, hpBefore: fmtHp(unit.hp), hpAfter: fmtHp(unit.hp + heal), unitUid: unit.uid, maxHp: unit.maxHp, stacks: 1, icon: '☀️', label: '九阳神功回复', mode: 'plusTrail', anchorVerb: '回复' } });
    }
});
