#!/usr/bin/env node
// tests/fact-triage-b2-386-case.mjs | V1.0.3 | 2026-12-25 #394 树现状观测读数随 main 重录（heal.floatText 14→13 写法；判据/阈值/断言/退码一字未动）
// 咬什么：夜间第 386 轮做了「死字段 triage B2 逐条人工复核只读推进」（按 385 §6 下轮优先②）：真树跑
//   fact-dead-field-scan.mjs --triage + --json，按同源口径逐条复算 B2 候选的写法集 / 注释份 / 干净口径写法数 /
//   样本值字面量命中，按 B2-H（写法数 ≥3）/ B2-L（=2）分档。
//   ★ 夜间那份自证 case 钉的是夜间树读数（A/B/C=10/59/0、B2 18 条）；main 树读数不同（现 13/64/0、B2 21 条），
//     原样搬入即假红。本件把 386 的口径与牙原样留在 main 侧、读数按 main 真树重录（§6.9 快照随 main 树重录）。
//   只读观察件：B2 一条不降级、不删候选、不改判据、不进 --enforce。
//
// 牙（每条能独立变红）：
//   K386a 真树 triage + --json：A/B/C=13/64/0、B2 21 条（B1 43）、写法数分布 2:12 / 3:4 / 4:3 / 5:1 / 13:1
//   K386b 逐条同源复算：21/21 条 rawForms 与 triage 报告写法数一致（读真值不是提名字）
//   K386c 逐条分档 B2-H（≥3 写法）9 条 + B2-L（=2 写法）12 条 = 21（无第三类），点名 9 条高风险
//   K386d 注释污染 3 条（unityApply.op / lastStandApply.op / stunSkip.lurking）+ 干净口径差异 2 条未切换
//   K386e 干净口径写法数下降 5 条 + 原口径 13/64/0 → 干净口径 15/62/0
//   K386f 样本值字面量命中 6 条 / 常量别名映射型 15 条（逐条用 --json 唯一值判定，不猜名）
//   K386g B2 与 A 桶 key 零交集 + 21 条发射点文件全部存在
//   K386h ★合成咬住：常量别名多写法→B2-H、真字面量多写法→B2-L、注释撑出的假多写法→污染分档、单写法变量→B1
//   K386i 判据原文未动（triageOne 三处返回 + A/B/C 标签 + 候选清单打印原文）+ 跨枚举同值冲突 0 条 + 常量名全落 FACT_TYPES
//   K386j 证据链闭合：21 条同源复算 + 分档 + 污染 + 字面量命中 + 互斥 + 文件全在 ⇒ 逐条复核清单可交付、只上报

import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { codeMask } from './_lib/static-truth-slice.mjs';
import { readEnumsSource } from './_lib/enums-source.mjs';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/fact-triage-b2-386-case.mjs V1.0.3';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
if (_wtg.dirty) warnIfDirty(_wtg, { label: 'fact-triage-b2-386-case', maxShow: 6 });

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 真树读数：triage + --json ----------
const tri = spawnSync(process.execPath, [path.join(ROOT, 'tests/fact-dead-field-scan.mjs'), '--triage'],
  { encoding: 'utf8', cwd: ROOT, maxBuffer: 64 * 1024 * 1024, timeout: 180000 });
const triOut = tri.stdout || '';
const js = spawnSync(process.execPath, [path.join(ROOT, 'tests/fact-dead-field-scan.mjs'), '--json'],
  { encoding: 'utf8', cwd: ROOT, maxBuffer: 64 * 1024 * 1024, timeout: 180000 });
const jsonOut = js.stdout || '';
let valueMap = new Map();
try { valueMap = new Map((JSON.parse(jsonOut.slice(jsonOut.indexOf('{'))).constantFields || []).map((c) => [c.field, c.value])); } catch {}

const grabCount = (label) => {
  const m = triOut.match(new RegExp('【' + label + '[^】]*】(\\d+) 条'));
  return m ? Number(m[1]) : -1;
};
const bucketA = grabCount('A 结构常量');
const bucketB = grabCount('B 需人工复核');
const bucketC = grabCount('C 未定位');
const sliceB = (from, to) => triOut.slice(triOut.indexOf(from), triOut.indexOf(to));
const itemsOf = (section) => section.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('·'));
const bItems = itemsOf(sliceB('【B 需人工复核', '【A 结构常量'));
const aItems = itemsOf(sliceB('【A 结构常量', '【C 未定位'));
const keyOf = (l) => (l.match(/^·\s*(\S+)/) || [])[1] || '';
const aKeys = aItems.map(keyOf);
const b2Items = bItems.filter((l) => l.includes(' 种写法（'));
const b1Items = bItems.filter((l) => l.includes('非字面量（变量/表达式）'));
const formDist = {};
for (const l of b2Items) {
  const m = l.match(/有 (\d+) 种写法/);
  if (m) formDist[m[1]] = (formDist[m[1]] || 0) + 1;
}
const distStr = Object.keys(formDist).sort((x, y) => Number(x) - Number(y)).map((k) => k + ':' + formDist[k]).join(' / ');

