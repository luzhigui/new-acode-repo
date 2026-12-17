#!/usr/bin/env node
// tests/mech-shared-kw-357-case.mjs | V1.2.0 | 2026-12-13 夜间第 357 轮 · 2026-12-17 第212轮快照重录 · 第205轮：头注释落点 12→9 文案跟随
// 咬什么：357 轮把「共享识别词」「本名占比」「命中落点」三件做成可复算读数（观察桶，均不判红）。
//   由头是 356 §7 下轮优先③：「鹿杖客与鹤笔翁靠同一个『玄冥』拿契约命中，可量 42 项里有多少对机制共用同一个识别词」。
//   本轮量到底：那一处契约侧代码命中是 stat-decl 的 XUAN_MING_DOT（二老共用的中毒 DoT），不是两人的招式。
//
// 为什么必须固定输入：这三件都吃「树现状」（多一个同名词、多一行命中就翻数）。只读真树的话，期望值随树漂，
//   分不清是判据坏了还是树变了。固定输入把「判据行为」与「树现状」切开；真树那一路只证明「判据真接上了」。
//
// 牙（每条都能独立变红）：
//   K357a 共用词只在两项都登记时成组；只有一项登记 ⇒ 不成组（不能把单侧同名算成共享）
//   K357b 三项共用同一词 ⇒ 一组三角，成员列全（不是只记前两项）
//   K357c 本名占比：本名 0 命中 ⇒ 借来；本名 >0 但占比 < 1/4 ⇒ 进「偏低」桶；占比 ≥1/4 ⇒ 两桶都不进
//   K357d 「借来的覆盖」要求 full：partial 项即使本名 0 命中也不算借来（覆盖本来就不全）
//   K357e 命中落点：本模块代码零命中但别处有命中 ⇒ 进落点桶（来源不在登记源文件）
//   K357f 命中落点：本模块代码有命中 ⇒ 不进落点桶（不能把正常项也报出来）★反向
//   K357g 落点桶只数代码命中：本模块只在注释里提到不算命中（与 356 去注释口径一致）
//   K357h 真树端到端：共享组 1 组（玄冥→鹿杖客/鹤笔翁）、鹿杖客本名占比 2/18、鹤笔翁 4/20、落点 9 项
//     （分母按所在树重录；第360轮 main 实测值，夜间树原为 1/15、3/17。观测值可随树变，判据「有共用词且本名<1/4」不变）
//   K357i 落地证据：两处版本一致且不低于 V1.4.0、三桶真接进报告、三桶都不进 --enforce 判定
//   K357j 反向对照：同一棵固定树，去掉共用词那一项后不再成组 —— 口径差不是空话
//

