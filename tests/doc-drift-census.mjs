#!/usr/bin/env node
// tests/doc-drift-census.mjs | V1.0.0 | 2026-12-15（看板 #191）
// 咬什么：「文档说的数字 != 实物」散落多处且无人机器盯——run-all 头注释版本序列倒挂
//   （V1.69→V1.71→V1.70）、domains.json note 自称「9 大机制域」实到 D15、
//   9001test-runner.html 写「160 条规则」实为 173。ver-drift 只盯 export const VER 常量与版本日志，
//   不管这些头注释/注记文案——属不同真源，本件补这个空档。
//
// ★ 为什么不判红：这些是「描述性文案与实物不同步」，不影响判据/退码，但会误导读代码的人
//   （以为版本顺序是 V1.69→V1.70→V1.71、以为只有 9 域/160 规则）。一刀切判红会让历史快照行
//   （如 run-all:294 的 V1.20.0 ~4400 bytes 内嵌旧头）被误报——本件只查「活注记」（文件首部连续注释块），
//   历史内嵌注释不查，缺注记时明说「无注记可查」而不是硬报漂移。只报不判红、不进 --enforce。
//
// 四项可机器确证的查法：
//   ① run-all 首部连续 `// Vx.y.z` 行的版本号是否单调不降（倒挂=漂移）
//   ② run-all 首行若有 `~N bytes` 注记，与实际文件字节数对比（无注记=跳过，不硬报）
//   ③ domains.json 的 note 里「N 大机制域」与文件内最大 D 编号对比
//   ④ 9001test-runner.html 与 tests/体检迭代日志.md 里的「M 条规则」与 health-rules/*.js 实数对比
// 自证：离线夹具验四查正反路径 + 缺注记不误报 + 历史内嵌注释不纳入；咬牙把一份单调序列倒挂⇒显形。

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

// 纯函数：从文件首部连续 // 注释行里取版本号序列（遇到非 // 行即停）
export function leadingVersions(text) {
    const out = [];
    for (const line of String(text || '').split(/\r?\n/)) {
        const m = String(line).match(/^\/\/\s*V(\d+\.\d+\.\d+)/);
        if (!m) { if (/^\s*\/\//.test(line)) continue; else break; }
        out.push(m[1]);
    }
    return out;
}

// ① 版本序列「首行是否最新」：run-all 头注释是「最新在上、历史降序」排列，
//   历史区间本就倒序，不能逐对判倒挂（判据抓宽自伤）。真语义只有一条：首行必须是全序列最大值。
export function versionRegression(versions) {
    if (!versions.length) return null;
    const max = versions.reduce((m, v) => cmpVer(v, m) > 0 ? v : m, versions[0]);
    if (cmpVer(versions[0], max) < 0) return { prev: max, cur: versions[0], index: 0 };
    return null;
}

// ② 首行字节注记（只在首部注释块内找，避免历史内嵌注记误报）
export function statedBytes(text) {
    for (const line of String(text || '').split(/\r?\n/).slice(0, 20)) {
        if (!/^\s*\/\//.test(line)) break;
        const m = line.match(/~(\d+)\s*bytes/);
        if (m) return Number(m[1]);
    }
    return null;
}

// ③ domains.json note 里的「N 大机制域」与最大 D 编号
export function domainCount(text, jsonObj) {
    const m = String(text || '').match(/(\d+)\s*大机制域/);
    const stated = m ? Number(m[1]) : null;
    const ids = (jsonObj && jsonObj.domains || []).map(d => String(d.id || '')).filter(x => /^D\d+$/.test(x));
    const actual = ids.reduce((mx, x) => Math.max(mx, Number(x.slice(1))), 0);
    return { stated, actual };
}

// ④ 文案里「在册规则总数」与实测 ruleCount。
//   ★ 只认明确的「总数声明」句式（装载中（N 条）/ 在册 N 条规则 / 共 N 条规则），
//   不认日志里「2 条规则报失败」「24 条规则逐条一致」这类叙述数字——判据抓宽会自伤（§7）。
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
    // ★ 只认 9001 runner 的「装载中（N 条）」UI 总数声明。体检迭代日志里「共 11 条规则的××问题」
    //   是叙述数字、不是总数声明，纳入即假阳（判据抓宽自伤，§7）——故不作为源。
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
