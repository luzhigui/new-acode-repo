#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/contract-binding-drift-selftest.mjs V1.4.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
import { judgeSample, checkThreshold, thinFloorOf, selfCheck } from './_lib/sample-sufficiency.mjs';
import { readIfAbs } from './_lib/read-if-abs.mjs';
import { readEnumsSource } from './_lib/enums-source.mjs';
import { mainSourceDirs as MAIN_DIRS } from './_lib/static-truth-slice.mjs';
const COMPARER = 'tests/stat-decl-vs-actual-check.mjs';
const ENUM_FILE = path.join(root, 'infra', '106-battle-enums.js');
const MIN_CONTRACTS = 50;
const KNOWN_ABSENT_KEYS = [];
function collectMainCorpus() {
    const parts = [];
    for (const d of MAIN_DIRS) {
        const base = path.join(root, d);
        if (!fs.existsSync(base)) continue;
        const stack = [base];
        while (stack.length) {
            const cur = stack.pop();
            let ents = [];
            try { ents = fs.readdirSync(cur, { withFileTypes: true }); } catch (e) { continue; }
            for (const ent of ents) {
                const full = path.join(cur, ent.name);
                if (ent.isDirectory()) stack.push(full);
                else if (ent.isFile() && ent.name.endsWith('.js')) parts.push(readIfAbs(full));
            }
        }
    }
    return parts.join('\n');
}
function sliceContractsRegion(src) {
    const start = src.indexOf('const CONTRACTS = [');
    if (start < 0) return '';
    const m = /\n\];/.exec(src.slice(start));
    const end = m ? start + m.index + m[0].length : src.length;
    return src.slice(start, end);
}
function splitContractChunks(region) {
    const idx = [];
    const re = /^    \{\s*$/gm;
    let m;
    while ((m = re.exec(region)) !== null) idx.push(m.index);
    const chunks = [];
    for (let i = 0; i < idx.length; i++) {
        chunks.push(region.slice(idx[i], i + 1 < idx.length ? idx[i + 1] : region.length));
    }
    return chunks;
}
function extractBindingKeys(chunk) {
    const out = [];
    const re = /(?:\.|\b)(?:d|data)\.([A-Za-z_]+)\s*[!=]==?\s*'([^']*)'|indexOf\(\s*'([^']*)'\s*\)/g;
    let m;
    while ((m = re.exec(chunk)) !== null) {
        const field = m[1] || 'text';
        const key = m[2] !== undefined ? m[2] : m[3];
        if (key === undefined || key === '') continue;
        out.push({ field, key });
    }
    return out;
}
function parseFactTypesEnum(src) {
    const enumIdx = src.indexOf('export const FACT_TYPES');
    const at = enumIdx >= 0 ? enumIdx : src.indexOf('FACT_TYPES');
    if (at < 0) return new Map();
    const braceStart = src.indexOf('{', at);
    if (braceStart < 0) return new Map();
    let depth = 0, end = braceStart;
    for (let i = braceStart; i < src.length; i++) {
        const ch = src[i];
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) { end = i; break; } }
    }
    const body = src.slice(braceStart, end);
    const map = new Map();
    const re = /([A-Z][A-Z_0-9]*)\s*:\s*'([^']*)'/g;
    let m;
    while ((m = re.exec(body)) !== null) map.set(m[1], m[2]);
    return map;
}
let CRASH_FLAG = 0;
let CRASH_LINE = '';
const CRASH_RE = /对照器异常|^\s*Error:|throw |台词池缺失|击杀台词池缺失/;
const GROUP_LINE_RE = /^([A-Za-z][A-Za-z0-9_]*)\s*\|\s*(\d+)\s*\|/gm;
const MIN_GROUP_SOURCES = 20;
function scanLedgerGroups() {
    const r = spawnSync(process.execPath, [path.join(root, COMPARER), '--scan-groups'],
        { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    const out = ((r.stdout || '') + '\n' + (r.stderr || ''));
    const seen = new Map();
    const re = new RegExp(GROUP_LINE_RE.source, 'gm');
    let m;
    while ((m = re.exec(out)) !== null) seen.set(m[1], Number(m[2]));
    const crashLine = (out.split('\n').find(l => CRASH_RE.test(l)) || '').trim();
    CRASH_LINE = crashLine.slice(0, 160);
    CRASH_FLAG = crashLine ? 1 : 0;
    return seen;
}
const fails = [];
const notes = [];
const vacuous = [];
const comparerSrc = readIfAbs(path.join(root, COMPARER));
if (!comparerSrc) {
    console.error('❌ 读不到对照器源码：' + COMPARER);
    process.exit(1);
}
const region = sliceContractsRegion(comparerSrc);
const chunks = splitContractChunks(region);
if (!chunks.length) {
    console.error('❌ CONTRACTS 区域没切出任何契约块 —— 对照器结构可能变了');
    process.exit(1);
}
const corpus = collectMainCorpus();
if (!corpus) {
    console.error('❌ 主代码语料为空 —— 目录清单可能变了：' + MAIN_DIRS.join('/'));
    process.exit(1);
}
const enumMap = parseFactTypesEnum(readEnumsSource(root));   // 106 已拆为 114/115/116
const ledgerGroups = scanLedgerGroups();
const groupSources = new Set();
{
    const re = /group\s*:\s*'([^']*)'/g;
    let m;
    while ((m = re.exec(corpus)) !== null) groupSources.add(m[1]);
    const re2 = /recordHpAudit\s*\([^,()]+,\s*'([^']*)'/g;
    while ((m = re2.exec(corpus)) !== null) groupSources.add(m[1]);
}
const THIN_GROUPS_MAX = thinFloorOf(groupSources.size, 'ceil');
const GROUPS_SAMPLE = judgeSample({
    count: ledgerGroups.size, floor: groupSources.size, unit: '个 group', mode: 'ceil',
    source: '--scan-groups'
});
const GROUPS_INSUFFICIENT = GROUPS_SAMPLE.insufficient;
const GROUPS_STATE = GROUPS_SAMPLE.count === 0
    ? '运行时取样 0 个 group'
    : (GROUPS_INSUFFICIENT
        ? `运行时只取样到 ${ledgerGroups.size} 个 group（低于 ${THIN_GROUPS_MAX} 个的薄取样线，`
            + `静态侧主代码里却有 ${groupSources.size} 个 group 字面量）`
        : GROUPS_SAMPLE.detail);
