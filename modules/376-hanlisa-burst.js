import { setStateShield } from '../core/218-state-keys.js';
// modules/376-hanlisa-burst.js — 寒离飒「蓄意轰拳」回合末爆发结算（从 modules/319 拆出）：
//   ON_ROUND_END·forced 阶段判定、瞄准/全屏取格、真伤声明、瞄 8 崩飞、吸血/血上限转化、战报载荷。
// 预估字节数：约 12.5 KB（12830 字节）
import { setStunnedFlag } from '../core/218-state-keys.js';
export const VER = 'modules/376-hanlisa-burst.js V1.0.5';
// V1.0.5 | 2027-01-02 第十八批：蓄力相位改读/清 hlsCharging 效果实例
// V1.0.4 | 2027-01-01 修蓄意轰拳动画伤害与日志不一致：先读 hlsChargeBonus 再清实例（原先清后读导致引擎 extraBase 恒 0）
// V1.0.3 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.0.2 | 2026-12-29 寒离飒爆发结算改读 hlsTakenWindow 效果实例
import { getBattleRng, getStat, recordHpAudit, moveUnitPosition, emitEvent, applyStatChange } from '../core/214-battle-shared.js';
import { enemyTeamOf } from '../core/203-battle-utils.js';
import { emitStateChange } from '../infra/108-state-change.js';
import { EFFECT_TYPES } from '../infra/101-event-bus.js';
import { resolveRoundStatGrants } from '../core/217-effect-handlers.js';
import { resolveDeaths } from '../core/211-battle-attack-steps.js';
import { FACT_TYPES, STATE_CHANGE_TYPES, UNIT_EVENT_TYPES } from '../infra/106-battle-enums.js';
import { pushSkillAnnounce } from './305-elite-helpers.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { getEffectInstance, removeEffectInstance, updateEffectInstance } from '../core/248-effect-instances.js';
import { setExtraShieldPool } from '../core/229-battle-shield-ops.js';

