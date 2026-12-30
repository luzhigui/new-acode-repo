// modules/347-elite-sixsects-m97.js — 六大派 M97 机制弟子
// 预估字节数：约 20.4 KB（20924 字节）
// V1.10.9 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.10.8 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.10.7 | 2026-12-29 版本日志补登：对齐已抬升的 VER 1.10.7（本轮核心改动为架构迁移/拆分收口）
// V1.10.6 | 2026-12-21 太极推手回气改走 core/225 readAttackSettlement（带调用点抛错，阶段四扩展点收口）
import { isActed, isPendingDeath } from '../core/218-state-keys.js';
import { getEffectInstance, updateEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';
export const VER = 'modules/347-elite-sixsects-m97.js V1.10.9';

import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { registerSettlementHook, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { getGameData } from '../core/201-config-5v5.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, DAMAGE_TYPES, FACT_TYPES, STACK_RULES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, getStat, getBattleRng, emitHpChange, refreshMaxHp } from '../core/214-battle-shared.js';
import { canStackWith, teamOfDecl } from '../core/203-battle-utils.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { pushSkillAnnounce, pushGroupTailAnnounce, requireSkillParams, requireField, addHuiChunStack, tickHuiChun, pushFact } from './305-elite-helpers.js';

// ── 1. 武当弟子：太极推手（被攻击后 60% 反击 ×0.85，反击命中按该次伤害 25% 回血）──
export const taijiPushHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = teamOfDecl(decl, A, B);
        // 参数在 content skills.taijiPush.params（decl 只带 mechanics 条目，不含技能参数）
        const params = requireSkillParams(decl.stolenFrom || decl.name, 'taijiPush');
        const prob = params.prob;
        const dmgRatio = params.dmgRatio;
        const selfHealPct = params.selfHealPct != null ? params.selfHealPct : 0.25;

        const meta = MECHANIC_META[MECHANIC_TYPES.TAIJI_PUSH];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],   // 与鹰爪功反击同层，语义一致
            handler: (data) => {
                // 同名多实例：认本次被打的那只武当弟子，各自独立掷反击
                const self = data.target;
                if (!self || !self.alive || self.name !== decl.name) return;
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                if (isPendingDeath(self)) return;
                const attacker = data.unit;
                if (!attacker || !attacker.alive || attacker === self) return;
                if (getBattleRng().next() >= prob) return;

                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({
                    unit: self,
                    targetUid: attacker.uid,
                    reason: 'counterAttack',
                    dmgRatio,
                    actedMode: 'restore',
                    actedSnapshot: isActed(self),
                    priority: 12,
                    infoText: `<span class="gold">☯ 武当弟子太极推手反击 ${attacker.name}！（伤害×${dmgRatio}）</span>`
                });
                // 体检 fact：太极推手反击触发（此前零 fact，覆盖率/触发量统计不到）
                if (data.log) {
                    pushFact(data.log, FACT_TYPES.TAIJI_PUSH_COUNTER, { unitName: self.name, targetName: attacker.name, dmgRatio });
                }
            }
        });

        // 回血：反击命中后按该次实际伤害回 selfHealPct（2026-12-06 老板口径：不再按最大生命）。
        //   挂在反击出手自身的 AFTER_DAMAGE_APPLIED，用 _linkReason==='counterAttack' 识别本次是反击；
        //   被闪避/未命中没有伤害事件，天然不回血。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => {
                const self = data.unit;
                if (!self || !self.alive || self.name !== decl.name) return;
                if (self.state._linkReason !== 'counterAttack') return;
                // 阶段三（2026-12-21）：数值改读统一结算事实 payload.settlement（core/209）；阶段四统一经 core/225 入口
                const settlement = readAttackSettlement(data, '347 太极推手回气');
                const dmg = settlement.dmg;
                if (!dmg || dmg <= 0) return;
                if (self.hp >= self.maxHp) return;
                const heal = Math.floor(dmg * selfHealPct);
                if (heal <= 0) return;
                applyStatChange(self, 'hp', heal, self, '太极推手·回气', false, true);
                emitHpChange(self);
                if (data.log) {
                    pushFact(data.log, FACT_TYPES.TAIJI_PUSH_HEAL, { unitName: self.name, heal, dmg });
                }
                if (data.log) pushSkillAnnounce(data.log, self, '太极推手', `☯ 太极推手回气：${self.name} +${heal} 生命`, { line: false, floatText: `+${heal}`, floatUid: self.uid });
            }
        });
    }
};

