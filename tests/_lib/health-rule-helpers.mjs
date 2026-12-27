// tests/_lib/health-rule-helpers.mjs | V1.5.0 | 2026-12-27 看板 #475：新增 rewindFeatureArchived()——倒针运行态规则（254/315~318）的被测前提守卫；player 侧已无挂点（8002 头注声明仅作归档参考）时统一 skip，特性恢复自动失效。判据/阈值零改。
// tests/_lib/health-rule-helpers.mjs | V1.4.0 | 2026-12-27 看板 #469：新增 locateProbeCase（按结构锚点枚举定位探针 case，不写死 ../*-probe-case.mjs 相对文件名）
// tests/_lib/health-rule-helpers.mjs | V1.3.0 | 2026-12-27 看板 #466：新增 locateRunAllSource（按 CHECKS/OBSERVES 登记表结构锚点定位 run-all，不写死相对路径）与 readRepoFile（仓库相对路径读文件），供规则去硬编码相对路径读取
// tests/_lib/health-rule-helpers.mjs | V1.2.1 | 2026-12-26 #459 修缺导出：C 原从 './js-lex-core.js' 取（该模块未导出 C）→ ESM 链接失败，所有 import 本 helper 的规则加载即挂；改为从 core/201 取 CONFIG 作 C（squadsOfStage 本就用 ENCOUNTER_VARIANTS/ENEMY_SQUADS）；只改 import，逻辑零动
// tests/_lib/health-rule-helpers.mjs | V1.2.0 | 2026-12-25 #407 补 import getSisterHexEnhance（sisterCfg 调它却漏 import，try/catch 吞 ReferenceError 恒返回 null，致 9079 姊强化分支静默降级成基础值；只补 import，逻辑零动）
// tests/_lib/health-rule-helpers.mjs | V1.1.0 | 2026-12-25 #401 补 import CAMP_TYPES（normCamp 用了 CAMP_TYPES.ALLY/ENEMY 却漏 import，致 9079 buff-rules-case / d9-enhance-case ReferenceError；只补 import，逻辑零动）
// tests/_lib/health-rule-helpers.mjs | V1.0.0 | 2026-12-23 #375
// 干什么：health-rules 多条规则里逐字重复的局部小函数收口为唯一来源。
// 为什么：second-source-scan ⑦「逐字重复 · 铁证如山的第二份」点名——各规则原先各写一份，函数体一字未改地搬到这里，调用方改为 import（保留原名同义）。
// 范围：allUnits / findByName / isNum / isPos / namesOf / normCamp / pairGroups / sisterCfg / squadsOfStage / srcOf
import { CAMP_TYPES } from '../../infra/106-battle-enums.js';
import { getSisterHexEnhance } from '../../core/201-config-5v5.js';
import { CONFIG as C } from '../../core/201-config-5v5.js';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/_lib/health-rule-helpers.mjs V1.5.0';

export function allUnits(a, b, c, d) {
  return [...(a || []), ...(b || []), ...(c || []), ...(d || [])];
}

export function findByName(units, name) {
  return units.find(u => u && u.name === name) || null;
}

export function isNum(v) { return typeof v === 'number' && isFinite(v); }

export function isPos(p) {
    return typeof p === 'number' && isFinite(p) && p >= 1 && p <= 9 && Math.floor(p) === p;
}

export function namesOf(units) {
    var set = {};
    for (var i = 0; i < (units || []).length; i++) {
        var u = units[i];
        if (u && typeof u.name === 'string') set[u.name] = true;
    }
    return set;
}

export function normCamp(v) {
    const s = String(v == null ? CAMP_TYPES.ALLY : v).toLowerCase();
    return s === CAMP_TYPES.ENEMY ? CAMP_TYPES.ENEMY : CAMP_TYPES.ALLY;
}

export function pairGroups(log) {
    const groups = [];
    for (const n of (log || [])) {
        if (!n || !Array.isArray(n.entries)) continue;
        const hasHit = n.entries.some(e => e && (e.type === 'combat-text' || e.type === 'damage-text'));
        if (hasHit) groups.push(n);
    }
    return groups;
}

export function sisterCfg(key) {
    try { return getSisterHexEnhance(key) || null; } catch (e) { return null; }
}

