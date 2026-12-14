// render/410-facts-heal.js — 效果域·回血族 fact 渲染器
//   回血族（吸血/回血/九阳/飞行再生/乾坤衍生/生生不息/白骨爪回复）11 条整块迁入。
//   makeHealRenderer 工厂产物与本族手动版放在一起——「加新回血 = 工厂一行 / 手写」，对照更近。
//   dot 工厂产物（玄冥中毒）不在本族：中毒不是回血，放 misc。
export const VER = 'render/410-facts-heal.js V1.2.7';

import { registerFactRenderer } from './406-fact-registry.js';
import { makeHealRenderer, healDisplay } from './413-generic-renderers.js';
import { fmtHpText, fmtNum } from '../infra/102-core-utils.js';
import { FACT_TYPES, BUFF_SUBTYPES } from '../infra/106-battle-enums.js';

// 增量统一口径：符号写在数值外，数值只出绝对值（避免「+-2.6」「--3」这类双符号）
const sgn = (v) => `${v >= 0 ? '+' : '-'}${fmtNum(Math.abs(v || 0))}`;

// Buff 衍生效果（嗜血/热血）
export function renderBloodthirstLeechFact(fact) {
    const d = healDisplay(fact, fact.leechVal);
    const fx = [{ kind: 'heal', amount: d.num }];
    if (fact.isBrother) {
        return { type:'info', text:`<span class="green">🕷️ 蛛血：${fact.unitName} 嗜血狂刀吸血+${d.text}${d.note}</span>`, fx };
    }
    return { type:'info', text:`<span class="green">🗡️ ${fact.unitName} 的嗜血狂刀吸血+${d.text}${d.note}</span>`, fx };
}

export function renderHotBloodHealFact(fact) {
    const d = healDisplay(fact, fact.leech);
    return { type:'info', text:`<span class="green">${fact.tag}：${fact.unitName} 回复+${d.text}${d.note}</span>`, fx: [{ kind: 'heal', amount: d.num }] };
}

// 快乐回血
export function renderKuaiLeHealFact(fact) {
    return {
        type:'info',
        text:`<span class="green">💚 快乐回血：${fact.unitName} 回复${fmtNum(fact.heal)}点生命（${fact.layers}层触发），血量 ${fmtHpText(fact.hpBefore)} → ${fmtHpText(fact.hpAfter)}</span>`,
        fx: [{ kind: 'heal', amount: fact.heal }],
        buffType: BUFF_SUBTYPES.ELITE_KUAILE_HEAL,
        zhouUid: fact.unitUid,
        zhouHpAfter: fact.hpAfter,
        isHealEntry: true,
        healAmount: fact.heal,
        healUnitUid: fact.unitUid
    };
}

// 通用回血：字段 {unitUid, heal, hpBefore/hpAfter 或 newMaxHp, label, icon, mode, anchorVerb}
// 委托 36 的 makeHealRenderer 工厂（三种历史版式）——迁移时按原 mode/icon/label/anchorVerb 传参即逐字节同原样，
// 不传则回落 plusTrail；text 与 fxAnchors 由工厂同源产出，锚点永不哑火（不重造文案模板）
export function renderHealFact(fact) {
    // 自带文案：调用方把整行文本写好（名字/攻防/血量全带上），工厂模板不参与。
    //   仅用于「一行要同时说明多件事」（如以武会友一条写全加攻加防加血），普通回血仍走工厂。
    //   飘字仍由 heal 数值驱动，isHealEntry 三件套照旧。
    if (fact.customText) {
        const n = Number(fact.heal) || 0;
        return {
            type: 'info',
            text: fact.customText,
            fx: [{ kind: 'heal', amount: n }],
            isHealEntry: true,
            healAmount: n,
            healUnitUid: fact.unitUid,
            // 透传技能飘字（以武会友 🐉）：带 floatText 时格子飘技能 logo，不再飘回血数字（2026-12-14 老板口径）
            ...(fact.floatText ? { floatText: fact.floatText } : {})
        };
    }
    // 第 97 轮修锚点静默失效：fallback 原写死 '回复'——HEAL fact 不传 anchorVerb 时
    //   （如唐文亮回春术）锚点「回复+N」与正文「🌿 回春术+N」不符，飘字永不触发（体检实证 9 处）。
    //   改按 render/36 工厂原设计 anchorVerb || label 兜底（label 与正文同源，锚点恒为正文子串）。
    return makeHealRenderer({
        icon: fact.icon || '💚',
        label: fact.label || '回血',
        mode: fact.mode || 'plusTrail',
        anchorVerb: fact.anchorVerb || fact.label || '回复'
    })(fact);
}

