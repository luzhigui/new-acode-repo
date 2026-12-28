import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
export const VER = 'tests/mutation-anchor-tripwire.mjs V1.1.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const SCRIPT = path.join(HERE, 'mutation-teeth.mjs');
const RE_SUMMARY = /(\d+)\s*条变异锚点全部有效/;
const RE_DIRTY = /脏树警告|worktree-guard|环境不洁|取证不完整/;
export function probeState(code, out) {
    const s = String(out || '');
    if (code === 3 || RE_DIRTY.test(s)) {
        return { state: 'DIRTY', note: '生产者按脏树守卫拒答（退码 3 或警告行），非锚点结论' };
    }
    if (!s.trim()) {
        return { state: 'EMPTY', note: 'stdout 零字节（未装载 / 被杀 / 起不来）' };
    }
    if (!RE_SUMMARY.test(s)) {
        return { state: 'NO_SUMMARY', note: '有输出但无汇总行，未跑到结论处' };
    }
    return { state: 'LIVE', note: '探针存活：已取得汇总行' };
}
export function probeVerdict(probe, judged) {
    if (probe.state !== 'LIVE') {
        return { code: 2, kind: 'UNDECIDABLE', probe, judged: null };
    }
    return { code: judged.ok ? 0 : 1, kind: judged.ok ? 'PASS' : 'FAIL', probe, judged };
}
export function judge(code, out, err) {
    const reasons = [];
    const lines = String(out || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const badLines = lines.filter(l => /^❌/.test(l));
    const summary = lines.find(l => RE_SUMMARY.test(l)) || '';
    const m = RE_SUMMARY.exec(summary);
    const total = m ? Number(m[1]) : 0;
    if (code !== 0) reasons.push(`--verify 退出码 ${code === null ? 'null(超时/被杀)' : code}（生产者自己判红）`);
    if (!lines.length) reasons.push('生产者 stdout 零输出 ⇒ 不解析、不推断，按崩处理（不得当绿）');
    if (badLines.length) reasons.push(`--verify 报红 ${badLines.length} 行`);
    if (!summary) reasons.push('缺「N 条变异锚点全部有效」汇总行 ⇒ 生产者可能中途崩/被跳过');
    if (summary && total === 0) reasons.push('汇总条数为 0 ⇒ 一条锚点都没验（空集出绿）');
    if (!lines.length && String(err || '').trim()) {
        reasons.push('stderr 首行：' + String(err).trim().split(/\r?\n/)[0].slice(0, 160));
    }
    return { ok: reasons.length === 0, reasons, badLines, total };
}
function selftest() {
    const cases = [
        ['真绿', 0,
            '✅ A1   core/217-effect-handlers.js 1 处\n✅ 47 条变异锚点全部有效', '', true],
        ['零输出但退出码 0（最阴的假绿）', 0, '', '', false],
        ['零输出 + stderr 真报错', 1, '', 'Error: [core/216] 未知顶层机制 type "statAbsorb"', false],
        ['报红行却退出 0', 0,
            '❌ T17 core/215-buff-effects.js 0 处 —— 变异静默失效\n✅ 46 条变异锚点全部有效', '', false],
        ['红明细 + 无汇总行', 0, '❌ T17 ... 0 处', '', false],
        ['汇总 0 条', 0, '✅ 0 条变异锚点全部有效', '', false],
        ['只有明细没有汇总', 0, '✅ A1 core/x.js 1 处', '', false]
    ];
    let bad = 0;
    console.log('=== 变异锚点有效性绊线 · 自证（judge 纯函数正负路径）===');
    for (const [name, code, out, err, wantOk] of cases) {
        const got = judge(code, out, err);
        const pass = got.ok === wantOk;
        if (!pass) bad++;
        console.log(`  ${pass ? '✅' : '❌'} ${name} → ${got.ok ? 'PASS' : 'FAIL'}（期望 ${wantOk ? 'PASS' : 'FAIL'}）`
            + (got.reasons.length ? ' · ' + got.reasons[0] : ''));
    }
    const probeCases = [
        ['脏树警告 ⇒ DIRTY', 1, '⚠️ 脏树警告（mutation-teeth）—— 结论作废', 'DIRTY'],
        ['退码 3 ⇒ DIRTY', 3, '某输出', 'DIRTY'],
        ['零输出 ⇒ EMPTY', 0, '', 'EMPTY'],
        ['无汇总行 ⇒ NO_SUMMARY', 0, '✅ A1 core/x.js 1 处', 'NO_SUMMARY'],
        ['有汇总行 ⇒ LIVE', 0, '✅ 47 条变异锚点全部有效', 'LIVE']
    ];
    for (const [name, code, out, want] of probeCases) {
        const got = probeState(code, out).state;
        const pass = got === want;
        if (!pass) bad++;
        console.log(`  ${pass ? '✅' : '❌'} ${name} → ${got}（期望 ${want}）`);
    }
    const verdictCases = [
        ['探针没活 + 正文全绿 ⇒ 仍不可判', { state: 'DIRTY' }, { ok: true }, 2, 'UNDECIDABLE'],
        ['探针活 + judge 真红 ⇒ 真红', { state: 'LIVE' }, { ok: false }, 1, 'FAIL'],
        ['探针活 + judge 绿 ⇒ 绿', { state: 'LIVE' }, { ok: true }, 0, 'PASS']
    ];
    for (const [name, probe, judged, wantCode, wantKind] of verdictCases) {
        const got = probeVerdict(probe, judged);
        const pass = got.code === wantCode && got.kind === wantKind;
        if (!pass) bad++;
        console.log(`  ${pass ? '✅' : '❌'} ${name} → 退 ${got.code}/${got.kind}（期望 ${wantCode}/${wantKind}）`);
    }
    const totalN = cases.length + probeCases.length + verdictCases.length;
    console.log(bad ? `RESULT: FAIL（${bad} 条自证不符）` : `RESULT: PASS（${totalN} 条自证全过）`);
    process.exit(bad ? 1 : 0);
}
if (process.argv.includes('--selftest')) selftest();
if (!fs.existsSync(SCRIPT)) {
    console.log('❌ 变异锚点有效性绊线：找不到 ' + SCRIPT + ' ⇒ 生产者缺失，不可判（不是锚点坏了）');
    console.log('RESULT: 不可判 —— 生产者缺失，未取得任何锚点结论');
    process.exit(2);
}
function runVerify() {
    return spawnSync(process.execPath, [SCRIPT, '--verify'], {
        cwd: REPO,
        encoding: 'utf8',
        timeout: 30000,
        windowsHide: true
    });
}
let r = runVerify();
if (r.error) {
    console.log('❌ 变异锚点有效性绊线：--verify 起不来（' + r.error.message + '）');
    console.log('RESULT: 不可判 —— 生产者没起来，非锚点结论');
    process.exit(2);
}
let probe = probeState(r.status, r.stdout);
let retried = false;
if (probe.state !== 'LIVE') {
    retried = true;
    const r2 = runVerify();
    if (!r2.error) {
        const p2 = probeState(r2.status, r2.stdout);
        if (p2.state === 'LIVE') { r = r2; probe = p2; }
    }
}
const v = judge(r.status, r.stdout, r.stderr);
const verdict = probeVerdict(probe, v);
console.log('=== 变异锚点有效性绊线（每轮随体检自动跑 --verify）===');
if (retried) console.log('  · 探针首跑未活，已原样重跑一次');
if (verdict.kind === 'UNDECIDABLE') {
    console.log('  ❌ 探针状态 ' + probe.state + '：' + probe.note);
    console.log('  ⇒ 这是「不可判」，不是「锚点全失效」：--verify 没跑起来时锚点一个都没被验过，'
        + '别去改锚点；先清脏树 / 查超时 / 确认生产者能跑。');
    console.log(`RESULT: 不可判（探针 ${probe.state}，退码 2）—— 本件没有取得任何锚点结论`);
    process.exit(2);
}
for (const l of v.badLines) console.log('  ' + l);
if (v.total) console.log(`  已验 ${v.total} 条锚点 · 报红 ${v.badLines.length} 行`);
if (verdict.kind === 'FAIL') {
    for (const why of v.reasons) console.log('  ❌ ' + why);
    console.log('  ⇒ 锚点失效时变异树=干净树，规则「有牙」结论全是假的；修 mutation-teeth.mjs 的 from/to，'
        + '不要改本绊线的判据。');
    console.log('RESULT: FAIL');
    process.exit(1);
}
console.log('  ✅ 锚点全部有效（判定口径由 --verify 唯一裁定，本件不重算）');
console.log('RESULT: PASS');
