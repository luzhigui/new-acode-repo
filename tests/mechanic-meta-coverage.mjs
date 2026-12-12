#!/usr/bin/env node
// tests/mechanic-meta-coverage.mjs — MECHANIC_META 覆盖 + 字段枚举 + 两栏真消费方守门（纯静态，只读枚举/契约/模块源码，不碰主代码）
//
// 版本：V1.3.0（2026-12-12：consumeAction 接 core/209 PASSIVE_ATTACK_POLICY、onScreen 接 infra/107 FACT_SPECS，两栏从「标签」升级为「真消费方」）
// 预估字节数：约 37 KB（见文件尾注释，V1.3.0 实测）
//
// 判据（第 3 组：consumeAction 的真消费方是 core/209 的 PASSIVE_ATTACK_POLICY）
//   机制档案 consumeAction='no'（= 这一手不耗行动权）却挂了 policy=「允许链式」的被动出手 ⇒ 红：
//   允许链式 = 引擎不打 _isLinkAttack 标记，这一手会再触发同类，行动权口径与「不耗」自相矛盾，要求人核对。
//   机制 → 209 reason 的对应关系见 MECHANIC_209_REASON（逐条带 modules 出处，禁止猜）。
//   无论红绿都打印「核对清单」（机制 / 信号 / 209 reason / policy 原文 / 出处行号），供人肉眼过一遍。
// 判据（第 4 组：onScreen 的真消费方是 infra/107 的 FACT_SPECS）
//   档案 onScreen='fact' 的机制，其实产出的 factType 必须全部在 FACT_SPECS 登记；缺一条 ⇒ 红。
//   档案 onScreen='fact' 但 handler 体内查不到任何 fact ⇒ 红（分类与事实不符）。
//   factType 来源：扫该机制注册 handler 的函数体（modules/*.js），
//     FACT_TYPES.X 字面量 / pushSkillAnnounce(...)（= SKILL_ANNOUNCE，modules/305:129）全部计入；
//     FACT_TYPES[decl.factKey] 这种动态取的，用 content/001 里该机制声明的 factKey 补齐（出处 content/001）。
//
// 判据（第 1 组：覆盖）
//   infra/106-battle-enums.js 的 MECHANIC_TYPES 里每一个键，都必须在同文件 MECHANIC_META 里有档案。
//   缺档差集（TYPES \ META）减去基线后仍非空 ⇒ 打印缺档清单 + exit 1；否则 exit 0。
// 判据（第 2 组：字段必须引用真枚举 —— 表是门禁，不是标签）
//   ②-1 trigger：每个值（数组逐项）必须存在于 SIGNAL_TYPES 的值集合；
//        唯一放行的非信号值是字面量 'always'（机制无任何信号钩子、install 期常驻生效）。
//   ②-2 priority：每项必须是数字且属于 infra/101 EXECUTION_LAYER 的值集合，或字面量 'na'（无钩子）；
//        数组时逐项校验；trigger 与 priority 任一为数组时长度必须相等。
//   ②-3 常驻对偶：trigger='always' ⇔ priority='na'（有钩子却写 na、无钩子却写层号，都是脏数据）。
//   ②-4 damageType：必须存在于 DAMAGE_TYPES 的值集合，或字面量 'na'（该机制不造成伤害）。
//
// 裸数字白名单（RAW_PRIORITY_ALLOW）：EXECUTION_LAYER 是「命名层号表」，但 modules 里历史上仍有少数注册
//   写死/偏移的数字（1 / 9 / 31 / 32 / 33 / 43 / 101 / 900），这些值本身不在层表里。
//   2026-12-12 已把这 8 个值全部收编进 infra/101 层表（值不变、行为零变化），白名单就此清空。
//   留着这张空表是「棘轮」：以后新冒出来的裸数字不许再洗进白名单，必须先在层表收编；
//   白名单一旦非空，主流程与 --selfcheck 都会打出「还有裸数字未收编」提示（显形，但不改红绿口径）。
//
// 由头：infra/106 刚加 MECHANIC_META（先填 5 条代表性机制，其余待铺），
//   不设基线会一上来就全红、体检没法用 ⇒ tests/mechanic-meta-baseline.json 冻结「当前已知缺档」，
//   只拦「新增类型却缺档」。基线是棘轮：--update-baseline 只许改短，不许把新缺档洗进基线。
//
// 用法：
//   node tests/mechanic-meta-coverage.mjs                  # 常规守门（0 绿 / 1 红 / 2 前提失效）
//   node tests/mechanic-meta-coverage.mjs --selfcheck       # 合成数据自证（覆盖 8 路 + 字段枚举 7 路，正负都有牙）
//   node tests/mechanic-meta-coverage.mjs --update-baseline # 把基线收缩到当前缺档（只降不抬）
//   node tests/mechanic-meta-coverage.mjs --enum=<路径>      # 负路径取证：读沙箱副本而非仓库真身
export const VER = 'tests/mechanic-meta-coverage.mjs V1.3.0';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENUM_FILE = path.join(ROOT, 'infra', '106-battle-enums.js');
const LAYER_FILE = path.join(ROOT, 'infra', '101-event-bus.js');
const BASELINE_FILE = path.join(ROOT, 'tests', 'mechanic-meta-baseline.json');
const DECL_TYPES = 'export const MECHANIC_TYPES = Object.freeze({';
const DECL_META = 'export const MECHANIC_META = Object.freeze({';
const DECL_SIGNALS = 'export const SIGNAL_TYPES = Object.freeze({';
const DECL_DAMAGE = 'export const DAMAGE_TYPES = Object.freeze({';
const DECL_LAYERS = 'export const EXECUTION_LAYER = {';
const ATTACK_FILE = path.join(ROOT, 'core', '209-battle-attack.js');
const FACT_FILE = path.join(ROOT, 'infra', '107-fact-contract.js');
const MODULES_DIR = path.join(ROOT, 'modules');
const CONTENT_FILE = path.join(ROOT, 'content', '001-game-data.json');
const DECL_POLICY = 'const PASSIVE_ATTACK_POLICY = {';
const DECL_FACT_SPECS = 'export const FACT_SPECS = Object.freeze({';