let contractCount = 0;
let keyCount = 0;
let zeroDecl = 0;
let groupChecked = 0;
for (const chunk of chunks) {
    const idm = /id:\s*'([^']+)'/.exec(chunk);
    if (!idm) continue;
    const id = idm[1];
    contractCount++;
    for (const b of extractBindingKeys(chunk)) {
        keyCount++;
        if (corpus.includes(b.key)) continue;
        if (KNOWN_ABSENT_KEYS.includes(b.key)) continue;
        fails.push(`① 契约 ${id} 的绑定键 ${b.field} = '${b.key}' 在主代码全库**零命中**`
            + ' —— 契约绑的键已被改名或撤除 ⇒ 该契约声明侧恒 0、严格比对恒 0，'
            + '守着的账本词条一条都比对不上（"偏差 0"是没得比、不是比过了没偏差）⇒ 真·假绿');
    }
    const ft = new Set();
    const fre = /FACT_TYPES\.([A-Z][A-Z_0-9]*)/g;
    let mm;
    while ((mm = fre.exec(chunk)) !== null) ft.add(mm[1]);
    for (const k of ft) {
        if (!enumMap.has(k)) {
            fails.push(`② 契约 ${id} 引用 FACT_TYPES.${k}，但 infra/56 枚举里没有这一项 —— 引用已失效`);
        }
    }
    const gm = /group\s*:\s*'([^']+)'/.exec(chunk);
    if (gm) {
        const g = gm[1];
        groupChecked++;
        if (!GROUPS_INSUFFICIENT && !ledgerGroups.has(g)) {
            fails.push(`③ 契约 ${id} 绑定的账本 group 「${g}」在标准样本的账本里一次都没出现`
                + ' —— group 被改名/撤除，或该机制本场不出场 ⇒ 实际侧恒空，比对永远比不到东西');
        }
    }
}
if (GROUPS_INSUFFICIENT) {
    if (CRASH_FLAG) {
        vacuous.push(`③ ${groupChecked} 条契约的账本 group 非空校验不成立 —— ${GROUPS_STATE}，`
            + '逐条「一次都没出现」是**取样不足**所致，不是 group 改名/撤除（真因见 ⓪）');
    } else {
        fails.push(`③ 账本 group 取样不足（${GROUPS_STATE}），且未识别到崩溃行`
            + ` —— ${groupChecked} 条契约的 group 此刻大半查不到，既可能是 group 真被改名/撤除，`
            + '也可能是 --scan-groups 取样面塌了**却没崩**（比崩更隐蔽：它会一路报绿）；'
            + '本支与空取样同判为失败，必查，不逐条报以免同根因噪音淹没真因');
    }
}
if (CRASH_FLAG) {
    fails.push('⓪ 对照器本次根本没跑完（异常中断）：' + CRASH_LINE
        + ' —— ③ 的「group 一次都没出现」是**空取样**造成的假诊断（真因是主代码回归，非 group 改名），'
        + '先修对照器崩这一条，再谈绑定键漂移');
}
if (contractCount < MIN_CONTRACTS) {
    fails.push(`⓪ 只切出 ${contractCount} 条契约，低于下限 ${MIN_CONTRACTS} —— 对照器结构可能变了，本自检结果不可信`);
}
if (!fails.length) {
    notes.push(`① ${contractCount} 条契约共 ${keyCount} 个绑定键，逐个到主代码全库核存在性 —— 无一漂移`);
    notes.push(`② 契约引用的 FACT_TYPES 全部存在于 infra/56 枚举（${enumMap.size} 项）`);
    if (!GROUPS_INSUFFICIENT) {
        notes.push(`③ ${groupChecked} 条契约的账本 group 全部在标准样本账本里实测出现过`
            + `（共 ${ledgerGroups.size} 个 group，远高于 ${THIN_GROUPS_MAX} 个的薄取样线）`);
    }
}
{
    if (groupSources.size < MIN_GROUP_SOURCES) {
        fails.push(`④a 主代码里只抽出 ${groupSources.size} 个 group 字面量，低于下限 ${MIN_GROUP_SOURCES} —— `
            + '抽取器已腐烂，「运行时取样坏了」失去对照基准，③ 的空取样收口不再可信（先修本文件）');
    } else {
        notes.push(`④a 静态侧抽出 ${groupSources.size} 个 group 字面量（下限 ${MIN_GROUP_SOURCES}）—— `
            + '可作为「运行时取样是否坏了」的对照基准');
    }
    const synthCrash = '对照器异常： Error: 台词池缺失: 小昭·姊';
    const synthGroup = 'hlsJiuYangHeal | 61 |';
    const okCrash = CRASH_RE.test(synthCrash);
    const okGroup = new RegExp(GROUP_LINE_RE.source, 'gm').test(synthGroup);
    if (!okCrash || !okGroup) {
        fails.push(`④b 合成样本自证失败（崩溃正则${okCrash ? '命中' : '失配'} / `
            + `group 行解析${okGroup ? '命中' : '失配'}）—— 空取样与真改名将无从区分，`
            + '③ 的结论不再可信（先修本文件，不是主代码）');
    } else {
        notes.push('④b 崩溃正则与 group 行解析器在合成样本上均命中 —— 取样不足可与真改名区分');
    }
    const thBad = checkThreshold(GROUPS_SAMPLE);
    if (thBad) {
        fails.push('④c ' + thBad + '（先修门槛来源，不是主代码）');
    } else {
        notes.push(`④c 薄取样门槛 ${THIN_GROUPS_MAX} 个落在合理区间（0 < ${THIN_GROUPS_MAX} < ${groupSources.size}）`
            + ' —— ③ 既不恒错判改名也不恒虚');
    }
    const libBad = selfCheck();
    if (libBad.length) {
        fails.push('④d 取样充分性公共判定器自证未过（' + libBad.join('；') + '）'
            + ' —— tests/_lib/sample-sufficiency.mjs 已腐烂，③ 的结论此刻不可信');
    } else {
        notes.push('④d 取样充分性公共判定器自证通过（三档判定 / 有罪豁免 / 门槛两端）'
            + ' —— ③ 与守卫线②③⑤ 共用同一份口径');
    }
}
for (const n of notes) console.log('  ✅ ' + n);
for (const v of vacuous) console.log('  ⚠️  ' + v);
if (fails.length) {
    console.log(`\n❌ 契约绑定键漂移自检失败 ${fails.length} 项`
        + (vacuous.length ? `（另有 ${vacuous.length} 项因取样不足**不成立**，不计绿也不计红）` : '') + '：');
    for (const f of fails) console.log('  ❌ ' + f);
    process.exit(1);
}
console.log(`\n✅ 契约绑定键漂移自检通过（${notes.length}/${notes.length} 项断言：绑定键存在性 / FACT_TYPES 枚举一致性 / 账本 group 实测非空 / 自证三条）`);
process.exit(0);
