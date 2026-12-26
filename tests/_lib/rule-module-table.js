// tests/_lib/rule-module-table.js | V1.0.0 | 2026-12-26 看板 #452
// 干什么：121 RULE_MODULES 表解析的唯一公共实现，供浏览器双用 9004static-scan.js 与 Node 侧 registration-check.mjs 同源引用。
// 为什么单拆：两份曾各自手写正则/掩码解析（9004 只认固定字段顺序与单行；registration-check 支持双引号/空白/伪字段拒收），
//   同源后消除「同表两套取样」漂移；本件零 node:* 依赖，浏览器可直接 import（浏览器加载边界同 js-lex-core.js）。
// 输出：{ found, rows }，rows 每项 { local, from(原始字面量), fromPath(去 ./ 归一), export }；注释/字符串内伪声明与伪行字段不参与。
// 自证：node tests/_lib/rule-module-table.js
// 预估字节数：约 7.7 KB（7735 字节）
export const VER = 'tests/_lib/rule-module-table.js V1.0.0';

import { lexScanCore, skipWs } from './js-lex-core.js';

function readQuotedAt(src, i) {
    const q = src[i];
    if (q !== "'" && q !== '"') return null;
    let out = '', j = i + 1;
    while (j < src.length) {
        const c = src[j];
        if (c === '\\') { out += src[j + 1] || ''; j += 2; continue; }
        if (c === q) return { value: out, end: j + 1 };
        if (c === '\n') return null;
        out += c; j++;
    }
    return null;
}

// 在清理后的对象区间内定位 key: '字面量' / key: "字面量"（支持裸键与带引号键、任意空白），跳过字符串/模板里的伪字段。
function findStrProp(clean, start, end, key) {
    let i = start;
    while (i < end) {
        const c = clean[i];
        if (c === "'" || c === '"') {
            const lit = readQuotedAt(clean, i);
            if (!lit || lit.end > end) break;
            const colon = skipWs(clean, lit.end);
            if (clean[colon] === ':') {
                if (lit.value === key) {
                    const val = readQuotedAt(clean, skipWs(clean, colon + 1));
                    if (val && val.end <= end) return val.value;
                }
                i = colon + 1; continue;
            }
            i = lit.end; continue;
        }
        if (c === '`') {
            i++;
            while (i < end && clean[i] !== '`') { if (clean[i] === '\\') i++; i++; }
            i++; continue;
        }
        if (/[A-Za-z_$]/.test(c)) {
            let j = i + 1;
            while (j < end && /[\w$]/.test(clean[j])) j++;
            const colon = skipWs(clean, j);
            if (clean[colon] === ':') {
                if (clean.slice(i, j) === key) {
                    const val = readQuotedAt(clean, skipWs(clean, colon + 1));
                    if (val && val.end <= end) return val.value;
                }
                i = colon + 1; continue;
            }
            i = j; continue;
        }
        i++;
    }
    return null;
}

