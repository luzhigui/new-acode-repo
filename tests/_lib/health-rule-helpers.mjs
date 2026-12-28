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
export function readRepoFile(repoRel) {
  var root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
  return readFileSync(path.join(root, String(repoRel)), 'utf8');
}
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
