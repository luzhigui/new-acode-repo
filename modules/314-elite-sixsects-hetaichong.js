// modules/314-elite-sixsects-hetaichong.js — 六大派精英「何太冲」：两仪连接 / 箭靶标记 / 红血
// V6.27.3 | 2026-11-25 两仪血量均摊逐人入账（230 组外均摊/互换/红血清基线）
// V6.27.2 | 2026-11-20 两仪连接修复：双方 `_dualSchools` 全给「战士+远程」两系（原只写对方单个职业，
//   何太冲 role 非精确『远程』时连自身远程成长一起丢）；搭档候选改按「系」配对（战士系 ↔ 远程系）。
// V6.27.4 | 2026-11-27 两仪连接搭档严格限定「战士系 ↔ 远程系」：原实现只排同系，
//   飞行（宋青书）会被当成远程侧与战士系何太冲结对，互换后出现「飞行变战士/远程」的荒谬结果。
// V6.27.5 | 2026-12-06 箭靶标记播报改走 pushGroupTailAnnounce，挂命中那一击的组末尾
// V6.27.6 | 2026-12-06 两仪互换分支末尾给双方各回复 10% 最大生命（老板口径，content redBlood.swapHealPct）
// V6.27.7 | 2026-12-07 挂标补目标阵营校验：此前只判出手方 camp===he.camp，癫/误伤打自己人时会把队友当箭靶挂标（转交块 2）。
// V6.27.8 | 2026-12-13 两仪同心/箭靶标记：护罩挡下仍触发（dmg=0 但打中成立，见 19 号文档 §4.2）
// V6.27.9 | 2026-12-15 两仪搭档只认「战士 ↔ 远程」：防战（DEFENDER）不再算战士系，
//   否则俞莲舟（防战）被拉来配对，互换后何太冲变防战、防战变远程，与配方「远程连战士、战士连远程」不符。
export const VER = 'modules/314-elite-sixsects-hetaichong.js V6.27.9';

import { getRoleBonus } from '../core/202-unit.js';
import { addMod, getStat, getBattleRng, refreshMaxHp, swapUnitPositions, moveUnitPosition, emitEvent, applyStatChange } from '../core/214-battle-shared.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { applyRoleBonusMods, switchRoleOnly, pushSkillAnnounce, pushGroupTailAnnounce, findAlive, requireSkillParams } from './305-elite-helpers.js';
import { EFFECT_TYPES, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES, FACT_TYPES, ROLE_TYPES, STATE_CHANGE_TYPES, UNIT_EVENT_TYPES, BUFF_TYPES, CAMP_TYPES } from '../infra/106-battle-enums.js';
import { fmtNum } from '../infra/102-core-utils.js';

