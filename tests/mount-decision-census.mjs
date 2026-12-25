#!/usr/bin/env node
// tests/mount-decision-census.mjs | V1.3.0 | 2026-12-25（看板 #417）
// V1.3.0（2026-12-25 看板 #417）：① 显式豁免登记权级提到自动 lib/alt 之前（否则「公共件/入口」被自动归类吃掉、豁免理由永不显形）；
//   ② 补 9005rule-recipes.js（公共件无 CLI 入口）与 run-all.mjs（编排器自身不可自挂）两条豁免理由；
//   ③ 新增纯函数 cliSelfTestFlag 区分「真 CLI --selftest 入口」与「仅源码字样提及」，把自测闲置桶分成可挂/已豁免两列。
//   只报不判红、判据/退码/CHECKS 分母未动，自证 12→14 条。
// V1.2.0 | 2026-12-25（看板 #397）
// V1.2.0（2026-12-25 看板 #397）：新增「已挂 run-all 未登 8007 打包清单」只读对账桶——解析 run-all 的
//   `script: 'tests/...'` 挂载集与 tools/8007-ai-pack-config.js 的 `../tests/...` 条目做差集，输出未登清单
//   （只报不判红、不改退码）；纯函数 parsePackTests/packMissing + 自证 4 条（漏登命中/齐全 0 命中/咬牙）。
//   背景：#392 挂 run-all 的 mod-source-closure.mjs 一度漏登 8007（已在 8007 V6.2.8 补登，现差集 0）。
// V1.1.0（2026-12-25 看板 #392）：①「公共件」识别面补扫 tests/lib/*.mjs 的被调引用（coverage-ledger.mjs
//   由 tests/lib/coverage-ledger-run.mjs 统一 spawn，旧版只扫 tests/ 顶层互引故误报漏挂）；
//   ② 新增显式豁免登记 EXEMPT（mechanism-coverage.mjs / rng-discipline-check.mjs 逐条写理由），输出单列豁免行；
//   ③ 自证补 2 条（豁免命中不落 leak / 豁免不吞取证命名）。只报不判红、判据/退码口径未动。
// 咬什么：tests/ 顶层的体检脚本越堆越多，但「跑不跑」只靠 run-all 的挂载清单说话。
//   没被 run-all 点名的脚本，除非有人记得手动敲，否则永远不跑——「没跑冒充绿」的温床。
//   但也不能一刀切判红：其中不少是公共件（被别的脚本 import）、独立入口（HTML/工具在调）、
//   一次性取证（case/probe/census）——这些**本来就该不挂**。
//   本件把「未挂」逐个归类并给理由，只把「既非公共件、也非独立入口、也不像一次性取证」的
//   列成「疑似漏挂」，供人一眼挑。
//
// ★ 为什么不判红：挂不挂是人的决策（有的脚本就是只跑一次取证，挂进日常反而是噪声）。
//   本件只做归类与点名，不进 --enforce、不改退码。
//
// 四类判法（顺序即优先级）：
//   ① 公共件 lib      —— 被其他 tests 顶层脚本 import/require
//   ② 独立入口 alt    —— 被 9001 runner / dev-index / tools/ 里的文件按名引用
//   ③ 一次性取证 probe —— 文件名含 case/probe/census/audit/guard/scan/sweep/selftest/selfcheck
//   ④ 疑似漏挂 leak   —— 以上都不是，且没挂 run-all
//   另报：有 --selftest/--selfcheck 开关却没挂的（自测能力闲置）。
//
// 自证：夹具验四类优先级 / lib 优先于 probe / alt 命中 / leak 兜底 + 咬牙把一条公共件删掉引用 ⇒ 掉进 leak。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VER = 'tests/mount-decision-census.mjs V1.3.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

const PROBE_RE = /case|probe|census|audit|guard|scan|sweep|selftest|selfcheck/i;

