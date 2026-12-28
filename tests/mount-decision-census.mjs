#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/mount-decision-census.mjs V1.3.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PROBE_RE = /case|probe|census|audit|guard|scan|sweep|selftest|selfcheck/i;
const EXEMPT = {
    'mechanism-coverage.mjs': {
        bucket: 'alt',
        reason: '重型引擎跑批普查工具（--verify/--sample/--full，单跑≈35s）；按需手动跑，不进日常跑批',
    },
    'rng-discipline-check.mjs': {
        bucket: 'alt',
        reason: '抽签纪律守卫（回放式，单跑≈6s）；运行期基线漂移待拍板（看板 #202 blocked），现跑 EXIT=1，挂 run-all 会常亮红，故不挂、由孤儿自检普查盯守（看板 #391）',
    },
    '9005rule-recipes.js': {
        bucket: 'lib',
        reason: '规则配方公共件（被 9004static-scan.js 等 import），无 CLI 自测入口；--selftest 字样仅出现在导出函数 selftestRecipeForce 注释/命名里，故不挂 run-all',
    },
    'run-all.mjs': {
        bucket: 'alt',
        reason: '体检编排器自身入口，自挂会递归；--selftest 字样仅出现在 OBSERVES 脚本名/注释里，无自身 CLI 自测开关，故不挂',
    },
};
export function cliSelfTestFlag(src) {
    return /process\.argv\.includes\(\s*['"]--selftest['"]\s*\)|process\.argv\.includes\(\s*['"]--selfcheck['"]\s*\)/.test(String(src || ''));
}
export function classify(name, ctx) {
    if (ctx.mounted.has(name)) return { bucket: 'mounted', reason: 'run-all 挂载' };
    const ex = ctx.exempt && ctx.exempt[name];
    if (ex) return { bucket: ex.bucket || 'alt', reason: '豁免登记：' + ex.reason };
    if (ctx.imported.has(name)) return { bucket: 'lib', reason: '被其他体检脚本 import/require（公共件）' };
    if (String(ctx.altText || '').includes(name)) return { bucket: 'alt', reason: '被 HTML/工具入口按名引用（独立入口）' };
    if (PROBE_RE.test(name)) return { bucket: 'probe', reason: '文件名即一次性取证/定向用例' };
    return { bucket: 'leak', reason: '非公共件、非入口、非取证命名，且未挂 run-all' };
}
export function parsePackTests(packText) {
    const set = new Set();
    for (const m of String(packText || '').matchAll(/\.\.\/tests\/([^']+)'/g)) set.add(m[1]);
    return set;
}
export function packMissing(mounted, packPaths) {
    const pack = packPaths instanceof Set ? packPaths : new Set(packPaths);
    return [...new Set(mounted)].filter(n => !pack.has(n)).sort();
}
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
    const ctx2 = { mounted: new Set(), imported: new Set(), altText: '' };
    add('⑥ 咬牙：删掉被引用关系必降级', classify('b-lib.mjs', ctx2).bucket === 'leak', '仍判 lib 说明归类恒真');
    const ctx3 = {
        mounted: new Set(['a-check.mjs']), imported: new Set(), altText: '',
        exempt: { 'g-exempt.mjs': { bucket: 'alt', reason: '人工豁免样例' } },
    };
    add('⑦ 豁免登记命中', classify('g-exempt.mjs', ctx3).bucket === 'alt' && classify('g-exempt.mjs', ctx3).reason.includes('豁免登记'), '');
    add('⑧ 豁免不吞已挂/取证命名', classify('a-check.mjs', ctx3).bucket === 'mounted' && classify('h-probe.mjs', ctx3).bucket === 'probe', '');
    const pp = parsePackTests("'../tests/a-check.mjs', '../tests/_lib/x.mjs'");
    add('⑨ 8007 条目解析', pp.has('a-check.mjs') && pp.has('_lib/x.mjs') && pp.size === 2, JSON.stringify([...pp]));
    add('⑩ 漏登命中', packMissing(['a-check.mjs', 'b-lib.mjs'], pp).join(',') === 'b-lib.mjs', '');
    add('⑪ 齐全 0 命中', packMissing(['a-check.mjs'], pp).length === 0, '');
    add('⑫ 咬牙：补登后不复现', packMissing(['a-check.mjs', 'b-lib.mjs'], new Set([...pp, 'b-lib.mjs'])).length === 0, '');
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
