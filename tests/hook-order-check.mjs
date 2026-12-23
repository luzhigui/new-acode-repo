// tests/hook-order-check.mjs | V1.3.1 | 2026-12-23 #382
// 预估字节数：约 23.0 KB（23509 字节）
// V1.3.1（#382）：剥注释取样从 B 口径 stripCommentsPreserving 改为 A 口径 lexCleanCore（等长、插值内注释也抹空）。
// V1.1.0（#355）：matchParen/pickField 识别正则字面量（字符类/转义/flags、保留普通除法）；
//   pickField 改为对象顶层字段扫描（跳过字符串/正则/嵌套对象里的伪字段与逗号），补正反自证。
// V1.0.2 | 2026-12-12：认「档案驱动写法」——when 可写
//   `SIGNAL_TYPES[MECHANIC_META[MECHANIC_TYPES.X].signalKeys[i]]`，priority 可写
//   `MECHANIC_META[MECHANIC_TYPES.X].priority[.i]`；两者都查 infra/106 MECHANIC_META 还原成信号值/层号再审，
//   仍按原硬判据判红（还原不出 = 红），并列组报告也改用还原后的信号/层号分组。
// V1.0.1 | 2026-11-09：真收口手写剥注释——删本地 stripComments，改 import 公共件的
//   stripCommentsPreserving（保长度语义，matchParen 靠字符下标定位，不能用删除式）。
//   实现逐字搬迁、行为不变；改前/改后本脚本输出逐字一致已取证。
// tests/hook-order-check.mjs
// 体检守卫：同一帧多钩子的执行顺序 —— 结算钩子的注册纪律（静态巡检）
//
// 为什么要有这条（2026-11-08 第 195 轮 · 回合时序与抽签域）：
//   同一帧（同一 signal）里的多个钩子按 priority 升序同步串行执行（infra/101 L91-98）。
//   也就是说「谁先改血、谁后结算」全靠 priority 数值决定，战报 fact 的顺序只是结果。
//   一旦有人用裸数字注册（priority: 12）或随手写 `L.X.Y + 5`，执行顺序就脱离了相位表这唯一来源：
//   换个 import 顺序、或者旁边有人新增一个 11/13，顺序就静默变了，而 rules-replay 一条规则都看不出来。
//
// 判据：
//   ① 【硬】priority 引用的 `L.<phase>.<key>` 必须真在 EXECUTION_LAYER 里存在（拼错/删键后仍引用 = 排序拿到 undefined）；
//   ② 【硬】`when` 必须能落到 SIGNAL_TYPES 的某个值上（写错字符串 = 钩子永不触发）；
//   ③ 【报告，不计红】裸数字 priority / 裸字符串信号名 / `L.键 ± n` 偏移 / 同 priority 并列组 ——
//      这四类都让顺序脱离相位表，但是存量主代码既定写法，本轮不动主代码，逐条列进 tests/known-transfers.md 由主代码侧治理。
//   （注意：同文件里同一个相位键注册两次**不算错** —— core/216 的 if/else 分支各注册一次，
//     运行时只有一条生效；真正需要盯的是「同 priority 不同机制」的并列组，已归入报告项。）
//
// 用法：node tests/hook-order-check.mjs        # 退 0 = 硬判据全过
//       VERBOSE=1 node tests/hook-order-check.mjs   # 把报告项的上下文行号也打出来
export const VER = 'tests/hook-order-check.mjs V1.3.1';

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lexCleanCore as stripComments } from './_lib/js-lex-core.js';
import { maskLexical } from './_lib/js-lex-mask.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..');

const { EXECUTION_LAYER, registerSettlementHook } = await import('../infra/101-event-bus.js');
const { SIGNAL_TYPES, MECHANIC_META, MECHANIC_TYPES } = await import('../infra/106-battle-enums.js');
void registerSettlementHook;