// 成昆幻影伪装
export const renderPhantomDisguiseHealFact = makeHealRenderer({ icon: '🎭', label: '幻影伪装', mode: 'colonPlain', isHealEntry: false });

// 飞行再生（V6.3.3 | 补回血弹幕：角色阵亡→全场飞行回 baseRegen，此前只有数值没有日志行和飘字）
// 文案回滚：老板否掉「食腐」命名（不好听），弹幕走正常回血款（❤+N），日志用低调版
export const renderFlyerRegenFact = makeHealRenderer({ icon: '🕊️', label: '飞行再生', mode: 'colonPlain', isHealEntry: true, suffix: f => `（${f.deadCount} 名角色阵亡）` });

// 韦一笑吸血
export const renderWeiLeechFact = makeHealRenderer({ icon: '🦇', label: '青翼蝠王·吸血', mode: 'plusMaxHp', anchorVerb: '吸血' });

// 小昭·姊 乾坤衍生 / 蝶变
export function renderQianKunDerivedFact(fact) {
    // V1.0.9 三段全可选（消融子开关 noQianKunReduce/Heal/Atk 会让对应字段为 null，缺哪段不吐哪段）：
    //   减伤段原有可选护栏；回血/加攻段此前无条件拼串，关子集会渲染出「null治疗null」
    const parts = [];
    if (fact.reduce != null) parts.push(`${fact.targetName}减伤${fmtNum(fact.reduce)}`);
    if (fact.heal != null) parts.push(`${fact.healTargetName}治疗${sgn(fact.heal)}`);
    if (fact.atkGain != null) parts.push(`${fact.atkTargetName}攻击${sgn(fact.atkGain)}`);
    const out = {
        type:'info',
        text:`<span class="gold">🦋 乾坤衍生：${parts.join('，')}</span>`,
        fx: []
    };
    if (fact.heal != null) {
        out.fx.push({ kind: 'heal', amount: fact.heal });
        out.isHealEntry = true;
        out.healAmount = fact.heal;
        out.healUnitUid = fact.healTargetUid;
    }
    if (fact.atkGain != null) {
        out.fx.push({ kind: 'atk', amount: fact.atkGain });
        // 枚举真名是 QIANKUN_ATK（infra/106:300）。旧写法 QIAN_KUN_ATK 恒 undefined，
        //   而 render/416 按 e.buffType === 'qiankun_atk' 分流乾坤衍生加成 ⇒ 分支整条静默失效。
        //   V1.0.9：随 atkGain 联动——关加攻子集时不发乾坤加成标记，416 分流不会拿到 null
        out.buffType = BUFF_SUBTYPES.QIANKUN_ATK;
        out.atkGain = fact.atkGain;
        out.atkTargetUid = fact.atkTargetUid;
    }
    return out;
}