/**
 * 机制键 → core/209 PASSIVE_ATTACK_POLICY 的 reason 标识（consumeAction 的真消费方）。
 *   只登记「该机制自己的注册 handler 里真的会往 data.extraRequests push 的那一条 reason」。
 *   不属于任何 MECHANIC_TYPES 的 reason 不在此表（不是漏登记）：
 *     chaseAttack（灭绝的技能追击，modules/313）、miejueGuardCounter（专属海克斯）、
 *     lickerCounter（宋青书海克斯）、liangYiLink（何太冲海克斯）、dashStrike（唐文亮反手一拳）、
 *     lionFollow（谢逊母狮）、brotherLastStrike / xiaoZhaoDoubleMiss / hanlisaDouble / zhangProdigyStrike（均非机制）。
 *   出处逐条给出（modules 里 `reason: '<key>'` 所在行）：
 */
export const MECHANIC_209_REASON = new Map([
    ['FOLLOW_ATTACK', 'followAttack'],       // modules/313-elite-sixsects-miejueshitai.js:262
    ['LINK_ATTACK', 'xuanmingLink'],         // modules/307-elite-imperial.js:116
    ['XING_FEN', 'xingFenRetry'],            // modules/310-elite-sixsects-songqingshu.js:479
    ['MONK_FIXED_BUFF', 'doubleStrike'],     // modules/342-elite-sixsects-san-du.js:308（渡劫·概率连击）
    ['TAIJI_PUSH', 'counterAttack'],         // modules/347-elite-sixsects-m97.js:57
]);

/**
 * 层表未收编、但 modules 里真实存在的裸数字 / 偏移值。
 *   曾用于收编裸数字：1 / 9 / 31 / 32 / 33 / 43 / 101 / 900 共 8 条（2026-12-12 逐条带出处登记），
 *   同日全部收编进 infra/101 EXECUTION_LAYER（值不变），2026-12-12 已清空。
 *   放行 ≠ 放宽：本表必须保持为空；新增裸数字的正解是加层表常量，不是往这里塞条目。
 */
export const RAW_PRIORITY_ALLOW = new Map([]);

// ── 解析层（纯函数，--selfcheck 直接喂合成源码，与主扫描同一组正则） ──────────────