const SCAN_DIRS = ['core', 'modules', 'render', 'player', 'ui'];
const SIGNAL_NAMES = new Set(Object.values(SIGNAL_TYPES));
const LAYER_VALUES = new Set();
for (const group of Object.values(EXECUTION_LAYER)) {
    if (!group || typeof group !== 'object') continue;
    for (const v of Object.values(group)) LAYER_VALUES.add(Number(v));
}

/** 机制档案局部别名：`const meta = MECHANIC_META[MECHANIC_TYPES.X]` → [{ name, key, idx }]（idx = 声明处字符下标） */
function collectMetaAliases(text) {
    const out = [];
    // #358：在保长度词法掩码上定位真别名声明，字符串/正则/注释里的伪声明被抹空；idx 仍是 text 原下标。
    const masked = maskLexical(text);
    const re = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*MECHANIC_META\[\s*MECHANIC_TYPES\.([A-Z_][A-Z_0-9]*)\s*\]/g;
    let m;
    while ((m = re.exec(masked))) out.push({ name: m[1], key: m[2], idx: m.index });
    return out;
}

// #363：在保长度词法掩码上定位真 registerSettlementHook 调用，argText 回原 src 同偏移取；
// 字符串/注释/正则里的伪调用不参与，param 括号配平也不被字符串/正则里的括号截断。
function findHookCallPositions(src) {
    const masked = maskLexical(src);
    const re = /registerSettlementHook\s*\(/g;
    const out = [];
    let m;
    while ((m = re.exec(masked))) {
        const span = matchParen(masked, m.index + m[0].length - 1);
        if (span) out.push({ idx: m.index, span, argText: src.slice(span[0], span[1]) });
    }
    return out;
}

/** 某个注册点可见的别名：只认它之前最近的同名声明（近似块作用域；不同 install 各自声明同名 meta 不串） */
function aliasesAt(list, idx) {
    const map = new Map();
    for (const a of list) if (a.idx < idx) map.set(a.name, a.key);
    return map;
}

/** 别名表达式 → 档案驱动的完整写法（`meta.signalKeys[0]` → `MECHANIC_META[MECHANIC_TYPES.X].signalKeys[0]`） */
function expandMetaExpr(t, aliases) {
    const am = /^([A-Za-z_$][\w$]*)\.(signalKeys|priority)((?:\[ ?\d+ ?\])?)$/.exec(t || '');
    if (!am || !aliases || !aliases.has(am[1])) return t;
    return `MECHANIC_META[MECHANIC_TYPES.${aliases.get(am[1])}].${am[2]}${am[3]}`;
}

/** 档案驱动写法：`SIGNAL_TYPES[MECHANIC_META[MECHANIC_TYPES.X].signalKeys[i]]` / `SIGNAL_TYPES[meta.signalKeys[i]]` → 信号值 */
const META_WHEN_RE = /^SIGNAL_TYPES\[(.+)\]$/;
const META_WHEN_INNER_RE = /^MECHANIC_META\[ ?MECHANIC_TYPES\.([A-Z_][A-Z_0-9]*) ?\]\.signalKeys\[ ?(\d+) ?\]$/;
function metaSignal(expr, aliases) {
    const m = META_WHEN_RE.exec(expr || '');
    if (!m) return null;
    const inner = expandMetaExpr(m[1].trim(), aliases);
    const dm = META_WHEN_INNER_RE.exec(inner);
    if (!dm) return null;
    const meta = MECHANIC_META[MECHANIC_TYPES[dm[1]]];
    if (!meta || !Array.isArray(meta.signalKeys)) return null;
    const key = meta.signalKeys[Number(dm[2])];
    if (typeof key !== 'string' || !Object.prototype.hasOwnProperty.call(SIGNAL_TYPES, key)) return null;
    return SIGNAL_TYPES[key];
}

/** 档案驱动写法：`MECHANIC_META[MECHANIC_TYPES.X].priority` / `.priority[i]` / `meta.priority[i]` → 层号 */
const META_PRI_RE = /^MECHANIC_META\[ ?MECHANIC_TYPES\.([A-Z_][A-Z_0-9]*) ?\]\.priority(?:\[ ?(\d+) ?\])?$/;
function metaPriority(expr, aliases) {
    const dm = META_PRI_RE.exec(expandMetaExpr(expr || '', aliases));
    if (!dm) return undefined;
    const meta = MECHANIC_META[MECHANIC_TYPES[dm[1]]];
    if (!meta) return undefined;
    const pri = meta.priority;
    const v = dm[2] === undefined ? pri : (Array.isArray(pri) ? pri[Number(dm[2])] : undefined);
    return typeof v === 'number' ? v : undefined;
}

function walk(dir, out) {
    if (!existsSync(dir)) return out;
    for (const st of readdirSync(dir, { withFileTypes: true })) {
        if (st.name.startsWith('.')) continue;
        const p = join(dir, st.name);
        if (st.isDirectory()) { walk(p, out); continue; }
        if (/\.js$/.test(st.name)) out.push(p);
    }
    return out;
}

// 保长度剥注释已收口到 tests/_lib/static-truth-slice.mjs（见文件头 import），此处不再留第二份实现。

const REGEX_PREV_KEYWORDS = new Set([
    'return', 'typeof', 'case', 'throw', 'else', 'do', 'in', 'of', 'yield', 'await',
    'new', 'delete', 'void', 'instanceof',
]);

/** #355：判断 src[idx] 的 `/` 是否正则起点（区分普通除法；注释已被保长度剥空）。 */
function canStartRegex(src, idx) {
    let j = idx - 1;
    while (j >= 0 && /\s/.test(src[j])) j--;
    if (j < 0) return true;
    const c = src[j];
    if (c === '+' || c === '-') {
        if (j > 0 && src[j - 1] === c) return false; // x++ / y、x-- / y 是除法
        return true;
    }
    if ('([{,:;=!?&|*%^~<>'.includes(c)) return true;
    if (/[\w$]/.test(c)) {
        let k = j;
        while (k >= 0 && /[\w$]/.test(src[k])) k--;
        return REGEX_PREV_KEYWORDS.has(src.slice(k + 1, j + 1));
    }
    return false;
}

/** #355：从正则起点返回结束下标（含 flags）；未闭合/跨行返回 -1。 */
function skipRegexLiteral(src, idx) {
    if (src[idx] !== '/') return -1;
    let inClass = false;
    for (let j = idx + 1; j < src.length; j++) {
        const c = src[j];
        if (c === '\\') { j++; continue; }
        if (c === '\n' || c === '\r') return -1;
        if (c === '[') { inClass = true; continue; }
        if (c === ']') { inClass = false; continue; }
        if (c === '/' && !inClass) {
            let k = j + 1;
            while (k < src.length && /[a-z]/i.test(src[k])) k++;
            return k;
        }
    }
    return -1;
}

/** 从 openIdx（指向 '('）开始找配对的 ')'，返回 [start,end) 的区间；字符串/正则里的括号跳过 */
function matchParen(src, openIdx) {
    let depth = 0, q = null;
    for (let i = openIdx; i < src.length; i++) {
        const c = src[i];
        if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; continue; }
        if (c === '/' && canStartRegex(src, i)) {
            const end = skipRegexLiteral(src, i);
            if (end > i) { i = end - 1; continue; }
        }
        if (c === '"' || c === "'" || c === '`') { q = c; continue; }
        if (c === '(') depth++;
        else if (c === ')') { depth--; if (depth === 0) return [openIdx + 1, i]; }
    }
    return null;
}

