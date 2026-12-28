#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean } from './_lib/worktree-guard.mjs';
function exitDirtyLocal(g, opts) {
    const label = (opts && opts.label) || '本脚本';
    console.log('❌ 结论作废（环境不干净，非代码缺陷）：' + label);
    for (const r of (g && g.reasons) || []) console.log('    · ' + r);
    return 3;
}
export const VER = 'tests/upstream-landing-rehearsal.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const EXIT_OK = 0;
const EXIT_NOT_LANDABLE = 1;
const EXIT_ENV = 3;
const OVERLAY_EXCLUDE = [
    /[\\/]tests[\\/]\.mut([\\/]|$)/,
    /[\\/]tests[\\/]_reports([\\/]|$)/,
    /[\\/]tests[\\/]output([\\/]|$)/
];
export function normalizeStats(raw) {
    if (raw && raw.rules instanceof Map) return raw; // 已规范化：原样返回（幂等）
    const o = (typeof raw === 'string') ? JSON.parse(raw) : raw;
    const rules = new Map();
    if (o && o.agg && typeof o.agg === 'object') {
        for (const [name, a] of Object.entries(o.agg)) {
            rules.set(name, {
                pass: Number(a && a.pass) || 0,
                fail: Number(a && a.fail) || 0,
                skip: Number(a && a.skip) || 0
            });
        }
    }
    return {
        cases: Number(o && o.cases) || 0,
        ruleCount: Number(o && o.ruleCount) || rules.size,
        rules,
        knownTransfers: new Set(Array.isArray(o && o.knownTransfers) ? o.knownTransfers : [])
    };
}
export function diffRuleStats(localRaw, upstreamRaw) {
    const L = normalizeStats(localRaw);
    const U = normalizeStats(upstreamRaw);
    const out = {
        local: L,
        upstream: U,
        addedFail: [], fixed: [], fakeGreen: [], worsened: [], eased: [],
        vanished: [], appeared: []
    };
    for (const [name, l] of L.rules) {
        const u = U.rules.get(name);
        if (!u) { out.vanished.push({ name, local: l }); continue; }
        const lRed = l.fail > 0, uRed = u.fail > 0;
        if (!lRed && uRed) out.addedFail.push({ name, local: l, upstream: u });
        else if (lRed && !uRed) {
            if (u.pass === 0) out.fakeGreen.push({ name, local: l, upstream: u });
            else out.fixed.push({ name, local: l, upstream: u });
        } else if (lRed && uRed) {
            if (u.fail > l.fail) out.worsened.push({ name, local: l, upstream: u });
            else if (u.fail < l.fail) out.eased.push({ name, local: l, upstream: u });
        }
    }
    for (const [name, u] of U.rules) {
        if (!L.rules.has(name)) out.appeared.push({ name, upstream: u });
    }
    const byFail = (a, b) => (b.upstream.fail - a.upstream.fail) || a.name.localeCompare(b.name);
    out.addedFail.sort(byFail);
    out.worsened.sort(byFail);
    return out;
}
export function summarize(stats) {
    let fails = 0, transferred = 0, dead = 0;
    for (const [name, a] of stats.rules) {
        const isTransfer = a.fail > 0 && stats.knownTransfers.has(name);
        if (a.fail > 0 && !isTransfer) fails++;
        else if (isTransfer) transferred++;
        else if (a.pass === 0) dead++;
    }
    return { cases: stats.cases, ruleCount: stats.ruleCount, rulesSize: stats.rules.size, fails, transferred, dead };
}
export function isPoolWipe(a, cases) {
    if (!a || a.pass > 0) return false;
    if (a.fail === 0) return false; // 全 skip ≠ 全灭，那是空转，另有口径
    if (cases > 0) return a.fail >= cases;
    return a.fail > 0 && a.skip === 0;
}
export function verdict(diff, staticLocal, staticUpstream) {
    const reasons = [];
    const L = summarize(diff.local);
    const U = summarize(diff.upstream);
    if (!L.ruleCount || !U.ruleCount || !L.rulesSize || !U.rulesSize) {
        reasons.push('样本未取到：本树规则 ' + L.ruleCount + ' 条 / 上游规则 ' + U.ruleCount + ' 条（空样本不许判可落）');
    }
    if (diff.addedFail.length) reasons.push('新增失败规则 ' + diff.addedFail.length + ' 条');
    if (diff.fakeGreen.length) reasons.push('假绿 ' + diff.fakeGreen.length + ' 条（有红变 pass=0，不是修好）');
    if (U.dead > L.dead) reasons.push('恒 skip 规则由 ' + L.dead + ' 增到 ' + U.dead + ' 条');
    if (U.fails > L.fails) reasons.push('失败规则总数由 ' + L.fails + ' 增到 ' + U.fails + ' 条');
    for (const l of (staticLocal || [])) {
        const u = (staticUpstream || []).find(x => x.key === l.key);
        if (!u) continue;
        if (l.code === 0 && u.code !== 0) reasons.push('静态判据退化：' + l.label + '（本树通过 → 上游退 ' + u.code + '）');
    }
    return { ok: reasons.length === 0, reasons, local: L, upstream: U };
}
export function pickVerdictLine(raw, code) {
    const lines = String(raw || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const red = /(FAIL|失败|❌|漂移|违规|拦截|不可落)/;
    const green = /(PASS|通过|✅|全过)/;
    for (let i = lines.length - 1; i >= 0; i--) {
        const l = lines[i];
        if (code !== 0 ? red.test(l) : (green.test(l) || red.test(l))) return l.slice(0, 200);
    }
    return lines.length ? lines[lines.length - 1].slice(0, 200) : '(无输出)';
}
export function staticChecks() {
    return [
        { key: 'layer', label: '分层依赖方向', script: 'tests/layer-direction-scan.mjs', args: ['--enforce'] },
        { key: 'verdrift', label: '版本常量漂移', script: 'tests/ver-drift-selftest.mjs', args: [] },
        { key: 'state', label: '状态字段注册', script: 'tests/state-field-registry-scan.mjs', args: [] },
        { key: 'contract', label: '静态契约一致性', script: 'tests/contract-consistency.mjs', args: [] },
        { key: 'verbump', label: '版本抬升绊线', script: 'tests/ver-bump-selftest.mjs', args: [] }
    ];
}
export function staticMetric(key, raw, code) {
    const s = String(raw || '');
    const num = (re) => { const m = s.match(re); return m ? Number(m[1]) : null; };
    if (key === 'layer') {
        const rev = num(/新增反向\s*(\d+)\s*条/);
        const cyc = num(/新增环\s*(\d+)\s*组/);
        if (rev === null && cyc === null) return { text: code === 0 ? '0 反向 / 0 环' : '退 ' + code, n: null };
        return { text: (rev || 0) + ' 反向 / ' + (cyc || 0) + ' 环', n: (rev || 0) + (cyc || 0) };
    }
    if (key === 'verdrift') {
        const d = num(/漂移\s*(\d+)\s*条/);
        if (d === null) return { text: code === 0 ? '0 条' : '退 ' + code, n: null };
        return { text: d + ' 条', n: d };
    }
    if (key === 'state') {
        const v = num(/违规\s*(\d+)\s*处/);
        if (v === null) return { text: code === 0 ? '0 处' : '退 ' + code, n: null };
        return { text: v + ' 处', n: v };
    }
    return { text: code === 0 ? '通过' : '退 ' + code, n: null };
}
function sh(cmd, args, opts) {
    const r = spawnSync(cmd, args, {
        cwd: (opts && opts.cwd) || ROOT,
        encoding: 'utf8',
        env: Object.assign({}, process.env, (opts && opts.env) || {}),
        maxBuffer: 128 * 1024 * 1024,
        timeout: (opts && opts.timeout) || 20 * 60 * 1000
    });
    return { code: (typeof r.status === 'number') ? r.status : 1, out: r.stdout || '', err: r.stderr || '' };
}
function git(args, cwd) {
    return sh('git', args, { cwd: cwd || ROOT, timeout: 180 * 1000 });
}
function resolveRef(ref) {
    const r = git(['rev-parse', '--verify', '--quiet', ref]);
    return r.code === 0 ? r.out.trim() : null;
}
function shortSha(sha) {
    return String(sha || '').slice(0, 8);
}
function overlayTests(repoRoot, workDir) {
    const src = path.join(repoRoot, 'tests');
    const dst = path.join(workDir, 'tests');
    fs.rmSync(dst, { recursive: true, force: true });
    fs.cpSync(src, dst, {
        recursive: true,
        dereference: false,
        filter: (p) => !OVERLAY_EXCLUDE.some(re => re.test(p))
    });
    const nmSrc = path.join(repoRoot, 'node_modules');
    const nmDst = path.join(workDir, 'node_modules');
    if (fs.existsSync(nmSrc) && !fs.existsSync(nmDst)) {
        try { fs.symlinkSync(nmSrc, nmDst, 'dir'); } catch (e) { /* 软链失败不致命：体检脚本纯 node，无第三方依赖 */ }
    }
}
function tmpCommit(workDir) {
    const add = git(['add', '-A', 'tests'], workDir);
    if (add.code !== 0) return { ok: false, why: 'git add 失败：' + add.err.trim().slice(0, 200) };
    const st = git(['status', '--porcelain'], workDir);
    if (st.code === 0 && !st.out.trim()) return { ok: true, why: '无需提交（树已干净）' };
    const c = git(['-c', 'user.name=预演', '-c', 'user.email=pre@local', 'commit', '-q', '-m', 'tmp: 预演叠加 tests'], workDir);
    if (c.code !== 0) return { ok: false, why: '临时提交失败：' + (c.err || c.out).trim().slice(0, 200) };
    return { ok: true, why: '已临时提交' };
}
function runStaticChecks(treeDir) {
    const rows = [];
    for (const c of staticChecks()) {
        const r = sh(process.execPath, [path.join(treeDir, c.script), ...c.args], { cwd: treeDir, timeout: 10 * 60 * 1000 });
        const m = staticMetric(c.key, r.out + '\n' + r.err, r.code);
        rows.push({
            key: c.key, label: c.label, code: r.code, metric: m.text, n: m.n,
            line: pickVerdictLine(r.out + '\n' + r.err, r.code)
        });
    }
    return rows;
}
function runRulesReplay(treeDir, outJson) {
    const r = sh(process.execPath, [path.join(treeDir, 'tests/rules-replay.mjs')], {
        cwd: treeDir,
        env: { RULE_STATS_OUT: outJson },
        timeout: 30 * 60 * 1000
    });
    let stats = null;
    try { stats = normalizeStats(JSON.parse(fs.readFileSync(outJson, 'utf8'))); } catch (e) { stats = null; }
    return { code: r.code, raw: r.out + '\n' + r.err, stats };
}
function worktreeRegistered(workDir) {
    const r = git(['worktree', 'list', '--porcelain']);
    if (r.code !== 0) return true; // 读不到就按「可能残留」处理，宁可报红
    return r.out.split(/\r?\n/).some(l => l.startsWith('worktree ') && path.resolve(l.slice(9).trim()) === path.resolve(workDir));
}
function cleanupWorktree(workDir) {
    const notes = [];
    git(['worktree', 'remove', '--force', workDir]);
    git(['worktree', 'prune']);
    if (fs.existsSync(workDir)) {
        try { fs.rmSync(workDir, { recursive: true, force: true }); notes.push('目录句柄已强删'); } catch (e) { notes.push('强删失败：' + e.message); }
        git(['worktree', 'prune']);
    }
    const still = worktreeRegistered(workDir);
    if (still) notes.push('注册表仍残留该路径');
    return { clean: !still && !fs.existsSync(workDir), notes };
}
function printTable(title, head, rows) {
    console.log('');
    console.log(title);
    const widths = head.map((h, i) => Math.max(h.length, ...rows.map(r => String(r[i]).length)));
    const line = (cells) => '  ' + cells.map((c, i) => String(c).padEnd(widths[i])).join('  ');
    console.log(line(head));
    console.log('  ' + widths.map(w => '-'.repeat(w)).join('  '));
    for (const r of rows) console.log(line(r));
}
function printDiff(diff, cases) {
    const L = summarize(diff.local), U = summarize(diff.upstream);
    printTable('规则回放汇总（口径同 rules-replay 结论行）：', ['项', '本树', '上游预演', '差'], [
        ['样本场次', L.cases, U.cases, U.cases - L.cases],
        ['规则条数', L.ruleCount, U.ruleCount, U.ruleCount - L.ruleCount],
        ['失败规则', L.fails, U.fails, (U.fails - L.fails >= 0 ? '+' : '') + (U.fails - L.fails)],
        ['转交中', L.transferred, U.transferred, (U.transferred - L.transferred >= 0 ? '+' : '') + (U.transferred - L.transferred)],
        ['恒 skip', L.dead, U.dead, (U.dead - L.dead >= 0 ? '+' : '') + (U.dead - L.dead)]
    ]);
    if (diff.addedFail.length) {
        printTable('新增失败 ' + diff.addedFail.length + ' 条（本树无红 → 上游有红；先判内容改名还是真回归）：',
            ['规则', '本树 pass/fail/skip', '上游 pass/fail/skip', '标记'],
            diff.addedFail.map(x => [
                x.name,
                x.local.pass + '/' + x.local.fail + '/' + x.local.skip,
                x.upstream.pass + '/' + x.upstream.fail + '/' + x.upstream.skip,
                isPoolWipe(x.upstream, U.cases) ? '★整池全灭' : ''
            ]));
    }
    const tag = (o) => o.name + '  ' + o.local.pass + '/' + o.local.fail + '/' + o.local.skip
        + ' → ' + o.upstream.pass + '/' + o.upstream.fail + '/' + o.upstream.skip;
    if (diff.fakeGreen.length) {
        console.log('');
        console.log('⚠ 假绿 ' + diff.fakeGreen.length + ' 条（本树有红 → 上游 pass=0：一次样本都取不到，不是修好，不许记转绿）：');
        for (const x of diff.fakeGreen) console.log('   · ' + tag(x));
    }
    if (diff.fixed.length) {
        console.log('');
        console.log('✅ 真转绿 ' + diff.fixed.length + ' 条（上游仍有样本通过）：');
        for (const x of diff.fixed) console.log('   · ' + tag(x));
    }
    if (diff.worsened.length) {
        console.log('');
        console.log('❌ 同规则更差 ' + diff.worsened.length + ' 条：');
        for (const x of diff.worsened) console.log('   · ' + tag(x));
    }
    if (diff.eased.length) {
        console.log('');
        console.log('· 同规则转好 ' + diff.eased.length + ' 条（不构成可落依据）：');
        for (const x of diff.eased) console.log('   · ' + tag(x));
    }
    if (diff.vanished.length) {
        console.log('');
        console.log('⚠ 规则消失 ' + diff.vanished.length + ' 条（本树有、上游无；改名或删除，须人看）：');
        for (const x of diff.vanished) console.log('   · ' + x.name + '（本树 ' + x.local.pass + '/' + x.local.fail + '/' + x.local.skip + '）');
    }
    if (diff.appeared.length) {
        console.log('');
        console.log('⚠ 规则新增 ' + diff.appeared.length + ' 条（上游有、本树无）：');
        for (const x of diff.appeared) console.log('   · ' + x.name + '（上游 ' + x.upstream.pass + '/' + x.upstream.fail + '/' + x.upstream.skip + '）');
    }
}
function selftest() {
    let bad = 0, total = 0;
    const ok = (cond, name, extra) => {
        total++;
        if (!cond) bad++;
        console.log((cond ? '  ✅ ' : '  ❌ ') + name + (cond || !extra ? '' : '  → ' + extra));
    };
    const mk = (cases, agg, transfers) => ({ cases, ruleCount: Object.keys(agg).length, agg, knownTransfers: transfers || [] });
    const A = { pass: 10, fail: 0, skip: 0 };
    const R = { pass: 8, fail: 2, skip: 0 };
    const P0 = { pass: 0, fail: 0, skip: 156 };
    const FULL = { pass: 0, fail: 156, skip: 0 };
    const local = mk(156, { '新增红': A, '真修好': R, '假绿规则': R, '更差': R, '转好': { pass: 5, fail: 5, skip: 0 }, '消失规则': R, '幂等': R });
    const upstream = mk(156, { '新增红': R, '真修好': A, '假绿规则': P0, '更差': { pass: 5, fail: 5, skip: 0 }, '转好': R, '新增规则': R, '幂等': R });
    const d = diffRuleStats(local, upstream);
    ok(d.addedFail.length === 1 && d.addedFail[0].name === '新增红', 'A 新增失败被点名');
    ok(d.fixed.length === 1 && d.fixed[0].name === '真修好', 'B 真转绿被点名');
    ok(d.fakeGreen.length === 1 && d.fakeGreen[0].name === '假绿规则' && d.fixed.every(x => x.name !== '假绿规则'),
        'C 假绿单列、且不被算进转绿', JSON.stringify(d.fixed.map(x => x.name)));
    ok(d.vanished.length === 1 && d.vanished[0].name === '消失规则', 'D 规则消失不静默');
    ok(d.appeared.length === 1 && d.appeared[0].name === '新增规则', 'E 规则新增不静默');
    ok(d.worsened.length === 1 && d.worsened[0].name === '更差', 'F1 同规则更差被点名');
    ok(d.eased.length === 1 && d.eased[0].name === '转好', 'F2 同规则转好被点名');
    const vBad = verdict(d, [], []);
    ok(!vBad.ok && vBad.reasons.some(r => /新增失败规则 1 条/.test(r)), 'F3 失败数增加 ⇒ 不可落', vBad.reasons.join('；'));
    const clean = diffRuleStats(mk(156, { x: R }), mk(156, { x: R }));
    ok(verdict(clean, [], []).ok, 'G 失败数不变且无假绿 ⇒ 可落');
    const empty = diffRuleStats(mk(0, {}), mk(0, {}));
    const vEmpty = verdict(empty, [], []);
    ok(!vEmpty.ok && vEmpty.reasons.some(r => /样本未取到/.test(r)), 'H 空样本 ⇒ 判红，不放过');
    const vStatic = verdict(clean, [{ key: 'layer', label: '分层依赖方向', code: 0 }], [{ key: 'layer', label: '分层依赖方向', code: 1 }]);
    ok(!vStatic.ok && vStatic.reasons.some(r => /静态判据退化/.test(r)), 'I 静态判据由 pass 转 fail ⇒ 不可落');
    ok(isPoolWipe(FULL, 156) && !isPoolWipe({ pass: 0, fail: 0, skip: 156 }, 156) && !isPoolWipe(R, 156),
        'J 整池全灭标记（全 skip 不算全灭）');
    const d2 = diffRuleStats(local, upstream);
    ok(JSON.stringify(d) === JSON.stringify(d2), 'K 对同一份数据幂等');
    const n1 = normalizeStats(local);
    const n2 = normalizeStats(n1);
    ok(n2.rules.size === n1.rules.size && n2.rules.size === 7,
        'L 规范化幂等（二次调用不丢规则）', n1.rules.size + ' → ' + n2.rules.size);
    const vLost = verdict({ local: normalizeStats({ cases: 156, ruleCount: 181, agg: {} }), upstream: normalizeStats({ cases: 156, ruleCount: 181, agg: {} }), addedFail: [], fakeGreen: [], vanished: [], appeared: [], worsened: [], eased: [] }, [], []);
    ok(!vLost.ok, 'L2 ruleCount 有值但规则表为空 ⇒ 仍按空样本判红');
    const m1 = parseArgs(['--base', 'origin/main', '--full']);
    const m2 = parseArgs(['--base']);
    const m3 = parseArgs(['--base', '--keep']);
    ok(m1.base === 'origin/main' && m1.full && !m1.keep, 'M1 --base 正常取值 + --full 生效');
    ok(m2.base === 'gitee/main', 'M2 --base 缺值回落 gitee/main（不许变成 undefined）');
    ok(m3.base === 'gitee/main' && m3.keep, 'M3 --base 后跟开关时回落默认，且开关不被吞');
    console.log('');
    console.log(bad === 0
        ? '✅ RESULT: PASS —— 上游落地预演 自证 ' + total + '/' + total
        : '❌ RESULT: FAIL —— 上游落地预演 自证 ' + (total - bad) + '/' + total);
    return bad === 0 ? EXIT_OK : EXIT_NOT_LANDABLE;
}
export function parseArgs(argv) {
    const list = Array.isArray(argv) ? argv : [];
    const bi = list.indexOf('--base');
    const next = bi >= 0 ? list[bi + 1] : null;
    return {
        selftest: list.includes('--selftest'),
        help: list.includes('-h') || list.includes('--help'),
        full: list.includes('--full'),
        keep: list.includes('--keep'),
        base: (next && !next.startsWith('-')) ? next : 'gitee/main'
    };
}
function main(argv) {
    const opt = parseArgs(argv);
    if (opt.selftest) return selftest();
    if (opt.help) {
        console.log('用法：node tests/upstream-landing-rehearsal.mjs [--full] [--base <ref>] [--keep] [--selftest]');
        return EXIT_OK;
    }
    const full = opt.full;
    const keep = opt.keep;
    const base = opt.base;
    console.log('=== 上游落地预演 ' + VER + ' ===');
    const g = checkWorktreeClean(import.meta.url);
    if (g.dirty) {
        const code = exitDirtyLocal(g, { label: '上游落地预演' });
        console.log('⛔ 取证不完整：脏树上不做预演对比');
        return code;
    }
    const localHead = resolveRef('HEAD');
    const baseHead = resolveRef(base);
    if (!baseHead) {
        console.log('⛔ 取证不完整：base「' + base + '」不可解析（先 git fetch 对应远端）');
        console.log('RESULT: 未执行 —— 上游 ref 取不到，退 ' + EXIT_ENV);
        return EXIT_ENV;
    }
    console.log('本树 HEAD=' + shortSha(localHead) + '  上游 base=' + base + '@' + shortSha(baseHead)
        + '  模式=' + (full ? 'full（六项 + 逐规则）' : 'quick（四项静态；规则侧不跑）'));
    if (localHead === baseHead) {
        console.log('· 本树与上游同一提交，无需预演');
        console.log('RESULT: PASS —— 无差异可预演');
        return EXIT_OK;
    }
    const workDir = '/tmp/hc-pre-' + shortSha(baseHead) + '-' + process.pid;
    if (fs.existsSync(workDir)) {
        try { fs.rmSync(workDir, { recursive: true, force: true }); } catch (e) { /* 交给 worktree remove */ }
    }
    let exitCode = EXIT_ENV;
    let cleaned = { clean: false, notes: ['未执行清理'] };
    try {
        const add = git(['worktree', 'add', '--detach', workDir, base]);
        if (add.code !== 0) {
            console.log('⛔ 取证不完整：worktree 建立失败');
            console.log('   ' + (add.err || add.out).trim().split(/\r?\n/).slice(0, 3).join(' / '));
            console.log('RESULT: 未执行 —— worktree 建不起来，退 ' + EXIT_ENV);
            return EXIT_ENV;
        }
        const t0 = Date.now();
        overlayTests(ROOT, workDir);
        console.log('· 已叠加 tests（排除 .mut/_reports/output）到 ' + workDir + '（' + ((Date.now() - t0) / 1000).toFixed(1) + 's）');
        const commit = tmpCommit(workDir);
        if (!commit.ok) {
            console.log('⛔ 取证不完整：' + commit.why);
            console.log('RESULT: 未执行 —— 预演树弄不干净（rules-replay 会按脏树拒答），退 ' + EXIT_ENV);
            return EXIT_ENV;
        }
        console.log('· ' + commit.why + '，预演树可回放');
        const sLocal = runStaticChecks(ROOT);
        const sUp = runStaticChecks(workDir);
        printTable('静态判据（本树 vs 上游预演）：', ['判据', '本树', '上游', '结论'],
            staticChecks().map(c => {
                const l = sLocal.find(x => x.key === c.key);
                const u = sUp.find(x => x.key === c.key);
                let v = '不变';
                if (l.code === 0 && u.code !== 0) v = '❌ 退化';
                else if (l.code !== 0 && u.code === 0) v = '✅ 转绿';
                else if (l.code !== 0 && u.code !== 0) v = (l.n !== null && u.n !== null && l.n !== u.n) ? '仍红·换批' : '仍红';
                return [c.label, l.metric + (l.code ? ' (退' + l.code + ')' : ''), u.metric + (u.code ? ' (退' + u.code + ')' : ''), v];
            }));
        let diff = null;
        if (full) {
            const stLocal = path.join(workDir, '..', '.hc-pre-local-' + process.pid + '.json');
            const stUp = path.join(workDir, '..', '.hc-pre-up-' + process.pid + '.json');
            console.log('');
            console.log('· 规则回放（本树）…');
            const rl = runRulesReplay(ROOT, stLocal);
            console.log('  exit=' + rl.code + '  ' + pickVerdictLine(rl.raw, rl.code));
            console.log('· 规则回放（上游预演树）…');
            const ru = runRulesReplay(workDir, stUp);
            console.log('  exit=' + ru.code + '  ' + pickVerdictLine(ru.raw, ru.code));
            if (rl.stats && ru.stats) {
                diff = diffRuleStats(rl.stats, ru.stats);
                printDiff(diff, ru.stats.cases);
            } else {
                console.log('⚠ 规则统计 JSON 未取到（本树 ' + (rl.stats ? 'ok' : 'null') + ' / 上游 ' + (ru.stats ? 'ok' : 'null') + '），规则侧判为未取到');
            }
            for (const p of [stLocal, stUp]) { try { fs.unlinkSync(p); } catch (e) { /* 忽略 */ } }
        } else {
            console.log('');
            console.log('规则回放：未比（quick 模式只跑静态四项；逐规则对比用 --full，双边约 8~10 分钟）');
        }
        const sFlatL = sLocal.map(x => ({ key: x.key, label: x.label, code: x.code }));
        const sFlatU = sUp.map(x => ({ key: x.key, label: x.label, code: x.code }));
        const v = diff
            ? verdict(diff, sFlatL, sFlatU)
            : { ok: true, reasons: [], local: null, upstream: null };
        if (!diff) {
            for (const u of sFlatU) {
                const l = sFlatL.find(x => x.key === u.key);
                if (!l) v.reasons.push('静态判据缺项：' + u.label + '（本树未跑出来）');
                else if (l.code === 0 && u.code !== 0) v.reasons.push('静态判据退化：' + u.label + '（本树通过 → 上游退 ' + u.code + '）');
            }
            v.ok = v.reasons.length === 0;
        }
        console.log('');
        if (v.ok) {
            if (full) console.log('RESULT: PASS —— 预演未见退化（六项 + 逐规则：无新增红、无假绿、静态四项不退）');
            else console.log('RESULT: PASS —— 静态项未见退化（规则侧未比；本结论不构成可落依据，判可落须 --full）');
            exitCode = EXIT_OK;
        } else {
            console.log('RESULT: FAIL —— ' + (full ? '不可直接落' : '静态项已退化（规则侧未比）') + '（' + v.reasons.join('；') + '）');
            exitCode = EXIT_NOT_LANDABLE;
        }
    } catch (e) {
        console.log('⛔ 内部异常：' + (e && e.message ? e.message : e));
        console.log('RESULT: 未完成 —— 异常中断，退 ' + EXIT_ENV);
        exitCode = EXIT_ENV;
    } finally {
        if (keep) {
            console.log('· --keep：保留预演树 ' + workDir + '（人工翻查后请自行 git worktree remove --force）');
        } else {
            cleaned = cleanupWorktree(workDir);
            console.log('· 清理自证：worktree ' + (cleaned.clean ? '已删除、注册表零残留' : '清理不干净 —— ' + cleaned.notes.join('；')));
            if (!cleaned.clean && exitCode === EXIT_OK) exitCode = EXIT_ENV;
        }
    }
    console.log('自证：本仓 HEAD=' + shortSha(localHead) + ' 未改动；预演树路径=' + workDir + (keep ? '（保留）' : '（已删）'));
    return exitCode;
}
try {
    process.exit(main(process.argv.slice(2)));
} catch (e) {
    console.error('上游落地预演 异常退出：' + (e && e.stack ? e.stack : e));
    process.exit(EXIT_ENV);
}
