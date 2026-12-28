#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/meaning-coverage-census.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
export function matched(name, keys) {
    return keys.some(k => String(name).includes(k));
}
export function census(input) {
    const checkNames = (input.checkNames || []).slice();
    const keys = (input.keys || []).slice();
    const baseline = new Set(input.baseline || []);
    const uncovered = checkNames.filter(n => !matched(n, keys)).sort();
    const deadKeys = keys.filter(k => !checkNames.some(n => matched(n, [k]))).sort();
    const fresh = uncovered.filter(n => !baseline.has(n));
    const covered = checkNames.length - uncovered.length;
    return {
        total: checkNames.length,
        covered,
        uncovered,
        deadKeys,
        fresh,
        rate: checkNames.length ? covered / checkNames.length : 1
    };
}
function selfCheck() {
    const rows = [];
    const add = (label, ok, detail) => rows.push({ label, ok: !!ok, detail: detail || '' });
    add('① 子串命中', matched('规则号段/归属对账', ['规则号段']) === true, '');
    add('① 不命中', matched('无头冒烟', ['规则号段']) === false, '');
    const r = census({
        checkNames: ['甲检查', '乙检查', '丙检查'],
        keys: ['甲'],
        baseline: ['乙检查']
    });
    add('② 未覆盖算准', r.uncovered.join(',') === '丙检查,乙检查', r.uncovered.join(','));
    add('② 覆盖率算准', r.covered === 1 && Math.abs(r.rate - 1 / 3) < 1e-9, JSON.stringify({ c: r.covered, rate: r.rate }));
    add('② 相对基线新增只列丙', r.fresh.length === 1 && r.fresh[0] === '丙检查', r.fresh.join(','));
    add('③ 死 key 显形', census({ checkNames: ['甲'], keys: ['甲', '丁'] }).deadKeys.join(',') === '丁', '');
    add('③ 无死 key 时为空', census({ checkNames: ['甲'], keys: ['甲'] }).deadKeys.length === 0, '');
    const bite = census({ checkNames: ['甲检查'], keys: [], baseline: [] });
    add('④ 咬牙：删文案必显形', bite.uncovered.length === 1 && bite.rate === 0, JSON.stringify(bite));
    const bad = rows.filter(x => !x.ok);
    if (bad.length) {
        console.error('❌ meaning-coverage-census 自证失败：' + bad.map(x => x.label + ' ' + x.detail).join('；'));
        process.exit(1);
    }
    console.log(`✅ meaning-coverage-census 自证 ${rows.length}/${rows.length} PASS（VER ${VER}；含咬牙删文案显形）`);
}
function main() {
    const oneClick = fs.readFileSync(path.join(ROOT, 'tests', 'one-click-health.mjs'), 'utf8');
    const block = oneClick.match(/const MEANING = \{[\s\S]*?\n\};/);
    if (!block) {
        console.error('❌ 解析不到 MEANING 表（one-click-health.mjs 结构变了），本件结论不可用');
        process.exit(2);
    }
    const keys = [...block[0].matchAll(/^\s*'([^']+)':\s*\{/gm)].map(m => m[1]);
    const ra = fs.readFileSync(path.join(ROOT, 'tests', 'run-all.mjs'), 'utf8');
    const checkNames = [...ra.matchAll(/\{ name: '([^']+)'/g)].map(m => m[1]);
    let baseline = [];
    const bp = path.join(ROOT, 'tests', '_registry', 'meaning-coverage-baseline.json');
    try { baseline = JSON.parse(fs.readFileSync(bp, 'utf8')).uncovered || []; } catch (e) { baseline = []; }
    const r = census({ checkNames, keys, baseline });
    console.log('=== 一键报告「人话翻译」覆盖率普查 V1.0.0 ===');
    console.log(`检查名 ${r.total} 条｜有文案 ${r.covered}｜未覆盖 ${r.uncovered.length}（覆盖率 ${(r.rate * 100).toFixed(1)}%）｜死 key ${r.deadKeys.length}｜基线 ${baseline.length}`);
    if (r.deadKeys.length) console.log('❗ 死 key（命中不了任何检查名）：' + r.deadKeys.join(' / '));
    if (r.uncovered.length) {
        console.log('未覆盖清单（真红时翻成「其他」）：');
        for (const n of r.uncovered) console.log('  · ' + n);
    } else {
        console.log('✅ 全部检查名都有文案');
    }
    if (r.fresh.length) {
        console.log(`⚠ 相对基线新增未覆盖 ${r.fresh.length} 条（新检查项别掉进「其他」）：`);
        for (const n of r.fresh) console.log('  + ' + n);
    } else {
        console.log('相对基线无新增未覆盖');
    }
    console.log('本件只报缺口与增量、不判红；补文案由人决定（每条须读对应脚本头部）。');
}
if (process.argv.includes('--selftest')) selfCheck();
else main();
