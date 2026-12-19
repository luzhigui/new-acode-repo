#!/usr/bin/env node
// tests/fact-coverage-selftest.mjs — factType「引擎发射 ↔ 体检消费」覆盖交叉检查
//
// 为什么要有它（第 124 轮立的根本缺口）：
//   本项目过去 10 轮的最高发失盲模式是「引擎/content 新增或改变机制，体检静默瞎」：
//     · 空见（新角色）零规则覆盖，直到第 120 轮才补 rule172；
//     · 灭绝三击判据空转（文案重构后正则失配），白绿很多轮；
//     · 唐文亮冲刺整条空转（机制从对调改强推挤压，报幕格式全变）；
//     · isBrother=true 零发射（回放器漏模永久继承），结构扫描器报了几轮才定位；
//     · 流星溅射成长 rule155 恒空转（样本稀缺）。
//   共同点：**没有任何东西回答「这个 fact/机制有没有规则盯」**。157 只对账 mechanics 安装
//   （类型↔注册表↔schema），不查消费侧；coverage-report 只报「规则有没有触发」，不报
//   「fact 有没有规则引用」。本检查补这个面：
//     ① 从 infra/106-battle-enums.js 取 FACT_TYPES 全表；
//     ② 引擎侧引用（core/+modules/ 里 push/factType 行）= 发射面；
//     ③ 体检侧消费（tests/health-rules/ 规则 + stat-decl 契约）= 盯梢面；
//     ④ 渲染侧登记（render/ 的 registerFactRenderer）= UI 面（只报告，不算盯梢）；
//     ⑤ 交叉判定：引擎在发射但零规则/契约消费 ⇒ **覆盖缺口候选**（新机制静默瞎的苗头）；
//        规则/契约引用但引擎零发射 ⇒ 悬空引用（判据对着不存在的 fact 干活）。
//   口径：静态扫描（不跑引擎，秒出）；白名单棘轮只许收缩——新增未登记缺口即红，
//        已在册的必须带理由（UI 展示类 / 运行时由 X 规则间接覆盖 / 已知待办）。
//
// 第 144 轮修订（取样面口径显形，不改既有结论）：
//   第 143 轮立待办时只说「切片脏」（145 条 vs 真实 FACT_TYPES 91 项），没回答**脏在哪、脏到什么程度**。
//   本轮把它落成可拍板的实证清单：① 切片按所属枚举拆开，逐个数清混入者；
//   ② 揪出与 FACT_TYPES 同名的键 —— 它们让同一条被计两次（实测 gaps 里 HEAL/MISS/DODGE/DOUBLE_STRIKE 各报了
//   两遍，覆盖率分母同样虚增）；③ 新增一套**真值对照口径**（直接 import 真实 FACT_TYPES 对象，与
//   fact-emission-census 同一取法），原口径与真值口径并列打印。
//   ★ 口径取舍：**原口径一个字没改**（接受度已跑了很多轮、数字进了好几份决策），真值口径只作对照，
//     是否切换属于改判据，须拍板 —— 本轮只负责把差异摆到桌上，不许它再静默。
//
// 用法：node tests/fact-coverage-selftest.mjs [--scan]（--scan 只报告不判退码）
//
// 第 149 轮（D12 一轮遗留 · 补真退码）：
//   此前本文件**全文只有 process.exit(0)**，没有非零退码、没有 process.exitCode 赋值、没有 throw
//   ⇒ 结构上不可能报红 ⇒ 被 295 点名「恒绿线，每轮白占一个闸门名额」。
//   本轮给「前提塌方」补真退码：取样面不足 / 取样公共件自证失败 / 口径审计自证失败 ⇒ exit 1。
//   ★ 候选清单（gaps/stale）保持第 124 轮「仅报告、不判红」语义**不变** —— 它是候选生成器，
//     真缺口须样本驱动（结构扫描器跑真实对局）复核后才可处置，故不纳入退码；
//     caliberFails（脏切片 67 条混入 / 16 条同名重复 / 两套口径不一致）是**已知遗留**，
//     切换属改既有结论须拍板，纳入退码会让干净树恒红，故同样不纳入。

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
// 取样充分性判定（2026-10-27 夜间第 143 轮接入）：与对照器守卫 / 契约绑定 / fact 普查 / 规则恒空转
// 共用 tests/_lib/sample-sufficiency.mjs 同一份口径。本检查器此前**完全不判取样面**：
//   FACT_TYPES 块一旦切不出来（infra/56 结构变动）⇒ FACT_KEYS=0 ⇒ gaps / stale 双双归零 ⇒
//   报告打出「覆盖缺口 0 类、悬空引用 0 类」，而真相是"一条都没查"。这就是第 142 轮点名的
//   「只查了 3 条就说 56 条都没问题」在本文件的版本，本轮一并收口。
import { judgeSample, checkThreshold, selfCheck } from './_lib/sample-sufficiency.mjs';
// 静态真值口径审计（2026-10-27 夜间第 145 轮抽提）：本文件第 144 轮现写的一次性审计逻辑
//   （构成归属 / 同名重复 / 真值对照 / 独立第三路径）已抽成 tests/_lib/static-truth-slice.mjs，
//   本轮改为 import，判据与数字一字不变（行为等价性由本轮牙四的逐字节 diff 反证）。
//   ★ 为什么要换：那套逻辑在别处也需要（同轮的 fact-dead-field-scan 已实证同一款病），
//     留在单个文件里就意味着下一处要"再抄一份"，将来改一处忘一处 = 新分叉。
import { auditSlice, soloBlockKeys, stripComments, selfCheck as truthSelfCheck } from './_lib/static-truth-slice.mjs';
// 真值口径的枚举来源：与 fact-emission-census 同一取法（直接 import 对象，不做文本切片）。
//   两套自称同源的面（本文件的文本切片 vs 这个 import）若不一致，就是取样面口径错位 —— 本轮要显形的对象。
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { readEnumsSource } from './_lib/enums-source.mjs';

