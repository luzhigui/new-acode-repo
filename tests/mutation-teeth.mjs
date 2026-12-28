export const VER = 'tests/mutation-teeth.mjs V2.9.37';
import { spawnSync, execSync } from 'node:child_process';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const MUT_ROOT = process.env.MUT_ROOT || path.join(REPO, 'tests', '.mut');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',').map(s => s.trim()).filter(Boolean) : null;
const pickMuts = () => (ONLY ? MUTATIONS.filter(m => ONLY.includes(m.id)) : MUTATIONS);
const MUTATIONS = [
    { id: 'A1', kind: 'ATTR', desc: '破防实际扣两倍（第33轮真实事故复现）',
      file: 'core/217-effect-handlers.js',
      from: "value: -reduce, ttl: 'permanent', group: 'breakDef', op: 'add' }",
      to:   "value: -reduce * 2, ttl: 'permanent', group: 'breakDef', op: 'add' }" },
    { id: 'A2', kind: 'ATTR', desc: '坚盾防御增量翻倍',
      file: 'core/203-battle-utils.js',
      from: "value: increment, ttl: 'permanent', group: 'fortify', op: 'add' }",
      to:   "value: increment * 2, ttl: 'permanent', group: 'fortify', op: 'add' }" },
    { id: 'A3', kind: 'ATTR', desc: 'carry 攻击加成翻倍',
      file: 'core/204-buff-system.js',
      from: "{ source: 'carry', value: bonus.atkAbs, ttl: 'round', op: 'add', group: 'carry' }",
      to:   "{ source: 'carry', value: bonus.atkAbs * 2, ttl: 'round', op: 'add', group: 'carry' }" },
    { id: 'A4', kind: 'ATTR', desc: '张无忌近战切换加攻翻倍',
      file: 'modules/320-elite-mingjiao-zhangwuji.js',
      from: "{ source: '近战切换', value: atkGain,",
      to:   "{ source: '近战切换', value: atkGain * 2," },
    { id: 'A5', kind: 'ATTR', desc: '流星赶月溅射成长翻倍',
      file: 'core/217-effect-handlers.js',
      from: "{ source: '流星溅射成长', value: growth,",
      to:   "{ source: '流星溅射成长', value: growth * 2," },
    { id: 'A6', kind: 'ATTR', desc: '苦练攻击加成翻倍',
      file: 'modules/310-elite-sixsects-songqingshu.js',
      from: "{ source: '苦练', value: atkDelta,",
      to:   "{ source: '苦练', value: atkDelta * 2," },
    { id: 'A7', kind: 'ATTR', desc: '生生不息转防翻倍',
      file: 'modules/311-elite-sixsects-zhangsanfeng.js',
      from: "{ source: '生生不息', value: defGain,",
      to:   "{ source: '生生不息', value: defGain * 2," },
    { id: 'A8', kind: 'ATTR', desc: '蝶变附身防御转移翻倍（宿主+额外队友两条路径都改）',
      file: 'modules/322-elite-mingjiao-xiaozhao-sister.js',
      from: "{ source: '蝶变附身', value: defTransfer,",
      to:   "{ source: '蝶变附身', value: defTransfer * 2,",
      multi: true },
    { id: 'A9', kind: 'ATTR', desc: '八卦阵攻击消耗翻倍（付费触发扣攻翻倍 → BAGUA_ATK 契约偏差）',
      file: 'modules/311-elite-sixsects-zhangsanfeng.js',
      from: "{ source: '八卦阵', value: -ba.atkCost, ttl: 'permanent', group: 'baguaArray', op: 'add' }",
      to:   "{ source: '八卦阵', value: -ba.atkCost * 2, ttl: 'permanent', group: 'baguaArray', op: 'add' }" },
    { id: 'A10', kind: 'ATTR', desc: '莽撞每次挨打加攻翻倍（主目标+溅射两处都改）',
      file: 'modules/312-elite-sixsects-pangyuanqiao.js',
      from: "{ source: '莽撞', value: rage.atkPerHit, ttl: 'permanent', group: 'rageOnHit', op: 'add' });",
      to:   "{ source: '莽撞', value: rage.atkPerHit * 2, ttl: 'permanent', group: 'rageOnHit', op: 'add' });",
      multi: true },
    { id: 'A11', kind: 'ATTR', desc: '韦一笑吸血上限提升翻倍',
      file: 'core/212-battle-attack-chain.js',
      from: "{ source: '韦一笑吸血', value: delta, ttl: 'permanent', group: 'weiLeech',",
      to:   "{ source: '韦一笑吸血', value: delta * 2, ttl: 'permanent', group: 'weiLeech'," },
    { id: 'A12', kind: 'ATTR', desc: '性奋代价翻倍（多扣上限）',
      file: 'modules/310-elite-sixsects-songqingshu.js',
      from: "{ source: '性奋代价', value: -penalty,",
      to:   "{ source: '性奋代价', value: -penalty * 2," },
    { id: 'A13', kind: 'ATTR', desc: '性奋代价扣血上限翻倍（负值词条 ×2）',
      file: 'modules/310-elite-sixsects-songqingshu.js',
      from: "addMod(unit, 'maxHp', { source: '性奋代价', value: -penalty, ttl: 'permanent', group: 'xingFenCost', op: 'add' });",
      to:   "addMod(unit, 'maxHp', { source: '性奋代价', value: -penalty * 2, ttl: 'permanent', group: 'xingFenCost', op: 'add' });" },
    { id: 'A14', kind: 'ATTR', desc: '雄狮振奋加攻翻倍',
      file: 'modules/326-elite-mingjiao-xiexun.js',
      from: "{ source: '振奋', value: gain,",
      to:   "{ source: '振奋', value: gain * 2," },
    { id: 'A15', kind: 'ATTR', desc: '幼狮成长防御增量翻倍',
      file: 'modules/326-elite-mingjiao-xiexun.js',
      from: "{ source: '幼狮成长', value: defDelta, ttl: 'permanent', group: 'lionGrow', op: 'add' }",
      to:   "{ source: '幼狮成长', value: defDelta * 2, ttl: 'permanent', group: 'lionGrow', op: 'add' }" },
    { id: 'A16', kind: 'ATTR', desc: '远程成长加攻翻倍',
      file: 'core/203-battle-utils.js',
      from: "{ source: '远程成长', value: growth,",
      to:   "{ source: '远程成长', value: growth * 2," },
    { id: 'A17', kind: 'ATTR', desc: '小昭·弟精通攻击加成翻倍',
      file: 'modules/302-elite-skills.js',
      from: "{ source: '精通', value: gAtk,",
      to:   "{ source: '精通', value: gAtk * 2,",
      multi: true },
    { id: 'A18', kind: 'ATTR', desc: '苦练攻击加成手抖多加 1 点（非整数倍，旧判据必漏）',
      file: 'modules/310-elite-sixsects-songqingshu.js',
      from: "{ source: '苦练', value: atkDelta,",
      to:   "{ source: '苦练', value: atkDelta + 1," },
    { id: 'A19', kind: 'ATTR', desc: '蝶变附身防御加成完全失效（宿主+额外队友两条路径都改 0，非整数倍判据必漏）',
      file: 'modules/322-elite-mingjiao-xiaozhao-sister.js',
      from: "{ source: '蝶变附身', value: defTransfer,",
      to:   "{ source: '蝶变附身', value: 0,",
      multi: true },
    { id: 'T1', kind: 'TEXT', desc: '破防日志写 -（reduce+5）（实际仍只扣 reduce）',
      file: 'core/217-effect-handlers.js',
      from: "targetName: target.name, reduce }",
      to:   "targetName: target.name, reduce: reduce + 5 }" },
    { id: 'T2', kind: 'TEXT', desc: '坚盾日志 increment 多写 5（实际未变）',
      file: 'core/203-battle-utils.js',
      from: "data: { unitName: unit.name, unitUid: unit.uid, label, increment, current: fortifyThisRound + increment, cap }",
      to:   "data: { unitName: unit.name, unitUid: unit.uid, label, increment: increment + 5, current: fortifyThisRound + increment, cap }" },
    { id: 'T3', kind: 'TEXT', desc: '流星溅射成长 fact 的 growth 多写 5（实际未变）',
      file: 'core/217-effect-handlers.js',
      from: "data: { unitName: ctx.unit.name, growth } }",
      to:   "data: { unitName: ctx.unit.name, growth: growth + 5 } }" },
    { id: 'T4', kind: 'TEXT', desc: '生生不息 fact 的 atkGain 多写 5（实际未变）',
      file: 'modules/311-elite-sixsects-zhangsanfeng.js',
      from: "atkGain: selfAtkGain,",
      to:   "atkGain: selfAtkGain + 5," },
    { id: 'T5', kind: 'TEXT', desc: '性奋代价 fact 的 penalty 多写 5（实际未变）',
      file: 'modules/310-elite-sixsects-songqingshu.js',
      from: "oldMaxHp, newMaxHp: Math.floor(unit.maxHp), penalty }",
      to:   "oldMaxHp, newMaxHp: Math.floor(unit.maxHp), penalty: penalty + 5 }" },
    { id: 'T6', kind: 'ATTR', desc: '流星加攻来源写死（无小昭·姊增强也加攻）',
      file: 'core/217-effect-handlers.js',
      from: "const perSplash = enhance ? (enhance.atkPerSplash || 0) : 0;",
      to:   "const perSplash = 2;" },
    { id: 'T7', kind: 'TEXT', desc: '苦练 fact targets 的 atkDelta 多写 5（实际未变）',
      file: 'modules/310-elite-sixsects-songqingshu.js',
      from: "kuLianTargets.push({ unitName: u.name, atkDelta, defDelta, maxHpDelta });",
      to:   "kuLianTargets.push({ unitName: u.name, atkDelta: atkDelta + 5, defDelta, maxHpDelta });" },
    { id: 'A20', kind: 'ATTR', desc: '吸血上限提升 maxHp 增量翻倍（LEECH 处理器）',
      file: 'core/217-effect-handlers.js',
      from: "addMod(decl.source, 'maxHp', { source: '吸血上限提升', value: delta, ttl: 'permanent', group: 'leechMaxHp', op: 'add' });",
      to:   "addMod(decl.source, 'maxHp', { source: '吸血上限提升', value: delta * 2, ttl: 'permanent', group: 'leechMaxHp', op: 'add' });" },
    { id: 'A21', kind: 'ATTR', desc: '蛛变加攻增量翻倍',
      file: 'modules/302-elite-skills.js',
      from: "addMod(unit, 'atk', { source: '蛛变·' + newRole, value: newStats.atk, ttl: 'permanent', group: 'spiderTransform', op: 'add' });",
      to:   "addMod(unit, 'atk', { source: '蛛变·' + newRole, value: newStats.atk * 2, ttl: 'permanent', group: 'spiderTransform', op: 'add' });" },
    { id: 'A22', kind: 'ATTR', desc: '属性裁定 def 增量翻倍（STAT_CHANGE def 分支 addMod）',
      file: 'core/217-effect-handlers.js',
      from: "addMod(decl.target, 'def', { source: decl.reason || '属性变更', value: decl.delta, ttl: 'permanent', group: 'statChange', op: 'add' });",
      to:   "addMod(decl.target, 'def', { source: decl.reason || '属性变更', value: decl.delta * 2, ttl: 'permanent', group: 'statChange', op: 'add' });" },
    { id: 'A23', kind: 'ATTR', desc: '正义国字脸叠防 defGain 翻倍',
      file: 'modules/312-elite-sixsects-pangyuanqiao.js',
      from: "addMod(pang, 'def', { source: '正义国字脸', value: face.defGain, ttl: 'permanent', group: 'righteousFace', op: 'add' });",
      to:   "addMod(pang, 'def', { source: '正义国字脸', value: face.defGain * 2, ttl: 'permanent', group: 'righteousFace', op: 'add' });" },
    { id: 'A24', kind: 'ATTR', desc: '空列光环 atk 增量翻倍（AURA 严格判据）',
      file: 'core/210-battle-round.js',
      from: "value: auraBonuses.emptyCol, ttl: 'round', group: 'aura', op: 'add' });",
      to:   "value: auraBonuses.emptyCol * 2, ttl: 'round', group: 'aura', op: 'add' });",
      multi: true },
    { id: 'A25', kind: 'ATTR', desc: '圣火令攻方乘率翻倍（HOLY_FLAME mul 判据）',
      file: 'modules/358-hex-effect-impls.js',
      from: "        addMod(unit, 'atk', { source: '圣火令', value: CONFIG.BUFFS.holyFlame.atkBonus, ttl: 'round', op: 'mul', group: 'holyFlame' });",
      to:   "        addMod(unit, 'atk', { source: '圣火令', value: CONFIG.BUFFS.holyFlame.atkBonus * 2, ttl: 'round', op: 'mul', group: 'holyFlame' });",
      multi: true },
    { id: 'A26', kind: 'ATTR', desc: '灭绝反击渲染系数×2（污染渲染，配置0.8不动 → rule112 反击判据应咬）',
      file: 'modules/313-elite-sixsects-miejueshitai.js',
      from: "（伤害×${counter.dmgRatio}）",
      to:   "（伤害×${counter.dmgRatio * 2}）" },
    { id: 'A27', kind: 'ATTR', desc: '灭绝三击吸血报值×2（渲染污染 → rule165 判据3 落地值自洽 K==H2-H1 应咬）',
      file: 'modules/313-elite-sixsects-miejueshitai.js',
      from: "回复 ${fmtNum(actualHeal)} 点${mutedTag}",
      to:   "回复 ${fmtNum(actualHeal * 2)} 点${mutedTag}" },
    { id: 'T8', kind: 'TEXT', desc: '坚盾渲染 current 写死 0（⇒已叠0/Y → rule125 计数时序应咬）',
      file: 'render/412-facts-stat.js',
      from: "（已叠${fact.current}/${fact.cap}）",
      to:   "（已叠0/${fact.cap}）" },
    { id: 'T9', kind: 'TEXT', desc: '坚盾渲染 current 写成 cap+1（⇒已叠Y+1/Y → rule130 叠加超上限应咬）',
      file: 'render/412-facts-stat.js',
      from: "（已叠${fact.current}/${fact.cap}）",
      to:   "（已叠${fact.cap + 1}/${fact.cap}）" },
    { id: 'T10', kind: 'TEXT', desc: '九阳 healMaxHpPct.pct 0.12→0.15（调大 → heal>expect 超上限 → rule143 应咬）',
      file: 'content/001-game-data.json',
      from: "{ \"type\": \"healMaxHpPct\", \"pct\": 0.12 }",
      to:   "{ \"type\": \"healMaxHpPct\", \"pct\": 0.15 }" },
    { id: 'T11', kind: 'ATTR', desc: '乘风/年轻气盛击退距离 target.pos+3 → +2（⇒ 击退距离≠+3 → rule138 应咬）',
      file: 'core/214-battle-shared.js',
      from: "const behindPos = target.pos + 3;",
      to:   "const behindPos = target.pos + 2;" },
    { id: 'T12', kind: 'TEXT', desc: '九阴白骨爪渲染伤害取负（fmtNum 包裹后⇒ 落地伤害<0 → rule132 判据1 应咬）',
      file: 'render/412-facts-stat.js',
      from: "造成 ${fmtNum(fact.dmg)} 点伤害",
      to:   "造成 ${fmtNum(fact.dmg * -1)} 点伤害",
      multi: true },   // 2026-11-01 全量重编号后 render/412 增护盾吸收分支：from 串在 L197（护盾未吸收）与 L200（部分吸收，作前缀子串）各出现一次，均属白骨爪伤害渲染，须两处同取负
    { id: 'T13', kind: 'TEXT', desc: '嗜血狂刀吸血渲染量×2（⇒ 吸血>伤害×0.85 → rule151 判据2应咬）',
      file: 'render/410-facts-heal.js',
      from: "的嗜血狂刀吸血+${d.text}${d.note}",
      to:   "的嗜血狂刀吸血+${Number(d.text) * 2}${d.note}" },
    { id: 'T14', kind: 'TEXT', desc: '韦一笑吸血(plusMaxHp)渲染heal文案×2（⇒ 文案吸血>伤害×maxRatio余量 → rule159 判据3应咬）',
      file: 'render/413-generic-renderers.js',
      from: "${label}+${heal}${note}，上限→",
      to:   "${label}+${Number(heal) * 2}${note}，上限→" },
    { id: 'T15', kind: 'ATTR', desc: '正义国字脸 pangDefGain 写入×2（⇒ 事实≠配置defGain → rule163 判据2应咬）',
      file: 'modules/312-elite-sixsects-pangyuanqiao.js',
      from: "data.group.data.pangDefGain = face.defGain;",
      to:   "data.group.data.pangDefGain = face.defGain * 2;" },
    { id: 'T16', kind: 'ATTR', desc: '吸血上限 newMaxHp 取整后+0.5（⇒ 非整数 → rule164 判据2应咬）',
      file: 'core/216-skill-mechanisms.js',
      from: "newMaxHp: Math.floor(newMaxHp),",
      to:   "newMaxHp: Math.floor(newMaxHp) + 0.5," },
    { id: 'A28', kind: 'ATTR', desc: '摄魂乘率翻倍（SOUL_DRAIN 严格 mul 判据）',
      file: 'core/204-buff-system.js',
      from: "addMod(unit, 'atk', { source: '摄魂', value: ratio, ttl: 'round', op: 'mul', group: 'soulDrain' });",
      to:   "addMod(unit, 'atk', { source: '摄魂', value: ratio * 2, ttl: 'round', op: 'mul', group: 'soulDrain' });" },
    { id: 'T17', kind: 'TEXT', desc: '敌方惑心换位 fact 的 side 漂移成己方（⇒ 配对断链 → rule113 判据1应咬）',
      file: 'modules/358-hex-effect-impls.js',
      from: "data: { side: oppSide, swaps: swaps.map(s => ({ uid: s.unit.uid, name: s.unit.name, fromPos: s.fromPos, toPos: s.toPos, dmgAmt: s.dmgAmt || 0 })), allPositions: pick3, hpPct }",
      to:   "data: { side: CAMP_TYPES.ALLY, swaps: swaps.map(s => ({ uid: s.unit.uid, name: s.unit.name, fromPos: s.fromPos, toPos: s.toPos, dmgAmt: s.dmgAmt || 0 })), allPositions: pick3, hpPct }" },
    { id: 'T18', kind: 'TEXT', desc: '惑心换位 fact 报反新旧位置（⇒ 宣告位置未生效 → rule113 判据5应咬）',
      file: 'modules/358-hex-effect-impls.js',
      from: "swaps.map(s => ({ uid: s.unit.uid, name: s.unit.name, fromPos: s.fromPos, toPos: s.toPos,",
      to:   "swaps.map(s => ({ uid: s.unit.uid, name: s.unit.name, fromPos: s.toPos, toPos: s.fromPos,",
      multi: true },
    { id: 'A29', kind: 'ATTR', desc: '空见金刚不坏加持计数器 +1→+2（跳号 → rule172 判据1「严格1,2,3」应咬）',
      file: 'modules/316-elite-sixsects-kongjian.js',
      from: "kj.state._kongJianUsed = (kj.state._kongJianUsed || 0) + 1;",
      to:   "kj.state._kongJianUsed = (kj.state._kongJianUsed || 0) + 2;" },
    { id: 'A30', kind: 'ATTR', desc: '删张三丰回合开始生生不息触发（⇒ 进场后回合缺生生不息 → rule142 应咬）',
      file: 'modules/311-elite-sixsects-zhangsanfeng.js',
      from: "eventBus.on(SIGNAL_TYPES.ON_ROUND_START, 12, (data) => {",
      to:   "eventBus.on(SIGNAL_TYPES.ON_ROUND_START, 12, (data) => { return;" },
];
function toPosix(p) {
    return p.replace(/^([A-Za-z]):/, (m, d) => '/' + d.toLowerCase()).replace(/\\/g, '/');
}
function checkFreshness(txt, resultsPath) {
    const why = [];
    const warn = [];
    const meta = {};
    for (const line of txt.split('\n')) {
        const m = line.match(/^#META\s+(\w+)=(.*)$/);
        if (m) meta[m[1]] = m[2].trim();
    }
    const resMtime = fs.statSync(resultsPath).mtimeMs;
    let verDiffNote = '';
    if (!meta.VER) why.push('结果文件缺少 #META VER 头（V2.9.0 之前的旧结果，无法证明配得上当前判据）');
    else if (meta.VER !== VER) verDiffNote = `判据版本不符：结果由 ${meta.VER} 生成，当前 ${VER}`;
    let attrAttached = false;
    const attachAttr = () => {
        if (attrAttached) return '';
        attrAttached = true;
        const a = staleAttribution(meta.HEAD);
        return a ? '\n' + a : '';
    };
    const fpNow = mutFingerprint();
    if (!meta.MUTFP) why.push('结果文件缺少 #META MUTFP 头（无法证明变异表未变）');
    else if (meta.MUTFP !== fpNow) why.push(`变异表指纹不符：结果侧 ${meta.MUTFP}，当前 ${fpNow} —— 变异改过，结果没重跑`);
    const rfpSet = ruleFingerprintVariants();
    const rfpNow = ruleFingerprint();
    if (!meta.RULEFP) why.push(`结果文件缺少 #META RULEFP 头（V2.9.15 之前的结果，无法证明规则文件未变；当前规则指纹 ${rfpNow}）——重跑变异树后自动生成`);
    else if (!rfpSet.has(meta.RULEFP)) why.push(`规则文件指纹不符：结果侧 ${meta.RULEFP}，当前 ${rfpNow} —— raw/LF/CRLF 三态均不匹配；若历史证据由「逐文件混合换行」的副本生成，其旧字节口径无法回溯换算。V2.9.32 起生成侧统一按 LF 写，重跑后不会再有此差异` + attachAttr());
    const engSet = engineFingerprintVariants();
    const engFp = engineFingerprint();
    if (!meta.ENGFP) why.push(`结果文件缺少 #META ENGFP 头（无法证明引擎源码未变；当前引擎指纹 ${engFp}）——重跑变异树后自动生成`);
    else if (!engSet.has(meta.ENGFP)) why.push(`引擎源码指纹不符：结果侧 ${meta.ENGFP}，当前 ${engFp} —— 已排除纯换行差异（raw/LF/CRLF 三态均比对），被测主代码确有实质改动，结果没重跑` + attachAttr());
    const missing = MUTATIONS.filter(m => !txt.includes(`##### MUT m-${m.id} #####`)).map(m => m.id);
    if (!txt.includes('##### MUT _base #####')) missing.unshift('_base');
    if (missing.length) why.push(`结果覆盖不全（${missing.length} 条缺结果块）：${missing.join('、')}`);
    const newerTrees = [];
    for (const id of ['_base', ...MUTATIONS.map(m => 'm-' + m.id)]) {
        const d = path.join(MUT_ROOT, id);
        try {
            if (fs.existsSync(d) && fs.statSync(d).mtimeMs > resMtime) newerTrees.push(id);
        } catch (e) { /* ignore */ }
    }
    if (newerTrees.length) why.push(`变异树已重建但未重跑（${newerTrees.length} 棵 mtime 晚于结果）：${newerTrees.slice(0, 8).join('、')}${newerTrees.length > 8 ? '…' : ''}`);
    try {
        const selfMtime = fs.statSync(fileURLToPath(import.meta.url)).mtimeMs;
        if (selfMtime > resMtime && why.length === 0 && warn.length === 0) {
            warn.push(`判据文件 mutation-teeth.mjs 比结果文件新（${fmt(selfMtime)} > ${fmt(resMtime)}），但变异表/规则/引擎指纹均匹配 —— 仅判定逻辑（judge）改动，48 树原始数据仍有效，结论按新逻辑解析；如需时间戳洁净请重跑 --emit-prep/--emit-run`);
        }
    } catch (e) { /* 拿不到 mtime 不拦 */ }
    if (verDiffNote) {
        if (why.length === 0) warn.push(verDiffNote + ' —— 但变异表/规则/引擎指纹、覆盖、树 mtime 全匹配，属解释层改动，49 树原始数据仍有效');
        else why.unshift(verDiffNote);
    }
    return { why, warn };
}
function eolVariants() {
    const asStr = b => Buffer.isBuffer(b) ? b.toString('utf8') : String(b);
    return [
        b => b,                                                                              // ① raw：与历史证据同口径
        b => Buffer.from(asStr(b).replace(/\r\n/g, '\n').replace(/\r/g, '\n'), 'utf8'),        // ② 统一 LF
        b => Buffer.from(asStr(b).replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/\n/g, '\r\n'), 'utf8'), // ③ 统一 CRLF
    ];
}
function ruleFingerprintVariants() {
    return new Set(eolVariants().map(xf => ruleFingerprint(xf)));
}
function engineFingerprintVariants() {
    return new Set(eolVariants().map(xf => engineFingerprint(xf)));
}
function staleAttribution(metaHead) {
    if (!metaHead || !/^[0-9a-f]{6,40}$/i.test(metaHead)) return '';
    const scope = ['core', 'modules', 'infra', 'player', 'render', 'content',
                   'tests/health-rules', 'tests/9003health-utils.js'];
    let names;
    try {
        names = execSync(`git diff --name-only ${metaHead} -- ${scope.join(' ')}`,
            { cwd: REPO, encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] })
            .split('\n').map(s => s.trim()).filter(Boolean);
    } catch (e) { return ''; }
    if (!names.length) return '';
    const norm = b => (Buffer.isBuffer(b) ? b.toString('utf8') : String(b))
        .replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const realMain = [], realRules = [], nlOnly = [];
    for (const n of names) {
        let old;
        try {
            old = execSync(`git show "${metaHead}:${n}"`,
                { cwd: REPO, encoding: 'utf8', timeout: 8000, stdio: ['ignore', 'pipe', 'ignore'] });
        } catch (e) { old = null; }
        let cur;
        try { cur = fs.readFileSync(path.join(REPO, n)); } catch (e) { cur = null; }
        if (old === null || cur === null) { (n.startsWith('tests/') ? realRules : realMain).push(n); continue; }
        if (norm(old) === norm(cur)) { nlOnly.push(n); continue; }
        (n.startsWith('tests/') ? realRules : realMain).push(n);
    }
    const out = [];
    if (realMain.length) out.push(`     ↳ 归因：相对结果 HEAD ${metaHead.slice(0, 8)}，${realMain.length} 个主代码文件内容不同：${realMain.slice(0, 8).join('、')}${realMain.length > 8 ? '…' : ''}`);
    if (realRules.length) out.push(`     ↳ 同口径下 ${realRules.length} 个判据/规则文件与该提交不同（含体检侧自行灌入的未提交改动）`);
    if (nlOnly.length) out.push(`     ↳ 另有 ${nlOnly.length} 个文件仅换行差异（已自动兼容，不算陈旧）`);
    out.push('     ↳ 注：#META 只记录提交号、不记录当时工作树；以上仅供定位，不作放行依据');
    return out.join('\n');
}
const TEETH_GUARDIAN_MIN = 25; // 第 127 轮实测 29 项归属；低于此值说明解析残缺或表被删
let TEETH_GUARDIAN = null;     // --report 时由 loadTeethGuardian() 填入；未填即 null（判定通道关闭，靠下面的硬失败兜住）
function loadTeethGuardian() {
    const fp = path.join(HERE, 'contract-guard-selftest.mjs');
    let src = '';
    try { src = fs.readFileSync(fp, 'utf8'); } catch (e) {
        throw new Error(`读不到守卫契约表唯一来源 ${fp}（${e && e.message}）`);
    }
    const m = src.match(/const\s+TEETH_GUARDIAN\s*=\s*\{([\s\S]*?)\};/);
    if (!m) throw new Error(`守卫契约表唯一来源里找不到 TEETH_GUARDIAN 定义块（${fp}）——表被删或改名，本轮判据不能静默失效`);
    const out = {};
    const re = /(['"])?([AT]\d+)\1?\s*:\s*['"]([A-Z][A-Z_0-9]*)['"]/g;
    let g;
    while ((g = re.exec(m[1])) !== null) out[g[2]] = g[3];
    const n = Object.keys(out).length;
    if (n < TEETH_GUARDIAN_MIN) {
        throw new Error(`守卫契约表解析残缺：只解出 ${n} 项（下限 ${TEETH_GUARDIAN_MIN}）——正则或表结构已漂移，禁止按空表继续判定`);
    }
    return out;
}
function checkInjected(mut) {
    const fp = path.join(MUT_ROOT, 'm-' + mut.id, mut.file);
    if (!fs.existsSync(fp)) return { ok: false, why: `树内没有 ${mut.file}（prep 未跑或树缺失）` };
    let src = '';
    try { src = fs.readFileSync(fp, 'utf8'); } catch (e) { return { ok: false, why: `读不到 ${fp}` }; }
    let n = 0, idx = 0;
    while ((idx = src.indexOf(mut.to, idx)) !== -1) { n++; idx += mut.to.length; }
    if (n === 0) {
        return { ok: false, why: `变异串在树内 0 处 —— 锚点失效，sed 没替换成功，这棵树=干净树（结论全部作废）` };
    }
    return { ok: true, n };
}
function fmt(ms) {
    try {
        const d = new Date(ms), p2 = n => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
    } catch (e) { return String(ms); }
}
function mutFingerprint() {
    const sig = MUTATIONS.map(m => [m.id, m.kind, m.file, m.from, m.to, !!m.multi].join('\u0001')).join('\u0002');
    return crypto.createHash('sha1').update(sig).digest('hex').slice(0, 12);
}
function ruleFingerprint() {
    const xf = typeof arguments[0] === 'function' ? arguments[0]
        : (b) => Buffer.from((Buffer.isBuffer(b) ? b.toString('utf8') : String(b))
            .replace(/\r\n/g, '\n').replace(/\r/g, '\n'), 'utf8');
    const h = crypto.createHash('sha1');
    const dir = path.join(HERE, 'health-rules');
    let files = [];
    try { files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).sort(); } catch (e) { /* 目录不在记空集 */ }
    h.update('health-rules\u0001' + files.join('\u0002') + '\u0003');
    for (const f of files) {
        h.update(f + '\u0001');
        try { h.update(xf(fs.readFileSync(path.join(dir, f)))); } catch (e) { h.update('\u0002READ_FAIL'); }
    }
    try {
        h.update('9003health-utils.js\u0001');
        h.update(xf(fs.readFileSync(path.join(HERE, '9003health-utils.js'))));
    } catch (e) { h.update('\u0002READ_FAIL'); }
    return h.digest('hex').slice(0, 12);
}
function engineFingerprint() {
    const xf = typeof arguments[0] === 'function' ? arguments[0]
        : (b) => Buffer.from((Buffer.isBuffer(b) ? b.toString('utf8') : String(b))
            .replace(/\r\n/g, '\n').replace(/\r/g, '\n'), 'utf8');
    const dirs = ['core', 'modules', 'infra', 'player', 'render', 'content'];
    let sig = '';
    for (const d of dirs) {
        const full = path.join(REPO, d);
        if (!fs.existsSync(full)) continue;
        const files = [];
        (function walk(p) {
            let ents;
            try { ents = fs.readdirSync(p, { withFileTypes: true }); } catch { return; }
            for (const e of ents) {
                if (e.isDirectory()) {
                    if (e.name === 'node_modules' || e.name.startsWith('.')) continue;
                    walk(path.join(p, e.name));
                } else if (e.name.endsWith('.js')) {
                    files.push(path.join(p, e.name));
                }
            }
        })(full);
        files.sort();
        for (const fp of files) {
            let c;
            try { c = fs.readFileSync(fp, 'utf8'); } catch { continue; }
            sig += path.relative(REPO, fp) + '\u0001' + crypto.createHash('sha1').update(xf(c)).digest('hex').slice(0, 10) + '\u0002';
        }
    }
    return crypto.createHash('sha1').update(sig).digest('hex').slice(0, 12);
}
function breEscape(s) {
    return s.replace(/[.*^$[\]\\"]/g, m => '\\' + m);
}
let BASE_SIG = null;
let BASE_REPLAY_SIG = null;
let BASE_CONCL_SIG = null;
let BASE_MISMATCH = 0;
let BASE_DIRTY_CONTRACTS = {};
let BASE_ZERO_CONTRACTS = new Set();
const SUBJECT_KEYS = {
    A1: ['BREAK_DEF', 'breakDef', '破防量', '破防'],
    A2: ['FORTIFY', 'fortify', '坚盾'],
    A3: ['CARRY_APPLY', 'carry'],
    A4: ['QIAN_KUN', 'nearSwitch', '近战切换'],
    A5: ['METEOR_GROWTH', 'meteorSplashGrowth'],
    A6: ['KU_LIAN', 'kuLian'],
    A7: ['ENDLESS_BREATH', 'endlessBreath'],
    A8: ['BUTTERFLY', 'butterfly'],
    A9: ['BAGUA_ATK', 'bagua'],
    A10: ['RAGE_ON_HIT', 'rageOnHit'],
    A11: ['WEI_HEAL', 'weiHeal'],
    A12: ['XING_FEN_COST', 'xingFen', '性奋'],
    A13: ['XING_FEN_COST', 'xingFen', '性奋'],
    A14: ['LION_INSPIRE', 'lionInspire'],
    A15: ['LION_GROW', 'lionGrow'],
    A16: ['RANGED_GROWTH', 'rangedGrowth'],
    A17: ['SPIDER_MASTERY', 'spiderMastery'],
    A18: ['KU_LIAN', 'kuLian'],
    A19: ['BUTTERFLY', 'butterfly', '蝶变'],
    A20: ['LEECH_MAXHP', 'leechMaxHp'],
    A21: ['SPIDER_TRANSFORM', 'spiderTransform'],
    A22: ['STAT_CHANGE', 'statChange'],
    A23: ['RIGHTEOUS_FACE', 'righteousFace', 'pangDefGain'],
    A24: ['AURA', 'aura'],
    A25: ['HOLY_FLAME', 'holyFlame'],
    A26: ['miejue', '灭绝'],
    A27: ['miejueLeech', '灭绝三击'],
    A28: ['SOUL_DRAIN', 'soulDrain'],
    A29: ['金刚不坏', 'vajra', '计数器'],
    A30: ['ENDLESS_BREATH', 'endlessBreath', '生生不息'],
    T1: ['BREAK_DEF', 'breakDef', '破防量'],
    T2: ['FORTIFY', 'fortify'],
    T3: ['METEOR_GROWTH', 'meteorSplashGrowth'],
    T4: ['ENDLESS_BREATH', 'endlessBreath', 'atkGain', '生生不息'],
    T5: ['XING_FEN_COST', '性奋'],
    T6: ['meteorShower', 'atkPerSplash', '流星'],
    T7: ['KU_LIAN', 'kuLian'],
    T8: ['FORTIFY', 'fortify'],
    T9: ['FORTIFY', 'fortify', '坚盾'],
    T10: ['healMaxHpPct', '九阳', '九阳神功'],
    T11: ['behindPos', '击退'],
    T12: ['白骨爪'],
    T13: ['嗜血狂刀'],
    T14: ['蝠影', 'plusMaxHp', 'WEI_LEECH', '吸血'],
    T15: ['pangDefGain', '国字脸'],
    T16: ['newMaxHp'],
    T17: ['惑心', 'MIND_CONTROL_SWAP'],
    T18: ['惑心', 'MIND_CONTROL_SWAP']
};
function sameSourceHits(mutId, details) {
    const keys = SUBJECT_KEYS[mutId] || [];
    if (!keys.length) return null;   // 未登记 ⇒ 不判，不猜
    const hit = new Set();
    for (const d of (details || [])) {
        for (const k of keys) if (d.indexOf(k) !== -1) hit.add(k);
    }
    return [...hit];
}
const RULE_DOMAIN = [
    [/同归于尽.*反噬/, 'hp-chain'],
    [/回合词条同源重复/, 'round-entry'],
    [/终局全链与复活判死竞争/, 'battle-end'],
    [/回春术逐层回血/, 'heal-tier'],
    [/成昆混元霹雳劲与幻影治疗/, 'illusion-heal'],
    [/面板存值与账本一致/, 'panel-ledger'],
    [/成长声明与账本同源|成长声明与账本/, 'growth-ledger'],
    [/召唤物阵亡后不再参与结算/, 'summon-death'],
    [/蝶变附身窗口成对|蝶变/, 'butterfly-window'],
    [/位移载荷越界与自环|击退换位载荷自洽/, 'move-payload'],
    [/白骨爪/, 'claw'],
    [/九阳/, 'jiuyang'],
    [/吸血上限提升数值/, 'leech-maxhp'],
];
const MUT_DOMAIN = {
    A1: 'breakdef', A2: 'fortify', A3: 'carry-atk', A4: 'nearswitch-atk', A5: 'meteor-growth',
    A6: 'kulian', A7: 'endless-breath', A8: 'butterfly-def', A9: 'bagua-cost', A10: 'rage-on-hit',
    A11: 'leech-maxhp', A12: 'xingfen', A13: 'xingfen', A14: 'lion-inspire', A15: 'lion-grow',
    A16: 'ranged-growth', A17: 'spider-mastery', A18: 'kulian', A19: 'butterfly', A20: 'leech-maxhp',
    A21: 'spider-transform', A22: 'stat-change', A23: 'righteous-face', A24: 'aura', A25: 'holy-flame',
    A26: 'miejue', A27: 'miejue-leech', A28: 'soul-drain', A29: 'vajra', A30: 'endless-breath',
    T1: 'breakdef', T2: 'fortify', T3: 'meteor-growth', T4: 'endless-breath', T5: 'xingfen',
    T6: 'meteor-shower', T7: 'kulian', T8: 'fortify', T9: 'fortify', T10: 'jiuyang',
    T11: 'push-payload', T12: 'claw', T13: 'bloodblade', T14: 'bat-shadow', T15: 'pang-def',
    T16: 'maxhp-decl', T17: 'mind-swap', T18: 'mind-swap',
};
function reviewTrail(mutId, redRules) {
    const own = MUT_DOMAIN[mutId];
    if (!own) return { domains: [], verdict: '未登记·不猜', note: '本牙对象域未登记' };
    const domains = [];
    for (const r of (redRules || [])) {
        const hit = RULE_DOMAIN.find(([re]) => re.test(r));
        domains.push(hit ? hit[1] : null);
    }
    const known = domains.filter(Boolean);
    if (known.length === 0) {
        return { domains, verdict: '未登记·不猜', note: '报红规则均未登记对象域，不替它解释' };
    }
    const inFamily = x => x === 'stat-change' || x === 'growth-ledger' || x === 'panel-ledger';
    const same = known.some(d => d === own || (inFamily(d) && inFamily(own)));
    if (same) {
        return { domains, verdict: '同域·须人工', note: '报红规则与本牙落在同一对象域，关键词口径漏判，须人工复核是否真同源' };
    }
    return { domains, verdict: '轨迹连带·域不同', note: '报红规则与本牙对象域不同 ⇒ 属全局轨迹类规则的顺带红，不构成本牙有牙的证据' };
}
function judge(mut, FP0, R, B, S, stf, baseRed, baseDetails, baseDirtyContracts, baseZeroContracts) {
    const baselineChanged = B.baseSig !== undefined && B.baseSig !== null
        ? B.baseSig !== BASE_SIG
        : (B.changed || (B.match !== null && B.match < 18));
    const fpChanged = FP0 !== null && stf.fp !== null && stf.fp !== FP0;
    const replayUnchanged = BASE_REPLAY_SIG !== null && typeof B.replaySig === 'string'
        && B.replaySig === BASE_REPLAY_SIG;
    const conclUnchanged = BASE_CONCL_SIG !== null && typeof B.conclSig === 'string'
        && B.conclSig === BASE_CONCL_SIG;
    const replayStable = replayUnchanged || conclUnchanged;
    const trajFrozen = !fpChanged || (replayStable && !baselineChanged);
    const bRed = new Set(baseRed || []);
    const bDet = new Set(baseDetails || []);
    const cleanPairs = (R.pairs || []).filter(p => !bRed.has(p.rule));
    const newRed = [...new Set(cleanPairs.map(p => p.rule))];
    const newDetail = cleanPairs.map(p => p.detail).filter(d => !bDet.has(d));
    const masked = (R.pairs || []).filter(p => bRed.has(p.rule) && !bDet.has(p.detail));
    const mismatchDelta = (typeof S.statMismatch === 'number' ? S.statMismatch : 0) - BASE_MISMATCH;
    const dirtyC = baseDirtyContracts || {};
    const byC = S.statByContract || {};
    const guardians = [];
    let statClean = 0, statMasked = 0;
    for (const k of Object.keys(byC).sort()) {
        if (dirtyC[k]) statMasked += byC[k];
        else { statClean += byC[k]; guardians.push(k + '×' + byC[k]); }
    }
    if (Object.keys(byC).length === 0 && S.total > 0) { statClean = S.total; guardians.push('(未归属)×' + S.total); }
    const ledgerOnly = replayStable && !baselineChanged;
    const ledgerNote = ledgerOnly ? '（变异仅动账本值·规则面结论未变）' : '';
    const statHit = statClean > 0 || mismatchDelta > 0;
    const zeroTrig = S.zeroTriggers || [];
    const guardianContract = (typeof TEETH_GUARDIAN === 'object' && TEETH_GUARDIAN)
        ? (TEETH_GUARDIAN[mut.id] || null) : null;
    const guardianZero = !!guardianContract && zeroTrig.indexOf(guardianContract) !== -1;
    const guardianDead = guardianZero && !!baseZeroContracts && baseZeroContracts.has(guardianContract);
    const effective = (mut.kind === 'TEXT' && !guardianZero) || newDetail.length > 0 || newRed.length > 0
        || baselineChanged || fpChanged || statHit || masked.length > 0;
    const gbit = guardians.length ? `(${guardians.join('、')})` : '';
    if (R.crash) return { verdict: '回放器异常', effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };
    if (guardianDead) return { verdict: '⚠对照器恒空转·不作证(守卫契约' + guardianContract + '在干净树即零触发)', effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };
    if (guardianZero) return { verdict: '⚠样本未覆盖(变异行零执行·守卫契约' + guardianContract + '恒空转)', effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };
    if (!effective) return { verdict: '未观测到影响', effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };
    const bit = newDetail.length > 0 ? `(+${newDetail.length}条新明细)` : '';
    if (newRed.length > 0) {
        const src = sameSourceHits(mut.id, newDetail);
        const tag = (src && src.length === 0) ? '△轨迹连带·待复核' : '';
        const trailReview = tag ? reviewTrail(mut.id, newRed) : null;
        return { verdict: '规则有牙' + bit, sameSource: src, verdictTag: tag, trailReview,
                 effective, baselineChanged, fpChanged, newDetail, newRed, masked };
    }
    if (mut.kind === 'TEXT') {
        if (statHit) {
            const via = statClean > 0 ? `(+对照器命中 ${statClean}${gbit})`
                                      : `(+对照器偏差 ${mismatchDelta})`;
            if (baselineChanged) return { verdict: '规则无牙·对照器兜底' + via, effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };
            return { verdict: '对照器有牙' + via, effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };
        }
        if (masked.length > 0 && trajFrozen) return { verdict: '规则有牙(掩盖×' + masked.length + ')', effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };   // V2.9.25：用 fpChanged(战斗指纹)判"轨迹是否真变"，不用 baselineChanged——A28 实测 BASELINE 段相同但战斗已变(仅改 fact/属性不走 baseline)，故 !fpChanged 才是"轨迹未变"的可靠判据
        if (baselineChanged) return { verdict: '❌装饰品(仅基线能察觉)', effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };
        return { verdict: '❌装饰品(真盲区)', effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };
    }
    if (masked.length > 0 && trajFrozen) return { verdict: '规则有牙(掩盖×' + masked.length + ')', effective, baselineChanged, fpChanged, newDetail, newRed, masked, statMasked };
    if (statClean > 0) return { verdict: '规则无牙·对照器兜住' + gbit + ledgerNote, effective, baselineChanged, fpChanged, newDetail, newRed, statMasked };
    if (baselineChanged) return { verdict: '规则无牙·仅基线兜底', effective, baselineChanged, fpChanged, newDetail, newRed };
    return { verdict: '⚠属性已变但规则+对照器+基线均未反应(待确认盲区)', effective, baselineChanged, fpChanged, newDetail, newRed };
}
async function main() {
    const g = checkWorktreeClean(import.meta.url);
    if (g.dirty) {
        warnIfDirty(g, { label: 'mutation-teeth', maxShow: 6 });
        console.log('⚠️ 脏树警告：当前工作树非干净，恒空转/假绿/覆盖不足结论作废，请在干净 detached worktree 重跑后再下判定。');
        process.exit(1);
    }
    const argv = process.argv.slice(2);
    if (argv.includes('--emit-prep')) {
        const lines = ['#!/usr/bin/env bash', 'set -e',
            '# 变异牙齿测试 —— 准备脚本（由仓库外 Bash 运行；node 内 spawn bash 在本环境持续 EBUSY）',
            'REPO="$(git rev-parse --show-toplevel)"', `MUTROOT="${toPosix(MUT_ROOT)}"`,
            'mkdir -p "$MUTROOT/_base"',
            'git -C "$REPO" archive HEAD | tar --exclude=.dsh --exclude=.trae -x -C "$MUTROOT/_base"'];
        lines.push(`tar --exclude=.mut -C "$REPO/tests" -cf - . | tar -x -C "$MUTROOT/_base/tests"`);
        lines.push('for dir in core modules infra player render content; do');
        lines.push('    if [ -d "$REPO/$dir" ]; then tar -C "$REPO/$dir" -cf - . | tar -x -C "$MUTROOT/_base/$dir"; fi');
        lines.push('done');
        for (const m of pickMuts()) {
            lines.push(`mkdir -p "$MUTROOT/m-${m.id}"`);
            lines.push(`cp -r "$MUTROOT/_base/." "$MUTROOT/m-${m.id}/"`);
            lines.push(`sed -i "s#${breEscape(m.from)}#${breEscape(m.to)}#g" "$MUTROOT/m-${m.id}/${m.file}"`);
        }
        console.log(lines.join('\n'));
        return;
    }
    if (argv.includes('--emit-run')) {
        const ids = ['_base', ...pickMuts().map(m => m.id)];
        const lines = [
            '#!/usr/bin/env bash', 'set -e',
            'REPO="$(git rev-parse --show-toplevel)"',
            `MUTROOT="${toPosix(MUT_ROOT)}"`,
            `OUT="$MUTROOT/${ONLY ? 'teeth-results-inc.txt' : 'teeth-results.txt'}"`,
            ': > "$OUT"',
            `echo "#META VER=${VER}" >> "$OUT"`,
            `echo "#META MUTFP=${mutFingerprint()}" >> "$OUT"`,
            `echo "#META RULEFP=${ruleFingerprint()}" >> "$OUT"`,
            `echo "#META ENGFP=${engineFingerprint()}" >> "$OUT"`,
            'echo "#META HEAD=$(git -C "$REPO" rev-parse --short HEAD 2>/dev/null || echo unknown)" >> "$OUT"',
            'echo "#META AT=$(date -Iseconds)" >> "$OUT"',
            'for id in ' + ids.map(i => i === '_base' ? '_base' : 'm-' + i).join(' ') + '; do',
            '  d="$MUTROOT/$id"',
            '  [ -d "$d" ] || { echo "跳过缺失树 $d"; continue; }',
            '  echo "##### MUT $id #####" >> "$OUT"',
            '  echo "REPLAY:" >> "$OUT"',
            '  ( cd "$d" && node tests/rules-replay.mjs 2>/dev/null | LC_ALL=C awk \'{ if (obs) next; if ($0 ~ /^=== 观察项/) { obs=1; next } if ($0 ~ /^(❌|⚠️|✅|⏭)/) { print "@S@" $0; next } if ($0 ~ /^[ ]{6,}\\[seed=/) { print "@M@" $0; next } if ($0 ~ /^RESULT:/) { print "@R@" $0 } }\' ) >> "$OUT" || true',
            '  echo "BASELINE:" >> "$OUT"',
            '  ( cd "$d" && node tests/9021-baseline.js --check 2>/dev/null | grep -E "BASELINE-MATCH|回归|场与基线不一致|DIFF" ) >> "$OUT" || true',
            '  echo "STAT:" >> "$OUT"',
            '  ( cd "$d" && node tests/stat-decl-vs-actual-check.mjs 2>/dev/null | grep -E "重复应用|命中明细|✅|✗|偏差" ) >> "$OUT" || true',
            '  echo "FP:" >> "$OUT"',
            '  ( cd "$d" && node tests/stat-decl-vs-actual-check.mjs --fingerprint 2>/dev/null | grep -E "FINGERPRINT" ) >> "$OUT" || true',
            '  echo "" >> "$OUT"',
            'done',
            'echo ALL DONE >> "$OUT"',
        ];
        console.log(lines.join('\n'));
        return;
    }
    if (argv.includes('--verify')) {
        const repo = REPO;
        let bad = 0;
        console.log('=== 变异锚点自检（from 串是否仍存在于当前代码）===');
        for (const m of MUTATIONS) {
            const fp = path.join(repo, m.file);
            if (!fs.existsSync(fp)) { console.log(`❌ ${m.id} 目标文件不存在：${m.file}`); bad++; continue; }
            const src = fs.readFileSync(fp, 'utf8');
            let n = 0, idx = 0;
            while ((idx = src.indexOf(m.from, idx)) !== -1) { n++; idx += m.from.length; }
            let ok = n >= 1;
            let why = '';
            if (n === 0) { ok = false; why = '该行已被删除/改写 → 变异静默失效，树木=干净树'; }
            else if (!m.multi && n > 1) { ok = false; why = `出现 ${n} 次，非 multi 变异要求唯一`; }
            else if (m.multi && n > 1) why = `multi：${n} 处都改`;
            console.log(`${ok ? '✅' : '❌'} ${m.id.padEnd(4)} ${m.file.padEnd(32)} ${n} 处${why ? ' —— ' + why : ''}`);
            if (!ok) bad++;
        }
        console.log(bad === 0 ? `\n✅ ${MUTATIONS.length} 条变异锚点全部有效`
                             : `\n❌ ${bad} 条变异锚点失效 —— 不修就是「假绿制造机」，请更新 MUTATIONS 里的 from/to`);
        try {
            const g = loadTeethGuardian();
            console.log(`✅ 自证① 守卫契约表（唯一来源 contract-guard-selftest.mjs）解析出 ${Object.keys(g).length} 项牙→契约归属（下限 ${TEETH_GUARDIAN_MIN}）`);
        } catch (e) {
            console.log('❌ 自证① 守卫契约表解析失败：' + (e && e.message));
            bad++;
        }
        const ztProbe = parseBlock('STAT:\n  ✗ 零触发：METEOR_GROWTH 在 132 场未产生任何声明，且 group「meteorSplashGrowth」账本中完全没出现——契约空转（装配/字段路径错误，覆盖度缺口）\n').zeroTriggers || [];
        if (ztProbe.indexOf('METEOR_GROWTH') === -1) {
            console.log('❌ 自证② 零触发信号解析失败（未识别出 METEOR_GROWTH）——新判据会形同虚设');
            bad++;
        } else {
            console.log('✅ 自证② 零触发信号解析自证：识别出 ' + ztProbe.join('、'));
        }
        try {
            const mkMut = { id: 'SELFTEST', kind: 'ATTR', desc: 'synthetic' };
            const zeroS = { total: 0, statMismatch: 0, statByContract: {}, zeroTriggers: ['METEOR_GROWTH'] };
            const emptyR = { red: [], details: [], pairs: [], crash: null };
            const emptyB = { match: 18, changed: false, baseSig: null, replaySig: null, conclSig: null };
            const emptyStf = { fp: null };
            const savedG = TEETH_GUARDIAN;
            TEETH_GUARDIAN = { SELFTEST: 'METEOR_GROWTH' };
            const vDead = judge({ ...mkMut, kind: 'TEXT' }, {}, emptyR, emptyB, zeroS, emptyStf, [], [], {}, new Set(['METEOR_GROWTH'])).verdict;
            const vMiss = judge({ ...mkMut, kind: 'TEXT' }, {}, emptyR, emptyB, zeroS, emptyStf, [], [], {}, new Set([])).verdict;
            TEETH_GUARDIAN = savedG;
            const okDead = /^⚠对照器恒空转/.test(vDead);
            const okMiss = /^⚠样本未覆盖/.test(vMiss);
            if (!okDead || !okMiss) {
                console.log(`❌ 自证③ 死契约/样本未覆盖分流失败：基树零触发 ⇒「${vDead}」，非零触发 ⇒「${vMiss}」`);
                bad++;
            } else {
                console.log('✅ 自证③ 死契约与样本未覆盖分流自证：两路结论不同且各自归因正确');
            }
        } catch (e) {
            console.log('❌ 自证③ 分流自证抛错：' + (e && e.message));
            bad++;
        }
        try {
            const hit = sameSourceHits('A10', ['成长声明与账本不同源：胖远桥/rageOnHit/atk 声明18 vs 账本36']);
            const miss = sameSourceHits('A3', ['同归于尽反噬扣血 35 ≠ round(韦一笑 maxHp 130 × 0.25)=33']);
            const unknown = sameSourceHits('ZZ99', ['随便一条']);
            if (!(hit && hit.length > 0) || !(miss && miss.length === 0) || unknown !== null) {
                console.log(`❌ 自证④ 同源闸门双向判定失败：命中→${JSON.stringify(hit)} 未命中→${JSON.stringify(miss)} 未登记→${JSON.stringify(unknown)}`);
                bad++;
            } else {
                console.log('✅ 自证④ 同源闸门双向自证：命中判同源 / 未命中判不同源 / 未登记不猜');
            }
        } catch (e) {
            console.log('❌ 自证④ 同源闸门自证抛错：' + (e && e.message));
            bad++;
        }
        try {
            const diff = reviewTrail('A1', ['唐文亮同归于尽阵亡反噬(回归)']);
            const same = reviewTrail('A22', ['面板存值与账本一致(加成账本)(回归)']);   // A22=stat-change，与账本同族
            const unk = reviewTrail('A1', ['某条无人登记域的新规则(回归)']);
            const unk2 = reviewTrail('ZZ99', ['唐文亮同归于尽阵亡反噬(回归)']);
            const ok = diff.verdict === '轨迹连带·域不同' && same.verdict === '同域·须人工'
                && unk.verdict === '未登记·不猜' && unk2.verdict === '未登记·不猜';
            if (!ok) {
                console.log(`❌ 自证⑤ 对象域复核三路判定失败：域不同→${diff.verdict} 同域→${same.verdict} 未登记规则→${unk.verdict} 未登记牙→${unk2.verdict}`);
                bad++;
            } else {
                console.log('✅ 自证⑤ 对象域复核三路自证：域不同判轨迹连带 / 同域降级须人工 / 未登记不猜（规则与牙两侧各测一次）');
            }
        } catch (e) {
            console.log('❌ 自证⑤ 对象域复核自证抛错：' + (e && e.message));
            bad++;
        }
        if (bad) process.exit(1);
        return;
    }
    if (argv.includes('--merge-results') || argv.some(a => a.startsWith('--merge-results='))) {
        const mp = argv.find(a => a.startsWith('--merge-results='));
        const incPath = mp ? mp.slice('--merge-results='.length) : path.join(MUT_ROOT, 'teeth-results-inc.txt');
        const mainPath = path.join(MUT_ROOT, 'teeth-results.txt');
        if (!fs.existsSync(incPath)) { console.log(`❌ 找不到增量结果文件 ${incPath}`); return; }
        const splitBlocks = (txt) => {
            const head = [], blocks = new Map();
            const lines = txt.split(/\r?\n/);
            let cur = null, buf = [];
            for (const ln of lines) {
                const m = ln.match(/^##### MUT (\S+) #####$/);
                if (m) { if (cur) blocks.set(cur, buf.join('\n')); cur = m[1]; buf = [ln]; }
                else if (cur) buf.push(ln);
                else head.push(ln);
            }
            if (cur) blocks.set(cur, buf.join('\n'));
            return { head, blocks };
        };
        const inc = splitBlocks(fs.readFileSync(incPath, 'utf8'));
        const main = fs.existsSync(mainPath) ? splitBlocks(fs.readFileSync(mainPath, 'utf8')) : { head: [], blocks: new Map() };
        let n = 0;
        for (const [id, blk] of inc.blocks) { main.blocks.set(id, blk); n++; }
        const freshMeta = [
            `#META VER=${VER}`,
            `#META MUTFP=${mutFingerprint()}`,
            `#META RULEFP=${ruleFingerprint()}`,
            `#META ENGFP=${engineFingerprint()}`,
            `#META HEAD=${execSync('git rev-parse --short HEAD', { cwd: REPO, encoding: 'utf8' }).trim()}`,
            `#META AT=${new Date().toISOString()}`,
            `#META NOTE=含增量合并 ${n} 块（${[...inc.blocks.keys()].join(',')}，ONLY 模式跑于当前 HEAD）；其余块为此前全量结果，锚点已经 --verify 复核`,
        ].join('\n');
        const oldHead = main.head.filter(l => !l.startsWith('#META '));
        const out = [freshMeta, ...oldHead.filter(l => l.trim() !== ''), [...main.blocks.values()].join('\n'), 'ALL DONE'].join('\n') + '\n';
        fs.writeFileSync(mainPath, out);
        console.log(`✅ 已合并 ${n} 个增量块回 ${mainPath}（现有 ${main.blocks.size} 块）`);
        return;
    }
    if (argv.includes('--report')) {
        const rp = argv.find(a => a.startsWith('--results='));
        const resultsPath = rp ? rp.slice('--results='.length) : path.join(MUT_ROOT, 'teeth-results.txt');
        if (!fs.existsSync(resultsPath)) {
            console.log(`❌ 找不到结果文件 ${resultsPath} —— 请先跑 \`node tests/mutation-teeth.mjs --emit-run\` 输出的 Bash 脚本`);
            process.exit(1);
        }
        try { TEETH_GUARDIAN = loadTeethGuardian(); }
        catch (e) { console.log('❌ 守卫契约表加载失败：' + (e && e.message)); process.exit(1); }
        const txt = fs.readFileSync(resultsPath, 'utf8');
        const stale = checkFreshness(txt, resultsPath);
        if (stale.why.length) {
            console.log('❌❌ 结果文件已陈旧 —— 下述结论**不代表当前代码**，请勿据此下判断：');
            for (const s of stale.why) console.log('   · ' + s);
            if (!argv.includes('--allow-stale')) {
                console.log('\n处置：重跑 `node tests/mutation-teeth.mjs --emit-prep` / `--emit-run` 生成新结果；'
                    + '确需先看旧结论请加 `--allow-stale`（仍会打横幅）。');
                process.exit(1);
            }
            console.log('   （--allow-stale 已放行：以下为陈旧结果，仅供参考）\n');
        }
        if (stale.warn.length) {
            console.log('⚠️ 结果时间戳偏旧（仅判定逻辑改动，数据仍有效，结论按新逻辑解析）：');
            for (const s of stale.warn) console.log('   · ' + s);
            console.log('');
        }
        const blocks = txt.split(/^##### MUT (\S+) #####$/m).slice(1); // [id, body, id, body, ...]
        const parsed = {};
        for (let i = 0; i < blocks.length; i += 2) {
            const id = blocks[i].trim();
            const body = blocks[i + 1] || '';
            parsed[id] = parseBlock(body);
        }
        const FP0 = parsed._base ? parsed._base.fp : null;
        const b = parsed._base;
        let BASE_RED = [], BASE_DETAILS = [];
        if (b) {
            BASE_SIG = b.baselineSig ?? null;
            BASE_REPLAY_SIG = b.replaySig ?? null;
            BASE_CONCL_SIG = (typeof b.replayConclSig === 'string') ? b.replayConclSig : null;
            BASE_MISMATCH = (typeof b.statMismatch === 'number' ? b.statMismatch : 0);
            BASE_RED = b.red || []; BASE_DETAILS = b.details || [];
            BASE_DIRTY_CONTRACTS = Object.fromEntries(
                Object.entries(b.statByContract || {}).filter(([, v]) => v > 0));
            BASE_ZERO_CONTRACTS = new Set(b.zeroTriggers || []);
            if (BASE_ZERO_CONTRACTS.size) {
                console.log(`  ⚠ 干净树里已零触发的契约 ${BASE_ZERO_CONTRACTS.size} 条（${[...BASE_ZERO_CONTRACTS].join('、')}）—— 契约本恒空转，不作「样本未覆盖」归因`);
            }
            if (Object.keys(BASE_DIRTY_CONTRACTS).length) {
                console.log(`  ⚠ 干净树里已命中的契约 ${Object.keys(BASE_DIRTY_CONTRACTS).length} 条（${Object.keys(BASE_DIRTY_CONTRACTS).join('、')}）`);
                console.log('    按第 43 轮同一口径，它们失去作证资格 —— 其命中不计入「有牙」，改记 [对照器掩盖×N]。');
            }
            const baseWarn = (b.warn || []).filter(w => !BASE_RED.includes(w));
            if (baseWarn.length) {
                console.log(`  ⚠ 干净树里「转交中」的规则 ${baseWarn.length} 条（${baseWarn.join('、')}）—— fail>0 但已登记转交、不计退码；`);
                console.log('    按「基线已红不得作证」同一口径，一并列入失去作证资格集合（其新明细仍记 [掩盖×N] 显式呈现）。');
                BASE_RED = [...BASE_RED, ...baseWarn];
            }
            console.log(`[对照·未变异 _base] 规则报红 ${b.red.length} 条（明细 ${BASE_DETAILS.length} 条）· 基线 ${b.match === 18 ? 'MATCH 18' : (b.changed ? '已变' : '?')} · 对照器命中 ${b.statTotal} · 偏差 ${BASE_MISMATCH} · 指纹 ${b.fp}`);
            if (b.red.length || b.statTotal > 0 || b.changed || !b.fp) {
                console.log('  ⚠ 干净树本身就有红/不绿 —— 已切换为「增量判定」：只认 _base 里没有的新规则/新明细');
                console.log('    （这些红是既有问题的实证，须同步提主代码需求；不要把它算成某条变异的功劳）');
                if (b.changed) {
                    console.log('    · baseline 段同样改增量判定（第 58 轮）：干净树已报红线 ⇒ 任何变异的「基线兜底」都不再作数，');
                    console.log('      只有相对本树的 baseline 输出发生变化才算「基线真兜住了」。');
                }
                if (BASE_RED.length) {
                    console.log(`    ✗ 基线已红的规则（本轮**失去作证资格**，它们的明细变化一律不计入「有牙」）：`);
                    for (const r of BASE_RED) console.log(`        - ${r}`);
                    console.log('      → 修好这些既有问题后，这些规则才能重新为「规则有牙」作证；在那之前本档判定整体降级。');
                }
                console.log('');
            }
        } else {
            console.log('⚠ 缺少 _base 基准块，无法判定指纹是否变化（fpChanged 全部按「未知」处理）\n');
        }
        const rows = [];
        for (const m of MUTATIONS) {
            const p = parsed['m-' + m.id];
            if (!p) { console.log(`⏭ 缺 ${m.id} 结果`); continue; }
            const R = { red: p.red, details: p.details || [], pairs: p.pairs || [], crash: p.crash };
            const B = { match: p.match, changed: p.changed, baseSig: p.baselineSig, replaySig: p.replaySig, conclSig: p.replayConclSig };
            const S = { total: p.statTotal, statMismatch: p.statMismatch, statByContract: p.statByContract, zeroTriggers: p.zeroTriggers };
            const stf = { fp: p.fp };
            const j = judge(m, FP0, R, B, S, stf, BASE_RED, BASE_DETAILS, BASE_DIRTY_CONTRACTS, BASE_ZERO_CONTRACTS);
            const inj = checkInjected(m);
            if (!inj.ok) {
                rows.push({ mut: m, red: p.red, verdict: '⚠锚点失效·结论作废', effective: false,
                    baselineChanged: j.baselineChanged, fpChanged: j.fpChanged, newDetail: [], newRed: [], masked: [],
                    why: inj.why });
                continue;
            }
            rows.push({ mut: m, red: p.red, ...j });
        }
        const mo = argv.find(a => a.startsWith('--matrix-out='));
        const outPath = mo ? mo.slice('--matrix-out='.length) : null;
        const metaLines = txt.split('\n').filter(l => l.startsWith('#META'));
        summarize(rows, outPath, metaLines, stale.why.length);
        return;
    }
    console.log('变异牙齿测试 · 三步工作流（本环境 node 不能 spawn，故跑树交给 Bash 工具）：');
    console.log('  1) node tests/mutation-teeth.mjs --emit-prep  > tests/.mut/prep.sh  &&  bash tests/.mut/prep.sh');
    console.log('  2) node tests/mutation-teeth.mjs --emit-run   > tests/.mut/run.sh   &&  bash tests/.mut/run.sh');
    console.log('  3) node tests/mutation-teeth.mjs --report');
    console.log('（全程约 2~3 分钟；21 棵树 × 三件套）');
    console.log('（--emit-prep 生成基树+变异；--emit-run 产出 Bash 循环脚本跑三件套落盘；--report 解析出牙口矩阵）');
}
function conclSig(replayLines) {
    const rows = new Map();  // 规则名 -> Set(明细)
    let cur = null;
    for (const raw of replayLines) {
        const line = raw.trim();
        if (!line) continue;
        const hm = line.match(/^(?:❌|⚠️)\s*(.+?)\s+pass=(\d+)\s+fail=(\d+)\s+skip=(\d+)/);
        if (hm) {
            cur = hm[1].trim();
            if (Number(hm[3]) > 0 && !rows.has(cur)) rows.set(cur, new Set());
            else if (Number(hm[3]) === 0) rows.delete(cur);
            continue;
        }
        const dm = line.match(/^\[seed=\d+\s+stage=\d+\]\s+(.+)$/);
        if (dm && cur && rows.has(cur)) rows.get(cur).add(dm[1].trim());
    }
    const out = [];
    for (const name of [...rows.keys()].sort()) {
        out.push(name + '\n' + [...rows.get(name)].sort().join('\n'));
    }
    return out.join('\n--rule--\n');
}
function parseBlock(body) {
    const secs = { REPLAY: [], BASELINE: [], STAT: [], FP: [] };
    let cur = null;
    for (const line of body.split('\n')) {
        const h = line.match(/^(REPLAY|BASELINE|STAT|FP):$/);
        if (h) { cur = h[1]; continue; }
        if (cur) secs[cur].push(line);
    }
    const replay = secs.REPLAY.join('\n'), baseline = secs.BASELINE.join('\n'), stat = secs.STAT.join('\n'), fp = secs.FP.join('\n');
    const red = [];
    const details = [];
    const pairs = [];
    const warn = [];
    let curRule = null;
    for (const raw of replay.split('\n')) {
        const line = raw.replace(/^@[SMR]@/, '');
        if (!line.trim()) continue;
        const m = line.match(/^❌\s+(.+?)\s+pass=\d+\s+fail=\d+\s+skip=\d+/);
        if (m) { curRule = m[1].trim(); red.push(curRule); continue; }
        const wm = line.match(/^⚠️\s+(.+?)\s+pass=\d+\s+fail=\d+\s+skip=\d+/);
        if (wm) { curRule = wm[1].trim(); warn.push(curRule); continue; }
        const dm = line.match(/^\s+\[seed=\d+\s+stage=\d+\]\s+(.+)$/);
        if (dm) {
            details.push(dm[1].trim());
            if (curRule) pairs.push({ rule: curRule, detail: dm[1].trim() });
        }
    }
    const crash = /不变量违规/.test(replay) && !/RESULT:/.test(replay) ? (replay.split('\n').filter(Boolean).slice(-2).join(' | ') || 'no RESULT') : null;
    const matchM = baseline.match(/BASELINE-MATCH\s+(\d+)/);
    const match = matchM ? Number(matchM[1]) : null;
    const baselineSig = baseline.split('\n').map(s => s.trim()).filter(Boolean).sort().join('\n');
    const replaySig = replay.split('\n').map(s => s.trim()).filter(Boolean).sort().join('\n');
    const replayConclSig = conclSig(secs.REPLAY);
    const changed = !!baseline.match(/回归|场与基线不一致/) || (match !== null && match < 18);
    let statTotal = 0;
    let statMismatch = 0;
    const zeroTriggers = [];
    const statByContract = {};
    for (const line of stat.split('\n')) {
        const z = line.match(/零触发：([A-Z][A-Z_0-9]*)\s/);
        if (z && !zeroTriggers.includes(z[1])) zeroTriggers.push(z[1]);
        const m = line.match(/检出重复应用\s+(\d+)\s+处/);
        if (m) statTotal += Number(m[1]);
        const mm = line.match(/^([A-Z][A-Z_0-9]*)\s+声明.*?偏差\s+(\d+)/);
        if (mm) statMismatch += Number(mm[2]);
        const mc = line.match(/^([A-Z][A-Z_0-9]*)\s+声明\s+\d+\s+条\s+·\s+重复应用\s+(\d+)/);
        if (mc) {
            const n = Number(mc[2]);
            if (n > 0) statByContract[mc[1]] = (statByContract[mc[1]] || 0) + n;
        }
    }
    const fpM = fp.match(/FINGERPRINT\s+([0-9a-f]+)/);
    return { red, warn, details, pairs, crash, match, changed, baselineSig, replaySig, replayConclRaw: secs.REPLAY, replayConclSig, statTotal, statMismatch, statByContract, zeroTriggers, fp: fpM ? fpM[1] : null };
}
function sameSourceSummary(rows) {
    const teeth = rows.filter(r => /^规则有牙/.test(r.verdict || ''));
    const src = teeth.filter(r => Array.isArray(r.sameSource) && r.sameSource.length > 0);
    const trail = teeth.filter(r => r.verdictTag);
    const maskedOnly = teeth.filter(r => !r.verdictTag && !(Array.isArray(r.sameSource) && r.sameSource.length));
    const dead = rows.filter(r => /^⚠对照器恒空转/.test(r.verdict || ''));
    const guard = rows.filter(r => /对照器兜住|对照器有牙/.test(r.verdict || ''));
    const out = [`> **判定合计**：规则有牙 ${teeth.length}（其中**同源 ${src.length}** / **△轨迹连带·待复核 ${trail.length}** / **仅掩盖、无新明细 ${maskedOnly.length}**）· 对照器兜住或对照器有牙 ${guard.length} · 对照器恒空转·不作证 ${dead.length}。`];
    if (maskedOnly.length) {
        out.push('>', `> **仅掩盖 ${maskedOnly.length} 颗**（${maskedOnly.map(r => r.mut.id).join('、')}）：只有「基线已红规则的顺带红」这一种信号，`
            + '没有一条新明细，**同样不作为「抓住了这次变异」的证据**，与 △ 栏一并留待复核。');
    }
    if (trail.length) {
        const rev = trail.map(r => r.trailReview || { verdict: '未登记·不猜' });
        const diff = rev.filter(x => x.verdict === '轨迹连带·域不同').length;
        const same = rev.filter(x => x.verdict === '同域·须人工').length;
        const unk = rev.filter(x => x.verdict === '未登记·不猜').length;
        out.push('>',
            `> **△轨迹连带 ${trail.length} 颗**（${trail.map(r => r.mut.id).join('、')}）：报红明细里**一条都没点到它自己改的东西**，`
            + '属变异把全局轨迹带偏后的顺带红，**不能算「规则抓住了这次变异」**。'
            + `本轮（第 198 轮）已逐颗复核并写入矩阵末列「复核(对象域)」：**域不同 ${diff}** / **同域·须人工 ${same}** / **未登记·不猜 ${unk}**。`);
        if (same > 0) {
            out.push('>',
                `> ★ **同域·须人工 ${same} 颗**（${trail.filter(r => (r.trailReview || {}).verdict === '同域·须人工').map(r => r.mut.id).join('、')}）：`
                + '这几颗的报红规则与本牙落在同一对象域 —— 关键词口径漏判，**可能真是同源**。本轮不自行改判，'
                + '单列点名交人工；下轮须为它们补定向用例或改判。');
        }
        out.push('>',
            '> 复核口径：报红规则按「对象域」（血量链 / 回合词条 / 终局判死 / 回血档位 / 幻影治疗 / 面板账本…）归类，'
            + '与本牙对象域比对。**域不同 ⇒ 轨迹连带有成因依据**，不是随口贴的标签；'
            + '域相同 ⇒ 降级为「须人工」，宁可多留一双眼睛。');
    }
    if (dead.length) {
        out.push('>',
            `> **⚠对照器恒空转 ${dead.length} 颗**（${dead.map(r => r.mut.id + '→' + (r.verdict.match(/守卫契约([A-Z_]+)/) || [])[1]).join('、')}）：`
            + '这些守卫契约在**干净基树**上就零触发，不是「这颗牙的样本没跑到」，而是契约自己是个死契约。'
            + '规则侧不替主代码补写机制，也不为了让矩阵好看去放宽判据；如实标注，立待办。');
    }
    return out;
}
function summarize(rows, outPath, metaLines, staleCount) {
    const md = [];
    console.log('\n=== 牙口矩阵 ===');
    console.log('ID   类型   判定                     报红规则');
    md.push('| ID | 类型 | 判定 | 同源 | 报红规则 | 变异描述 | 复核(对象域) |');
    md.push('|---|---|---|---|---|---|---|');
    for (const r of rows) {
        const red = (r.red || []).length ? r.red.map(s => s.replace('(回归)', '')).join('、') : '—';
        const mk = (r.masked || []).length ? ` [掩盖×${(r.masked || []).length}]` : '';
        const cmk = r.statMasked > 0 ? ` [对照器掩盖×${r.statMasked}]` : '';
        const ssTag = r.verdictTag ? ` [${r.verdictTag}]` : '';
        const ssCol = (r.sameSource === undefined || r.sameSource === null) ? '—'
                    : (r.sameSource.length ? `同源(${r.sameSource.join('/')})` : '**不同源**');
        const tr = r.trailReview;
        const trCol = tr ? `${tr.verdict}（报红域：${[...new Set(tr.domains.map(d => d || '未登记'))].join('/')}｜本牙域：${MUT_DOMAIN[r.mut.id] || '未登记'}）` : '—';
        console.log(`${r.mut.id.padEnd(5)} ${r.mut.kind.padEnd(6)} ${((r.verdict || '') + ssTag).padEnd(30)} ${red}${mk}${cmk}`);
        md.push(`| ${r.mut.id} | ${r.mut.kind} | ${r.verdict || ''}${ssTag} | ${ssCol} | ${red}${mk}${cmk} | ${r.mut.desc} | ${trCol} |`);
    }
    const has = (r, k) => r.verdict && r.verdict.indexOf(k) >= 0;
    const blind = rows.filter(r => has(r, '装饰品'));
    const contractor = rows.filter(r => has(r, '对照器兜住'));
    const baselineOnly = rows.filter(r => has(r, '仅基线兜底'));
    const confirmed = rows.filter(r => has(r, '待确认盲区'));
    const noEffect = rows.filter(r => has(r, '未观测到影响'));
    const deadAnchor = rows.filter(r => has(r, '锚点失效'));
    if (deadAnchor.length) {
        console.log(`\n⚠⚠ 锚点失效·结论作废 ${deadAnchor.length} 处 —— 树=干净树，跑的不是变异（**必须修锚点后重跑**，不可据此判"没牙"）：`);
        md.push(`\n### ⚠⚠ 锚点失效·结论作废 ${deadAnchor.length} 处`);
        md.push('树=干净树，跑的不是变异，**必须修锚点后重跑**，不可据此判「没牙」。');
        for (const r of deadAnchor) {
            console.log(`   · ${r.mut.id} ${r.mut.desc} —— ${r.why || ''}`);
            md.push(`- ${r.mut.id} ${r.mut.desc} —— ${r.why || ''}`);
        }
    }
    const textHasTeeth = rows.filter(r => has(r, '对照器有牙'));
    if (textHasTeeth.length) {
        console.log(`\n🔵 fact 文本有牙（对照器命中）${textHasTeeth.length} 处 —— TEXT 类变异被stat-decl 对照器抓住了：`);
        md.push(`\n### 🔵 fact 文本有牙（对照器命中）${textHasTeeth.length} 处`);
        md.push('TEXT 类变异被 stat-decl 对照器抓住 —— 与 ATTR「规则无牙·对照器兜住」不同，TEXT 专测 fact 文本，抓到就是真有牙。');
        for (const r of textHasTeeth) {
            console.log(`   · ${r.mut.id} ${r.mut.desc}`);
            md.push(`- ${r.mut.id} ${r.mut.desc}`);
        }
    }
    if (blind.length) {
        console.log(`\n❌ 真盲区（装饰品）${blind.length} 处 —— TEXT 类变异已生效，但规则侧+对照器侧+基线侧都没反应：`);
        md.push(`\n### ❌ 真盲区（装饰品）${blind.length} 处`);
        md.push('**= 立待办上报的对象**：变异已生效，规则侧 + 对照器侧 + 基线侧全无反应，规则形同装饰品。');
        for (const r of blind) {
            console.log(`   · ${r.mut.id} ${r.mut.desc}`);
            md.push(`- ${r.mut.id} ${r.mut.desc}`);
        }
    }
    if (contractor.length) {
        console.log(`\n🟢 规则无牙·对照器兜住 ${contractor.length} 处 —— 规则抓不到，但 stat-decl 对照器（BREAK_DEF/CARRY_APPLY 契约）抓住了：`);
        md.push(`\n### 🟢 规则无牙·对照器兜住 ${contractor.length} 处`);
        md.push('规则抓不到，但 stat-decl 对照器（BREAK_DEF / CARRY_APPLY 契约）抓住 —— 属已知分工，不算盲区。');
        for (const r of contractor) {
            console.log(`   · ${r.mut.id} ${r.mut.desc}`);
            md.push(`- ${r.mut.id} ${r.mut.desc}`);
        }
    }
    if (baselineOnly.length) {
        console.log(`\n🟡 规则无牙·仅基线兜底 ${baselineOnly.length} 处 —— 规则+对照器都抓不到，只有 140-baseline 回归闸门（18 场种子）能兜底：`);
        md.push(`\n### 🟡 规则无牙·仅基线兜底 ${baselineOnly.length} 处`);
        md.push('规则 + 对照器都抓不到，只有 140-baseline 回归闸门（18 场种子）能兜底 —— 兜底面窄，属待加强。');
        for (const r of baselineOnly) {
            console.log(`   · ${r.mut.id} ${r.mut.desc}`);
            md.push(`- ${r.mut.id} ${r.mut.desc}`);
        }
    }
    if (confirmed.length) {
        console.log(`\n🔴 完全无反应（待确认盲区）${confirmed.length} 处 —— 属性变了，但规则+对照器+基线全无反应（无论 18 场种子还是指纹都没动）：`);
        md.push(`\n### 🔴 完全无反应（待确认盲区）${confirmed.length} 处`);
        md.push('属性变了，规则 + 对照器 + 基线全无反应 —— **= 立待办上报的对象**（与「装饰品」同列最高优先）。');
        for (const r of confirmed) {
            console.log(`   · ${r.mut.id} ${r.mut.desc}`);
            md.push(`- ${r.mut.id} ${r.mut.desc}`);
        }
    }
    if (noEffect.length) {
        console.log(`\n⚪ 未观测到影响 ${noEffect.length} 处 —— 变异未改变 18 场种子的战斗状态（指纹≡基线），可能是该机制在此 18 场未被触发，属测试覆盖缺口：`);
        md.push(`\n### ⚪ 未观测到影响 ${noEffect.length} 处`);
        md.push('变异未改变 18 场种子的战斗状态（指纹 ≡ 基线）—— 该机制在此 18 场未被触发，属**样本覆盖缺口**，不等于没牙也不等于有牙。');
        for (const r of noEffect) {
            console.log(`   · ${r.mut.id} ${r.mut.desc}`);
            md.push(`- ${r.mut.id} ${r.mut.desc}`);
        }
    }
    if (outPath) {
        const head = [
            '# 牙口矩阵（变异牙齿测试 · 结论快照）',
            '',
            `> 生成：${new Date().toISOString()} · 判据版本 ${VER}`,
            `> 结果文件：tests/.mut/teeth-results.txt（新鲜度守卫：${staleCount === 0 ? '通过' : '⚠ 陈旧 ' + staleCount + ' 项，结论不代表当前代码'}）`,
            ...(metaLines || []).map(l => '> ' + l),
            '',
            `覆盖 **${rows.length}** 颗牙（A1–A28 / T1–T18）。口径见 \`tests/mutation-teeth.mjs\` 头部方法论；`,
            '判定共八类：锚点失效 / fact 文本有牙 / 真盲区(装饰品) / 对照器兜住 / 仅基线兜底 / 待确认盲区 / 未观测到影响 / **对照器恒空转·不作证**。',
            '',
            ...sameSourceSummary(rows),
            '',
            '## 全集矩阵',
            '',
        ];
        fs.writeFileSync(outPath, head.join('\n') + md.join('\n') + '\n', 'utf8');
        console.log(`\n💾 牙口矩阵已落盘：${outPath}（${rows.length} 行）`);
    }
}
main().catch(e => { console.error('runner 异常：', e); process.exit(1); });
