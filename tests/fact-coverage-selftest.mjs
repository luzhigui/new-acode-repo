#!/usr/bin/env node
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
import { judgeSample, checkThreshold, selfCheck } from './_lib/sample-sufficiency.mjs';
import { auditSlice, soloBlockKeys, stripComments, selfCheck as truthSelfCheck } from './_lib/static-truth-slice.mjs';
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
const enumsRaw = readEnumsSource(ROOT);   // V1.18.0 起 106 只是聚合出口，实体在 114/115/116（拼接后等价原全文）
const enumsSrc = stripComments(enumsRaw);
const factBlock = enumsSrc.slice(enumsSrc.indexOf('FACT_TYPES'), enumsSrc.indexOf('MECHANIC_TYPES'));
const FACT_KEYS = [...factBlock.matchAll(/([A-Z][A-Z0-9_]+)\s*:\s*'([^']+)'/g)].map(m => ({ key: m[1], val: m[2] }));
const AUDIT = auditSlice({
    src: enumsSrc, from: 'FACT_TYPES', to: 'MECHANIC_TYPES', owner: 'FACT_TYPES',
    truthKeys: Object.keys(FACT_TYPES),
});
const { rows: sliceRows, ownerCount: OWNER_COUNT, keyCount: KEY_COUNT } = AUDIT;
const { foreignOwners: FOREIGN_OWNERS, foreignRows: FOREIGN_ROWS, dupKeys: DUP_KEYS, dupDetail: DUP_DETAIL } = AUDIT;
const TRUE_FACT_KEYS = AUDIT.truthKeys;
const SOLO_KEYS = soloBlockKeys(enumsSrc, 'FACT_TYPES');
const engineFiles = [...walk(path.join(ROOT, 'core'), ['.js']), ...walk(path.join(ROOT, 'modules'), ['.js'])];
const ruleFiles = walk(path.join(ROOT, 'tests/health-rules'), ['.js']);
const statDecl = path.join(ROOT, 'tests/stat-decl-vs-actual-check.mjs');
const renderFiles = walk(path.join(ROOT, 'render'), ['.js']);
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
const statDeclFiles = existsSync(statDecl) ? [statDecl] : [];
function statDeclRefs(key) {
    return _bareKeyIndex(statDeclFiles).get(key) || 0;
}
const WHITELIST = {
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
for (const bad of truthSelfCheck()) sampleFails.push('静态真值口径公共件自证：' + bad);
if (SAMPLE_INSUFFICIENT) {
    for (const [tag, s] of [['枚举切片', SAMPLE_FK], ['规则文件', SAMPLE_RF], ['引擎文件', SAMPLE_EF]]) {
        if (s.insufficient) sampleFails.push(tag + '取样不足：' + s.detail);
    }
}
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
const metaFails = [];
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
    console.log('    ⚠️  以上缺口 / 悬空是**查到**的项；取样不足时**「零」不等于没有问题** —— '
        + '缺口 0 类与悬空 0 类此刻均**不成立**（既不计绿也不计红），先恢复取样面再谈结论');
} else if (!stale.length) {
    console.log('    （无 —— 无规则/契约对着不存在的 fact 干活）');
}
if (SCAN_ONLY) { console.log('· --scan 模式：仅报告不判红'); }
console.log('⚠ 本检查器静态不可靠：以上为候选清单，须样本驱动（结构扫描器跑真实对局）复核后才可作处置');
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