// 显式豁免登记（2026-12-25 看板 #392）：既非公共件/入口文本引用、文件名又不像取证，
// 但确属「有意不挂 run-all」的件，逐条写清理由，不再落 leak 误报。
const EXEMPT = {
    'mechanism-coverage.mjs': {
        bucket: 'alt',
        reason: '重型引擎跑批普查工具（--verify/--sample/--full，单跑≈35s）；按需手动跑，不进日常跑批',
    },
    'rng-discipline-check.mjs': {
        bucket: 'alt',
        reason: '抽签纪律守卫（回放式，单跑≈6s）；运行期基线漂移待拍板（看板 #202 blocked），现跑 EXIT=1，挂 run-all 会常亮红，故不挂、由孤儿自检普查盯守（看板 #391）',
    },
    // #417：显式豁免须能压过自动 lib/alt 归类，理由才会在普查输出里显形
    '9005rule-recipes.js': {
        bucket: 'lib',
        reason: '规则配方公共件（被 9004static-scan.js 等 import），无 CLI 自测入口；--selftest 字样仅出现在导出函数 selftestRecipeForce 注释/命名里，故不挂 run-all',
    },
    'run-all.mjs': {
        bucket: 'alt',
        reason: '体检编排器自身入口，自挂会递归；--selftest 字样仅出现在 OBSERVES 脚本名/注释里，无自身 CLI 自测开关，故不挂',
    },
};

