#!/usr/bin/env node
import { readFileSync, existsSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { runLedger } from './lib/coverage-ledger-run.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
import { lexCleanCore } from './_lib/js-lex-core.js';
export const VER = 'tests/mech-shared-kw-357-case.mjs V1.3.1';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
warnIfDirty(_wtg, { label: 'mech-shared-kw-357-case', maxShow: 6 }); // 主线约定：只警告不 exit（本仓无 exitDirtyByGuard，跨线依赖不搬）
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));
const stripComments = lexCleanCore;
const countKw = (text, kws) => kws.reduce((n, kw) => n + (text.split(kw).length - 1), 0);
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
{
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
{
    const pos = buildRows([
        { id: 'q', name: '庚', scan: ['庚', '共用'] },
        { id: 'r', name: '辛', scan: ['辛', '共用'] },
    ], 'const s = "共用"; const u = "辛";\n', 'const t = "共用";\n');
    const posRep = kwReport(pos, [{ code: '' }]).find((x) => x.id === 'q');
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
let realOut = '';
{
    const run = runLedger();
    realOut = (run.stdout || '') + (run.stderr || '');
    check('K357h 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    check('K357h 真树共享组 = 1 组且为 玄冥→鹿杖客/鹤笔翁', /共享识别词（第 357 轮新增，观察桶；一个证据同时撑多项机制）：1 组玄冥→鹿杖客\/鹤笔翁/.test(realOut),
        (realOut.match(/共享识别词.*/) || ['(无)'])[0].slice(0, 80));
    check('K357h 真树鹿杖客/鹤笔翁本名占比偏低（分母按所在树重录，判据=有共用词且本名<1/4）',
        /鹿杖客\(2\/18=0\.11/.test(realOut) && /鹤笔翁\(4\/20=0\.20/.test(realOut),
        (realOut.match(/本名占比偏低.*/) || ['(无)'])[0].slice(0, 80));
    check('K357h 真树落点 9 项且在报告里显形', /命中落点（第 357 轮新增，观察桶；坐标有效但本模块代码零命中 = 覆盖不来自登记源文件）：9 项/.test(realOut),
        (realOut.match(/命中落点.*/) || ['(无)'])[0].slice(0, 60));
    check('K357h 真树借来的覆盖为「无」（只剩偏低桶，判据没有把偏低误报成借来）',
        /其中「借来的覆盖」（本名在规则文件里 0 命中 \+ 有共用词 \+ 该项为 full ⇒ 规则侧全靠共用词撑）：无/.test(realOut));
}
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




