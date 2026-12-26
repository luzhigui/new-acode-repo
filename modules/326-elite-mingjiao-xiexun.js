// modules/326-elite-mingjiao-xiexun.js — 明教精英「金毛狮王谢逊」：组件工厂（狮吼/狂暴）
// 预估字节数：约 19.5 KB（19987 字节）
import { isActed, isPendingDeath } from '../core/218-state-keys.js';
export const VER = 'modules/326-elite-mingjiao-xiexun.js V1.4.0';
import { subscribeSignal } from '../infra/101-event-bus.js';
import { isLionCubUnit, setUnitKind, UNIT_KINDS } from '../core/232-unit-kind.js';
import { readAttackSettlement } from '../core/225-damage-settlement.js';
import { getSkillParams } from '../core/201-config-5v5.js';
import { getBenefitTargets, teamOf } from '../core/203-battle-utils.js';
import { spawnUnit, pickFreePos } from '../core/205-battle-horse.js';
import { applyHeroFlags, getRoleBonus } from '../core/202-unit.js';
import { emitEvent, applyStatChange, refreshMaxHp, getBattleRng, addMod, getStat } from '../core/214-battle-shared.js';
import { eventBus, EXECUTION_LAYER as L, EFFECT_TYPES } from '../infra/101-event-bus.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, CAMP_TYPES, SIGNAL_TYPES, BUFF_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { pushInfo, pushSkillAnnounce, selfOrFindAlive, requireSkillParams, emitHpChange } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';
export function createXieXunComponent() {
    return {
        name: '金毛狮王谢逊',
        register(eventBus, A, B, log, self) {
            // 不写死阵营：按身份标记在两侧找，谢逊换边也照样生效。
            // 多实例化（老板拍板「完全真技能」）：组件认 self=本实例单位；self 阵亡回退全场 find。
            //   双谢逊各管各的狮子：召唤时给幼狮打 state._lionOwnerUid=自己 uid，成长/振奋/随动只认自己召的，
            //   防双实例重复成长（RNG 双消耗）、双倍振奋、双份随动请求
            const xiexun = selfOrFindAlive(self, [...A, ...B], u => !!u.isXieXun);
            if (!xiexun) return;
            const myTeam = teamOf(xiexun, A, B);

            const summon = requireSkillParams('金毛狮王谢逊', 'summonLion');
            const inspire = requireSkillParams('金毛狮王谢逊', 'lionInspire');
            if (!getSkillParams('金毛狮王谢逊', 'lionFollow')) throw new Error('缺技能参数: 金毛狮王谢逊.lionFollow');

            // ① 成长：上一回合留下的幼狮，本回合开始按所在位置成形（1-6 雄狮 / 7-9 母狮）。
            //    必须排在召唤之前（LION_GROW 15 < XIE_SUMMON 16），否则刚召出来的幼狮会在同一次回合开始里立刻长大。
            //    成长加概率：每只幼狮独立掷 grow.prob（默认1=必定成长），未中则保持幼狮下回合再判定。
            subscribeSignal(eventBus, SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.LION_GROW, (data) => {
                const cubs = myTeam.filter(u => isLionCubUnit(u) && u.alive && u.pos && u.state._lionOwnerUid === xiexun.uid);
                const growRng = getBattleRng();
                for (const cub of cubs) {
                    if (growRng.next() >= summon.grow.prob) continue;
                    const spec = cub.pos <= summon.grow.frontMax ? summon.grow.front : summon.grow.back;
                    // spec 里写的是【基础值】，目标形态的最终值 = 基础值 + 该职业加成
                    //   （2026-09-26 口径统一：m 是基础预算，职业加成由引擎加、不写进配置）。
                    //   基线用 cub 配置值：幼狮自身豁免加成，且幼狮期间吃到的振奋要留在成长值之上。
                    const bonus = getRoleBonus(spec.role);
                    const tgtAtk = spec.atk + bonus.atk;
                    const tgtDef = spec.def + bonus.def;
                    const tgtMaxHp = spec.maxHp + bonus.maxHp;
                    // 属性只算不存：成长差值登记为永久词条；maxHp 另走 refreshMaxHp 同步（上限升则当前血等量加）
                    // 差值先落变量：fact 增量字段与 addMod 入参必须同源（体检对照同一表达式）
                    const atkDelta = tgtAtk - summon.cub.atk;
                    const defDelta = tgtDef - summon.cub.def;
                    const maxHpDelta = tgtMaxHp - summon.cub.maxHp;
                    addMod(cub, 'atk', { source: '幼狮成长', value: atkDelta, ttl: 'permanent', group: 'lionGrow', op: 'add', kind: 'growth' });
                    addMod(cub, 'def', { source: '幼狮成长', value: defDelta, ttl: 'permanent', group: 'lionGrow', op: 'add' , kind: 'growth' });
                    addMod(cub, 'maxHp', { source: '幼狮成长', value: maxHpDelta, ttl: 'permanent', group: 'lionGrow', op: 'add' , kind: 'growth' });
                    refreshMaxHp(cub, null, '幼狮成长');
                    cub.name = spec.name;
                    cub.role = spec.role;
                    cub.m = spec.m;            // m 同步为目标形态的基础预算（原先缺这行，成形后的狮子一直挂着幼狮的 m=20）
                    applyHeroFlags(cub);       // 按新名字补 isLionMale / isLioness
                    setUnitKind(cub, UNIT_KINDS.NORMAL);     // 形态标记互斥，旧形态显式清掉
                    emitEvent(cub, UNIT_EVENT_TYPES.HP_CHANGE, { hp: cub.hp, maxHp: cub.maxHp, alive: cub.alive, role: cub.role, atk: getStat(cub, 'atk'), def: getStat(cub, 'def') });
                    if (data && data.log) {
                        data.log.push({ factType: FACT_TYPES.LION_GROW, data: { name: spec.name, unitName: spec.name, unitUid: cub.uid, pos: cub.pos, atk: tgtAtk, def: tgtDef, maxHp: tgtMaxHp, atkDelta, defDelta, maxHpDelta } });
                    }
                }
            });

            // ② 召唤：每回合开始 prob 概率，在随机空位召唤 1 只幼狮（落点随机 → 成长方向随机；无空位则不召）
            //    2026-12-25 老板拍板：当回合未成功召唤（概率未中或无空位）→ 下回合概率 +probStep（逐回合累计、上限 100%），
            //    成功召唤后重置；每召唤一只幼狮，谢逊生命上限永久 +summonMaxHpBonus。
            subscribeSignal(eventBus, SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.XIE_SUMMON, (data) => {
                if (!xiexun.alive) return;
                const rng = getBattleRng();
                const missCount = xiexun.state._xieSummonMiss || 0;
                const probStep = summon.probStep != null ? summon.probStep : 0.2;
                const hpBonus = summon.summonMaxHpBonus != null ? summon.summonMaxHpBonus : 10;
                const curProb = Math.min(1, summon.prob + missCount * probStep);
                if (rng.next() >= curProb) { xiexun.state._xieSummonMiss = missCount + 1; return; }
                const pos = pickFreePos(myTeam, rng);
                if (pos == null) { xiexun.state._xieSummonMiss = missCount + 1; return; }
                const cub = spawnUnit(myTeam, summon.cub.name, summon.cub.m, summon.cub.role, pos,
                    { atk: summon.cub.atk, def: summon.cub.def, maxHp: summon.cub.maxHp, skipRoleBonus: summon.cub.skipRoleBonus },
                    xiexun.camp);
                cub.state._lionOwnerUid = xiexun.uid;   // 狮子归属标记：成长/振奋/随动按此认主
                xiexun.state._xieSummonMiss = 0;
                addMod(xiexun, 'maxHp', { source: '召唤狮子', value: hpBonus, ttl: 'permanent', group: 'xieXunSummonHp', op: 'add', kind: 'passive' });
                refreshMaxHp(xiexun, null, '召唤狮子');
                emitHpChange(xiexun);
                if (data && data.log) {
                    data.log.push({ factType: FACT_TYPES.SUMMON_UNIT, data: { summonName: cub.name, summonUid: cub.uid, pos, byName: xiexun.name, byUid: xiexun.uid } });
                }
            });

            // ③ 雄狮·振奋：雄狮命中后，己方全体存活角色（含雄狮自己、谢逊）永久 +atkPerHit 攻。
            //    走 addMod 登记永久词条，getStat 现算，不直改 unit.atk。
            subscribeSignal(eventBus, SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.LION_INSPIRE, (data) => {
                const lion = data.unit;
                if (!lion || !lion.isLionMale || !lion.alive) return;
                if (lion.state._lionOwnerUid !== xiexun.uid) return;   // 只认自己召唤的雄狮，防双谢逊双倍振奋
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                const gain = inspire.atkPerHit;
                // 振奋受益池统一走 canBeTargeted + 排拒马：天上蝶/蛛不白吃加攻，拒马不加攻
                // 收编进 03 的 getBenefitTargets 裁判（行为不变，口径一处管）
                // 幼狮也豁免（用户拍板）：攻被振奋抬>0 会真的出手（幼狮设计是零攻白板），
                //   且幼狮吃振奋会让"成长前白赚全队攻"变成最优解——成长链的代价感就没了
                const targets = getBenefitTargets(myTeam).filter(u => !isLionCubUnit(u));
                if (targets.length === 0) return;
                // 头顶弹幕先发（老板 2026-11-26：不能等加攻数字刷新后才飘「雄狮振奋」，否则马后炮）：
                //   fact 序排在后，飘字就会跟在本步属性变化后面；挪到 addMod 之前，字先出、效果紧随。
                //   line:false —— 战报行仍由下方 pushInfo 承担。
                pushSkillAnnounce(data.log, lion, '雄狮振奋', `🦁 雄狮振奋！己方全体攻 +${fmtNum(gain)}`, { line: false, floatText: '🦁雄狮振奋！', floatUid: lion.uid, voiceCue: { name: '金毛狮王谢逊', event: 'inspire' } });
                const inspireTargets = [];
                for (const t of targets) {
                    addMod(t, 'atk', { source: '振奋', value: gain, ttl: 'permanent', group: 'lionInspire', op: 'add', kind: 'buff' });
                    inspireTargets.push({ unitName: t.name, uid: t.uid, atkDelta: gain });
                    emitHpChange(t);
                }
                // 数值声明 fact：一次触发给多人各 +gain，用 targets 名单承载（供体检对照器按 group='lionInspire' 比对）
                // 契约补齐：requiredFields 要 unitName（触发者=雄狮）但发射处一直没带——校验器红字但不阻断，此前漏了
                if (data.log) {
                    data.log.push({
                        factType: FACT_TYPES.LION_INSPIRE,
                        data: { unitName: lion.name, targets: inspireTargets }
                    });
                }
                // 狮吼演出改由表现层发：引擎在「生成步」时就 emit 会让吼抢在画面前面
                //   （随动出手的演出被 isLinkAttack 延后 1400ms、苦练延后 1200ms），看起来像「母狮出手反而吼」。
                //   现由 render/420 的 ATTACK 演出在雄狮真正出手的那一帧发 LION_ROAR + ATK_BUFF_FLOAT。
                pushInfo(data, `<span class="gold">🦁 雄狮振奋！己方全体攻击力 +${fmtNum(gain)}</span>`);
            });

            // ④ 母狮·随动：母狮命中后，其他雄狮/母狮与谢逊各随动攻击一次，打母狮同一个目标。
            //    走 extraRequests（core/209 只在 doubleStrike 判遮挡），因此「无论是否被遮挡」都能出手；
            //    reason:'lionFollow' 会被 core/209 置 _isLinkAttack，随动自身不会再触发一次随动（防乒乓）。
            //    目标已阵亡 / 待死 → 整条随动取消。
            subscribeSignal(eventBus, SIGNAL_TYPES.HIT_CONFIRMED, L.HIT_CONFIRMED.LION_FOLLOW, (data) => {
                const lioness = data.unit;
                if (!lioness || !lioness.isLioness || !lioness.alive) return;
                if (lioness.state._lionOwnerUid !== xiexun.uid) return;   // 只认自己召唤的母狮，防双谢逊双份随动请求
                if (lioness.state._isLinkAttack) return;
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                // 2026-12-15 信号即语义：本 hook 挂 HIT_CONFIRMED = 命中事实已成立，不再用 dmg 反推命中（护罩挡成 0 也算打中）
                const target = data.target;
                if (!target || !target.alive || isPendingDeath(target)) return;
                // 顺序改按站位：原来直接沿用队伍数组顺序（建队/召唤先后），
                //   谢逊在建队时就入队，于是永远第一个随动、狮子按召出先后排；现改 pos 升序，位置靠前的先出手。
                const mates = myTeam.filter(u => u.alive && u.uid !== lioness.uid && !isLionCubUnit(u) && (u.isLionMale || u.isLioness || u.isXieXun))
                    .sort((a, b) => a.pos - b.pos);
                if (mates.length === 0) return;
                if (!data.extraRequests) data.extraRequests = [];
                for (const m of mates) {
                    data.extraRequests.push({
                        unit: m,
                        targetUid: target.uid,
                        reason: 'lionFollow',
                        actedMode: 'restore',
                        actedSnapshot: isActed(m),
                        priority: 44
                    });
                }
                pushInfo(data, `<span class="gold">🦁 母狮长啸！${mates.map(m => m.name).join('、')} 随动出击！</span>`);
            });

            // ── 群狮血誓（2026-12-06）────────────────────────────────
            //   ① 触发当回合补狮：雄狮/母狮/幼狮缺哪个补哪个（三个都在则不补）
            //   ② 持续期间：三狮所受伤害由谢逊分担 1/2
            const _vowTeam = () => (teamOf(xiexun, A, B));
            const _hasVow = (team) => (team._activeBuffs || []).some(b => b.key === BUFF_TYPES.LION_VOW);

            subscribeSignal(eventBus, SIGNAL_TYPES.ON_ROUND_START, L.ROUND_START.XIE_SUMMON + 1, (data) => {
                if (!xiexun.alive) return;
                const team = _vowTeam();
                if (!_hasVow(team)) return;
                const vowBuff = (team._activeBuffs || []).find(b => b.key === BUFF_TYPES.LION_VOW);
                if (!vowBuff || vowBuff._vowSpawned) return;
                vowBuff._vowSpawned = true;
                const hasMale = team.some(u => u.alive && u.isLionMale);
                const hasLioness = team.some(u => u.alive && u.isLioness);
                const hasCub = team.some(u => u.alive && isLionCubUnit(u));
                const spawnList = [];
                // 站位分区（V1.2.6）：战士系站前排 1-6、远程站后排 7-9，与成长规则
                //   「1-6 号位成雄狮、其余成母狮」同一口径；幼狮不分区（落点随机是成长方向随机的来源）
                const FRONT = [1, 2, 3, 4, 5, 6];
                const BACK = [7, 8, 9];
                const ALL = [1, 2, 3, 4, 5, 6, 7, 8, 9];
                if (!hasMale) spawnList.push({ name: '雄狮', role: ROLE_TYPES.WARRIOR, atk: 18, def: 12, maxHp: 50, zone: FRONT });
                if (!hasLioness) spawnList.push({ name: '母狮', role: ROLE_TYPES.RANGED, atk: 20, def: 16, maxHp: 85, zone: BACK });
                if (!hasCub) spawnList.push({ name: '幼狮', role: ROLE_TYPES.DEFENDER, atk: 0, def: 4, maxHp: 40, skipRoleBonus: true, zone: ALL });
                const rng = getBattleRng();
                for (const spec of spawnList) {
                    const freeAll = ALL.filter(p => !team.some(u => u.alive && u.pos === p));
                    const freeZone = freeAll.filter(p => spec.zone.includes(p));
                    // 分区没位置才退回全空位：宁可站错排，也不因站位塞满少召一只
                    const free = freeZone.length > 0 ? freeZone : freeAll;
                    if (free.length === 0) break;
                    const pos = free[rng.nextInt(0, free.length - 1)];
                    const lion = spawnUnit(team, spec.name, 50, spec.role, pos, spec, xiexun.camp);
                    if (spec.name === '幼狮') setUnitKind(lion, UNIT_KINDS.LION_CUB);
                    else if (spec.name === '雄狮') lion.isLionMale = true;
                    else lion.isLioness = true;
                    lion.state._lionOwnerUid = xiexun.uid;
                    if (data.log) pushSkillAnnounce(data.log, xiexun, '群狮血誓', `🦁 群狮血誓：${xiexun.name} 召唤 ${spec.name}！`, { floatText: '🦁', floatUid: xiexun.uid, voiceCue: { name: '金毛狮王谢逊', event: 'summon' } });
                    else pushInfo(data, `<span class="gold">🦁 群狮血誓：${xiexun.name} 召唤 ${spec.name}！</span>`);
                }
            });

            // V1.2.7：分担必须在「伤害计算」阶段先砍一半，狮子只吃一半、谢逊吃另一半。
            //   原实现只在 AFTER_DAMAGE_APPLIED 扣谢逊血，狮子照样吃满伤害被打死——分担等于白扣。
            const VOW_SHARE_RATIO = 0.5;   // 与 content buffs.lionVow.shareRatio 同值
            subscribeSignal(eventBus, SIGNAL_TYPES.BEFORE_DAMAGE_CALC, L.BEFORE_DAMAGE_CALC.LION_VOW_SHARE, (data) => {
                if (!xiexun.alive) return;
                const target = data.target;
                if (!target || !target.alive) return;
                if (!(target.isLionMale || target.isLioness || isLionCubUnit(target))) return;
                if (!_hasVow(_vowTeam())) return;
                if (!data.declarations) data.declarations = [];
                // 走乘区：战报「计算」行会显示 ×0.5 群狮血誓，账实可对
                data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: VOW_SHARE_RATIO, source: xiexun, label: '群狮血誓' });
            });

            subscribeSignal(eventBus, SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, L.AFTER_DAMAGE_APPLIED.LION_VOW_SHARE, (data) => {
                if (!xiexun.alive) return;
                const target = data.target;
                if (!target || !target.alive) return;
                if (!(target.isLionMale || target.isLioness || isLionCubUnit(target))) return;
                if (!_hasVow(_vowTeam())) return;
                // 阶段三（2026-12-21）：数值改读统一结算事实 payload.settlement（core/209）；阶段四统一经 core/225 入口
                const settlement = readAttackSettlement(data, '326 群狮血誓');
                // 狮子已在计算阶段被砍半，这里谢逊承担的就是「狮子实际吃的那一半」
                // V1.3.2：取实扣血量 hpLossApplied（已扣波动减伤 hpBonus），不再取减伤前的 settlement.dmg——
                //   否则狮子只掉 29、谢逊却被扣 34，两边不相等（2026-12-22 战报 886 行）。
                const share = Math.floor(settlement.hpLossApplied || 0);
                if (share <= 0) return;
                applyStatChange(xiexun, 'hp', -share, xiexun, '群狮血誓·分担');
                if (data.log) pushSkillAnnounce(data.log, xiexun, '群狮血誓', `🦁 群狮血誓：${xiexun.name} 替 ${target.name} 分担 ${share} 点伤害`, { floatText: `🦁-${share}`, floatUid: xiexun.uid });
            });
        }
    };
}