const SCAN_ONLY = process.argv.includes('--scan');
const _wtg = checkWorktreeClean(import.meta.url);
if (_wtg.dirty) {
    warnIfDirty(_wtg, { label: 'fact-coverage-selftest', maxShow: 6 });
    console.log('⚠️ 脏树警告：当前工作树非干净，恒空转/假绿/覆盖不足结论作废，请在干净 detached worktree 重跑后再下判定。');
    process.exit(1);
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 取样面规模下限（实测：FACT_KEYS 145 / 规则文件 47 / 引擎文件 52；薄线由公共件按一半推出）。
//   ★ 实测 FACT_KEYS 145 与 infra/56 真实 FACT_TYPES 的 91 项对不上 —— 本文件的取样面本身是脏的
//   （切片区间从 'FACT_TYPES' 起到 'MECHANIC_TYPES' 止，中途把别的枚举也收了进来）。
//   已立待办（见文末打印与本轮日志），本轮先钉下限防塌到 0，不擅自改切片口径（那会改变既有结论）。
const MIN_FACT_KEYS = 80;
const MIN_RULE_FILES = 30;
const MIN_ENGINE_FILES = 30;

function walk(dir, exts, out = []) {
    if (!existsSync(dir)) return out;
    for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== '.mut') walk(p, exts, out); }
        else if (exts.some(x => e.name.endsWith(x))) out.push(p);
    }
    return out;
}

// ① FACT_TYPES 全表
// 第 355 轮修「抽取器自己烂了、自证却说一致」的假绿：
//   infra/106 文件头版本注释里先写 MECHANIC_TYPES(偏移76) 后写 FACT_TYPES(偏移108)，
//   裸 indexOf('FACT_TYPES') 命中注释 ⇒ slice(108,76) 起点>终点 ⇒ 原口径 FACT_KEYS=0；
//   公共件 auditSlice 用同样裸锚点也塌成 0 ⇒ 两条坏掉的路径「数出同一份 0」令 metaFails 自证通过（假绿）。
//   修法只补取样前置：先 stripComments（公共件现成能力、字符级状态机保字符串），锚点才命中真声明。
//   判据/阈值/退码/候选生成口径一字未动；真值口径（import FACT_TYPES）本就正常，只作对照。
const enumsRaw = readEnumsSource(ROOT);   // V1.18.0 起 106 只是聚合出口，实体在 114/115/116（拼接后等价原全文）
const enumsSrc = stripComments(enumsRaw);
const factBlock = enumsSrc.slice(enumsSrc.indexOf('FACT_TYPES'), enumsSrc.indexOf('MECHANIC_TYPES'));
const FACT_KEYS = [...factBlock.matchAll(/([A-Z][A-Z0-9_]+)\s*:\s*'([^']+)'/g)].map(m => ({ key: m[1], val: m[2] }));