/** #355：取对象顶层字段值；字符串/正则/嵌套括号里的逗号与右括号不截断。 */
function extractFieldValue(src, start) {
    let i = start, depth = 0, q = null;
    for (; i < src.length; i++) {
        const c = src[i];
        if (q) { if (c === '\\') { i++; continue; } if (c === q) q = null; continue; }
        if (c === '/' && canStartRegex(src, i)) {
            const end = skipRegexLiteral(src, i);
            if (end > i) { i = end - 1; continue; }
        }
        if (c === '"' || c === "'" || c === '`') { q = c; continue; }
        if ('([{'.includes(c)) depth++;
        else if (')]}'.includes(c)) { if (depth === 0) break; depth--; }
        else if (c === ',' && depth === 0) break;
    }
    return src.slice(start, i).trim();
}

/** 在对象字面量参数顶层取某个 key 的值（跳过字符串/正则/嵌套对象里的同名伪字段） */
function pickField(argText, field) {
    const stack = [];
    let q = null;
    for (let i = 0; i < argText.length;) {
        const c = argText[i];
        if (q) { if (c === '\\') { i += 2; continue; } if (c === q) q = null; i++; continue; }
        if (c === '/' && canStartRegex(argText, i)) {
            const end = skipRegexLiteral(argText, i);
            if (end > i) { i = end; continue; }
        }
        if (c === '"' || c === "'" || c === '`') { q = c; i++; continue; }
        if (c === '{' || c === '(' || c === '[') { stack.push(c); i++; continue; }
        if (c === '}' || c === ')' || c === ']') { if (stack.length) stack.pop(); i++; continue; }
        if (/[A-Za-z_$]/.test(c) && (i === 0 || !/[\w$]/.test(argText[i - 1]))) {
            let j = i + 1;
            while (j < argText.length && /[\w$]/.test(argText[j])) j++;
            const name = argText.slice(i, j);
            if (name === field) {
                const inTopObject = stack.length === 1 && stack[0] === '{';
                const atTopLevel = stack.length === 0;
                let k = j;
                while (k < argText.length && /\s/.test(argText[k])) k++;
                if ((inTopObject || atTopLevel) && argText[k] === ':') {
                    return extractFieldValue(argText, k + 1);
                }
            }
            i = j;
            continue;
        }
        i++;
    }
    return null;
}

