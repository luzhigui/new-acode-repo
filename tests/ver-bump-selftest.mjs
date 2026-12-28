import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/ver-bump-selftest.mjs V1.2.0';
const here = dirname(fileURLToPath(import.meta.url));
const testDir = here;
const SRC_DRIFT = join(here, 'ver-drift-selftest.mjs');
const DRIFT_SRC = (function () { try { return readFileSync(SRC_DRIFT, 'utf8'); } catch (e) { return ''; } })();
const HEAD_LOG_WINDOW = (function () {
    const m = /const\s+HEAD_LOG_WINDOW\s*=\s*(\d+)\s*;/.exec(DRIFT_SRC);
    return m ? Number(m[1]) : 80;
})();
const LOG_PATTERNS = (function () {
    const m = /const\s+LOG_PATTERNS\s*=\s*(\[[\s\S]*?\n\]);/.exec(DRIFT_SRC);
    if (!m) return [];
    try { return new Function('return ' + m[1] + ';')(); } catch (e) { return []; }
})();
const RE_HOLD = /^\s*\/\/\s*(?:[★>*\-•]\s*)*VER-HOLD-DECL\b/;
const HOLD_WHITELIST = (function parseHoldWhitelist() {
    const out = [];
    try {
        const src = readFileSync(SRC_DRIFT, 'utf8');
        const block = /const\s+HOLD_WHITELIST\s*=\s*\{([\s\S]*?)\n\};/.exec(src);
        if (!block) return out;
        for (const m of block[1].matchAll(/^\s*'([^']+)'\s*:/gm)) out.push(m[1]);
    } catch (e) { /* 读不到就返回空集，由断言⑨负责报红 */ }
    return out;
})();
function cmpVer(a, b) {
    const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
    for (let i = 0; i < 3; i++) {
        if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    }
    return 0;
}
function headerVersion(src) {
    const lines = src.split('\n');
    let best = null;
    for (let li = 0; li < lines.length; li++) {
        const ln = lines[li];
        for (const p of LOG_PATTERNS) {
            if (p.headOnly && li >= HEAD_LOG_WINDOW) continue;
            const m = p.re.exec(ln);
            if (!m) continue;
            const v = m[1];
            if (best === null || cmpVer(v, best) > 0) best = v;
        }
    }
    return best;
}
function verConstVersion(src) {
    let raw = null, best = null;
    for (const ln of src.split('\n')) {
        const t = ln.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue;
        const m = /^(?:export\s+)?const\s+VER\s*=\s*['"]([^'"]*)['"]/.exec(t);
        if (!m) continue;
        raw = m[1];
        const v = /V(\d+\.\d+\.\d+)/.exec(raw);
        if (v && (best === null || cmpVer(v[1], best) > 0)) best = v[1];
    }
    return { raw, ver: best };
}
function hasHold(src) {
    return src.split('\n').some(ln => RE_HOLD.test(ln));
}
const SELF = [];
function check(label, ok, msg) { if (!ok) SELF.push('断言' + label + '：' + msg); }
const SAMPLE_A = [
    "// 脚下有一个 export const VER = 'tests/fake.mjs V9.9.9' 常量（这是说明文字里的示例）",
    "export const VER = 'tests/fake.mjs V1.0.0'"
].join('\n');
check('⑦', verConstVersion(SAMPLE_A).ver === '1.0.0',
    '注释里的示例声明被当成了真声明（抽到 ' + verConstVersion(SAMPLE_A).ver + '，应为 1.0.0）');
const SAMPLE_B = [
    '// tests/fake.mjs | V1.0.1 | 2026-10-25 第 133 轮',
    '// V2.0.0 | 2026-10-26 第 139 轮：说明'
].join('\n');
check('⑧', headerVersion(SAMPLE_B) === '2.0.0',
    '头版本取了首个而非最高（抽到 ' + headerVersion(SAMPLE_B) + '，应为 2.0.0）');
