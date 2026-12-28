#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/doc-drift-census.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const cmpVer = (a, b) => {
    const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    }
    return 0;
};
export function leadingVersions(text) {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) {
        const m = String(line).match(/^\/\/\s*V(\d+\.\d+\.\d+)/);
        if (!m) { if (/^\s*\/\//.test(line)) continue; else break; }
        out.push(m[1]);
    }
    return out;
}
export function versionRegression(versions) {
    if (!versions.length) return null;
    const max = versions.reduce((m, v) => cmpVer(v, m) > 0 ? v : m, versions[0]);
    if (cmpVer(versions[0], max) < 0) return { prev: max, cur: versions[0], index: 0 };
    return null;
}
export function statedBytes(text) {
    for (const line of String(text || '').split(/\r?\n/).slice(0, 20)) {
        if (!/^\s*\/\//.test(line)) break;
        const m = line.match(/~(\d+)\s*bytes/);
        if (m) return Number(m[1]);
    }
    return null;
}
export function domainCount(text, jsonObj) {
    const m = String(text || '').match(/(\d+)\s*大机制域/);
    const stated = m ? Number(m[1]) : null;
    const ids = (jsonObj && jsonObj.domains || []).map(d => String(d.id || '')).filter(x => /^D\d+$/.test(x));
    const actual = ids.reduce((mx, x) => Math.max(mx, Number(x.slice(1))), 0);
    return { stated, actual };
}
export function statedRuleCounts(texts) {
    const out = [];
    for (const [src, text] of texts) {
        const lines = String(text || '').split(/\r?\n/);
        for (const line of lines) {
            const m = String(line).match(/装载中[（(](\d+)\s*条[）)]|在册\s*(\d+)\s*条规则|共\s*(\d+)\s*条规则/);
            if (m) { out.push({ src, stated: Number(m[1] || m[2] || m[3]) }); break; }
        }
    }
    return out;
}
function selfCheck() {
    const rows = [];
    const add = (label, ok, detail) => rows.push({ label, ok, detail });
    add('V①-a 首行即最新不报', versionRegression(['1.71.0', '1.70.0', '1.69.0']) === null, '');
    const reg = versionRegression(['1.69.0', '1.71.0', '1.70.0']);
    add('V①-b 首行非最新显形', !!reg && reg.prev === '1.71.0' && reg.cur === '1.69.0', JSON.stringify(reg));
    add('V②-a 首部注记读出', statedBytes('// f | ~4400 bytes | V1.0.0\n// x\nconst a=1;') === 4400, '');
    add('V②-b 无注记跳过不硬报', statedBytes('// f | V1.0.0\nconst a=1;') === null, '');
    add('V②-c 历史内嵌注记不纳入', statedBytes('const a=1;\n// ~999 bytes 历史\n') === null, '');
    const d = domainCount('note":"体检 9 大机制域的唯一边界表', { domains: [{ id: 'D1' }, { id: 'D15' }] });
    add('V③ 域数 9 vs 15', d.stated === 9 && d.actual === 15, JSON.stringify(d));
    const rc = statedRuleCounts([['a.html', '装载中（160 条）…'], ['b.md', '2 条规则报失败、24 条规则逐条一致'], ['c.md', '在册 173 条规则']]);
    add('V④-a 总数声明抽取(只认2条)', rc.length === 2 && rc[0].stated === 160 && rc[1].stated === 173, JSON.stringify(rc));
    add('V④-b 叙述数字不误抓', !rc.some(r => r.stated === 2 || r.stated === 24), JSON.stringify(rc));
    const lv = leadingVersions('// V1.0.0 a\n// V1.2.0 b\nconst x = "// V9.9.9";\n// V8.0.0 历史\n');
    add('V⑤ 首部版本序列遇代码停', lv.length === 2 && lv[0] === '1.0.0' && lv[1] === '1.2.0', JSON.stringify(lv));
    const bite = versionRegression(['1.5.0', '2.0.0', '1.0.0']);
    add('V⑥ 咬牙：首行换成非最新必显形', !!bite && bite.cur === '1.5.0' && bite.prev === '2.0.0', JSON.stringify(bite));
    const bad = rows.filter(r => !r.ok);
    if (bad.length) {
        console.error('❌ doc-drift-census 自证失败：' + bad.map(r => r.label + ' ' + r.detail).join('；'));
        process.exit(1);
    }
    console.log(`✅ doc-drift-census 自证 ${rows.length}/${rows.length} PASS（VER ${VER}；含咬牙倒挂显形）`);
}
function main() {
    const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const findings = [];
    const ra = read('tests/run-all.mjs');
    const vers = leadingVersions(ra);
    const reg = versionRegression(vers);
    if (reg) findings.push({ item: 'run-all 头注释首行不是最新版本', detail: `首行 V${reg.cur}，但序列里有更高的 V${reg.prev}（最新应排最前）`, evidence: 'tests/run-all.mjs 首部' });
    const sb = statedBytes(ra);
    if (sb !== null) {
        const actual = Buffer.byteLength(ra, 'utf8');
        if (Math.abs(sb - actual) > actual * 0.5) findings.push({ item: 'run-all 字节注记与实物差过大', detail: `注记 ${sb} vs 实际 ${actual}`, evidence: 'tests/run-all.mjs 首部' });
    }
    const domRaw = read('tests/_registry/domains.json');
    const dom = JSON.parse(domRaw);
    const dc = domainCount(domRaw, dom);
    if (dc.stated !== null && dc.stated !== dc.actual) findings.push({ item: 'domains.json 域数注记与实物不符', detail: `note 称 ${dc.stated} 域，实际 D${dc.actual}`, evidence: 'tests/_registry/domains.json note' });
    const ruleCount = fs.readdirSync(path.join(ROOT, 'tests', 'health-rules')).filter(f => f.endsWith('.js')).length;
    const texts = [];
    try { texts.push(['tests/9001test-runner.html', read('tests/9001test-runner.html')]); } catch (e) {}
    for (const r of statedRuleCounts(texts)) {
        if (r.stated !== ruleCount) findings.push({ item: '规则条数注记与实物不符', detail: `${r.src} 写 ${r.stated} 条，实际 health-rules/*.js ${ruleCount} 个`, evidence: r.src });
    }
    console.log('=== 体检文案/版本登记与实物漂移普查 V1.0.0 ===');
    console.log(`首部版本序列：${vers.join(' → ')}；域表 ${dc.stated}→实际 D${dc.actual}；规则实数 ${ruleCount}；字节注记 ${sb === null ? '无（跳过）' : sb}`);
    if (findings.length === 0) {
        console.log('✅ 未发现文案/实物漂移（或无可比注记）');
    } else {
        console.log(`⚠ 发现 ${findings.length} 处文案/实物漂移（只报不判红、不改判据）：`);
        for (const f of findings) console.log(`  · ${f.item}：${f.detail}  [${f.evidence}]`);
    }
    console.log('本件只报结构事实、不判红、不进 --enforce。改文案或注记由人决定，不动判据/阈值/基线。');
}
if (process.argv.includes('--selftest')) selfCheck();
else main();