export function squadsOfStage(stage) {
    var variants = C.ENCOUNTER_VARIANTS[stage];
    if (variants && variants.length) return variants.map(function (v) { return v.squad; });
    var sq = C.ENEMY_SQUADS[stage];
    return sq ? [sq] : null;
}

export function srcOf(fn) { return String(fn); }


// #466：按登记表结构锚点（声明 CHECKS/OBSERVES 数组 + script: 'tests/...'）在 tests/ 顶层定位 run-all，不写死相对路径（改名/挪位仍可命中）
export function locateRunAllSource(testsDir) {
  var dir = testsDir || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  var names = [];
  try { names = readdirSync(dir).sort(); } catch (e) { return ''; }
  for (var i = 0; i < names.length; i++) {
    var name = names[i];
    if (!/\.(?:mjs|js)$/.test(name)) continue;
    var raw = '';
    try { raw = readFileSync(path.join(dir, name), 'utf8'); } catch (e) { continue; }
    var n = (raw.match(/script:\s*'tests\//g) || []).length;
    if (n >= 50 && /const\s+CHECKS\s*=\s*\[/.test(raw) && /const\s+OBSERVES\s*=\s*\[/.test(raw)) return raw;
  }
  return '';
}

// #466：按仓库根（tests/_lib 上两级）读仓库相对路径文件，替掉规则里写死的 '../..' 相对 URL
export function readRepoFile(repoRel) {
  var root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  return readFileSync(path.join(root, String(repoRel)), 'utf8');
}

// #469：按结构锚点（唯一内容标记 + export const VER + RESULT: PASS 断言口径）在 tests/ 顶层枚举定位探针 case，
// 不写死 '../*-probe-case.mjs' 相对文件名（改名/挪位仍可命中）；零命中或多命中返回 ''（交给调用方报红，不猜）。
var _probeScanCache = null;
export function locateProbeCase(marker) {
  if (!marker) return '';
  var dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  if (!_probeScanCache) {
    _probeScanCache = [];
    var names = [];
    try { names = readdirSync(dir).sort(); } catch (e) { return ''; }
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
      if (!/\.mjs$/.test(name)) continue;
      var raw = '';
      try { raw = readFileSync(path.join(dir, name), 'utf8'); } catch (e) { continue; }
      if (!/export const VER\b/.test(raw)) continue;
      if (!/RESULT:\s*PASS/.test(raw)) continue;
      _probeScanCache.push({ file: path.join(dir, name), raw: raw });
    }
  }
  var hits = [];
  for (var j = 0; j < _probeScanCache.length; j++) {
    if (_probeScanCache[j].raw.indexOf(String(marker)) >= 0) hits.push(_probeScanCache[j].file);
  }
  return hits.length === 1 ? hits[0] : '';
}

// 倒针（回放/回看）运行态规则的「被测前提」守卫（#475 结论）：
//   主代码已无倒针挂点 —— player/ 全目录不存在 _rewindCue / _rewindGate / _rewindLastStep / isRewinding，
//   tools/839-rewind/8002-rewind-core.js 头注亦写明「本文件仅作归档参考；要重新启用需自行在播放器里补回停点」。
//   此时 254/315/316/317/318 测的是不可达的归档代码，常驻红/常驻绿都无产品意义 ⇒ 统一 skip（不判红、不算放宽断言）。
//   一旦有人在 player 侧重新挂回停点，本守卫自动失效，五条判据原样恢复判断（无需改规则）。
//   返回 null = 特性在；返回字符串 = 归档态理由。
let _rewindArchived = null;
export function rewindFeatureArchived() {
  if (_rewindArchived !== null) return _rewindArchived || null;
  var dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'player');
  var live = false;
  try {
    var names = readdirSync(dir).sort();
    for (var i = 0; i < names.length; i++) {
      if (!/\.js$/.test(names[i])) continue;
      var raw = readFileSync(path.join(dir, names[i]), 'utf8');
      if (/_rewindCue|_rewindGate|_rewindLastStep|isRewinding/.test(raw)) { live = true; break; }
    }
  } catch (e) { live = false; }
  _rewindArchived = live ? '' : ('player 侧已无倒针挂点（_rewindCue/_rewindGate/_rewindLastStep/isRewinding 均不存在），'
    + '8002-rewind-core.js 头注声明「本文件仅作归档参考」⇒ 倒针为归档特性');
  return _rewindArchived || null;
}