let selfCheckTotal = 0;
function runSelfChecks() {
    let bad = 0;
    const check = (ok, msg) => { selfCheckTotal++; if (!ok) { console.log('❌ 自证失败：' + msg); bad++; } };
    const src1 = "registerSettlementHook({ when: SIGNAL_TYPES[/[,)]/g.test(x) ? 1 : 2], priority: L.A.B })";
    const sp1 = matchParen(src1, src1.indexOf('('));
    const arg1 = sp1 ? src1.slice(sp1[0], sp1[1]) : '';
    check(!!sp1 && arg1.includes('priority: L.A.B'), 'matchParen 被正则字符类里的右括号截断');
    const w1 = pickField(arg1, 'when');
    check(w1 === 'SIGNAL_TYPES[/[,)]/g.test(x) ? 1 : 2]', 'pickField 被正则里的逗号/括号截断：' + w1);

    const src2 = "call({ re: /['\"])/g, when: SIGNAL_TYPES.OK })";
    const sp2 = matchParen(src2, src2.indexOf('('));
    const arg2 = sp2 ? src2.slice(sp2[0], sp2[1]) : '';
    check(!!sp2 && arg2.includes('when: SIGNAL_TYPES.OK'), 'matchParen 被正则里的引号/右括号截断');

    const src3 = "call(a / b / (c), (d))";
    const sp3 = matchParen(src3, src3.indexOf('('));
    check(!!sp3 && src3.slice(sp3[0], sp3[1]) === 'a / b / (c), (d)', '普通除法被误当正则');

    const w2 = pickField("{ label: 'when: BAD', when: SIGNAL_TYPES.OK }", 'when');
    check(w2 === 'SIGNAL_TYPES.OK', 'pickField 被字符串里的伪 when 字段骗过：' + w2);
    const w3 = pickField("{ nested: { when: BAD }, when: SIGNAL_TYPES.OK }", 'when');
    check(w3 === 'SIGNAL_TYPES.OK', 'pickField 被嵌套对象里的伪 when 字段骗过：' + w3);
    const w4 = pickField("{ when: hit(x) / 2, priority: L.A.B }", 'when');
    check(w4 === 'hit(x) / 2', 'pickField 普通除法值被截断：' + w4);
    const w5 = pickField("{ when: /[,)]/.test(x) ? 1 : 2, priority: L.A.B }", 'when');
    check(w5 === '/[,)]/.test(x) ? 1 : 2', 'pickField 正则值不含括号/逗号时丢失：' + w5);

    // #358：字符串/模板/正则/注释里的伪别名声明不得污染 aliasesAt；真别名与原下标保留。
    const aliasSrc = 'const note = "const meta = MECHANIC_META[MECHANIC_TYPES.FAKE_STR]";\n'
        + 'const tpl = `const meta = MECHANIC_META[MECHANIC_TYPES.FAKE_TPL]`;\n'
        + 'const re = /const meta = MECHANIC_META\\[MECHANIC_TYPES\\.FAKE_RE\\]/;\n'
        + '// const meta = MECHANIC_META[MECHANIC_TYPES.FAKE_LINE]\n'
        + '/* const meta = MECHANIC_META[MECHANIC_TYPES.FAKE_BLOCK] */\n'
        + 'const meta = MECHANIC_META[MECHANIC_TYPES.REAL_ONE];\n';
    const aliases = collectMetaAliases(aliasSrc);
    check(aliases.length === 1 && aliases[0].name === 'meta' && aliases[0].key === 'REAL_ONE',
        'collectMetaAliases 被字符串/模板/正则/注释伪别名污染：' + JSON.stringify(aliases));
    check(aliases.length === 1 && aliasSrc.slice(aliases[0].idx, aliases[0].idx + 6) === 'const ',
        'collectMetaAliases 真别名下标偏移：' + JSON.stringify(aliases));
    check(aliasesAt(aliases, aliasSrc.indexOf('MECHANIC_TYPES.REAL_ONE')).get('meta') === 'REAL_ONE',
        'aliasesAt 未取到真别名');

    // #363：字符串/注释/正则里的伪 registerSettlementHook 调用与伪相位键不得进取样面。
    const hookSrc = 'const note = "registerSettlementHook({ when: 1, priority: L.A.B })";\n'
        + '// registerSettlementHook({ when: 2, priority: L.A.B })\n'
        + 'const re = /registerSettlementHook\\(/;\n'
        + 'registerSettlementHook({ when: SIGNAL_TYPES.OK, priority: L.A.B });\n';
    const calls = findHookCallPositions(hookSrc);
    check(calls.length === 1 && calls[0].argText.includes('SIGNAL_TYPES.OK'),
        'findHookCallPositions 被字符串/注释/正则伪调用污染：' + JSON.stringify(calls.map(c => c.argText)));
    check(calls.length === 1 && hookSrc.slice(calls[0].idx, calls[0].idx + 6) === 'registerSettlementHook'.slice(0, 6),
        'findHookCallPositions 真调用下标偏移');
    check(maskLexical("'L.A.B'").includes('L.A.B') === false && maskLexical('L.A.B').includes('L.A.B') === true,
        '相位键掩码未区分字符串伪键与真标识符');
    return bad;
}