/** 逐行砍掉 // 行注释：注释里的 `[MECHANIC_TYPES.X]: {...}` 不算建档（口径与 enum-contract-check 一致） */
function stripLineComment(src) {
    return src.split(/\r?\n/).map(line => {
        const i = line.indexOf('//');
        return i >= 0 ? line.slice(0, i) : line;
    }).join('\n');
}

/** 从 src 里取出 `decl` 所指对象的 { } 之间的内容；找不到声明返回 null */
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

/** MECHANIC_TYPES 的键集：块内形如 `KEY: 'value',` */
export function parseTypeKeys(src) {
    const body = extractObjectBody(src, DECL_TYPES);
    if (body === null) return null;
    const keys = [];
    for (const m of stripLineComment(body).matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:/gm)) keys.push(m[1]);
    return keys;
}

/** MECHANIC_META 的键集：`[MECHANIC_TYPES.KEY]: {` 计算键，或直接 `KEY: {` 字面键 */
export function parseMetaKeys(src) {
    const body = extractObjectBody(src, DECL_META);
    if (body === null) return null;
    const text = stripLineComment(body);
    const keys = [];
    for (const m of text.matchAll(/\[\s*MECHANIC_TYPES\.([A-Z][A-Z0-9_]*)\s*\]/g)) keys.push(m[1]);
    for (const m of text.matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:\s*\{/gm)) keys.push(m[1]);
    return [...new Set(keys)];
}

/** 枚举值集合：把 `export const X = Object.freeze({ A: 'a', B: 'b' })` 的字符串值抓出来 */
export function parseEnumValues(src, decl) {
    const body = extractObjectBody(src, decl);
    if (body === null) return null;
    const text = stripLineComment(body);
    const values = new Set();
    for (const m of text.matchAll(/:\s*'([^']+)'/g)) values.add(m[1]);
    for (const m of text.matchAll(/:\s*"([^"]+)"/g)) values.add(m[1]);
    return values;
}

/** EXECUTION_LAYER 的层号值集合（各层 `KEY: 12,` 的数字扁平化） */
export function parseLayerValues(src) {
    const body = extractObjectBody(src, DECL_LAYERS);
    if (body === null) return null;
    const values = new Set();
    for (const m of stripLineComment(body).matchAll(/:\s*(\d+)\s*(?:,|\})/g)) values.add(Number(m[1]));
    return values;
}

/** MECHANIC_META 每条档案的 { key, body }（body 为花括号内文本，已去行注释） */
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

/** 取某字段值：返回字符串 / 数字 / 数组（元素为字符串或数字）/ undefined（缺失或解析不出） */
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

// ── 判定层（纯函数） ──────────────────────────────────────────────────────────

/**
 * @returns {{
 *   total:number, covered:string[], missing:string[],
 *   exempted:string[], newMissing:string[], stale:string[]
 * }}
 *   newMissing 非空 = 红（新增类型缺档）；stale = 基线里已补档的条目（基线该缩短了）
 */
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

/**
 * 字段枚举判定：trigger → SIGNAL_TYPES（'always' 豁免）/ priority → EXECUTION_LAYER 值集（'na' 豁免）
 *   / damageType → DAMAGE_TYPES（'na' 豁免），外加「数组等长」与「always ⇔ na」两条对偶。
 * @param {{key:string, body:string}[]} entries
 * @param {{signals:Set<string>, layers:Set<number>, damage:Set<string>, rawAllow:Map<number,string>}} env
 * @returns {{key:string, field:string, reason:string}[]} 空数组 = 全绿
 */