// ---------- 同源口径复刻：triageOne 的 SRC_DIRS / factConstMap / ±12 行 / codeMask ----------
const SRC_DIRS = ['core', 'modules'];
const upperSnake = (s) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
const flat = new Map();
for (const m of readEnumsSource(ROOT).matchAll(/([A-Z0-9_]+)\s*:\s*'([A-Za-z0-9_]+)'/g)) flat.set(m[2], m[1]);
const _cache = new Map();
const getFile = (p) => {
  if (!_cache.has(p)) {
    const txt = read(p);
    _cache.set(p, { p, txt, lines: txt.split('\n'), mask: codeMask(txt) });
  }
  return _cache.get(p);
};
const src = [];
for (const d of SRC_DIRS) {
  const walk = (dir) => {
    for (const e of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = dir + '/' + e.name;
      if (e.isDirectory()) walk(rel);
      else if (e.name.endsWith('.js')) src.push(getFile(rel));
    }
  };
  walk(d);
}

// 逐条复刻 triageOne 的写法集（clean=false 原口径 / clean=true 干净口径）
const formsOf = (key, clean = false) => {
  const dot = key.indexOf('.');
  const ft = key.slice(0, dot), field = key.slice(dot + 1);
  const constName = flat.get(ft) || upperSnake(ft);
  const emitFiles = clean
    ? src.filter((f) => f.lines.some((ln, i) => f.mask[i] === 'code' && ln.indexOf(constName) !== -1))
    : src.filter((f) => f.txt.indexOf(constName) !== -1);
  const nearAll = [];
  for (const f of emitFiles) {
    const marks = [];
    for (let i = 0; i < f.lines.length; i++) if (f.lines[i].indexOf(constName) !== -1) marks.push(i);
    if (!marks.length) continue;
    const reNear = new RegExp('\\b' + field + '\\s*:\\s*([^,}\\n]+)');
    for (let i = 0; i < f.lines.length; i++) {
      if (!marks.some((m) => Math.abs(m - i) <= 12)) continue;
      const mm = f.lines[i].match(reNear);
      if (!mm) continue;
      if (clean && f.mask[i] !== 'code') continue;
      nearAll.push({ file: f.p, snippet: mm[1].trim(), comment: f.mask[i] !== 'code' });
    }
  }
  return { emitFiles, distinct: new Set(nearAll.map((x) => x.snippet)), commentForms: nearAll.filter((x) => x.comment).length };
};
const literalHitOf = (key, value, near) => near.some((snippet) => snippet.indexOf(JSON.stringify(value)) !== -1
  || snippet.replace(/^['"`]|['"`]$/g, '') === String(value));

const rows = b2Items.map((l) => {
  const key = keyOf(l);
  const reported = Number((l.match(/有 (\d+) 种写法/) || [])[1]);
  const o = formsOf(key, false);
  const c = formsOf(key, true);
  const emitNames = (l.match(/·\s*(\S+)\s+\d+ 次 · 取值唯一 · (.+?) 内 /) || [])[2] || '';
  const emitFiles = emitNames.split(' / ').map((x) => x.trim()).filter(Boolean);
  return { key, reported, rawForms: o.distinct.size, cleanForms: c.distinct.size,
    commentForms: o.commentForms, literalHit: literalHitOf(key, valueMap.get(key), [...o.distinct]),
    emitFiles, filesExist: emitFiles.length > 0 && emitFiles.every((f) => existsSync(path.join(ROOT, f))) };
});
const b2High = rows.filter((r) => r.reported >= 3);
const b2Low = rows.filter((r) => r.reported === 2);
const b2Other = rows.filter((r) => r.reported !== 2 && r.reported < 3);
const noisy = rows.filter((r) => r.commentForms > 0);
const cleanDropped = rows.filter((r) => r.cleanForms < r.rawForms);
const literalHits = rows.filter((r) => r.literalHit);
const aliasRows = rows.filter((r) => !r.literalHit);

const caliber = triOut.match(/原口径 (\d+)\/(\d+)\/(\d+) → 干净口径（剔除注释后）(\d+)\/(\d+)\/(\d+)/);
const caliberOld = caliber ? [Number(caliber[1]), Number(caliber[2]), Number(caliber[3])] : [];
const caliberClean = caliber ? [Number(caliber[4]), Number(caliber[5]), Number(caliber[6])] : [];
const diffTwo = /差异来自 2 条「多写法其实是注释」的候选：unityApply\.op、stunSkip\.lurking/.test(triOut);
const notSwitched = /\*\*未切换\*\*/.test(triOut);
const noisy3 = /注释污染：B 桶 64 条里 3 条/.test(triOut);
const noCollision = /跨枚举同值冲突为 0 条/.test(triOut);
const misrouted0 = /候选的常量名全部落在 FACT_TYPES 名下/.test(triOut);

// ---------- K386a / K386b / K386c ----------
check('K386a 真树 triage + --json：A/B/C=13/64/0、B2 21 条（B1 43）、写法数分布 2:12 / 3:4 / 4:3 / 5:1 / 13:1、json 77',
  bucketA === 13 && bucketB === 64 && bucketC === 0 && bItems.length === 64
  && b2Items.length === 21 && b1Items.length === 43 && valueMap.size === 77
  && distStr === '2:12 / 3:4 / 4:3 / 5:1 / 13:1',
  `A/B/C=${bucketA}/${bucketB}/${bucketC} B2=${b2Items.length} B1=${b1Items.length} json=${valueMap.size} dist=${distStr}`);
check('K386b 逐条同源复算：21/21 条 rawForms 与 triage 报告写法数一致（读真值不是提名字）',
  rows.length === 21 && rows.every((r) => r.rawForms === r.reported && r.rawForms >= 2),
  '不一致：' + rows.filter((r) => r.rawForms !== r.reported).map((r) => r.key).join(','));
check('K386c 逐条分档 B2-H（写法数 ≥3）9 条 + B2-L（=2）12 条 = 21（无第三类），点名 9 条高风险',
  b2High.length === 9 && b2Low.length === 12 && b2Other.length === 0
  && ['dodge.type', 'immune.type', 'miss.type', 'lastStandApply.op', 'heal.floatText', 'lastStandApply.group',
    'kuLian.atkBonus', 'kuLian.defBonus', 'kuLian.hpBonus'].every((k) => b2High.some((r) => r.key === k)),
  `H=${b2High.map((r) => r.key + ':' + r.reported).join(',')} L=${b2Low.length} other=${b2Other.length}`);

// ---------- K386d / K386e / K386f / K386g ----------
check('K386d 注释污染 3 条（unityApply.op 1 份 2→1、lastStandApply.op 2 份 4→2、stunSkip.lurking 1 份 2→1）+ 干净口径差异 2 条未切换',
  noisy.length === 3 && noisy3 && diffTwo && notSwitched
  && noisy.some((r) => r.key === 'unityApply.op' && r.commentForms === 1 && r.rawForms === 2 && r.cleanForms === 1)
  && noisy.some((r) => r.key === 'lastStandApply.op' && r.commentForms === 2 && r.rawForms === 4 && r.cleanForms === 2)
  && noisy.some((r) => r.key === 'stunSkip.lurking' && r.commentForms === 1 && r.rawForms === 2 && r.cleanForms === 1),
  '污染=' + noisy.map((r) => r.key + ':' + r.commentForms + '/' + r.rawForms + '→' + r.cleanForms).join(','));
check('K386e 干净口径写法数下降 5 条（含 dodge.type 4→3、miss.type 4→3 而 commentForms=0）+ 原口径 13/64/0 → 干净口径 15/62/0',
  cleanDropped.length === 5 && noisy.length === 3
  && cleanDropped.some((r) => r.key === 'dodge.type' && r.commentForms === 0 && r.rawForms === 4 && r.cleanForms === 3)
  && cleanDropped.some((r) => r.key === 'miss.type' && r.commentForms === 0 && r.rawForms === 4 && r.cleanForms === 3)
  && caliberOld.join('/') === '13/64/0' && caliberClean.join('/') === '15/62/0',
  `下降=${cleanDropped.map((r) => r.key).join(',')} 原=${caliberOld.join('/')} 净=${caliberClean.join('/')}`);
check('K386f 样本值字面量命中 6 条 / 常量别名映射型 15 条（逐条用 --json 唯一值判定，不猜名）',
  literalHits.length === 6 && aliasRows.length === 15 && rows.every((r) => valueMap.has(r.key)),
  `字面量命中=${literalHits.map((r) => r.key).join(',')} 别名=${aliasRows.length}`);
check('K386g B2 与 A 桶 key 零交集 + 21 条发射点文件全部存在',
  b2Items.every((l) => !aKeys.includes(keyOf(l))) && rows.every((r) => r.filesExist),
  '文件缺失：' + rows.filter((r) => !r.filesExist).map((r) => r.key).join(','));

// ---------- K386h：合成咬住（逐条复核分档对五种假绿形态的每个分支都能独立判错） ----------
const triageRow = (value, emitLines, commentLines = []) => {
  const forms = new Set(emitLines.map((s) => s.trim()));
  const cleanForms = new Set(emitLines.filter((s) => !s.startsWith('//')).map((s) => s.trim()));
  const commentForms = commentLines.length;
  const reported = forms.size;
  const literalHit = [...forms].some((s) => s.indexOf(JSON.stringify(value)) !== -1
    || s.replace(/^['"`]|['"`]$/g, '') === String(value));
  return { reported, cleanForms: cleanForms.size, commentForms, literalHit,
    tier: reported >= 3 ? 'B2-H' : (reported === 2 ? 'B2-L' : 'B1'),
    polluted: commentForms > 0 };
};
check('K386h ★合成咬住：常量别名多写法→B2-H、真字面量多写法→B2-L、注释撑出的假多写法→污染分档、单写法变量→B1、数组/数值写法→B2-L',
  triageRow('breakDef', ['type: EFFECT_TYPES.BREAK_DEF', 'type: FACT_TYPES.BREAK_DEF', 'type: STATE_FIELD']).tier === 'B2-H'
  && !triageRow('breakDef', ['type: EFFECT_TYPES.BREAK_DEF', 'type: FACT_TYPES.BREAK_DEF', 'type: STATE_FIELD']).literalHit
  && triageRow('mul', ["op: 'mul'", 'op: ratio']).tier === 'B2-L'
  && triageRow('mul', ["op: 'mul'", "// op: 'add' (旧写法)"], ["// op: 'add' (旧写法)"]).polluted
  && triageRow('mul', ["op: 'mul'"]).tier === 'B1'
  && triageRow([0.04], ['dotPercents: [...eff.dotPercents]', 'dotPercents: eff.dotPercents']).tier === 'B2-L'
  && !triageRow([0.04], ['dotPercents: [...eff.dotPercents]', 'dotPercents: eff.dotPercents']).literalHit,
  '合成分档咬不住');

// ---------- K386i：判据原文未动 ----------
{
  const srcText = read('tests/fact-dead-field-scan.mjs');
  check('K386i 判据原文未动：triageOne 三处返回 + A/B/C 标签原文 + 候选清单打印原文一字未动',
    srcText.includes("if (hit && distinct.size === 1) return { cls: 'A'")
    && srcText.includes('if (distinct.size > 1)')
    && srcText.includes("return { cls: 'B', formsAll: formsAll.size, commentForms, why: emitFiles.slice(0, 2).map(f => f.p).join(' / ') + ' 内 ' + field + ' 非字面量（变量/表达式）' }")
    && srcText.includes('const buckets = { A: [], B: [], C: [] }')
    && srcText.includes("for (const c of neverTrue) push(c.field, false, c.n, '永假布尔')")
    && srcText.includes("for (const c of constant) push(c.field, c.value, c.n, '取值唯一')"),
    'triageOne 判据/标签/候选清单原文有改动');
}

// ---------- K386j：证据链闭合 ----------
check('K386j 证据链闭合（21 条同源复算 + B2-H 9 / B2-L 12 + 污染 3 + 字面量命中 6 + 互斥 + 文件全在）⇒ 逐条复核清单可交付、只上报不改判据',
  rows.every((r) => r.rawForms === r.reported && r.filesExist) && b2High.length === 9 && b2Low.length === 12
  && noisy.length === 3 && literalHits.length === 6 && notSwitched && noCollision && misrouted0
  && b2Items.every((l) => !aKeys.includes(keyOf(l))),
  `H=${b2High.length} L=${b2Low.length} 污染=${noisy.length} 字面量=${literalHits.length}`);

// ---------- 输出 ----------
console.log('==== 死字段 triage B2 逐条人工复核（夜间 386 轮口径 · main 真树重录）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
  console.log('❌ RESULT: FAIL —— B2 逐条复核自证(386·main重录) ' + oks.length + '/' + total + '，' + fails.length + ' 条不成立');
  process.exitCode = 1;
} else {
  console.log('✅ RESULT: PASS —— B2 逐条复核自证(386·main重录) ' + oks.length + '/' + total);
}