#!/usr/bin/env node
// tools/gen-mechanic-catalog.mjs — 生成《机制分类总表》：从 infra/106 的 MECHANIC_META + content/001 的角色声明
//   + modules/*.js 的 registerMechanicHandler 注册处（模块证据）自动生成 markdown，按 trigger 分组，
//   每机制一行：中文名 / 所属角色 / 模块文件 / 信号 / 层号 / 伤害类型 / 可偷 / 播报 fact 种类 / 耗行动权。
//   产物写进《02 数据与角色.md》末尾的「机制分类总表」小节（marker 块整段替换，可重复执行、结果幂等）。
//
// 版本：V1.2.0（2026-12-12：总表加「播报 fact 种类」（factTypes，空写 —）与「耗行动权」（consumeAction）两栏）
// 预估字节数：约 12.4 KB（V1.2.0 实测见文件大小）
//
// 用法：
//   node tools/gen-mechanic-catalog.mjs           # 生成并写盘（幂等）
//   node tools/gen-mechanic-catalog.mjs --dry     # 只打印不写盘
//   node tools/gen-mechanic-catalog.mjs --doc=<路径>  # 指定目标文档（默认 文件汇总20260730/15 机制复原/02 数据与角色.md）
export const VER = 'tools/gen-mechanic-catalog.mjs V1.2.0';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENUM_FILE = path.join(ROOT, 'infra', '106-battle-enums.js');
const CONTENT_FILE = path.join(ROOT, 'content', '001-game-data.json');
const MODULES_DIR = path.join(ROOT, 'modules');
const DEFAULT_DOC = path.join(ROOT, '文件汇总20260730', '15 机制复原', '02 数据与角色.md');

const HEADING = '## 机制分类总表（脚本生成 · 勿手改）';
const BEGIN = '<!-- MECHANIC-CATALOG:BEGIN -->';
const END = '<!-- MECHANIC-CATALOG:END -->';
const DECL_TYPES = 'export const MECHANIC_TYPES = Object.freeze({';
const DECL_META = 'export const MECHANIC_META = Object.freeze({';

// 分组口径：只看 trigger 的第一项（一机制多信号时，首项即它的主时机）；其余信号照实列在「信号」栏。
const GROUPS = [
    { title: '常驻（install 期生效、无信号钩子）', match: ['always'] },
    { title: '回合开始', match: ['onRoundStart'] },
    { title: '死亡', match: ['onUnitDeath'] },
    { title: '受击', match: ['afterDamageApplied', 'beforeDamageApply', 'executeApplied'] },
    { title: '命中', match: ['afterAttack', 'afterAttackImmune', 'afterMiss', 'beforeAttack', 'clawHitApplied', 'beforeDamageCalc'] },
];
const OTHER_TITLE = '其它（回合末 / 行动前后 / 选目标等）';

// ── 解析层（与 tests/mechanic-meta-coverage.mjs 同口径的极简版，只取本脚本要的栏） ──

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

/** MECHANIC_TYPES：键 → content 里的值（角色的 mechanics[].type 用的就是值） */
function parseTypePairs(src) {
    const body = extractObjectBody(src, DECL_TYPES);
    if (body === null) return new Map();
    const pairs = new Map();
    for (const m of stripLineComment(body).matchAll(/^\s*([A-Z][A-Z0-9_]*)\s*:\s*'([^']+)'/gm)) pairs.set(m[1], m[2]);
    return pairs;
}

function unquote(t) {
    const s = t.trim();
    if ((s[0] === "'" && s[s.length - 1] === "'") || (s[0] === '"' && s[s.length - 1] === '"')) return s.slice(1, -1);
    return s;
}

function parseValue(raw) {
    const s = String(raw).replace(/^\s+/, '');
    if (s[0] === '[') {
        const close = s.indexOf(']');
        if (close < 0) return undefined;
        return s.slice(1, close).split(',').map(t => t.trim()).filter(Boolean).map(unquote);
    }
    if (s[0] === "'" || s[0] === '"') {
        const close = s.indexOf(s[0], 1);
        return close < 0 ? undefined : s.slice(1, close);
    }
    const num = /^-?\d+/.exec(s);
    return num ? Number(num[0]) : undefined;
}

