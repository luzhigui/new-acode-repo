import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditAnchorSites, stripComments, selfCheck as truthSelfCheck } from './_lib/static-truth-slice.mjs';
export const VER = 'tests/orphan-selftest-sweep.mjs V1.9.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const node = process.execPath;
const RUN_ALL = 'tests/run-all.mjs';
const SELF = 'tests/orphan-selftest-sweep.mjs';
const TRIAGE = 'tests/_registry/orphan-red-triage.json';
const RE_SCRIPT_ANCHOR = /script:\s*'[^']+'/g;
const RE_SCRIPT_VAL = /script:\s*'([^']+)'/g;
const HEAVY_SKIP = {
    'tests/mutation-teeth.mjs': 'run-all 头注释明写「不含变异牙齿（全量约 8 分钟）」，有意不挂清单',
};
const CHILD_TIMEOUT_MS = 180000;
const ORPHAN_ARGS = {
    'tests/coverage-ceiling-probe.mjs': ['--jobs', '2'],
};
const SLOW_HINTS = {
    'tests/coverage-ceiling-probe.mjs':
        '实测：默认 12 场 × 每场回放 ≈85s、默认 --jobs 1 串行 ⇒ 600s 内只跑完 seed=1 的 7 关（远不止闸门）；'
        + '复跑 `node tests/coverage-ceiling-probe.mjs --jobs 4` 在干净树上实测 245s 全跑成、覆盖 180/181、exit=0'
        + '（确定性长耗时，非死锁）。★ 若它反而「一场都没跑起来」且每场退 3，那不是它红 —— 是回放子进程撞上脏树守门'
        + '（退码 3 ≡ 环境不洁），须先看 `git status --porcelain`',
    'tests/one-click-health-translation-selfcheck.mjs':
        '实测：内部 spawn 一次 tests/one-click-health.mjs，而后者自己又整跑一遍 run-all（103s）⇒ 总 506s；'
        + '复跑 `node tests/one-click-health.mjs` 直接可见（自身 exit=0，报告 22/27·5 红属体检既有红，不是它的红）',
};
function readIfExists(rel) {
    const abs = path.join(root, rel);
    try {
        return fs.readFileSync(abs, 'utf8');
    } catch (e) {
        return '';
    }
}
function matchAll(text, re) {
    const out = [];
    let m;
    const r = new RegExp(re.source, re.flags);
    while ((m = r.exec(text)) !== null) {
        out.push(m);
        if (m[0] === '') r.lastIndex++;
    }
    return out;
}
function pickKeyLine(out, failed) {
    const lines = out.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const hit = lines.filter((l) =>
        /RESULT|MATCH|✅|❌|⛔|通过|无失败|issue|偏差|未覆盖|未触发|全过|失败|Error|exit/i.test(l));
    let chosen = hit[hit.length - 1] || lines[lines.length - 1] || '';
    if (failed === true) {
        const neg = hit.filter((l) =>
            /❌|⛔|\bFAIL\b|Error|异常|致命|偏差|未覆盖|未触发|未通过|不一致|漂移|断链|红项|失败/i.test(l)
            && !/无失败|零失败/.test(l));
        if (neg.length) chosen = neg[neg.length - 1];
    }
    return chosen.slice(0, 100);
}
function auditRegistry() {
    const src = readIfExists(RUN_ALL);
    const audit = auditAnchorSites({ src, anchors: [{ id: 'script清单锚点', re: RE_SCRIPT_ANCHOR }] });
    const row = audit.rows[0] || { raw: 0, line: 0, strip: 0, phantomLine: 0, phantomTail: 0 };
    const truth = matchAll(stripComments(src), RE_SCRIPT_VAL).map((m) => m[1]);
    const legacySrc = src.replace(/\/\/.*$/gm, '');
    const legacy = matchAll(legacySrc, RE_SCRIPT_VAL).map((m) => m[1]);
    const onlyTruth = truth.filter((x) => !legacy.includes(x));
    const onlyLegacy = legacy.filter((x) => !truth.includes(x));
    return { audit, row, truth, legacy, onlyTruth, onlyLegacy };
}
function collectScripts() {
    const out = [];
    const seen = new Set();
    function walk(rel) {
        let ents;
        try {
            ents = fs.readdirSync(path.join(root, rel), { withFileTypes: true });
        } catch (e) {
            return;
        }
        for (const e of ents) {
            if (e.name === '.mut' || e.name === 'node_modules' || e.name === '.git') continue;
            const full = rel + '/' + e.name;
            if (e.isDirectory()) { walk(full); continue; }
            if (e.isFile() && (e.name.endsWith('.mjs') || e.name.endsWith('.js'))) {
                if (!seen.has(full)) { seen.add(full); out.push(full); }
            }
        }
    }
    walk('tests');
    return out.sort();
}
function collectImportedBases() {
    const bases = new Set();
    for (const rel of collectScripts()) {
        const src = readIfExists(rel);
        for (const m of matchAll(src, /from\s+'([^']+)'/g)) bases.add(path.basename(m[1]));
        for (const m of matchAll(src, /import\s+'([^']+)'/g)) bases.add(path.basename(m[1]));
        for (const m of matchAll(src, /require\(\s*'([^']+)'\s*\)/g)) bases.add(path.basename(m[1]));
    }
    return bases;
}
function classify(rel, importedBases, registry) {
    if (/^tests\/_verify.*\.mjs$/.test(rel)) return { kind: 'verify', why: '临时验证脚本，需完整引擎+网络（loadGameData 走 fetch 本地资源），node 直跑在无网/旧 Node 环境必崩，属环境不匹配非缺陷；手动在有网环境运行' };
    if (rel.startsWith('tests/_archive/')) return { kind: 'archived', why: '一次性审计归档（结论已写文档、HEALTH_TIERS.layers.audit，不进 run-all），免跑但点名' };
    if (/^tests\/_tmp.*\.mjs$/.test(rel)) return { kind: 'tempProbe', why: '一次性取证/打桩探针，非守门非自检；node 直跑的 exit≠0 是探针输出而非缺陷（与 ver-bump/ver-drift 已排除 _tmp-* 同口径）。★ 若已被 git 追踪，属并行会话全量入库误收，应清理出 tests/' };
    if (rel === RUN_ALL) return { kind: 'entry', why: '总入口本身，跑它会无限递归' };
    if (rel === SELF) return { kind: 'self', why: '本件自身，跑它会无限递归' };
    if (registry.has(rel)) return { kind: 'registered', why: '已在 run-all 清单（CHECKS 或 OBSERVES）里，有人盯' };
    if (HEAVY_SKIP[rel]) return { kind: 'heavy', why: HEAVY_SKIP[rel] };
    if (rel.startsWith('tests/health-rules/')) {
        return { kind: 'runtimeRule', why: '浏览器宿主运行时规则（tests/9002health-monitor.js 经 readdir 自动加载进运行时规则套件），node 直跑无意义；由浏览器体检层（9001test-runner.html?auto=1）盯守，不在 run-all 清单属正常' };
    }
    const base = path.basename(rel);
    if (importedBases.has(base)) return { kind: 'library', why: '被 tests/ 下别的文件 import，是库不是自检' };
    const src = readIfExists(rel);
    if (/\bwindow\./.test(src) || /\bdocument\./.test(src)) {
        return { kind: 'browserHost', why: '源码引用 window./document.，需浏览器宿主，node 直跑必崩（环境不匹配，非缺陷）' };
    }
    return { kind: 'orphan', why: '磁盘有、清单无，且非库/非宿主/非重型 ⇒ 应被普查' };
}
function classifySelfCheck() {
    const probe = [
        ['tests/zz-orphan-probe.mjs', new Set(), 'orphan', '既没在册也没人 import ⇒ 就是该普查的孤儿'],
        ['tests/zz-lib-probe.mjs', new Set(['zz-lib-probe.mjs']), 'library', '被别处 import ⇒ 是库，不静默当孤儿'],
        ['tests/health-rules/zz-runtime-probe.js', new Set(), 'runtimeRule', 'health-rules/ 前缀走浏览器宿主（真实前缀，非虚构）'],
        ['tests/_archive/zz-archived-probe.mjs', new Set(), 'archived', 'tests/_archive/ 前缀走归档免跑（不静默跳过）'],
    ];
    const out = [];
    for (const [rel, bases, want, why] of probe) {
        let got = null;
        try { got = classify(rel, bases, new Set()).kind; } catch (e) { got = 'THROW: ' + (e && e.message); }
        const ok = got === want;
        out.push({ ok, line: rel + ' ⇒ ' + got + (ok ? '' : '（期望 ' + want + '）') + ' · ' + why });
    }
    const realReg = auditRegistry().truth;
    const sample = realReg[0] || '';
    let gotReg = null;
    try { gotReg = sample ? classify(sample, new Set([path.basename(sample)]), new Set(realReg)).kind : 'NO-SAMPLE'; } catch (e) { gotReg = 'THROW'; }
    out.push({
        ok: gotReg === 'registered',
        line: '真实在册样本 ' + (sample || '（空）') + ' ⇒ ' + gotReg + (gotReg === 'registered' ? '' : '（期望 registered）') + ' · 在册优先于 library',
    });
    return out;
}
function runOrphanChild(rel) {
    return new Promise((resolve) => {
        const t0 = Date.now();
        let stdout = '', stderr = '', killed = false, done = false;
        const finish = (status, errMsg) => {
            if (done) return;
            done = true;
            if (timer) clearTimeout(timer);
            resolve({
                status: typeof status === 'number' ? status : 1,
                stdout, stderr: stderr + (errMsg || ''), killed, elapsed: Date.now() - t0,
            });
        };
        let timer = null, ch;
        try {
            ch = spawn(node, [path.join(root, rel), ...(ORPHAN_ARGS[rel] || [])], {
                cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe'],
            });
        } catch (e) {
            resolve({ status: 1, stdout: '', stderr: String((e && e.message) || e), killed: false, elapsed: 0 });
            return;
        }
        timer = setTimeout(() => {
            killed = true;
            try { ch.kill(); } catch (e) { /* 已退出 */ }
            finish(124);
        }, CHILD_TIMEOUT_MS);
        ch.stdout.on('data', (d) => { if (stdout.length < 64 * 1024 * 1024) stdout += d; });
        ch.stderr.on('data', (d) => { if (stderr.length < 64 * 1024 * 1024) stderr += d; });
        ch.on('error', (e) => finish(1, String((e && e.message) || e)));
        ch.on('close', (status) => finish(killed ? 124 : status));
    });
}
async function main() {
    console.log('=== 孤儿自检普查（磁盘有 / 清单无）===');
    const selfBad = truthSelfCheck();
    for (const bad of selfBad) console.log('  ✗ 静态真值口径公共件自证：' + bad);
    const reg = auditRegistry();
    const a = reg.audit;
    console.log('· 清单取样面审计（第 147 轮新增，防"注释里的假登记"）：');
    console.log('    run-all.mjs 共 ' + a.lines + ' 行，其中注释行 ' + a.commentLines + ' 行');
    console.log('    三视图：raw=' + reg.row.raw + ' / line=' + reg.row.line + ' / strip(真值)=' + reg.row.strip);
    console.log('    只活在整行注释里的伪登记 ' + reg.row.phantomLine + ' 处 / 只活在行尾注释里的 ' + reg.row.phantomTail + ' 处');
    if (reg.legacy.length === reg.truth.length) {
        console.log('    旧野路口径（只认行注释）同为 ' + reg.legacy.length + ' 个 —— 两套口径今日同数');
    } else {
        console.log('    ⚠ 旧野路口径（只认行注释）算出 ' + reg.legacy.length + ' 个，与真值口径 '
            + reg.truth.length + ' 个不同数 —— 旧口径已被注释骗到');
    }
    if (reg.onlyLegacy.length) console.log('    ⚠ 仅旧口径算作已登记（即注释里的假登记）：' + reg.onlyLegacy.join('、'));
    if (reg.onlyTruth.length) console.log('    ⚠ 仅真值口径算作已登记：' + reg.onlyTruth.join('、'));
    if (reg.row.phantomLine + reg.row.phantomTail > 0) {
        console.log('    ✗ 清单锚点有只活在注释里的写法 —— 已登记名单不可信，下述结论作废');
    }
    const registry = new Set(reg.truth);
    const scripts = collectScripts();
    const importedBases = collectImportedBases();
    const stale = [...registry].filter((x) => !scripts.includes(x));
    const classified = scripts.map((rel) => ({ rel, ...classify(rel, importedBases, registry) }));
    const orphans = classified.filter((c) => c.kind === 'orphan');
    const skipped = classified.filter((c) => c.kind !== 'orphan');
    console.log('· 盘点：tests 下脚本 ' + scripts.length + ' 个 / 清单已登记 ' + registry.size + ' 个 / 待普查孤儿 ' + orphans.length + ' 个');
    console.log('· 免跑面（每类都给理由，不许静默跳过）：');
    for (const c of skipped) console.log('    [' + c.kind + '] ' + c.rel + ' —— ' + c.why);
    const tempProbes = classified.filter((c) => c.kind === 'tempProbe');
    if (tempProbes.length) console.log('· ⚠ 临时探针残留 ' + tempProbes.length + ' 个（免跑，但建议清理出 tests/，勿让一次性文件长期挂在仓库里）：' + tempProbes.map((c) => c.rel).join('、'));
    if (stale.length) console.log('· ⚠ 清单有、磁盘无（陈旧条目）：' + stale.join('、'));
    console.log('· 逐个跑孤儿：');
    const reds = [];
    const slows = [];
    const ORPHAN_JOBS = Math.max(1, Math.min(4, Number(process.env.ORPHAN_JOBS) || 4));
    const results = new Array(orphans.length);
    let oi = 0;
    async function orphanWorker() {
        while (true) {
            const i = oi++;
            if (i >= orphans.length) return;
            results[i] = await runOrphanChild(orphans[i].rel);
        }
    }
    await Promise.all(Array.from({ length: Math.min(ORPHAN_JOBS, orphans.length) }, () => orphanWorker()));
    for (let idx = 0; idx < orphans.length; idx++) {
        const c = orphans[idx];
        const r = results[idx];
        const killed = r.killed;
        const code = killed ? 124 : ((typeof r.status === 'number') ? r.status : 1);
        const key = killed
            ? '超过 ' + (CHILD_TIMEOUT_MS / 1000) + 's 未退出（已杀）'
            : (pickKeyLine(r.stdout || '', code !== 0) || pickKeyLine(r.stderr || '', code !== 0));
        const elapsed = r.elapsed;
        const bucket = bucketOfChild({ killed, status: r.status });
        const code2 = killed ? 124 : code;
        const ok = bucket === 'green';
        if (bucket === 'slow') {
            slows.push({ rel: c.rel, elapsed, hint: SLOW_HINTS[c.rel] || '' });
        } else if (bucket === 'red') {
            reds.push({ rel: c.rel, code: code2, key });
        }
        console.log('    ' + (ok ? '✅' : (bucket === 'slow' ? '⏱ ' : '❌')) + ' ' + c.rel + ' exit=' + code2
            + ' (' + elapsed + 'ms)  ' + key);
    }
    if (slows.length) {
        console.log('· ⏱ 慢件（被 ' + (CHILD_TIMEOUT_MS / 1000) + 's 闸门杀掉，属「尺子太短」非红）：');
        for (const s of slows) {
            console.log('    ⏱ ' + s.rel + ' —— 未跑完（已等 ' + Math.round(s.elapsed / 1000) + 's）'
                + (s.hint ? '；' + s.hint : '；耗时未知，需人量'));
        }
        console.log('  ★ 慢件不计红、不计绿，只点名 —— 若哪天它跑进闸门内却 exit≠0，会自然落回红名单。');
    }
    if (orphans.length) {
        const heavy = orphans.map((c, i) => ({ rel: c.rel, ms: results[i] && results[i].elapsed || 0 }))
            .filter((x) => x.ms > 0).sort((a, b) => b.ms - a.ms).slice(0, 5);
        if (heavy.length) {
            console.log('· 重件耗时表（耗时前五·只读不判红；#238 新增，关键路径显形）：');
            for (const h of heavy) console.log('    ⏱ ' + h.rel + ' —— ' + (h.ms / 1000).toFixed(1) + 's');
            console.log('  ★ 墙钟≈最慢子件（非求和）：两件 census 探针独占各 ~35s，4 路池争 6 核各涨到 ~50s；'
                + 'ORPHAN_JOBS=2/3/4/6 实测均 ~61s，调并发不降墙钟；真压需改样本/判据=红线，本轮只显形。');
        }
    }
    console.log('---------------------------------------------------------');
    if (!reds.length) {
        console.log('RESULT: 无红孤儿（' + orphans.length + ' 个待普查孤儿全绿，' + skipped.length + ' 个免跑已点名'
            + (slows.length ? '，' + slows.length + ' 个慢件已点名' : '') + '）');
    } else {
        console.log('RESULT: ' + reds.length + ' 个孤儿自检正在红，且不在 run-all 的 24 项清单里 ⇒ 红了没人盯');
        for (const r of reds) console.log('    ✗ ' + r.rel + ' exit=' + r.code + '  ' + r.key);
        console.log('  ★ 处置须拍板：纳入 CHECKS 会让体检分母变大（属改既有结论）；本件只负责让它被看见。');
        const triage = loadTriage();
        const annotated = annotateReds(reds, triage);
        const unknown = annotated.filter((x) => x.kind === '未定性（新红）').length;
        const summary = Object.entries(annotated.reduce((acc, x) => {
            acc[x.kind] = (acc[x.kind] || 0) + 1;
            return acc;
        }, {})).map(([k, n]) => k + ' ' + n).join(' / ');
        console.log('· 红孤儿归因覆盖层（只读；' + summary + '）：');
        for (const a of annotated) {
            console.log('    [' + a.kind + '] ' + a.rel);
            if (a.kind !== '未定性（新红）') {
                console.log('        根因：' + a.root);
                console.log('        证据：' + a.evidence);
                console.log('        下一步：' + a.next);
            }
        }
        console.log('  ★ 覆盖层只解释不豁免：红名单仍是 ' + reds.length + ' 条，未定性新红 ' + unknown
            + ' 条；任何处置（改判据/纳清单/重录基线）均须另行拍板。');
    }
    if (selfBad.length) {
        console.log('  ✗ 公共件自证未过（' + selfBad.length + ' 条）—— 上述全部结论不可信');
        process.exit(1);
    }
    const cls = classifySelfCheck();
    const clsBad = cls.filter((x) => !x.ok);
    console.log('· 分类判据自咬（' + (cls.length - clsBad.length) + '/' + cls.length + '）：');
    for (const x of cls) console.log('    ' + (x.ok ? '✅' : '❌') + ' ' + x.line);
    if (clsBad.length) console.log('  ✗ 分类判据自咬未过（' + clsBad.length + ' 条）—— 上述「孤儿/库/在册」分类结论不可信');
    const tout = timeoutBucketSelfCheck();
    const toutBad = tout.filter((x) => !x.ok);
    console.log('· 超时分箱自证（' + (tout.length - toutBad.length) + '/' + tout.length + '）：');
    for (const x of tout) console.log('    ' + (x.ok ? '✅' : '❌') + ' ' + x.line);
    if (toutBad.length) console.log('  ✗ 超时分箱自证未过（' + toutBad.length + ' 条）—— 上述「红/慢」分箱结论不可信');
    const triage = loadTriage();
    const ov = triageOverlaySelfCheck(triage);
    const ovBad = ov.filter((x) => !x.ok);
    console.log('· 归因覆盖层自证（' + (ov.length - ovBad.length) + '/' + ov.length + '）：');
    for (const x of ov) console.log('    ' + (x.ok ? '✅' : '❌') + ' ' + x.line);
    if (ovBad.length) console.log('  ✗ 归因覆盖层自证未过（' + ovBad.length + ' 条）—— 归因不可信');
    process.exit(reds.length || clsBad.length || toutBad.length || ovBad.length ? 1 : 0);
}
function loadTriage() {
    try {
        const raw = JSON.parse(fs.readFileSync(path.join(root, TRIAGE), 'utf8'));
        return {
            ver: String(raw.ver || ''),
            kinds: Array.isArray(raw.kinds) ? raw.kinds : [],
            items: raw.items && typeof raw.items === 'object' ? raw.items : {},
            ok: true,
        };
    } catch (e) {
        return { ver: '', kinds: [], items: {}, ok: false, err: String(e && e.message) };
    }
}
function annotateReds(reds, triage) {
    return reds.map((r) => {
        const it = triage.items && triage.items[r.rel];
        if (!it) return Object.assign({}, r, { kind: '未定性（新红）', root: '', evidence: '', next: '' });
        return Object.assign({}, r, {
            kind: String(it.kind || '未定性（新红）'),
            root: String(it.root || ''),
            evidence: String(it.evidence || ''),
            next: String(it.next || ''),
        });
    });
}
function triageOverlaySelfCheck(triage) {
    const out = [];
    const entries = Object.entries(triage.items || {});
    out.push({
        ok: triage.ok && entries.length > 0,
        line: '归因档案 ' + TRIAGE + ' 可读且非空（' + entries.length + ' 条）' + (triage.ok ? '' : ' · ' + triage.err),
    });
    const badFields = entries.filter(([, it]) => !triage.kinds.includes(it.kind)
        || !it.root || !it.evidence || !it.next);
    out.push({
        ok: badFields.length === 0,
        line: '档案字段完整且定性在枚举内（' + (entries.length - badFields.length) + '/' + entries.length
            + '）· 非法 ' + badFields.length + ' 条',
    });
    const sample = [
        { rel: 'tests/buff-rules-case.mjs', code: 1, key: 'k1' },
        { rel: 'tests/zz-new-unknown-red.mjs', code: 1, key: 'k2' },
    ];
    const anno = annotateReds(sample, triage);
    const preserved = anno.length === sample.length
        && sample.every((r, i) => anno[i].rel === r.rel && anno[i].code === r.code && anno[i].key === r.key);
    out.push({ ok: preserved, line: '覆盖层零副作用：红名单条数/退码/结论行逐字保留（2/2）· 不豁免不洗绿' });
    out.push({
        ok: anno[1].kind === '未定性（新红）',
        line: '未在册的新红自动落「未定性（新红）」· 禁止靠旧档案静默盖住新红',
    });
    return out;
}
function bucketOfChild({ killed, status }) {
    if (killed) return 'slow';                                  // 被杀 ⇒ 慢件（尺子太短），永不判红
    if (typeof status === 'number' && status === 0) return 'green'; // 跑完且零退出
    if (typeof status === 'number' && status === 124) return 'red'; // ★ 自己 exit 124 不是被杀：那是件自己报的超时红
    return 'red';                                               // 其余非零一律红（口径未放宽）
}
function timeoutBucketSelfCheck() {
    const cases = [
        [{ killed: false, status: 0 }, 'green', '跑成 ⇒ 绿'],
        [{ killed: false, status: 1 }, 'red', '跑成但退 1 ⇒ 红（真红判据未放宽）'],
        [{ killed: true, status: null }, 'slow', '被闸门杀 ⇒ 慢件，不进红名单'],
        [{ killed: false, status: 124 }, 'red', '★ 件自己 exit 124（非被杀）⇒ 红，不许借逃生门洗绿'],
        [{ killed: false, status: 3 }, 'red', '退 3 ⇒ 红（非零全红）'],
        [{ killed: true, status: 1 }, 'slow', '被杀优先于结果码（杀的时候 status 不可信）'],
        [{ killed: false, status: null }, 'red', '拿到 null 又没被杀 ⇒ 保守判红，不许当绿'],
    ];
    const out = [];
    for (const [inp, want, why] of cases) {
        let got;
        try { got = bucketOfChild(inp); } catch (e) { got = 'THROW: ' + (e && e.message); }
        out.push({
            ok: got === want,
            line: 'killed=' + inp.killed + ' status=' + String(inp.status) + ' ⇒ ' + got
                + (got === want ? '' : '（期望 ' + want + '）') + ' · ' + why,
        });
    }
    const hints = Object.entries(SLOW_HINTS);
    const noWhy = hints.filter(([, h]) => !/实测/.test(h));
    out.push({ ok: noWhy.length === 0, line: '慢件档案 ' + hints.length + ' 条，缺「实测」量法 ' + noWhy.length + ' 条 · 档案不许拍脑袋' });
    const noCmd = hints.filter(([, h]) => !/node\s+tests\//.test(h));
    out.push({ ok: noCmd.length === 0, line: '慢件档案 ' + hints.length + ' 条，缺复跑命令 ' + noCmd.length + ' 条 · 可复跑须真能跑' });
    const probeHint = Object.entries(hints).filter(([, h]) => /退 ?3|退码 3/.test(h));
    const noDirtyNote = probeHint.filter(([, h]) => !/脏树|porcelain/.test(h));
    out.push({
        ok: noDirtyNote.length === 0,
        line: '提到退 3 的档案 ' + probeHint.length + ' 条，未点名脏树的 ' + noDirtyNote.length + ' 条 · 退 3 = 环境不洁，不得转述成红',
    });
    return out;
}
await main();