// ── 2. 崆峒弟子：七伤拳（出手自损当前生命 3% + 叠层；被击叠层并额外掉血；满 7 层 ×1.69 + 回春）──
export const kongtongQiShangHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = teamOfDecl(decl, A, B);
        const params = requireSkillParams(decl.stolenFrom || decl.name, 'qiShang');
        const selfHpPct = params.selfHpPct;
        const dmgBonus = params.dmgBonus;
        const maxStacks = params.maxStacks != null ? params.maxStacks : 5;
        const fullStacksMult = params.fullStacksMult != null ? params.fullStacksMult : 1.2;
        // 回春复用唐文亮同一份参数与结算（305 共用），崆峒自己不再写一套
        const hc = requireSkillParams('唐文亮', 'huiChunShu');

        // 自损：按「扣血前」当前生命算，最少 1 点、留 1 血不死；同名多实例各自结算
        const loseSelfHp = (self, pct, label, outLog) => {
            if (!self || !self.alive || self.hp <= 1) return;
            const want = Math.max(1, Math.floor(self.hp * pct));
            const loss = Math.min(want, Math.floor(self.hp) - 1);
            if (loss <= 0) return;
            applyStatChange(self, 'hp', -loss, null, label, false, true, false, false, DAMAGE_TYPES.SELF);
            emitHpChange(self);
        };

        // 叠层（上限 5，满层保持不清零）；首次满 5 层给 1 层回春（整场只给一次）
        const addStack = (self, outLog) => {
            const before = ((getEffectInstance(self, 'kongTongQiShang') || {}).stacks || 0);
            if (before >= maxStacks) return;
            const stackDecision = canStackWith(STACK_RULES.STACK, before > 0 ? { stacks: before } : null);
            const now = Math.min(stackDecision.stacks, maxStacks);
            const ktInst = getEffectInstance(self, 'kongTongQiShang');
            if (ktInst) updateEffectInstance(self, 'kongTongQiShang', { stacks: now });
            else addEffectInstance(self, 'kongTongQiShang', { owner: self.name, label: '七伤拳叠层', stacks: now, hcGiven: false, rounds: 0 });
            if (now >= maxStacks && !(getEffectInstance(self, 'kongTongQiShang') || {}).hcGiven) {
                updateEffectInstance(self, 'kongTongQiShang', { hcGiven: true });
                addHuiChunStack(self, hc.rounds, outLog);
            }
        };

        // 出手前：自损当前生命 3% + 叠 1 层（BEFORE_ATTACK 对每个出手者都会发，必须按 data.unit 过滤）
        const metaQiShang = MECHANIC_META[MECHANIC_TYPES.KONGTONG_QI_SHANG];
        registerSettlementHook({
            when: SIGNAL_TYPES[metaQiShang.signalKeys[0]],
            priority: metaQiShang.priority[0],   // L.BEFORE_ATTACK 为空对象，无常量可用
            handler: (data) => {
                const self = data && data.unit;
                if (!self || self.name !== decl.name || !self.alive) return;
                const outLog = data.log || null;
                loseSelfHp(self, selfHpPct, '七伤拳·自损', outLog);
                addStack(self, outLog);
            }
        });

        // 本次伤害：未满层 ×(1+dmgBonus)；满 5 层再 ×fullStacksMult（合计 1.44）
        registerSettlementHook({
            when: SIGNAL_TYPES[metaQiShang.signalKeys[1]],
            priority: metaQiShang.priority[1],   // 排在唐文亮七伤拳之后，同门不同人
            handler: (data) => {
                const self = data.unit;
                if (!self || self.name !== decl.name || !self.alive) return;
                const full = (((getEffectInstance(self, 'kongTongQiShang') || {}).stacks || 0)) >= maxStacks;
                if (!data.declarations) data.declarations = [];
                data.declarations.push({
                    type: EFFECT_TYPES.DMG_MULTIPLIER,
                    value: (1 + dmgBonus) * (full ? fullStacksMult : 1),
                    source: self,
                    label: '七伤拳'
                });
            }
        });

        // 被击中：叠 1 层 + 额外损失当前生命 3%（闪避/未命中不发本信号，天然不计；自损/反伤按 data.unit 排除）
        registerSettlementHook({
            when: SIGNAL_TYPES[metaQiShang.signalKeys[2]],
            priority: metaQiShang.priority[2],
            handler: (data) => {
                const self = data && data.target;
                if (!self || self.name !== decl.name || !self.alive) return;
                if (data.unit === self) return;
                const outLog = data.log || null;
                addStack(self, outLog);
                loseSelfHp(self, selfHpPct, '七伤拳·被击反噬', outLog);
            }
        });

        // 回春：行动完那一刻结算一次（与本回合已 tick 防双回血）
        registerSettlementHook({
            when: SIGNAL_TYPES[metaQiShang.signalKeys[3]],
            priority: metaQiShang.priority[3],
            handler: () => {
                for (const u of [...((A || [])), ...((B || []))]) {
                    if (u && u.name === decl.name && u.state) u.state._hcTickedThisTurn = false;
                }
            }
        });
        registerSettlementHook({
            when: SIGNAL_TYPES[metaQiShang.signalKeys[4]],
            priority: metaQiShang.priority[4],
            handler: (data) => {
                const self = data && data.unit;
                if (!self || self.name !== decl.name || !self.alive) return;
                if (isPendingDeath(self)) return;
                if (self.state._hcTickedThisTurn) return;
                const hcInst = getEffectInstance(self, 'huiChun');
                if (!hcInst || !Array.isArray(hcInst.stacks) || hcInst.stacks.length === 0) return;
                tickHuiChun(self, hc, data.log || null);
                self.state._hcTickedThisTurn = true;
            }
        });
    }
};