export function checkMetaFields(entries, env) {
    const problems = [];
    const bad = (key, field, reason) => problems.push({ key, field, reason });

    for (const e of entries) {
        const trig = parseField(e.body, 'trigger');
        const pri = parseField(e.body, 'priority');
        const dmg = parseField(e.body, 'damageType');

        // ②-1 trigger
        const tArr = Array.isArray(trig) ? trig : [trig];
        if (trig === undefined) bad(e.key, 'trigger', '缺失或解析不出');
        else {
            for (const t of tArr) {
                if (typeof t !== 'string') { bad(e.key, 'trigger', `非字符串：${JSON.stringify(t)}`); continue; }
                if (t === 'always') continue;   // 唯一合法非信号值
                if (!env.signals.has(t)) bad(e.key, 'trigger', `不在 SIGNAL_TYPES：${t}`);
            }
        }

        // ②-2 priority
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

        // ②-3 数组等长（任一为数组即要求两项等长）
        if (trig !== undefined && pri !== undefined && (Array.isArray(trig) || Array.isArray(pri))) {
            if (tArr.length !== pArr.length) {
                bad(e.key, 'priority', `与 trigger 长度不等：trigger=${tArr.length} / priority=${pArr.length}`);
            }
        }

        // ②-3b 常驻对偶：always ⇔ na
        if (trig === 'always' && pri !== 'na') bad(e.key, 'priority', `trigger='always' 必须配 'na'，实为 ${JSON.stringify(pri)}`);
        if (pri === 'na' && trig !== 'always') bad(e.key, 'trigger', `priority='na' 只用于 trigger='always'，实为 ${JSON.stringify(trig)}`);

        // ②-4 damageType
        if (dmg === undefined) bad(e.key, 'damageType', '缺失或解析不出');
        else if (typeof dmg !== 'string') bad(e.key, 'damageType', `非字符串：${JSON.stringify(dmg)}`);
        else if (dmg !== 'na' && !env.damage.has(dmg)) bad(e.key, 'damageType', `不在 DAMAGE_TYPES：${dmg}`);
    }
    return problems;
}

// ── 第 3/4 组的取证层（解析 core/209 · infra/107 · modules 注册 · content 声明） ─────

/** 行号（1 起）：idx 之前的换行数 + 1 */
function lineOf(text, idx) {
    let n = 1;
    for (let i = 0; i < idx && i < text.length; i++) if (text[i] === '\n') n++;
    return n;
}

/** 从 `{` 起做花括号配对，返回花括号内文本；不配对返回 null */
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

/** core/209 PASSIVE_ATTACK_POLICY：Map(reason → { label, policy, line }) */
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

/** infra/107 FACT_SPECS 已登记的 fact 键集（`[FACT_TYPES.X]:` 里 X 的集合） */
export function parseFactSpecKeys(src) {
    const body = extractObjectBody(src, DECL_FACT_SPECS);
    if (body === null) return null;
    const keys = new Set();
    for (const m of stripLineComment(body).matchAll(/\[\s*FACT_TYPES\.([A-Z][A-Z0-9_]*)\s*\]/g)) keys.add(m[1]);
    return keys;
}

/** MECHANIC_TYPES 的 键→值 映射（content 里 mechanics.type 用的是「值」） */
export function parseTypePairs(src) {
    const body = extractObjectBody(src, DECL_TYPES);
    if (body === null) return null;
    const pairs = new Map();
    for (const m of stripLineComment(body).matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:\s*'([^']+)'/gm)) pairs.set(m[1], m[2]);
    return pairs;
}

/**
 * modules/*.js 里的机制注册：Map(机制键 → [{ rel, text, open, handler }])
 *   两种写法都收：registerMechanicHandler(MECHANIC_TYPES.X, fooHandler) / (…, { 内联对象 })
 *   handler 变量在别的模块文件里声明时，回退到全部 sources 里找。
 */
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

/**
 * handler 体内的 fact 用法：{ keys: Map(fact键 → [行号]), dynamic: [行号] }
 *   FACT_TYPES.X 字面量 + pushSkillAnnounce(...)（恒定 FACT_TYPES.SKILL_ANNOUNCE，见 modules/305:129）
 *   FACT_TYPES[...] 动态取键单独记 dynamic（由 content 的 factKey 补齐）
 */
