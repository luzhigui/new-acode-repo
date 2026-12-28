export const VER = 'tests/comment-ref-scan.mjs V1.1.1';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { SCAN_DIRS as DIRS } from './_lib/health-scan-dirs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const BASELINE = path.join(here, 'comment-ref-baseline.json');
const RE = /(?<![A-Za-z0-9_])(core|infra|modules|player|render|ui|fx)\/(\d{1,3})(?!\d)/g;
export const DEFAULT_CAP_FALLBACK = 'count';
const existing = new Map();
let scanned = 0;
for (const d of DIRS) {
    const set = new Set();
    for (const f of readdirSync(path.join(root, d))) {
        if (!f.endsWith('.js')) continue;
        scanned++;
        const m = f.match(/^(\d+)-/);
        if (m) set.add(Number(m[1]));
    }
    existing.set(d, set);
}
if (scanned === 0) {
    console.log('❌ 零触发守卫：七层目录未解析出任何 .js 文件');
    process.exit(1);
}
const hits = [];   // { file, line, ref, ctx }
for (const d of DIRS) {
    for (const f of readdirSync(path.join(root, d))) {
        if (!f.endsWith('.js')) continue;
        const rel = `${d}/${f}`;
        const src = readFileSync(path.join(root, d, f), 'utf8');
        const lineStarts = [0];
        for (let i = 0; i < src.length; i++) if (src[i] === '\n') lineStarts.push(i + 1);
        const lineOf = (off) => {
            let lo = 0, hi = lineStarts.length - 1;
            while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lineStarts[mid] <= off) lo = mid; else hi = mid - 1; }
            return lo + 1;
        };
        RE.lastIndex = 0;
        let m;
        while ((m = RE.exec(src)) !== null) {
            const dir = m[1], num = Number(m[2]);
            if (existing.get(dir).has(num)) continue;   // 活引用放行
            const off = m.index;
            hits.push({ file: rel, line: lineOf(off), ref: `${dir}/${num}`, ctx: src.slice(off, off + 48).replace(/\s+/g, ' ') });
        }
    }
}
const keyOf = (h) => `${h.file}::${h.ref}`;
export function assessRatchet(baseCount, cap) {
    if (baseCount > cap) {
        return { ok: false, reason: `基线存量 ${baseCount} 键 > 冻结上限 ${cap} 键（基线被写大了，只许收缩不许洗大）` };
    }
    return { ok: true, reason: '' };
}
export function assessUpdate(newCount, cap) {
    if (newCount > cap) {
        return { ok: false, reason: `--update 想把基线写大到 ${newCount} 键 > 冻结上限 ${cap} 键 ⇒ 拒绝写入（只许收缩；要抬上限须显式 --raise-cap 并写明理由）` };
    }
    return { ok: true, reason: '' };
}
export function capOf(base) {
    if (!base) return null;
    if (Number.isFinite(base.maxCount)) return base.maxCount;
    if (Number.isFinite(base.count)) return base.count;
    return null;
}
const seedBaseline = (gen, cap, note) => {
    const keys = [...new Set(hits.map(keyOf))].sort();
    const payload = { ver: 2, gen, count: keys.length, maxCount: cap == null ? keys.length : cap, refs: keys };
    if (note) payload.ratchetNote = note;
    writeFileSync(BASELINE, JSON.stringify(payload, null, 1) + '\n');
    return keys.length;
};
export function runRatchetSelfTest() {
    const fails = [];
    const ok = (cond, desc) => { if (!cond) fails.push(desc); };
    ok(!assessRatchet(369, 368).ok, '① 基线 369 > 上限 368 必须判红（洗大被拦）');
    ok(assessRatchet(368, 368).ok, '② 基线 368 == 上限 368 必须判绿');
    ok(assessRatchet(366, 368).ok, '③ 基线 366 < 上限 368 必须判绿（收缩放行）');
    ok(!assessUpdate(369, 368).ok, '④ --update 写大到 369 > 368 必须被拒');
    ok(assessUpdate(368, 368).ok, '⑤ --update 写平 368 必须允许');
    ok(assessUpdate(366, 368).ok, '⑥ --update 收缩到 366 必须允许');
    ok(capOf({ count: 368 }) === 368, '⑦ 老基线无 maxCount 须回落 count=368');
    ok(capOf({ count: 366, maxCount: 368 }) === 368, '⑧ 新基线须取 maxCount=368');
    ok(capOf({}) === null, '⑨ 空基线须返回 null（不得当成 0）');
    ok(!assessRatchet(400, 368).ok, '⑩ count=400 > maxCount=368 必须判红');
    ok(!assessRatchet(1, 0).ok, '⑪ 上限 0 时基线 1 键必须判红');
    ok(assessUpdate(0, 0).ok, '⑫ --update 清空基线（0 键 <= 上限 0）必须允许');
    ok(!assessUpdate(1, 0).ok, '⑬ --update 在上限 0 下写 1 键必须被拒');
    for (const [c, cp] of [[368, 368], [366, 368], [369, 368], [0, 0], [1, 0]]) {
        ok(assessRatchet(c, cp).ok === assessUpdate(c, cp).ok,
            `⑭ 双闸同向：count=${c} cap=${cp} 两处判定须一致`);
    }
    if (fails.length) {
        console.error('❌ 基线棘轮自证失败：\n  ' + fails.join('\n  '));
        return { total: 14, fails };
    }
    console.log('✅ 基线棘轮自证 14/14（洗大→红 / 收缩→绿 / --update 拒写大 / 上限回落 / 双闸同向）');
    return { total: 14, fails };
}
const argv = process.argv.slice(2);
if (argv.includes('--selftest')) {
    const r = runRatchetSelfTest();
    process.exit(r.fails.length === 0 ? 0 : 1);
}
let raiseCap = null;
let raiseReason = '';
{
    const i = argv.indexOf('--raise-cap');
    if (i >= 0) {
        raiseCap = Number(argv[i + 1]);
        if (!Number.isFinite(raiseCap) || raiseCap <= 0) {
            console.error('❌ --raise-cap 必须跟一个正整数');
            process.exit(1);
        }
        const j = argv.indexOf('--raise-reason');
        if (j >= 0) raiseReason = argv[j + 1] || '';
        if (!argv.includes('--update')) {
            console.error('❌ --raise-cap 必须与 --update 同时使用（--raise-cap 只在重录基线时生效）');
            console.error('   正确用法：node tests/comment-ref-scan.mjs --update --raise-cap N --raise-reason "…"');
            process.exit(1);
        }
    }
}
let base = null;
try { base = JSON.parse(readFileSync(BASELINE, 'utf8')); } catch { /* 首跑播种 */ }
const cap = capOf(base);
if (argv.includes('--update')) {
    const newCount = new Set(hits.map(keyOf)).size;
    if (raiseCap != null) {
        const cur = cap == null ? 0 : cap;
        if (raiseCap <= cur) {
            console.error(`❌ --raise-cap ${raiseCap} 不大于当前上限 ${cur} ⇒ 拒绝（抬上限只许向上，且须写明理由）`);
            process.exit(1);
        }
        if (!raiseReason.trim()) {
            console.error('❌ --raise-cap 必须同时给 --raise-reason "…"（写明为什么要抬这道闸）');
            process.exit(1);
        }
        seedBaseline('tests/comment-ref-scan.mjs --update --raise-cap', raiseCap, raiseReason);
        console.log(`✅ 冻结上限已显式抬到 ${raiseCap} 键（理由：${raiseReason}）`);
        console.log(`   新基线：${newCount} 键 → tests/comment-ref-baseline.json`);
        process.exit(0);
    }
    if (cap == null) {
        const n = seedBaseline('tests/comment-ref-scan.mjs 首次播种', null, null);
        console.log(`ℹ 首次运行：存量 ${hits.length} 处 / ${n} 键陈旧引用已自动入基线（不拦路）。修掉后跑 --update 收缩。`);
        process.exit(0);
    }
    const gate = assessUpdate(newCount, cap);
    if (!gate.ok) {
        console.error('❌ ' + gate.reason);
        console.error(`   当前存量 ${newCount} 键（基线 ${base.count} 键 / 冻结上限 ${cap} 键）。基线文件未被改动。`);
        process.exit(1);
    }
    const n = seedBaseline('tests/comment-ref-scan.mjs --update', newCount, base && base.ratchetNote ? base.ratchetNote : null);
    console.log(`✅ 基线已重录：${hits.length} 处 / ${n} 键存量陈旧引用 → tests/comment-ref-baseline.json（冻结上限同步收缩到 ${n}）`);
    process.exit(0);
}
if (!base || !Array.isArray(base.refs)) {
    const n = seedBaseline('tests/comment-ref-scan.mjs 自动播种', null, null);
    console.log(`ℹ 首次运行：存量 ${hits.length} 处 / ${n} 键陈旧引用已自动入基线（不拦路）。修掉后跑 --update 收缩。`);
    process.exit(0);
}
const ratchet = assessRatchet(base.count, cap == null ? base.count : cap);
if (!ratchet.ok) {
    console.log(`文件编号引用存活：七层 ${scanned} 文件，陈旧引用现存量 ${new Set(hits.map(keyOf)).size} 键（基线 ${base.count}）`);
    console.log(`\n❌ ${ratchet.reason}`);
    console.log(`   基线文件里 maxCount 是冻结上限（只许收缩）；当前基线登记 ${base.count} 键 > 上限 ${cap} 键。`);
    console.log('   ⇒ 说明有人用 --update 把新债洗成了「合法存量」。修法：把那些引用改成真实路径或删掉，');
    console.log('      再跑 --update 收缩基线；若确需抬上限，须 --raise-cap N --raise-reason "…" 显式抬并写明理由。');
    process.exit(1);
}
const baseKeys = new Set(base.refs);
const seenKeys = new Set(hits.map(keyOf));
const fresh = hits.filter(h => !baseKeys.has(keyOf(h)));
const gone = [...baseKeys].filter(k => !seenKeys.has(k));
console.log(`文件编号引用存活：七层 ${scanned} 文件，陈旧引用现存量 ${seenKeys.size} 键（基线 ${baseKeys.size} / 冻结上限 ${cap}）`);
if (gone.length) console.log(`  · 存量已修 ${gone.length} 键（提示：跑 --update 收缩基线，不判红）`);
if (fresh.length) {
    const byFile = new Map();
    for (const h of fresh) { if (!byFile.has(h.file)) byFile.set(h.file, []); byFile.get(h.file).push(h); }
    console.log(`\n❌ 新增陈旧引用 ${fresh.length} 处 / ${byFile.size} 文件（目标层目录不存在该编号文件）：`);
    for (const [f, list] of byFile) {
        console.log(`  ${f}:`);
        for (const h of list.slice(0, 8)) console.log(`    L${h.line}  ${h.ref}  …  ${h.ctx}`);
        if (list.length > 8) console.log(`    … 另 ${list.length - 8} 处`);
    }
    process.exit(1);
}
console.log('✅ 无新增陈旧引用（存量均在基线内，不拦路）');
