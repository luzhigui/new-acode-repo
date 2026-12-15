// modules/347-elite-sixsects-m97.js — 六大派 M97 机制弟子
//   武当弟子·太极推手（被攻击 60% 反击 ×0.85，近战/远程均可，反击命中按该次伤害 50% 回血）
//   崆峒弟子·七伤拳（出手自损当前生命 3% 并叠层，满 7 层伤害×1.69，满层一次性给 1 层回春）
//   峨眉弟子·峨眉剑意（命中自身 攻+1/防+1/闪避+1%/血上限+2.5，无上限）
// V1.1.0 | 2026-11-30 三个 M97 弟子加强：崆峒 3%→5%/×1.3→×1.5；峨眉 +1→+2 攻；武当 30%→50%/×0.6→×0.8 + 反击成功回 3% 血
// V1.2.0 | 2026-12-02 ① 武当改为任意攻击都可反击（去掉近战限制）；② 峨眉改为命中成长四属性
//   （攻+1/防+1/闪避+1%/血上限+2.5），闪避走 221 闪避规则表；三个弟子职业全部改随机（content 去职业 tag）。
// V1.3.0 | 2026-12-02 崆峒七伤拳重做：自损改当前生命 3%、伤害×1.3；出手/被击各叠 1 层（上限 7、满层保持），
//   满 7 层再 ×1.3（合计 ×1.69）；满层一次性给 1 层回春术（复用 305 共用结算）；被击额外损失当前生命 3%。
// V1.6.0 | 2026-12-07 新增少林弟子·易筋经·洗髓：回合开始回复已损生命 6%；每次被命中永久 +2 防 / +8 生命上限（无上限）。
// V1.5.0 | 2026-12-06 新增「同门同心」（方案A）：三个 M97 弟子开局时同队每有 1 名同门派具名精英（named 且 poolTier≥100），
//   自身 +3 攻/+3 防/+30 生命上限，最多 2 层；开局锁定、同门阵亡不撤销；不消耗随机数。
// V1.4.2 | 2026-12-06 武当弟子回血 30%→50%（按反击实际伤害；content selfHealPct 同步）。
// V1.4.1 | 2026-12-06 武当弟子：回血由「最大生命 3%」改为「该次反击实际伤害的 30%」（老板口径，反击系数 ×0.85 不动）；
//   回血挂反击命中后的 AFTER_DAMAGE_APPLIED（_linkReason==='counterAttack'），被闪避不回；
//   另补 TAIJI_PUSH_COUNTER / TAIJI_PUSH_HEAL 两条 fact，供体检统计触发与回血（此前零 fact）。
// V1.8.0 | 2026-12-09 崆峒七伤拳：层数上限 7→5，非满层 ×1.3→×1.2、满层额外系数 1.3→1.2（满层合计 ×1.44），回春提前到 5 层
// V1.7.0 | 2026-12-08 同门同心加强+互惠：弟子每同门 +6/+6/+60（仍封顶 2 层）；同场每个同门精英各得 +3/+3/+30（不叠、每单位只领一次）
// V1.9.0 | 2026-12-14 峨眉剑意 / 易筋经洗髓（受击淬体）播报由「只飘字(line:false)」改为落战报行：
//   改用 pushGroupTailAnnounce 打进攻击组尾部（tailEntry），避免 407 把 SKILL_ANNOUNCE 当报幕提到组首。
export const VER = 'modules/347-elite-sixsects-m97.js V1.9.0';