// ①b 第 144 轮新增 · 取样面构成审计（第 145 轮起改走公共件 static-truth-slice.mjs）：
//   把切片逐行归属到它真正所属的那个 export const 枚举。口径与返回值**逐位照抄**第 144 轮版，
//   ★ 两条提取路径必须数出同一份东西（下面的 META_FAILS 自证会盯），否则说明 infra/56 结构变了。
const AUDIT = auditSlice({
    src: enumsSrc, from: 'FACT_TYPES', to: 'MECHANIC_TYPES', owner: 'FACT_TYPES',
    truthKeys: Object.keys(FACT_TYPES),
});
const { rows: sliceRows, ownerCount: OWNER_COUNT, keyCount: KEY_COUNT } = AUDIT;
const { foreignOwners: FOREIGN_OWNERS, foreignRows: FOREIGN_ROWS, dupKeys: DUP_KEYS, dupDetail: DUP_DETAIL } = AUDIT;
const TRUE_FACT_KEYS = AUDIT.truthKeys;
// 独立第三路径：只截 FACT_TYPES 那一段（公共件实现，用途不变）—— 咬住「真值口径被偷偷换成脏源」。
const SOLO_KEYS = soloBlockKeys(enumsSrc, 'FACT_TYPES');

// ② 引擎侧引用文件集（发射面代理：core/+modules/ 里含 FACT_TYPES.X 的行）
const engineFiles = [...walk(path.join(ROOT, 'core'), ['.js']), ...walk(path.join(ROOT, 'modules'), ['.js'])];
// ③ 体检侧：规则 + 契约
const ruleFiles = walk(path.join(ROOT, 'tests/health-rules'), ['.js']);
const statDecl = path.join(ROOT, 'tests/stat-decl-vs-actual-check.mjs');
// ④ 渲染侧
const renderFiles = walk(path.join(ROOT, 'render'), ['.js']);

// V1.19.0（2026-12-19 #237）：原实现每次调用都重读并重扫该组全部文件（145+ 键 × 3 组 ⇒ 数万次 readFileSync + 全套正则重扫）。
//   改为每个文件集只读盘/只扫一次，用同一形态的正则一次统计全部键；计数口径与原逐 key 重扫逐位等价。
const _FACT_REF_INDEX = new WeakMap();
function _factRefIndex(files) {
    let idx = _FACT_REF_INDEX.get(files);
    if (!idx) {
        idx = new Map();
        for (const f of files) {
            const src = readFileSync(f, 'utf8');
            const re = /FACT_TYPES\.([A-Z][A-Z0-9_]*)\b/g;
            let m;
            while ((m = re.exec(src)) !== null) idx.set(m[1], (idx.get(m[1]) || 0) + 1);
        }
        _FACT_REF_INDEX.set(files, idx);
    }
    return idx;
}
function countRefs(files, key) {
    return _factRefIndex(files).get(key) || 0;
}
// 体检侧消费的严格形态（第 124 轮反思校准）：
//   规则消费 fact 的可信标识符只有两种 —— ① FACT_TYPES.X 引用；② 裸键名 'KEY'（factType 字段值）。
//   此前误把「文件名含关键词」（9019-wind-push.js）和「渲染标签字符串」（kind:'splash'）算作消费，
//   造成 PUSH/DESTROY/TRANSFORM/STAT_CHANGE/DASH/SPLASH 六条假悬空引用 —— 这些规则实际消费的是
//   带前缀变体（WIND_ASSAULT_PUSH / HORSE_DESTROY …），裸 KEY 引擎本就不发。已剔除这两个误判源。
//   注：规则按 fact.data 字段值 / 渲染后文本消费时，factType 字符串不出现，会落入 gaps 候选
//   （不判红，交由样本驱动的结构扫描器核对实际覆盖）。
const _BARE_KEY_INDEX = new WeakMap();
function _bareKeyIndex(files) {
    let idx = _BARE_KEY_INDEX.get(files);
    if (!idx) {
        idx = new Map();
        for (const f of files) {
            const src = readFileSync(f, 'utf8');
            const re = /'([A-Z][A-Z0-9_]*)'/g;
            let m;
            while ((m = re.exec(src)) !== null) idx.set(m[1], (idx.get(m[1]) || 0) + 1);
        }
        _BARE_KEY_INDEX.set(files, idx);
    }
    return idx;
}
function consumeRefs(key, val) {
    return countRefs(ruleFiles, key) + (_bareKeyIndex(ruleFiles).get(key) || 0);
}
// stat-decl 的契约用裸键名（'BLOOD_THIRST_LEECH' 风格），单独计
const statDeclFiles = existsSync(statDecl) ? [statDecl] : [];
function statDeclRefs(key) {
    return _bareKeyIndex(statDeclFiles).get(key) || 0;
}
// 白名单（棘轮：只许收缩）。理由分三类的这里必须写全，否则新增缺口会红。
const WHITELIST = {
    // —— UI/流程展示类：进战报给玩家看，无数值/行为断言价值 ——
    ROUND_START: '回合分隔行（规则侧按 round-start 口径消费，不需要逐条规则）',
    ROUND_END: '回合结束行（同 ROUND_START）',
    BUFF_SUMMARY: '团队 Buff 摘要行（UI 展示；buff 门控由各机制规则自行覆盖）',
    SKILL_ANNOUNCE: '技能宣告行（多数机制的文案载体，由对应机制规则按文本消费）',
    PASS: '休息/遮挡行（122 checkActionRights 按 data.unit 消费，不走 FACT_TYPES 引用）',
    EMPTY_TARGET: '无可选目标行（122 checkActionRights 同口径消费）',
    HP_CHANGE: '血量变动事件（不变量套件按单位数组逐步断言，不按 factType 引用）',
    STATE_CHANGE: '状态变更信号（静默位移判据 isSilentRelocate 消费，不走 FACT_TYPES 引用）',
    UNIT_EVENT: '单位事件载体（同 HP_CHANGE）',
    BATTLE_START: '对局开始行（UI）',
    BATTLE_END: '对局结束行（UI/基线闸门按 winner 消费，不走 factType）',
    BUFF_PICK: '选 Buff 行（UI；picker 口径由 _lib/buff-picker 自检）',
    CARRY_ANNOUNCE: 'carry 宣告（CARRY_APPLY 契约覆盖数值，宣告行走 UI）',
    // —— 运行时由数值契约间接覆盖（契约在 stat-decl 用裸键名，本扫描的 statDeclRefs 计不到风格）——
    // （此类应在测量后逐条核实登记；先留结构注释，实测名单见下方输出）
};

