export const VER = 'tests/ver-drift-selftest.mjs V1.5.45';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
const testsDir = here;
const SCAN_ROOT_DIRS = ['tests', 'core', 'infra', 'modules', 'player', 'render', 'ui', 'fx'];
const MIN_VER_FILES = 200;
const MIN_JS_VER_FILES = 170;
const MIN_LOG_PARSED = 60;
const EXPECT_NO_LOG = 247;
const HOLD_WHITELIST = {
    'tests/9021-baseline.js':
        'VER 会被 9021-baseline.js 写进入库产物 tests/baselines/baseline-v1.json 的 version 字段（generatedAt 同批写入）。单抬 VER 到 V1.7.2 而不动该 json，会让「已入库基线的 version」与「脚本自报的 VER」脱节。是否允许连带刷新 json 的 version 字段属动基线范畴，须白天会话拍板，故本轮只登记 hold 并把耦合面交给断言⑨盯住。'
};
const MAX_HOLD = 1;
const VER_EMBEDDED_IN = {
    'tests/9021-baseline.js': {
        artifact: 'tests/baselines/baseline-v1.json',
        how: '顶层 version 字段（9021-baseline.js 第 258 行 JSON.stringify 时写入）'
    }
};
const HEAD_LOG_WINDOW = 80;
const LOG_PATTERNS = [
    {
        id: 'A', headOnly: false, minFiles: 22,
        re: /^\s*\/\/\s*V(\d+\.\d+(?:\.\d+)?)\s*\|/,
        sample: '// V1.2.0 | 2026-10-26 第 137 轮：说明',
        note: '标准约定'
    },
    {
        id: 'B', headOnly: true, minFiles: 8,
        re: /^\s*\/\/\s*[\w.@/-]+\.(?:mjs|js)\s*\|\s*V(\d+\.\d+(?:\.\d+)?)\s*\|/,
        sample: '// tests/example.mjs | V1.0.0 | 2026-10-25 第 133 轮',
        note: '文件名前缀带竖线'
    },
    {
        id: 'C', headOnly: true, minFiles: 1,
        re: /^\s*\/\/\s*[\w.@/-]+\.(?:mjs|js)\s+V(\d+\.\d+(?:\.\d+)?)\s*$/,
        sample: '// tests/example.mjs V1.0.0',
        note: '文件名前缀无竖线'
    },
    {
        id: 'D', headOnly: false, minFiles: 6,
        re: /^\s*\/\/\s*V(\d+\.\d+(?:\.\d+)?)\s*[（(]/,
        sample: '// V6.1.13（2026-10-19 第 103 轮）：说明',
        note: '中文全角括号'
    },
];
const RE_VER = /^(?:export\s+)?const\s+VER\s*=\s*'([^']*)'/m;
const RE_VER_ALL = /^(?:export\s+)?const\s+VER\s*=\s*'[^']*'/gm;
const RE_HOLD = /^\s*\/\/\s*(?:[★>*\-•]\s*)*VER-HOLD-DECL\b/;
const SCAN_EXTS = ['.mjs', '.js'];
function collect(dir, out) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        if (e.name === '.mut' || e.name === 'node_modules' || e.name.startsWith('.')
            || e.name.startsWith('_tmp') || e.name.startsWith('_verify')) continue;
        const p = path.join(dir, e.name);
        if (e.isDirectory()) collect(p, out);
        else if (SCAN_EXTS.some(ext => e.name.endsWith(ext))) out.push(p);
    }
    return out;
}
function cmpVer(a, b) {
    const pa = a.split('.').map(Number);
    const pb = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) {
        const x = pa[i] || 0;
        const y = pb[i] || 0;
        if (x !== y) return x - y;
    }
    return 0;
}
const files = [];
for (const d of SCAN_ROOT_DIRS) {
    const dp = d === 'tests' ? testsDir : path.join(repoRoot, d);
    if (fs.existsSync(dp)) collect(dp, files);
}
files.sort();
const recs = [];
const noVerFiles = [];
const noLogFiles = [];
const fmtHits = {};
for (const f of files) {
    const src = fs.readFileSync(f, 'utf8');
    const rel0 = path.relative(repoRoot, f).split(path.sep).join('/');
    const m = src.match(RE_VER);
    if (!m) { noVerFiles.push(rel0); continue; }
    const rel = path.relative(repoRoot, f).split(path.sep).join('/');
    const raw = m[1];
    const parsed = raw.match(/^(\S+)\s+V(\d+\.\d+(?:\.\d+)?)$/);
    const dupVer = (src.match(RE_VER_ALL) || []).length;
    const logVers = [];
    const hitFmt = new Set();
    let hold = false;
    const lines = src.split('\n');
    for (let li = 0; li < lines.length; li++) {
        const ln = lines[li];
        for (const p of LOG_PATTERNS) {
            if (p.headOnly && li >= HEAD_LOG_WINDOW) continue;
            const lm = ln.match(p.re);
            if (lm) { logVers.push(lm[1]); hitFmt.add(p.id); }
        }
        if (RE_HOLD.test(ln)) hold = true;
    }
    for (const id of hitFmt) fmtHits[id] = (fmtHits[id] || 0) + 1;
    const uniq = [...new Set(logVers)].sort(cmpVer);
    if (uniq.length === 0) noLogFiles.push(rel);
    recs.push({
        rel,
        raw,
        verPath: parsed ? parsed[1] : null,
        verNum: parsed ? parsed[2] : null,
        logMax: uniq.length ? uniq[uniq.length - 1] : null,
        hold,
        dupVer,
        unparseable: !parsed
    });
}
const bad = [];
const push = (no, msg) => bad.push(`断言${no} ${msg}`);
if (recs.length < MIN_VER_FILES) {
    push('①', `带 VER 常量的文件数 ${recs.length} < 下限 ${MIN_VER_FILES}（抽取器可能已失效，禁止以空集出绿）`);
}
for (const r of recs) {
    if (r.unparseable) {
        push('⑦', `${r.rel}：VER 常量无法解析为「<路径> V<x.y.z>」，实际为 '${r.raw}'`);
    } else if (r.verPath !== r.rel) {
        push('⑦', `${r.rel}：VER 常量里写的路径是 '${r.verPath}'，与文件实际路径不符（疑似复制粘贴串号）`);
    }
}
const jsWithVer = recs.filter(r => /\.[cm]?js$/.test(r.rel) && !r.rel.endsWith('.mjs')).length;
if (jsWithVer < MIN_JS_VER_FILES) {
    push('⑧', `带 VER 的 .js 文件 ${jsWithVer} < 下限 ${MIN_JS_VER_FILES}（V1.0.0 的坑：总数达标但整类后缀被漏采）`);
}
for (const [srcRel, spec] of Object.entries(VER_EMBEDDED_IN)) {
    const r = recs.find(x => x.rel === srcRel);
    if (!r) {
        push('⑨', `耦合登记里的 ${srcRel} 不存在或没有 VER 常量（登记已失效）`);
        continue;
    }
    const ap = path.join(repoRoot, spec.artifact);
    if (!fs.existsSync(ap)) {
        push('⑨', `${srcRel} 的耦合产物 ${spec.artifact} 不存在了`);
        continue;
    }
    let artVer = null;
    try {
        const art = JSON.parse(fs.readFileSync(ap, 'utf8'));
        artVer = typeof art.version === 'string' ? art.version : null;
    } catch {
        push('⑨', `耦合产物 ${spec.artifact} 无法解析为 JSON`);
        continue;
    }
    if (artVer === null) {
        push('⑨', `耦合产物 ${spec.artifact} 缺少 version 字段（${spec.how}）`);
    } else if (artVer !== r.raw) {
        push('⑨', `${srcRel} 的 VER 已写成 '${r.raw}'，但耦合产物 ${spec.artifact} 的 version 仍是 '${artVer}' —— 抬 VER 必须连带刷新产物，否则事后无从追溯产物按哪一版口径生成`);
    }
}
const NO_VER_WHITELIST = [
    'tests/_lib/buff-picker.mjs',
    'tests/_lib/hex-key-refs.mjs',          // 2026-11-08 上游新增，海克斯键引用唯一来源
    'tests/_lib/rule-internal-filter.mjs',  // 2026-11-11 第 206 轮夜间新增：纯结构判定 helper，无 VER 常量（第 209 轮补登）
    'tests/_lib/stats-thresholds.mjs',      // 2026-11-08 上游新增
    'tests/buff-rules-case.mjs',
    'tests/coverage-ledger.mjs',            // 2026-11-08 上游新增
    'tests/fact-coverage-selftest.mjs',
    'tests/hp-death-exit-guard.mjs',        // 2026-11-08 上游新增
    'tests/manifest-fresh-selftest.mjs',
    'tests/mod-source-closure.mjs',         // 2026-11-08 上游新增
    'tests/render-assert-skeleton.mjs',     // 2026-11-08 上游新增
    'tests/silent-relocate-judge-selftest.mjs'
];
const noVerSet = new Set(noVerFiles);
for (const rel0 of noVerSet) {
    if (!NO_VER_WHITELIST.includes(rel0)) {
        push('⑩', `${rel0} 没有 VER 常量且未在 NO_VER_WHITELIST 登记（新增孤儿，版本无从追溯）`);
    }
}
for (const rel0 of NO_VER_WHITELIST) {
    if (!noVerSet.has(rel0)) {
        push('⑩', `NO_VER_WHITELIST 里的 ${rel0} 现已带上 VER 常量，登记应删除（腐烂条目不许挂着骗人）`);
    }
}
for (const r of recs) {
    if (r.dupVer > 1) {
        push('⑫', `${r.rel} 里声明了 ${r.dupVer} 处 VER 常量 —— 只有第一处会被比对，其余是永不生效的谎言（应合并为一处）`);
    }
}
const logParsed = recs.filter(r => r.logMax).length;
if (logParsed < MIN_LOG_PARSED) {
    push('⑪', `有可解析版本日志的文件 ${logParsed} < 下限 ${MIN_LOG_PARSED}（版本日志抽取器可能已失效：此时②会跳过全部文件、①仍按 VER 数放行，形成「比对 0 个却打印全绿」的假绿）`);
}
if (noLogFiles.length > EXPECT_NO_LOG) {
    push('⑬', `有 VER 但无版本日志的文件 ${noLogFiles.length} > 登记 ${EXPECT_NO_LOG}（新增了无法比对版本的孤儿，或某文件的版本日志被写坏了）`);
} else if (noLogFiles.length < EXPECT_NO_LOG) {
    push('⑬', `有 VER 但无版本日志的文件 ${noLogFiles.length} < 登记 ${EXPECT_NO_LOG}（有文件补上了日志，须回头把 EXPECT_NO_LOG 改小 —— 腐烂的登记不许挂着骗人）`);
}
for (const p of LOG_PATTERNS) {
    if (!p.sample.match(p.re)) {
        push('⑭', `版本行格式 ${p.id}（${p.note}）认不出它自己的样例行「${p.sample}」—— 该格式已失效，`
            + `其下的文件会跌进「无日志桶」而②整批跳过它们（这正是⑬看到的"孤儿"）`);
    }
    const n = fmtHits[p.id] || 0;
    if (n < p.minFiles) {
        push('⑭', `版本行格式 ${p.id}（${p.note}）只命中 ${n} 个真实文件 < 登记下限 ${p.minFiles}`
            + ` —— 该族写法正在消失，覆盖面已缩水，按实测量更新登记前不许删掉这条格式`);
    }
}
for (const r of recs) {
    if (r.unparseable || !r.logMax) continue; // 无日志条目的文件不参与本断言
    const diff = cmpVer(r.logMax, r.verNum);
    if (diff === 0) continue;
    const inList = Object.prototype.hasOwnProperty.call(HOLD_WHITELIST, r.rel);
    if (inList && r.hold) continue; // 落差由断言⑥复核
    const dir = diff > 0 ? '日志领先（漏改 VER 常量）' : 'VER 领先（升了常量却没写日志行）';
    push('②', `${r.rel}：VER=${r.verNum} 但版本日志最新为 ${r.logMax} —— ${dir}${inList ? '（虽在白名单但缺 VER-HOLD 标记）' : ''}${r.hold ? '（虽有标记但未在白名单）' : ''}`);
}
for (const rel of Object.keys(HOLD_WHITELIST)) {
    const r = recs.find(x => x.rel === rel);
    if (!r) {
        push('③', `白名单登记了 ${rel}，但该文件不存在或没有 VER 常量`);
    } else if (!r.hold) {
        push('③', `${rel} 在 hold 白名单里，但文件内找不到 VER-HOLD 标记（挂账未兑现）`);
    }
}
for (const r of recs) {
    if (r.hold && !Object.prototype.hasOwnProperty.call(HOLD_WHITELIST, r.rel)) {
        push('④', `${r.rel} 内有 VER-HOLD 标记，但未登记进白名单（私自挂 hold）`);
    }
}
const holds = Object.keys(HOLD_WHITELIST);
if (holds.length > MAX_HOLD) {
    push('⑤', `hold 白名单条数 ${holds.length} > 上限 ${MAX_HOLD}（棘轮：新增 hold 必须说明理由并显式上调上限，禁止偷偷加）`);
}
for (const rel of holds) {
    const reason = HOLD_WHITELIST[rel];
    if (!reason || !String(reason).trim()) {
        push('⑤', `hold ${rel} 未填写理由（无理由的 hold 等于免检）`);
    }
}
for (const rel of holds) {
    const r = recs.find(x => x.rel === rel);
    if (!r || r.unparseable || !r.logMax) continue;
    if (cmpVer(r.logMax, r.verNum) === 0) {
        push('⑥', `${rel} 的 VER 已归位到 ${r.verNum}（与日志一致），hold 已过期 —— 必须删除 VER-HOLD 标记与本白名单条目`);
    }
}
const scanned = recs.length;
const driftFree = recs.filter(r => r.logMax && r.verNum && cmpVer(r.logMax, r.verNum) === 0).length;
const holded = recs.filter(r => r.hold).length;
if (bad.length) {
    console.log('❌ 版本常量漂移自检失败：');
    for (const b of bad) console.log('   ' + b);
    console.log(`   扫描 ${scanned} 个带 VER 文件（其中 ${logParsed} 个可比对版本）· 无日志 ${noLogFiles.length} 个 · 无 VER ${noVerSet.size} 个 · hold ${holded} 个 · 白名单 ${holds.length} 条`);
    console.log(`❌ RESULT: FAIL —— 版本常量漂移 ${bad.length} 条（判据与 15 项断言未放宽，明细见上）`);
    process.exit(1);
}
console.log('✅ 版本常量漂移自检通过'
    + `（14 项断言：规模闸门 ${scanned}≥${MIN_VER_FILES} / 漂移零容忍 / hold 在册 / hold 在位 / hold 棘轮 ≤${MAX_HOLD} / hold 必有落差 / VER 路径自证 / 覆盖面 .js ${jsWithVer}≥${MIN_JS_VER_FILES} / VER 耦合产物一致 / 无 VER 名单相等 / 可解析日志 ${logParsed}≥${MIN_LOG_PARSED} / VER 不重复 / 无日志规模 =${EXPECT_NO_LOG} / 版本行写法四族自证与实占）`
    + ` · ${scanned} 个带 VER 文件（其中 .js ${jsWithVer} 个），**仅 ${logParsed} 个有版本日志可比对**（其余 ${noLogFiles.length} 个无日志、不参与漂移判定），${driftFree} 个 VER 与日志一致，hold ${holded} 个（白名单 ${holds.length} 条）`);