const selfFails = runSelfChecks();

const files = [];
for (const d of SCAN_DIRS) walk(join(REPO, d), files);

const sites = [];          // {rel, line, when, priority}
for (const abs of files) {
    const rel = abs.slice(REPO.length + 1).replace(/\\/g, '/');
    const src = stripComments(readFileSync(abs, 'utf8'));
    const aliasList = collectMetaAliases(src);
    for (const { idx, argText } of findHookCallPositions(src)) {
        const line = src.slice(0, idx).split('\n').length;
        sites.push({ rel, line, aliases: aliasesAt(aliasList, idx), when: pickField(argText, 'when'), priority: pickField(argText, 'priority') });
    }
}

const KEY_RE = /^(?:L|EXECUTION_LAYER)\.([A-Z_][A-Z_0-9]*)\.[A-Z_][A-Z_0-9]*(\s*[+-]\s*\d+)?$/;
const PHASE_KEY_RE = /^(?:L|EXECUTION_LAYER)\.([A-Z_][A-Z_0-9]*)\.([A-Z_][A-Z_0-9]*)(\s*[+-]\s*\d+)?$/;

let fails = selfFails, lastFail = 0;
const fail = (msg) => { fails++; lastFail++; console.log('❌ ' + msg); };

console.log('=== 同一帧多钩子执行顺序（相位表纪律） ===');
console.log('VER ' + VER + ' ｜ 注册点 ' + sites.length + ' 个');
console.log(`自证（matchParen/pickField/collectMetaAliases/findHookCallPositions 正则·字符串·除法 ${selfCheckTotal} 路）：${selfFails ? '❌ ' + selfFails + ' 项失败' : '✅ 通过'}`);

