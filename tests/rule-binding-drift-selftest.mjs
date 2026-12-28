#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripCommentsMapped } from './_lib/static-truth-slice.mjs';
import { readIfAbs } from './_lib/read-if-abs.mjs';
import { isInternalFilterKey, detectInternalKey, isInternalParseKey, isInternalLoopVarKey, isPushTemplateKey } from './_lib/rule-internal-filter.mjs';
export const VER = 'tests/rule-binding-drift-selftest.mjs V1.4.2';
const SELF_REPORT_RE = /problems\.push|bad\.push|violations\.push|issues\.push|msg:|name:|fail:\s*true/;
export function isSelfReportLine(ctx) { return SELF_REPORT_RE.test(ctx || ''); }
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const RULE_DIR = path.join(root, 'tests', 'health-rules');
const CORPUS_DIRS = ['core', 'modules', 'render', 'player', 'ui', 'fx', 'infra', 'content'];
const MIN_RULE_FILES = 40;
const MIN_KEYS = 100;
const SENTINEL_KEYS = [
    { key: '+0攻', why: '137 苦练提示的复发信号：主代码若真出现「+0攻」即占位 fact 未过滤，规则本就该报红 ⇒ 零命中才是正确状态' },
    { key: '+0防', why: '同上，137 的另一半复发信号' },
    { key: '自身三倍', why: '137 判 V6.1.8 文案回退（当前应为「自身双倍」），出现即判复发 ⇒ 零命中才是正确状态' },
    { key: '已叠0/', why: '125 坚盾计数的复发信号（_fortifyThisRound 未更新就读取）⇒ 出现即判复发，零命中才是正确状态' }
];
const COMPAT_KEYS = [
    { key: '互换位置！', why: '166 mOld 旧格式分支：主代码 render 现行只发「位置重排！」，此键为兼容 + 变异牙齿回退变异点，零命中预期' },
    { key: '可用单位不足', why: '166 failReason 白名单：core/14 现行只发 未触发/无变化，此 reason 已退役；兼容 + 变异点' }
];
const HAS_CN = /[\u4e00-\u9fa5]/;
function windowAround(lines, ln) {
    const from = Math.max(1, ln - 2), to = Math.min(lines.length, ln + 2);
    return lines.slice(from - 1, to).join('\n');
}
function extractKeys(code, owner, lineOf, rawLines) {
    const out = [];
    const cmpPats = [
        { re: /[!=]==?\s*'([^']*)'/g, how: '比较' },
        { re: /[!=]==?\s*"([^"]*)"/g, how: '比较' },
        { re: /\.(?:includes|indexOf|startsWith|endsWith)\(\s*'([^']*)'/g, how: '包含' },
        { re: /\.(?:includes|indexOf|startsWith|endsWith)\(\s*"([^"]*)"/g, how: '包含' },
        { re: /case\s+'([^']*)'\s*:/g, how: '分支' },
        { re: /new RegExp\(\s*'([^']*)'/g, how: '正则' }
    ];
    for (const p of cmpPats) {
        let m;
        while ((m = p.re.exec(code)) !== null) {
            const at = owner[m.index + m[0].indexOf(m[1])] || 0;
            out.push({ key: m[1], how: p.how, line: lineOf(at), raw: rawLines[lineOf(at) - 1] || '',
                win: windowAround(rawLines, lineOf(at)) });
        }
    }
    const reLit = /\/(?:\\.|\[(?:\\.|[^\]])*\]|[^\/\\\n])+\/[gimsuy]*/g;
    let m2;
    while ((m2 = reLit.exec(code)) !== null) {
        const body = m2[0].replace(/^\//, '').replace(/\/[gimsuy]*$/, '');
        const runs = body.match(/[\u4e00-\u9fa5][\u4e00-\u9fa5·、，！：]*/g) || [];
        const at = owner[m2.index] || 0;
        const ln = lineOf(at);
        for (const r of runs) {
            if (r.length >= 2) out.push({ key: r, how: '正则片段', line: ln, raw: rawLines[ln - 1] || '',
                win: windowAround(rawLines, ln) });
        }
    }
    return out;
}
function collectCorpus() {
    const parts = [];
    for (const d of CORPUS_DIRS) {
        const base = path.join(root, d);
        if (!fs.existsSync(base)) continue;
        const stack = [base];
        while (stack.length) {
            const cur = stack.pop();
            let ents = [];
            try { ents = fs.readdirSync(cur, { withFileTypes: true }); } catch (e) { continue; }
            for (const e of ents) {
                const full = path.join(cur, e.name);
                if (e.isDirectory()) stack.push(full);
                else if (e.isFile() && /\.(js|json)$/.test(e.name)) parts.push(readIfAbs(full));
            }
        }
    }
    return parts.join('\n');
}
function collectRoleNames() {
    const names = new Set();
    const base = path.join(root, 'content');
    if (!fs.existsSync(base)) return names;
    const stack = [base];
    while (stack.length) {
        const cur = stack.pop();
        let ents = [];
        try { ents = fs.readdirSync(cur, { withFileTypes: true }); } catch (e) { continue; }
        for (const e of ents) {
            const full = path.join(cur, e.name);
            if (e.isDirectory()) { stack.push(full); continue; }
            if (!/\.json$/.test(e.name)) continue;
            const raw = readIfAbs(full);
            if (!raw) continue;
            let j;
            try { j = JSON.parse(raw); } catch { continue; }
            const chars = j && j.characters;
            if (!chars || typeof chars !== 'object' || Array.isArray(chars)) continue;
            for (const k of Object.keys(chars)) if (HAS_CN.test(k) && k.length >= 2) names.add(k);
        }
    }
    return names;
}
function collectCharNames() {
    const names = new Set();
    const dirs = ['content', 'core'];
    for (const d of dirs) {
        const base = path.join(root, d);
        if (!fs.existsSync(base)) continue;
        const stack = [base];
        while (stack.length) {
            const cur = stack.pop();
            let ents = [];
            try { ents = fs.readdirSync(cur, { withFileTypes: true }); } catch (e) { continue; }
            for (const e of ents) {
                const full = path.join(cur, e.name);
                if (e.isDirectory()) { stack.push(full); continue; }
                if (!/\.(js|json)$/.test(e.name)) continue;
                const src = readIfAbs(full);
                const re = /"(?:name|character)"\s*:\s*"([^"]+)"/g;
                let m;
                while ((m = re.exec(src)) !== null) if (HAS_CN.test(m[1]) && m[1].length >= 2) names.add(m[1]);
            }
        }
    }
    for (const k of collectRoleNames()) names.add(k);
    return names;
}
const fails = [];
const notes = [];
const exempt = [];
const internalExempt = [];
let selfProof = { ok: 0, total: 0 };
function runInternalSelfProof() {
    const wrap = (body) => 'export const r = {\n    test: function (ctx, log) {\n' + body + '\n    }\n};\n';
    const SELF = [
        { name: 'L1 正 push文案+filter二次筛选', fn: isInternalFilterKey, want: true, key: '非整数', body: [
            "const fails = [];",
            "fails.push(`额外 ${x} 非整数（floor 出口失守）`);",
            "const t = fails.filter((y) => y.indexOf('非整数') > 0);"
        ].join('\n') },
        { name: 'L1 负 字面量对主代码语料做匹配', fn: isInternalFilterKey, want: false, key: '非整数', body: [
            "const fails = [];",
            "fails.push(`额外 ${x} 非整数（floor 出口失守）`);",
            "const t = corpus.filter((y) => y.indexOf('非整数') > 0);"
        ].join('\n') },
        { name: 'L2 正 数组元素match自己报文', fn: isInternalParseKey, want: true, key: '不在配置集合', body: [
            "const bad = [];",
            "bad.push(`${who} ${stat} 账本 ${v} 不在配置集合 {${set.join('/')}}`);",
            "const detail = (part) => part.slice(0, 4).map((x) => {",
            "    const m = x.match(/^账本 (\\S+) 不在配置集合 \\{(.*)\\}$/);",
            "    return m ? m[1] : x;",
            "});",
            "detail(bad);"
        ].join('\n') },
        { name: 'L2 负 正则解析的是主代码语料', fn: isInternalParseKey, want: false, key: '不在配置集合', body: [
            "const bad = [];",
            "bad.push(`${who} 不在配置集合 {${set}}`);",
            "const m = corpus.match(/不在配置集合 \\{(.*)\\}/);"
        ].join('\n') },
        { name: 'L3 正 forof本地数组+startsWith', fn: isInternalLoopVarKey, want: true, key: '复活后被终局覆盖：uid ', body: [
            "const errs = [];",
            "errs.push(`复活后被终局覆盖：uid ${u.uid}`);",
            "for (const e of errs) { if (e.startsWith('复活后被终局覆盖：uid ')) return { fail: true }; }"
        ].join('\n') },
        { name: 'L3 负 循环的是主代码语料', fn: isInternalLoopVarKey, want: false, key: '复活后被终局覆盖：uid ', body: [
            "const errs = [];",
            "errs.push(`复活后被终局覆盖：uid ${u.uid}`);",
            "for (const e of corpus) { if (e.startsWith('复活后被终局覆盖：uid ')) return { fail: true }; }"
        ].join('\n') },
        { name: 'L4 正 拼接串被+切断的碎片', fn: isPushTemplateKey, want: true, key: '单条峰值', body: [
            "const parts = [];",
            "parts.push(label + '：' + r.count + ' 次 / 合计' + r.sum + ' / 单条峰值' + r.peak + ' / 字段' + k);",
            "return { observe: parts.join('；') };"
        ].join('\n') },
        { name: 'L4 正 const装配后return出去的碎片', fn: isPushTemplateKey, want: true, key: '其中召唤者是召唤物', body: [
            "const observe = `召唤 ${total} 次（其中召唤者是召唤物 ${chainN} 次） / 无归属 ${na} 次`;",
            "const fails = [];",
            "if (fails.length) return { fail: true };",
            "return { fail: false, observe: observe };"
        ].join('\n') },
        { name: 'L4 负 整句连续文案未被切断', fn: isPushTemplateKey, want: false, key: '应仅挂号', body: [
            "const msgs = [];",
            "msgs.push(`箭靶标记乘区档位非法（应仅挂号）`);",
            "if (msgs.length) return { fail: true, msg: msgs.join(' | ') };"
        ].join('\n') },
        { name: 'L4 负 碎片已被L1消费不许走L4', fn: isPushTemplateKey, want: false, key: '非整数', body: [
            "const fails = [];",
            "fails.push(`额外 ${x} 非整数（floor 出口失守）`);",
            "const t = fails.filter((y) => y.indexOf('非整数') > 0);"
        ].join('\n') },
        { name: 'L4 负 整句只被逗号分隔（非表达式边界）', fn: isPushTemplateKey, want: false, key: '应仅挂号', body: [
            "const msgs = [];",
            "msgs.push(`箭靶标记乘区档位非法，应仅挂号`);",
            "if (msgs.length) return { fail: true, msg: msgs.join(' | ') };"
        ].join('\n') }
    ];
    SELF.push(
        { name: 'L0 负 双对端：内部 filter 消费 + 外部 log.some 认领战报 ⇒ 不许免检', fn: detectInternalKey, want: false, key: '非整数', body: [
            "const fails = [];",
            "fails.push(`额外 ${x} 非整数（floor 出口失守）`);",
            "const t = fails.filter((y) => y.indexOf('非整数') > 0);",
            "const hit = log.some((e) => String(e.msg).includes('非整数'));",
            "if (hit) return { fail: true };",
            "return { fail: false, t: t.length };"
        ].join('\n') },
        { name: 'L0 正 纯内部单对端仍须免检（防加严误伤 6 条存量）', fn: detectInternalKey, want: true, key: '非整数', body: [
            "const fails = [];",
            "fails.push(`额外 ${x} 非整数（floor 出口失守）`);",
            "const t = fails.filter((y) => y.indexOf('非整数') > 0);",
            "return { fail: false, t: t.length };"
        ].join('\n') }
    );
    SELF.push(
        { name: 'B 正 bad.push 拼报错提示须免检', fn: (_key, body) => isSelfReportLine(body), want: true, key: '请改查', body: [
            "bad.push(`${d}/${f}:${i + 1}  伤害类型字面量硬编码 — 请改查 DAMAGE_RESPONSE_TABLE`);"
        ].join('\n') },
        { name: 'B 负 真判据键不得被 B 类别名放过', fn: (_key, body) => isSelfReportLine(body), want: false, key: '请改查', body: [
            "const hit = records.some((x) => x.indexOf('请改查') >= 0);",
            "if (hit) flags.missing = true;"
        ].join('\n') }
    );
    selfProof.total = SELF.length;
    selfProof.ok = 0;
    for (const c of SELF) {
        let hit = false;
        try { hit = !!c.fn(c.key, wrap(c.body)); } catch (e) { hit = false; }
        if (hit === c.want) { selfProof.ok++; continue; }
        fails.push(`E 口径自证未咬住：${c.name} —— 期望${c.want ? '判免检' : '判不免检'}，实际${hit ? '判免检' : '判不免检'}`);
    }
    notes.push(`E 口径自证 ${selfProof.ok}/${selfProof.total} 条全咬住（每层正样本 + 负样本：主代码语料 / push 行本身 / 整句连续文案 均必须不免检）`);
}
const corpus = collectCorpus();
if (!corpus) { console.error('❌ 主代码语料为空 —— 目录清单可能变了：' + CORPUS_DIRS.join('/')); process.exit(1); }
const charNames = [...collectCharNames()].sort((a, b) => b.length - a.length);
const files = fs.readdirSync(RULE_DIR).filter(f => f.endsWith('.js')).sort();
const seen = new Map(); // key -> { files:Set, how, line, raw }
let rawCount = 0;
for (const f of files) {
    const src = readIfAbs(path.join(RULE_DIR, f));
    if (!src) continue;
    const rawLines = src.split(/\r?\n/);
    const { code, owner, lineOf } = stripCommentsMapped(src);
    for (const it of extractKeys(code, owner, lineOf, rawLines)) {
        if (!HAS_CN.test(it.key)) continue;
        rawCount++;
        if (!seen.has(it.key)) seen.set(it.key, { files: new Set(), fileSrc: new Map(), how: it.how, line: it.line, raw: it.raw, win: it.win });
        const rec = seen.get(it.key);
        rec.files.add(f);
        if (!rec.fileSrc.has(f)) rec.fileSrc.set(f, { line: it.line, src });
    }
}
let checked = 0;
for (const [key, meta] of [...seen.entries()].sort()) {
    if (corpus.includes(key)) { checked++; continue; }
    const where = [...meta.files].join(',') + ':' + meta.line;
    let assembled = false;
    for (const nm of charNames) {
        if (!key.includes(nm)) continue;
        const rest = key.split(nm).filter(Boolean);
        if (rest.length && rest.every(fr => corpus.includes(fr))) {
            exempt.push(`A 模板拼装「${key}」—— 含配置名「${nm}」，去掉后碎片 [${rest.join(' | ')}] 全在语料里 ⇒ 主代码为拼接产出，零命中属正常`);
            assembled = true; break;
        }
    }
    if (assembled) continue;
    if (meta.how === '正则片段' && isSelfReportLine(meta.win || '')) {
        exempt.push(`B 规则自身文案「${key}」—— 抽取行上下是规则自己的报错/规则名（${where}），不是去主代码认领战报的判据键`);
        continue;
    }
    const s = SENTINEL_KEYS.find(x => x.key === key);
    if (s) { exempt.push(`C 反向哨兵「${key}」—— ${s.why}`); continue; }
    const c2 = COMPAT_KEYS.find(x => x.key === key);
    if (c2) { exempt.push('D 兼容/变异点保留「' + key + '」—— ' + c2.why); continue; }
    let internal = null;
    for (const [srcFile, info] of meta.fileSrc) {
        const hit = detectInternalKey(key, info.src || '');
        if (hit) { internal = { ...hit, file: srcFile }; break; }
    }
    if (internal) {
        internalExempt.push({ key, layer: internal.layer, arr: internal.arr, file: internal.file, alias: internal.alias, how: internal.how });
        continue;
    }
    fails.push(`判据键「${key}」在主代码语料里**零命中**（${meta.how} · ${where}）`
        + ' —— 规则靠这个字面量认领战报，主代码文案已改名/撤除 ⇒ 该判据恒不命中（恒空转或恒绿），属真·假绿');
    checked++;
}
for (const s of SENTINEL_KEYS) {
    if (!seen.has(s.key)) fails.push(`⓪ 反向哨兵白名单里的「${s.key}」已在规则中消失 —— 条目已失效，请从白名单移除（白名单只许收缩）`);
}
for (const c of COMPAT_KEYS) {
    if (!seen.has(c.key)) fails.push('⏭ 兼容/变异点键「' + c.key + '」已在规则中消失，请从 COMPAT_KEYS 移除（只许收缩）');
}
const cnKeys = seen.size;
const MIN_ROLE_NAMES = 50;
const roleNames = collectRoleNames();
if (roleNames.size < MIN_ROLE_NAMES) {
    fails.push(`⓪ 角色名表只收到 ${roleNames.size} 条（下限 ${MIN_ROLE_NAMES}）—— content 的 characters 段`
        + '可能改名/搬家/格式变了 ⇒ 免检 A（模板拼装）整片失效，模板拼装型判据键会被误报成「真·假绿」');
}
if (files.length < MIN_RULE_FILES) fails.push(`⓪ 只扫到 ${files.length} 个规则文件，低于下限 ${MIN_RULE_FILES} —— 目录可能变了，本自检结果不可信`);
if (cnKeys < MIN_KEYS) fails.push(`⓪ 只抽到 ${cnKeys} 个中文判据键，低于下限 ${MIN_KEYS} —— 抽取口径可能失效（静默恒绿），本自检结果不可信`);
if (!fails.length) {
    notes.push(`抽取口径：${files.length} 个规则文件 → ${cnKeys} 个中文判据键（匹配位 ${rawCount} 处），逐键到主代码语料核存在性 —— 无一漂移`);
    notes.push(`免检 ${exempt.length} 条（A 模板拼装 / B 规则自身文案 / C 反向哨兵），逐条留痕如下`);
    notes.push(`模板拼装免检用的名表：共 ${charNames.length} 条（其中角色名 ${roleNames.size} 条来自 content/*.json 的 characters 键`
        + ' —— 不收这批，143 的「附身于 张无忌」类键会被误报成「真·假绿」）');
    notes.push(`棘轮：反向哨兵白名单 ${SENTINEL_KEYS.length} 条全部仍在规则中出现（只许收缩，不得新增）`);
    notes.push(`免检 E（内部过滤位）${internalExempt.length} 条：四层纯结构判定（L1 前缀筛选 / L2 正则解析 / L3 循环变量 / L4 push 模板碎片），无名单无快照`);
    const byLayer = {};
    for (const e of internalExempt) byLayer[e.layer] = (byLayer[e.layer] || 0) + 1;
    if (internalExempt.length) notes.push('E 分层：' + Object.keys(byLayer).sort().map(k => k + ' ' + byLayer[k] + ' 条').join(' / '));
    runInternalSelfProof();
}
for (const n of notes) console.log('  ✅ ' + n);
for (const e of exempt) console.log('  ⏭  ' + e);
for (const e of internalExempt) {
    console.log('  ⏭  E ' + e.layer + '「' + e.key + '」—— 对端是规则本地数组 ' + e.arr
        + (e.alias ? '（经别名 ' + e.alias + '）' : '') + (e.how ? '（' + e.how + '）' : '') + '（' + e.file + '），不是主代码');
}
if (fails.length) {
    console.log(`\n❌ 规则绑定键漂移自检失败 ${fails.length} 项：`);
    for (const f of fails) console.log('  ❌ ' + f);
    process.exit(1);
}
console.log(`\n✅ 规则绑定键漂移自检通过（${notes.length}/${notes.length} 项断言：抽取规模 / 判据键存在性 / 白名单棘轮）`);
process.exit(0);