import { readFileSync, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/mech-shared-kw-357-case.mjs V1.2.0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
warnIfDirty(_wtg, { label: 'mech-shared-kw-357-case', maxShow: 6 }); // 主线约定：只警告不 exit（本仓无 exitDirtyByGuard，跨线依赖不搬）

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 判据复刻（与 coverage-ledger.mjs §3b/§3c 一字对应） ----------
const stripComments = (src) => {
    let out = '';
    let i = 0;
    let st = 0;
    let quote = null;
    while (i < src.length) {
        const c = src[i];
        const n = src[i + 1];
        if (st === 0) {
            if (quote) {
                out += c;
                if (c === '\\') { out += n === undefined ? '' : n; i += 2; continue; }
                if (c === quote) quote = null;
                i += 1; continue;
            }
            if (c === '"' || c === "'" || c === '`') { quote = c; out += c; i += 1; continue; }
            if (c === '/' && n === '/') { st = 1; i += 2; continue; }
            if (c === '/' && n === '*') { st = 2; i += 2; continue; }
            out += c; i += 1; continue;
        }
        if (st === 1) { if (c === '\n') { st = 0; out += c; } i += 1; continue; }
        if (c === '*' && n === '/') { st = 0; i += 2; continue; }
        i += 1;
    }
    return out;
};
const countKw = (text, kws) => kws.reduce((n, kw) => n + (text.split(kw).length - 1), 0);

// 行结构：{ id, name, kws, ruleHit, contractHit, status, module }
const buildRows = (mechs, ruleText, declText) => mechs.map((m) => {
    const kws = (m.scan && m.scan.length ? m.scan : [m.name]);
    const ruleHit = countKw(stripComments(ruleText), kws);
    const contractHit = countKw(stripComments(declText), kws);
    const status = ruleHit > 0 && contractHit > 0 ? 'full' : ruleHit > 0 || contractHit > 0 ? 'partial' : 'none';
    return { ...m, kws, ruleHit, contractHit, status };
});

const sharedGroups = (rows) => {
    const byWord = new Map();
    for (const r of rows) for (const w of r.kws) byWord.set(w, (byWord.get(w) || []).concat(r.id));
    const out = [];
    for (const [w, ids] of byWord) {
        const uniq = [...new Set(ids)];
        if (uniq.length < 2) continue;
        out.push({ word: w, ids: uniq, names: uniq.map((id) => rows.find((r) => r.id === id).name) });
    }
    return out.sort((a, b) => a.word.localeCompare(b.word));
};

const kwReport = (rows, ruleFiles) => {
    const ids = new Map();
    for (const g of sharedGroups(rows)) ids.set(g.word, g.ids);
    return rows.map((r) => {
        const shared = r.kws.filter((w) => ids.has(w));
        const exclusive = r.kws.filter((w) => !ids.has(w));
        const body = r.name.replace(/·.*$/, '');
        const ownRuleHit = ruleFiles.reduce((n, f) => n + (stripComments(f.code).split(body).length - 1), 0);
        const ownShare = r.ruleHit > 0 ? ownRuleHit / r.ruleHit : null;
        const borrowed = r.status === 'full' && shared.length > 0 && ownRuleHit === 0;
        const thin = r.status === 'full' && shared.length > 0 && ownRuleHit > 0 && ownShare != null && ownShare < 0.25;
        return { ...r, shared, exclusive, ownRuleHit, ownShare, borrowed, thin };
    });
};

const landing = (rows, moduleText) => rows.map((r) => {
    const inModule = countKw(stripComments(moduleText(r.module)), r.kws);
    return { id: r.id, name: r.name, inModule, covered: r.ruleHit > 0 || r.contractHit > 0 };
}).filter((x) => x.inModule === 0 && x.covered);

// ---------- K357a：两项登记同一词才成组 ----------
{
    const two = buildRows([
        { id: 'a', name: '甲', scan: ['玄冥'] },
        { id: 'b', name: '乙', scan: ['玄冥'] },
    ], 'const x = 1;\n', 'const y = 1;\n');
    const one = buildRows([{ id: 'a', name: '甲', scan: ['玄冥'] }], 'const x = 1;\n', 'const y = 1;\n');
    check('K357a 共用词两项都登记 ⇒ 成组；只一项登记 ⇒ 不成组',
        sharedGroups(two).length === 1 && sharedGroups(two)[0].ids.length === 2 && sharedGroups(one).length === 0,
        `two=${sharedGroups(two).length} one=${sharedGroups(one).length}`);
}

// ---------- K357b：三项共用 ⇒ 成员列全 ----------
{
    const three = buildRows([
        { id: 'a', name: '甲', scan: ['玄冥'] },
        { id: 'b', name: '乙', scan: ['玄冥'] },
        { id: 'c', name: '丙', scan: ['玄冥'] },
    ], '', '');
    const g = sharedGroups(three);
    check('K357b 三项共用同一词 ⇒ 一组三角、成员 3 个（不是只记前两项）',
        g.length === 1 && g[0].ids.length === 3 && g[0].names.join('') === '甲乙丙', JSON.stringify(g));
}

// ---------- K357c：本名占比（偏低档） ----------
{
    // 四行都 full：规则侧与契约侧都含「共用」（共用 5 次）；甲额外含 1 次本名，乙额外含 2 次
    const ruleText = 'const a = "共用"; const b = "共用"; const c = "共用"; const d = "共用"; const e = "共用";\n'
        + 'const f = "甲";\n';
    const declText = 'const g = "共用"; const h = "共用"; const i = "共用"; const j = "共用"; const k = "共用";\n';
    const rows = buildRows([
        { id: 'a', name: '甲', scan: ['甲', '共用'] },
        { id: 'b', name: '乙', scan: ['乙', '共用'] },
        { id: 'c', name: '丙', scan: ['丙', '共用'] },
    ], ruleText, declText);
    const ruleFiles = [
        { code: 'const a1 = "共用"; const a2 = "共用"; const a3 = "共用"; const a4 = "共用"; const a5 = "共用";\n' },
        { code: 'const x = "甲";\n' },                 // 甲 本名 1 / 规则侧 6 ⇒ 0.17 偏低
        { code: 'const y = "乙"; const z = "乙";\n' }, // 乙 本名 2 / 规则侧 5 ⇒ 0.40 不偏低
        { code: '' },                                   // 丙 本名 0 ⇒ ownRuleHit 0（借来由 K357d 判）
    ];
    const rep = kwReport(rows, ruleFiles);
    const by = (id) => rep.find((r) => r.id === id);
    check('K357c 本名 1/6 ⇒ 偏低；本名 2/5 ⇒ 不偏低；本名 0 ⇒ ownRuleHit 0',
        by('a').status === 'full' && by('a').thin === true && by('a').borrowed === false
        && by('b').thin === false && by('b').borrowed === false
        && by('c').ownRuleHit === 0 && by('c').thin === false,
        `a=${by('a').ownShare} thin=${by('a').thin} b=${by('b').ownShare} thin=${by('b').thin} c.own=${by('c').ownRuleHit}`);
}

// ---------- K357d：借来的覆盖要求 full ----------
{
    // 正例：两侧都有命中（full）+ 有共用词（必须两项都登记才成组）+ 本名在规则文件里 0 命中 ⇒ 判借来
    const pos = buildRows([
        { id: 'q', name: '庚', scan: ['庚', '共用'] },
        { id: 'r', name: '辛', scan: ['辛', '共用'] },
    ], 'const s = "共用"; const u = "辛";\n', 'const t = "共用";\n');
    const posRep = kwReport(pos, [{ code: '' }]).find((x) => x.id === 'q');
    // 反例：只有规则侧命中（partial）⇒ 即使本名 0 命中也不算借来
    const neg = buildRows([
        { id: 'p', name: '戊', scan: ['戊', '共用'] },
        { id: 'r2', name: '己', scan: ['己', '共用'] },
    ], 'const s = "共用"; const u = "己";\n', 'const t = 1;\n');
    const negRep = kwReport(neg, [{ code: '' }]).find((x) => x.id === 'p');
    check('K357d 借来的覆盖要求 full：full+本名 0 ⇒ 判借来；partial+本名 0 ⇒ 不判借来',
        posRep.status === 'full' && posRep.ownRuleHit === 0 && posRep.borrowed === true
        && negRep.status === 'partial' && negRep.borrowed === false,
        `pos=${posRep.status}/${posRep.borrowed} neg=${negRep.status}/${negRep.borrowed}`);
}

// ---------- K357e / K357f / K357g：命中落点 ----------
{
    const rows = buildRows([
        { id: 'a', name: '甲', scan: ['甲', '寒毒'], module: 'modules/aaa.js' },
        { id: 'b', name: '乙', scan: ['乙', '蝶变'], module: 'modules/bbb.js' },
        { id: 'c', name: '丙', scan: ['丙', '乾坤'], module: 'modules/ccc.js' },
    ], 'const r1 = "甲"; const r2 = "寒毒"; const r3 = "乙"; const r4 = "蝶变"; const r5 = "丙"; const r6 = "乾坤";\n', 'const q = 1;\n');
    const modText = (p) => {
        if (p === 'modules/aaa.js') return '// 寒毒 只在这行注释里\nconst z = 1;\n'; // 仅注释 ⇒ 本模块 0 命中 ⇒ 进落点桶
        if (p === 'modules/bbb.js') return 'const k = "蝶变";\n';                        // 本模块真命中 ⇒ 不进
        if (p === 'modules/ccc.js') return 'const k = "坤乾";\n';                        // 本模块 0 命中（"乾坤" 不在）⇒ 进
        return '';
    };
    const L = landing(rows, modText);
    check('K357e 本模块零命中但别处有 ⇒ 进落点桶', L.some((x) => x.id === 'a') && L.some((x) => x.id === 'c'), JSON.stringify(L.map((x) => x.id)));
    check('K357f 本模块有命中 ⇒ 不进落点桶（反向，不能把正常项也报出来）', !L.some((x) => x.id === 'b'));
    check('K357g 落点桶只数代码命中：本模块只在注释里提到不算命中（与 356 去注释口径一致）',
        L.find((x) => x.id === 'a') && L.find((x) => x.id === 'a').inModule === 0);
}

// ---------- K357h：真树端到端 ----------
let realOut = '';
{
    const run = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs')], { encoding: 'utf8', cwd: ROOT });
    realOut = (run.stdout || '') + (run.stderr || '');
    check('K357h 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    check('K357h 真树共享组 = 1 组且为 玄冥→鹿杖客/鹤笔翁', /共享识别词（第 357 轮新增，观察桶；一个证据同时撑多项机制）：1 组玄冥→鹿杖客\/鹤笔翁/.test(realOut),
        (realOut.match(/共享识别词.*/) || ['(无)'])[0].slice(0, 80));
    // 主线融合（第360轮）：真树快照按 main 现状重录——main 树含 9000+ 号段定向规则，规则侧命中分母比夜间树大
    //   （鹿杖客 2/18、鹤笔翁 4/20），与夜间树的 1/15、3/17 不同。这是对「树现状」的观测，不是判据；判据逻辑一字未动。
    check('K357h 真树鹿杖客/鹤笔翁本名占比偏低（分母按所在树重录，判据=有共用词且本名<1/4）',
        /鹿杖客\(2\/18=0\.11/.test(realOut) && /鹤笔翁\(4\/20=0\.20/.test(realOut),
        (realOut.match(/本名占比偏低.*/) || ['(无)'])[0].slice(0, 80));
    // 快照随 main 树重录（§6.9）：第204轮把「本模块零命中」12 项归位 3 项 → 真树落点 12→9，判据口径不动。
    check('K357h 真树落点 9 项且在报告里显形', /命中落点（第 357 轮新增，观察桶；坐标有效但本模块代码零命中 = 覆盖不来自登记源文件）：9 项/.test(realOut),
        (realOut.match(/命中落点.*/) || ['(无)'])[0].slice(0, 60));
    check('K357h 真树借来的覆盖为「无」（只剩偏低桶，判据没有把偏低误报成借来）',
        /其中「借来的覆盖」（本名在规则文件里 0 命中 \+ 有共用词 \+ 该项为 full ⇒ 规则侧全靠共用词撑）：无/.test(realOut));
}

// ---------- K357i：落地证据 ----------
{
    const cl = read('tests/coverage-ledger.mjs');
    const key = (m2) => (Array.isArray(m2) && m2.length ? Number(m2[1]) * 1e6 + Number(m2[2]) * 1e3 + Number(m2[3]) : -1);
    const hdr = cl.match(/^\/\/ tests\/coverage-ledger\.mjs — 体检覆盖总账 V(\d+)\.(\d+)\.(\d+)/);
    const out = cl.match(/=== 体检覆盖总账 V(\d+)\.(\d+)\.(\d+) ===/);
    check('K357i 两处版本一致且不低于 V1.4.0', hdr && out && key(hdr) === key(out) && key(hdr) >= 1004000,
        `hdr=${hdr ? hdr[0] : '?'} out=${out ? out[0] : '?'}`);
    check('K357i 三桶真接进报告（不是算了不印）',
        /line\(`  共享识别词/.test(cl) && /line\(`  本名占比偏低/.test(cl) && /line\(`  命中落点/.test(cl));
    check('K357i 三桶都不进 --enforce 判定（观察桶不判红）',
        !/if \(ENFORCE && \([^)]*borrowedCoverage/.test(cl) && !/if \(ENFORCE && \([^)]*thinOwnShare/.test(cl) && !/if \(ENFORCE && \([^)]*moduleZeroHit/.test(cl));
    check('K357i 文件里留了第 357 轮说明', cl.includes('第 357 轮'));
}

// ---------- K357j：反向对照 ----------
{
    const both = buildRows([
        { id: 'a', name: '甲', scan: ['玄冥'] },
        { id: 'b', name: '乙', scan: ['玄冥'] },
    ], '', '');
    const single = buildRows([
        { id: 'a', name: '甲', scan: ['玄冥'] },
        { id: 'b', name: '乙', scan: ['寒毒'] },
    ], '', '');
    check('K357j 同一棵固定树只是把乙的词改掉 ⇒ 不再成组（判据真读了词表，不是常量）',
        sharedGroups(both).length === 1 && sharedGroups(single).length === 0);
}

// ---------- 输出 ----------
console.log('==== 共享识别词/本名占比/命中落点自证（第 357 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 共享识别词自证 ' + oks.length + '/' + total + '，'
        + fails.length + ' 条不成立：三桶被写松 / 写反 / 或渗进 --enforce 判红');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 共享识别词自证 ' + oks.length + '/' + total
        + '（成组 2 · 占比 1 · 借来 1 · 落点 3 · 真树 5 · 落地 4 · 反向 1）');
}
