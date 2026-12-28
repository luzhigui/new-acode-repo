#!/usr/bin/env node
export const VER = 'tests/mechanic-meta-coverage.mjs V1.13.7';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEnumsSource } from './_lib/enums-source.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENUM_FILE = path.join(ROOT, 'infra', '106-battle-enums.js');   // 106 现为聚合出口，源码取样统一走 readEnumsSource(ROOT)
const LAYER_FILE = path.join(ROOT, 'infra', '101-event-bus.js');
const BASELINE_FILE = path.join(ROOT, 'tests', 'mechanic-meta-baseline.json');
const DECL_TYPES = 'export const MECHANIC_TYPES = Object.freeze({';
const DECL_META = 'export const MECHANIC_META = Object.freeze({';
const DECL_ANGLES = 'export const ANGLE_TYPES = Object.freeze({';
const DECL_ANGLE_SIGNALS = 'export const ANGLE_SIGNALS = Object.freeze({';
const DECL_SIGNALS = 'export const SIGNAL_TYPES = Object.freeze({';
const DECL_DAMAGE = 'export const DAMAGE_TYPES = Object.freeze({';
const DECL_RESPONSE = 'export const DAMAGE_RESPONSE_TABLE = Object.freeze({';
const DECL_LAYERS = 'export const EXECUTION_LAYER = {';
const ATTACK_FILE_CANDIDATES = [path.join(ROOT, 'core', '234-attack-extra-requests.js'), path.join(ROOT, 'core', '209-battle-attack.js')];
const ATTACK_FILE = ATTACK_FILE_CANDIDATES.find(f => fs.existsSync(f)) || ATTACK_FILE_CANDIDATES[1];
const FACT_FILE = path.join(ROOT, 'infra', '107-fact-contract.js');
const MODULES_DIR = path.join(ROOT, 'modules');
const CONTENT_FILE = path.join(ROOT, 'content', '001-game-data.json');
const DECL_POLICY = 'const PASSIVE_ATTACK_POLICY = {';
const DECL_FACT_SPECS = 'export const FACT_SPECS = Object.freeze({';
const DECL_FACT_TYPES = 'export const FACT_TYPES = Object.freeze({';
export const MECHANIC_209_REASON = new Map([
    ['FOLLOW_ATTACK', 'followAttack'],       // modules/313-elite-sixsects-miejueshitai.js:262
    ['LINK_ATTACK', 'xuanmingLink'],         // modules/307-elite-imperial.js:116
    ['XING_FEN', 'xingFenRetry'],            // modules/310-elite-sixsects-songqingshu.js:479
    ['MONK_FIXED_BUFF', 'doubleStrike'],     // modules/342-elite-sixsects-san-du.js:308（渡劫·概率连击）
    ['TAIJI_PUSH', 'counterAttack'],         // modules/347-elite-sixsects-m97.js:57
]);
export const RAW_PRIORITY_ALLOW = new Map([]);
function stripLineComment(src) {
    return src.split(/\r?\n/).map(line => {
        const i = line.indexOf('//');
        return i >= 0 ? line.slice(0, i) : line;
    }).join('\n');
}
function extractObjectBody(src, decl) {
    const at = src.indexOf(decl);
    if (at < 0) return null;
    const open = src.indexOf('{', at + decl.length - 1);
    if (open < 0) return null;
    let depth = 0;
    for (let i = open; i < src.length; i++) {
        const c = src[i];
        if (c === '{') depth++;
        else if (c === '}') {
            depth--;
            if (depth === 0) return src.slice(open + 1, i);
        }
    }
    return null;
}
export function parseTypeKeys(src) {
    const body = extractObjectBody(src, DECL_TYPES);
    if (body === null) return null;
    const keys = [];
    for (const m of stripLineComment(body).matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)) keys.push(m[1]);
    return keys;
}
export function parseMetaKeys(src) {
    const body = extractObjectBody(src, DECL_META);
    if (body === null) return null;
    const text = stripLineComment(body);
    const keys = [];
    for (const m of text.matchAll(/\[\s*MECHANIC_TYPES\.([A-Z][A-Z0-9_]*)\s*\]/g)) keys.push(m[1]);
    for (const m of text.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:\s*\{/gm)) keys.push(m[1]);
    return [...new Set(keys)];
}
export function parseEnumValues(src, decl) {
    const body = extractObjectBody(src, decl);
    if (body === null) return null;
    const text = stripLineComment(body);
    const values = new Set();
    for (const m of text.matchAll(/:\s*'([^']+)'/g)) values.add(m[1]);
    for (const m of text.matchAll(/:\s*"([^"]+)"/g)) values.add(m[1]);
    return values;
}
export function parseResponseTypes(src, damagePairs) {
    const body = extractObjectBody(src, DECL_RESPONSE);
    if (body === null) return null;
    const out = new Set();
    for (const m of stripLineComment(body).matchAll(/\[\s*DAMAGE_TYPES\.([A-Z][A-Z0-9_]*)\s*\]/g)) {
        const v = damagePairs.get(m[1]);
        if (v !== undefined) out.add(v);
    }
    return out;
}
export function parseLayerValues(src) {
    const body = extractObjectBody(src, DECL_LAYERS);
    if (body === null) return null;
    const values = new Set();
    for (const m of stripLineComment(body).matchAll(/:\s*(\d+)\s*(?:,|\})/g)) values.add(Number(m[1]));
    return values;
}
export function parseLayerConsts(src) {
    const body = extractObjectBody(src, DECL_LAYERS);
    if (body === null) return null;
    const text = stripLineComment(body);
    const out = new Map();
    for (const m of text.matchAll(/(?:^|[\s,{])([A-Z][A-Z0-9_]*)\s*:\s*\{/g)) {
        const open = text.indexOf('{', m.index + m[0].length - 1);
        const inner = sliceBraces(text, open);
        if (inner === null) continue;
        for (const im of inner.matchAll(/(?:^|[\s,{])([A-Z][A-Z0-9_]*)\s*:\s*(-?\d+)/g)) {
            out.set(m[1] + '.' + im[1], Number(im[2]));
        }
    }
    return out;
}
export function parseMetaEntries(src) {
    const body = extractObjectBody(src, DECL_META);
    if (body === null) return null;
    const text = stripLineComment(body);
    const entries = [];
    const re = /\[\s*MECHANIC_TYPES\.([A-Z][A-Z0-9_]*)\s*\]\s*:/g;
    let m;
    while ((m = re.exec(text))) {
        const open = text.indexOf('{', m.index + m[0].length - 1);
        if (open < 0) continue;
        let depth = 0;
        let end = -1;
        for (let i = open; i < text.length; i++) {
            const c = text[i];
            if (c === '{') depth++;
            else if (c === '}') {
                depth--;
                if (depth === 0) { end = i; break; }
            }
        }
        if (end < 0) continue;
        entries.push({ key: m[1], body: text.slice(open + 1, end) });
    }
    return entries;
}
export function parseField(body, name) {
    const m = new RegExp('(^|[^A-Za-z0-9_])' + name + '\\s*:\\s*').exec(body);
    if (!m) return undefined;
    return parseValue(body.slice(m.index + m[0].length));
}
function unquote(t) {
    const s = t.trim();
    if ((s[0] === "'" && s[s.length - 1] === "'") || (s[0] === '"' && s[s.length - 1] === '"')) return s.slice(1, -1);
    const num = /^-?\d+(?:\.\d+)?$/.exec(s);
    if (num) return Number(s);
    return s;
}
function parseValue(raw) {
    const s = String(raw).replace(/^\s+/, '');
    if (s[0] === '[') {
        const close = s.indexOf(']');
        if (close < 0) return undefined;
        return s.slice(1, close).split(',').map(t => t.trim()).filter(t => t.length > 0).map(unquote);
    }
    if (s[0] === "'" || s[0] === '"') {
        const q = s[0];
        const close = s.indexOf(q, 1);
        if (close < 0) return undefined;
        return s.slice(1, close);
    }
    const num = /^-?\d+(?:\.\d+)?/.exec(s);
    if (num) return Number(num[0]);
    return undefined;
}
export function parseEnumMap(src, decl) {
    const body = extractObjectBody(src, decl);
    if (body === null) return null;
    const text = stripLineComment(body);
    const out = {};
    const re = /(^|[\s,{])([A-Z][A-Z0-9_]*)\s*:\s*'([A-Za-z0-9_]+)'/g;
    let m;
    while ((m = re.exec(text))) out[m[2]] = m[3];
    return out;
}
export function parseAngleSignals(src) {
    const body = extractObjectBody(src, DECL_ANGLE_SIGNALS);
    if (body === null) return null;
    const text = stripLineComment(body);
    const out = {};
    const re = /\[\s*ANGLE_TYPES\.([A-Z][A-Z0-9_]*)\s*\]\s*:\s*\[([^\]]*)\]/g;
    let m;
    while ((m = re.exec(text))) {
        const keys = m[2].split(',').map(t => t.trim()).filter(t => t.length > 0).map(t => {
            const k = /^SIGNAL_TYPES\.([A-Z][A-Z0-9_]*)$/.exec(t);
            return k ? k[1] : null;
        });
        out[m[1]] = keys.some(x => x === null) ? null : keys;
    }
    return out;
}
export function checkAngles(entries, angleDef, angleSignals, signalDef) {
    const problems = [];
    const pending = [];
    const rows = [];
    for (const e of entries) {
        const label = parseField(e.body, 'label');
        const raw = parseField(e.body, 'angles');
        const trigRaw = parseField(e.body, 'trigger');
        const trig = Array.isArray(trigRaw) ? trigRaw : (trigRaw === undefined ? [] : [trigRaw]);
        const pend = parseField(e.body, 'anglePending');
        const row = { key: e.key, label, angles: [], trigger: trig, note: '' };
        if (raw === undefined) {
            problems.push({ key: e.key, label, why: '缺 angles 字段' });
            row.note = '❌ 缺 angles 字段';
            rows.push(row);
            continue;
        }
        const keys = (Array.isArray(raw) ? raw : [raw]).map(t => {
            const s = String(t).replace(/^ANGLE_TYPES\./, '');
            if (angleDef && Object.prototype.hasOwnProperty.call(angleDef, s)) return s;
            if (angleDef) {
                const hit = Object.keys(angleDef).find(k => angleDef[k] === s);
                if (hit) return hit;
            }
            return s;
        });
        row.angles = keys;
        if (keys.length === 0) {
            problems.push({ key: e.key, label, why: 'angles 为空数组' });
            row.note = '❌ 空数组';
            rows.push(row);
            continue;
        }
        const badKeys = keys.filter(k => !(angleDef && Object.prototype.hasOwnProperty.call(angleDef, k)));
        if (badKeys.length) {
            problems.push({ key: e.key, label, why: `不在 ANGLE_TYPES：${badKeys.join('、')}` });
            row.note = `❌ 非法角度 ${badKeys.join('、')}`;
            rows.push(row);
            continue;
        }
        if (trig.length === 1 && trig[0] === 'always') {
            row.note = '— 无钩子（always），跳过信号对齐';
            rows.push(row);
            continue;
        }
        if (pend) {
            pending.push({ key: e.key, label, why: pend });
            row.note = `⚠ 待核（${pend}）`;
            rows.push(row);
            continue;
        }
        const miss = [];
        for (const k of keys) {
            const sigKeys = angleSignals ? angleSignals[k] : null;
            if (!sigKeys) { miss.push(`${angleDef[k]}（ANGLE_SIGNALS 无此角度或解析失败）`); continue; }
            const allowed = new Set(sigKeys.map(sk => (signalDef ? signalDef[sk] : undefined)).filter(Boolean));
            if (!trig.some(s => allowed.has(s))) miss.push(angleDef[k]);
        }
        if (miss.length) {
            problems.push({ key: e.key, label, why: `trigger 里没有支撑这些角度的信号：${miss.join('、')}` });
            row.note = `❌ 无信号支撑：${miss.join('、')}`;
        } else {
            row.note = '✅ 一致';
        }
        rows.push(row);
    }
    return { problems, pending, rows };
}
export function checkCoverage(typeKeys, metaKeys, baselineKeys) {
    const meta = new Set(metaKeys);
    const base = new Set(baselineKeys);
    const covered = typeKeys.filter(k => meta.has(k));
    const missing = typeKeys.filter(k => !meta.has(k));
    const exempted = missing.filter(k => base.has(k));
    const newMissing = missing.filter(k => !base.has(k));
    const stale = baselineKeys.filter(k => !missing.includes(k));
    return { total: typeKeys.length, covered, missing, exempted, newMissing, stale };
}
export function checkMetaFields(entries, env) {
    const problems = [];
    const bad = (key, field, reason) => problems.push({ key, field, reason });
    for (const e of entries) {
        const trig = parseField(e.body, 'trigger');
        const pri = parseField(e.body, 'priority');
        const dmg = parseField(e.body, 'damageType');
        const tArr = Array.isArray(trig) ? trig : [trig];
        if (trig === undefined) bad(e.key, 'trigger', '缺失或解析不出');
        else {
            for (const t of tArr) {
                if (typeof t !== 'string') { bad(e.key, 'trigger', `非字符串：${JSON.stringify(t)}`); continue; }
                if (t === 'always') continue;   // 唯一合法非信号值
                if (!env.signals.has(t)) bad(e.key, 'trigger', `不在 SIGNAL_TYPES：${t}`);
            }
        }
        const pArr = Array.isArray(pri) ? pri : [pri];
        if (pri === undefined) bad(e.key, 'priority', '缺失或解析不出');
        else {
            for (const p of pArr) {
                if (p === 'na') continue;
                if (typeof p !== 'number') { bad(e.key, 'priority', `非数字也非 na：${JSON.stringify(p)}`); continue; }
                if (!env.layers.has(p) && !env.rawAllow.has(p)) {
                    bad(e.key, 'priority', `不在 EXECUTION_LAYER 值集合、也不在裸数字白名单：${p}`);
                }
            }
        }
        if (trig !== undefined && pri !== undefined && (Array.isArray(trig) || Array.isArray(pri))) {
            if (tArr.length !== pArr.length) {
                bad(e.key, 'priority', `与 trigger 长度不等：trigger=${tArr.length} / priority=${pArr.length}`);
            }
        }
        if (trig === 'always' && pri !== 'na') bad(e.key, 'priority', `trigger='always' 必须配 'na'，实为 ${JSON.stringify(pri)}`);
        if (pri === 'na' && trig !== 'always') bad(e.key, 'trigger', `priority='na' 只用于 trigger='always'，实为 ${JSON.stringify(trig)}`);
        if (dmg === undefined) bad(e.key, 'damageType', '缺失或解析不出');
        else if (typeof dmg !== 'string') bad(e.key, 'damageType', `非字符串：${JSON.stringify(dmg)}`);
        else if (dmg !== 'na' && !env.damage.has(dmg)) bad(e.key, 'damageType', `不在 DAMAGE_TYPES：${dmg}`);
    }
    return problems;
}
export function checkSignalKeys(entries, signalPairs) {
    const problems = [];
    const bad = (key, reason) => problems.push({ key, field: 'signalKeys', reason });
    for (const e of entries) {
        const trig = parseField(e.body, 'trigger');
        const sk = parseField(e.body, 'signalKeys');
        if (sk === undefined) { bad(e.key, '缺失或解析不出'); continue; }
        if (!Array.isArray(sk)) { bad(e.key, `必须是数组（写 SIGNAL_TYPES 键名），实为 ${JSON.stringify(sk)}`); continue; }
        if (sk.length === 0) continue;                     // 空数组 = 不挂钩子，免检
        if (trig === 'always') { bad(e.key, `trigger='always'（无钩子）却写了 ${sk.length} 个信号键`); continue; }
        const tArr = Array.isArray(trig) ? trig : [trig];
        if (sk.length !== tArr.length) { bad(e.key, `与 trigger 长度不等：signalKeys=${sk.length} / trigger=${tArr.length}`); continue; }
        for (let i = 0; i < sk.length; i++) {
            const v = signalPairs.get(sk[i]);
            if (v === undefined) bad(e.key, `第 ${i} 项 ${JSON.stringify(sk[i])} 不是 SIGNAL_TYPES 的键名`);
            else if (v !== tArr[i]) bad(e.key, `第 ${i} 项 SIGNAL_TYPES.${sk[i]}='${v}' ≠ trigger[${i}]='${tArr[i]}'`);
        }
    }
    return problems;
}
export function checkDamageResponse(entries, responseTypes) {
    const problems = [];
    for (const e of entries) {
        const dmg = parseField(e.body, 'damageType');
        if (dmg === undefined || dmg === 'na' || typeof dmg !== 'string') continue;  // 缺 / 非串由 ②-4 报红，不重复
        if (!responseTypes.has(dmg)) problems.push({ key: e.key, damageType: dmg });
    }
    return problems;
}
export function checkHookMultiset(entries, hooksOf, outsideOf) {
    const rows = [];
    const problems = [];
    const keyOf = x => `${x.when}|${x.priority}`;
    const countMap = arr => {
        const m = new Map();
        for (const x of arr) m.set(keyOf(x), (m.get(keyOf(x)) || 0) + 1);
        return m;
    };
    for (const e of entries) {
        const trig = parseField(e.body, 'trigger');
        const pri = parseField(e.body, 'priority');
        const archive = [];
        if (trig !== 'always') {
            const tArr = Array.isArray(trig) ? trig : [trig];
            const pArr = Array.isArray(pri) ? pri : [pri];
            const n = Math.max(tArr.length, pArr.length);
            for (let i = 0; i < n; i++) archive.push({ when: tArr[i], priority: pArr[i] });
        }
        const all = hooksOf(e.key) || [];
        const code = all.filter(h => !h.unresolved);
        const unresolved = all.filter(h => h.unresolved).map(h => `${h.rel || '?'}: ${h.raw}`);
        const am = countMap(archive);
        const cm = countMap(code);
        const onlyArchive = [];
        const onlyCode = [];
        for (const [k, v] of am) { const c = cm.get(k) || 0; for (let i = 0; i < v - c; i++) onlyArchive.push(k); }
        for (const [k, v] of cm) { const a = am.get(k) || 0; for (let i = 0; i < v - a; i++) onlyCode.push(k); }
        const outside = outsideOf ? outsideOf(e.key) : 0;
        const match = onlyArchive.length === 0 && onlyCode.length === 0 && unresolved.length === 0;
        const row = {
            key: e.key, archive: archive.map(keyOf), code: code.map(keyOf),
            onlyArchive, onlyCode, unresolved, outside, match
        };
        rows.push(row);
        if (!match) problems.push(row);
    }
    return { rows, problems };
}
function lineOf(text, idx) {
    let n = 1;
    for (let i = 0; i < idx && i < text.length; i++) if (text[i] === '\n') n++;
    return n;
}
function sliceBraces(text, open) {
    let depth = 0;
    for (let i = open; i < text.length; i++) {
        const c = text[i];
        if (c === '{') depth++;
        else if (c === '}') {
            depth--;
            if (depth === 0) return text.slice(open + 1, i);
        }
    }
    return null;
}
export function parsePassivePolicy(src) {
    const body = extractObjectBody(src, DECL_POLICY);
    if (body === null) return null;
    const at = src.indexOf(DECL_POLICY);
    const bodyStart = src.indexOf('{', at + DECL_POLICY.length - 1) + 1;
    const table = new Map();
    for (const m of stripLineComment(body).matchAll(/^\s*([A-Za-z_$][\w$]*)\s*:\s*\{\s*label:\s*'([^']*)'\s*,\s*policy:\s*'([^']*)'\s*\}/gm)) {
        table.set(m[1], { label: m[2], policy: m[3], line: lineOf(src, bodyStart + m.index) });
    }
    return table;
}
export function parseFactSpecKeys(src) {
    const body = extractObjectBody(src, DECL_FACT_SPECS);
    if (body === null) return null;
    const keys = new Set();
    for (const m of stripLineComment(body).matchAll(/\[\s*FACT_TYPES\.([A-Z][A-Z0-9_]*)\s*\]/g)) keys.add(m[1]);
    return keys;
}
export function parseFactTypeKeys(src) {
    const body = extractObjectBody(src, DECL_FACT_TYPES);
    if (body === null) return null;
    const keys = new Set();
    for (const m of stripLineComment(body).matchAll(/(?:^|[\s{,])([A-Z][A-Z0-9_]*)\s*:\s*'[^']*'/g)) keys.add(m[1]);
    return keys;
}
export function parseEnumPairs(src, decl) {
    const body = extractObjectBody(src, decl);
    if (body === null) return null;
    const pairs = new Map();
    for (const m of stripLineComment(body).matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:\s*'([^']+)'/gm)) pairs.set(m[1], m[2]);
    return pairs;
}
export function parseTypePairs(src) {
    const body = extractObjectBody(src, DECL_TYPES);
    if (body === null) return null;
    const pairs = new Map();
    for (const m of stripLineComment(body).matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:\s*'([^']+)'/gm)) pairs.set(m[1], m[2]);
    return pairs;
}
export function parseRegistrations(sources) {
    const out = new Map();
    for (const s of sources) {
        const re = /registerMechanicHandler\(\s*MECHANIC_TYPES\.([A-Z][A-Z0-9_]*)\s*,\s*(?:\{|([A-Za-z_$][\w$]*))/g;
        let m;
        while ((m = re.exec(s.text))) {
            const key = m[1];
            const handler = m[2] || null;
            let open = -1;
            if (!handler) {
                open = s.text.indexOf('{', m.index + m[0].length - 1);
            } else {
                const declRe = new RegExp('(?:export\\s+)?const\\s+' + handler + '\\s*=\\s*\\{');
                const dm = declRe.exec(s.text);
                if (dm) open = s.text.indexOf('{', dm.index + dm[0].length - 1);
                else {
                    for (const other of sources) {
                        if (other === s) continue;
                        const om = declRe.exec(other.text);
                        if (!om) continue;
                        const oopen = other.text.indexOf('{', om.index + om[0].length - 1);
                        if (oopen >= 0 && !out.has(key)) {
                            const body = sliceBraces(other.text, oopen);
                            if (body !== null) {
                                out.set(key, []);
                                out.get(key).push({ rel: other.rel, text: other.text, open: oopen, handler });
                            }
                        }
                        break;
                    }
                    continue;
                }
            }
            if (open < 0) continue;
            if (!out.has(key)) out.set(key, []);
            out.get(key).push({ rel: s.rel, text: s.text, open, handler });
        }
    }
    return out;
}
function rawFieldValue(text, name) {
    const m = new RegExp('(^|[^\\w$.])' + name + '\\s*:\\s*').exec(text);
    if (!m) return null;
    let depth = 0;
    let i = m.index + m[0].length;
    const start = i;
    for (; i < text.length; i++) {
        const c = text[i];
        if (c === '(' || c === '[' || c === '{') depth++;
        else if (c === ')' || c === ']' || c === '}') { if (depth === 0) break; depth--; }
        else if (c === ',' && depth === 0) break;
    }
    return text.slice(start, i).trim();
}
function callArgs(text, openParen) {
    const args = [];
    let depth = 0;
    let start = openParen + 1;
    for (let i = openParen; i < text.length; i++) {
        const c = text[i];
        if (c === '(' || c === '[' || c === '{') depth++;
        else if (c === ')' || c === ']' || c === '}') {
            depth--;
            if (depth === 0) { args.push(text.slice(start, i).trim()); break; }
        } else if (c === ',' && depth === 1) { args.push(text.slice(start, i).trim()); start = i + 1; }
    }
    return args;
}
export function collectMetaAliases(text) {
    const out = new Map();
    const re = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*MECHANIC_META\[\s*MECHANIC_TYPES\.([A-Z][A-Z0-9_]*)\s*\]/g;
    let m;
    while ((m = re.exec(stripLineComment(text)))) out.set(m[1], m[2]);
    return out;
}
function expandMetaExpr(t, aliasToKey) {
    const am = /^([A-Za-z_$][\w$]*)\.(signalKeys|priority)((?:\[ ?\d+ ?\])?)$/.exec(t);
    if (!am || !aliasToKey || !aliasToKey.has(am[1])) return t;
    return `MECHANIC_META[MECHANIC_TYPES.${aliasToKey.get(am[1])}].${am[2]}${am[3]}`;
}
function resolveWhen(raw, signalPairs, metaByKey, aliasToKey) {
    if (!raw) return null;
    const t = raw.replace(/\s+/g, ' ').trim();
    const m = /^SIGNAL_TYPES\.([A-Z][A-Z0-9_]*)$/.exec(t);
    if (m) return signalPairs.get(m[1]) === undefined ? null : signalPairs.get(m[1]);
    const br = /^SIGNAL_TYPES\[(.+)\]$/.exec(t);
    if (br) {
        const inner = expandMetaExpr(br[1].trim(), aliasToKey);
        const dm = /^MECHANIC_META\[ ?MECHANIC_TYPES\.([A-Z][A-Z0-9_]*) ?\]\.signalKeys\[ ?(\d+) ?\]$/.exec(inner);
        if (dm) {
            const meta = metaByKey ? metaByKey.get(dm[1]) : null;
            const key = meta && Array.isArray(meta.signalKeys) ? meta.signalKeys[Number(dm[2])] : undefined;
            if (typeof key !== 'string') return null;
            return signalPairs.get(key) === undefined ? null : signalPairs.get(key);
        }
        return null;
    }
    const q = /^'([^']+)'$/.exec(t) || /^"([^"]+)"$/.exec(t);
    if (q) return q[1];
    const direct = signalPairs.get(t);
    if (direct !== undefined) return direct;
    return null;
}
function resolvePriority(raw, layerConsts, metaByKey, aliasToKey) {
    if (!raw) return null;
    const t0 = raw.replace(/\s+/g, ' ').trim();
    const num = /^(-?\d+)$/.exec(t0);
    if (num) return Number(num[1]);
    const t = expandMetaExpr(t0, aliasToKey);
    const dm = /^MECHANIC_META\[ ?MECHANIC_TYPES\.([A-Z][A-Z0-9_]*) ?\]\.priority(?:\[ ?(\d+) ?\])?$/.exec(t);
    if (dm) {
        const meta = metaByKey ? metaByKey.get(dm[1]) : null;
        if (!meta) return null;
        const pri = meta.priority;
        if (dm[2] !== undefined) {
            if (!Array.isArray(pri)) return null;
            const v = pri[Number(dm[2])];
            return typeof v === 'number' ? v : null;
        }
        return typeof pri === 'number' ? pri : null;
    }
    const m = /^(?:L|EXECUTION_LAYER)\.([A-Z][A-Z0-9_]*)\.([A-Z][A-Z0-9_]*)(?:\s*([+-])\s*(\d+))?$/.exec(t);
    if (!m) return null;
    const base = layerConsts.get(m[1] + '.' + m[2]);
    if (base === undefined) return null;
    if (!m[3]) return base;
    return m[3] === '+' ? base + Number(m[4]) : base - Number(m[4]);
}
export function parseHookRegistrations(bodyText, env) {
    const text = stripLineComment(bodyText);
    const hooks = [];
    const aliasToKey = new Map([
        ...(env.aliases instanceof Map ? env.aliases : []),
        ...collectMetaAliases(bodyText)
    ]);
    const push = (rawWhen, rawPri) => {
        const when = resolveWhen(rawWhen, env.signalPairs, env.metaByKey, aliasToKey);
        const priority = resolvePriority(rawPri, env.layerConsts, env.metaByKey, aliasToKey);
        hooks.push({
            when, priority,
            raw: `${rawWhen || '?'} / ${rawPri || '?'}`,
            unresolved: when === null || priority === null
        });
    };
    for (const m of text.matchAll(/registerSettlementHook\s*\(/g)) {
        const open = text.indexOf('{', m.index + m[0].length - 1);
        if (open < 0) { hooks.push({ when: null, priority: null, raw: 'registerSettlementHook( 后无对象字面量', unresolved: true }); continue; }
        const inner = sliceBraces(text, open);
        if (inner === null) { hooks.push({ when: null, priority: null, raw: 'registerSettlementHook({…}) 花括号不配对', unresolved: true }); continue; }
        push(rawFieldValue(inner, 'when'), rawFieldValue(inner, 'priority'));
    }
    for (const m of text.matchAll(/eventBus\.on\s*\(/g)) {
        const args = callArgs(text, m.index + m[0].length - 1);
        if (args.length < 2) { hooks.push({ when: null, priority: null, raw: 'eventBus.on( 参数不足', unresolved: true }); continue; }
        push(args[0], args[1]);
    }
    for (const m of text.matchAll(/subscribeSignal\s*\(/g)) {
        const args = callArgs(text, m.index + m[0].length - 1);
        if (args.length < 3) { hooks.push({ when: null, priority: null, raw: 'subscribeSignal( 参数不足', unresolved: true }); continue; }
        push(args[1], args[2]);
    }
    return hooks;
}
export function parseAbilityStyleHooks(text, env) {
    const out = new Map();
    const clean = stripLineComment(text);
    const aliases = new Map([...(env.aliases instanceof Map ? env.aliases : []), ...collectMetaAliases(text)]);
    const push = (key, w, p) => {
        const when = resolveWhen(w, env.signalPairs, env.metaByKey, aliases);
        const priority = resolvePriority(p, env.layerConsts, env.metaByKey, aliases);
        if (!out.has(key)) out.set(key, []);
        out.get(key).push({ when, priority, raw: `${w || '?'} / ${p || '?'}`, unresolved: when === null || priority === null });
    };
    for (const m of clean.matchAll(/registerAbilityCard\s*\(\s*\{/g)) {
        const open = clean.indexOf('{', m.index + m[0].length - 1);
        const body = sliceBraces(clean, open);
        if (body === null) continue;
        const mt = /mechanicType\s*:\s*\[([^\]]*)\]/.exec(body);
        if (!mt) continue;
        const keys = [...mt[1].matchAll(/MECHANIC_TYPES\.([A-Z][A-Z0-9_]*)/g)].map(x => x[1]);
        if (keys.length === 0) continue;
        const tr = /\btriggers\s*:\s*\[/.exec(body);
        if (!tr) continue;
        const arrOpen = body.indexOf('[', tr.index + tr[0].length - 1);
        if (arrOpen < 0) continue;
        let depth = 0, arrEnd = -1, q = null, esc = false;
        for (let i = arrOpen; i < body.length; i++) {
            const c = body[i];
            if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) q = null; continue; }
            if (c === "'" || c === '"' || c === '`') { q = c; continue; }
            if (c === '[') depth++;
            else if (c === ']') { depth--; if (depth === 0) { arrEnd = i; break; } }
        }
        if (arrEnd < 0) continue;
        const arr = body.slice(arrOpen + 1, arrEnd);
        let d2 = 0, st = -1; q = null; esc = false;
        for (let i = 0; i < arr.length; i++) {
            const c = arr[i];
            if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) q = null; continue; }
            if (c === "'" || c === '"' || c === '`') { q = c; continue; }
            if (c === '{') { if (d2 === 0) st = i; d2++; }
            else if (c === '}') {
                d2--;
                if (d2 === 0 && st >= 0) {
                    const obj = arr.slice(st + 1, i);
                    for (const k of keys) push(k, rawFieldValue(obj, 'when'), rawFieldValue(obj, 'priority'));
                    st = -1;
                }
            }
        }
    }
    for (const m of clean.matchAll(/ctx\.(?:register|on)\s*\(\s*\{/g)) {
        const open = clean.indexOf('{', m.index + m[0].length - 1);
        const inner = sliceBraces(clean, open);
        if (inner === null) continue;
        let key = null;
        for (const mm of clean.slice(0, m.index).matchAll(/MECHANIC_META\[\s*MECHANIC_TYPES\.([A-Z][A-Z0-9_]*)\s*\]/g)) key = mm[1];
        if (!key) continue;
        push(key, rawFieldValue(inner, 'when'), rawFieldValue(inner, 'priority'));
    }
    return out;
}
export function collectFuncBodies(text) {
    const map = new Map();
    const re = /(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(|(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\s*[\w$]*\s*)?\(/g;
    let m;
    while ((m = re.exec(text))) {
        const name = m[1] || m[2];
        const open = text.indexOf('{', m.index + m[0].length - 1);
        if (open < 0) continue;
        const body = sliceBraces(text, open);
        if (body === null) continue;
        if (!map.has(name)) map.set(name, []);
        map.get(name).push({ start: open + 1, body });
    }
    return map;
}
export function scanFactUses(text, seeds, funcBodies) {
    const keys = new Map();
    const dynamic = [];
    const bump = (k, i) => {
        const line = lineOf(text, i);
        if (!keys.has(k)) keys.set(k, []);
        keys.get(k).push(line);
    };
    const used = new Set();
    let queue = seeds.map(open => ({ start: open + 1, body: sliceBraces(text, open) || '' }));
    for (let depth = 0; depth <= 2 && queue.length > 0; depth++) {
        const next = [];
        for (const seg of queue) {
            for (const m of seg.body.matchAll(/FACT_TYPES\.([A-Z][A-Z0-9_]*)/g)) bump(m[1], seg.start + m.index);
            for (const m of seg.body.matchAll(/pushSkillAnnounce\s*\(/g)) bump('SKILL_ANNOUNCE', seg.start + m.index);
            for (const m of seg.body.matchAll(/FACT_TYPES\s*\[/g)) dynamic.push(lineOf(text, seg.start + m.index));
            if (depth === 2) continue;
            for (const [name, defs] of funcBodies) {
                if (used.has(name)) continue;
                if (!new RegExp('\\b' + name.replace(/\$/g, '\\$') + '\\b').test(seg.body)) continue;
                used.add(name);
                for (const def of defs) next.push(def);
            }
        }
        queue = next;
    }
    return { keys, dynamic };
}
export function parseContentFactKeys(json, typePairs) {
    const byValue = new Map();
    for (const [k, v] of typePairs) byValue.set(v, k);
    const out = new Map();
    const chars = (json && json.characters) || {};
    for (const [name, rec] of Object.entries(chars)) {
        for (const mech of (rec && rec.mechanics) || []) {
            if (!mech || typeof mech.type !== 'string' || typeof mech.factKey !== 'string') continue;
            const key = byValue.get(mech.type);
            if (!key) continue;
            if (!out.has(key)) out.set(key, new Map());
            out.get(key).set(mech.factKey, `${name}.${mech.type}`);
        }
    }
    return out;
}
export function checkConsumeAction(entries, policyTable, mapping) {
    const problems = [];
    const rows = [];
    const known = new Set(entries.map(e => e.key));
    const stale = [...mapping.keys()].filter(k => !known.has(k));
    for (const e of entries) {
        const reason = mapping.get(e.key);
        if (!reason) continue;
        const p = policyTable.get(reason);
        const signal = parseField(e.body, 'trigger');
        const consume = parseField(e.body, 'consumeAction');
        if (!p) {
            problems.push({ key: e.key, field: 'consumeAction', reason: `映射到 209 reason '${reason}'，但 PASSIVE_ATTACK_POLICY 没有这条` });
            continue;
        }
        rows.push({ key: e.key, signal, reason, policy: p.policy, line: p.line, consume });
        if (consume === 'no' && p.policy === '允许链式') {
            problems.push({
                key: e.key, field: 'consumeAction',
                reason: `core/209:${p.line} reason='${reason}' policy=「允许链式」却标 consumeAction='no'（不耗行动权）`
            });
        }
    }
    return { problems, rows, stale };
}
export function checkFactTypes(entries, env) {
    const problems = [];
    const rows = [];
    const hints = [];
    for (const e of entries) {
        const screen = parseField(e.body, 'onScreen');
        const declared = parseField(e.body, 'factTypes');
        const scan = env.scanned ? env.scanned.get(e.key) : null;
        const scannedKeys = scan ? [...scan.keys.keys()] : [];
        if (!Array.isArray(declared)) {
            problems.push({ key: e.key, field: 'factTypes', reason: '缺失或解析不出（必须是数组；不产 fact 也要写 []）' });
            rows.push({ key: e.key, screen, declared: [], dyn: false });
            continue;
        }
        const rels = env.filesOf(e.key);
        const texts = [...rels].map(rel => env.textOf(rel) || '');
        const hasDynRead = texts.some(t => /FACT_TYPES\s*\[/.test(t));
        const dynOk = env.contentFacts && env.contentFacts.has(e.key)
            ? new Set(env.contentFacts.get(e.key).keys()) : new Set();
        let dyn = false;
        for (const t of declared) {
            if (typeof t !== 'string' || !/^[A-Z][A-Z0-9_]*$/.test(t)) {
                problems.push({ key: e.key, field: 'factTypes', reason: `不是 FACT_TYPES 键名：${JSON.stringify(t)}` });
                continue;
            }
            if (!env.factKeys.has(t)) {
                problems.push({ key: e.key, field: 'factTypes', reason: `键名 ${t} 在 infra/106 FACT_TYPES 里不存在` });
                continue;
            }
            if (!env.factSpecs.has(t)) {
                problems.push({ key: e.key, field: 'factTypes', reason: `FACT_TYPES.${t} 未在 infra/107 FACT_SPECS 登记` });
                continue;
            }
            const literal = texts.some(t2 => new RegExp('FACT_TYPES\\.' + t + '\\b').test(t2));
            const viaHelper = t === 'SKILL_ANNOUNCE' && texts.some(t2 => /pushSkillAnnounce\s*\(/.test(t2));
            if (literal || viaHelper) continue;
            if (hasDynRead && dynOk.has(t)) { dyn = true; continue; }
            problems.push({
                key: e.key, field: 'factTypes',
                reason: `模块里查不到 FACT_TYPES.${t}（模块：${[...rels].join('、') || '无注册文件'}）`
            });
        }
        if (screen === 'fact' && declared.length === 0) {
            problems.push({ key: e.key, field: 'onScreen', reason: "档案标 onScreen='fact'，但 factTypes 是空数组（标 fact 却零 fact）" });
        }
        rows.push({ key: e.key, screen, declared, dyn });
        const missed = scannedKeys.filter(k => !declared.includes(k));
        if (missed.length > 0) hints.push({ key: e.key, facts: missed });
    }
    return { problems, rows, hints };
}
function selfCheck() {
    const rows = [];
    const assert = (name, ok, detail) => { rows.push({ name, ok, detail }); };
    const fakeSrc = [
        "export const MECHANIC_TYPES = Object.freeze({",
        "    A_ONE: 'aOne',      // 甲",
        "    B_TWO: 'bTwo'",
        "});",
        "export const MECHANIC_META = Object.freeze({",
        "    // [MECHANIC_TYPES.B_TWO]: { label: '乙' }",
        "    [MECHANIC_TYPES.A_ONE]: { label: '甲' }",
        "});",
    ].join('\n');
    const tk = parseTypeKeys(fakeSrc);
    const mk = parseMetaKeys(fakeSrc);
    assert('解析器·TYPES 键集', JSON.stringify(tk) === JSON.stringify(['A_ONE', 'B_TWO']), JSON.stringify(tk));
    assert('解析器·META 键集(注释不算)', JSON.stringify(mk) === JSON.stringify(['A_ONE']), JSON.stringify(mk));
    const r1 = checkCoverage(['A', 'B', 'C'], [], []);
    assert('全缺→红', r1.newMissing.length === 3 && r1.exempted.length === 0, JSON.stringify(r1.newMissing));
    const r2 = checkCoverage(['A', 'B', 'C'], ['A', 'B', 'C'], []);
    assert('全建→绿', r2.newMissing.length === 0 && r2.covered.length === 3, `covered=${r2.covered.length}`);
    const r3 = checkCoverage(['A', 'B', 'C'], ['A'], ['B', 'C']);
    assert('基线豁免→绿', r3.newMissing.length === 0 && r3.exempted.length === 2, `exempted=${r3.exempted.length}`);
    const r4 = checkCoverage(['A', 'B', 'C'], ['A'], ['B']);
    assert('基线外新增缺档→红', r4.newMissing.length === 1 && r4.newMissing[0] === 'C', JSON.stringify(r4.newMissing));
    const r5 = checkCoverage(['A'], ['A'], ['A']);
    assert('基线陈旧可显形', r5.stale.length === 1 && r5.newMissing.length === 0, JSON.stringify(r5.stale));
    const env = {
        signals: new Set(['afterDamageApplied', 'onRoundStart']),
        layers: new Set([10, 35]),
        damage: new Set(['true', 'dot']),
        rawAllow: new Map([[900, '自证样本：裸数字白名单']])
    };
    const fieldSrc = [
        "export const MECHANIC_META = Object.freeze({",
        "    [MECHANIC_TYPES.OK_ONE]: {",
        "        label: '好', stealable: true,",
        "        trigger: 'afterDamageApplied', priority: 35, damageType: 'true',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        "    [MECHANIC_TYPES.OK_TWO]: {",
        "        label: '好2', stealable: true,",
        "        trigger: ['onRoundStart', 'afterDamageApplied'], priority: [10, 900], damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        "    [MECHANIC_TYPES.OK_THREE]: {",
        "        label: '好3', stealable: false,",
        "        trigger: 'always', priority: 'na', damageType: 'na',",
        "        stacking: 'once', consumeAction: 'no', onScreen: 'none'",
        "    },",
        "    [MECHANIC_TYPES.BAD_SIGNAL]: {",
        "        label: '坏1', stealable: true,",
        "        trigger: 'onHits', priority: 10, damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        "    [MECHANIC_TYPES.BAD_LAYER]: {",
        "        label: '坏2', stealable: true,",
        "        trigger: 'onRoundStart', priority: 9999, damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        "    [MECHANIC_TYPES.BAD_TYPE]: {",
        "        label: '坏3', stealable: true,",
        "        trigger: 'onRoundStart', priority: 'high', damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        "    [MECHANIC_TYPES.BAD_LEN]: {",
        "        label: '坏4', stealable: true,",
        "        trigger: ['onRoundStart', 'afterDamageApplied'], priority: [10], damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        "    [MECHANIC_TYPES.BAD_DMG]: {",
        "        label: '坏5', stealable: true,",
        "        trigger: 'onRoundStart', priority: 10, damageType: 'physical',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        "    [MECHANIC_TYPES.BAD_ALWAYS]: {",
        "        label: '坏6', stealable: true,",
        "        trigger: 'always', priority: 10, damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    }",
        "});",
    ].join('\n');
    const entries = parseMetaEntries(fieldSrc);
    const probs = checkMetaFields(entries || [], env);
    const hit = (key, field) => probs.some(p => p.key === key && p.field === field);
    const okKeys = ['OK_ONE', 'OK_TWO', 'OK_THREE'];
    const badKeys = ['BAD_SIGNAL', 'BAD_LAYER', 'BAD_TYPE', 'BAD_LEN', 'BAD_DMG', 'BAD_ALWAYS'];
    assert('解析器·档案切分 9 条', (entries || []).length === 9, `实际 ${(entries || []).length}`);
    assert('字段·全合规不报错', probs.filter(p => okKeys.includes(p.key)).length === 0,
        JSON.stringify(probs.filter(p => okKeys.includes(p.key))));
    assert('字段·信号不在 SIGNAL_TYPES→红', hit('BAD_SIGNAL', 'trigger'), JSON.stringify(probs.filter(p => p.key === 'BAD_SIGNAL')));
    assert('字段·层号不在 EXECUTION_LAYER→红', hit('BAD_LAYER', 'priority'), JSON.stringify(probs.filter(p => p.key === 'BAD_LAYER')));
    assert('字段·非数字非 na→红', hit('BAD_TYPE', 'priority'), JSON.stringify(probs.filter(p => p.key === 'BAD_TYPE')));
    assert('字段·数组长度不等→红', hit('BAD_LEN', 'priority'), JSON.stringify(probs.filter(p => p.key === 'BAD_LEN')));
    assert('字段·伤害类型不在 DAMAGE_TYPES→红', hit('BAD_DMG', 'damageType'), JSON.stringify(probs.filter(p => p.key === 'BAD_DMG')));
    assert('字段·always 配层号→红', hit('BAD_ALWAYS', 'priority'), JSON.stringify(probs.filter(p => p.key === 'BAD_ALWAYS')));
    assert('字段·坏样本总数=6', probs.length === 6, `实际 ${probs.length}：` + probs.map(p => p.key).join('、'));
    const skPairs = new Map([['ON_ROUND_START', 'onRoundStart'], ['AFTER_DAMAGE_APPLIED', 'afterDamageApplied'], ['AFTER_MISS', 'afterMiss']]);
    const skEntries = [
        { key: 'SK_OK', body: "trigger: ['onRoundStart', 'afterDamageApplied'], signalKeys: ['ON_ROUND_START', 'AFTER_DAMAGE_APPLIED']" },
        { key: 'SK_DUP_OK', body: "trigger: ['onRoundStart', 'afterDamageApplied', 'afterDamageApplied'], signalKeys: ['ON_ROUND_START', 'AFTER_DAMAGE_APPLIED', 'AFTER_DAMAGE_APPLIED']" },
        { key: 'SK_ALWAYS_OK', body: "trigger: 'always', signalKeys: []" },
        { key: 'SK_LEN', body: "trigger: ['onRoundStart', 'afterDamageApplied'], signalKeys: ['ON_ROUND_START']" },
        { key: 'SK_WRONG', body: "trigger: ['onRoundStart', 'afterDamageApplied'], signalKeys: ['ON_ROUND_START', 'AFTER_MISS']" },
        { key: 'SK_GHOST', body: "trigger: ['onRoundStart'], signalKeys: ['ON_ROUND_START_X']" },
        { key: 'SK_MISSING', body: "trigger: 'onRoundStart'" },
        { key: 'SK_NOT_ARRAY', body: "trigger: 'onRoundStart', signalKeys: 'ON_ROUND_START'" },
    ];
    const skProbs = checkSignalKeys(skEntries, skPairs);
    const skHit = k => skProbs.some(p => p.key === k);
    assert('signalKeys·逐项对上→绿（含重复值）', !skHit('SK_OK') && !skHit('SK_DUP_OK'),
        JSON.stringify(skProbs.filter(p => p.key === 'SK_OK' || p.key === 'SK_DUP_OK')));
    assert('signalKeys·always + 空数组→绿', !skHit('SK_ALWAYS_OK'), JSON.stringify(skProbs.filter(p => p.key === 'SK_ALWAYS_OK')));
    assert('signalKeys·长度与 trigger 不等→红', skHit('SK_LEN'), JSON.stringify(skProbs.filter(p => p.key === 'SK_LEN')));
    assert('signalKeys·键名换算后 ≠ trigger→红', skHit('SK_WRONG'), JSON.stringify(skProbs.filter(p => p.key === 'SK_WRONG')));
    assert('signalKeys·键名不在 SIGNAL_TYPES→红', skHit('SK_GHOST'), JSON.stringify(skProbs.filter(p => p.key === 'SK_GHOST')));
    assert('signalKeys·缺失→红', skHit('SK_MISSING'), JSON.stringify(skProbs.filter(p => p.key === 'SK_MISSING')));
    assert('signalKeys·非数组→红', skHit('SK_NOT_ARRAY'), JSON.stringify(skProbs.filter(p => p.key === 'SK_NOT_ARRAY')));
    assert('signalKeys·坏样本总数=5', skProbs.length === 5, `实际 ${skProbs.length}：` + skProbs.map(p => p.key).join('、'));
    const respSrc = [
        'export const DAMAGE_TYPES = Object.freeze({',
        "    FORMULA: 'formula',",
        "    SELF: 'self',",
        "    DOT: 'dot'",
        '});',
        'export const DAMAGE_RESPONSE_TABLE = Object.freeze({',
        '    // [DAMAGE_TYPES.DOT]: { 注释里的登记不算数 },',
        '    [DAMAGE_TYPES.FORMULA]: { canDodge: true },',
        '    [DAMAGE_TYPES.SELF]: { canDodge: false }',
        '});',
    ].join('\n');
    const respPairs = parseEnumPairs(respSrc, DECL_DAMAGE);
    const respTypes = parseResponseTypes(respSrc, respPairs);
    assert('解析器·响应表键换算成伤害类型值（注释行不算）',
        !!respTypes && respTypes.size === 2 && respTypes.has('formula') && respTypes.has('self'),
        JSON.stringify(respTypes ? [...respTypes] : null));
    const rResp = checkDamageResponse([
        { key: 'R_OK', body: "damageType: 'formula'" },
        { key: 'R_SELF_OK', body: "damageType: 'self'" },
        { key: 'R_NA', body: "damageType: 'na'" },
        { key: 'R_MISSING', body: "damageType: 'dot'" },
    ], respTypes);
    assert('damageType·响应表查不到→红', rResp.length === 1 && rResp[0].key === 'R_MISSING', JSON.stringify(rResp));
    assert('damageType·表里有→绿 / na 不查→绿', !rResp.some(p => p.key === 'R_OK' || p.key === 'R_SELF_OK' || p.key === 'R_NA'), JSON.stringify(rResp));
    assert('damageType·self 查不到也红（自损不许绕过响应表）',
        checkDamageResponse([{ key: 'R_SELF_BAD', body: "damageType: 'self'" }], new Set(['formula'])).length === 1,
        JSON.stringify(checkDamageResponse([{ key: 'R_SELF_BAD', body: "damageType: 'self'" }], new Set(['formula']))));
    const p209 = [
        'const PASSIVE_ATTACK_POLICY = {',
        "    counterAttack:      { label: '反击',         policy: '引擎防' },   // 注释不算",
        "    chaseAttack:        { label: '灭绝追击',     policy: '允许链式' },",
        '};',
    ].join('\n');
    const pt = parsePassivePolicy(p209);
    assert('解析器·209 policy 表', !!pt && pt.size === 2 && pt.get('chaseAttack').policy === '允许链式',
        JSON.stringify(pt ? [...pt.entries()] : null));
    const fakeBody = "{\n  data.log.push({ factType: FACT_TYPES.KU_LIAN, data: {} });\n  pushSkillAnnounce(data.log, u, 'x', 'y');\n  const t = FACT_TYPES[decl.factKey];\n}";
    const su = scanFactUses(fakeBody, [0], new Map());
    assert('解析器·handler 体内 fact 用法',
        su.keys.has('KU_LIAN') && su.keys.has('SKILL_ANNOUNCE') && su.dynamic.length === 1,
        JSON.stringify({ keys: [...su.keys.keys()], dynamic: su.dynamic }));
    const withHelper = [
        'export const fooHandler = {',
        '    install() { doBagThing(); }',
        '};',
        "function doBagThing(log, u) { pushSkillAnnounce(log, u, 'x', 'y'); }",
    ].join('\n');
    const sh = scanFactUses(withHelper, [withHelper.indexOf('{')], collectFuncBodies(withHelper));
    assert('解析器·helper 内 fact 也计入', sh.keys.has('SKILL_ANNOUNCE'), JSON.stringify([...sh.keys.keys()]));
    const policyTable = new Map([
        ['chaseAttack', { label: '灭绝追击', policy: '允许链式', line: 67 }],
        ['counterAttack', { label: '反击', policy: '引擎防', line: 56 }],
        ['doubleStrike', { label: '概率连击', policy: '自己防', line: 71 }],
    ]);
    const cEntries = [
        { key: 'A_CHAIN_NO', body: "trigger: 'afterAttack', consumeAction: 'no'" },
        { key: 'B_ENGINE_NO', body: "trigger: 'afterAttack', consumeAction: 'no'" },
        { key: 'C_SELF_NO', body: "trigger: 'afterDamageApplied', consumeAction: 'no'" },
        { key: 'D_CHAIN_COND', body: "trigger: 'afterAttack', consumeAction: 'conditional'" },
        { key: 'E_NOT_MAPPED', body: "trigger: 'afterAttack', consumeAction: 'no'" },
    ];
    const cMap = new Map([
        ['A_CHAIN_NO', 'chaseAttack'], ['B_ENGINE_NO', 'counterAttack'], ['C_SELF_NO', 'doubleStrike'],
        ['D_CHAIN_COND', 'chaseAttack'], ['GHOST_KEY', 'chaseAttack'],
    ]);
    const r6 = checkConsumeAction(cEntries, policyTable, cMap);
    assert('consume·允许链式+no→红', r6.problems.length === 1 && r6.problems[0].key === 'A_CHAIN_NO', JSON.stringify(r6.problems));
    assert('consume·引擎防/自己防+no→绿', !r6.problems.some(p => p.key === 'B_ENGINE_NO' || p.key === 'C_SELF_NO'),
        JSON.stringify(r6.problems));
    assert('consume·conditional 不判红', !r6.problems.some(p => p.key === 'D_CHAIN_COND'), JSON.stringify(r6.problems));
    assert('consume·核对清单 4 条（未映射的不列）', r6.rows.length === 4, `实际 ${r6.rows.length}`);
    assert('consume·映射陈旧可显形', r6.stale.length === 1 && r6.stale[0] === 'GHOST_KEY', JSON.stringify(r6.stale));
    const fKeys = new Set(['KU_LIAN', 'SKILL_ANNOUNCE', 'XUAN_MING_DOT', 'NO_SPEC_KEY']);
    const fSpecs = new Set(['KU_LIAN', 'SKILL_ANNOUNCE', 'XUAN_MING_DOT']);   // NO_SPEC_KEY 故意不登记
    const fTexts = new Map([
        ['modules/a.js', 'log.push({ factType: FACT_TYPES.KU_LIAN, data: {} });'],
        ['modules/b.js', 'const k = FACT_TYPES[decl.factKey];'],
    ]);
    const fFiles = new Map([
        ['OK_FACT', new Set(['modules/a.js'])], ['BAD_KEY', new Set(['modules/a.js'])],
        ['BAD_SPEC', new Set(['modules/a.js'])], ['BAD_MODULE', new Set(['modules/a.js'])],
        ['NO_FACT', new Set(['modules/a.js'])], ['DYN_OK', new Set(['modules/b.js'])],
        ['DYN_BAD', new Set(['modules/b.js'])],
    ]);
    const ftEntries = [
        { key: 'OK_FACT', body: "onScreen: 'fact', factTypes: ['KU_LIAN']" },
        { key: 'BAD_KEY', body: "onScreen: 'fact', factTypes: ['GHOST_KEY']" },
        { key: 'BAD_SPEC', body: "onScreen: 'fact', factTypes: ['NO_SPEC_KEY']" },
        { key: 'BAD_MODULE', body: "onScreen: 'fact', factTypes: ['SKILL_ANNOUNCE']" },
        { key: 'NO_FACT', body: "onScreen: 'fact', factTypes: []" },
        { key: 'DYN_OK', body: "onScreen: 'logOnly', factTypes: ['XUAN_MING_DOT']" },
        { key: 'DYN_BAD', body: "onScreen: 'logOnly', factTypes: ['KU_LIAN']" },
        { key: 'NO_DECL', body: "onScreen: 'none'" },
    ];
    const ftContent = new Map([['DYN_OK', new Map([['XUAN_MING_DOT', '周芷若.dotTick']])]]);
    const ftScanned = new Map([['OK_FACT', { keys: new Map([['KU_LIAN', [5]], ['SKILL_ANNOUNCE', [6]]]) }]]);
    const r8 = checkFactTypes(ftEntries, {
        factKeys: fKeys, factSpecs: fSpecs,
        filesOf: k => fFiles.get(k) || new Set(),
        textOf: rel => fTexts.get(rel) || '',
        contentFacts: ftContent, scanned: ftScanned
    });
    const ftHit = k => r8.problems.some(p => p.key === k);
    assert('factTypes·声明齐全且模块有→绿', !ftHit('OK_FACT'), JSON.stringify(r8.problems.filter(p => p.key === 'OK_FACT')));
    assert('factTypes·假键名（不在 FACT_TYPES）→红', ftHit('BAD_KEY'), JSON.stringify(r8.problems.filter(p => p.key === 'BAD_KEY')));
    assert('factTypes·键存在但 FACT_SPECS 未登记→红', ftHit('BAD_SPEC'), JSON.stringify(r8.problems.filter(p => p.key === 'BAD_SPEC')));
    assert('factTypes·模块里查不到该 fact→红', ftHit('BAD_MODULE'), JSON.stringify(r8.problems.filter(p => p.key === 'BAD_MODULE')));
    assert('factTypes·onScreen=fact 却空数组→红', ftHit('NO_FACT'), JSON.stringify(r8.problems.filter(p => p.key === 'NO_FACT')));
    assert('factTypes·field 缺失→红', ftHit('NO_DECL'), JSON.stringify(r8.problems.filter(p => p.key === 'NO_DECL')));
    assert('factTypes·动态 factKey 按 content 补齐→绿', !ftHit('DYN_OK'), JSON.stringify(r8.problems.filter(p => p.key === 'DYN_OK')));
    assert('factTypes·动态读也不能瞎写（content 没声明）→红', ftHit('DYN_BAD'), JSON.stringify(r8.problems.filter(p => p.key === 'DYN_BAD')));
    assert('factTypes·坏样本总数=6', r8.problems.length === 6, `实际 ${r8.problems.length}：` + r8.problems.map(p => p.key).join('、'));
    assert('factTypes·模块有 fact 但未声明只出提示、不判红',
        r8.hints.length === 1 && r8.hints[0].key === 'OK_FACT' && r8.hints[0].facts.includes('SKILL_ANNOUNCE') && !ftHit('OK_FACT'),
        JSON.stringify(r8.hints));
    const hookSrcText = [
        'install({ decl }) {',
        "    registerSettlementHook({ when: SIGNAL_TYPES.ON_ROUND_START, priority: 22, handler: () => {} });",
        "    registerSettlementHook({ when: SIGNAL_TYPES.ON_ROUND_START, priority: 22, handler: () => {} });",
        "    registerSettlementHook({ when: 'afterDamageApplied', priority: L.AFTER_DAMAGE_APPLIED.REBOUND, handler: () => {} });",
        '    eventBus.on(SIGNAL_TYPES.ON_UNIT_ACTED, 55, (data) => {});',
        "    registerSettlementHook({ when: SIGNAL_TYPES.BEFORE_DAMAGE_CALC, priority: L.BEFORE_DAMAGE_CALC.QISHANG + 1, handler: () => {} });",
        '    // registerSettlementHook({ when: SIGNAL_TYPES.ON_DODGE, priority: 1 });   注释不算注册',
        '}',
    ].join('\n');
    const hookEnv2 = {
        signalPairs: new Map([
            ['ON_ROUND_START', 'onRoundStart'], ['AFTER_DAMAGE_APPLIED', 'afterDamageApplied'],
            ['ON_UNIT_ACTED', 'onUnitActed'], ['BEFORE_DAMAGE_CALC', 'beforeDamageCalc'], ['ON_DODGE', 'onDodge'],
        ]),
        layerConsts: new Map([['AFTER_DAMAGE_APPLIED.REBOUND', 35], ['BEFORE_DAMAGE_CALC.QISHANG', 20]]),
    };
    const hookList = parseHookRegistrations(hookSrcText, hookEnv2);
    assert('hook·抽取 5 条（eventBus.on 位置参数 / 字面量 when / 层表常量+偏移 / 注释不算）',
        hookList.length === 5 && hookList[2].when === 'afterDamageApplied' && hookList[2].priority === 35
        && hookList[3].priority === 21 && hookList[4].priority === 55 && hookList.every(h => !h.unresolved),
        JSON.stringify(hookList));
    const subSrc = "subscribeSignal(eventBus, SIGNAL_TYPES.ON_ROUND_START, 40, (data) => {});\n"
        + '    // subscribeSignal(eventBus, SIGNAL_TYPES.ON_DODGE, 1, () => {});\n';
    const subList = parseHookRegistrations(subSrc, hookEnv2);
    assert('hook·#480 subscribeSignal 统一订阅入口识别且注释不算',
        subList.length === 1 && subList[0].when === 'onRoundStart' && subList[0].priority === 40 && !subList[0].unresolved,
        JSON.stringify(subList));
    const inlineSrc = [{
        rel: 'modules/x.js',
        text: [
            'registerMechanicHandler(MECHANIC_TYPES.DOT_TICK, {',
            '    install() { registerSettlementHook({ when: SIGNAL_TYPES.ON_ROUND_START, priority: 10, handler: () => {} }); }',
            '});',
        ].join('\n')
    }];
    const inlineRegs = parseRegistrations(inlineSrc);
    assert('hook·内联对象注册（无 handler 名）也能定位 handler 体',
        inlineRegs.has('DOT_TICK') && inlineRegs.get('DOT_TICK').length === 1, JSON.stringify([...inlineRegs.keys()]));
    const okTrig = "['onRoundStart', 'onRoundStart', 'afterDamageApplied', 'onUnitActed', 'beforeDamageCalc']";
    const okPri = '[22, 22, 35, 55, 21]';
    const hookEntries = [
        { key: 'H_OK', body: `trigger: ${okTrig}, priority: ${okPri}` },
        { key: 'H_FEWER', body: "trigger: 'onRoundStart', priority: 22" },
        { key: 'H_WRONG_SIGNAL', body: "trigger: ['onRoundStart', 'onRoundStart', 'afterMiss', 'onUnitActed', 'beforeDamageCalc'], priority: [22, 22, 35, 55, 21]" },
        { key: 'H_EXTRA_ARCHIVE', body: "trigger: ['onRoundStart', 'onRoundStart', 'afterDamageApplied', 'onUnitActed', 'beforeDamageCalc', 'onDodge'], priority: [22, 22, 35, 55, 21, 1]" },
        { key: 'H_ALWAYS_BAD', body: "trigger: 'always', priority: 'na'" },
        { key: 'H_ALWAYS_OK', body: "trigger: 'always', priority: 'na'" },
    ];
    const hookByKey = new Map([
        ['H_OK', hookList], ['H_FEWER', hookList], ['H_WRONG_SIGNAL', hookList],
        ['H_EXTRA_ARCHIVE', hookList], ['H_ALWAYS_BAD', hookList], ['H_ALWAYS_OK', []],
        ['H_UNRESOLVED', [{ when: 'onRoundStart', priority: null, raw: 'SIGNAL_TYPES.X / someVar', unresolved: true, rel: 'modules/x.js' }]],
    ]);
    hookEntries.push({ key: 'H_UNRESOLVED', body: "trigger: 'onRoundStart', priority: 22" });
    const rH = checkHookMultiset(hookEntries, k => hookByKey.get(k) || [], () => 0);
    const hHit = k => rH.problems.some(p => p.key === k);
    assert('hook·完全对上→绿（含重复值 22,22）', !hHit('H_OK'), JSON.stringify(rH.problems.filter(p => p.key === 'H_OK')));
    assert('hook·档案少 hook→红（代码多 4 条）',
        hHit('H_FEWER') && rH.problems.find(p => p.key === 'H_FEWER').onlyCode.length === 4,
        JSON.stringify(rH.problems.find(p => p.key === 'H_FEWER')));
    assert('hook·档案信号写错→红（afterMiss|35 无对应代码）',
        hHit('H_WRONG_SIGNAL') && rH.problems.find(p => p.key === 'H_WRONG_SIGNAL').onlyArchive.includes('afterMiss|35'),
        JSON.stringify(rH.problems.find(p => p.key === 'H_WRONG_SIGNAL')));
    assert('hook·档案多一个代码没有的→红',
        hHit('H_EXTRA_ARCHIVE') && rH.problems.find(p => p.key === 'H_EXTRA_ARCHIVE').onlyArchive.includes('onDodge|1'),
        JSON.stringify(rH.problems.find(p => p.key === 'H_EXTRA_ARCHIVE')));
    assert('hook·档案 always 但代码有钩子→红', hHit('H_ALWAYS_BAD'), JSON.stringify(rH.problems.filter(p => p.key === 'H_ALWAYS_BAD')));
    assert('hook·档案 always 且代码零钩子→绿', !hHit('H_ALWAYS_OK'), JSON.stringify(rH.problems.filter(p => p.key === 'H_ALWAYS_OK')));
    assert('hook·还原不出（变量 priority）→红且标无法核对',
        hHit('H_UNRESOLVED') && rH.problems.find(p => p.key === 'H_UNRESOLVED').unresolved.length === 1,
        JSON.stringify(rH.problems.find(p => p.key === 'H_UNRESOLVED')));
    assert('hook·坏样本总数=5', rH.problems.length === 5, `实际 ${rH.problems.length}：` + rH.problems.map(p => p.key).join('、'));
    const metaDrivenSrc = [
        'install() {',
        '    const meta = MECHANIC_META[MECHANIC_TYPES.DOT_TICK];',
        '    registerSettlementHook({ when: SIGNAL_TYPES[meta.signalKeys[0]], priority: meta.priority, handler: () => {} });',
        '    registerSettlementHook({ when: SIGNAL_TYPES[MECHANIC_META[MECHANIC_TYPES.MULTI].signalKeys[1]], priority: MECHANIC_META[MECHANIC_TYPES.MULTI].priority[1], handler: () => {} });',
        '    registerSettlementHook({ when: SIGNAL_TYPES[MECHANIC_META[MECHANIC_TYPES.GHOST].signalKeys[0]], priority: MECHANIC_META[MECHANIC_TYPES.GHOST].priority, handler: () => {} });',
        '}',
    ].join('\n');
    const mdHooks = parseHookRegistrations(metaDrivenSrc, {
        signalPairs: hookEnv2.signalPairs, layerConsts: hookEnv2.layerConsts,
        metaByKey: new Map([
            ['DOT_TICK', { signalKeys: ['ON_ROUND_START'], priority: 10 }],
            ['MULTI', { signalKeys: ['ON_DODGE', 'AFTER_DAMAGE_APPLIED'], priority: [1, 35] }],
        ])
    });
    assert('hook·档案驱动写法能还原 (when, priority)',
        mdHooks.length === 3 && mdHooks[0].when === 'onRoundStart' && mdHooks[0].priority === 10
        && mdHooks[1].when === 'afterDamageApplied' && mdHooks[1].priority === 35
        && !mdHooks[0].unresolved && !mdHooks[1].unresolved,
        JSON.stringify(mdHooks));
    assert('hook·档案驱动写法查不到机制→还原不出（不猜）', mdHooks[2].unresolved, JSON.stringify(mdHooks[2]));
    const angDef = { ATTACK: 'attack', HIT: 'hit', SHIELD: 'shield' };
    const angSig = { ATTACK: ['BEFORE_ATTACK'], HIT: ['AFTER_DAMAGE_APPLIED'], SHIELD: ['BEFORE_DAMAGE_APPLY'] };
    const angSigDef = { BEFORE_ATTACK: 'beforeAttack', AFTER_DAMAGE_APPLIED: 'afterDamageApplied', BEFORE_DAMAGE_APPLY: 'beforeDamageApply' };
    const angEntries = [
        { key: 'ANG_OK', body: "label: '对', trigger: 'afterDamageApplied', angles: [ANGLE_TYPES.HIT]," },
        { key: 'ANG_BAD', body: "label: '错', trigger: 'afterDamageApplied', angles: [ANGLE_TYPES.HIT, ANGLE_TYPES.SHIELD]," },
        { key: 'ANG_EMPTY', body: "label: '空', trigger: 'afterDamageApplied', angles: []," },
        { key: 'ANG_PEND', body: "label: '核', trigger: 'afterDamageApplied', angles: [ANGLE_TYPES.SHIELD], anglePending: 'shield 缺信号'," },
        { key: 'ANG_ALWAYS_OK', body: "label: '常驻', trigger: 'always', angles: [ANGLE_TYPES.SHIELD]," },
        { key: 'ANG_NONE', body: "label: '缺', trigger: 'afterDamageApplied'," },
        { key: 'ANG_JSON', body: "label: '值写法', trigger: 'afterDamageApplied', angles: ['hit']" }
    ];
    const rAng = checkAngles(angEntries, angDef, angSig, angSigDef);
    const angHit = k => rAng.problems.some(p => p.key === k);
    assert('angles·有信号支撑→绿', !angHit('ANG_OK'), JSON.stringify(rAng.problems.filter(p => p.key === 'ANG_OK')));
    assert('angles·声明无信号支撑的角度→红（常驻负样本）', angHit('ANG_BAD'), JSON.stringify(rAng.problems.filter(p => p.key === 'ANG_BAD')));
    assert('angles·空数组→红', angHit('ANG_EMPTY'), JSON.stringify(rAng.problems.filter(p => p.key === 'ANG_EMPTY')));
    assert('angles·缺 angles 字段→红', angHit('ANG_NONE'), JSON.stringify(rAng.problems.filter(p => p.key === 'ANG_NONE')));
    assert('angles·anglePending 跳过对齐且单列不判红', !angHit('ANG_PEND') && rAng.pending.some(p => p.key === 'ANG_PEND'), JSON.stringify(rAng.pending));
    assert('angles·always 无钩子跳过对齐', !angHit('ANG_ALWAYS_OK'), JSON.stringify(rAng.problems.filter(p => p.key === 'ANG_ALWAYS_OK')));
    assert('angles·坏样本总数=3', rAng.problems.length === 3, `实际 ${rAng.problems.length}：` + rAng.problems.map(p => p.key).join('、'));
    assert('angles·JSON 外置值写法（值 hit）归一化→绿', !angHit('ANG_JSON'), JSON.stringify(rAng.problems.filter(p => p.key === 'ANG_JSON')));
    const allowN = RAW_PRIORITY_ALLOW.size;
    console.log(allowN === 0
        ? '[提示] 裸优先级白名单已清空（无待收编裸数字）'
        : `[提示] 还有裸数字未收编：RAW_PRIORITY_ALLOW 仍登记 ${allowN} 条（新裸数字应先收编进 infra/101 层表，不许加白名单）`);
    for (const r of rows) console.log(`${r.ok ? '[绿]' : '[红]'} ${r.name}｜${r.detail}`);
    const bad = rows.filter(r => !r.ok).length;
    console.log(bad === 0
        ? `[绿] --selfcheck 全过 ${rows.length}/${rows.length}（覆盖判定 + 基线豁免 + 注释不算数 + 字段枚举三栏 + 数组等长 + always 对偶 + damageType↔响应表 + consumeAction↔209 policy + factTypes 三条门禁 + hook 多重集（重复值/信号写错/少一条/多一条/always 有钩子/还原不出）+ angles（有支撑绿/无支撑红/空数组红/缺字段红/待核豁免/always 跳过），正负均有牙）`
        : `[红] --selfcheck 失败 ${bad}/${rows.length}`);
    return bad === 0;
}
function readBaseline() {
    if (!fs.existsSync(BASELINE_FILE)) return [];
    const raw = fs.readFileSync(BASELINE_FILE, 'utf8').trim();
    if (!raw) return [];
    const obj = JSON.parse(raw);
    return Object.keys(obj);
}
function synthesizeMetaDeclFromJson(root, enumsSrc) {
    const metaFile = path.join(root, 'content', '005-mechanic-meta.json');
    if (!fs.existsSync(metaFile)) return null;
    let raw;
    try { raw = JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch (e) { return null; }
    const meta = raw && raw.meta;
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
    const typeBody = extractObjectBody(enumsSrc, DECL_TYPES);
    const valueToKey = new Map();
    if (typeBody !== null) {
        for (const m of stripLineComment(typeBody).matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:\s*'([A-Za-z0-9_]+)'/gm)) valueToKey.set(m[2], m[1]);
    }
    const upper = (k) => String(k).replace(/([a-z0-9])([A-Z])/g, '$1_$2').toUpperCase();
    const jsLit = (v) => {
        if (Array.isArray(v)) return '[' + v.map(jsLit).join(', ') + ']';
        if (v && typeof v === 'object') return '{ ' + Object.keys(v).map(k => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)) + ': ' + jsLit(v[k])).join(', ') + ' }';
        if (typeof v === 'string') return "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
        return String(v);
    };
    const rows = Object.keys(meta).map(k => `    [MECHANIC_TYPES.${valueToKey.get(k) || upper(k)}]: ${jsLit(meta[k])},`);
    return '\nexport const MECHANIC_META = Object.freeze({\n' + rows.join('\n') + '\n});\n';
}
function synthesizeCapabilityDeclFromJson(root) {
    const metaFile = path.join(root, 'content', '005-mechanic-meta.json');
    if (!fs.existsSync(metaFile)) return '';
    let raw;
    try { raw = JSON.parse(fs.readFileSync(metaFile, 'utf8')); } catch (e) { return ''; }
    const meta = raw && raw.meta;
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return '';
    const jsLit = (v) => {
        if (Array.isArray(v)) return '[' + v.map(jsLit).join(', ') + ']';
        if (v && typeof v === 'object') return '{ ' + Object.keys(v).map(k => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k)) + ': ' + jsLit(v[k])).join(', ') + ' }';
        if (typeof v === 'string') return "'" + v.replace(/\\/g, '\\\\').replace(/'/g, "\\'") + "'";
        return String(v);
    };
    const rows = Object.keys(meta).filter(k => k.includes('.')).map(k => `    ['${k}']: ${jsLit(meta[k])},`);
    if (rows.length === 0) return '';
    return '\nexport const ABILITY_CAPABILITIES = Object.freeze({\n' + rows.join('\n') + '\n});\n';
}
function main() {
    if (process.argv.includes('--selfcheck')) return selfCheck() ? 0 : 1;
    if (!fs.existsSync(ENUM_FILE)) {
        console.log(`[前提失效] 找不到 ${path.relative(ROOT, ENUM_FILE)}`);
        return 2;
    }
    const enumArg = process.argv.find(a => a.startsWith('--enum='));
    const enumFile = enumArg ? path.resolve(enumArg.slice('--enum='.length)) : ENUM_FILE;
    let src = enumArg ? fs.readFileSync(enumFile, 'utf8') : readEnumsSource(ROOT);   // 枚举已按层拆 114/115/116，默认走拼接读取还原一份全文
    if (!enumArg && parseMetaKeys(src) === null) {
        const synth = synthesizeMetaDeclFromJson(ROOT, src);
        if (synth) src += synth;
    }
    const typeKeys = parseTypeKeys(src);
    const metaKeys = parseMetaKeys(src);
    if (typeKeys === null) {
        console.log('[前提失效] infra/106 里找不到 MECHANIC_TYPES 声明');
        return 2;
    }
    if (metaKeys === null) {
        console.log('[前提失效] infra/106 里找不到 MECHANIC_META 声明');
        return 2;
    }
    if (!fs.existsSync(LAYER_FILE)) {
        console.log(`[前提失效] 找不到 ${path.relative(ROOT, LAYER_FILE)}（priority 要对照 EXECUTION_LAYER）`);
        return 2;
    }
    const layerSrc = fs.readFileSync(LAYER_FILE, 'utf8');
    const signals = parseEnumValues(src, DECL_SIGNALS);
    const damage = parseEnumValues(src, DECL_DAMAGE);
    const layers = parseLayerValues(layerSrc);
    if (signals === null || damage === null) {
        console.log('[前提失效] infra/106 里找不到 SIGNAL_TYPES / DAMAGE_TYPES 声明');
        return 2;
    }
    if (layers === null) {
        console.log('[前提失效] infra/101 里找不到 EXECUTION_LAYER 声明');
        return 2;
    }
    const baseline = readBaseline();
    const r = checkCoverage(typeKeys, metaKeys, baseline);
    if (process.argv.includes('--update-baseline')) {
        if (baseline.length > 0 && r.newMissing.length > 0) {
            console.log(`[拒绝] 基线只降不抬：当前有 ${r.newMissing.length} 个新增缺档未进基线，先补档再收缩`);
            console.log('        ' + r.newMissing.join('、'));
            return 1;
        }
        const next = {};
        for (const k of r.missing.slice().sort()) next[k] = true;
        fs.writeFileSync(BASELINE_FILE, JSON.stringify(next, null, 2) + '\n', 'utf8');
        console.log(`[基线已收缩] 冻结 ${r.missing.length} 条缺档 → ${path.relative(ROOT, BASELINE_FILE)}`);
        return 0;
    }
    if (r.stale.length > 0) {
        console.log(`[提示] 基线里有 ${r.stale.length} 条已补档、可收缩：${r.stale.join('、')}（--update-baseline）`);
    }
    if (r.newMissing.length > 0) {
        console.log(`❌ MECHANIC_META 缺档 ${r.newMissing.length} 条（新增类型必须在 infra/106 补档案）：`);
        for (const k of r.newMissing) console.log(`   - MECHANIC_TYPES.${k}`);
        console.log(`RESULT=FAIL 已建档 ${r.covered.length} / 类型总数 ${r.total} / 基线豁免 ${r.exempted.length} / 新增缺档 ${r.newMissing.length}`);
        return 1;
    }
    const entries = parseMetaEntries(src) || [];
    const fieldProblems = checkMetaFields(entries, { signals, layers, damage, rawAllow: RAW_PRIORITY_ALLOW });
    if (fieldProblems.length > 0) {
        console.log(`❌ MECHANIC_META 字段非法 ${fieldProblems.length} 处（trigger/priority/damageType 必须引用真枚举）：`);
        for (const p of fieldProblems) console.log(`   - MECHANIC_TYPES.${p.key} · ${p.field}：${p.reason}`);
        console.log(`RESULT=FAIL 已建档 ${r.covered.length} / 类型总数 ${r.total} / 基线豁免 ${r.exempted.length} / 字段非法 ${fieldProblems.length}`);
        return 1;
    }
    console.log(`✅ MECHANIC_META 覆盖守门通过：已建档 ${r.covered.length} / 类型总数 ${r.total} / 基线豁免 ${r.exempted.length}`);
    console.log(`✅ 字段枚举守门通过：${entries.length} 条档案的 trigger/priority/damageType 全部命中 SIGNAL_TYPES / EXECUTION_LAYER / DAMAGE_TYPES（'always' 与 'na' 按契约放行）`);
    const signalPairs = parseEnumPairs(src, DECL_SIGNALS);
    if (signalPairs === null) {
        console.log('[前提失效] infra/106 里找不到 SIGNAL_TYPES 声明（signalKeys 要对照键名）');
        return 2;
    }
    const skProblems = checkSignalKeys(entries, signalPairs);
    if (skProblems.length > 0) {
        console.log(`❌ signalKeys 与 trigger 对不上 ${skProblems.length} 处（signalKeys 必须是与 trigger 等长的 SIGNAL_TYPES 键名，且逐项换算等于 trigger）：`);
        for (const p of skProblems) console.log(`   - MECHANIC_TYPES.${p.key} · ${p.field}：${p.reason}`);
        console.log(`RESULT=FAIL 已建档 ${r.covered.length} / 类型总数 ${r.total} / signalKeys 不一致 ${skProblems.length}`);
        return 1;
    }
    console.log(`✅ signalKeys 守门通过：${entries.length} 条档案的 signalKeys 与 trigger 逐项一一对应（SIGNAL_TYPES 键名 → 值 = trigger[i]）`);
    if (RAW_PRIORITY_ALLOW.size > 0) {
        console.log(`[提示] 还有裸数字未收编：白名单仍有 ${RAW_PRIORITY_ALLOW.size} 条（正确做法是加 infra/101 层表常量，不是加白名单）`);
        for (const [v, why] of RAW_PRIORITY_ALLOW) console.log(`   • ${v} ← ${why}`);
    }
    const damagePairs = parseEnumPairs(src, DECL_DAMAGE);
    const responseTypes = damagePairs === null ? null : parseResponseTypes(src, damagePairs);
    if (responseTypes === null) {
        console.log('[前提失效] infra/106 里找不到 DAMAGE_RESPONSE_TABLE 声明（damageType 要对照伤害响应开关表）');
        return 2;
    }
    const dmgProblems = checkDamageResponse(entries, responseTypes);
    if (dmgProblems.length > 0) {
        console.log(`❌ damageType 在 DAMAGE_RESPONSE_TABLE 里查不到 ${dmgProblems.length} 处（引擎对这类伤害无口径，先补响应表再定档）：`);
        for (const p of dmgProblems) console.log(`   - MECHANIC_TYPES.${p.key} · damageType='${p.damageType}'（响应表已登记：${[...responseTypes].join('、')}）`);
        console.log(`RESULT=FAIL 已建档 ${r.covered.length} / 类型总数 ${r.total} / damageType 未进响应表 ${dmgProblems.length}`);
        return 1;
    }
    console.log(`✅ damageType 守门通过：${entries.filter(e => parseField(e.body, 'damageType') !== 'na').length} 条造成伤害的机制，damageType 全部在 DAMAGE_RESPONSE_TABLE 有对应条目（响应表 ${responseTypes.size} 档：${[...responseTypes].join('、')}）`);
    for (const f of [ATTACK_FILE, FACT_FILE]) {
        if (!fs.existsSync(f)) {
            console.log(`[前提失效] 找不到 ${path.relative(ROOT, f)}（consumeAction/onScreen 要对照真消费方）`);
            return 2;
        }
    }
    if (!fs.existsSync(MODULES_DIR) || !fs.existsSync(CONTENT_FILE)) {
        console.log('[前提失效] 找不到 modules/ 或 content/001-game-data.json（factType 取证来源）');
        return 2;
    }
    const policyTable = parsePassivePolicy(fs.readFileSync(ATTACK_FILE, 'utf8'));
    const factSpecs = parseFactSpecKeys(fs.readFileSync(FACT_FILE, 'utf8'));
    if (policyTable === null) {
        console.log('[前提失效] core/234（原 core/209）里找不到 PASSIVE_ATTACK_POLICY 声明');
        return 2;
    }
    if (factSpecs === null) {
        console.log('[前提失效] infra/107 里找不到 FACT_SPECS 声明');
        return 2;
    }
    const moduleSources = fs.readdirSync(MODULES_DIR)
        .filter(f => f.endsWith('.js'))
        .map(f => ({ rel: 'modules/' + f, text: fs.readFileSync(path.join(MODULES_DIR, f), 'utf8') }));
    const regs = parseRegistrations(moduleSources);
    const factUses = new Map();
    for (const [key, list] of regs) {
        const merged = new Map();
        const dynamic = [];
        let srcRel = '';
        for (const one of list) {
            const s = scanFactUses(one.text, [one.open], collectFuncBodies(one.text));
            for (const [k, lines] of s.keys) {
                if (!merged.has(k)) merged.set(k, []);
                merged.get(k).push(...lines.map(l => `${one.rel}:${l}`));
            }
            dynamic.push(...s.dynamic.map(l => `${one.rel}:${l}`));
            if (!srcRel) srcRel = one.rel;
        }
        factUses.set(key, { keys: merged, dynamic, src: srcRel });
    }
    const typePairs = parseTypePairs(src) || new Map();
    let contentJson = {};
    try {
        contentJson = JSON.parse(fs.readFileSync(CONTENT_FILE, 'utf8'));
    } catch (err) {
        console.log(`[前提失效] content/001-game-data.json 解析失败：${err.message}`);
        return 2;
    }
    const contentFacts = parseContentFactKeys(contentJson, typePairs);
    const labelOf = new Map(entries.map(e => [e.key, parseField(e.body, 'label')]));
    const sig = v => Array.isArray(v) ? v.join('/') : String(v);
    const c3 = checkConsumeAction(entries, policyTable, MECHANIC_209_REASON);
    console.log(`[核对清单] consumeAction ↔ core/209 PASSIVE_ATTACK_POLICY：${c3.rows.length} 条机制真挂了被动出手`);
    for (const row of c3.rows) {
        console.log(`   · ${row.key}（${labelOf.get(row.key)}）｜trigger=${sig(row.signal)}｜209:${row.reason}（${row.policy}，core/209:${row.line}）｜档案 consumeAction=${row.consume}`);
    }
    if (c3.stale.length > 0) {
        console.log(`[提示] MECHANIC_209_REASON 有 ${c3.stale.length} 条映射已无对应档案（陈旧，请同步）：${c3.stale.join('、')}`);
    }
    if (c3.problems.length > 0) {
        console.log(`❌ consumeAction 与 core/209 被动出手口径冲突 ${c3.problems.length} 处（门禁只报不改，等人拍板）：`);
        for (const p of c3.problems) console.log(`   - MECHANIC_TYPES.${p.key}（${labelOf.get(p.key)}）· ${p.field}：${p.reason}`);
        console.log(`RESULT=FAIL 已建档 ${r.covered.length} / 类型总数 ${r.total} / consumeAction 冲突 ${c3.problems.length}`);
        return 1;
    }
    console.log(`✅ consumeAction 守门通过：${c3.rows.length} 条登记 209 被动出手的机制，policy 口径与 consumeAction='no' 无冲突`);
    const factKeys = parseFactTypeKeys(src);
    if (factKeys === null) {
        console.log('[前提失效] infra/106 里找不到 FACT_TYPES 声明（factTypes 要对照键名字典）');
        return 2;
    }
    const textByRel = new Map(moduleSources.map(s => [s.rel, s.text]));
    const filesOf = key => {
        const out = new Set();
        for (const one of regs.get(key) || []) {
            out.add(one.rel);
            if (!one.handler) continue;
            const re = new RegExp('(?:export\\s+)?const\\s+' + one.handler + '\\s*=\\s*\\{');
            for (const s of moduleSources) if (re.test(s.text)) out.add(s.rel);
        }
        return out;
    };
    const c4 = checkFactTypes(entries, {
        factKeys, factSpecs, filesOf,
        textOf: rel => textByRel.get(rel) || '',
        contentFacts, scanned: factUses
    });
    console.log(`[核对清单] factTypes 显式映射：${entries.length} 条档案逐条核对（键名 → FACT_TYPES / FACT_SPECS / 模块字面量）`);
    for (const row of c4.rows) {
        const list = row.declared.length > 0 ? row.declared.join('、') : '（空数组：不发 fact）';
        console.log(`   · ${row.key}（${labelOf.get(row.key)}）｜onScreen=${row.screen}｜factTypes ${row.declared.length} 种：${list}${row.dyn ? '（含动态 factKey，按 content/001 补齐）' : ''}`);
    }
    for (const h of c4.hints) {
        console.log(`   [仅提示] ${h.key}（${labelOf.get(h.key)}）：模块里有 fact 但档案未声明：${h.facts.join('、')}（可能漏声明；仅提示，不判红绿）`);
    }
    if (c4.problems.length > 0) {
        console.log(`❌ factTypes 与 FACT_TYPES / FACT_SPECS / 模块字面量冲突 ${c4.problems.length} 处（门禁只报不改，等人拍板）：`);
        for (const p of c4.problems) console.log(`   - MECHANIC_TYPES.${p.key}（${labelOf.get(p.key)}）· ${p.field}：${p.reason}`);
        console.log(`RESULT=FAIL 已建档 ${r.covered.length} / 类型总数 ${r.total} / factTypes 冲突 ${c4.problems.length}`);
        return 1;
    }
    const emptyFactRows = c4.rows.filter(x => x.declared.length === 0);
    console.log(`✅ factTypes 守门通过：${entries.length} 条档案全部显式声明（其中 ${emptyFactRows.length} 条为空数组=不发 fact：${emptyFactRows.map(x => x.key).join('、') || '无'}）`);
    console.log(`✅ factTypes 双向核对通过：声明的键名均在 FACT_TYPES + FACT_SPECS 登记，且在该机制模块文件里真实出现；onScreen='fact' 的机制无一条空数组`);
    const layerConsts = parseLayerConsts(layerSrc);
    if (layerConsts === null) {
        console.log('[前提失效] 取不到 EXECUTION_LAYER 常量表（hook 还原成数字需要）');
        return 2;
    }
    const metaByKey = new Map(entries.map(e => [e.key, {
        signalKeys: parseField(e.body, 'signalKeys'),
        priority: parseField(e.body, 'priority')
    }]));
    const hookEnv = { signalPairs, layerConsts, metaByKey };
    const HOOK_CALL_RE = /registerSettlementHook\s*\(|eventBus\.on\s*\(|subscribeSignal\s*\(/g;
    const hooksOf = key => {
        const out = [];
        for (const one of regs.get(key) || []) {
            const body = sliceBraces(one.text, one.open) || '';
            const env = { ...hookEnv, aliases: collectMetaAliases(one.text) };
            for (const h of parseHookRegistrations(body, env)) out.push({ ...h, rel: one.rel });
        }
        for (const one of moduleSources) {
            const env = { ...hookEnv, aliases: collectMetaAliases(one.text) };
            for (const h of (parseAbilityStyleHooks(one.text, env).get(key) || [])) out.push({ ...h, rel: one.rel });
        }
        return out;
    };
    const outsideOf = key => {
        let out = 0;
        for (const rel of filesOf(key)) {
            const text = stripLineComment(textByRel.get(rel) || '');
            const total = [...text.matchAll(HOOK_CALL_RE)].length;
            let inBody = 0;
            for (const [otherKey, list] of regs) {
                void otherKey;
                for (const one of list) {
                    if (one.rel !== rel) continue;
                    inBody += parseHookRegistrations(sliceBraces(one.text, one.open) || '', hookEnv).length;
                }
            }
            out += Math.max(0, total - inBody);
        }
        return out;
    };
    const c5 = checkHookMultiset(entries, hooksOf, outsideOf);
    console.log(`[核对清单] trigger/priority ↔ 模块真实注册（when,priority）多重集：${entries.length} 条档案逐条比对（重复算重复、顺序不计）`);
    for (const row of c5.rows) {
        const a = row.archive.length ? row.archive.join(' , ') : '（无钩子）';
        const c = row.code.length ? row.code.join(' , ') : '（无钩子）';
        console.log(`   · ${row.key}（${labelOf.get(row.key)}）｜档案 ${row.archive.length} 条：${a}｜代码 ${row.code.length} 条：${c}｜${row.match ? '一致' : '不一致'}`);
    }
    if (c5.problems.length > 0) {
        console.log(`❌ 档案 trigger/priority 与模块真实注册的 hook 多重集不一致 ${c5.problems.length} 处（门禁只报不改，等人拍板）：`);
        for (const p of c5.problems) {
            const seg = [];
            seg.push(`档案有 ${p.archive.length} 条 / 代码有 ${p.code.length} 条`);
            if (p.onlyArchive.length) seg.push(`档案多出：${p.onlyArchive.join('、')}`);
            if (p.onlyCode.length) seg.push(`代码多出：${p.onlyCode.join('、')}`);
            if (p.unresolved.length) seg.push(`还原不出（无法核对）：${p.unresolved.join('、')}`);
            if (p.outside > 0) seg.push(`该机制模块 handler 体外另有 ${p.outside} 处注册（可能写在 helper 里）`);
            console.log(`   - MECHANIC_TYPES.${p.key}（${labelOf.get(p.key)}）：${seg.join('｜')}`);
        }
        console.log(`RESULT=FAIL 已建档 ${r.covered.length} / 类型总数 ${r.total} / hook 多重集不一致 ${c5.problems.length}`);
        return 1;
    }
    console.log(`✅ hook 多重集守门通过：${entries.length} 条档案的 trigger/priority 与模块真实注册的 (when, priority) 逐条对上`);
    const angleDef = parseEnumMap(src, DECL_ANGLES);
    const angleSignals = parseAngleSignals(src);
    const signalDef = parseEnumMap(src, DECL_SIGNALS);
    const c6 = checkAngles(entries, angleDef, angleSignals, signalDef);
    console.log(`[核对清单] angles ↔ 8 角度信号支撑（ANGLE_SIGNALS）：${entries.length} 条档案逐条比对`);
    for (const row of c6.rows) {
        const t = row.trigger.length ? row.trigger.join(' , ') : '（无钩子）';
        console.log(`   · ${row.key}（${row.label}）｜angles ${row.angles.length ? row.angles.join(', ') : '（空）'}｜trigger ${t}｜${row.note}`);
    }
    if (c6.pending.length > 0) {
        console.log(`[待核] ${c6.pending.length} 条：该角度在当前实现里没有独立信号承载，已跳过信号对齐（门禁不判红，等实现补齐后去掉 anglePending）`);
        for (const p of c6.pending) console.log(`   - MECHANIC_TYPES.${p.key}（${p.label}）：${p.why}`);
    }
    if (c6.problems.length > 0) {
        console.log(`❌ angles 守门失败 ${c6.problems.length} 处（缺字段 / 空数组 / 非法角度 / 声明的角度没有 trigger 信号支撑）：`);
        for (const p of c6.problems) console.log(`   - MECHANIC_TYPES.${p.key}（${p.label}）：${p.why}`);
        console.log(`RESULT=FAIL 已建档 ${r.covered.length} / 类型总数 ${r.total} / angles 问题 ${c6.problems.length}`);
        return 1;
    }
    console.log(`✅ angles 守门通过：${entries.length} 条档案的 angles 均在 ANGLE_TYPES 内且非空，声明角度都能由 trigger 信号支撑（待核豁免 ${c6.pending.length} 条）`);
    const REQ_OK = new Set(['action', 'hit', 'damage', 'passive']);
    const reqProblems = [];
    const reqPending = [];
    for (const e of entries) {
        const raw = parseField(e.body, 'requires');
        if (raw === undefined) { reqProblems.push(`${e.key}：缺 requires`); continue; }
        const vals = Array.isArray(raw) ? raw : [raw];
        if (vals.length === 0) { reqProblems.push(`${e.key}：requires 为空数组`); continue; }
        if (vals.length === 1 && vals[0] === '待核') { reqPending.push(e.key); continue; }
        for (const v of vals) {
            if (typeof v !== 'string' || !REQ_OK.has(v)) reqProblems.push(`${e.key}：非法 requires 值 ${JSON.stringify(v)}`);
        }
    }
    if (reqProblems.length > 0) {
        console.log(`❌ requires 守门失败 ${reqProblems.length} 处（合法档位 action/hit/damage/passive，允许非空数组）：`);
        for (const p of reqProblems) console.log(`   - ${p}`);
        console.log('RESULT=FAIL requires');
        return 1;
    }
    console.log(`✅ requires 守门通过：${entries.length} 条档案均为 action/hit/damage/passive 单值或非空数组（待核 ${reqPending.length} 条${reqPending.length ? '：' + reqPending.join(', ') : ''}）`);
    const RING_OF = (sig) => (sig === 'AFTER_ATTACK' || sig === 'BEFORE_ATTACK') ? 'action'
        : sig === 'HIT_CONFIRMED' ? 'hit'
            : sig === 'AFTER_DAMAGE_APPLIED' ? 'damage' : 'passive';
    const sigMismatch = [];
    for (const e of entries) {
        const reqRaw = parseField(e.body, 'requires');
        if (reqRaw === undefined) continue;
        const reqs = Array.isArray(reqRaw) ? reqRaw : [reqRaw];
        const skRaw = parseField(e.body, 'signalKeys');
        const keys = skRaw === undefined ? [] : (Array.isArray(skRaw) ? skRaw : [skRaw]);
        const rings = new Set(keys.map(k => RING_OF(String(k))));
        for (const r of reqs) {
            if (r === '待核') continue;
            if (r === 'passive') {
                if (keys.length > 0 && !rings.has('passive')) {
                    sigMismatch.push(`${e.key}：requires=passive 但全部信号槽都在主链上（${keys.join(', ')}）`);
                }
                continue;
            }
            if (!rings.has(r)) {
                const want = r === 'action' ? 'AFTER_ATTACK/BEFORE_ATTACK' : r === 'hit' ? 'HIT_CONFIRMED' : 'AFTER_DAMAGE_APPLIED';
                sigMismatch.push(`${e.key}：requires=${r} 但没有挂在 ${want}（实际信号槽：${keys.join(', ') || '（空，install 期生效）'}）`);
            }
        }
    }
    if (sigMismatch.length > 0) {
        console.log(`❌ requires↔信号一致性失败 ${sigMismatch.length} 处（声明与挂载必须对上）：`);
        for (const p of sigMismatch) console.log(`   - ${p}`);
        console.log('RESULT=FAIL requires-signal-consistency');
        return 1;
    }
    console.log(`✅ requires↔信号一致性通过：${entries.length} 条档案的 requires 与挂载信号全部对得上`);
    const capRe = /\['([^']+\.[^']+)'\]:\s*\{([^}]*)\}/g;
    const capProblems = [];
    let capSkill = 0, capComp = 0, capPending = 0;
    let cm;
    let capSrc = readEnumsSource(ROOT);
    if (!enumArg && !/\[\s*'[^']+\.[^']+'\s*\]\s*:/.test(capSrc)) capSrc += synthesizeCapabilityDeclFromJson(ROOT);
    while ((cm = capRe.exec(capSrc))) {
        const key = cm[1];
        const body = cm[2];
        const kindM = body.match(/kind:\s*'([^']+)'/);
        const reqM = body.match(/requires:\s*'([^']+)'/);
        const kind = kindM ? kindM[1] : '';
        if (kind !== 'skill' && kind !== 'component') { capProblems.push(`${key}：缺 kind（应为 skill/component）`); continue; }
        if (kind === 'skill') capSkill++; else capComp++;
        const req = reqM ? reqM[1] : '';
        if (req === '待核') { capPending++; continue; }
        if (!REQ_OK.has(req)) capProblems.push(`${key}：requires 非法 ${JSON.stringify(req)}（kind=${kind}）`);
    }
    if (capProblems.length > 0) {
        console.log(`❌ 能力档案分区校验失败 ${capProblems.length} 处：`);
        for (const p of capProblems) console.log(`   - ${p}`);
        console.log('RESULT=FAIL capability-partition');
        return 1;
    }
    console.log(`✅ 能力档案分区通过：skill ${capSkill} 条（待核 ${capPending}）/ component ${capComp} 条；mechanic ${entries.length} 条`);
    const REL_OK = new Set(['self', 'ally', 'enemy']);
    const trProblems = [];
    const trPending = [];
    const relDist = { self: 0, ally: 0, enemy: 0, array: 0 };
    const checkRelValue = (key, raw, note) => {
        if (raw === undefined) { trProblems.push(`${key}：缺 targetRelation`); return; }
        if (raw === '待核') {
            if (!note) trProblems.push(`${key}：targetRelation='待核' 但缺 targetRelationNote`);
            else trPending.push(`${key}（${note}）`);
            return;
        }
        const vals = Array.isArray(raw) ? raw : [raw];
        if (vals.length === 0) { trProblems.push(`${key}：targetRelation 为空数组`); return; }
        const bad = vals.filter(v => !REL_OK.has(v));
        if (bad.length) { trProblems.push(`${key}：targetRelation 非法值 ${JSON.stringify(bad)}`); return; }
        if (Array.isArray(raw)) relDist.array++;
        else relDist[raw]++;
    };
    for (const e of entries) {
        const raw = parseField(e.body, 'targetRelation');
        checkRelValue('MECHANIC_TYPES.' + e.key, raw, parseField(e.body, 'targetRelationNote'));
    }
    const capRelByKey = new Map();
    const capReRel = /\['([^']+\.[^']+)'\]:\s*\{([^}]*)\}/g;
    let cmRel;
    while ((cmRel = capReRel.exec(capSrc))) {
        const key = cmRel[1], body = cmRel[2];
        const mScalar = body.match(/targetRelation:\s*'([^']+)'/);
        const mArr = body.match(/targetRelation:\s*\[([^\]]*)\]/);
        let raw;
        if (mArr) raw = mArr[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
        else if (mScalar) raw = mScalar[1];
        const noteM = body.match(/targetRelationNote:\s*'([^']*)'/);
        checkRelValue(key, raw, noteM ? noteM[1] : '');
        capRelByKey.set(key, raw);
    }
    const targetRuleChars = [];
    for (const [name, ch] of Object.entries(contentJson.characters || {})) {
        const mechs = Array.isArray(ch.mechanics) ? ch.mechanics : [];
        if (mechs.some(m => m && typeof m === 'object' && m.targetRule)) targetRuleChars.push(name);
    }
    for (const name of targetRuleChars) {
        const rels = [];
        for (const [k, v] of capRelByKey) if (k.startsWith(name + '.')) rels.push(...(Array.isArray(v) ? v : [v]));
        if (!rels.includes('enemy')) trProblems.push(`targetRule 角色 ${name}：能力档案 targetRelation 无 enemy（实际：${rels.join('/') || '无'}）`);
    }
    const CAMP_SELECT_STOCK = [];   // 2026-12-17：78 条存量已全改走 teamOf/teamOfDecl（core/203），基线清零
    const campStockCount = new Map();
    for (const s of CAMP_SELECT_STOCK) campStockCount.set(s, (campStockCount.get(s) || 0) + 1);
    const CAMP_SELECT_RE = /\.camp\s*===?\s*[^?;]+\?\s*[^;]*(?:allySide|enemySide|data\.A|data\.B|ctx\.A|ctx\.B|\bA\b|\bB\b)/;
    const campNew = [];
    for (const rel of ['core', 'modules', 'infra']) {
        const dir = path.join(ROOT, rel);
        if (!fs.existsSync(dir)) continue;
        for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js')).sort()) {
            const lines = fs.readFileSync(path.join(dir, f), 'utf8').split(/\r?\n/);
            lines.forEach((line, i) => {
                const code = stripLineComment(line).trim();
                if (!CAMP_SELECT_RE.test(code)) return;
                const sig = `${rel}/${f}|${code}`;
                const left = campStockCount.get(sig) || 0;
                if (left > 0) campStockCount.set(sig, left - 1);
                else campNew.push(`${rel}/${f}:${i + 1}  ${code}`);
            });
        }
    }
    if (trProblems.length > 0 || campNew.length > 0) {
        if (trProblems.length > 0) {
            console.log(`❌ targetRelation 守门失败 ${trProblems.length} 处：`);
            for (const p of trProblems) console.log(`   - ${p}`);
        }
        if (campNew.length > 0) {
            console.log(`❌ 新出现「拿阵营选边」写法 ${campNew.length} 处（禁止：改走 core/203 resolveTargetRelation）：`);
            for (const p of campNew) console.log(`   - ${p}`);
        }
        console.log(`RESULT=FAIL target-relation（问题 ${trProblems.length} / 新增选边 ${campNew.length}）`);
        return 1;
    }
    console.log(`✅ targetRelation 守门通过：mechanic ${entries.length} + capability ${capRelByKey.size} 条全覆盖（self ${relDist.self} / ally ${relDist.ally} / enemy ${relDist.enemy} / 数组 ${relDist.array} / 待核 ${trPending.length}）；targetRule 角色 ${targetRuleChars.length} 个均含 enemy；阵营选边存量 ${CAMP_SELECT_STOCK.length} 条、新增 0 条`);
    const capTagBody = (src.match(/CAPABILITY_TAGS\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/) || [])[1] || '';
    const capTagDef = new Set([...capTagBody.matchAll(/:\s*'([^']+)'/g)].map(x => x[1]));
    const tagProblems = [];
    const tagCount = new Map();
    const checkTags = (key, raw) => {
        if (raw === undefined) { tagProblems.push(`${key}：缺 tags`); return; }
        if (!Array.isArray(raw)) { tagProblems.push(`${key}：tags 必须是非空数组`); return; }
        if (raw.length === 0) { tagProblems.push(`${key}：tags 为空数组`); return; }
        const bad = raw.filter(v => !capTagDef.has(v));
        if (bad.length > 0) { tagProblems.push(`${key}：非法 tag ${JSON.stringify(bad)}（合法值见 CAPABILITY_TAGS）`); return; }
        for (const v of raw) tagCount.set(v, (tagCount.get(v) || 0) + 1);
    };
    for (const e of entries) checkTags('MECHANIC_TYPES.' + e.key, parseField(e.body, 'tags'));
    {
        const tagRe = /\['([^']+\.[^']+)'\]:\s*\{([^}]*)\}/g;
        let tm;
        while ((tm = tagRe.exec(capSrc))) {
            const mArr = tm[2].match(/tags:\s*\[([^\]]*)\]/);
            const raw = mArr ? mArr[1].split(',').map(s => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean) : undefined;
            checkTags(tm[1], raw);
        }
    }
    if (!capTagDef.size) tagProblems.push('CAPABILITY_TAGS 未在 infra/106 定义或解析不到值');
    if (tagProblems.length > 0) {
        console.log(`❌ tags 守门失败 ${tagProblems.length} 处（合法值见 infra/106 CAPABILITY_TAGS）：`);
        for (const p of tagProblems) console.log(`   - ${p}`);
        console.log(`RESULT=FAIL tags（问题 ${tagProblems.length}）`);
        return 1;
    }
    const tagDist = [...tagCount.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' / ');
    console.log(`✅ tags 守门通过：mechanic ${entries.length} + capability 110 条全覆盖（合法词表 ${capTagDef.size} 个；分布：${tagDist}）`);
    const trRuleBody = (src.match(/export const TARGET_RULES\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/) || [])[1] || '';
    const trRuleDef = new Set([...trRuleBody.matchAll(/:\s*'([^']+)'/g)].map(x => x[1]));
    const ruleProblems = [];
    const ruleDist = new Map();
    const ENEMY_RULES = new Set(['defaultEnemy', 'front', 'randomEnemy', 'allEnemies', 'eagleEye', 'taunt']);
    const checkTargetRule = (key, rule, relation) => {
        if (rule === undefined || rule === '') { ruleProblems.push(`${key}：缺 targetRule`); return; }
        if (!trRuleDef.has(rule)) { ruleProblems.push(`${key}：非法 targetRule '${rule}'（合法值见 TARGET_RULES）`); return; }
        const rels = Array.isArray(relation) ? relation : [relation];
        if (rule === 'self' && !rels.includes('self')) ruleProblems.push(`${key}：targetRule=self 但 targetRelation=${JSON.stringify(relation)}`);
        if (ENEMY_RULES.has(rule) && !rels.includes('enemy')) ruleProblems.push(`${key}：targetRule=${rule} 但 targetRelation 不含 enemy（${JSON.stringify(relation)}）`);
        if (rule === 'allAllies' && !rels.includes('ally')) ruleProblems.push(`${key}：targetRule=allAllies 但 targetRelation 不含 ally（${JSON.stringify(relation)}）`);
        if (rule === 'randomAny' && !(rels.includes('ally') && rels.includes('enemy'))) ruleProblems.push(`${key}：targetRule=randomAny 但 targetRelation 不同时含 ally/enemy（${JSON.stringify(relation)}）`);
        ruleDist.set(rule, (ruleDist.get(rule) || 0) + 1);
    };
    for (const e of entries) {
        checkTargetRule('MECHANIC_TYPES.' + e.key, parseField(e.body, 'targetRule'), parseField(e.body, 'targetRelation'));
    }
    const capRuleByKey = new Map();
    {
        const ruleRe = /\['([^']+\.[^']+)'\]:\s*\{([^}]*)\}/g;
        let rm;
        while ((rm = ruleRe.exec(capSrc))) {
            const key = rm[1], body = rm[2];
            const mRule = body.match(/targetRule:\s*'([^']+)'/);
            const rule = mRule ? mRule[1] : undefined;
            capRuleByKey.set(key, rule);
            checkTargetRule(key, rule, capRelByKey.get(key));
        }
    }
    if (!trRuleDef.size) ruleProblems.push('TARGET_RULES 未在 infra/106 定义或解析不到值');
    for (const [name, ch] of Object.entries(contentJson.characters || {})) {
        const mechs = Array.isArray(ch.mechanics) ? ch.mechanics : [];
        for (const mm of mechs) {
            if (!mm || typeof mm !== 'object' || !mm.targetRule) continue;
            const hit = [...capRuleByKey].some(([k, v]) => k.startsWith(name + '.') && v === mm.targetRule);
            if (!hit) ruleProblems.push(`content targetRule 角色 ${name}：能力档案无 targetRule='${mm.targetRule}'`);
        }
    }
    if (ruleProblems.length > 0) {
        console.log(`❌ targetRule 守门失败 ${ruleProblems.length} 处（合法值见 infra/106 TARGET_RULES）：`);
        for (const p of ruleProblems) console.log(`   - ${p}`);
        console.log(`RESULT=FAIL target-rule（问题 ${ruleProblems.length}）`);
        return 1;
    }
    const ruleDistStr = [...ruleDist.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' / ');
    console.log(`✅ targetRule 守门通过：mechanic ${entries.length} + capability 110 条全覆盖（合法规则 ${trRuleDef.size} 个；分布：${ruleDistStr}）；content targetRule 角色 2 个对得上`);
    const stRuleBody = (src.match(/export const STACK_RULES\s*=\s*Object\.freeze\(\{([\s\S]*?)\}\)/) || [])[1] || '';
    const stRuleDef = new Set([...stRuleBody.matchAll(/:\s*'([^']+)'/g)].map(x => x[1]));
    const stackProblems = [];
    const stackDist = new Map();
    const checkStacking = (key, val) => {
        if (val === undefined || val === '') { stackProblems.push(`${key}：缺 stacking`); return; }
        if (!stRuleDef.has(val)) { stackProblems.push(`${key}：非法 stacking '${val}'（合法值见 STACK_RULES）`); return; }
        stackDist.set(val, (stackDist.get(val) || 0) + 1);
    };
    for (const e of entries) checkStacking('MECHANIC_TYPES.' + e.key, parseField(e.body, 'stacking'));
    {
        const sRe = /\['([^']+\.[^']+)'\]:\s*\{([^}]*)\}/g;
        let sm;
        while ((sm = sRe.exec(capSrc))) {
            const key = sm[1], body = sm[2];
            const mStack = body.match(/stacking:\s*'([^']+)'/);
            checkStacking(key, mStack ? mStack[1] : undefined);
        }
    }
    if (!stRuleDef.size) stackProblems.push('STACK_RULES 未在 infra/106 定义或解析不到值');
    if (stackProblems.length > 0) {
        console.log(`❌ stacking 守门失败 ${stackProblems.length} 处（合法值见 infra/106 STACK_RULES）：`);
        for (const p of stackProblems) console.log(`   - ${p}`);
        console.log(`RESULT=FAIL stacking（问题 ${stackProblems.length}）`);
        return 1;
    }
    const stackDistStr = [...stackDist.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' / ');
    console.log(`✅ stacking 守门通过：mechanic ${entries.length} + capability 110 条全覆盖（合法规则 ${stRuleDef.size} 个；分布：${stackDistStr}）；判定入口 core/203 canStackWith`);
    const trSrc207 = fs.readFileSync(path.join(ROOT, 'core/207-target-strategies.js'), 'utf8');
    const trSrc312 = fs.readFileSync(path.join(ROOT, 'modules/312-elite-sixsects-pangyuanqiao.js'), 'utf8');
    const ruleConsumerProblems = [];
    const pickEntryMap = {
        lowestHp: 'LOWEST_HP', highestHpPct: 'HIGHEST_HP_PCT', front: 'FRONT',
        randomEnemy: 'RANDOM_ENEMY', randomAny: 'RANDOM_ANY', defaultEnemy: 'DEFAULT_ENEMY'
    };
    const nonPickRules = new Set(['self', 'allAllies', 'allEnemies', 'eventTarget', 'specific', 'na']);
    for (const [rule, n] of ruleDist.entries()) {
        if (pickEntryMap[rule]) {
            if (!trSrc207.includes(`TARGET_RULES.${pickEntryMap[rule]}`)) {
                ruleConsumerProblems.push(`规则 ${rule}（${n} 条）应走 pickTargetByRule，但 core/207 源码里找不到 TARGET_RULES.${pickEntryMap[rule]}`);
            }
        } else if (rule === 'eagleEye') {
            if (!trSrc207.includes('hasEagleEye')) ruleConsumerProblems.push('规则 eagleEye 无消费方：core/207 找不到 hasEagleEye 分支');
        } else if (rule === 'taunt') {
            if (!trSrc312.includes('_tauntedByPang')) ruleConsumerProblems.push('规则 taunt 无消费方：modules/312 找不到 _tauntedByPang');
        } else if (!nonPickRules.has(rule)) {
            ruleConsumerProblems.push(`规则 ${rule}（${n} 条）不在任何消费方分组里`);
        }
    }
    if (ruleConsumerProblems.length > 0) {
        console.log(`❌ targetRule 消费对照失败 ${ruleConsumerProblems.length} 处：`);
        for (const p of ruleConsumerProblems) console.log(`   - ${p}`);
        console.log(`RESULT=FAIL target-rule-consumer（问题 ${ruleConsumerProblems.length}）`);
        return 1;
    }
    const pickUsed = [...ruleDist.keys()].filter(r => pickEntryMap[r]);
    const dedicatedUsed = [...ruleDist.keys()].filter(r => r === 'eagleEye' || r === 'taunt');
    const nonPickUsed = [...ruleDist.keys()].filter(r => nonPickRules.has(r));
    console.log(`✅ targetRule 消费对照通过：META 在用 ${ruleDist.size} 条规则（统一入口 pickTargetByRule ${pickUsed.length} 条：${pickUsed.join('/')}；专用入口 ${dedicatedUsed.length} 条：${dedicatedUsed.join('/')}；非单目标语义 ${nonPickUsed.length} 条：${nonPickUsed.join('/')}；词表共 ${trRuleDef.size} 条、未用 ${trRuleDef.size - ruleDist.size} 条）`);
    return 0;
}
process.exit(main());