function parseField(body, name) {
    const m = new RegExp('(^|[^A-Za-z0-9_])' + name + '\\s*:\\s*').exec(body);
    if (!m) return undefined;
    return parseValue(body.slice(m.index + m[0].length));
}

/** MECHANIC_META：按声明顺序返回 [{ key, label, trigger, priority, damageType, stealable }] */
function parseMeta(src) {
    const body = extractObjectBody(src, DECL_META);
    if (body === null) return [];
    const text = stripLineComment(body);
    const out = [];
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
        const seg = text.slice(open + 1, end);
        out.push({
            key: m[1],
            label: parseField(seg, 'label'),
            trigger: parseField(seg, 'trigger'),
            priority: parseField(seg, 'priority'),
            damageType: parseField(seg, 'damageType'),
            stealable: parseField(seg, 'stealable'),
            factTypes: parseField(seg, 'factTypes'),
            consumeAction: parseField(seg, 'consumeAction')
        });
    }
    return out;
}

/** modules/*.js 的注册处：机制键 → 'modules/xxx.js'（模块证据；同名多次注册取第一处） */
function parseRegistrationFiles() {
    const map = new Map();
    for (const f of fs.readdirSync(MODULES_DIR).filter(n => n.endsWith('.js'))) {
        const text = fs.readFileSync(path.join(MODULES_DIR, f), 'utf8');
        const re = /registerMechanicHandler\(\s*MECHANIC_TYPES\.([A-Z][A-Z0-9_]*)/g;
        let m;
        while ((m = re.exec(text))) {
            if (!map.has(m[1])) map.set(m[1], 'modules/' + f);
        }
    }
    return map;
}

/** content/001：机制键 → 声明它的角色名（多个角色共用时全列，去重保序） */
function parseOwners(typePairs) {
    const byValue = new Map();
    for (const [k, v] of typePairs) byValue.set(v, k);
    const map = new Map();
    let json = {};
    try {
        json = JSON.parse(fs.readFileSync(CONTENT_FILE, 'utf8'));
    } catch (err) {
        console.error(`[前提失效] content/001-game-data.json 解析失败：${err.message}`);
        return map;
    }
    const chars = (json && json.characters) || {};
    for (const [name, rec] of Object.entries(chars)) {
        for (const mech of (rec && rec.mechanics) || []) {
            if (!mech || typeof mech.type !== 'string') continue;
            const key = byValue.get(mech.type);
            if (!key) continue;
            if (!map.has(key)) map.set(key, []);
            if (!map.get(key).includes(name)) map.get(key).push(name);
        }
    }
    return map;
}

// ── 渲染层 ──

const joinCol = v => Array.isArray(v) ? v.join(' / ') : (v === undefined ? '—' : String(v));

function groupTitle(trigger) {
    const first = Array.isArray(trigger) ? trigger[0] : trigger;
    for (const g of GROUPS) if (g.match.includes(first)) return g.title;
    return OTHER_TITLE;
}

function buildCatalog(meta, regFiles, owners) {
    const buckets = new Map();
    for (const g of GROUPS) buckets.set(g.title, []);
    buckets.set(OTHER_TITLE, []);
    for (const e of meta) {
        const title = groupTitle(e.trigger);
        if (!buckets.has(title)) buckets.set(title, []);
        buckets.get(title).push(e);
    }
    const lines = [];
    lines.push(HEADING);
    lines.push('');
    lines.push(`> 本表由 \`tools/gen-mechanic-catalog.mjs\`（V1.0.0）自动生成，请勿手改——手改会在下次生成时被整段覆盖。`);
    lines.push('> 真源：`infra/106-battle-enums.js` 的 `MECHANIC_META`（中文名 / 信号 / 层号 / 伤害类型 / 可偷）、');
    lines.push('> `content/001-game-data.json` 的 `characters.*.mechanics`（所属角色）、`modules/*.js` 的 `registerMechanicHandler`（模块文件）。');
    lines.push(`> 共 ${meta.length} 条机制；分组口径 = trigger 首项（一机制多信号时首项即主时机，其余信号照实列在「信号」栏）。`);
    lines.push(`> 分组固定六栏全列（常驻 / 回合开始 / 死亡 / 受击 / 命中 / 其它），没有机制的分组照样占位写「0 条」。`);
    lines.push('');
    lines.push(BEGIN);
    const groupCounts = [];
    for (const [title, rows] of buckets) groupCounts.push(`${title.split('（')[0]} ${rows.length} 条`);
    lines.push('');
    lines.push(`> 分组条数：${groupCounts.join('｜')}`);
    for (const [title, rows] of buckets) {
        lines.push('');
        lines.push(`### ${title}（${rows.length} 条）`);
        lines.push('');
        if (rows.length === 0) { lines.push('（本分组 0 条：没有任何机制以该时机为主时机）'); continue; }
        lines.push('| 机制 | 中文名 | 所属角色 | 模块文件 | 信号 | 层号 | 伤害类型 | 可偷 | 播报 fact 种类 | 耗行动权 |');
        lines.push('|---|---|---|---|---|---|---|---|---|---|');
        for (const e of rows) {
            const owner = (owners.get(e.key) || []).join('、') || '—';
            const facts = Array.isArray(e.factTypes) && e.factTypes.length > 0 ? e.factTypes.map(f => '`' + f + '`').join('、') : '—';
            lines.push(`| \`${e.key}\` | ${e.label ?? '—'} | ${owner} | ${regFiles.get(e.key) || '—'} | ${joinCol(e.trigger)} | ${joinCol(e.priority)} | ${e.damageType ?? '—'} | ${e.stealable === true ? '是' : '否'} | ${facts} | ${e.consumeAction ?? '—'} |`);
        }
    }
    lines.push('');
    lines.push(END);
    return lines.join('\n');
}

// ── 文档落盘：marker 块整段替换，可重复执行 ──

function applyToDoc(docText, block) {
    const b = docText.indexOf(BEGIN);
    const e = docText.indexOf(END);
    const headingAt = docText.indexOf(HEADING);
    let head = docText;
    let tail = '';
    if (b >= 0 && e > b) {
        // 已有 marker 块：连同它上面的标题行一起换掉，避免标题漂移
        let headStart = docText.lastIndexOf(HEADING, b);
        if (headStart < 0) headStart = b;
        head = docText.slice(0, headStart);
        tail = docText.slice(e + END.length);
    } else if (headingAt >= 0) {
        // 无 marker 但已有同名小节：从标题切到文末，整段替换（不许重复追加）
        head = docText.slice(0, headingAt);
    }
    const headOut = head.replace(/\s+$/, '');
    const tailOut = tail.replace(/^[\r\n\s]+/, '').replace(/\s+$/, '');
    let out = headOut ? headOut + '\n\n' + block : block;
    if (tailOut) out += '\n\n' + tailOut;
    return out + '\n';
}

function main() {
    const enumSrc = fs.readFileSync(ENUM_FILE, 'utf8');
    const meta = parseMeta(enumSrc);
    if (meta.length === 0) {
        console.log('[前提失效] infra/106 里没解析到 MECHANIC_META 档案');
        return 2;
    }
    const regFiles = parseRegistrationFiles();
    const owners = parseOwners(parseTypePairs(enumSrc));
    const block = buildCatalog(meta, regFiles, owners);

    const docArg = process.argv.find(a => a.startsWith('--doc='));
    const docFile = docArg ? path.resolve(docArg.slice('--doc='.length)) : DEFAULT_DOC;
    if (process.argv.includes('--dry')) {
        console.log(block);
        return 0;
    }
    if (!fs.existsSync(docFile)) {
        console.log(`[前提失效] 目标文档不存在：${path.relative(ROOT, docFile)}`);
        return 2;
    }
    const before = fs.readFileSync(docFile, 'utf8');
    const after = applyToDoc(before, block);
    if (after === before) {
        console.log(`[幂等] 总表无变化，未写盘：${path.relative(ROOT, docFile)}`);
        return 0;
    }
    fs.writeFileSync(docFile, after, 'utf8');
    console.log(`[已写盘] ${path.relative(ROOT, docFile)}｜机制 ${meta.length} 条｜字节 ${Buffer.byteLength(after, 'utf8')}｜行 ${after.split(/\r?\n/).length}`);
    return 0;
}

process.exit(main());