export function resolveHanLiSaBurst({ hls, xl, A, B, data, nextSeq }) {
    if (!data || !data.forced) return;   // 每单位行动后的 forced:false 广播不结算
    // 相位 2 = 强化路径（本回合照常行动）；相位 3 = 普通蓄力（已跳过行动）。两者都在回合末爆发。
    const phase = ((getEffectInstance(hls, 'hlsCharging') || {}).phase) || 0;
    if (phase !== 2 && phase !== 3) return;
    removeEffectInstance(hls, 'hlsCharging');           // 无论死活都清（防阵亡复活后带陈旧蓄力状态爆发）
    if (!hls.alive) return;
    // 蓄过一次必须再各触发一次九阳/寒毒才能再蓄 —— 爆发结算即清标记
    if (getEffectInstance(hls, 'hlsLedger')) updateEffectInstance(hls, 'hlsLedger', { jiuYangDone: false, hanBingDone: false });
    // 额外基数用完清零，下一轮蓄力重新累计；必须先读出 amount 再清实例，否则引擎 N 恒少算这笔，与 ui/720 预览不一致
    const hb = getEffectInstance(hls, 'hlsChargeBonus');
    const extraBase = (hb && hb.amount) || 0;
    removeEffectInstance(hls, 'hlsChargeBonus');
    const decls = [];   // ROUND_END 无 declarations 通道，本地攒齐后统一走 core/217 应用器
    const enemies = enemyTeamOf(hls, A, B);
    const twItems = (getEffectInstance(hls, 'hlsTakenWindow') || {}).items;
    const buckets = Array.isArray(twItems) ? twItems.slice(-xl.recentRounds) : [];
    // N = 最近 recentRounds 回合承伤桶总和 + 蓄力期被雄鹰恢复累加的额外基数（攻击力原值，真伤）。
    const N = Math.floor(buckets.reduce((s, v) => s + (v || 0), 0) + extraBase);

    // —— 瞄准位：player/503 回合末交互写入优先（华丽模式按住-拖-松手）；
    //    没写（简单/全自动/快进/AI/PVP）一律走下方按列穿深 AoE（确定性，无掷骰）
    let aim = 0;
    if (hls.state._hlsAimChosen) {
        aim = Math.min(9, Math.max(0, hls.state._hlsAim | 0));
    }
    hls.state._hlsAimChosen = false;
    hls.state._hlsAim = 0;
    hls.state._hlsAimHoldMs = 0; // 蓄力时长暂不影响伤害（口子留给未来 N1）

    // —— 取格分档：九位九形（131 demo 老板定稿）+ 全屏兜底；档位=基数 N 的分母 ——
    const tierOf = (a, p) => {
        const r1 = Math.ceil(a / 3), c1 = a - (r1 - 1) * 3;
        const r2 = Math.ceil(p / 3), c2 = p - (r2 - 1) * 3;
        const d = Math.abs(r1 - r2) + Math.abs(c1 - c2);
        return d <= 0 ? 'direct' : (d === 1 ? 'near' : 'far');
    };
    const shapes = xl.hitShapes;
    if (!shapes) throw new Error('缺技能参数: 寒离飒.xuLi.hitShapes');
    let cells;
    if (aim >= 1 && aim <= 9 && Array.isArray(shapes[String(aim)])) {
        if (!xl.tierDen) throw new Error('缺技能参数: 寒离飒.xuLi.tierDen');
        if (xl.eightDen == null) throw new Error('缺技能参数: 寒离飒.xuLi.eightDen');
        const den = xl.tierDen;
        const eightDen = xl.eightDen;
        cells = shapes[String(aim)].map(p => ({
            pos: p,
            tier: (aim === 8 && p !== 8) ? 'eight' : tierOf(aim, p),
            den: (aim === 8 && p !== 8) ? eightDen : (den[tierOf(aim, p)] ?? 6)
        }));
    } else {
        // 按排两档——第一排 N/3 + 攻击力，第二排及以后 N/4 + 攻击力（2026-12-12 后排分母 5→4）
        if (!xl.rowDen) throw new Error('缺技能参数: 寒离飒.xuLi.rowDen');
        if (!xl.rowAtkRatio || xl.rowAtkRatio.front == null || xl.rowAtkRatio.back == null) throw new Error('缺技能参数: 寒离飒.xuLi.rowAtkRatio.front / .back');
        const rd = xl.rowDen;
        const hlsAtk = Math.floor(getStat(hls, 'atk'));
        cells = [];
        const frontRow = Math.min(...enemies.filter(e => e.alive).map(e => Math.floor((e.pos - 1) / 3)));
        enemies.filter(e => e.alive).forEach(e => {
            const isFront = Math.floor((e.pos - 1) / 3) === frontRow;
            cells.push({ pos: e.pos, tier: isFront ? 'rowFront' : 'rowBack', den: isFront ? rd.front : rd.back, atkAdd: Math.floor(hlsAtk * (isFront ? xl.rowAtkRatio.front : xl.rowAtkRatio.back)) });
        });
    }

    // —— 真伤声明（ROUND_STAT_GRANT：不吃防不吃闪避，与旧 2/5/8 真伤同通道）——
    const lines = [], hits = [], bounces = [];
    let flight = null, totalDealt = 0;
    if (cells.length) {   // 不再要求 N>0：全屏档的「40% 攻击力」部分与承伤基数无关
        cells.forEach(cell => {
            const u = enemies.find(e => e.alive && e.pos === cell.pos);
            if (!u) return;
            const dmg = Math.floor(N / cell.den) + (cell.atkAdd || 0);
            if (dmg <= 0) return;
            decls.push({ type: EFFECT_TYPES.ROUND_STAT_GRANT, field: 'hp', delta: -dmg, target: u, source: hls, reason: '蓄意轰拳·真伤' });
            recordHpAudit(u, 'hlsBurstDmg', -dmg, '蓄意轰拳·真伤');
            lines.push(`${u.name} −${dmg}（真伤）`);
            hits.push({ uid: u.uid, pos: cell.pos, dmg, tier: cell.tier });
            totalDealt += dmg;
        });
    }

    // —— 瞄 8 特例：8 号被轰穿中列、落 2 号位（战场边缘）撞晕；途经 5/2 有人则崩向两侧（一左一右）——
    if (aim === 8 && N > 0) {
        const victim = enemies.find(e => e.alive && e.pos === 8);
        if (victim) {
            const SIDE_L = { 5: 4, 2: 1 }, SIDE_R = { 5: 6, 2: 3 };
            const u5 = enemies.find(e => e.alive && e.pos === 5 && e !== victim);
            const u2 = enemies.find(e => e.alive && e.pos === 2 && e !== victim);
            let dir5 = null, dir2 = null;
            if (u5 && u2) { // 两人都在：一左一右（老板 05:07 定稿）
                const r = getBattleRng().nextInt(0, 1);
                dir5 = r === 0 ? 'L' : 'R'; dir2 = r === 0 ? 'R' : 'L';
            } else if (u5) { dir5 = getBattleRng().nextInt(0, 1) === 0 ? 'L' : 'R'; }
            else if (u2) { dir2 = getBattleRng().nextInt(0, 1) === 0 ? 'L' : 'R'; }
            // 崩飞落点：优先两侧（按一左一右方向），两侧皆满则环形顺延（拒马蛛规矩；2 号位留给 8 号落）
            const bounceTo = (from, dir) => {
                const order = dir === 'R' ? [SIDE_R[from], SIDE_L[from]] : [SIDE_L[from], SIDE_R[from]];
                for (const p of order) if (p >= 1 && p <= 9 && !enemies.some(e => e.alive && e.pos === p)) return p;
                for (const p of [1, 3, 4, 6, 7, 9]) if (!enemies.some(e => e.alive && e.pos === p)) return p;
                return null; // 满员：原地不动
            };
            const doBounce = (u, from, dir) => {
                if (!u) return;
                const p = bounceTo(from, dir);
                if (p == null || p === from) return;
                moveUnitPosition(u, p, data.log);
                data.log.push({ factType: FACT_TYPES.WIND_ASSAULT_PUSH, data: { label: '蓄意轰拳·崩飞', target: { uid: u.uid, name: u.name }, behindUnit: null, oldPos: from, behindPos: p } });
                bounces.push({ uid: u.uid, from, to: p });
            };
            doBounce(u5, 5, dir5);
            doBounce(u2, 2, dir2);
            // 8 号本体：落 2 号位（撞战场边缘眩晕）；2 被占死不让位则退落最近空格，仍晕
            let land = null;
            if (!enemies.some(e => e.alive && e.pos === 2 && e !== victim)) land = 2;
            else { for (const p of [5, 4, 6, 1, 3, 7, 9]) if (!enemies.some(e => e.alive && e.pos === p)) { land = p; break; } }
            if (land != null && land !== 8) {
                moveUnitPosition(victim, land, data.log);
                data.log.push({ factType: FACT_TYPES.WIND_ASSAULT_PUSH, data: { label: '蓄意轰拳·轰飞', target: { uid: victim.uid, name: victim.name }, behindUnit: null, oldPos: 8, behindPos: land } });
                setStunnedFlag(victim, true);
                emitEvent(victim, UNIT_EVENT_TYPES.HP_CHANGE, { hp: victim.hp, maxHp: victim.maxHp, alive: victim.alive, _stunned: true });
                emitStateChange(victim, STATE_CHANGE_TYPES.STUNNED, {}, data.log);
                data.log.push({ factType: FACT_TYPES.PUSH_STUN, data: { label: '蓄意轰拳', target: { uid: victim.uid, name: victim.name }, pos: land } });
                flight = { uid: victim.uid, from: 8, to: land };
            }
        }
    }

    // —— 吸血 = 总伤害 10%（真实吸血：不吃截脉/寒毒抑疗，绕开治疗打折）——
    let vamp = 0;
    const vampPct = xl.vampPct;
    if (vampPct == null) throw new Error('缺技能参数: 寒离飒.xuLi.vampPct');
    if (totalDealt > 0 && vampPct > 0) {
        // 封顶缺失生命；直接 applyStatChange 带 ignoreHealReduce，庄铮断锤免疗仍照挡（那是免疫不是抑疗）
        const rawVamp = Math.min(Math.floor(totalDealt * vampPct), Math.max(0, hls.maxHp - hls.hp));
        vamp = rawVamp;
        if (vamp > 0) {
            applyStatChange(hls, 'hp', rawVamp, hls, '蓄意轰拳·吸血', true, true, false, true);
            recordHpAudit(hls, 'hlsVamp', vamp, '蓄意轰拳吸血'); // 账本记实际落地值
        }
    }
    // —— 血上限转化 = 总伤害 10%（永久成长；走 ROUND_STAT_GRANT maxHp 原生通道：addMod permanent + refreshMaxHp）——
    const maxHpConvertPct = xl.maxHpConvertPct;
    if (maxHpConvertPct == null) throw new Error('缺技能参数: 寒离飒.xuLi.maxHpConvertPct');
    const maxHpGain = (totalDealt > 0 && maxHpConvertPct > 0) ? Math.floor(totalDealt * maxHpConvertPct) : 0;
    if (maxHpGain > 0) {
        decls.push({ type: EFFECT_TYPES.ROUND_STAT_GRANT, field: 'maxHp', delta: maxHpGain, target: hls, source: hls, reason: '蓄意轰拳·血上限转化' });
    }

    // —— 战报 + 爆发视觉（载荷全可序列化：回放/从机经 SKILL_ANNOUNCE 桥重放，fx/615 按 seq 去重）——
    const isFull = aim < 1 || aim > 9 || !Array.isArray(shapes[String(aim)]);
    const aimLabel = isFull ? '【全屏】' : `【瞄准 ${aim} 号位】`;
    const burstPayload = { seq: nextSeq(), apexUid: hls.uid, aim, taken: N, hits, flight, bounces, vamp };
    pushSkillAnnounce(data.log, hls, '蓄意轰拳', `💥 ${hls.name} 蓄意轰拳${aimLabel}${lines.length ? '：' + lines.join('、') : (N > 0 ? '（范围内无目标）' : '（能量不足，未能轰出）')}；轰拳吸血 ${vamp > 0 ? '+' + fmtNum(vamp) : '0（满血封顶）'}${maxHpGain > 0 ? `；血上限 +${fmtNum(maxHpGain)}` : ''}`, { hlsBurst: burstPayload, voiceCue: { name: '寒离飒', event: 'burst' } });
    // 结算应用：声明统一走 core/217 应用器；击杀落阵亡行（core/213 边裁）——都在 ROUND_END fact 之前。
    resolveRoundStatGrants(decls);
    resolveDeaths(data.A, data.B, data.log);
    // 蓄力结束护盾消散
    setStateShield(hls, 0);
    setExtraShieldPool(hls, 0);   // 20% 独立池随爆发一并清零（2026-11-18 老板拍板）
}