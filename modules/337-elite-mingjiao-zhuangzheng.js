// modules/337-elite-mingjiao-zhuangzheng.js — 明教·天鹰教 庄铮「断锤三式」
// 预估字节数：约 22.2 KB
export const VER = 'modules/337-elite-mingjiao-zhuangzheng.js V1.1.0';

import { processUnitAttack } from '../core/209-battle-attack.js';
import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { registerMechanicHandler } from '../core/219-mechanic-registry.js';
import { SIGNAL_TYPES, MECHANIC_TYPES, MECHANIC_META, CAMP_TYPES, SKILL_CUE_KINDS, STATE_CHANGE_TYPES, DAMAGE_TYPES, ROLE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { applyLastStandBonus } from './355-team-hex-bonuses.js';
import { hasBuff, teamOf, enemyTeamOf, teamOfDecl } from '../core/203-battle-utils.js';
import { isCCImmune } from '../core/218-state-keys.js';
import { applyStatChange, addMod, getStat, refreshMaxHp } from '../core/214-battle-shared.js';
import { getRoleBonus } from '../core/202-unit.js';
import { canBeTargeted } from '../core/203-battle-utils.js';

import { pushSkillAnnounce, pushGroupTailAnnounce, requireSkillParams, emitHpChange } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';

export const duanChuiHandler = {
    fields: {},
    install({ eventBus, A, B, decl }) {
        const selfTeam = teamOfDecl(decl, A, B);
        const selves = (selfTeam || []).filter(u => u.alive && u.name === decl.name);
        const meta = MECHANIC_META[MECHANIC_TYPES.DUAN_CHUI];
        const allUnits = [...(A || []), ...(B || [])];
        // 偷学后技能过期、但断锤形态已触发并留在场上的单位：仍需全局成长钩子继续驱动「每次出手 +N/+M、血 -selfCost」
        const anyoneTriggered = allUnits.some(u => u && u.state && u.state._duanChuiTriggered);
        if (selves.length === 0 && !anyoneTriggered) return;
        const baseParams = requireSkillParams(decl.stolenFrom || decl.name, 'duanChui');
        const baseSelfCost = baseParams.selfCost;
        // 同名多实例（众志成城补员召出第二只庄铮等）：每只各自装一份钩子，按 uid/对象守卫，互不抢占
        for (const self of selves) {
        // 2026-12-01 老板报：庄铮被战士斩杀时日志仍写「直接击杀/阵亡」、不死也没提示。
        //   断锤三式的斩杀免疫必须开场就挂（原来只在 triggerDuanChui 里挂，第一次斩杀已经判死才补，来不及）；
        //   提前挂后 core/203 getExecuteBlockReason 直接拦下，日志改走「无视了斩杀」，不再出现阵亡文案。
        self.state._immuneExecute = true;
        // 霸体（_ctrlImmune）不在这里挂：它属于「断锤形态整套免疫」，由 triggerDuanChui 触发时 Object.assign 挂（见下方）。
        //   2026-12-03 老板报：48 血未触发断锤却免疫嘲讽/控制——V1.0.16 提前挂 _immuneExecute 时顺手带了 _ctrlImmune，已删回。

        const params = baseParams;
        const keepHp = params.keepHp;
        const cap = params.cap;
        const selfCost = params.selfCost;
        // 触发瞬间的攻击力保留比例（0.5 = 减半）。旧代码写死 atkNow / 2，2026-11-08 参数化，数值不变。
        const atkHalfRatio = params.atkHalfRatio;
        if (atkHalfRatio == null) throw new Error(`缺技能参数: ${decl.name}.duanChui.atkHalfRatio`);
        // 2026-11-18 老板拍板：触发瞬间防御同样减半（减掉的量记为 M），此后每次出手 +M。
        const defHalfRatio = params.defHalfRatio;
        if (defHalfRatio == null) throw new Error(`缺技能参数: ${decl.name}.duanChui.defHalfRatio`);

        // 不死触发（供普通伤害与白骨爪两条管线共用）。调用前 self 必须仍存活、且尚未触发。
        //   白骨爪走 core/217 独立结算、不发 BEFORE_DAMAGE_APPLY，所以不能只靠那个钩子。
        const triggerDuanChui = () => {
            // 2026-11-12 老板拍板：触发瞬间 maxHp 锁到 keepHp（8 点），面板显示 8/8，而不是 8/162。
            //   上限锁走绝对值字段（core/214 getStat 直接返回），不写差值 add 词条：
            //   差值会把锁定时生效的 ttl:'round' 词条（carry 的 +maxHp 等）算进去，
            //   回合末清临时词条后 base+差值 落到负数、被 refreshMaxHp 夹到 1 —— 就是「carry 结束后没回到 8」。
            //   绝对值锁无视词条增删，carry 在不在都恒等于 keepHp。
            //   refreshMaxHp 的等比缩会把 hp 按 (8/原上限) 缩到 <8，随后再拉一次到 keepHp——两步顺序不能反。
            // 2026-12-02 老板拍板「同时触发」口径（15:44 二次纠偏）：+30 战士加成是背水一战自己的
            //   触发效果，断锤不自发光（v1 首修只查 buff 在场=背水提前触发过的局会二次吃战士加成，
            //   老板否）。终版三案：
            //   - 背水没触发过 + 团队背水在场 + 不死触发 = 机缘巧合同刀：锁抬 keepHp+30
            //     （refreshMaxHp 上限上升分支按绝对差补血 → 满血），背水整份触发包由 core/204
            //     force 代触发落账，_lastStandTriggered 照常落标记=战士加成全 battle 只吃一笔。
            //   - 背水提前触发过：门不过，锁保持 keepHp，不死纯不死。
            //   - 没背水：锁 keepHp。
            const lastStandPending = Array.isArray(selfTeam?._activeBuffs)
                && hasBuff(selfTeam._activeBuffs, BUFF_TYPES.LAST_STAND)
                && !self.state._lastStandTriggered;
            self.state._maxHpLock = lastStandPending ? keepHp + getRoleBonus(ROLE_TYPES.WARRIOR).maxHp : keepHp;
            refreshMaxHp(self, null, '断锤三式·锁血', { bypassHealGuard: true });   // 保命本体绕禁疗
            // 保命落血：上限带加成（carry 等）时等比缩后血量可能 > keepHp，必须双向收到 keepHp，否则违背「保留 keepHp 点生命」
            if (Math.abs(self.hp - keepHp) > 1e-6) applyStatChange(self, 'hp', keepHp - self.hp, null, '断锤保命', false, false);
            if (lastStandPending) {
                // 二刷 refreshMaxHp：锁 keepHp→keepHp+30 走上限上升分支按绝对差补 30 血（补满），
                //   数值跟 keepHp 实时取值，不再写死 6/36（2026-12-23 修）。
                refreshMaxHp(self, null, '断锤·不死+背水', { bypassHealGuard: true });   // 保命本体绕禁疗
                // 背水一战同刀代触发：满血后过不了自然阈值门，force 直调 core/204 落整份触发包
                //   （攻乘/防乘/战士一次/takenMul/标记）。log=null：自然触发播报走不了，可见性由
                //   断锤 immune 行的 reason 文案补（见 BEFORE_DAMAGE_APPLY 调用点）。
                applyLastStandBonus(self, selfTeam, selfTeam._activeBuffs, null, { force: true });
            }
            self.state._duanChuiTriggered = true;
            self.state._dmgCap = cap;
            // 断锤形态整套免疫（2026-11-11 老板拍板，2026-11-18 调整）：
            //   _ctrlImmune    霸体免疫眩晕（组四订阅 STUNNED 清 _stunned）
            //   _neverMiss     必中（不未命中）
            //   _ignoreDodge   必中（不被闪避；对方不闪避 → 闪避反击链断）
            //   _immuneExecute 免疫斩杀（core/203 getExecuteBlockReason / modules/310 白骨爪斩杀 已读）
            //   _immunePoison  免疫毒素（2026-11-18 老板拍板加回；消费点 core/216 挂毒 / 331 dotTick / 319 寒毒 / 339 蹦蹦寒毒）
            // 2026-11-18 老板拍板删 _immuneClaw：该字段全仓无人读取（旧注释称 modules/310 读，实际 310 读的是 _immuneExecute），
            //   白骨爪改为「照样连击、每爪只 1 点」，由 _dmgCap 在 core/217 落地时截断，可被连击磨死。
            Object.assign(self.state, {
                _ctrlImmune: true,
                _neverMiss: true,
                _ignoreDodge: true,
                _immuneExecute: true,
                _immunePoison: true
            });
            // 触发瞬间清掉已挂的眩晕：_ctrlImmune 只拦后续施加，不会治已有的 _stunned；
            //   不清的话反手 processUnitAttack 会被 isControlled 挡住（STUN_SKIP → 返回 false），
            //   实机表现就是「断锤反击未产出」告警（2026-11-22 修）。
            self.state._stunned = false;
            // 触发瞬间攻击力真减半：N = 当前 getStat(atk) 的一半（不取整），写入 -N 使减半后恰为原值一半
            //   （29.4 → 14.7）；此后每次出手 +N 递增（14.7 → 29.4 → 44.1）。取整只在显示层，不在计算里截断。
            const atkNow = getStat(self, 'atk');
            const n = atkNow * atkHalfRatio;
            if (n > 0) {
                addMod(self, 'atk', { source: '断锤三式·减半', value: -n, ttl: 'permanent', group: 'duanChuiHalve', op: 'add' , kind: 'mechanic' });
                self.state._duanChuiN = n;
            }
            // 防御同口径减半：M = 当前 def 的一半，此后每次出手 +M（与攻击 N 同一套成长节奏）
            const defNow = getStat(self, 'def');
            const m = defNow * defHalfRatio;
            if (m > 0) {
                addMod(self, 'def', { source: '断锤三式·减半', value: -m, ttl: 'permanent', group: 'duanChuiHalve', op: 'add' , kind: 'mechanic' });
                self.state._duanChuiM = m;
            }
            // 演出：攻击数字被剥走一半往上飘（fx/619），只表现，减半数值仍以上面 addMod 为准
            // 日志不在这里推（2026-11-13 老板拍板修正顺位）：BEFORE_DAMAGE_APPLY 时 IMMUNE fact 还没落账，
            //   pushSkillAnnounce 会排到 IMMUNE 前面 → 读起来像「还没被打就提示锤裂」。
            //   挪到 AFTER_ATTACK_IMMUNE（IMMUNE fact 已 push、反击 extraRequests 还未 push），
            //   顺位自然变成 IMMUNE → SKILL_ANNOUNCE → 反击攻击组。
            self.state._duanChuiHalveCue = (self.pos != null && n > 0)
                ? { kind: SKILL_CUE_KINDS.ATK_HALVE, unit: { uid: self.uid, camp: self.camp, pos: self.pos }, amount: n }
                : null;
            return lastStandPending;
        };

        // ① 首击保命：先把血收到 keepHp，再挂 _dmgCap —— 顺序反了会把自己这一收截成只掉 cap 点。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => {
                if (data.target !== self || !self.alive) return;
                if (self.state._duanChuiTriggered) {
                    // 自愈（2026-11-20）：触发标记在、单次上限丢了 → 补回 cap。否则后续每击按原伤害掉血，
                    //   实机出现「庄铮 8.1 → 4」这种一次掉 4 点的情况。
                    if (!(self.state._dmgCap > 0)) self.state._dmgCap = cap;
                    return;
                }
                if (self.hp - data.dmg > 0) return;
                // 拒绝回血/吸血不额外挂标记：_dmgCap > 0 已由 core/214 拦正向治疗；
                //   姐姐附身 isHeal=false 不受拦，仍可加血 → 组五按契约回退到 keepHp。
                const lastStandCombo = triggerDuanChui();
                data.declarations.push({ immune: true, absorb: 'immune', reason: lastStandCombo
                    ? `🔨 断锤三式：${self.name} 屹立不倒（背水一战同刀触发，血锁 ${fmtNum(keepHp)}+${fmtNum(getRoleBonus(ROLE_TYPES.WARRIOR).maxHp)}=${fmtNum(keepHp + getRoleBonus(ROLE_TYPES.WARRIOR).maxHp)}）`
                    : `🔨 断锤三式：${self.name} 屹立不倒` });
            }
        });

        // ①-白骨爪保命（2026-11-18 老板拍板）：白骨爪走 core/217 独立结算，不发 BEFORE_DAMAGE_APPLY，
        //   旧实现里庄铮会在「首爪致死」时被直接打死、断锤根本触发不了（实测第4关 52% 的死亡都属于这一类）。
        //   这里挂在「先广播后扣血」的 CLAW_HIT_APPLIED 上，致死时把本爪整爪减伤掉（reduce 拉满），
        //   再由 triggerDuanChui 把血收到 keepHp；此后每爪由 _dmgCap 截到 1 点，可被连击磨死。
        //   白骨爪分支不触发反手（连击中插反击会打断链条），与普通伤害分支的差异仅此一处。
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[1]], meta.priority[1], (data) => {
            if (!data || data.target !== self || !self.alive) return;
            if (self.state._duanChuiTriggered) {
                if (!(self.state._dmgCap > 0)) self.state._dmgCap = cap;   // 同上：上限丢失自愈
                return;
            }
            if (self.hp - data.dmg > 0) return;
            triggerDuanChui();
            data.reduce = Math.max(data.reduce || 0, data.dmg);
            self.state._duanChuiHalveCue = null;   // 白骨爪不经过 AFTER_ATTACK_IMMUNE，cue 不会被消费，清掉免得残留
        });

        // ①-斩杀保命（2026-11-18 补）：战士斩杀走 EXECUTE→killUnit，不是一次伤害、不经 BEFORE_DAMAGE_APPLY，
        //   未触发断锤时会被直接清零（实机：庄铮被素问打到 5.8 血，紧接「战士斩杀」当场带走，断锤一次没触发）。
        //   这里把本次斩杀拦下，照常走 triggerDuanChui 保命（收血到 keepHp + 挂免疫/减半）；
        //   不反手，与白骨爪分支同口径（斩杀在结算管线内部，插反手会打乱本击的账）。
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[2]], meta.priority[2], (data) => {
            if (!data || data.target !== self || !self.alive) return;
            if (self.state._duanChuiTriggered) return;
            triggerDuanChui();
            self.state._duanChuiHalveCue = null;   // 同上：不走 AFTER_ATTACK_IMMUNE，cue 不会被消费
            data.cancelled = true;
            data.reason = `🔨 断锤三式：${self.name} 屹立不倒，保留 ${fmtNum(self.state._maxHpLock != null ? self.state._maxHpLock : keepHp)} 点生命（攻击减半）`;
        });

        // ①-反击：只在免疫分支（保命那一下必然走这里），锁攻击者为目标直接出手一次。
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[3]],
            priority: meta.priority[3],
            handler: (data) => {
                if (data.target !== self || !data.unit || data.unit.name === self.name) return;
                if (!self.state._duanChuiTriggered || self.state._duanChuiCountering || !self.alive) return;
                // 顺位修正（2026-11-13）：IMMUNE fact 已在 core/209 免疫分支落账，此处推 SKILL_ANNOUNCE，
                //   紧跟在 IMMUNE 之后、反击之前。去掉 needsSeparator——IMMUNE 已是独立的攻击组，
                //   中间再插分隔符会显得「提示被切断」。
                const halveCue = self.state._duanChuiHalveCue;
                self.state._duanChuiHalveCue = null;
                pushSkillAnnounce(data.log, self, '断锤三式', `${self.name} 锤裂人未倒——保留 ${fmtNum(self.state._maxHpLock != null ? self.state._maxHpLock : keepHp)} 点生命，攻击减半（N=${fmtNum(self.state._duanChuiN || 0)}）！`, { cue: halveCue, voiceCue: { name: '庄铮', event: 'undying' } });
                const attacker = data.unit;
                if (!attacker.alive || attacker.state._pendingDeath) return;
                // 设计内不可选中的攻击者（范遥潜伏 _untargetable / 附身 / 飞天）打完仍无法被锁定，
                //   反击本就该空过——静默返回，别落成「反击未产出」告警（2026-11-29 修）。
                if (!canBeTargeted(attacker)) return;
                const myTeam = teamOf(self, data.A, data.B);
                const foeTeam = enemyTeamOf(self, data.A, data.B);
                const actedBefore = self.state._acted;
                self.state._duanChuiCountering = true;
                self.state._isLinkAttack = true;
                self.state._linkReason = 'counterAttack';
                self.state._acted = false;   // 已行动过也要能反手（被动出手不消耗行动权）
                try {
                    // 返回 false = 没产出攻击组（已死/受控/飞天/锁定目标不可选），日志里就会“免疫公告后直接跳下一击”。
                    //   只在失败时告警，正常运行零噪音，便于下次复现时一眼看出是哪条 early-return。
                    // T-ZZ-337（2026-11-27 老板「把残留处理掉」）：癫/混乱会让同阵营单位打到庄铮，
                    //   反击锁定池原样只给敌阵，同阵营攻击方的 uid 永远找不到 → EMPTY_TARGET『锁定目标已阵亡』误判+反击静默。
                    //   按「谁打我反谁」口径：锁定池随攻击方阵营走（同阵营→己方队伍里找攻击方）。
                    const counterPool = attacker.camp === self.camp ? myTeam : foeTeam;
                    const ok = processUnitAttack(self, myTeam, counterPool, data.log, data.A, data.B, data.state, null, attacker.uid);
                    if (!ok) {
                        console.warn('[337] 断锤反击未产出：',
                            'self.alive=' + self.alive, 'hp=' + self.hp,
                            '_pendingDeath=' + self.state._pendingDeath,
                            'attacker=' + attacker.name, 'attacker.alive=' + attacker.alive,
                            'attacker._pendingDeath=' + attacker.state._pendingDeath);
                    }
                } finally {
                    self.state._isLinkAttack = false;
                    self.state._linkReason = null;
                    self.state._duanChuiCountering = false;
                    self.state._acted = actedBefore;
                }
            }
        });

        // ③ 出手后成长：改由安装末尾的全局单钩子处理（覆盖偷学技能过期后仍处于断锤形态的单位）

        // 霸体免疫眩晕：任何路径设 _stunned（杨逍点穴 / 寒离飒撞边 / 惑心换位等）都即时清掉。
        //   只在自己身上生效；以 _ctrlImmune 标记为判据——没触发断锤就不会被清。
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[5]], meta.priority[5], (data) => {
            if (!data || data.unitUid !== self.uid) return;
            if (data.changeType !== STATE_CHANGE_TYPES.STUNNED) return;
            if (!isCCImmune(self)) return;
            self.state._stunned = false;
            emitHpChange(self, { _stunned: false });
        });

        // 姐姐附身飞回时血量回退：附身期间 refreshMaxHp「上限升则等量加血」
        //   绕过拒绝回血给了庄铮加血（isHeal=false），飞回后按契约「超 keepHp 保留 keepHp，
        //   低于保留当前值」收口。宿主 uid 靠组六/七 让 RETURNED 信号带上 hostUid 识别。
        eventBus.on(SIGNAL_TYPES[meta.signalKeys[6]], meta.priority[6], (data) => {
            if (!data || data.changeType !== STATE_CHANGE_TYPES.RETURNED) return;
            if (data.hostUid !== self.uid) return;
            if (!self.state._duanChuiTriggered) return;
            if (self.hp > keepHp) {
                // ignoreCap=true：_dmgCap 会把负向 delta 夹到 -1，「回退到 5」就变成每次只削 1 点。
                //   血量回退是形态收口、不是一次受伤，与 killUnit 同口径。
                applyStatChange(self, 'hp', keepHp - self.hp, null, '蝶变飞回血量回退', false, false, true);
                emitHpChange(self);
            }
        });
        }

        // ③ 出手后成长（每回合只注册一次，全局扫描所有已触发断锤形态的单位）：
        //   偷学带来的技能只保留当回合，但已触发的断锤形态（伤上限/锁血/免疫/减半）是持续效果——
        //   即使下回合没再偷到断锤，也要继续每次出手 +N/+M、扣 selfCost，直到单位阵亡。
        if (!A._duanChuiGrowFx) {
            Object.defineProperty(A, '_duanChuiGrowFx', { value: true, configurable: true });
            registerSettlementHook({
                when: SIGNAL_TYPES[meta.signalKeys[4]],
                priority: meta.priority[4],
                handler: (data) => {
                    const u = data.unit;
                    if (!u || !u.alive || !u.state) return;
                    if (!u.state._duanChuiTriggered) return;
                    const n = u.state._duanChuiN;
                    const m = u.state._duanChuiM;
                    if (n > 0) {
                        addMod(u, 'atk', { source: '断锤三式', value: n, ttl: 'permanent', group: 'duanChuiGrow', op: 'add', kind: 'growth' });
                    }
                    if (m > 0) {
                        addMod(u, 'def', { source: '断锤三式', value: m, ttl: 'permanent', group: 'duanChuiGrow', op: 'add', kind: 'growth' });
                    }
                    if (data.log && u.pos != null && (n > 0 || m > 0)) {
                        const parts = [];
                        if (n > 0) parts.push(`攻击 +${fmtNum(n)} → ${fmtNum(Math.floor(getStat(u, 'atk')))}`);
                        if (m > 0) parts.push(`防御 +${fmtNum(m)} → ${fmtNum(Math.floor(getStat(u, 'def')))}`);
                        const cue = n > 0
                            ? { kind: SKILL_CUE_KINDS.ATK_GROW, unit: { uid: u.uid, camp: u.camp, pos: u.pos }, amount: n }
                            : undefined;
                        pushGroupTailAnnounce(data.group, u, '断锤三式', `🔨 断锤三式：${u.name} ${parts.join('，')}`, cue ? { cue } : {}, data.log);
                    }
                    if (u.hp > 1) applyStatChange(u, 'hp', -baseSelfCost, null, '断锤·耗血', false, false, false, false, DAMAGE_TYPES.SELF);
                }
            });
        }
    }
};

registerMechanicHandler(MECHANIC_TYPES.DUAN_CHUI, duanChuiHandler);