// ── 3. 峨眉弟子：峨眉剑意（每次命中自身攻击永久 +2，无上限）──
export const emeiSwordIntentHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = teamOfDecl(decl, A, B);
        const params = requireSkillParams(decl.stolenFrom || decl.name, 'swordIntent');
        const atkPerHit = requireField(params, 'atkPerHit', '峨眉弟子.swordIntent');
        const defPerHit = requireField(params, 'defPerHit', '峨眉弟子.swordIntent');
        const dodgePerHit = requireField(params, 'dodgePerHit', '峨眉弟子.swordIntent') / 100;   // 内容里按百分点填，闪避规则表吃 0~1 比例
        const maxHpPerHit = requireField(params, 'maxHpPerHit', '峨眉弟子.swordIntent');

        // 闪避成长接闪避规则表（221）：210 每回合 clearEliteDodgeRules 后由本 install 重装
        if (dodgePerHit > 0) {
            registerDodgeRule((target) => (target && target.alive && (getEffectInstance(target, 'emeiSwordDodge') || {}).value) || 0);
        }

        const meta = MECHANIC_META[MECHANIC_TYPES.EMEI_SWORD_INTENT];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority,   // 与远程成长同层，语义一致
            handler: (data) => {
                // 同名多实例：认本次命中的那只峨眉弟子
                const self = data.unit;
                if (!self || !self.alive || self.name !== decl.name) return;
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                if (atkPerHit) addMod(self, 'atk', { source: '峨眉剑意', value: atkPerHit, ttl: 'permanent', group: 'emeiSword', op: 'add', kind: 'growth' });
                if (defPerHit) addMod(self, 'def', { source: '峨眉剑意', value: defPerHit, ttl: 'permanent', group: 'emeiSword', op: 'add' , kind: 'growth' });
                if (maxHpPerHit) {
                    addMod(self, 'maxHp', { source: '峨眉剑意', value: maxHpPerHit, ttl: 'permanent', group: 'emeiSword', op: 'add' , kind: 'growth' });
                    refreshMaxHp(self, null, '峨眉剑意');
                }
                if (dodgePerHit) {
                    const emeiDodge = ((getEffectInstance(self, 'emeiSwordDodge') || {}).value || 0) + dodgePerHit;
                    if (getEffectInstance(self, 'emeiSwordDodge')) updateEffectInstance(self, 'emeiSwordDodge', { value: emeiDodge });
                    else addEffectInstance(self, 'emeiSwordDodge', { owner: self.name, label: '峨眉剑意闪避', value: emeiDodge, rounds: 0 });
                }
                emitHpChange(self);
                if (data.log) {
                    const cur = (s) => Math.round(getStat(self, s) * 10) / 10;
                    pushGroupTailAnnounce(data.group, self, '峨眉剑意', `🗡️ 峨眉剑意：${self.name} 攻+${atkPerHit}/防+${defPerHit}/闪避+${params.dodgePerHit || 0}%/血上限+${maxHpPerHit}（攻 ${cur('atk')} 防 ${cur('def')} 血 ${Math.round(self.maxHp)}）`, { floatText: '🗡️', floatUid: self.uid }, data.log);
                }
            }
        });
    }
};

