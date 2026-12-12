#!/usr/bin/env node
// tests/mechanic-meta-coverage.mjs — MECHANIC_META 覆盖守门（纯静态，只读 infra/106，不碰主代码）
//
// 版本：V1.0.0（2026-12-12 新建）
// 预估字节数：约 6.5 KB
//
// 判据：
//   infra/106-battle-enums.js 的 MECHANIC_TYPES 里每一个键，都必须在同文件 MECHANIC_META 里有档案。
//   缺档差集（TYPES \ META）减去基线后仍非空 ⇒ 打印缺档清单 + exit 1；否则 exit 0。
//
// 由头：infra/106 刚加 MECHANIC_META（先填 5 条代表性机制，其余待铺），
//   不设基线会一上来就全红、体检没法用 ⇒ tests/mechanic-meta-baseline.json 冻结「当前已知缺档」，
//   只拦「新增类型却缺档」。基线是棘轮：--update-baseline 只许改短，不许把新缺档洗进基线。
//
// 用法：
//   node tests/mechanic-meta-coverage.mjs                  # 常规守门（0 绿 / 1 红 / 2 前提失效）
//   node tests/mechanic-meta-coverage.mjs --selfcheck       # 合成数据自证（全缺红 / 全建绿 / 基线豁免）
//   node tests/mechanic-meta-coverage.mjs --update-baseline # 把基线收缩到当前缺档（只降不抬）
//   node tests/mechanic-meta-coverage.mjs --enum=<路径>      # 负路径取证：读沙箱副本而非仓库真身
export const VER = 'tests/mechanic-meta-coverage.mjs V1.0.0';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENUM_FILE = path.join(ROOT, 'infra', '106-battle-enums.js');
const BASELINE_FILE = path.join(ROOT, 'tests', 'mechanic-meta-baseline.json');
const DECL_TYPES = 'export const MECHANIC_TYPES = Object.freeze({';
const DECL_META = 'export const MECHANIC_META = Object.freeze({';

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

// ── 自证（--selfcheck）：正负路径都要过 ────────────────────────────────────────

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

    for (const r of rows) console.log(`${r.ok ? '[绿]' : '[红]'} ${r.name}｜${r.detail}`);
    const bad = rows.filter(r => !r.ok).length;
    console.log(bad === 0
        ? `[绿] --selfcheck 全过 ${rows.length}/${rows.length}（缺档判定 + 基线豁免 + 注释不算数 三路正负均有牙）`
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

    console.log(`✅ MECHANIC_META 覆盖守门通过：已建档 ${r.covered.length} / 类型总数 ${r.total} / 基线豁免 ${r.exempted.length}`);
    return 0;
}

process.exit(main());