// ========== 何太冲（六大派·昆仑·远程；「两仪双修」型弱精英） ==========
// 重做 V3：旧三技能（连环箭/破甲箭/昆仑合击）整组删除，改由本组件全量承接。
//   机制① 两仪连接：开局即与一名对系队友（远程连战士、战士连远程）结连（☯），
//     双方互授对方职业能力（_dualSchools）→ core/03 的破防/斩杀/远程成长三个声明按能力放行，
//     即「连接期间共享战士+远程两系攻击特效」。连接绑定不更换，搭档阵亡即断连。
//   机制② 箭靶标记 🎯：何太冲命中即挂标（3 回合、不叠层）；带标目标被队友打 ×1.3、被何太冲打 ×1.5 并当场刷新。
//   机制③ 红血：血量 ≤40% 触发（每局限一次，不挑伤害来源），判定在当次行动结束帧——先挨打成红血、演出完再换位；
//     有连接且仅一方红血 → 两仪互换，
//     否则走单人规则（先叠两套加成，能撤则撤切远程，撤不了再叠战士加成切战士）。
export function createHeTaichongComponent() {
    return {
        name: '何太冲',
        register(eventBus, A, B, log) {
            const he = findAlive(B, 'isHeTaichong');
            if (!he) return;
            const mark = requireSkillParams('何太冲', 'targetMark');
            const red = requireSkillParams('何太冲', 'redBlood');
            const team = B;
            const redThreshold = (red.thresholdPct || 40) / 100;

            // 连接搭档（存活才算；阵亡 / 未连接 → null，即单人态）
            const partnerOf = (u) => (u.state._liangyiPartnerUid ? team.find(p => p.alive && p.uid === u.state._liangyiPartnerUid) : null);

            // 只登记职业加成（不改职业）：旧加成保留，照蛛变「叠新不扣旧」口径
            // 红血加成 grants 收集器：每套加成记一条 {uid, atk, def, maxHp}，
            //   由下方 announce fact 的 data.grants 带给体检契约 HE_TAICHONG_RED 对账；只读 bonus 原值，零行为副作用
            let pendingGrants = null;
            function addRoleBonus(unit, role, label) {
                const bonus = applyRoleBonusMods(unit, role, label, 'heTaichongRed');
                if (pendingGrants) pendingGrants.push({ uid: unit.uid, atk: bonus.atk, def: bonus.def, maxHp: bonus.maxHp });
            }
            // 换职业 + 叠该职业加成（两仪互换 / 单人红血共用）
            function switchRole(unit, role, label, outLog) {
                addRoleBonus(unit, role, label);
                switchRoleOnly(unit, role, label, outLog);
            }

            // ── 机制① 两仪连接（建立一次即绑定，不更换） ──
            // 2026-11-20 修复：连接后双方**两系能力全给**（战士破防/斩杀 + 远程成长），
            //   不再只写「对方那一个职业」——何太冲自身 role 若不是精确 '远程'，会连远程成长一起丢。
            if (he.state._liangyiPartnerUid == null) {
                const isWarriorSchool = (r) => r === ROLE_TYPES.WARRIOR;
                const isRangedSchool = (r) => r === ROLE_TYPES.RANGED;
                // V6.27.4 | 2026-11-27 老板报「啥玩意？飞行和战士？」：原候选只排「同是战士系」，
                //   于是飞行（宋青书）被当远程侧拉去和战士系何太冲连两仪、互换后宋青书变战士/远程。
                //   设定是「远程连战士、战士连远程」——只允许这两系互配，飞行/标枪/蝴蝶等一律不参与。
                // V6.27.9 | 2026-12-15 防战（DEFENDER）同理踢出候选：防战不是战士，配对后互换会把它和远程对调
                //   （何太冲变防战攻-8带坚盾、俞莲舟变远程攻击个位数），与配方描述不符。
                let candidates = [];
                if (isWarriorSchool(he.role)) {
                    candidates = team.filter(u => u.alive && u.uid !== he.uid && !u.isHorse && isRangedSchool(u.role));
                } else if (isRangedSchool(he.role)) {
                    candidates = team.filter(u => u.alive && u.uid !== he.uid && !u.isHorse && isWarriorSchool(u.role));
                }
                if (candidates.length > 0) {
                    const partner = candidates[getBattleRng().nextInt(0, candidates.length - 1)];
                    const bothSchools = [ROLE_TYPES.WARRIOR, ROLE_TYPES.RANGED];
                    Object.assign(he.state, { _liangyiPartnerUid: partner.uid, _dualSchools: bothSchools.slice() });
                    Object.assign(partner.state, { _liangyiPartnerUid: he.uid, _dualSchools: bothSchools.slice() });
                    if (log) pushSkillAnnounce(log, he, '两仪双修', `☯ 两仪连接：${he.name} 与 ${partner.name}`);
                }
            }

            // ── 箭靶标记 🎯 计时：每回合开始递减（挂标当回合算 1 回合，共 mark.rounds 回合＝当前回合+下一回合） ──
            for (const u of [...A, ...B]) {
                if (u.state._heMarkRounds > 0) u.state._heMarkRounds -= 1;
            }

            // ── 机制② 箭靶标记（加伤） ──
            eventBus.on(SIGNAL_TYPES.BEFORE_DAMAGE_CALC, L.BEFORE_DAMAGE_CALC.HE_TAICHONG_MARK, (data) => {
                const unit = data.unit;
                if (!unit || unit.camp !== he.camp) return;
                // 单人常态（无存活搭档）：何太冲攻击伤害 ×soloMult
                if (unit.uid === he.uid && !partnerOf(he)) {
                    data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: red.soloMult, source: he, label: '两仪独修' });
                }
                const t = data.target;
                if (!t || !t.state || !(t.state._heMarkRounds > 0)) return;
                // 乘区改档（老板拍板）：何太冲「或」其搭档打带标目标 ×carrierMult(1.3)、其他队友 ×allyMult(1.1)
                const p = partnerOf(he);
                const isCarrier = unit.uid === he.uid || !!(p && unit.uid === p.uid);
                const mult = isCarrier ? mark.carrierMult : mark.allyMult;
                data.declarations.push({ type: EFFECT_TYPES.DMG_MULTIPLIER, value: mult, source: he, label: '箭靶标记' });
                if (data.log) pushSkillAnnounce(data.log, he, '箭靶标记', `箭靶标记 ×${mult}`, { line: false, floatText: `🎯×${mult}`, floatUid: unit.uid });
            });

            // ── 机制③ 两仪同心（专属海克斯）：一方出手后搭档追加一击（同玄冥二老） ──
            //   搭档是运行时由两仪双修写入的 _liangyiPartnerUid，不是固定名字对，
            //   所以不复用 linkAttack（那个按 partnerNames 固定配对）。搭档阵亡即联动停。
            eventBus.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, L.AFTER_DAMAGE_APPLIED.HE_TAICHONG_MARK + 1, (data) => {
                const unit = data.unit;
                if (!unit || !he.alive) return;
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                if ((!data.dmg || data.dmg <= 0) && !data.shielded) return;
                const p = partnerOf(he);
                if (!p || !p.alive) return;
                if (unit.uid !== he.uid && unit.uid !== p.uid) return;
                const team = he.camp === CAMP_TYPES.ALLY ? data.A : data.B;
                if (!team || !(team._activeBuffs || []).some(b => b.key === BUFF_TYPES.HE_LIANG_YI_LINK)) return;
                if (unit.state._isLinkAttack) return;
                const partner = unit.uid === he.uid ? p : he;
                if (!partner || !partner.alive || partner.state._liangYiLinkTriggered) return;
                const t = data.target;
                if (!t || !t.alive) return;
                Object.assign(partner.state, { _liangYiLinkTriggered: true });
                if (!data.extraRequests) data.extraRequests = [];
                data.extraRequests.push({ unit: partner, targetUid: t.uid, reason: 'liangYiLink', actedMode: 'restore', actedSnapshot: partner.state._acted, priority: 41 });
            });

            // ── 机制② 箭靶标记（挂标 / 一次性消耗） ──
            // 挂标属「攻击特效」：何太冲与其两仪搭档（存活才算连）命中都可上标；
            // 任何人（同阵营）打中带标目标 → 标记当帧消耗消失；何太冲/搭档打中后随即重挂。
            eventBus.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, L.AFTER_DAMAGE_APPLIED.HE_TAICHONG_MARK, (data) => {
                const unit = data.unit;
                if (!unit || unit.camp !== he.camp || !he.alive) return;
                // 护罩挡下仍触发（dmg=0 但打中成立），见 19 号文档 §4.2
                if ((!data.dmg || data.dmg <= 0) && !data.shielded) return;
                const t = data.target;
                if (!t || !t.alive || !t.state) return;
                if (t.camp === he.camp) return;   // 同阵营（癫误伤/自己人）不挂标：挂标语义只对敌方生效
                const consumed = t.state._heMarkRounds > 0;
                if (consumed) t.state._heMarkRounds = 0;
                // 碎裂时机前移 + 扩围（老板拍板）：消费的「碎裂」原先落日志行 → 排在整组文本之后、永远最后出来，
                //   改挂本击攻击组标记 markBurst（ATTACK 演出在命中帧、伤害弹幕之前播靶子碎裂）；
                //   且「任何人」的消耗都播（原只给何太冲/搭档的消费播）——飞起=标碎=logo 没，三件事同格同时。
                if (consumed && data.group && data.group.data) data.group.data.markBurst = true;
                const partner = partnerOf(he);
                const isCarrier = unit.uid === he.uid || (partner && unit.uid === partner.uid);
                if (!isCarrier) return;
                t.state._heMarkRounds = mark.rounds;
                if (consumed) {
                    // 补回日志行（老板：被攻击者的 🎯 log 不能缺）：消耗→重挂 = 命中帧碎裂（markBurst 演出）+ 一行「重新标记」文本
                    if (data.log) pushGroupTailAnnounce(data.group, unit, '箭靶标记', `🎯 ${unit.name} 重新标记 ${t.name}`, { camp: he.camp }, data.log);
                } else if (data.log) {
                    pushGroupTailAnnounce(data.group, unit, '箭靶标记', `🎯 ${unit.name} 标记 ${t.name}`, { camp: he.camp, floatText: '🎯', floatUid: t.uid }, data.log);
                }
            });

            // ── 机制③ 红血（当帧判定，每局限一次） ──
            function soloRedBlood(u, outLog) {
                // ① 先叠一套战士加成，再叠一套远程加成
                addRoleBonus(u, ROLE_TYPES.WARRIOR, '红血·战士');
                addRoleBonus(u, ROLE_TYPES.RANGED, '红血·远程');
                // ② 能撤则撤：移到一名 1–6 位存活队友身后的空位（同列后方），切远程
                let retreatPos = null;
                for (const mate of team) {
                    if (!mate.alive || mate.uid === u.uid || mate.isHorse) continue;
                    if (mate.pos < 1 || mate.pos > 6) continue;
                    const back = mate.pos + 3;
                    if (!team.some(x => x.alive && x.pos === back)) { retreatPos = back; break; }
                }
                if (retreatPos != null) {
                    moveUnitPosition(u, retreatPos, outLog);
                    switchRole(u, ROLE_TYPES.RANGED, '红血·转远程', outLog);
                    if (outLog) pushSkillAnnounce(outLog, u, '红血', `🩸 ${u.name} 红血：撤退至 ${retreatPos} 号位、转远程`, { floatText: '🩸', floatUid: u.uid, grants: pendingGrants });
                } else {
                    // ③ 无法撤退 → 再叠一套战士加成，切战士
                    addRoleBonus(u, ROLE_TYPES.WARRIOR, '红血·战士');
                    switchRole(u, ROLE_TYPES.WARRIOR, '红血·转战士', outLog);
                    if (outLog) pushSkillAnnounce(outLog, u, '红血', `🩸 ${u.name} 红血：退无可退、转战士`, { floatText: '🩸', floatUid: u.uid, grants: pendingGrants });
                }
            }
            function tryRedBlood(subject, outLog) {
                // 行动结束帧判定：伤害已落地，直接看现血；打死（hp≤0/待死）不触发
                if (!subject || !subject.alive || subject.state._redBloodUsed) return;
                if (subject.hp <= 0 || subject.state._pendingDeath) return;
                if (subject.hp > subject.maxHp * redThreshold) return;
                pendingGrants = [];   // 本次红血事件的加成收集起点（两仪互换/单人红血各算一轮）
                const partner = partnerOf(subject);
                const partnerRed = partner ? (partner.hp <= partner.maxHp * redThreshold) : false;
                subject.state._redBloodUsed = true;
                subject.state._stunned = false;   // 触发当帧免疫控制（眩晕）
                const hpBefore = Math.floor(subject.hp);
                if (partner && !partnerRed) {
                    // ① 仅一方红血 → 两仪互换（职业 + 位置，各叠一套对方职业加成）
                    const myRole = subject.role, hisRole = partner.role;
                    const myPos = subject.pos, hisPos = partner.pos;   // 连线换位特效：旧位置先存（swap 一走就没了）
                    partner.state._redBloodUsed = true;
                    // 位置互换可能被免疫挡下（同侧出现免疫者时）：职业照换，位置失败要明说，
                    //   且不发 swap 载荷——否则 render/38 会演一次假换位动画（体检 114 家族案第 4 口）
                    // 两仪互换=同侧友方拉（2026-11-15 老板拍板）：庄铮/寒离飒级免疫者仍可被拉走换位
                    const posSwapped = swapUnitPositions(subject, partner, outLog, { friendlyPull: true });
                    switchRole(subject, hisRole, `两仪互换·${hisRole}`, outLog);
                    switchRole(partner, myRole, `两仪互换·${myRole}`, outLog);

                    // 血量均摊：互换职业后，两人血量相加除以2再各自分配（受各自新血量上限约束）
                    const totalHp = subject.hp + partner.hp;
                    const avgHp = Math.floor(totalHp / 2);
                    const targetHp1 = Math.min(subject.maxHp, avgHp);
                    const targetHp2 = Math.min(partner.maxHp, avgHp);
                    const delta1 = targetHp1 - subject.hp;
                    const delta2 = targetHp2 - partner.hp;
                    const hpOld1 = subject.hp, hpOld2 = partner.hp;
                    if (delta1 !== 0) applyStatChange(subject, 'hp', delta1, null, '两仪血量均摊', false, false);
                    if (delta2 !== 0) applyStatChange(partner, 'hp', delta2, null, '两仪血量均摊', false, false);
                    // 均摊逐人入账（体检 230：俞莲舟这笔几点静默变动接不上血链）——每人一行、带前后血量
                    if (outLog && (delta1 !== 0 || delta2 !== 0)) {
                        pushSkillAnnounce(outLog, subject, '血量均摊',
                            `⚖️ 两仪血量均摊：${subject.name} ${fmtNum(hpOld1)} → ${fmtNum(targetHp1)}，${partner.name} ${fmtNum(hpOld2)} → ${fmtNum(targetHp2)}`,
                            { floatText: '⚖️', floatUid: subject.uid });
                    }

                    if (outLog) pushSkillAnnounce(outLog, subject, '两仪互换', posSwapped
                        ? `☯ 两仪互换：${subject.name} ⇄ ${partner.name}（互换职业与位置，血量均摊至 ${Math.floor((targetHp1 + targetHp2) / 2)}）`
                        : `☯ 两仪互换：${subject.name} ⇄ ${partner.name}（职业已互换，位置被免疫挡下，血量均摊至 ${Math.floor((targetHp1 + targetHp2) / 2)}）`, { floatText: '☯', floatUid: subject.uid, swap: posSwapped ? { aUid: subject.uid, bUid: partner.uid, posA: myPos, posB: hisPos } : null, grants: pendingGrants });

                    // 互换分支最末尾：双方各回复 10% 最大生命（2026-12-06 老板口径）
                    const swapHealPct = red.swapHealPct != null ? red.swapHealPct : 0.10;
                    const swapHealLog = [];
                    for (const u of [subject, partner]) {
                        if (!u || !u.alive || u.hp >= u.maxHp) continue;
                        const heal = Math.floor(u.maxHp * swapHealPct);
                        if (heal <= 0) continue;
                        const before = u.hp;
                        applyStatChange(u, 'hp', heal, null, '两仪互换·回气', false, true);
                        const real = u.hp - before;
                        if (real > 0) swapHealLog.push(`${u.name} +${fmtNum(real)}`);
                    }
                    if (outLog && swapHealLog.length) {
                        pushSkillAnnounce(outLog, subject, '两仪回气', `🩸 两仪回气：${swapHealLog.join('，')}（各回复 10% 最大生命）`, { floatText: '🩸', floatUid: subject.uid });
                    }
                } else if (subject.uid === he.uid) {
                    // ② 两人同时红血 / ③ 无连接 → 何太冲走单人红血规则
                    soloRedBlood(he, outLog);
                }
                // 加血独立行：maxHp 词条「升则等量加」的回血单独落行，
                //   紧跟互换/红血报幕——加血发生在攻击行之后，天然不会再有「造成 33 伤害，75→77」矛盾行
                const healed = subject.hp - hpBefore;
                if (healed > 0 && outLog) {
                    pushSkillAnnounce(outLog, subject, '红血加血', `🩸 ${subject.name} 红血：生命 +${fmtNum(healed)}（${fmtNum(hpBefore)} → ${fmtNum(hpBefore + healed)}）`, { floatText: `+${fmtNum(healed)}`, floatUid: subject.uid });
                }
            }
            // ── 机制③ 红血触发 ──
            // 旧挂 BEFORE_DAMAGE_APPLY 是「先换位后挨打」：swap 事实序排在本击攻击组之前，
            //   攻击组还按换位后坐标补刀（「换到后排还被追着打」）；现整段攻击（含双击/连锁）先打完，
            //   血落定红血再触发互换。何太冲先判（两人同时红血时单人规则归他），再判搭档。
            eventBus.on(SIGNAL_TYPES.ON_UNIT_ACTED, L.ON_UNIT_ACTED.HE_TAICHONG_RED_BLOOD, (data) => {
                const outLog = data.log || log;
                tryRedBlood(he, outLog);
                const p = partnerOf(he);
                if (p) tryRedBlood(p, outLog);
            });
        }
    };
}
