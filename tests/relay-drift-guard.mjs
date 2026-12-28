import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
export const VER = 'tests/relay-drift-guard.mjs V1.1.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..');
const SKIP_DIR = new Set(['.mut', '.git', 'node_modules', '.handoff']);
const SUFFIX = /\.(?:js|mjs|json|html|txt|md)$/i;
const RE_UNRESOLVED = /^(?:UU|AA|DD|AU|UA|DU|UD)$/;
const RE_AUTO_GEN = /^tests\/baselines\//;
const MAIN_DIRS = ['core', 'modules', 'render', 'player', 'ui', 'fx', 'infra', 'content'];
export function findConflictMarkers(rel, src) {
    const hits = [];
    src.split(/\r?\n/).forEach((line, i) => {
        if (/^(?:<<<<<<< |>>>>>>> )/.test(line)) {
            hits.push({ rel, line: i + 1, text: line.trim().slice(0, 80) });
        }
    });
    return hits;
}
export function fingerprint(entries) {
    const s = entries.slice()
        .sort((a, b) => a.rel.localeCompare(b.rel))
        .map(e => e.rel + ':' + e.hash)
        .join('\n');
    return crypto.createHash('sha256').update(s).digest('hex').slice(0, 12);
}
function walk(dir, out = []) {
    for (const name of fs.readdirSync(dir)) {
        if (SKIP_DIR.has(name)) continue;
        const abs = path.join(dir, name);
        let st;
        try { st = fs.statSync(abs); } catch { continue; }
        if (st.isDirectory()) walk(abs, out);
        else if (SUFFIX.test(name)) out.push(abs);
    }
    return out;
}
function fileHash(rel) {
    try {
        return crypto.createHash('sha256')
            .update(fs.readFileSync(path.join(REPO, rel)))
            .digest('hex').slice(0, 16);
    } catch { return '-'; }
}
export function classifyRows(rows) {
    const unresolved = [], pending = [], autoGen = [], mainPending = [];
    for (const row of rows) {
        const code = row.slice(0, 2);
        const rel = row.slice(3).trim().replace(/^"|"$/g, '');
        if (!rel) continue;
        if (RE_UNRESOLVED.test(code)) { unresolved.push(`${code} ${rel}`); continue; }
        if (code === '  ') continue;                       // 未改动
        if (rel.startsWith('tests/')) {
            if (RE_AUTO_GEN.test(rel)) autoGen.push(rel);  // 体检自产：跑一次就变，不进指纹
            else pending.push(rel);
        } else {
            mainPending.push(rel);
        }
    }
    return { unresolved, pending, autoGen, mainPending };
}
function selftest() {
    const cases = [
        ['真冲突残留（两侧标记）', 'const a=1;\n<<<<<<< HEAD\nconst a=2;\n>>>>>>> minimax\n', 2],
        ['只残留一侧也要抓', '<<<<<<< HEAD\nconst a=1;\n', 1],
        ['注释里提到不算', '// <<<<<<< HEAD 是合并标记示例\nconst a=1;\n', 0],
        ['Markdown 分隔线不算', '标题\n=======\n正文\n', 0],
        ['正常代码', 'export const A = 1;\n', 0]
    ];
    let bad = 0;
    console.log('=== 并行接力漂移守门 · 自证 ===');
    for (const [name, src, want] of cases) {
        const got = findConflictMarkers('x.js', src).length;
        const ok = got === want;
        if (!ok) bad++;
        console.log(`  ${ok ? '✅' : '❌'} ${name} → ${got} 处（期望 ${want}）`);
    }
    const e1 = [{ rel: 'b.js', hash: 'bb' }, { rel: 'a.js', hash: 'aa' }];
    const e2 = [{ rel: 'a.js', hash: 'aa' }, { rel: 'b.js', hash: 'bb' }];
    const e3 = [{ rel: 'a.js', hash: 'aa' }, { rel: 'b.js', hash: 'cc' }];
    const f1 = fingerprint(e1);
    const fpOk = f1 === fingerprint(e2) && f1 !== fingerprint(e3);
    if (!fpOk) bad++;
    console.log(`  ${fpOk ? '✅' : '❌'} 指纹与顺序无关、改一字即变（${f1}）`);
    const rows = [
        ' M tests/rule-binding-drift-selftest.mjs',   // tests 真实改动 → pending
        '?? tests/relay-drift-guard.mjs',             // 未跟踪新增 → pending
        ' M tests/baselines/xinhun-death-case.json',  // 体检自产 → autoGen（不进指纹）
        ' M core/204-buff-system.js',                 // 主代码 → mainPending
        '?? modules/390-rewind-core.js',              // 主代码新增 → mainPending
        'UU tests/conflicted.js',                     // 未解决冲突 → unresolved
        '   tests/clean.js'                           // 未改动 → 忽略
    ];
    const c = classifyRows(rows);
    const splitCases = [
        ['tests 真实改动进 pending', c.pending.length === 2 && c.pending.includes('tests/rule-binding-drift-selftest.mjs')],
        ['体检自产产物归 autoGen', c.autoGen.length === 1 && c.autoGen[0] === 'tests/baselines/xinhun-death-case.json'],
        ['主代码改动归 mainPending', c.mainPending.length === 2 && c.mainPending.includes('modules/390-rewind-core.js')],
        ['未解决冲突单独归类', c.unresolved.length === 1],
        ['自产产物不进 tests 指纹', !c.pending.includes('tests/baselines/xinhun-death-case.json')]
    ];
    for (const [name, ok] of splitCases) {
        if (!ok) bad++;
        console.log(`  ${ok ? '✅' : '❌'} ${name}`);
    }
    const onlyAuto = fingerprint(c.autoGen.map(rel => ({ rel, hash: 'x' })));
    console.log(`  ℹ 说明：自产产物若进指纹，指针会随每次体检运行而变（实测 RELAY-69658c54ae2f → RELAY-1eca046d1c3d）；现口径下其指纹=${onlyAuto}`);
    console.log(bad ? `RESULT: FAIL（${bad} 条自证不符）` : 'RESULT: PASS（' + (6 + splitCases.length) + ' 条自证全过）');
    process.exit(bad ? 1 : 0);
}
if (process.argv.includes('--selftest')) selftest();
const files = walk(HERE);
const mainFiles = [];
for (const d of MAIN_DIRS) {
    const base = path.join(REPO, d);
    if (fs.existsSync(base)) mainFiles.push(...walk(base));
}
const markers = [];
for (const abs of files.concat(mainFiles)) {
    let src;
    try { src = fs.readFileSync(abs, 'utf8'); } catch { continue; }
    const rel = path.relative(REPO, abs).replace(/\\/g, '/');
    markers.push(...findConflictMarkers(rel, src));
}
const gs = spawnSync('git', ['-c', 'core.quotepath=false', 'status', '--porcelain'], {
    cwd: REPO, encoding: 'utf8', timeout: 15000, windowsHide: true
});
const gitOk = gs.status === 0 && !gs.error;
const rows = gitOk ? String(gs.stdout || '').split(/\r?\n/).filter(Boolean) : [];
const { unresolved, pending, autoGen, mainPending } = classifyRows(rows);
const ok = markers.length === 0 && unresolved.length === 0;
console.log('=== 并行接力漂移守门（双人接力防打架）===');
console.log(`  扫 ${files.length} 个 tests/ 文件 + ${mainFiles.length} 个主代码文件 · 冲突标记残留 ${markers.length} 处 · 未解决冲突 ${unresolved.length} 个`);
for (const m of markers.slice(0, 10)) console.log(`  ❌ ${m.rel}:${m.line} ${m.text}`);
for (const u of unresolved.slice(0, 10)) console.log('  ❌ 未解决 ' + u);
if (gitOk) {
    console.log(`  ℹ tests/ 未提交改动 ${pending.length} 个 —— 当前体检跑的是工作树，不是 HEAD`);
    for (const rel of pending.slice(0, 20)) console.log(`     - ${rel}  ${fileHash(rel)}`);
    if (pending.length > 20) console.log(`     ... 其余 ${pending.length - 20} 个略`);
    if (autoGen.length) {
        console.log(`  ℹ 体检自产产物 ${autoGen.length} 个（跑体检即重写，不计入指纹）: ${autoGen.join(', ')}`);
    }
    const fp = fingerprint(pending.map(rel => ({ rel, hash: fileHash(rel) })));
    console.log(`  ℹ 工作树指纹 RELAY-${fp} —— 交接给下一棒核对；变了说明有人动过同一批文件`);
    if (mainPending.length) {
        console.log(`  ℹ 主代码侧未提交改动 ${mainPending.length} 个 —— 体检的规则是对着主代码跑的，主代码变了基线一样漂：`);
        for (const rel of mainPending.slice(0, 20)) console.log(`     - ${rel}  ${fileHash(rel)}`);
        if (mainPending.length > 20) console.log(`     ... 其余 ${mainPending.length - 20} 个略`);
        const mfp = fingerprint(mainPending.map(rel => ({ rel, hash: fileHash(rel) })));
        console.log(`  ℹ 主代码指纹 RELAY-MAIN-${mfp} —— 下一棒开工先核这一枚`);
    } else {
        console.log('  ℹ 主代码侧无未提交改动（RELAY-MAIN-空）');
    }
} else {
    console.log('  ℹ 非 git 工作树或 git 不可用 ⇒ 跳过漂移显形，冲突标记扫描仍然有效');
}
if (!ok) console.log('  ⇒ 先把合并冲突解干净再跑体检；不要改本守门的判据来刷绿');
console.log(ok ? 'RESULT: PASS' : 'RESULT: FAIL');
process.exit(ok ? 0 : 1);