const rows = [];
const gaps = [], stale = [];
for (const { key, val } of FACT_KEYS) {
    const eng = countRefs(engineFiles, key);
    const rule = consumeRefs(key, val);
    const decl = statDeclRefs(key);
    const rend = countRefs(renderFiles, key);
    rows.push({ key, eng, rule, decl, rend });
    const watched = rule + decl > 0;
    if (eng > 0 && !watched && !WHITELIST[key]) gaps.push({ key, eng, rend });
    if (eng === 0 && (rule > 0 || decl > 0) && !WHITELIST[key]) stale.push({ key, rule, decl });
}

// 取样档位（第 143 轮新增，走公共件）：三个取样面各判一档，任一不足即整体「取样不足」。
const SAMPLE_FK = judgeSample({
    count: FACT_KEYS.length, floor: MIN_FACT_KEYS, unit: '条 factType', mode: 'floor', source: 'infra/56 枚举切片'
});
const SAMPLE_RF = judgeSample({
    count: ruleFiles.length, floor: MIN_RULE_FILES, unit: '个规则文件', mode: 'floor', source: 'tests/health-rules'
});
const SAMPLE_EF = judgeSample({
    count: engineFiles.length, floor: MIN_ENGINE_FILES, unit: '个引擎文件', mode: 'floor', source: 'core+modules'
});
const SAMPLE_INSUFFICIENT = SAMPLE_FK.insufficient || SAMPLE_RF.insufficient || SAMPLE_EF.insufficient;
const sampleFails = [];
for (const [tag, s] of [['枚举切片', SAMPLE_FK], ['规则文件', SAMPLE_RF], ['引擎文件', SAMPLE_EF]]) {
    const bad = checkThreshold(s);
    if (bad) sampleFails.push(tag + '取样门槛：' + bad);
}
for (const bad of selfCheck()) sampleFails.push('取样公共件自证：' + bad);
// 静态真值口径公共件自证（第 145 轮新增）：本文件的切片归属 / 独立第三路径 / 注释清除全部由它提供，
//   它一坏，本文件下面所有"口径"字样就都成了没有根据的说法 —— 故此处无条件挂一条（⑥f 那一款）。
for (const bad of truthSelfCheck()) sampleFails.push('静态真值口径公共件自证：' + bad);
if (SAMPLE_INSUFFICIENT) {
    for (const [tag, s] of [['枚举切片', SAMPLE_FK], ['规则文件', SAMPLE_RF], ['引擎文件', SAMPLE_EF]]) {
        if (s.insufficient) sampleFails.push(tag + '取样不足：' + s.detail);
    }
}