// 张三丰：生生不息（回血 + 溢出转嫁 + 回血转永久攻防）
// 溢出文案分两种：无人可接（无其他存活队友）/ 有人接（再区分接盘者是否真回了血）
export function renderEndlessBreathFact(fact) {
    // 付费触发配套：攻不足未触发 → 灰字明示（此前静默，玩家看不出燃料耗尽）
    if (fact.failReason === 'atk') {
        const via = fact.via ? `${fact.via}想触发` : '';
        return { type:'info', text:`<span class="gray">☯ ${via}生生不息：${fact.unitName} 攻击力不足${fmtNum(fact.atkCost)}点，未能触发</span>` };
    }
    // 攻防明细：回血同时按「实际回血/溢出」两档转永久攻防
    // 二选一：每次触发攻/防只有一边>0，零的那边不显示（「攻+2.6 防+0」→「攻+2.6」）
    const bonus = (atk, def) => {
        const parts = [];
        if (atk > 0) parts.push(`攻${sgn(atk)}`);
        if (def > 0) parts.push(`防${sgn(def)}`);
        return parts.length > 0 ? parts.join(' ') : '';
    };
    const wrap = (t) => t ? `（${t}）` : '';
    // 付费触发：付费路径句首带「消耗N点攻击力」（回合开始免费无此前缀）
    const costTag = fact.cost ? `消耗${fmtNum(fact.cost)}点攻击力，` : '';
    // 抑疗提示（2026-11-19）：生生不息直扣血不走 HEAL 声明，抑疗三件套由 311 挂上
    //   （healRaw 声明值 / healNominal 抑疗后应发 / healMods 原因清单）——只在自己真回了血时显示，
    //   正常回血零噪音；癫乱回（heal=0）不套这里，原因写在 311 的公告行。
    const modNote = (() => {
        const mods = Array.isArray(fact.healMods) ? fact.healMods : [];
        if (mods.length === 0 || !(fact.heal > 0)) return '';
        const parts = [];
        if (typeof fact.healRaw === 'number') parts.push(`应回${fmtNum(fact.healRaw)}`);
        if (typeof fact.healNominal === 'number' && fact.healNominal !== fact.healRaw) parts.push(`抑疗后${fmtNum(fact.healNominal)}`);
        if (typeof fact.healNominal === 'number' && fact.heal < fact.healNominal) parts.push(`缺口仅${fmtNum(fact.heal)}`);
        return parts.length > 0 ? `（${mods.join('+')}：${parts.join('，')}）` : `（${mods.join('+')}）`;
    })();
    const self = `${costTag}${fact.heal > 0 ? `回复${fmtNum(fact.heal)}点生命${modNote}` : '生命已满'}${wrap(bonus(fact.atkGain, fact.defGain))}`;
    let tail = '';
    if (fact.overflow > 0) {
        // 溢出目标改为随机（满血也可被选中）后，三种情况要分开写：
        // ① 无人可接（除张三丰外无存活友方）② 接盘者确实回了血 ③ 接盘者已满血，本次溢出作废
        if (!fact.overflowToName) {
            tail = `，溢出${fmtNum(fact.overflow)}点（无其他存活队友）`;
        } else {
            const recv = fact.overflowHealed > 0 ? `回复${fmtNum(fact.overflowHealed)}点` : '已满血未回血';
            const b = bonus(fact.overflowAtkGain, fact.overflowDefGain);
            tail = `，溢出${fmtNum(fact.overflow)}点转给${fact.overflowToName}（${recv}${b ? '，' + b : ''}）`;
        }
    }
    return { type:'info', text:`<span class="green">☯ 生生不息：${fact.unitName} ${self}${tail}</span>` };
}

export function renderClawHealFact(fact) {
    // 白骨爪回血：声明值 totalHeal 可能被点穴截脉/寒毒打折，core/217 回写 healActual/healMods
    //   → 显示实落值并注明原因（例：19.5（点穴截脉（回复-50%），原 39））
    const d = healDisplay(fact, fact.totalHeal);
    return { type:'info', text:`<span class="green">💚 宋青书因九阴白骨爪共回复${d.text}点生命${d.note}</span>`, fx: [{ kind: 'heal', amount: d.num }] };
}

// ── 注册 ────────────────────────────────────────────────
registerFactRenderer(FACT_TYPES.BLOOD_THIRST_LEECH, renderBloodthirstLeechFact);
registerFactRenderer(FACT_TYPES.HOT_BLOOD_HEAL, renderHotBloodHealFact);
registerFactRenderer(FACT_TYPES.KUAI_LE_HEAL, renderKuaiLeHealFact);
registerFactRenderer(FACT_TYPES.HEAL, renderHealFact);
    registerFactRenderer(FACT_TYPES.PHANTOM_DISGUISE_HEAL, renderPhantomDisguiseHealFact);
    registerFactRenderer(FACT_TYPES.FLYER_REGEN, renderFlyerRegenFact);
registerFactRenderer(FACT_TYPES.WEI_LEECH, renderWeiLeechFact);
registerFactRenderer(FACT_TYPES.QIAN_KUN_DERIVED, renderQianKunDerivedFact);
registerFactRenderer(FACT_TYPES.ENDLESS_BREATH, renderEndlessBreathFact);
registerFactRenderer(FACT_TYPES.CLAW_HEAL, renderClawHealFact);

// 圣火令·救援（2026-11-13）：走通用工厂，与其它回血同构
// 独立成组（2026-11-19 老板拍板）：主动技不与前面那次攻击挤在同一组
const _renderHexActiveHeal = makeHealRenderer({
    icon: '🔥', label: '圣火令·救援', mode: 'plusTrail', anchorVerb: '恢复'
});
export function renderHexActiveHealFact(fact) {
    const e = _renderHexActiveHeal(fact);
    if (e && !Array.isArray(e)) e.needsSeparator = true;
    return e;
}
registerFactRenderer(FACT_TYPES.HEX_ACTIVE_HEAL, renderHexActiveHealFact);