// 杨逍（光明左使·飞行·弱精英 m104）
// ① 弹指神通：命中后 prob 概率点穴——回合级 _stunned（😵 复用现有渲染，本回合选人时被跳过）+ 同时挂截脉禁疗 _jinMai（❌）
//    rounds 回合（本回合+下+下下，回合开始递减），冷却 _dianXueCd（同一目标 cdRounds 回合最多被点一次）。
//    禁疗消费落点在 core/214 applyStatChange 单点收口（全库 10+ 治疗出口）。
// ② 选敌：pool-filter 优先未行动敌人（点穴控到还有行动权的 target 才有意义）；敌方全部已行动 → 候选排空照飞行默认选敌，
//    且本次伤害 ×allActedDmgRatio（BEFORE_DAMAGE_CALC 声明，战报明细可见）。
// ③ 鹰眼被动（未命中 −12pp）实装在 core/203 getMissBreakdown 单源，详情弹窗自动同步。
// ④ 先机：每个队友拟出手前（他自己还没出手时）各掷一次 jumpProb——
//    命中即声明 declaration.jumpConsume=true，core/210 里他插到本步队首出手，且本步本该出手的那名队友
//    被他占用（本回合不再出手，core/210 置 _acted 并发 PASS fact '被先机占用'，render/409 已同步）；
//    他一旦出过手就不再是候选 → 停止掷骰；若他已在队首（无人可抢）则无从占用、不掷骰。