// —— 第 144 轮新增 · 真值对照口径（clean）——
//   同一套判据，全集换成 import 来的真实 FACT_TYPES 对象（91 条，无混入无重复），与 fact-emission-census 同源。
//   ★ 只作**对照**，不替换上面的 rows/gaps/stale（替换 = 改既有结论 = 须拍板）。
const cleanRows = [], cleanGaps = [], cleanStale = [];
for (const key of TRUE_FACT_KEYS) {
    const val = FACT_TYPES[key];
    const eng = countRefs(engineFiles, key);
    const rule = consumeRefs(key, val);
    const decl = statDeclRefs(key);
    const rend = countRefs(renderFiles, key);
    cleanRows.push({ key, eng, rule, decl, rend });
    const watched = rule + decl > 0;
    if (eng > 0 && !watched && !WHITELIST[key]) cleanGaps.push({ key, eng, rend });
    if (eng === 0 && (rule > 0 || decl > 0) && !WHITELIST[key]) cleanStale.push({ key, rule, decl });
}
const statOf = (rs, gs, ss) => {
    const emitted = rs.filter(r => r.eng > 0).length;
    const watched = rs.filter(r => r.eng > 0 && (r.rule + r.decl) > 0).length;
    return { emitted, watched, rate: watched / Math.max(1, emitted) * 100, gaps: gs.length, stale: ss.length };
};
const STAT_DIRTY = statOf(rows, gaps, stale);
const STAT_CLEAN = statOf(cleanRows, cleanGaps, cleanStale);

// —— 第 144 轮新增 · 取样面口径红线（caliberFails）：同源于 infra/56 的两套面必须一致 ——
const caliberFails = [];
if (sliceRows.length !== TRUE_FACT_KEYS.length) {
    caliberFails.push('切片实收 ' + sliceRows.length + ' 条 ≠ 真实 FACT_TYPES ' + TRUE_FACT_KEYS.length
        + ' 条（多收 ' + (sliceRows.length - TRUE_FACT_KEYS.length) + ' 条）');
}
if (FOREIGN_ROWS.length) {
    caliberFails.push('切片混入 ' + FOREIGN_OWNERS.length + ' 个非 FACT_TYPES 枚举共 ' + FOREIGN_ROWS.length + ' 条：'
        + FOREIGN_OWNERS.map(o => o + ' ' + OWNER_COUNT[o] + ' 条').join(' / '));
}
if (DUP_KEYS.length) {
    caliberFails.push('同名重复 ' + DUP_KEYS.length + ' 条 ⇒ 同一条被计两次，gaps / stale / 覆盖率分母虚增：'
        + DUP_DETAIL.join('、'));
}
if (STAT_DIRTY.emitted !== STAT_CLEAN.emitted || STAT_DIRTY.gaps !== STAT_CLEAN.gaps || STAT_DIRTY.stale !== STAT_CLEAN.stale) {
    caliberFails.push('两套口径结论不一致（引擎发射 ' + STAT_DIRTY.emitted + ' vs ' + STAT_CLEAN.emitted
        + ' 类 / 缺口 ' + STAT_DIRTY.gaps + ' vs ' + STAT_CLEAN.gaps + ' 类 / 悬空 ' + STAT_DIRTY.stale + ' vs '
        + STAT_CLEAN.stale + ' 类）⇒ 「覆盖率 ' + STAT_DIRTY.rate.toFixed(1) + '%」不可直接引用');
}