// ① 引用的相位键必须存在
const missingKey = [];
const metaBadLayer = [];
for (const s of sites) {
    if (!s.priority) { fail(`${s.rel}:${s.line} 钩子没有 priority（顺序由注册先后决定，脱离相位表）`); continue; }
    // #363：相位键取样面统一过保长度词法掩码，字符串/正则里的伪相位键不可能命中 KEY_RE。
    const priorityMasked = maskLexical(s.priority || '');
    const mp = metaPriority(priorityMasked, s.aliases);
    if (mp !== undefined) {
        if (!LAYER_VALUES.has(mp)) metaBadLayer.push(`${s.rel}:${s.line} → ${s.priority}（档案层号 ${mp} 不在 EXECUTION_LAYER）`);
        else { s.base = mp; s.tlabel = s.priority; }
        continue;
    }
    const pm = PHASE_KEY_RE.exec(priorityMasked);
    if (!pm) continue;
    const [, phase, key] = pm;
    const hasPhase = Object.prototype.hasOwnProperty.call(EXECUTION_LAYER, phase);
    if (!hasPhase || !EXECUTION_LAYER[phase] || !Object.prototype.hasOwnProperty.call(EXECUTION_LAYER[phase], key)) {
        missingKey.push(`${s.rel}:${s.line} → ${s.priority}`);
        continue;
    }
    s.base = Number(EXECUTION_LAYER[phase][key]);
    s.tlabel = key;
}
if (metaBadLayer.length) fail('档案驱动的 priority 取到的层号不在 EXECUTION_LAYER（排序会拿到错误层）：' + metaBadLayer.join('、'));
else if (missingKey.length) fail('引用了 EXECUTION_LAYER 里不存在的相位键（排序会拿到 undefined）：' + missingKey.join('、'));
else console.log('① 相位键引用：' + sites.filter(s => KEY_RE.test(maskLexical(s.priority || '')) || metaPriority(maskLexical(s.priority || '')) !== undefined).length + ' 处全部命中 EXECUTION_LAYER');

