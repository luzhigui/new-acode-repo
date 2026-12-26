// tests/coverage-semantics-behavior-probe.mjs V1.0.0 | 2026-12-26 看板 #454
// 干什么：覆盖率/触发率语义守门的运行期行为取证（V3.3：从检查源码文本转向验证战斗行为对不对）。
//   目标守门：tests/coverage-report.mjs（#438 覆盖率/其他桶；#84 教训：触发率 0=没跑到 曾与 规则判失败 混淆）。
//   做法：真实启动最小引擎回放（SEEDS=1 STAGES=1，17 场）并让 coverage-report 产出报告，同时读取
//   RULE_STATS_OUT 机器统计，逐条对账「回归规则统计 → 报告行」并验证两类语义：
//     · 未跑到：pass=0 fail=0 skip>0 ⇒ 触发 0、列入「真0触发/空转」段；
//     · 判失败：fail>0（含 pass=0 fail>0 边界）⇒ 归 failed，不能归为未跑到。
//   反向边界：单 seed/单关样本窗口只证语义分类，不证覆盖充分；只读、不碰既有判据/阈值/基线/退码。
// 用法：node tests/coverage-semantics-behavior-probe.mjs [--selftest]
// 退出码：0 = 正反语义样本均被真实回放与报告印证；1 = 有缺口；临时文件仅落 os.tmpdir() 并清理。
// 预估字节数：约 10.5 KB
export const VER = 'tests/coverage-semantics-behavior-probe.mjs V1.0.0';

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const COVERAGE_REPORT = path.join(HERE, 'coverage-report.mjs');

export function classifyTriggerStats(stat) {
    const pass = Number(stat && stat.pass) || 0;
    const fail = Number(stat && stat.fail) || 0;
    if (pass + fail === 0) return 'unreached';
    if (fail > 0) return 'failed';
    return 'passed';
}

export function normalizeRuleName(name) {
    let s = String(name == null ? '' : name).trim();
    s = s.replace(/\s*(?:❌|⚠️?)\s*$/u, '').trim();
    s = s.replace(/^[^\p{Script=Han}A-Za-z0-9]+/u, '').trim();
    s = s.replace(/\s*[（(]回归[)）]\s*$/u, '').trim();
    return s;
}

export function parseReportRows(output) {
    const rows = [];
    for (const line of String(output || '').split(/\r?\n/)) {
        const m = line.match(/^\s*(\d+)\s+(\d+\.\d+%|-)\s+(\d+)\/(\d+)\/(\d+)\s+(.+)$/);
        if (!m) continue;
        rows.push({
            trig: Number(m[1]), rate: m[2],
            pass: Number(m[3]), fail: Number(m[4]), skip: Number(m[5]),
            name: normalizeRuleName(m[6]), raw: line
        });
    }
    return rows;
}

export function parseZeroSection(output) {
    const lines = String(output || '').split(/\r?\n/);
    const start = lines.findIndex(l => l.includes('真0触发/空转'));
    if (start < 0) return null;
    const names = [];
    for (let i = start + 1; i < lines.length; i++) {
        const l = lines[i];
        if (/^\s*提示[:：]/.test(l)) break;
        const m = l.match(/^\s*·\s*(.+)$/);
        if (m) names.push(normalizeRuleName(m[1]));
    }
    return names;
}

export function selfCheck() {
    const cases = [];
    const add = (label, ok, detail) => cases.push({ label, ok: !!ok, detail: detail || '' });
    add('① 未跑到：pass=0 fail=0 skip=17', classifyTriggerStats({ pass: 0, fail: 0, skip: 17 }) === 'unreached', '');
    add('② 边界：pass=0 fail=1 ⇒ 判失败（不是未跑到）', classifyTriggerStats({ pass: 0, fail: 1, skip: 16 }) === 'failed', '');
    add('③ 判失败：pass=3 fail=14', classifyTriggerStats({ pass: 3, fail: 14, skip: 0 }) === 'failed', '');
    add('④ 通过：pass=1 fail=0', classifyTriggerStats({ pass: 1, fail: 0, skip: 16 }) === 'passed', '');
    const sample = [
        '    0    0.0% 0/0/17          ⏭  正义国字脸叠防数值 ❌',
        '   17  100.0% 3/14/0          ❌ 破防显示位置/破防量',
        '❌ [语义:真0触发/空转] 全程未触发 1 条（等价恒 skip，规则白挂着）：',
        '   · ⏭  正义国字脸叠防数值',
        '提示：加大样本'
    ].join('\n');
    const rows = parseReportRows(sample);
    const zero = parseZeroSection(sample);
    add('⑤ 报告行解析：未跑到/判失败名称与计数', rows.length === 2
        && rows[0].trig === 0 && rows[0].fail === 0 && rows[0].name === '正义国字脸叠防数值'
        && rows[1].trig === 17 && rows[1].fail === 14 && rows[1].name === '破防显示位置/破防量', '');
    add('⑥ 空转段解析：只列未跑到名称', Array.isArray(zero) && zero.length === 1 && zero[0] === '正义国字脸叠防数值', '');
    const bad = cases.filter(c => !c.ok);
    for (const c of cases) console.log(`${c.ok ? '✅' : '❌'} ${c.label}${c.detail ? '：' + c.detail : ''}`);
    if (bad.length) {
        console.error(`❌ coverage-semantics-behavior-probe --selftest：${bad.length}/${cases.length} 失败`);
        process.exit(1);
    }
    console.log(`✅ coverage-semantics-behavior-probe --selftest：${cases.length}/${cases.length} PASS（${VER}）`);
}