// —— 第 144 轮新增 · 对照口径自身的可信度自证（拦「审计器自己也会漂」）——
//   ① 两条提取路径数不清同一份 ⇒ infra/56 结构变了，下面的所有结论作废，必须先看这条；
//   ② 真值口径按对象遍历，天然不得有重复键 —— 若它也有了重复，说明 FACT_TYPES 本身被改坏了。
const metaFails = [];
// 第 355 轮补「锚点倒挂」自证：切片前提必须是「剥注释后 FACT_TYPES 锚点 < MECHANIC_TYPES 锚点」且真取出条目。
//   病态复现：不剥注释时版本注释里 MECHANIC_TYPES(前) / FACT_TYPES(后) 让 slice 起>止 ⇒ FACT_KEYS=0，
//   而 auditSlice 同样塌 0 ⇒ 两条路径「一致地空」骗过下面的相等自证。此断言专咬这一款。
const _anchorF = enumsSrc.indexOf('FACT_TYPES');
const _anchorM = enumsSrc.indexOf('MECHANIC_TYPES');
if (!(_anchorF >= 0 && _anchorM > _anchorF)) {
    metaFails.push('取样锚点倒挂/缺失（FACT_TYPES@' + _anchorF + ' / MECHANIC_TYPES@' + _anchorM
        + '）⇒ 切片为空，须先剥注释再定位真声明');
}
if (FACT_KEYS.length === 0) {
    metaFails.push('原口径 FACT_KEYS 取到 0 条 ⇒ 切片抽取器已腐烂（取不到 FACT_TYPES 段），覆盖结论不作数');
}
if (sliceRows.length !== FACT_KEYS.length) {
    metaFails.push('切片的两条提取路径数出不同结果（逐行归属 ' + sliceRows.length + ' 条 vs 正则全量 '
        + FACT_KEYS.length + ' 条）⇒ infra/56 结构已变，本文件取样逻辑需先看这');
}
if (cleanRows.length !== TRUE_FACT_KEYS.length) {
    metaFails.push('真值口径行数 ' + cleanRows.length + ' 与真实 FACT_TYPES ' + TRUE_FACT_KEYS.length + ' 条不符');
}
if (new Set(cleanRows.map(r => r.key)).size !== cleanRows.length) {
    metaFails.push('真值口径内出现重复键（对象遍历本不该有重复）⇒ FACT_TYPES 导出已被改坏');
}
if (TRUE_FACT_KEYS.length === 0) {
    metaFails.push('真实 FACT_TYPES 取到 0 条（import 失败或枚举被删）⇒ 两套口径同时作废');
}
if (!SOLO_KEYS.length) {
    metaFails.push('独立路径截取 FACT_TYPES 段落失败 ⇒ infra/56 结构已变，无法自证真值口径');
} else {
    const missK = TRUE_FACT_KEYS.filter(k => !SOLO_KEYS.includes(k));
    const extraK = SOLO_KEYS.filter(k => !TRUE_FACT_KEYS.includes(k));
    if (missK.length || extraK.length) {
        metaFails.push('真值口径与 infra/56 的 FACT_TYPES 段落对不上（独立路径多 ' + extraK.length
            + ' 条 / import 多 ' + missK.length + ' 条）⇒ 真值口径来源可能被掉包，其结论不可信');
    }
}

console.log('==== factType 覆盖交叉检查（引擎发射 ↔ 体检消费）====');
console.log('· FACT_TYPES 全表 ' + FACT_KEYS.length + ' 条；引擎文件 ' + engineFiles.length + ' / 规则文件 ' + ruleFiles.length + ' / 渲染文件 ' + renderFiles.length);
console.log('· 取样档位：枚举 ' + SAMPLE_FK.state + '（薄线 ' + SAMPLE_FK.thin + '）· 规则文件 '
    + SAMPLE_RF.state + '（薄线 ' + SAMPLE_RF.thin + '）· 引擎文件 ' + SAMPLE_EF.state + '（薄线 ' + SAMPLE_EF.thin + '）'
    + (SAMPLE_INSUFFICIENT ? ' ⇒ **取样不足**：下列结论中的「没查到」一律标「不成立」' : ' ⇒ 取样充分'));
if (sampleFails.length) {
    console.log('· ⛔ 取样面/公共件红线（' + sampleFails.length + ' 项；前提塌方 ⇒ 下方会判退码）：');
    for (const s of sampleFails) console.log('    ❌ ' + s);
}
if (caliberFails.length) {
    console.log('· ⛔ 取样面口径红线（第 144 轮新增 · ' + caliberFails.length + ' 项；恒不判退码，仅报告）：');
    for (const s of caliberFails) console.log('    ❌ ' + s);
    if (FOREIGN_ROWS.length) {
        console.log('      混入明细（前 20 条）：' + FOREIGN_ROWS.slice(0, 20).map(r => r.key + '@' + r.owner).join('、')
            + (FOREIGN_ROWS.length > 20 ? ' …等 ' + FOREIGN_ROWS.length + ' 条' : ''));
    }
    if (DUP_KEYS.length) {
        const dupInGaps = gaps.map(g => g.key).filter(k => KEY_COUNT[k] > 1);
        const dupInStale = stale.map(s => s.key).filter(k => KEY_COUNT[k] > 1);
        console.log('      重复键对结论的实际影响：gaps 里重复计 ' + dupInGaps.length + ' 次（'
            + [...new Set(dupInGaps)].join('、') + '）· stale 里重复计 ' + dupInStale.length + ' 次（'
            + ([...new Set(dupInStale)].join('、') || '无') + '）');
    }
    console.log('      ⇒ 修法（属改判据，须拍板）：把切片换成『直接 import FACT_TYPES 对象』—— 与 fact-emission-census 同源；');
    console.log('        本轮只作了上面的真值对照口径，**未切换**，故既有历史数字保持不变。');
}
if (metaFails.length) {
    console.log('· ⛔ 口径审计自证（第 144 轮新增 · ' + metaFails.length + ' 项；前提塌方 ⇒ 下方会判退码）：');
    for (const s of metaFails) console.log('    ❌ ' + s);
} else {
    console.log('· ✅ 口径审计自证通过（切片两路径一致 ' + FACT_KEYS.length + ' 条 / 真值口径 '
        + cleanRows.length + ' 条无重复）');
}
console.log('· 两套口径并列对照（第 144 轮新增，真值口径仅供对照、**未**替代原口径）：');
console.log('    ┌ 原口径（脏文本切片 ' + rows.length + ' 条）：引擎发射 ' + STAT_DIRTY.emitted + ' 类 / 被盯梢 '
    + STAT_DIRTY.watched + ' 类 / 覆盖率 ' + STAT_DIRTY.rate.toFixed(1) + '% / 缺口 ' + STAT_DIRTY.gaps
    + ' 类 / 悬空 ' + STAT_DIRTY.stale + ' 类');