// ── 4. 同门同心（三个 M97 弟子共用）：开局每有 1 名同门派具名精英 → +3/+3/+30，最多 2 层，开局锁定 ──
export const sectBondHandler = {
    fields: {},
    install({ A, B, log, decl }) {
        const selfTeam = teamOfDecl(decl, A, B);
        // 同名多实例：每只存活弟子各自结算同门同心（_sectBondApplied 按单位各自记账）
        for (const self of (selfTeam || []).filter(u => u && u.alive && u.name === decl.name && u.state && !(getEffectInstance(u, 'sectBondLedger') || {}).applied)) {
            const chars = getGameData()?.characters || {};
            const selfCfg = chars[self.name] || {};
            const sect = selfCfg.sect;
            if (!sect) continue;
            // 同门口径：同门派 + 具名 + poolTier≥100（排除同为 named 的其他弟子，避免弟子互相抱团）
            const allies = (selfTeam || []).filter(u => {
                if (!u || !u.alive || u === self) return false;
                const cfg = chars[u.name];
                return !!(cfg && cfg.named && (cfg.poolTier || 0) >= 100 && cfg.sect === sect);
            });
            if (allies.length === 0) continue;
            const p = requireSkillParams(self.name, 'sectBond');
            const stacks = Math.min(p.maxStacks != null ? p.maxStacks : 2, allies.length);
            const atkGain = requireField(p, 'atkPerAlly', '峨眉弟子.sectBond') * stacks;
            const defGain = requireField(p, 'defPerAlly', '峨眉弟子.sectBond') * stacks;
            const hpGain = requireField(p, 'hpPerAlly', '峨眉弟子.sectBond') * stacks;
            if (getEffectInstance(self, 'sectBondLedger')) updateEffectInstance(self, 'sectBondLedger', { applied: true, stacks });
            else addEffectInstance(self, 'sectBondLedger', { owner: self.name, label: '同门同心', applied: true, allyGiven: false, stacks, rounds: 0 });
            if (atkGain) addMod(self, 'atk', { source: '同门同心', value: atkGain, ttl: 'permanent', group: 'sectBond', op: 'add', kind: 'passive' });
            if (defGain) addMod(self, 'def', { source: '同门同心', value: defGain, ttl: 'permanent', group: 'sectBond', op: 'add' , kind: 'passive' });
            if (hpGain) {
                addMod(self, 'maxHp', { source: '同门同心', value: hpGain, ttl: 'permanent', group: 'sectBond', op: 'add' , kind: 'passive' });
                refreshMaxHp(self, null, '同门同心');
                emitHpChange(self);
            }
            // 互惠（2026-12-08 老板口径）：场上每个同门精英各得一份 +3/+3/+30，不叠、每单位只领一次
            const eAtk = requireField(p, 'eliteAtkPerAlly', '峨眉弟子.sectBond');
            const eDef = requireField(p, 'eliteDefPerAlly', '峨眉弟子.sectBond');
            const eHp = requireField(p, 'eliteHpPerAlly', '峨眉弟子.sectBond');
            const eliteGained = [];
            for (const ally of allies) {
                if (!ally.state || (getEffectInstance(ally, 'sectBondLedger') || {}).allyGiven) continue;
                if (getEffectInstance(ally, 'sectBondLedger')) updateEffectInstance(ally, 'sectBondLedger', { allyGiven: true });
                else addEffectInstance(ally, 'sectBondLedger', { owner: ally.name, label: '同门同心·互惠', applied: false, allyGiven: true, stacks: 0, rounds: 0 });
                if (eAtk) addMod(ally, 'atk', { source: '同门同心', value: eAtk, ttl: 'permanent', group: 'sectBondAlly', op: 'add' , kind: 'passive' });
                if (eDef) addMod(ally, 'def', { source: '同门同心', value: eDef, ttl: 'permanent', group: 'sectBondAlly', op: 'add' , kind: 'passive' });
                if (eHp) {
                    addMod(ally, 'maxHp', { source: '同门同心', value: eHp, ttl: 'permanent', group: 'sectBondAlly', op: 'add' , kind: 'passive' });
                    refreshMaxHp(ally, null, '同门同心');
                    emitHpChange(ally);
                }
                eliteGained.push(ally.name);
            }
            if (log) {
                pushFact(log, FACT_TYPES.SECT_BOND, { unitName: self.name, sect, stacks, allies: allies.map(a => a.name), eliteGains: { names: eliteGained, atk: eAtk, def: eDef, hp: eHp } });
                pushSkillAnnounce(log, self, '同门同心', `🤝 同门同心：${self.name} 得同门 ${allies.map(a => a.name).join('、')} 相助，攻+${atkGain}/防+${defGain}/生命上限+${hpGain}（${stacks} 层）${eliteGained.length ? `；${eliteGained.join('、')} 各+${eAtk}/+${eDef}/+${eHp}` : ''}`);
            }
        }
    }
};