function main() {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gmd-cov-probe-'));
    const statsPath = path.join(tmpDir, 'stats.json');
    let out = '', run = null, stats = null;
    try {
        run = spawnSync(process.execPath, [COVERAGE_REPORT], {
            cwd: ROOT,
            env: { ...process.env, SEEDS: '1', STAGES: '1', RULE_STATS_OUT: statsPath, RULE_MSGS_OUT: '' },
            encoding: 'utf8',
            maxBuffer: 64 * 1024 * 1024,
            timeout: 120000
        });
        out = `${run.stdout || ''}\n${run.stderr || ''}`;
        if (run.error || run.status === null) {
            console.error('❌ 覆盖率语义行为探针：回放子进程异常', run.error || '超时/无退出码');
            process.exit(1);
        }
        stats = JSON.parse(fs.readFileSync(statsPath, 'utf8'));
    } finally {
        try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* 临时目录清理失败不影响结论 */ }
    }

    const all = Object.entries(stats.agg || {}).map(([rawName, stat]) => ({
        rawName, baseName: normalizeRuleName(rawName), stat,
        isRegression: /[（(]回归[)）]\s*$/.test(rawName),
        cls: classifyTriggerStats(stat)
    }));
    const regression = all.filter(x => x.isRegression);
    const unreached = regression.filter(x => x.cls === 'unreached');
    const failed = regression.filter(x => x.cls === 'failed');
    const rows = parseReportRows(out);
    const zeroSection = parseZeroSection(out);
    const gaps = [];

    if (!(stats.cases > 0 && stats.ruleCount > 0)) gaps.push(`回放统计无效：cases=${stats.cases} ruleCount=${stats.ruleCount}`);
    if (rows.length !== regression.length) gaps.push(`报告行数 ${rows.length} ≠ 回归规则数 ${regression.length}`);
    const rowByName = new Map(rows.map(r => [r.name, r]));
    for (const x of regression) {
        const row = rowByName.get(x.baseName);
        if (!row) { gaps.push(`报告缺行：${x.baseName}`); continue; }
        const s = x.stat;
        if (row.pass !== s.pass || row.fail !== s.fail || row.skip !== s.skip) {
            gaps.push(`报告行计数不符：${x.baseName} 报告=${row.pass}/${row.fail}/${row.skip} 统计=${s.pass}/${s.fail}/${s.skip}`);
        }
    }
    if (unreached.length === 0) gaps.push('未跑到正证缺失：本窗口没有 pass=0 fail=0 的回归规则');
    if (failed.length === 0) gaps.push('判失败正反证缺失：本窗口没有 fail>0 的回归规则');
    if (!Array.isArray(zeroSection)) gaps.push('报告缺少「真0触发/空转」段');
    else {
        const want = unreached.map(x => x.baseName).sort();
        const got = [...zeroSection].sort();
        if (JSON.stringify(want) !== JSON.stringify(got)) {
            gaps.push(`空转段名单不符：报告=${got.join('、') || '无'} 统计=${want.join('、') || '无'}`);
        }
    }
    const zeroEx = unreached[0];
    const failEx = failed[0];
    if (zeroEx) {
        const row = rowByName.get(zeroEx.baseName);
        if (!row || row.trig !== 0 || row.fail !== 0 || !zeroSection || !zeroSection.includes(zeroEx.baseName)) {
            gaps.push(`未跑到正证不成立：${zeroEx.baseName}`);
        }
    }
    if (failEx) {
        const row = rowByName.get(failEx.baseName);
        if (!row || row.fail <= 0 || (zeroSection && zeroSection.includes(failEx.baseName))) {
            gaps.push(`判失败正反证不成立：${failEx.baseName}`);
        }
    }
    const failZeroPass = all.filter(x => x.cls === 'failed' && (Number(x.stat.pass) || 0) === 0);

    console.log(`=== 覆盖率/触发率语义行为探针（${VER}）===`);
    console.log(`目标守门：tests/coverage-report.mjs · 真实回放 SEEDS=1 STAGES=1 → ${stats.cases} 场 / ${stats.ruleCount} 条规则（报告列出 ${rows.length} 条回归规则）`);
    if (zeroEx) {
        console.log(`未跑到正证：${zeroEx.baseName}（pass=0 fail=0 skip=${zeroEx.stat.skip}）→ 报告行触发 0、列入「真0触发/空转」段`);
    }
    if (failEx) {
        console.log(`判失败正反证：${failEx.baseName}（pass=${failEx.stat.pass} fail=${failEx.stat.fail} skip=${failEx.stat.skip}）→ 报告行 fail=${failEx.stat.fail}、不在空转段`);
    }
    if (failZeroPass.length) {
        const b = failZeroPass[0];
        console.log(`边界实证：${b.rawName} pass=0 fail=${b.stat.fail} → 判定 failed（不是未跑到）`);
    } else {
        console.log('边界实证：本窗口未出现 pass=0 fail>0 规则；该边界由 --selftest 合成样本覆盖');
    }
    console.log('样本窗口边界：单 seed/单关只证「未跑到 ≠ 判失败」语义与统计-报告对账，不证覆盖充分性');
    if (gaps.length) {
        for (const g of gaps) console.error('❌ ' + g);
        process.exit(1);
    }
    console.log('✅ 覆盖率语义运行期取证通过（未跑到 ≠ 判失败）');
    process.exit(0);
}

if (process.argv.includes('--selftest')) selfCheck();
else {
    try { main(); }
    catch (e) { console.error('❌ coverage-semantics-behavior-probe 异常：', e); process.exit(1); }
}