console.log('    └ 真值口径（FACT_TYPES 对象 ' + cleanRows.length + ' 条）：引擎发射 ' + STAT_CLEAN.emitted
    + ' 类 / 被盯梢 ' + STAT_CLEAN.watched + ' 类 / 覆盖率 ' + STAT_CLEAN.rate.toFixed(1) + '% / 缺口 '
    + STAT_CLEAN.gaps + ' 类 / 悬空 ' + STAT_CLEAN.stale + ' 类');
if (STAT_CLEAN.gaps !== STAT_DIRTY.gaps || STAT_CLEAN.stale !== STAT_DIRTY.stale) {
    // 差额从哪来：重复键必脏，混入的非 FACT_TYPES 条目也可能冒充 FACT_TYPES 的结论。
    const dupKeysInGaps = [...new Set(gaps.map(g => g.key).filter(k => KEY_COUNT[k] > 1))];
    const dupKeysInStale = [...new Set(stale.map(s => s.key).filter(k => KEY_COUNT[k] > 1))];
    const foreignInGaps = [...new Set(gaps.map(g => g.key).filter(k => !TRUE_FACT_KEYS.includes(k)))];
    const foreignInStale = [...new Set(stale.map(s => s.key).filter(k => !TRUE_FACT_KEYS.includes(k)))];
    console.log('      差额溯源：缺口 ' + STAT_DIRTY.gaps + '→' + STAT_CLEAN.gaps + '（虚增 '
        + (STAT_DIRTY.gaps - STAT_CLEAN.gaps) + ' 类 = 重复键 ' + dupKeysInGaps.length + ' 条'
        + (foreignInGaps.length ? ' + 混入枚举 ' + foreignInGaps.length + ' 条' : '') + '）：'
        + dupKeysInGaps.concat(foreignInGaps).slice(0, 12).join('、'));
    if (foreignInStale.length || dupKeysInStale.length) {
        console.log('      悬空 ' + STAT_DIRTY.stale + '→' + STAT_CLEAN.stale + '（虚增 '
            + (STAT_DIRTY.stale - STAT_CLEAN.stale) + ' 类）：'
            + [...new Set(dupKeysInStale.concat(foreignInStale))].join('、')
            + ' —— 这些此前被当成「规则对着不存在的 fact 干活」在报，实为同一份枚举的别名被重复/误收');
    }
}
const watchedCount = rows.filter(r => r.eng > 0 && (r.rule + r.decl) > 0).length;
const emittedCount = rows.filter(r => r.eng > 0).length;
console.log('· 引擎发射 ' + emittedCount + ' 类，其中被规则/契约盯梢 ' + watchedCount + ' 类（覆盖率 ' + (watchedCount / Math.max(1, emittedCount) * 100).toFixed(1) + '%）');
console.log('· 覆盖缺口候选（引擎发射、零规则/契约、未登记）: ' + gaps.length + ' 类');
console.log('   ⚠ 注：静态零引用 ≠ 真缺口 —— 规则常按 fact.data 字段值 / 渲染后文本消费，factType 字符串不出现；');
console.log('     以下为「待样本验证候选」，不判红；需配合结构扫描器跑真实对局核对实际覆盖。按引擎引用降序：');
// 来源索引（第 144 轮新增）：每条裁决项标出它真正所属的枚举，让「谁是真悬空、谁是混入假警报」一眼可辨。
//   注意这里只**标注**，不剔除 —— 剔除会改变既有结论（属改判据，须拍板）。
const OWNER_OF = {};
for (const r of sliceRows) if (!(r.key in OWNER_OF)) OWNER_OF[r.key] = r.owner;
const tagOf = (key) => {
    const own = OWNER_OF[key] || '?';
    return own === 'FACT_TYPES' ? '属 FACT_TYPES' : '混入·实际属 ' + own;
};
for (const g of gaps.sort((a, b) => b.eng - a.eng)) {
    console.log('    ? ' + g.key + '（引擎引用 ' + g.eng + ' 处，渲染 ' + g.rend + ' 处）[' + tagOf(g.key)
        + (KEY_COUNT[g.key] > 1 ? ' · 同名重复，被计 ' + KEY_COUNT[g.key] + ' 次' : '') + ']');
}
console.log('· 悬空引用（规则/契约引用、引擎零发射、未登记）: ' + stale.length + ' 类 ← 红线（引擎变更后规则失配的苗头）');
console.log('   ⚠ 第 144 轮起逐条标源：凡标「混入」者并非 FACT_TYPES 的键，是别的枚举同名误收 ⇒ 属**假警报**；');
console.log('     真悬空只可能出现在标「属 FACT_TYPES」的那几条里（未剔除，剔除属改判据须拍板）。');
for (const s of stale) {
    console.log('    ⚠ ' + s.key + '（规则 ' + s.rule + ' / 契约 ' + s.decl + '）[' + tagOf(s.key) + ']');
}
if (SAMPLE_INSUFFICIENT) {
    // 「零悬空」「零缺口」同属**没查到**类结论：取样面一塌它俩必然双双归零，不能当绿看。
    //   ★ 故取样不足时**无条件**给出这句（不看 stale 是否为空）—— 空集出绿正是本轮要收的洞。
    console.log('    ⚠️  以上缺口 / 悬空是**查到**的项；取样不足时**「零」不等于没有问题** —— '
        + '缺口 0 类与悬空 0 类此刻均**不成立**（既不计绿也不计红），先恢复取样面再谈结论');
} else if (!stale.length) {
    console.log('    （无 —— 无规则/契约对着不存在的 fact 干活）');
}
if (SCAN_ONLY) { console.log('· --scan 模式：仅报告不判红'); }
// 第 124 轮反思（重要）：本检查器静态匹配不可靠，已实证两波假阳性 ——
//   ① 规则侧 fileNorm 文件名加权 + val 渲染标签，把 PUSH/DESTROY/TRANSFORM/STAT_CHANGE/DASH/SPLASH 误判成悬空；
//   ② 契约侧裸字符串匹配命中 id 字段（id:'FORTIFY'）与注释（NINE_YANG_HEAL 已过期残留），把 8 条误判成悬空。
//   根因：覆盖盲区是**运行时**现象（fact 实际出现 + 规则/契约实际判据），规则/契约用 id 字段、注释、
//   渲染标签、变体命名（HOLY_FLAME vs HOLY_FLAME_APPLY）骗过裸字符串匹配。
// ⇒ 降级为「候选生成器」：仅报告，不判红，不挂 run-all。真正的覆盖盲区须样本驱动
//   （跑真实对局收集实际出现的 fact，核对规则/契约/渲染/不变量断言）—— 由结构扫描器通道 B 负责。
console.log('⚠ 本检查器静态不可靠：以上为候选清单，须样本驱动（结构扫描器跑真实对局）复核后才可作处置');
// 第 149 轮 · 真退码（D12 295 点名「恒绿线」的修法：补真能变红的出口，不靠摘登记表）：
//   判红范围 = 前提塌方，不含候选清单：
//     · sampleFails —— 取样面不足（三个面任一塌到薄线以下）/ 取样公共件自证失败 / 真值口径公共件自证失败；
//     · metaFails   —— 口径审计自证失败（两条提取路径数不清同一份 / 真值口径重复 / 真值 0 条 / 独立段落截取失败）。
//   这些不是「覆盖结论的好坏」，而是「本文件的取样与口径前提是否成立」—— 前提塌了，上面所有
//   覆盖率/缺口/悬空数字都失去依据，必须红得起来（0 缺口 0 悬空在前提塌方时不是绿，是没查）。
//   gaps/stale/caliberFails 依旧仅报告，维持既有定性（见文件头第 149 轮说明）。
const premiseFails = [...sampleFails, ...metaFails];
if (SCAN_ONLY) {
    console.log('· --scan 模式：仅报告不判红');
} else if (premiseFails.length) {
    console.log('⛔ 前提塌方 ' + premiseFails.length + ' 项（取样面/公共件/口径审计自证）⇒ exit 1 —— '
        + '本文件的取样与口径前提已不成立，上面的覆盖结论不作数，先修前提');
    process.exitCode = 1;
} else {
    console.log('✅ 前提自证通过（取样面三档 ENOUGH 且公共件自证 0 条），候选清单按第 124 轮定性仅报告');
}