import { registerSettlementHook, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { getGameData } from '../core/201-config-5v5-test.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, DAMAGE_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { addMod, applyStatChange, getStat, getBattleRng, emitHpChange, refreshMaxHp } from '../core/214-battle-shared.js';
import { registerDodgeRule } from '../core/221-registry-dodge.js';
import { pushSkillAnnounce, pushGroupTailAnnounce, requireSkillParams, addHuiChunStack, tickHuiChun, pushFact } from './305-elite-helpers.js';

// ── 1. 武当弟子：太极推手（被攻击后 60% 反击 ×0.85，反击命中按该次伤害 50% 回血）──
export const taijiPushHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        // 参数在 content skills.taijiPush.params（decl 只带 mechanics 条目，不含技能参数）
        const params = requireSkillParams(decl.stolenFrom || decl.name, 'taijiPush');
        const prob = params.prob;
        const dmgRatio = params.dmgRatio;
        const selfHealPct = params.selfHealPct != null ? params.selfHealPct : 0.50;

        const meta = MECHANIC_META[MECHANIC_TYPES.TAIJI_PUSH];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],   // 与鹰爪功反击同层，语义一致
            handler: (data) => {
                if (data.target !== self || !self.alive) return;
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                if (self.state._pendingDeath) return;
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
                    actedSnapshot: self.state._acted,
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
                if (data.unit !== self || !self.alive) return;
                if (self.state._linkReason !== 'counterAttack') return;
                if (!data.dmg || data.dmg <= 0) return;
                if (self.hp >= self.maxHp) return;
                const heal = Math.floor(data.dmg * selfHealPct);
                if (heal <= 0) return;
                applyStatChange(self, 'hp', heal, self, '太极推手·回气', false, true);
                emitHpChange(self);
                if (data.log) {
                    pushFact(data.log, FACT_TYPES.TAIJI_PUSH_HEAL, { unitName: self.name, heal, dmg: data.dmg });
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
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const params = requireSkillParams(decl.stolenFrom || decl.name, 'qiShang');
        const selfHpPct = params.selfHpPct;
        const dmgBonus = params.dmgBonus;
        const maxStacks = params.maxStacks != null ? params.maxStacks : 5;
        const fullStacksMult = params.fullStacksMult != null ? params.fullStacksMult : 1.2;
        // 回春复用唐文亮同一份参数与结算（305 共用），崆峒自己不再写一套
        const hc = requireSkillParams('唐文亮', 'huiChunShu');

        // 自损：按「扣血前」当前生命算，最少 1 点、留 1 血不死
        const loseSelfHp = (pct, label, outLog) => {
            if (!self.alive || self.hp <= 1) return;
            const want = Math.max(1, Math.floor(self.hp * pct));
            const loss = Math.min(want, Math.floor(self.hp) - 1);
            if (loss <= 0) return;
            applyStatChange(self, 'hp', -loss, null, label, false, true, false, false, DAMAGE_TYPES.SELF);
            emitHpChange(self);
        };

        // 叠层（上限 5，满层保持不清零）；首次满 5 层给 1 层回春（整场只给一次）
        const addStack = (outLog) => {
            const before = self.state._ktStacks || 0;
            if (before >= maxStacks) return;
            const now = before + 1;
            self.state._ktStacks = now;
            if (now >= maxStacks && !self.state._ktHcGiven) {
                self.state._ktHcGiven = true;
                addHuiChunStack(self, hc.rounds, outLog);
            }
        };

        // 出手前：自损当前生命 3% + 叠 1 层（BEFORE_ATTACK 对每个出手者都会发，必须按 data.unit 过滤）
        const metaQiShang = MECHANIC_META[MECHANIC_TYPES.KONGTONG_QI_SHANG];
        registerSettlementHook({
            when: SIGNAL_TYPES[metaQiShang.signalKeys[0]],
            priority: metaQiShang.priority[0],   // L.BEFORE_ATTACK 为空对象，无常量可用
            handler: (data) => {
                if (!data || data.unit !== self || !self.alive) return;
                const outLog = data.log || null;
                loseSelfHp(selfHpPct, '七伤拳·自损', outLog);
                addStack(outLog);
            }
        });

        // 本次伤害：未满层 ×(1+dmgBonus)；满 5 层再 ×fullStacksMult（合计 1.44）
        registerSettlementHook({
            when: SIGNAL_TYPES[metaQiShang.signalKeys[1]],
            priority: metaQiShang.priority[1],   // 排在唐文亮七伤拳之后，同门不同人
            handler: (data) => {
                if (data.unit !== self || !self.alive) return;
                const full = (self.state._ktStacks || 0) >= maxStacks;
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
                if (!data || data.target !== self || !self.alive) return;
                if (data.unit === self) return;
                const outLog = data.log || null;
                addStack(outLog);
                loseSelfHp(selfHpPct, '七伤拳·被击反噬', outLog);
            }
        });

        // 回春：行动完那一刻结算一次（与本回合已 tick 防双回血）
        registerSettlementHook({
            when: SIGNAL_TYPES[metaQiShang.signalKeys[3]],
            priority: metaQiShang.priority[3],
            handler: () => { self.state._hcTickedThisTurn = false; }
        });
        registerSettlementHook({
            when: SIGNAL_TYPES[metaQiShang.signalKeys[4]],
            priority: metaQiShang.priority[4],
            handler: (data) => {
                if (!data || data.unit !== self || !self.alive) return;
                if (self.state._pendingDeath) return;
                if (self.state._hcTickedThisTurn) return;
                if (!Array.isArray(self.state._hcStacks) || self.state._hcStacks.length === 0) return;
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
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const params = requireSkillParams(decl.stolenFrom || decl.name, 'swordIntent');
        const atkPerHit = params.atkPerHit || 0;
        const defPerHit = params.defPerHit || 0;
        const dodgePerHit = (params.dodgePerHit || 0) / 100;   // 内容里按百分点填，闪避规则表吃 0~1 比例
        const maxHpPerHit = params.maxHpPerHit || 0;

        // 闪避成长接闪避规则表（221）：210 每回合 clearEliteDodgeRules 后由本 install 重装
        if (dodgePerHit > 0) {
            registerDodgeRule((target) => (target && target.alive && target.state && target.state._emeiSwordDodge) || 0);
        }

        const meta = MECHANIC_META[MECHANIC_TYPES.EMEI_SWORD_INTENT];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority,   // 与远程成长同层，语义一致
            handler: (data) => {
                if (data.unit !== self || !self.alive) return;
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                if (atkPerHit) addMod(self, 'atk', { source: '峨眉剑意', value: atkPerHit, ttl: 'permanent', group: 'emeiSword', op: 'add' });
                if (defPerHit) addMod(self, 'def', { source: '峨眉剑意', value: defPerHit, ttl: 'permanent', group: 'emeiSword', op: 'add' });
                if (maxHpPerHit) {
                    addMod(self, 'maxHp', { source: '峨眉剑意', value: maxHpPerHit, ttl: 'permanent', group: 'emeiSword', op: 'add' });
                    refreshMaxHp(self, null, '峨眉剑意');
                }
                if (dodgePerHit) self.state._emeiSwordDodge = (self.state._emeiSwordDodge || 0) + dodgePerHit;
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
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self || !self.state || self.state._sectBondApplied) return;
        const chars = getGameData()?.characters || {};
        const selfCfg = chars[self.name] || {};
        const sect = selfCfg.sect;
        if (!sect) return;
        // 同门口径：同门派 + 具名 + poolTier≥100（排除同为 named 的其他弟子，避免弟子互相抱团）
        const allies = (selfTeam || []).filter(u => {
            if (!u || !u.alive || u === self) return false;
            const cfg = chars[u.name];
            return !!(cfg && cfg.named && (cfg.poolTier || 0) >= 100 && cfg.sect === sect);
        });
        if (allies.length === 0) return;
        const p = requireSkillParams(self.name, 'sectBond');
        const stacks = Math.min(p.maxStacks != null ? p.maxStacks : 2, allies.length);
        const atkGain = (p.atkPerAlly || 0) * stacks;
        const defGain = (p.defPerAlly || 0) * stacks;
        const hpGain = (p.hpPerAlly || 0) * stacks;
        self.state._sectBondApplied = true;
        self.state._sectBondStacks = stacks;
        if (atkGain) addMod(self, 'atk', { source: '同门同心', value: atkGain, ttl: 'permanent', group: 'sectBond', op: 'add' });
        if (defGain) addMod(self, 'def', { source: '同门同心', value: defGain, ttl: 'permanent', group: 'sectBond', op: 'add' });
        if (hpGain) {
            addMod(self, 'maxHp', { source: '同门同心', value: hpGain, ttl: 'permanent', group: 'sectBond', op: 'add' });
            refreshMaxHp(self, null, '同门同心');
            emitHpChange(self);
        }
        // 互惠（2026-12-08 老板口径）：场上每个同门精英各得一份 +3/+3/+30，不叠、每单位只领一次
        const eAtk = p.eliteAtkPerAlly || 0;
        const eDef = p.eliteDefPerAlly || 0;
        const eHp = p.eliteHpPerAlly || 0;
        const eliteGained = [];
        for (const ally of allies) {
            if (!ally.state || ally.state._sectBondAllyGiven) continue;
            ally.state._sectBondAllyGiven = true;
            if (eAtk) addMod(ally, 'atk', { source: '同门同心', value: eAtk, ttl: 'permanent', group: 'sectBondAlly', op: 'add' });
            if (eDef) addMod(ally, 'def', { source: '同门同心', value: eDef, ttl: 'permanent', group: 'sectBondAlly', op: 'add' });
            if (eHp) {
                addMod(ally, 'maxHp', { source: '同门同心', value: eHp, ttl: 'permanent', group: 'sectBondAlly', op: 'add' });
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
};

// ── 5. 少林弟子：易筋经·洗髓（回合开始回已损生命 6%；每次被命中 +2 防 / +8 生命上限，无上限）──
export const shaolinYiJinHandler = {
    fields: {},
    install({ A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        const self = (selfTeam || []).find(u => u && u.alive && u.name === decl.name);
        if (!self) return;
        const p = requireSkillParams(decl.stolenFrom || decl.name, 'yiJinJing');
        const healPct = p.healLostPct != null ? p.healLostPct : 0.06;
        const defPerHit = p.defPerHit || 0;
        const maxHpPerHit = p.maxHpPerHit || 0;

        const meta = MECHANIC_META[MECHANIC_TYPES.SHAOLIN_YI_JIN];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],   // 2026-12-08 修：误写 ROUND_START(不存在)=undefined，洗髓回合回血自上线起从未触发
            priority: meta.priority[0],   // 与金脉回血同层
            handler: (data) => {
                if (!self.alive || self.hp >= self.maxHp) return;
                const heal = Math.floor((self.maxHp - self.hp) * healPct);
                if (heal <= 0) return;
                applyStatChange(self, 'hp', heal, self, '易筋经·洗髓', false, true);
                emitHpChange(self);
                if (data.log) {
                    pushFact(data.log, FACT_TYPES.SHAOLIN_YIJIN_HEAL, { unitName: self.name, heal });
                    pushSkillAnnounce(data.log, self, '易筋经·洗髓', `🧘 易筋经洗髓：${self.name} 回复 ${heal} 生命（${Math.floor(self.hp)}/${Math.floor(self.maxHp)}）`, { line: false, floatText: `+${heal}`, floatUid: self.uid });
                }
            }
        });

        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],   // 与远程/峨眉成长同层
            handler: (data) => {
                if (data.target !== self || !self.alive) return;
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                if (defPerHit) addMod(self, 'def', { source: '易筋经·洗髓', value: defPerHit, ttl: 'permanent', group: 'shaolinYijin', op: 'add' });
                if (maxHpPerHit) {
                    addMod(self, 'maxHp', { source: '易筋经·洗髓', value: maxHpPerHit, ttl: 'permanent', group: 'shaolinYijin', op: 'add' });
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
registerMechanicHandler(MECHANIC_TYPES.SECT_BOND, sectBondHandler);
registerMechanicHandler(MECHANIC_TYPES.SHAOLIN_YI_JIN, shaolinYiJinHandler);