// ② when 必须能落到 SIGNAL_TYPES 的某个值上
const badSignal = [];
const bareSignal = [];
const metaSignalSites = [];
for (const s of sites) {
    if (!s.when) continue;
    const ms = metaSignal(s.when, s.aliases);
    if (ms !== null) { s.sig = ms; metaSignalSites.push(`${s.rel}:${s.line} → ${ms}`); continue; }
    const wm = /^SIGNAL_TYPES\.([A-Z_][A-Z_0-9]*)$/.exec(s.when);
    if (wm) {
        if (!Object.prototype.hasOwnProperty.call(SIGNAL_TYPES, wm[1])) badSignal.push(`${s.rel}:${s.line} SIGNAL_TYPES.${wm[1]} 未登记`);
        else s.sig = SIGNAL_TYPES[wm[1]];
        continue;
    }
    const lit = /^['"`]([^'"`]+)['"`]$/.exec(s.when);
    if (lit && SIGNAL_NAMES.has(lit[1])) { bareSignal.push(`${s.rel}:${s.line} → '${lit[1]}'`); s.sig = lit[1]; continue; }
    badSignal.push(`${s.rel}:${s.line} when=${s.when}（既不是 SIGNAL_TYPES 常量，也不是已登记的信号值）`);
}
if (badSignal.length) fail('when 无法落到已登记信号（钩子永不触发或挂错帧）：' + badSignal.join('、'));
else console.log('② 信号名：' + sites.filter(s => s.when).length + ' 处全部落在 SIGNAL_TYPES 的取值域内' + (bareSignal.length ? `（其中 ${bareSignal.length} 处写裸字符串，见报告项）` : '') + (metaSignalSites.length ? `（其中 ${metaSignalSites.length} 处取自机制档案 signalKeys）` : ''));

// ④ 报告项（不计红）
const bareNum = sites.filter(s => s.priority && /^\d+$/.test(s.priority));
const offsets = sites.filter(s => /\s*[+-]\s*\d+$/.test(s.priority || ''));
const dynExpr = sites.filter(s => s.priority && !KEY_RE.test(s.priority) && !/^\d+$/.test(s.priority) && metaPriority(s.priority, s.aliases) === undefined);
const ties = new Map();
for (const s of sites) {
    if (s.base === undefined || !s.when) continue;
    const k = (s.sig || s.when) + '|' + s.base;
    if (!ties.has(k)) ties.set(k, []);
    ties.get(k).push(`${s.tlabel || s.base}@${s.rel.replace('modules/', 'm/').replace('core/', 'c/')}`);
}
const tieGroups = [...ties.entries()].filter(([, v]) => v.length > 1);

console.log('\n--- 报告项（不计红，本轮写进 tests/known-transfers.md 待主代码治理）---');
console.log(`裸数字 priority：${bareNum.length} 处 —— 顺序不来自相位表，旁边新增同值/邻近值就会静默改序`);
for (const s of bareNum) console.log(`  • ${s.rel}:${s.line} → ${s.priority}（${s.when || 'when?'}）`);
if (bareSignal.length) {
    console.log(`裸字符串信号名：${bareSignal.length} 处 —— 值能对上所以行为正确，但改枚举值时不会报错`);
    for (const s of bareSignal) console.log(`  • ${s}`);
}
console.log(`相位键 ± n 偏移：${offsets.length} 处 —— 偏移量不在表里登记，等于私有相位`);
for (const s of offsets) console.log(`  • ${s.rel}:${s.line} → ${s.priority}`);
if (dynExpr.length) {
    console.log(`动态表达式 priority：${dynExpr.length} 处`);
    for (const s of dynExpr) console.log(`  • ${s.rel}:${s.line} → ${s.priority}`);
}
console.log(`同 priority 并列组：${tieGroups.length} 组 —— 组内先后由注册顺序决定（import 顺序变则顺序变）`);
for (const [k, v] of tieGroups) console.log(`  • ${k.split('|')[0]} priority=${k.split('|')[1]}：${v.join(' / ')}`);

if (process.env.VERBOSE === '1') {
    console.log('\n--- 全部注册点 ---');
    for (const s of sites) console.log(`${s.rel}:${s.line}\t${s.when || '?'}\t${s.priority || '?'}`);
}

console.log(fails ? `\nRESULT: FAIL（${fails} 项硬判据）` : '\nRESULT: PASS（硬判据 3 条全过；报告项见上）');
process.exit(fails ? 1 : 0);