// #417：真 CLI 自测入口识别——必须在 process.argv 上判断，不能靠源码里出现 --selftest 字样
export function cliSelfTestFlag(src) {
    return /process\.argv\.includes\(\s*['"]--selftest['"]\s*\)|process\.argv\.includes\(\s*['"]--selfcheck['"]\s*\)/.test(String(src || ''));
}

// 纯函数：单条归类。ctx = { mounted:Set, imported:Set, altText:string, exempt?:object }
export function classify(name, ctx) {
    if (ctx.mounted.has(name)) return { bucket: 'mounted', reason: 'run-all 挂载' };
    const ex = ctx.exempt && ctx.exempt[name];
    if (ex) return { bucket: ex.bucket || 'alt', reason: '豁免登记：' + ex.reason };
    if (ctx.imported.has(name)) return { bucket: 'lib', reason: '被其他体检脚本 import/require（公共件）' };
    if (String(ctx.altText || '').includes(name)) return { bucket: 'alt', reason: '被 HTML/工具入口按名引用（独立入口）' };
    if (PROBE_RE.test(name)) return { bucket: 'probe', reason: '文件名即一次性取证/定向用例' };
    return { bucket: 'leak', reason: '非公共件、非入口、非取证命名，且未挂 run-all' };
}

// 2026-12-25 看板 #397：纯函数——解析 8007 打包清单里的 `../tests/...` 条目（相对 tests/ 的路径）
export function parsePackTests(packText) {
    const set = new Set();
    for (const m of String(packText || '').matchAll(/\.\.\/tests\/([^']+)'/g)) set.add(m[1]);
    return set;
}

// 2026-12-25 看板 #397：纯函数——已挂 run-all 的 tests 脚本里，未登 8007 打包清单的差集（只读对账，不判红）
export function packMissing(mounted, packPaths) {
    const pack = packPaths instanceof Set ? packPaths : new Set(packPaths);
    return [...new Set(mounted)].filter(n => !pack.has(n)).sort();
}

// 纯函数：批量归类 + 汇总
export function census(scripts, ctx) {
    const rows = scripts.map(name => ({ name, ...classify(name, ctx) }));
    const by = { mounted: [], lib: [], alt: [], probe: [], leak: [] };
    for (const r of rows) by[r.bucket].push(r.name);
    for (const k of Object.keys(by)) by[k].sort();
    return { rows, by, total: scripts.length };
}

function selfCheck() {
    const rows = [];
    const add = (label, ok, detail) => rows.push({ label, ok: !!ok, detail: detail || '' });
    const ctx = {
        mounted: new Set(['a-check.mjs']),
        imported: new Set(['b-lib.mjs', 'c-case.mjs']),
        altText: 'script src="d-entry.js"'
    };
    add('① 已挂优先', classify('a-check.mjs', ctx).bucket === 'mounted', '');
    add('② 公共件优先于命名', classify('c-case.mjs', ctx).bucket === 'lib', '');
    add('③ 独立入口命中', classify('d-entry.js', ctx).bucket === 'alt', '');
    add('④ 取证命名', classify('e-probe.mjs', ctx).bucket === 'probe', '');
    add('④ 漏挂兜底', classify('f-whatever.mjs', ctx).bucket === 'leak', '');

    const r = census(['a-check.mjs', 'b-lib.mjs', 'd-entry.js', 'e-probe.mjs', 'f-whatever.mjs'], ctx);
    add('⑤ 汇总计数', r.by.mounted.length === 1 && r.by.lib.length === 1 && r.by.alt.length === 1 && r.by.probe.length === 1 && r.by.leak.length === 1, JSON.stringify(r.by));

    // 咬牙：把公共件从 imported 里拿掉，必须从 lib 掉进 probe/leak
    const ctx2 = { mounted: new Set(), imported: new Set(), altText: '' };
    add('⑥ 咬牙：删掉被引用关系必降级', classify('b-lib.mjs', ctx2).bucket === 'leak', '仍判 lib 说明归类恒真');

    // 2026-12-25 #392：豁免登记命中不落 leak、理由带「豁免登记」前缀；且豁免优先 probe 命名但不吞已挂/公共件
    const ctx3 = {
        mounted: new Set(['a-check.mjs']), imported: new Set(), altText: '',
        exempt: { 'g-exempt.mjs': { bucket: 'alt', reason: '人工豁免样例' } },
    };
    add('⑦ 豁免登记命中', classify('g-exempt.mjs', ctx3).bucket === 'alt' && classify('g-exempt.mjs', ctx3).reason.includes('豁免登记'), '');
    add('⑧ 豁免不吞已挂/取证命名', classify('a-check.mjs', ctx3).bucket === 'mounted' && classify('h-probe.mjs', ctx3).bucket === 'probe', '');

    // 2026-12-25 #397：已挂未登 8007 对账桶自证（纯函数夹具：漏登命中 / 齐全 0 命中 / 咬牙）
    const pp = parsePackTests("'../tests/a-check.mjs', '../tests/_lib/x.mjs'");
    add('⑨ 8007 条目解析', pp.has('a-check.mjs') && pp.has('_lib/x.mjs') && pp.size === 2, JSON.stringify([...pp]));
    add('⑩ 漏登命中', packMissing(['a-check.mjs', 'b-lib.mjs'], pp).join(',') === 'b-lib.mjs', '');
    add('⑪ 齐全 0 命中', packMissing(['a-check.mjs'], pp).length === 0, '');
    add('⑫ 咬牙：补登后不复现', packMissing(['a-check.mjs', 'b-lib.mjs'], new Set([...pp, 'b-lib.mjs'])).length === 0, '');

    // 2026-12-25 #417：真 CLI 自测开关 vs 仅源码字样；豁免优先于自动 lib/alt 归类
    add('⑬ 真 CLI 自测开关识别', cliSelfTestFlag("if (process.argv.includes('--selftest')) process.exit(1);")
        && !cliSelfTestFlag('export function selftestRecipeForce() {} // --selftest'), '');
    const ctx4 = {
        mounted: new Set(), imported: new Set(['b-lib.mjs']), altText: 'd-entry.js',
        exempt: { 'b-lib.mjs': { bucket: 'lib', reason: '公共件豁免样例' } },
    };
    add('⑭ 显式豁免压过自动 lib 归类', classify('b-lib.mjs', ctx4).reason.startsWith('豁免登记：'), '');

    const bad = rows.filter(x => !x.ok);
    if (bad.length) {
        console.error('❌ mount-decision-census 自证失败：' + bad.map(x => x.label + ' ' + x.detail).join('；'));
        process.exit(1);
    }
    console.log(`✅ mount-decision-census 自证 ${rows.length}/${rows.length} PASS（VER ${VER}；含咬牙降级显形）`);
}

function main() {
    const testsDir = path.join(ROOT, 'tests');
    const scripts = fs.readdirSync(testsDir).filter(f => /\.(mjs|js)$/.test(f)).sort();
    const src = Object.create(null);
    for (const f of scripts) src[f] = fs.readFileSync(path.join(testsDir, f), 'utf8');

    const runAll = fs.readFileSync(path.join(testsDir, 'run-all.mjs'), 'utf8');
    const mounted = new Set([...runAll.matchAll(/script: 'tests\/([^']+)'/g)].map(m => m[1]));

    // 被其他顶层脚本 import/require（去掉扩展名匹配更稳）；2026-12-25 #392 补扫 tests/lib/*.mjs：
    //   共享调用器（如 coverage-ledger-run.mjs）按文件名 spawn 顶层脚本，旧扫描面看不见 ⇒ 误报漏挂
    const imported = new Set();
    const libSrc = [];
    try {
        const libDir = path.join(testsDir, 'lib');
        for (const f of fs.readdirSync(libDir)) {
            if (/\.(mjs|js)$/.test(f)) libSrc.push(fs.readFileSync(path.join(libDir, f), 'utf8'));
        }
    } catch (e) {}
    for (const f of scripts) {
        const base = f.replace(/\.(mjs|js)$/, '');
        for (const g of scripts) {
            if (g === f) continue;
            const s = src[g];
            if (s.includes("'./" + base + "'") || s.includes('"./' + base + '"')
                || s.includes("'./" + f + "'") || s.includes('"./' + f + '"')) { imported.add(f); break; }
        }
        if (!imported.has(f) && libSrc.some(s => s.includes("'" + f + "'") || s.includes('"' + f + '"'))) imported.add(f);
    }

    // 独立入口：HTML / tools / package.json 里按名引用
    const altParts = [];
    for (const rel of ['tests/9001test-runner.html', 'dev-index.html', 'package.json']) {
        try { altParts.push(fs.readFileSync(path.join(ROOT, rel), 'utf8')); } catch (e) {}
    }
    try {
        for (const f of fs.readdirSync(path.join(ROOT, 'tools'))) {
            if (!/\.(py|mjs|js|html)$/.test(f)) continue;
            try { altParts.push(fs.readFileSync(path.join(ROOT, 'tools', f), 'utf8')); } catch (e) {}
        }
    } catch (e) {}

    const { rows, by, total } = census(scripts, { mounted, imported, altText: altParts.join('\n'), exempt: EXEMPT });
    const withSelftest = rows.filter(r => r.bucket !== 'mounted'
        && /--selftest|--selfcheck/.test(src[r.name] || ''));
    const cliSelftest = withSelftest.filter(r => cliSelfTestFlag(src[r.name]));
    const textOnlySelftest = withSelftest.filter(r => !cliSelfTestFlag(src[r.name]));

    // 2026-12-25 看板 #397：只读对账桶——已挂 run-all 的 tests 脚本是否登记进 8007 打包清单
    let packSet = new Set();
    try { packSet = parsePackTests(fs.readFileSync(path.join(ROOT, 'tools/8007-ai-pack-config.js'), 'utf8')); } catch (e) {}
    const packMiss = packMissing(mounted, packSet);

    console.log('=== 顶层体检脚本「挂载决策」普查 V1.3.0 ===');
    console.log(`顶层脚本 ${total} 个｜已挂 ${by.mounted.length}｜公共件 ${by.lib.length}｜独立入口 ${by.alt.length}｜一次性取证 ${by.probe.length}｜疑似漏挂 ${by.leak.length}`);
    if (by.leak.length) {
        console.log('❗ 疑似漏挂（既非公共件/入口，也不像取证脚本）：');
        for (const n of by.leak) console.log('  · ' + n);
    } else {
        console.log('✅ 未挂的都归了类，没有疑似漏挂');
    }
    const exemptRows = rows.filter(r => r.reason.startsWith('豁免登记：'));
    if (exemptRows.length) {
        console.log(`📝 显式豁免登记 ${exemptRows.length} 条（有意不挂 run-all，逐条理由）：`);
        for (const r of exemptRows) console.log(`  · ${r.name}（${r.bucket}）—— ${r.reason.replace(/^豁免登记：/, '')}`);
    }
    if (withSelftest.length) {
        console.log(`⚠ 有自测开关却未挂 run-all 的 ${withSelftest.length} 条（真 CLI 入口 ${cliSelftest.length} / 仅源码字样 ${textOnlySelftest.length}）：`);
        for (const r of withSelftest) {
            console.log(`  · ${r.name}（${r.bucket}｜${cliSelfTestFlag(src[r.name]) ? '真 CLI 自测入口，可考虑挂 OBSERVES' : '仅源码字样，非可跑开关'}）`);
        }
    }
    console.log(`【已挂未登 8007 打包清单（只读对账）】已挂 run-all ${mounted.size} 项｜8007 tests 条目 ${packSet.size} 项｜未登 ${packMiss.length} 项`);
    if (packMiss.length) {
        console.log('❗ 已挂 run-all 却未登 8007（只报不判红；漏登则 AI 复制包内 run-all 找不到该文件）：');
        for (const n of packMiss) console.log('  · tests/' + n);
    } else {
        console.log('✅ 已挂 run-all 的脚本都已登记 8007 打包清单');
    }
    console.log('本件只归类不判红：挂不挂由人决定，不进 --enforce、不改退码/判据。');
}

if (process.argv.includes('--selftest')) selfCheck();
else main();