check('⑨', HOLD_WHITELIST.length > 0,
    '从 ver-drift-selftest.mjs 解析 HOLD_WHITELIST 得到 0 条（解析正则腐烂或该文件已改结构）');
check('⑩', LOG_PATTERNS.length >= 4 && HEAD_LOG_WINDOW > 0,
    `从 ver-drift-selftest.mjs 解析 LOG_PATTERNS 得到 ${LOG_PATTERNS.length} 条 / HEAD_LOG_WINDOW=${HEAD_LOG_WINDOW}（应 ≥4 条且窗口 >0）`);
function walk(dir, rel, out) {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
        const name = ent.name;
        if (name.startsWith('_tmp') || name.startsWith('_verify')) continue; // 并行会话临时残留，跳过
        if (ent.isDirectory()) {
            if (name === '.mut') continue; // 变异冻结副本，跳过
            walk(join(dir, name), rel ? rel + '/' + name : name, out);
        } else if (ent.isFile() && (name.endsWith('.mjs') || name.endsWith('.js'))) {
            out.push(rel ? rel + '/' + name : name);
        }
    }
    return out;
}
function main() {
    if (SELF.length) {
        console.log('=== 版本号遗忘抬升绊线 ' + VER + ' ===');
        console.log('⛔ 自检自身失效 ' + SELF.length + ' 处（本线自己的抽取器先坏了，结论不可信）：');
        for (const x of SELF) console.log('  ⚠ ' + x);
        return 1;
    }
    const files = walk(testDir, '', []).sort();
    const fail = [], warn = [], holdOk = [];
    for (const f of files) {
        const src = readFileSync(join(testDir, f), 'utf8');
        const hv = headerVersion(src);
        const { raw: verRaw, ver: verV } = verConstVersion(src);
        const hold = hasHold(src);
        const inList = HOLD_WHITELIST.indexOf('tests/' + f) !== -1;
        if (hold && !inList) {
            fail.push(`${f}: 内有 VER-HOLD-DECL 标记但未登记进 ver-drift 的 HOLD_WHITELIST（私自挂 hold）`);
            continue;
        }
        if (inList && !hold) {
            fail.push(`${f}: 在 hold 白名单里但文件内找不到 VER-HOLD-DECL 标记（挂账未兑现）`);
            continue;
        }
        if (hv && verV) {
            if (hv !== verV) {
                if (hold) {
                    holdOk.push(`${f}: 头 V${hv} / VER V${verV} —— hold 放行（在册+在位+真有落差三者齐备）`);
                } else {
                    fail.push(`${f}: 头 V${hv} ≠ VER V${verV}（遗忘抬升）`);
                }
            } else if (hold) {
                fail.push(`${f}: VER 已归位到 ${verV}（与头注释一致），hold 已过期 —— 必须删除 VER-HOLD 标记与白名单条目`);
            }
        } else if (verRaw && !verV) {
            fail.push(`${f}: VER 常量无版本号（"${verRaw}"）`);
        } else if (hv && !verRaw) {
            warn.push(`${f}: 头 V${hv} 但无 VER 常量（跳过）`);
        } else if (verRaw && !hv) {
            warn.push(`${f}: 有 VER V${verV} 但头部无版本注释（跳过）`);
        }
    }
    console.log('=== 版本号遗忘抬升绊线 ' + VER + ' ===');
    console.log(`扫描 ${files.length} 个文件；hold 白名单 ${HOLD_WHITELIST.length} 条（唯一来源：ver-drift-selftest.mjs）`);
    for (const w of warn) console.log('  ~ ' + w);
    for (const h of holdOk) console.log('  ⊘ ' + h);
    if (!fail.length) {
        console.log('  ✅ 全部声明版本一致，无遗忘抬升（自证断言⑦⑧⑨⑩ 通过）');
        return 0;
    }
    console.log(`\n⛔ 版本号漂移 ${fail.length} 处（头注释与 VER 常量对不上）：`);
    for (const x of fail) console.log('  ⚠ ' + x);
    return 1;
}
try { process.exit(main() || 0); } catch (e) { console.error(e); process.exit(1); }