// ── 5. 少林弟子：易筋经·洗髓（回合开始回已损生命 6%；每次被命中 +2 防 / +8 生命上限，无上限）──
export const shaolinYiJinHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = teamOfDecl(decl, A, B);
        const p = requireSkillParams(decl.stolenFrom || decl.name, 'yiJinJing');
        const healPct = requireField(p, 'healLostPct', '少林弟子.yiJinJing');
        const defPerHit = requireField(p, 'defPerHit', '少林弟子.yiJinJing');
        const maxHpPerHit = requireField(p, 'maxHpPerHit', '少林弟子.yiJinJing');

        const meta = MECHANIC_META[MECHANIC_TYPES.SHAOLIN_YI_JIN];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],   // 2026-12-08 修：误写 ROUND_START(不存在)=undefined，洗髓回合回血自上线起从未触发
            priority: meta.priority[0],   // 与金脉回血同层
            handler: (data) => {
                // 同名多实例：每只存活少林弟子各自回血
                for (const self of [...((data && data.A) || []), ...((data && data.B) || [])].filter(u => u && u.alive && u.name === decl.name)) {
                    if (self.hp >= self.maxHp) continue;
                    const heal = Math.floor((self.maxHp - self.hp) * healPct);
                    if (heal <= 0) continue;
                    applyStatChange(self, 'hp', heal, self, '易筋经·洗髓', false, true);
                    emitHpChange(self);
                    if (data.log) {
                        pushFact(data.log, FACT_TYPES.SHAOLIN_YIJIN_HEAL, { unitName: self.name, heal });
                        pushSkillAnnounce(data.log, self, '易筋经·洗髓', `🧘 易筋经洗髓：${self.name} 回复 ${heal} 生命（${Math.floor(self.hp)}/${Math.floor(self.maxHp)}）`, { line: false, floatText: `+${heal}`, floatUid: self.uid });
                    }
                }
            }
        });

        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],   // 与远程/峨眉成长同层
            handler: (data) => {
                const self = data && data.target;
                if (!self || !self.alive || self.name !== decl.name) return;
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                if (defPerHit) addMod(self, 'def', { source: '易筋经·洗髓', value: defPerHit, ttl: 'permanent', group: 'shaolinYijin', op: 'add' , kind: 'growth' });
                if (maxHpPerHit) {
                    addMod(self, 'maxHp', { source: '易筋经·洗髓', value: maxHpPerHit, ttl: 'permanent', group: 'shaolinYijin', op: 'add' , kind: 'growth' });
                    refreshMaxHp(self, null, '易筋经·洗髓');
                    emitHpChange(self);
                }
                if (data.log) {
                    pushFact(data.log, FACT_TYPES.SHAOLIN_YIJIN_HARDEN, { unitName: self.name, defGain: defPerHit, maxHpGain: maxHpPerHit });
                    pushGroupTailAnnounce(data.group, self, '易筋经·洗髓', `🧘 易筋经洗髓：${self.name} 受击淬体，防御+${defPerHit}、生命上限+${maxHpPerHit}（防 ${Math.round(getStat(self, 'def'))}）`, { floatText: '🧘', floatUid: self.uid }, data.log);
                }
            }
        });
    }
};

registerMechanicHandler(MECHANIC_TYPES.TAIJI_PUSH, taijiPushHandler);
registerMechanicHandler(MECHANIC_TYPES.KONGTONG_QI_SHANG, kongtongQiShangHandler);
registerMechanicHandler(MECHANIC_TYPES.EMEI_SWORD_INTENT, emeiSwordIntentHandler);
registerMechanicHandler(MECHANIC_TYPES.SHAOLIN_YI_JIN, shaolinYiJinHandler);
