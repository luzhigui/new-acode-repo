// V1.0.0 | 2026-12-25 看板 #437：防假绿公共断言底座（零 node 依赖，Node/浏览器规则共用）——词法剥注释、非空下限、相等且非空、空列表判定、反向咬牙样板；不改任何既有判据/阈值/基线。
// 预估字节数：5268 字节
export const VER = 'tests/_lib/health-assert-base.js V1.0.0';

import { lexScanCore } from './js-lex-core.js';

// 词法剥注释：复用 js-lex-core 的 owner 归属，仅把注释字符替换为空格，保留等长、换行、字符串与正则字面量。
export function stripComments(src) {
    const text = String(src ?? '');
    const { owners } = lexScanCore(text, { withOwner: true });
    let out = '';
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (owners[i] === 'M' && ch !== '\n') out += ' ';
        else out += ch;
    }
    return out;
}

export function isEmptyList(value) {
    return value == null || value.length === 0;
}

export function assertNonEmpty(value, label = 'value') {
    if (value == null || (typeof value === 'string' && value.trim() === '') || (Array.isArray(value) && value.length === 0)) {
        throw new Error(`非空下限失败：${label} 为空（${JSON.stringify(value)}）`);
    }
    return value;
}

function sameValue(a, b) {
    if (Object.is(a, b)) return true;
    if (typeof a !== typeof b) return false;
    if (a && b && typeof a === 'object') {
        try { return JSON.stringify(a) === JSON.stringify(b); } catch { return false; }
    }
    return false;
}

export function assertEqualNonEmpty(actual, expected, label = 'value') {
    assertNonEmpty(expected, `${label}.expected`);
    if (!sameValue(actual, expected)) {
        throw new Error(`相等断言失败：${label}，期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
    }
    return true;
}

// 反向咬牙样板：默认每个示例都必须抛错；expect:'pass' 表示正样本必须不抛错。
export function runTeeth(cases) {
    const fails = [];
    let pass = 0;
    for (const c of cases) {
        let threw = false;
        let err = null;
        try { c.run(); } catch (e) { threw = true; err = e; }
        const wantThrow = c.expect !== 'pass';
        const ok = wantThrow ? threw : !threw;
        if (ok) pass++;
        else fails.push(`${c.name}: 期望${wantThrow ? '抛错' : '通过'}，实际${threw ? `抛错(${err && err.message})` : '通过'}`);
    }
    return { pass, total: cases.length, fails };
}

export function assertTeeth(cases) {
    const r = runTeeth(cases);
    if (r.fails.length > 0) throw new Error(`咬牙失败：${r.fails.join(' | ')}`);
    return r;
}

function selftest() {
    const fails = [];
    let total = 0;
    const check = (name, fn) => {
        total++;
        try { fn(); console.log(`✅ ${name}`); }
        catch (e) { fails.push(`${name}: ${e.message}`); console.log(`❌ ${name}: ${e.message}`); }
    };
    check('剥注释保长度/换行且保留字符串', () => {
        const src = "const a = 1; // 注释\nconst s = '// 保留';\n/* 块 */ const b = 2;";
        const out = stripComments(src);
        assertEqualNonEmpty(out.length, src.length, '长度');
        assertEqualNonEmpty(out.split('\n').length, src.split('\n').length, '行数');
        if (out.includes('注释') || out.includes('块')) throw new Error('注释未剥净');
        if (!out.includes("'// 保留'")) throw new Error('字符串被误剥');
    });
    check('非空下限拒绝空值', () => {
        for (const bad of [null, undefined, '', '   ', []]) {
            let threw = false;
            try { assertNonEmpty(bad, 'bad'); } catch { threw = true; }
            if (!threw) throw new Error(`未拦下 ${JSON.stringify(bad)}`);
        }
        assertNonEmpty(0, 'zero');
        assertNonEmpty('x', 'text');
    });
    check('相等且非空：空期望必红、不相等必红', () => {
        assertEqualNonEmpty({ a: 1 }, { a: 1 }, 'obj');
        for (const run of [() => assertEqualNonEmpty(1, '', 'x'), () => assertEqualNonEmpty(1, 2, 'x')]) {
            let threw = false;
            try { run(); } catch { threw = true; }
            if (!threw) throw new Error('应抛错未抛');
        }
    });
    check('isEmptyList 与旧 length===0 同口径', () => {
        if (!isEmptyList([]) || !isEmptyList(null) || isEmptyList([1]) || isEmptyList('x')) throw new Error('空列表口径不符');
    });
    check('咬牙样板能识别假守卫', () => {
        const good = assertTeeth([
            { name: '坏样本必红', run: () => assertNonEmpty('', 'bad') },
            { name: '正样本必绿', run: () => assertNonEmpty('ok', 'ok'), expect: 'pass' },
        ]);
        assertEqualNonEmpty(good.pass, 2, '咬牙通过数');
        const bad = runTeeth([{ name: '没牙的守卫', run: () => {} }]);
        assertNonEmpty(bad.fails.length, '应识别假守卫');
    });
    console.log(`── 自证结论：${total - fails.length}/${total} ${fails.length ? 'FAIL' : 'PASS'} ──`);
    if (fails.length) process.exitCode = 1;
}

if (typeof process !== 'undefined' && process.argv && process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/health-assert-base.js')) {
    selftest();
}