// 定位顶层 RULE_MODULES 数组的 span（masked 上按符号找到数组开头，再按括号配平；注释/字符串伪声明/嵌套函数内声明不算）。
function findRuleModulesSpan(masked) {
    const re = /\b(?:export\s+)?const\s+RULE_MODULES\s*=\s*\[/g;
    let m;
    while ((m = re.exec(masked))) {
        let depth = 0;
        for (let k = 0; k < m.index; k++) {
            if (masked[k] === '{') depth++;
            else if (masked[k] === '}') depth--;
        }
        if (depth !== 0) continue;
        const open = m.index + m[0].length - 1;
        let d = 0;
        for (let i = open; i < masked.length; i++) {
            if (masked[i] === '[') d++;
            else if (masked[i] === ']') { d--; if (d === 0) return { open, close: i }; }
        }
        return null;
    }
    return null;
}

export function parseRuleModuleTable(source) {
    const raw = String(source ?? '');
    const { clean, masked } = lexScanCore(raw, { withClean: true });
    const span = findRuleModulesSpan(masked);
    if (!span) return { found: false, rows: [] };
    const cleanBlock = clean.slice(span.open + 1, span.close);
    const maskedBlock = masked.slice(span.open + 1, span.close);
    const rows = [];
    for (const mm of maskedBlock.matchAll(/\{[^{}]*\}/g)) {
        const s = mm.index, e = s + mm[0].length;
        const local = findStrProp(cleanBlock, s, e, 'local');
        const from = findStrProp(cleanBlock, s, e, 'from');
        const exp = findStrProp(cleanBlock, s, e, 'export');
        if (!local || !from || !exp) continue;
        rows.push({
            local,
            from,
            fromPath: String(from).replace(/\\/g, '/').replace(/^\.\//, ''),
            export: exp,
        });
    }
    return { found: true, rows };
}

export function selfCheckRuleModuleTable() {
    const fails = [];
    let total = 0;
    const eq = (label, got, want) => {
        total++;
        if (got !== want) fails.push(`${label}: 期望 ${JSON.stringify(want)}，实得 ${JSON.stringify(got)}`);
    };
    const good = "const RULE_MODULES = [\n"
        + "  { local: 'rule1', from: './health-rules/a.js', export: 'rule1' },\n"
        + "  { local: 'rule2', from: 'health-rules/b.js', export: 'rule2' },\n];";
    const r1 = parseRuleModuleTable(good);
    eq('正例：顶层表两行', r1.found && r1.rows.length === 2, true);
    eq('正例：from 原文保留 + fromPath 归一', r1.rows[0].from + '|' + r1.rows[0].fromPath, './health-rules/a.js|health-rules/a.js');
    const dq = 'export  const  RULE_MODULES = [\n'
        + '  { "local": "rule1",\t"from": "./health-rules/c.js",\n    "export" : "rule1" }\n'
        + '];';
    const r2 = parseRuleModuleTable(dq);
    eq('正例：export/空白/Tab/双引号', r2.found && r2.rows.length === 1 && r2.rows[0].local === 'rule1', true);
    const commented = "/* const RULE_MODULES = [{ local: 'ruleFake', from: './health-rules/fake.js', export: 'ruleFake' }]; */\n" + good;
    const r3 = parseRuleModuleTable(commented);
    eq('反例：块注释伪表不抢', r3.found && r3.rows.length === 2 && r3.rows[0].local === 'rule1', true);
    const fakeOnly = "// const RULE_MODULES = [{ local: 'ruleFake', from: './health-rules/fake.js', export: 'ruleFake' }];\n"
        + "const s = \"const RULE_MODULES = [{ local: 'ruleFake', from: './health-rules/fake.js', export: 'ruleFake' }];\";\n";
    const r4 = parseRuleModuleTable(fakeOnly);
    eq('反例：注释/字符串伪声明不算表', r4.found, false);
    const pseudoRow = "const RULE_MODULES = [\n"
        + "  \"{\\\"local\\\": \\\"ruleFake\\\", \\\"from\\\": \\\"./health-rules/fake.js\\\", \\\"export\\\": \\\"ruleFake\\\"}\",\n"
        + "  { local: 'rule1', from: './health-rules/a.js', export: 'rule1' }\n];";
    const r5 = parseRuleModuleTable(pseudoRow);
    eq('反例：字符串伪行字段不抢', r5.found && r5.rows.length === 1 && r5.rows[0].local === 'rule1', true);
    eq('反例：缺表返回 found=false', parseRuleModuleTable('const x = 1;').found, false);
    eq('反例：括号未闭合返回 found=false', parseRuleModuleTable('const RULE_MODULES = [ { local: \'r1\', from: \'a\', export: \'r1\' }').found, false);
    eq('反例：函数内非顶层声明不算表', parseRuleModuleTable("function f() { const RULE_MODULES = [{ local: 'r1', from: 'a', export: 'r1' }]; }").found, false);
    fails.total = total;
    return fails;
}

const isMain = typeof process !== 'undefined' && process.argv[1] && /rule-module-table\.js$/.test(process.argv[1]);
if (isMain) {
    const fails = selfCheckRuleModuleTable();
    if (fails.length) {
        console.error(`[rule-module-table] 自证失败 ${fails.length} 项：`);
        for (const f of fails) console.error('  ✗ ' + f);
        process.exit(1);
    }
    console.log(`规则表解析自证: ${fails.total}/${fails.total} PASS（${VER}）`);
}