export function scanFactUses(text, open, body) {
    const keys = new Map();
    const bump = (k, i) => {
        const line = lineOf(text, i);
        if (!keys.has(k)) keys.set(k, []);
        keys.get(k).push(line);
    };
    for (const m of body.matchAll(/FACT_TYPES\.([A-Z][A-Z0-9_]*)/g)) bump(m[1], open + 1 + m.index);
    for (const m of body.matchAll(/pushSkillAnnounce\s*\(/g)) bump('SKILL_ANNOUNCE', open + 1 + m.index);
    const dynamic = [];
    for (const m of body.matchAll(/FACT_TYPES\s*\[/g)) dynamic.push(lineOf(text, open + 1 + m.index));
    return { keys, dynamic };
}

/** content/001：机制键 → content 里声明的 factKey 集合（动态 FACT_TYPES[decl.factKey] 的补齐来源） */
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

/**
 * 第 3 组判定：consumeAction ↔ core/209 PASSIVE_ATTACK_POLICY
 *   consumeAction='no' 且 policy='允许链式' ⇒ 红（允许链式 = 不防连锁，与「不耗行动权」口径矛盾）。
 * @returns {{problems:{key:string,field:string,reason:string}[], rows:{key:string,signal:any,reason:string,policy:string,line:number,consume:any}[], stale:string[]}}
 */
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

/**
 * 第 4 组判定：onScreen ↔ infra/107 FACT_SPECS
 *   onScreen='fact' 却零 fact ⇒ 红；产出的 factType 任一不在 FACT_SPECS ⇒ 红。
 * @returns {{problems:{key:string,field:string,reason:string}[], rows:{key:string,screen:any,facts:string[]}[]}}
 */
export function checkOnScreenFacts(entries, factSpecs, factUses, contentFacts) {
    const problems = [];
    const rows = [];
    for (const e of entries) {
        const screen = parseField(e.body, 'onScreen');
        const use = factUses.get(e.key);
        const fromCode = use ? [...use.keys.keys()] : [];
        const fromContent = contentFacts.has(e.key) ? [...contentFacts.get(e.key).keys()] : [];
        const facts = [...new Set([...fromCode, ...fromContent])];
        rows.push({ key: e.key, screen, facts });
        if (screen !== 'fact') continue;
        if (facts.length === 0) {
            problems.push({ key: e.key, field: 'onScreen', reason: '档案标 onScreen=\'fact\'，但注册 handler 体内查不到任何 FACT_TYPES / pushSkillAnnounce' });
            continue;
        }
        for (const f of facts) {
            if (!factSpecs.has(f)) problems.push({ key: e.key, field: 'onScreen', reason: `产出的 factType ${f} 未在 infra/107 FACT_SPECS 登记` });
        }
    }
    return { problems, rows };
}

// ── 自证（--selfcheck）：覆盖 + 字段枚举，正负路径都要过 ────────────────────────


function selfCheck() {
    const rows = [];
    const assert = (name, ok, detail) => { rows.push({ name, ok, detail }); };

    // 解析器：注释掉的档案不算建档（这是最容易假绿的一处）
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

    // ① 全缺 → 红
    const r1 = checkCoverage(['A', 'B', 'C'], [], []);
    assert('全缺→红', r1.newMissing.length === 3 && r1.exempted.length === 0, JSON.stringify(r1.newMissing));

    // ② 全建 → 绿
    const r2 = checkCoverage(['A', 'B', 'C'], ['A', 'B', 'C'], []);
    assert('全建→绿', r2.newMissing.length === 0 && r2.covered.length === 3, `covered=${r2.covered.length}`);

    // ③ 基线豁免生效 → 绿（且豁免数正确）
    const r3 = checkCoverage(['A', 'B', 'C'], ['A'], ['B', 'C']);
    assert('基线豁免→绿', r3.newMissing.length === 0 && r3.exempted.length === 2, `exempted=${r3.exempted.length}`);

    // ③ 反向：基线只豁免了 B，C 是新增缺档 → 必须红（证明基线不是万能赦免）
    const r4 = checkCoverage(['A', 'B', 'C'], ['A'], ['B']);
    assert('基线外新增缺档→红', r4.newMissing.length === 1 && r4.newMissing[0] === 'C', JSON.stringify(r4.newMissing));

    // 基线陈旧：已补档的类型仍留在基线里 → stale 显形（提醒收缩，不判红）
    const r5 = checkCoverage(['A'], ['A'], ['A']);
    assert('基线陈旧可显形', r5.stale.length === 1 && r5.newMissing.length === 0, JSON.stringify(r5.stale));

    // ── 字段枚举：合成一份带好/坏样本的源码 ──
    const env = {
        signals: new Set(['afterDamageApplied', 'onRoundStart']),
        layers: new Set([10, 35]),
        damage: new Set(['true', 'dot']),
        rawAllow: new Map([[900, '自证样本：裸数字白名单']])
    };
    const fieldSrc = [
        "export const MECHANIC_META = Object.freeze({",
        // ✔ 单信号 + 层号 + 真伤害类型
        "    [MECHANIC_TYPES.OK_ONE]: {",
        "        label: '好', stealable: true,",
        "        trigger: 'afterDamageApplied', priority: 35, damageType: 'true',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        // ✔ 多信号等长数组 + always/na 与白名单裸数字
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
        // ✘ 拼错的信号名
        "    [MECHANIC_TYPES.BAD_SIGNAL]: {",
        "        label: '坏1', stealable: true,",
        "        trigger: 'onHits', priority: 10, damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        // ✘ 层表里没有的数字
        "    [MECHANIC_TYPES.BAD_LAYER]: {",
        "        label: '坏2', stealable: true,",
        "        trigger: 'onRoundStart', priority: 9999, damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        // ✘ 非数字非 na
        "    [MECHANIC_TYPES.BAD_TYPE]: {",
        "        label: '坏3', stealable: true,",
        "        trigger: 'onRoundStart', priority: 'high', damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        // ✘ 数组长度不等
        "    [MECHANIC_TYPES.BAD_LEN]: {",
        "        label: '坏4', stealable: true,",
        "        trigger: ['onRoundStart', 'afterDamageApplied'], priority: [10], damageType: 'na',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        // ✘ 伤害类型不在 DAMAGE_TYPES
        "    [MECHANIC_TYPES.BAD_DMG]: {",
        "        label: '坏5', stealable: true,",
        "        trigger: 'onRoundStart', priority: 10, damageType: 'physical',",
        "        stacking: 'na', consumeAction: 'no', onScreen: 'fact'",
        "    },",
        // ✘ always 却写了层号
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

    const allowN = RAW_PRIORITY_ALLOW.size;
    console.log(allowN === 0
        ? '[提示] 裸优先级白名单已清空（无待收编裸数字）'
        : `[提示] 还有裸数字未收编：RAW_PRIORITY_ALLOW 仍登记 ${allowN} 条（新裸数字应先收编进 infra/101 层表，不许加白名单）`);

    for (const r of rows) console.log(`${r.ok ? '[绿]' : '[红]'} ${r.name}｜${r.detail}`);
    const bad = rows.filter(r => !r.ok).length;
    console.log(bad === 0
        ? `[绿] --selfcheck 全过 ${rows.length}/${rows.length}（覆盖判定 + 基线豁免 + 注释不算数 + 字段枚举三栏 + 数组等长 + always 对偶，正负均有牙）`
        : `[红] --selfcheck 失败 ${bad}/${rows.length}`);
    return bad === 0;
}

// ── 主流程 ───────────────────────────────────────────────────────────────────

function readBaseline() {
    if (!fs.existsSync(BASELINE_FILE)) return [];
    const raw = fs.readFileSync(BASELINE_FILE, 'utf8').trim();
    if (!raw) return [];
    const obj = JSON.parse(raw);
    return Object.keys(obj);
}

function main() {
    if (process.argv.includes('--selfcheck')) return selfCheck() ? 0 : 1;

    if (!fs.existsSync(ENUM_FILE)) {
        console.log(`[前提失效] 找不到 ${path.relative(ROOT, ENUM_FILE)}`);
        return 2;
    }
    // --enum=<path> 仅给负路径取证用（沙箱副本），默认读仓库真身
    const enumArg = process.argv.find(a => a.startsWith('--enum='));
    const enumFile = enumArg ? path.resolve(enumArg.slice('--enum='.length)) : ENUM_FILE;
    const src = fs.readFileSync(enumFile, 'utf8');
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
        // 首次冻结（基线为空/不存在）= 建档，不适用「只降不抬」；已有基线后只许收缩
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

    // 第 2 组判据：字段必须是真枚举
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
    if (RAW_PRIORITY_ALLOW.size > 0) {
        console.log(`[提示] 还有裸数字未收编：白名单仍有 ${RAW_PRIORITY_ALLOW.size} 条（正确做法是加 infra/101 层表常量，不是加白名单）`);
        for (const [v, why] of RAW_PRIORITY_ALLOW) console.log(`   • ${v} ← ${why}`);
    }
    return 0;
}

process.exit(main());
