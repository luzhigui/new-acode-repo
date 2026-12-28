import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stripComments, selfCheck as truthSelfCheck } from './_lib/static-truth-slice.mjs';
export const VER = 'tests/output-label-coupling-guard.mjs V3.4.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const F_PRODUCER = 'tests/stat-decl-vs-actual-check.mjs';
const F_RR_PRODUCER = 'tests/rules-replay.mjs';
const SELF = 'tests/output-label-coupling-guard.mjs';
const MIN_CONSUMERS = 2;
const MIN_ROWS = 50;
const MIN_PICK_IMPL = 2;
const MIN_CRASH_IMPL = 2;
const MIN_SHARED_LEN = 24;
const MIN_TESTS_FILES = 20;
const MAX_CENSUS_PRINT = 20;
const MIN_SKEL_LEN = 8;
const MIN_RR_CONSUMERS = 1;
const RE_LABEL = /条\s+·\s+(\S+)\s+(?:\d+|\$\{s\.dup\})/;
const RE_LITERAL = /\/(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\\\n])+\/([gimsuy]*)/g;
function escapeRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
function literalBody(lit) {
    const m = new RegExp(RE_LITERAL.source, 'g').exec(String(lit));
    if (!m) return null;
    return m[0].slice(1, m[0].length - 1 - (m[1] || '').length);
}
const RE_START_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new',
    'delete', 'void', 'case', 'do', 'else', 'yield', 'await']);
const RE_START_PUNCT = new Set(['(', ',', '=', ':', '[', '!', '&', '|', '?', '{', '}', ';',
    '+', '-', '*', '%', '~', '^', '<', '>', '\n']);
function scanRegexLiterals(src) {
    const s = String(src);
    const out = [];
    const n = s.length;
    let i = 0;
    let prev = '';                       // 上一个记号：标识符整词 / 单个标点 / 空串
    const isIdStart = (c) => /[A-Za-z_$]/.test(c);
    const isId = (c) => /[A-Za-z0-9_$]/.test(c);
    while (i < n) {
        const ch = s[i];
        if (ch === '/' && s[i + 1] === '/') {            // 行注释
            while (i < n && s[i] !== '\n') i++;
            continue;
        }
        if (ch === '/' && s[i + 1] === '*') {            // 块注释
            i += 2;
            while (i < n && !(s[i] === '*' && s[i + 1] === '/')) i++;
            i += 2;
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {    // 字符串 / 模板字面量（整段跳过）
            const q = ch;
            i++;
            while (i < n) {
                if (s[i] === '\\') { i += 2; continue; }
                if (s[i] === q) { i++; break; }
                if (s[i] === '\n' && q !== '`') break;   // 未闭合的行内残余，交给下一行接着看
                i++;
            }
            prev = '"';
            continue;
        }
        if (isIdStart(ch)) {                             // 标识符整词吞掉（return / new 之后可以是正则）
            let j = i;
            while (j < n && isId(s[j])) j++;
            prev = s.slice(i, j);
            i = j;
            continue;
        }
        if (ch === '/') {
            const canStart = prev === '' || RE_START_PUNCT.has(prev) || RE_START_KEYWORDS.has(prev);
            let j = i + 1;
            let esc = false;
            let cls = false;
            let closed = false;
            while (j < n) {
                const c = s[j];
                if (c === '\n') break;                   // 正则字面量不能跨行
                if (esc) { esc = false; j++; continue; }
                if (c === '\\') { esc = true; j++; continue; }
                if (cls) { if (c === ']') cls = false; j++; continue; }
                if (c === '[') { cls = true; j++; continue; }
                if (c === '/') { closed = true; break; }
                j++;
            }
            if (closed) {
                const body = s.slice(i + 1, j);
                let k = j + 1;
                while (k < n && /[gimsuydv]/.test(s[k])) k++;
                if (body.length) out.push({ body, flags: s.slice(j + 1, k), index: i });
                i = k;
                prev = '/';
                continue;
            }
            i++;                                          // 除法 / 路径里的斜杠：不当正则
            prev = '/';
            continue;
        }
        if (!/\s/.test(ch)) prev = ch;
        i++;
    }
    return out;
}
function extractProducer(src) {
    for (const ln of String(src).split('\n')) {
        if (ln.indexOf('声明') < 0) continue;
        if (ln.indexOf('歧义跳过') < 0) continue;
        if (ln.indexOf('${s.dup}') < 0) continue;
        const m = ln.match(RE_LABEL);
        if (m) return { label: m[1], line: ln };
    }
    return null;
}
function stripCommentLines(src) {
    return String(src).split('\n').filter(l => {
        const t = l.trim();
        return !(t.startsWith('//') || t.startsWith('*') || t.startsWith('/*'));
    }).join('\n');
}
function pickParsers(src) {
    const out = [];
    for (const rx of scanRegexLiterals(String(src))) {
        const body = rx.body;
        if (body.indexOf('声明') < 0) continue;
        if (body.indexOf('条') < 0) continue;
        if (body.indexOf('·') < 0) continue;
        if (!/\\[sd]\+?/.test(body)) continue;
        out.push({ body, flags: rx.flags || '', index: rx.index });
    }
    return out;
}
function pickSynthSamples(src) {
    const out = [];
    const re = /`([^`\n]*)`|'([^'\n]*)'|"([^"\n]*)"/g;
    let m;
    while ((m = re.exec(String(src)))) {
        const s = m[1] !== undefined ? m[1] : (m[2] !== undefined ? m[2] : m[3]);
        if (s.indexOf('声明') < 0) continue;
        if (s.indexOf('条') < 0) continue;
        if (s.indexOf('偏差') < 0) continue;
        out.push(s);
    }
    return out;
}

function sampleLine(label, id, dup) {
    return String(id) + '  声明  185 条 · ' + label + ' ' + dup + ' · 歧义跳过 0 · 严格比对  185 条 / 偏差 0';
}

// 按生产者当前列名现造一条全字段正则（段三用它当"真值解析器"）
function truthRegex(label) {
    return new RegExp('^([A-Z][A-Z_0-9]*)\\s+声明\\s+(\\d+)\\s+条\\s+·\\s+' + escapeRe(label)
        + '\\s+(\\d+)\\s+·\\s+歧义跳过\\s+(\\d+)\\s+·\\s+严格比对\\s+(\\d+)\\s+条\\s*/\\s*偏差\\s+(\\d+)');
}

// ---------- 段一：线一 静态耦合对账（纯函数，真跑与自证共用） ----------
function verifyCoupling(proSrc, consumers) {
    const f = [];
    const prod = extractProducer(proSrc);
    if (!prod) {
        f.push('生产者（' + F_PRODUCER + '）里找不到契约汇总行模板（含「声明 / 歧义跳过 / ${s.dup}」的那行）'
            + ' ⇒ 无从对账，不许拿「没找到 = 没问题」当结论');
        return { fails: f, prod: null, nParsers: 0 };
    }
    const sample = sampleLine(prod.label, 'LEECH_MAXHP', 8);
    // 反向样本：换一个列名（用「命中 / 重复应用」互为反向，二者都是这个仓里真出现过的写法）
    const other = prod.label === '命中' ? '重复应用' : '命中';
    const wrong = sampleLine(other, 'LEECH_MAXHP', 8);
    let nParsers = 0;
    const files = [];
    for (const c of consumers) {
        let has = false;
        for (const rx of pickParsers(c.src)) {
            has = true;
            nParsers++;
            let re = null;
            try { re = new RegExp(rx.body, rx.flags); } catch {
                f.push(c.file + ' 有一条无法编译的契约行正则 ⇒ 解析器已腐坏');
                continue;
            }
            const okTrue = re.test(sample);
            const okWrong = re.test(wrong);
            if (!okTrue) {
                f.push(c.file + ' 的契约行正则匹配不上生产者当前样本行（列名「' + prod.label + '」）'
                    + ' ⇒ 该消费者会**静默解析出 0 行**，不是报错、是没看见');
            } else if (okWrong) {
                // ★ 只在「真样本也匹配」时才判过宽：若真样本都匹配不上，那是失配（上面已报），
                //   再叠一条"过宽"只会让人以为正则太松，实则是它认的是旧列名。
                f.push(c.file + ' 的契约行正则过宽：列名写成「' + other + '」的样本行也匹配'
                    + ' ⇒ 它根本没在核列名，对账形同虚设');
            }
        }
        if (has) files.push(c.file);
        for (const s of pickSynthSamples(c.src)) {
            const m = s.match(RE_LABEL);
            if (m && m[1] !== prod.label) {
                f.push(c.file + ' 的合成契约行样本列名是「' + m[1] + '」，与生产者「' + prod.label
                    + '」不一致 ⇒ 自检样本已过期（它自己会假绿/假红）');
            }
        }
    }
    if (files.length < MIN_CONSUMERS) {
        f.push('消费者只剩 ' + files.length + ' 个（下限 ' + MIN_CONSUMERS + '）'
            + ' ⇒ 有解析器被删/改写后扫不到了，或有新消费者还没被本件认领；两边都要人工确认');
    }
    return { fails: f, prod, nParsers, files, sample, wrong };
}

// ---------- 段二：线二 结论行挑选口径（pickKeyLine 的重复实现） ----------
// ★ 为什么钉这一条：orphan-selftest-sweep.mjs L74 的注释自己写着「口径照抄 run-all 的 pickKeyLine，
//   两处保持一致」—— 「两处保持一致」这句话目前**只有人话在守**，没有机器在守。
const RE_PICK_DECL = /function\s+pickKeyLine\s*\([^)]*\)\s*\{/;

function extractPickBody(src) {
    const m = RE_PICK_DECL.exec(String(src));
    if (!m) return null;
    const rest = String(src).slice(m.index);
    const end = rest.search(/^\}/m);
    return end < 0 ? rest : rest.slice(0, end + 1);
}

// 三要素：结论关键词正则 / 取行策略 / 截断长度。
//   ★ 只比三要素而非整段函数体：两份实现的形参写法（(s) => 与 s =>）不同，
//     整段比对会把无害差异报成失配 —— 那是「扫描器自己以偏概全」（第 166 轮牙 J）的复现路径。
function pickFacets(body) {
    const b = stripComments(String(body));
    let kw = null;
    const re = new RegExp(RE_LITERAL.source, 'g');
    let m;
    while ((m = re.exec(b))) {
        if (m[0].indexOf('RESULT') >= 0) { kw = m[0]; break; }
    }
    const pick = b.match(/hit\[([^\]]*)\]/);
    const slice = b.match(/\.slice\(\s*(\d+)/);
    return {
        kw: kw,
        pick: pick ? String(pick[1]).replace(/\s/g, '') : null,
        slice: slice ? Number(slice[1]) : null
    };
}

// ---- 线三：崩溃判定口径（CRASH_RE + synthCrash 的重复实现） ----
// ★ 这条不是人想出来的，是段零普查自己扫出来的：contract-binding-drift-selftest.mjs L151 与
//   contract-guard-selftest.mjs L135 各存一份逐字相同的 CRASH_RE，连合成样本 synthCrash 都
//   逐字相同（L333 / L271）。它判定的是「子进程到底算不算崩了」—— 比线二更危险：
//   线二分叉只是展示的行不同，这条分叉是**一边判崩（红）、一边判没崩（绿）**。
const RE_CRASH_DECL = /const\s+CRASH_RE\s*=/;

function crashFacets(src) {
    const b = stripComments(String(src));
    // 两个锚点（正则与合成样本）跨行，故从整份源码取，与线二取函数体不同
    const rm = /const\s+CRASH_RE\s*=\s*(\/(?:\\.|\[(?:\\.|[^\]\n])*\]|[^/\\\n])+\/[gimsuy]*)/.exec(b);
    const sm = /const\s+synthCrash\s*=\s*(['"`])([\s\S]*?)\1/.exec(b);
    return { kw: rm ? rm[1] : null, synth: sm ? sm[2] : null };
}
function crashSelfConsistent(fc) {
    if (!fc.kw || !fc.synth) return null;
    const body = literalBody(fc.kw);
    if (!body) return 'CRASH_RE 解析不出来 ⇒ 无从判定';
    try {
        if (!new RegExp(body).test(fc.synth)) {
            return 'synthCrash 合成样本不被自己的 CRASH_RE 匹配 ⇒ 那条「能识别崩溃」的自检是空转的假绿';
        }
    } catch {
        return 'CRASH_RE 无法编译 ⇒ 崩溃判定已腐坏';
    }
    return null;
}
const FAM_PICK = {
    id: '线二 结论行挑选口径',
    min: MIN_PICK_IMPL,
    exists: (src) => RE_PICK_DECL.test(String(src)),
    block: extractPickBody,
    facets: pickFacets,
    labels: { kw: '结论关键词正则', pick: '取行策略', slice: '截断起点' },
    why: '两边挑的「哪一行算结论」已经分叉，孤儿自检与一键体检展示的不是同一口径',
    selfConsistent: null
};
const FAM_CRASH = {
    id: '线三 崩溃判定口径',
    min: MIN_CRASH_IMPL,
    exists: (src) => RE_CRASH_DECL.test(String(src)),
    block: (src) => String(src),
    facets: crashFacets,
    labels: { kw: 'CRASH_RE 正则', synth: 'synthCrash 合成样本' },
    why: '两边判的「什么算崩了」已经分叉：同一份子进程输出会一边判红、一边判绿',
    selfConsistent: crashSelfConsistent
};
const FAMILIES = [FAM_PICK, FAM_CRASH];
function verifyFamily(files, fam) {
    const f = [];
    const impls = [];
    for (const c of files) {
        if (!fam.exists(c.src)) continue;
        impls.push({ file: c.file, facets: fam.facets(fam.block(c.src)) });
    }
    if (impls.length === 0) {
        f.push('tests/ 里找不到任何 ' + fam.id + ' 的实现 ⇒ 该口径整体消失，'
            + ' 本件的比对面也没了，不许拿「找不到 = 不用管」当结论');
        return { fails: f, impls };
    }
    if (impls.length < fam.min) {
        f.push(fam.id + ' 只剩 ' + impls.length + ' 份实现（下限 ' + fam.min + '）'
            + ' ⇒ 要么重复实现已合并（本件的比对面消失，须更新认领表），要么有一份被删；'
            + ' 两种都要人工确认，不许静默放行');
    }
    const base = impls[0];
    for (const im of impls.slice(1)) {
        for (const k of Object.keys(base.facets)) {
            if (im.facets[k] !== base.facets[k]) {
                f.push(im.file + ' 的【' + (fam.labels[k] || k) + '】与 ' + base.file + ' 不一致（'
                    + String(im.facets[k]) + ' vs ' + String(base.facets[k]) + '）⇒ ' + fam.why);
            }
        }
    }
    if (fam.selfConsistent) {
        for (const im of impls) {
            const x = fam.selfConsistent(im.facets);
            if (x) f.push(im.file + ' ' + x);
        }
    }
    return { fails: f, impls, base };
}
function verifyPickKeyLine(files) {
    return verifyFamily(files, FAM_PICK);
}
function skeletonOf(s) {
    let t = String(s);
    t = t.replace(/\$\{[^}]*\}/g, ' ');              // 模板插值
    t = t.replace(/\[(?:\\.|[^\]\n])*\]/g, ' ');     // 字符类
    let prev = null;                                   // 分组（反复剥最内层）
    while (prev !== t) {
        prev = t;
        t = t.replace(/\(\?[:=!<(][^)]*\)/g, ' ');
        t = t.replace(/\((?:[^()]|\\.)*\)/g, ' ');
    }
    t = t.replace(/\\[sSdDwWbBnrtfv0]/g, ' ');     // 预定义类
    t = t.replace(/\\./g, ' ');                        // 其余转义
    t = t.replace(/[+*?]\??/g, '');                   // 量词
    t = t.replace(/\{[0-9]+(?:,[0-9]*)?\}\??/g, '');  // 区间量词
    t = t.replace(/[\^\$\|\.◆]/g, ' ');              // 锚点 / 或 / 点 / 占位符
    return t.replace(/\s+/g, '');
}
function hasHan(s) {
    return /[一-鿿]/.test(String(s));
}
const RE_PRINT_CALL = /(?:console\.log|process\.stdout\.write)\s*\(/g;
const RE_STR_LIT = /`([^`\n]*)`|'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g;

function collectPrintedSkeletons(src) {
    const out = new Set();
    const s = String(src);
    const calls = new RegExp(RE_PRINT_CALL.source, 'g');
    let cm;
    while ((cm = calls.exec(s))) {
        const seg = s.slice(cm.index, cm.index + 800);
        const lits = new RegExp(RE_STR_LIT.source, 'g');
        let lm;
        while ((lm = lits.exec(seg))) {
            const raw = lm[1] !== undefined ? lm[1] : (lm[2] !== undefined ? lm[2] : lm[3]);
            const sk = skeletonOf(raw);
            if (sk.length >= MIN_SKEL_LEN && hasHan(sk)) out.add(sk);
        }
    }
    return out;
}

// 解析侧：正则字面量 + 字符串切分原语（includes / indexOf / startsWith / split 等）
const RE_CUT_CALL = /\.(includes|indexOf|startsWith|endsWith|split|lastIndexOf|search|match|test)\s*\(\s*(?:'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`([^`\n]*)`)/g;
function collectParseSkeletons(src) {
    const out = new Map();
    const s = String(src);
    const add = (body, isRe) => {
        const sk = skeletonOf(body);
        if (sk.length < MIN_SKEL_LEN || !hasHan(sk)) return;
        const cur = out.get(sk) || { n: 0, re: false };
        cur.n++;
        if (isRe) cur.re = true;
        out.set(sk, cur);
    };
    for (const rx of scanRegexLiterals(s)) add(rx.body, true);
    const reC = new RegExp(RE_CUT_CALL.source, 'g');
    let cm;
    while ((cm = reC.exec(stripCommentLines(s)))) {
        const raw = cm[2] !== undefined ? cm[2] : (cm[3] !== undefined ? cm[3] : cm[4]);
        add(raw, false);
    }
    return out;
}
function censusSkeletonCouplings(files, claimed) {
    const printed = new Map();
    const parsed = new Map();
    for (const c of files) {
        for (const sk of collectPrintedSkeletons(c.src)) {
            if (!printed.has(sk)) printed.set(sk, new Set());
            printed.get(sk).add(c.file);
        }
        for (const sk of collectParseSkeletons(c.src).keys()) {
            if (!parsed.has(sk)) parsed.set(sk, new Set());
            parsed.get(sk).add(c.file);
        }
    }
    const rows = [];
    for (const csk of Array.from(parsed.keys()).sort((a, b) => b.length - a.length)) {
        if (claimed.has(csk)) continue;
        let best = null;
        for (const psk of printed.keys()) {
            if (psk.indexOf(csk) < 0) continue;
            if (!best || psk.length > best.length) best = psk;
        }
        if (!best) continue;
        const pf = Array.from(printed.get(best) || []).sort();
        const cf = Array.from(parsed.get(csk) || []).sort();
        const cross = [];
        for (const a of pf) for (const b of cf) if (a !== b) cross.push(a + ' → ' + b);
        if (!cross.length) continue;
        rows.push({ parse: csk, print: best, printFiles: pf, parseFiles: cf, cross: cross.sort() });
    }
    rows.sort((a, b) => (b.cross.length - a.cross.length) || (b.parse.length - a.parse.length));
    return rows;
}
const RE_RR_LOG = /console\.log\(\s*`([^`]*)`\s*\)/g;

function extractRrTemplate(src) {
    const re = new RegExp(RE_RR_LOG.source, 'g');
    let m;
    while ((m = re.exec(String(src)))) {
        const tpl = m[1];
        if (tpl.indexOf('===') !== 0) continue;
        if (tpl.indexOf('场') < 0) continue;
        if (!/\$\{[^}]*\}/.test(tpl)) continue;
        return { tpl, line: m[0], skeleton: skeletonOf(tpl) };
    }
    return null;
}

// 按生产者模板现造一行真样本（插值换成真数字），拿去问消费者
function rrSampleLine(tpl, cases, nrules) {
    let i = 0;
    return String(tpl).replace(/\$\{[^}]*\}/g, () => String(i++ === 0 ? cases : nrules));
}

// 反向样本：把「=== 之后的第一段中文」改一个字，消费者须匹配不上。
//   ★ 同样不写死标签字面 —— 写死了就只会核那一个字面，改别的字照样不喊。
function rrWrongLine(tpl, cases, nrules) {
    const line = rrSampleLine(tpl, cases, nrules);
    const m = /===\s*([一-鿿]+)/.exec(line);
    if (!m) return line + '（无中文标签，无从造反向样本）';
    const head = m[1];
    return line.replace(head, head.slice(0, head.length - 1) + '囧');
}

// 候选消费者的识别口径：**宁宽勿漏**。
//   ★ 不能按「含某个标签字面」筛 —— 正则一旦过宽到把标签去掉，就恰好扫不到了，
//     而那正是本件要抓的形态之一（第 166 轮牙 J「扫描器自己以偏概全」的又一种写法）。
//   ⇒ 这里只设「含中文」一条粗筛（本仓耦合几乎都在面向文案的行上）；
//     是不是真消费者，交给后面「必须匹配上按生产者模板造的样本行」来判定 ——
//     用**能不能匹配**当筛子，比用**长得像不像**当筛子靠谱。
//
// ★ V3.2.0（第 174 轮）：粗筛的**地基**换新 —— 原先与通道 A/B 不同步，仍用 RE_LITERAL 粗扫。
//   第 170 轮给段零换 scanRegexLiterals 时漏了这一处（同一份守门里两套地基），于是通道 B 已治好的
//   那款病在段一B 活着：mutation-teeth.mjs L527 的模板字符串里那句
//   「但变异表/规则/引擎指纹均匹配」被两撇斜杠切出一条假正则 /规则/，
//   它恰好多含中文、又恰好匹配样本行里的「条规则」⇒ 被判成消费者，还因「核不出标签」判过宽
//   ⇒ 段一B 稳定挂 1 条假红（第 173 轮起）。
//   改法：地基换成 scanRegexLiterals（跳行注释/块注释/字符串与模板字面量后剩下的斜杠才算正则），
//   与通道 A/B 同一套。判据零放宽：真过宽（如 /(\d+)\s*场/ 这种不带标签的）照样报。
function pickRrParsers(src) {
    const out = [];
    for (const rx of scanRegexLiterals(src)) {
        if (!hasHan(rx.body)) continue;
        out.push(rx);
    }
    return out;
}

function verifyRulesReplayCoupling(proSrc, consumers) {
    const f = [];
    const prod = extractRrTemplate(proSrc);
    if (!prod) {
        f.push('生产者（' + F_RR_PRODUCER + '）里找不到「规则回放自检」汇总行模板'
            + ' ⇒ 无从对账，不许拿「没找到 = 没问题」当结论');
        return { fails: f, prod: null, nParsers: 0, files: [] };
    }
    const sample = rrSampleLine(prod.tpl, 120, 94);
    const wrong = rrWrongLine(prod.tpl, 120, 94);
    const files = [];
    const usedParsers = [];
    const usedSkeletons = new Set();
    let nHit = 0;
    for (const c of consumers) {
        let mine = false;
        for (const rx of pickRrParsers(c.src)) {
            let re = null;
            // ★ 编译不过 ⇒ 静默跳过：RE_LITERAL 是粗扫，必然会把除法、字符串里的斜杠
            //   误当成正则（实测 23 处）。把它们报成"解析器腐坏"是纯噪声，反而淹掉真信号
            //   （又一款「扫到什么就报什么」的以偏概全）。真腐坏走另一条路：连样本行都匹配不上
            //   ⇒ 它不再被算作消费者 ⇒ 由下面的下限闸门报出。
            try { re = new RegExp(rx.body, rx.flags); } catch { continue; }
            // 匹配不上 ⇒ 它解析的不是这一行，不是本线的消费者，跳过
            if (!re.test(sample)) continue;
            mine = true;
            nHit++;
            usedParsers.push(rx);
            const sk = skeletonOf(rx.body);
            if (sk.length >= MIN_SKEL_LEN && hasHan(sk)) usedSkeletons.add(sk);
            if (re.test(wrong)) {
                f.push(c.file + ' 的场次解析正则过宽：标签被改掉一字（…'
                    + '自检囧…）的样本行也匹配'
                    + ' ⇒ 它根本没在核标签，标签改了也不会喊，对账形同虚设');
            }
        }
        if (mine) files.push(c.file);
    }
    if (files.length < MIN_RR_CONSUMERS) {
        f.push('线四 消费者只剩 ' + files.length + ' 个（下限 ' + MIN_RR_CONSUMERS + '）'
            + ' ⇒ 生产者这行的标签/格式已变，既有解析器会**静默取 0**，'
            + ' 覆盖率报告所有 ⚠ 判定被短路（假绿）');
    }
    return { fails: f, prod, files, nHit, sample, wrong, usedParsers, usedSkeletons };
}

// ---------- 段零：未认领耦合普查（纯函数） ----------
// ★ 目的：把「哪两边是配对的」从人记改成机器列。含中文是刻意的：本仓的耦合几乎都发生在
//   「面向文案的行」上（线一线四都是），纯 ASCII 的通用正则不含信息、只会刷屏。
// ★ 通道 A（原）：跨文件**逐字相同**的中文正则 —— 只能抓「同一份口径抄两遍」的重复实现族；
//   通道 B（本轮新增）：骨架归一后判子串包含 —— 能抓「A 打印、B 写死正则解析」的真耦合。
function censusSharedRegexes(files, claimed) {
    const map = new Map();
    for (const c of files) {
        // ★ 第 170 轮：换安全扫描器（与通道 B 同一套地基）—— 剔注释 + 跳字符串后的真正则，
        //   否则注释正文里那句「行形如 … 声明 610 条 · 命中 0 …」会被当成又一个"跨文件同文解析器"。
        for (const rx of scanRegexLiterals(c.src)) {
            const body = rx.body;
            if (body.length < MIN_SHARED_LEN) continue;
            if (!/[一-鿿]/.test(body)) continue;
            if (claimed.has(body)) continue;
            if (!map.has(body)) map.set(body, new Set());
            map.get(body).add(c.file);
        }
    }
    const rows = [];
    for (const [body, set] of map) {
        if (set.size >= 2) rows.push({ body, files: Array.from(set).sort() });
    }
    rows.sort((a, b) => (b.files.length - a.files.length) || (b.body.length - a.body.length));
    return rows;
}

// ---------- 段五：旧地基残留普查（第 175 轮新增，只点名、不收口） ----------
// ★ 由头（第 174 轮备忘的原话，本轮把它从"人话"变成机制）：
//   守门内部曾长期住着两套正则地基 —— 第 170 轮给通道 A/B 换了 scanRegexLiterals，
//   第 174 轮补上段一B 的 pickRrParsers，却**仍漏了线一的 pickParsers 与线二的 pickFacets**。
//   ⇒ "换地基必须全仓搜一遍还有谁在用旧的那套，只换一半等于把病留半边"。
//   那一轮是靠人翻出来的。本段每轮自动打两件事：
//     ① 还有几处解析侧仍挂在旧粗扫 RE_LITERAL 上（含守门自己 —— 残留最爱住在自己身上）；
//     ② 旧粗扫比新地基多扫出几条候选（多出来的**全是自产的假候选**，真候选两边都有）。
// ★ 只点名、不收口（沿用第 152 / 173 轮的取舍）：把某处解析侧换到新地基 ＝ 动那一线的候选识别
//   口径，须拍板。本段只负责让「还剩几处、多扫出几条」每轮自动打出来，别再靠人翻。
const RE_STALE_FOUNDATION = /new\s+RegExp\(\s*RE_LITERAL\.source/;
// 点名打印上限（只截断打印，不截断内部判定与牙）
const MAX_STALE_PRINT = 10;
// 假候选明细打印上限：实测每扫一遍全仓旧地基就自产 500 多条，逐条打印是纯噪音
const MAX_GAP_PRINT = 3;
// 豁免表：这 2 处是**刻意**留着旧粗扫的，不是"换地基漏了一半"，不进残留数。
//   ① literalBody（段二 线二用）：它不扫源码 —— 输入已经是**一条**正则字面量，
//      只负责把首尾斜杠去掉还原成 body ⇒ 根本不存在"两撇斜杠之间切出假正则"的路径。
//   ② foundationGap（本段自己）：它拿旧粗扫当**对照组**，专用来数"旧地基比新地基多扫出几条"。
//      把它换成新地基 ⇒ 本段把自己的尺子折了，第 ② 栏这条证据从此消失。
//   ★ 豁免表要在册、不许改个数吞（沿用第 173 轮第三份强制开关白名单的口径）：
//     冒出第 3 处只能走拍板进表，不许直接把上限抬一格。牙 Z15/Z16 双向钉住这两条。
const STALE_ALLOW = new Set([
    'tests/output-label-coupling-guard.mjs@literalBody',
    'tests/output-label-coupling-guard.mjs@foundationGap'
]);
const MAX_STALE_ALLOW = 2;
const RE_FN_DECL = /^(?:export\s+)?function\s+([A-Za-z_$][\w$]*)/;

// ★ 把字符串 / 模板字面量的内容抹成等长空格（不删换行 ⇒ 行号不变，可以直接报行号）。
//   不抹会怎样：守门自己身上就有一处 —— 段四牙 Z12 的素材字符串里写着
//   'const re = new RegExp(RE_LITERAL.source, "g");'，被本段整条扫出来当"残留点"。
//   ⇒ 那是本段**自己自产的候选**，第 169/170 轮那款病（扫描器造出一个解析侧）换个壳又来了。
//   取舍沿用本线一贯方向：**宁可漏报，绝不自产**。模板字面量整段抹掉 ⇒ 里面 ${} 插值里
//   万一真有一处旧地基，本段会漏 —— 但漏报是"没看见"，自产是"看见了个不存在的东西"，
//   后者会直接把人引到假红上。
function blankStrings(src) {
    const s = String(src);
    const out = s.split('');
    const n = s.length;
    let i = 0;
    while (i < n) {
        const ch = s[i];
        if (ch === '/' && s[i + 1] === '/') {
            while (i < n && s[i] !== '\n') { out[i] = ' '; i++; }
            continue;
        }
        if (ch === '/' && s[i + 1] === '*') {
            while (i < n && !(s[i] === '*' && s[i + 1] === '/')) { out[i] = ' '; i++; }
            if (i < n) { out[i] = ' '; i++; }
            if (i < n) { out[i] = ' '; i++; }
            continue;
        }
        if (ch === '"' || ch === "'" || ch === '`') {
            const q = ch;
            out[i] = ' ';
            i++;
            while (i < n) {
                if (s[i] === '\\') { out[i] = ' '; if (i + 1 < n) out[i + 1] = ' '; i += 2; continue; }
                if (s[i] === q) { out[i] = ' '; i++; break; }
                if (s[i] === '\n') {
                    if (q !== '`') break;
                    i++;
                    continue;
                }
                out[i] = ' ';
                i++;
            }
            continue;
        }
        i++;
    }
    return out.join('');
}
function findStaleSites(rawList) {
    const sites = [];
    for (const f of rawList) {
        const rawLines = String(f.raw).split('\n');
        const lines = blankStrings(String(f.raw)).split('\n');
        for (let i = 0; i < lines.length; i++) {
            if (!RE_STALE_FOUNDATION.test(lines[i])) continue;
            let owner = '';
            for (let j = i; j >= 0; j--) {
                const m = RE_FN_DECL.exec(lines[j]);
                if (m) { owner = m[1]; break; }
            }
            const key = f.file + '@' + owner;
            if (STALE_ALLOW.has(key)) continue;
            sites.push({ file: f.file, line: i + 1, owner, text: (rawLines[i] || '').trim() });
        }
    }
    return sites;
}
function foundationGap(src) {
    const s = String(src);
    const oldBodies = [];
    const re = new RegExp(RE_LITERAL.source, 'g');
    let m;
    while ((m = re.exec(s))) {
        const lit = m[0];
        if (lit.length <= 2) continue;
        oldBodies.push(lit.slice(1, lit.length - 1 - (m[1] || '').length));
    }
    const newSet = new Set(scanRegexLiterals(s).map(r => r.body));
    const extra = [];
    for (const b of oldBodies) {
        if (b.length && !newSet.has(b)) extra.push(b);
    }
    return { oldN: oldBodies.length, newN: newSet.size, extra };
}
function crossCheck(out, prod, consumers) {
    const f = [];
    const re = truthRegex(prod.label);
    const rows = [];
    for (const ln of String(out).split('\n')) {
        const m = ln.match(re);
        if (m) rows.push({ id: m[1], decl: +m[2], dup: +m[3], skip: +m[4], strict: +m[5], mismatch: +m[6] });
    }
    if (rows.length < MIN_ROWS) {
        f.push('按生产者列名「' + prod.label + '」只解析出 ' + rows.length + ' 行契约（下限 ' + MIN_ROWS
            + '）⇒ 生产者的行格式变了或本件真值解析器腐烂，不许据此下任何结论');
    }
    const sum = rows.reduce((n, r) => n + r.dup, 0);
    const sm = String(out).match(/检出重复应用\s+(\d+)\s+处/);
    if (sm) {
        const total = Number(sm[1]);
        if (sum !== total) {
            f.push('逐行求和（' + sum + '）与汇总行「检出重复应用 ' + total + ' 处」对不上'
                + ' ⇒ 有契约行没被解析到（解析漏行）或汇总口径变了，两边不许各说各话');
        }
    } else if (sum !== 0) {
        f.push('输出里没有汇总行「检出重复应用 N 处」，但逐行求和是 ' + sum
            + ' ⇒ 汇总行消失或改了文案，而 dup 仍有值，属对账断裂');
    }
    for (const c of consumers) {
        if (!pickParsers(c.src).length) continue;
        let n = 0;
        for (const rx of pickParsers(c.src)) {
            let re = null;
            try { re = new RegExp(rx.body, rx.flags); } catch { continue; }
            for (const ln of String(out).split('\n')) if (re.test(ln)) n++;
        }
        if (n === 0) {
            f.push(c.file + ' 在真实输出上解析出 0 行 ⇒ 静默归零（本件存在的全部理由）');
        } else if (rows.length >= MIN_ROWS && n !== rows.length) {
            f.push(c.file + ' 解析到 ' + n + ' 行，生产者侧真值是 ' + rows.length
                + ' 行 ⇒ 该消费者漏行，其结论基于残缺集合');
        }
    }
    return { fails: f, rows, sum, total: sm ? Number(sm[1]) : null };
}
const PRO_OK = '        console.log(`${c.id.padEnd(12)} 声明 ${String(s.declared).padStart(4)} 条 · 重复应用 ${s.dup} · 歧义跳过 ${s.ambiguous} · 严格比对 ${String(s.checked).padStart(4)} 条 / 偏差 ${s.mismatch}`);';
const CON_OK = "        const mc = line.match(/^([A-Z][A-Z_0-9]*)\\s+声明\\s+\\d+\\s+条\\s+·\\s+重复应用\\s+(\\d+)/);";
const CON_FULL = "        const m = line.match(/^([A-Z][A-Z_0-9]*)\\s+声明\\s+(\\d+)\\s+条\\s+·\\s+重复应用\\s+(\\d+)\\s+·\\s+歧义跳过\\s+(\\d+)\\s+·\\s+严格比对\\s+(\\d+)\\s+条\\s*\\/\\s*偏差\\s+(\\d+)/);";
const PICK_A = 'function pickKeyLine(out) {\n'
    + '    const lines = out.split(/\\r?\\n/).map(s => s.trim()).filter(Boolean);\n'
    + '    const hit = lines.filter(l =>\n'
    + '        /RESULT|MATCH|通过|失败|Error/i.test(l));\n'
    + '    return (hit[hit.length - 1] || lines[lines.length - 1] || \'\').slice(0, 100);\n'
    + '}';
const PICK_B = PICK_A.replace('s => s.trim()', '(s) => s.trim()'); // 形参写法不同但口径相同（须不报）
const SHARED = '/结果：(\\d+)\\/(\\d+) 通过，耗时 [\\d.]+s/';
const RR_PRO = 'console.log(`=== 规则回放自检：${cases} 场 / ${rules.length} 条规则 ===`);';
const RR_CON = "const totalM = out.match(/规则回放自检：(\\d+)\\s*场/);";
const RR_CON2 = "const m2 = out.match(/规则回放自检：\\s*(\\d+)\\s*场\\s*\\/\\s*(\\d+)\\s*条规则/);";
const SKEL_PRO = 'console.log(`第 ${n} 轮体检收官：${x} 项红 / ${y} 项绿`);';
const SKEL_CON = "const m = out.match(/第\\s+(\\d+)\\s+轮体检收官：(\\d+)\\s+项红/);";
function teeth() {
    const res = [];
    const t = (id, ok, desc) => res.push({ id, ok, desc });
    const std = [{ file: 'M.mjs', src: CON_OK }, { file: 'G.mjs', src: CON_FULL }];
    t('牙零', verifyCoupling(PRO_OK, std).fails.length === 0,
        '正常态（生产者与消费者同为「重复应用」）必须零报，不得把判据写成恒红');
    const proA = PRO_OK.replace('条 · 重复应用 ${s.dup}', '条 · 命中 ${s.dup}');
    t('牙A', verifyCoupling(proA, std).fails.some(x => x.indexOf('匹配不上') >= 0),
        '生产者改列名、消费者没跟 ⇒ 须报「静默解析出 0 行」');
    const conB = [{ file: 'X.mjs', src: CON_OK.replace('重复应用', '命中') }];
    t('牙B', verifyCoupling(PRO_OK, conB).fails.some(x => x.indexOf('匹配不上') >= 0),
        '消费者正则改列名、生产者没变 ⇒ 同样须报失配');
    const conC = [{ file: 'X.mjs', src: 'const m = line.match(/^([A-Z][A-Z_0-9]*)\\s+声明\\s+(\\d+)\\s+条\\s+·.*$/);' }];
    t('牙C', verifyCoupling(PRO_OK, conC).fails.some(x => x.indexOf('过宽') >= 0),
        '正则过宽（换了列名也匹配）⇒ 须报，不许拿「能匹配上」当已同步');
    t('牙D', verifyCoupling('console.log("hello");', std).fails.some(x => x.indexOf('找不到') >= 0),
        '生产者模板行消失 ⇒ 须报无从对账（0 条不等于没问题）');
    const proE = '// 已统一改为「重复应用」列名\n'
        + PRO_OK.replace('条 · 重复应用 ${s.dup}', '条 · 命中 ${s.dup}');
    t('牙E', verifyCoupling(stripComments(proE), std).fails.some(x => x.indexOf('匹配不上') >= 0),
        '注释里声称已同步、真代码没改 ⇒ 剥注释后照样报（注释兑不了声称）');
    const conF = [{ file: 'X.mjs', src: CON_OK + "\nconst synthLine = 'LEECH_MAXHP  声明  185 条 · 命中 0 · 歧义跳过 0 · 严格比对  185 条 / 偏差 0';" }];
    t('牙F', verifyCoupling(PRO_OK, conF).fails.some(x => x.indexOf('合成契约行样本') >= 0),
        '消费者自带的合成样本行列名过期 ⇒ 须报（它自己的自检会假绿/假红）');
    t('牙G', verifyCoupling(PRO_OK, []).fails.some(x => x.indexOf('消费者只剩') >= 0),
        '消费者少于下限 ⇒ 须报（少一个不是省事，是那件的结论没人兜）');
    const proH = extractProducer(PRO_OK);
    const outH = 'CLAW_HIT  声明  1029 条 · 重复应用 8 · 歧义跳过 6 · 严格比对  178 条 / 偏差 8\n'
        + '\n✗ 检出重复应用 99 处\n';
    t('牙H', crossCheck(outH, proH, std).fails.some(x => x.indexOf('对不上') >= 0),
        '汇总数与逐行求和不符 ⇒ 段三须报（解析漏行 ≠ 真没有）');
    const outI = 'CLAW_HIT  声明  1029 条 · 重复应用 8 · 歧义跳过 6 · 严格比对  178 条 / 偏差 8\n'
        + '\n✗ 检出重复应用 8 处\n';
    t('牙I', crossCheck(outI, proH, [{ file: 'X.mjs', src: CON_OK.replace('重复应用', '命中') }])
        .fails.some(x => x.indexOf('静默归零') >= 0),
        '消费者在真实输出上解析出 0 行 ⇒ 段三须报静默归零');
    const pickStd = [{ file: 'run-all.mjs', src: PICK_A }, { file: 'orphan-selftest-sweep.mjs', src: PICK_B }];
    t('牙J', verifyPickKeyLine(pickStd).fails.length === 0,
        '线二 正常态（两份实现口径相同，仅形参写法不同）须零报，不许把无害差异报成失配');
    const pickDiff = [{ file: 'run-all.mjs', src: PICK_A },
    { file: 'orphan-selftest-sweep.mjs', src: PICK_B.replace('|Error/i', '|Error|崩溃/i') }];
    t('牙K', verifyPickKeyLine(pickDiff).fails.some(x => x.indexOf('结论关键词正则') >= 0),
        '线二 一边给结论关键词表加词、另一边没跟 ⇒ 须报口径分叉（本轮新增的认领线）');
    const pickPick = [{ file: 'run-all.mjs', src: PICK_A },
    { file: 'orphan-selftest-sweep.mjs', src: PICK_B.replace('hit[hit.length - 1]', 'hit[0]') }];
    t('牙L', verifyPickKeyLine(pickPick).fails.some(x => x.indexOf('取行策略') >= 0),
        '线二 一边取最后一条、一边取第一条 ⇒ 须报');
    t('牙M', verifyPickKeyLine([{ file: 'run-all.mjs', src: PICK_A }]).fails.some(x => x.indexOf('只剩') >= 0),
        '线二 实现只剩一份 ⇒ 须报（比对面消失，不许「合并了就省事」）');
    t('牙N', verifyPickKeyLine([{ file: 'x.mjs', src: 'console.log(1);' }]).fails.some(x => x.indexOf('找不到任何') >= 0),
        '线二 一份实现都找不到 ⇒ 须报（0 份不等于不用管）');
    const pickClaim = '// 口径已与 run-all 的 pickKeyLine 保持一致\n' + PICK_B.replace('|Error/i', '|Error|崩溃/i');
    t('牙O', verifyPickKeyLine([{ file: 'run-all.mjs', src: PICK_A },
    { file: 'orphan-selftest-sweep.mjs', src: pickClaim }]).fails.some(x => x.indexOf('结论关键词正则') >= 0),
        '线二 注释声称已同步、真代码没改 ⇒ 剥注释后照样报');
    const CRASH_A = 'const CRASH_RE = /对照器异常|^\\s*Error:|throw |台词池缺失|击杀台词池缺失/;\n'
        + "const synthCrash = '对照器异常： Error: 台词池缺失: 小昭·姊';\n"
        + 'if (CRASH_RE.test(synthCrash)) console.log(1);';
    const crashStd = [{ file: 'binding.mjs', src: CRASH_A }, { file: 'guard.mjs', src: CRASH_A }];
    t('牙T', verifyFamily(crashStd, FAM_CRASH).fails.length === 0,
        '线三 正常态（两份 CRASH_RE 与 synthCrash 逐字相同）须零报');
    const crashDiff = [{ file: 'binding.mjs', src: CRASH_A },
    { file: 'guard.mjs', src: CRASH_A.replace('|throw ', '|throw |超时') }];
    t('牙U', verifyFamily(crashDiff, FAM_CRASH).fails.some(x => x.indexOf('CRASH_RE') >= 0),
        '线三 一边给崩溃关键词加词、另一边没跟 ⇒ 须报（同一份输出会一边判红一边判绿）');
    const crashSynth = [{ file: 'binding.mjs', src: CRASH_A },
    { file: 'guard.mjs', src: CRASH_A.replace('对照器异常： Error: 台词池缺失: 小昭·姊', '一切正常，没有异常') }];
    const fs2 = verifyFamily(crashSynth, FAM_CRASH).fails;
    t('牙V', fs2.some(x => x.indexOf('空转的假绿') >= 0) && fs2.some(x => x.indexOf('synthCrash 合成样本') >= 0),
        '线三 合成样本不被自己的 CRASH_RE 匹配 ⇒ 须报空转假绿，同时报两边样本不一致');
    t('牙W', verifyFamily([{ file: 'binding.mjs', src: CRASH_A }], FAM_CRASH).fails.some(x => x.indexOf('只剩') >= 0),
        '线三 实现只剩一份 ⇒ 须报（比对面消失）');
    t('牙X', verifyFamily([{ file: 'x.mjs', src: 'console.log(1);' }], FAM_CRASH).fails.some(x => x.indexOf('找不到任何') >= 0),
        '线三 一份实现都找不到 ⇒ 须报（0 份不等于不用管）');
    const none = new Set();
    t('牙P', censusSharedRegexes([{ file: 'a.mjs', src: 'const r = ' + SHARED + ';' },
    { file: 'b.mjs', src: 'const r = ' + SHARED + ';' }], none).length === 1,
        '段零 两个文件含同一条中文正则 ⇒ 须扫出 1 条待认领耦合');
    t('牙Q', censusSharedRegexes([{ file: 'a.mjs', src: 'const r = ' + SHARED + ';' }], none).length === 0,
        '段零 只有一个文件含该正则 ⇒ 不算跨文件耦合，须 0 条（不许拿单文件凑数）');
    t('牙R', censusSharedRegexes([{ file: 'a.mjs', src: 'const r = ' + SHARED + ';' },
    { file: 'b.mjs', src: 'const r = ' + SHARED + ';' }], new Set([literalBody(SHARED)])).length === 0,
        '段零 已在认领表内的正则 ⇒ 不重复点名（认领过的不刷屏）');
    t('牙S', censusSharedRegexes([{ file: 'a.mjs', src: 'const r = /^\\s*$/g;' },
    { file: 'b.mjs', src: 'const r = /^\\s*$/g;' }], none).length === 0,
        '段零 短且不含中文的通用正则 ⇒ 不算耦合（防刷屏、防以偏概全）');
    const rrStd = [{ file: 'coverage-report.mjs', src: RR_CON }];
    t('牙Y1', verifyRulesReplayCoupling(RR_PRO, rrStd).fails.length === 0,
        '线四 正常态（标签一致）须零报，不得把判据写成恒红');
    const rrProBad = RR_PRO.replace('规则回放自检：', '规则回放核查：');
    t('牙Y2', verifyRulesReplayCoupling(rrProBad, rrStd).fails.some(x => x.indexOf('静默取 0') >= 0),
        '线四 生产者改标签、消费者没跟 ⇒ 须报 total 静默取 0（⚠ 标记全被短路）');
    t('牙Y3', verifyRulesReplayCoupling(RR_PRO, [{ file: 'x.mjs', src: "out.match(/(\\d+)\\s*场/);" }])
        .fails.some(x => x.indexOf('过宽') >= 0),
        '线四 消费者正则过宽（换成别的标签也匹配）⇒ 须报，不许拿「匹配得上」当同步');
    t('牙Y4', verifyRulesReplayCoupling('console.log("done");', rrStd)
        .fails.some(x => x.indexOf('找不到') >= 0),
        '线四 生产者汇总行消失 ⇒ 须报无从对账（不许「没找到 = 没事」）');
    t('牙Y5', verifyRulesReplayCoupling(RR_PRO, []).fails.some(x => x.indexOf('消费者只剩') >= 0),
        '线四 消费者归零 ⇒ 须报（该场次口径从此没人兜）');
    t('牙Z1', censusSkeletonCouplings([{ file: 'p.mjs', src: SKEL_PRO },
    { file: 'q.mjs', src: SKEL_CON }], none).length === 1,
        '通道B 打印侧带插值、解析侧带元字符（两边天然不同形）⇒ 须扫出 1 条（上一版口径扫不出）');
    t('牙Z2', censusSkeletonCouplings([{ file: 'p.mjs', src: SKEL_PRO }], none).length === 0,
        '通道B 只有一个文件 ⇒ 0 条（不许拿单文件凑数）');
    const rrSkelClaimed = new Set([skeletonOf('第\\s+(\\d+)\\s+轮体检收官：(\\d+)\\s+项红')]);
    t('牙Z3', censusSkeletonCouplings([{ file: 'p.mjs', src: SKEL_PRO },
    { file: 'q.mjs', src: SKEL_CON }], rrSkelClaimed).length === 0,
        '通道B 已认领的骨架 ⇒ 不重复点名（认领过的不刷屏）');
    t('牙Z4', censusSkeletonCouplings([{ file: 'p.mjs', src: 'console.log(`ok ${x}`);' },
    { file: 'q.mjs', src: 'out.match(/ok\\s+(\\d+)/);' }], none).length === 0,
        '通道B 骨架不含中文 ⇒ 不算耦合（防刷屏）');
    const NOISE_PRINT = '// 缺口由 content/002-hex-enhance.json 解析失败 这条点名\n'
        + 'problems.push(`⓪ content/002-hex-enhance.json 解析失败: ${e.message}`);\n';
    t('牙Z5', censusSkeletonCouplings([{ file: 'p.mjs', src: NOISE_PRINT },
    { file: 'q.mjs', src: NOISE_PRINT }], none).length === 0,
        '通道B 注释正文/字符串里的路径斜杠 ⇒ 不得自产解析侧（第 169 轮那条假候补就是这么来的）');
    const MIX_PRO = 'console.log(`=== 规则回放自检：${cases} 场 / ${rules.length} 条规则 ===`);';
    const MIX_CON = '// 参考 content/002-hex-enhance.json 读取 这条口径\n'
        + '/* 多行块注释：content/002-hex-enhance.json 读取 也要被剔干净 */\n'
        + "reasons.push('content/002-hex-enhance.json 读取/解析失败: ' + e.message);\n"
        + 'const totalM = out.match(/规则回放自检：(\\d+)\\s*场/);';
    const mixRows = censusSkeletonCouplings([{ file: 'p.mjs', src: MIX_PRO },
    { file: 'q.mjs', src: MIX_CON }], none);
    t('牙Z6', mixRows.length === 1 && mixRows[0].parse.indexOf('201hex') < 0
        && mixRows[0].parse.indexOf('规则回放自检') >= 0,
        '通道B 噪声与真正则混排 ⇒ 只报真那条 1 条，且不被路径斜杠掺进去（地基不许连真的也扫不出）');
    const A_NOISE = '// 第 162 轮：小昭.hexEnhance 已迁到 content/002-hex-enhance.json，启动链一并 loadHexEnhanceData';
    t('牙Z7', censusSharedRegexes([{ file: 'p.mjs', src: A_NOISE },
    { file: 'q.mjs', src: A_NOISE }], new Set()).length === 0,
        '通道A 两文件注释里同一句 ⇒ 不得算跨文件同文正则（剥注释后再扫，注释不是解析器）');
    const SLASH_PROSE = 'warn.push(`但变异表/规则/引擎指纹均匹配 —— 仅判定逻辑改动`);';
    t('牙Z8', pickRrParsers(SLASH_PROSE).length === 0,
        '线四 模板字符串里带斜杠的中文文案 ⇒ 不得自产解析侧（第 173 轮那条假红就是这么来的）');
    const RR_TRUE_CON = 'const totalM = out.match(/规则回放自检：(\\d+)\\s*场/);';
    const z9 = pickRrParsers(RR_TRUE_CON);
    t('牙Z9', z9.length === 1 && z9[0].body.indexOf('规则回放自检') >= 0,
        '线四 真正的消费者正则（在字符串外）⇒ 换地基后仍须扫得出（不许连真也一起看不见）');
    const L1_STR_PROSE = 'const CON_OK = "        const mc = line.match(/^([A-Z][A-Z_0-9]*)\\\\s+声明'
        + '\\\\s+\\\\d+\\\\s+条\\\\s+·\\\\s+重复应用\\\\s+(\\\\d+)/);";';
    t('牙Z10', pickParsers(L1_STR_PROSE).length === 0,
        '线一 字符串字面量里的合成样本源码 ⇒ 不得自产解析侧（本轮抓到的三条假候选就是这么来的）');
    const L1_TRUE_CON = 'const m = line.match(/^([A-Z][A-Z_0-9]*)\\s+声明\\s+(\\d+)\\s+条\\s+·\\s+重复应用\\s+(\\d+)/);';
    const z11 = pickParsers(L1_TRUE_CON);
    t('牙Z11', z11.length === 1 && z11[0].body.indexOf('声明') >= 0,
        '线一 真正的消费者正则（在字符串外）⇒ 换地基后仍须扫得出（不许连真也一起看不见）');
    const staleRows = findStaleSites([{
        file: 't.mjs',
        raw: 'function zz() {\n    const re = new RegExp(RE_LITERAL.source, "g");\n}\n'
    }]);
    t('牙Z12', staleRows.length === 1 && staleRows[0].line === 2,
        '段五 源码里有一处 new RegExp(RE_LITERAL.source) ⇒ 须点名 1 处且报对行号（缺 ⇒ 残留普查失灵）');
    const GAP_SRC = "const p = 'content/002-hex-enhance.json 读取/解析失败';\n"
        + 'const q = out.match(/ok\\s+(\\d+)/);\n';
    const gap = foundationGap(GAP_SRC);
    t('牙Z13', gap.extra.length >= 1 && gap.newN === 1,
        '段五 噪声多、真正则 1 条 ⇒ 须报旧地基多扫出 ≥1 条、新地基仍扫得出那 1 条真候选');
    t('牙Z14', foundationGap('const q = out.match(/ok\\s+(\\d+)/);').extra.length === 0,
        '段五 纯代码无字符串噪声 ⇒ 差异 0 条（不许把旧地基的账算到新地基头上、也不许恒红）');
    const ALLOW_FN = 'function literalBody() {\n    const re = new RegExp(RE_LITERAL.source, "g");\n}\n';
    t('牙Z15', findStaleSites([{ file: 'tests/output-label-coupling-guard.mjs', raw: ALLOW_FN }]).length === 0,
        '段五 豁免表在册的刻意对照组 ⇒ 不计数（缺 ⇒ 每轮刷屏，真残留被自己的对照组淹掉）');
    const FAKE_FN = ALLOW_FN.replace('literalBody', 'zzFake');
    t('牙Z16', findStaleSites([{ file: 'tests/output-label-coupling-guard.mjs', raw: FAKE_FN }]).length === 1,
        '段五 豁免表在册之外的同款写法 ⇒ 仍须点名（不许把豁免表当万能、改个数就能吞）');
    return res;
}
function main() {
    const fails = [];
    const all = [];
    for (const f of fs.readdirSync(here)) {
        if (!f.endsWith('.mjs')) continue;
        const rel = 'tests/' + f;
        if (rel === SELF) continue;
        all.push({ file: rel, src: stripCommentLines(fs.readFileSync(path.join(here, f), 'utf8')) });
    }
    console.log('--- 段一 线一：输出标签耦合对账（生产者列名 vs 全部消费者正则）---');
    const consumers = all.filter(c => c.file !== F_PRODUCER);
    let proSrc = '';
    if (!fs.existsSync(path.join(root, F_PRODUCER))) {
        fails.push('段一 缺 ' + F_PRODUCER + ' —— 生产者不存在，耦合无从对账');
    } else {
        proSrc = stripCommentLines(fs.readFileSync(path.join(root, F_PRODUCER), 'utf8'));
    }
    const v = verifyCoupling(proSrc, consumers);
    if (v.prod) {
        console.log('  生产者列名        「' + v.prod.label + '」（' + F_PRODUCER + ' 契约汇总行）');
        console.log('  扫到消费者正则     ' + v.nParsers + ' 条 / ' + (v.files || []).length + ' 个文件：'
            + (v.files || []).join('、'));
        console.log('  真样本行          ' + v.sample);
        console.log('  反向样本行        ' + v.wrong);
    }
    for (const x of v.fails) fails.push('段一 ' + x);
    console.log('--- 段一B 线四：规则回放自检行的「场次」标签 ⇄ 覆盖率报告解析正则 ---');
    let rrSrc = '';
    const rrConsumers = all.filter(c => c.file !== F_RR_PRODUCER);
    if (!fs.existsSync(path.join(root, F_RR_PRODUCER))) {
        fails.push('段一B 缺 ' + F_RR_PRODUCER + ' —— 线四生产者不存在，耦合无从对账');
    } else {
        rrSrc = stripCommentLines(fs.readFileSync(path.join(root, F_RR_PRODUCER), 'utf8'));
    }
    const rv = verifyRulesReplayCoupling(rrSrc, rrConsumers);
    if (rv.prod) {
        console.log('  生产者模板        ' + rv.prod.line.trim());
        console.log('  样本行            ' + rv.sample);
        console.log('  反向样本行        ' + rv.wrong);
        console.log('  消费者            ' + rv.files.length + ' 个（下限 ' + MIN_RR_CONSUMERS + '）：'
            + rv.files.join('、'));
    }
    for (const x of rv.fails) fails.push('段一B ' + x);
    console.log('--- 段二 重复实现族：同一份口径在 tests/ 里落了两遍，逐字比对 ---');
    const famRes = [];
    for (const fam of FAMILIES) {
        const pv = verifyFamily(all, fam);
        famRes.push({ fam, pv });
        console.log('  【' + fam.id + '】实现 ' + (pv.impls ? pv.impls.length : 0) + ' 份（下限 ' + fam.min + '）'
            + (pv.impls && pv.impls.length ? '：' + pv.impls.map(x => x.file).join('、') : ''));
        if (pv.base) {
            for (const k of Object.keys(pv.base.facets)) {
                const val = String(pv.base.facets[k]);
                console.log('     ' + (fam.labels[k] || k) + ' ' + val.slice(0, 110));
            }
        }
        for (const x of pv.fails) fails.push('段二 ' + x);
    }
    const claimed = new Set();
    const claimedSkel = new Set();
    for (const c of consumers) for (const rx of pickParsers(c.src)) claimed.add(rx.body);
    for (const fr of famRes) {
        if (!fr.pv.base) continue;
        const b = literalBody(fr.pv.base.facets.kw);
        if (b) claimed.add(b);
    }
    for (const rx of rv.usedParsers) claimed.add(rx.body);
    for (const sk of rv.usedSkeletons) claimedSkel.add(sk);
    for (const c of consumers) for (const rx of pickParsers(c.src)) {
        const sk = skeletonOf(rx.body);
        if (sk.length >= MIN_SKEL_LEN && hasHan(sk)) claimedSkel.add(sk);
    }
    for (const fr of famRes) {
        if (!fr.pv.base) continue;
        const b = literalBody(fr.pv.base.facets.kw);
        if (!b) continue;
        const sk = skeletonOf(b);
        if (sk.length >= MIN_SKEL_LEN && hasHan(sk)) claimedSkel.add(sk);
    }
    console.log('--- 段零 未认领耦合普查（通道A 逐字同文正则 / 通道B 骨架子串包含）---');
    if (all.length < MIN_TESTS_FILES) {
        fails.push('段零 tests/ 只读到 ' + all.length + ' 个 .mjs（规模闸门 ' + MIN_TESTS_FILES + '）'
            + ' ⇒ 普查面不完整，扫出的「没有耦合」不可采信');
    }
    const cenA = censusSharedRegexes(all, claimed);
    console.log('  [通道A] 跨文件逐字同文中文正则：待认领 ' + cenA.length + ' 条'
        + (cenA.length ? '，打印前 ' + Math.min(cenA.length, MAX_CENSUS_PRINT) + ' 条：' : ''));
    for (const r of cenA.slice(0, MAX_CENSUS_PRINT)) {
        console.log('     · ' + r.files.length + ' 文件 ' + r.files.join('、') + '  ⇒  ' + r.body.slice(0, 90));
    }
    const cenB = censusSkeletonCouplings(all, claimedSkel);
    console.log('  [通道B] 打印骨架 ⊇ 解析骨架（长度≥' + MIN_SKEL_LEN + '）：待认领 ' + cenB.length + ' 条'
        + (cenB.length ? '，打印前 ' + Math.min(cenB.length, MAX_CENSUS_PRINT) + ' 条：' : ''));
    for (const r of cenB.slice(0, MAX_CENSUS_PRINT)) {
        console.log('     · ' + r.printFiles.join('、') + ' 打印 → ' + r.parseFiles.join('、') + ' 解析');
        console.log('         解析骨架 ' + r.parse);
        console.log('         打印骨架 ' + r.print);
    }
    const cen = cenA.length + cenB.length;
    if (cen === 0) {
        console.log('  当前无未认领候选（通道A 已认领 ' + claimed.size + ' 条 / 通道B 已认领 '
            + claimedSkel.size + ' 条，全部对上了）'
            + ' ★ 这不是空转：扫描器还能不能咬，由段四牙 P~S + 牙 Z 用合成样本单独证明');
    } else {
        console.log('  ★ 观察项：这一栏是「机器列出来、人去认领」的候选，不是红；'
            + ' 下一条耦合线不必等人想起来。');
    }
    console.log('  （认领表：通道A ' + claimed.size + ' 条 = 线一消费者正则 + 线二结论关键词正则 + 四场次正则；'
        + ' 通道B ' + claimedSkel.size + ' 条骨架）');
    console.log('--- 段五 旧地基残留普查（只点名、不收口）---');
    const rawList = [];
    for (const f of fs.readdirSync(here)) {
        if (!f.endsWith('.mjs')) continue;
        rawList.push({ file: 'tests/' + f, raw: fs.readFileSync(path.join(here, f), 'utf8') });
    }
    if (rawList.length < MIN_TESTS_FILES) {
        fails.push('段五 tests/ 只读到 ' + rawList.length + ' 个 .mjs（规模闸门 ' + MIN_TESTS_FILES + '）'
            + ' ⇒ 残留普查面不完整，扫出的「没有残留」不可采信');
    }
    const staleSites = findStaleSites(rawList);
    console.log('  仍在用 RE_LITERAL 旧粗扫的解析侧  ' + staleSites.length + ' 处'
        + (staleSites.length ? '：' : ' ⇒ 全仓已统一到 scanRegexLiterals')
        + '（豁免在册 ' + STALE_ALLOW.size + '/' + MAX_STALE_ALLOW + ' 处：literalBody 还原器 / foundationGap 对照组，'
        + '第 3 处只能走拍板进表）');
    for (const s of staleSites.slice(0, MAX_STALE_PRINT)) {
        console.log('     · ' + s.file + ' L' + s.line + '  ' + s.text.slice(0, 96));
    }
    if (STALE_ALLOW.size > MAX_STALE_ALLOW) {
        fails.push('段五 豁免表 ' + STALE_ALLOW.size + ' 条 > 上限 ' + MAX_STALE_ALLOW
            + ' ⇒ 有人直接抬了上限把新残留吞掉，不许；第 3 处须走拍板进表');
    }
    let oldN = 0;
    let newN = 0;
    const extras = [];
    for (const f of rawList) {
        const g = foundationGap(stripCommentLines(f.raw));
        oldN += g.oldN;
        newN += g.newN;
        for (const b of g.extra) extras.push({ file: f.file, body: b });
    }
    console.log('  旧粗扫 vs scanRegexLiterals 全仓候选数：旧 ' + oldN + ' 条 / 新 ' + newN
        + ' 条 ⇒ 旧地基多扫出 ' + extras.length + ' 条（全是自产假候选，打印前 '
        + Math.min(extras.length, MAX_GAP_PRINT) + ' 条）');
    for (const e of extras.slice(0, MAX_GAP_PRINT)) {
        console.log('     · ' + e.file + '  ' + e.body.slice(0, 72));
    }
    console.log('  ★ 这 ' + extras.length + ' 条不是"旧地基少扫了"，是它每扫一遍全仓就造出 '
        + extras.length + ' 个不存在的正则 —— 换地基前，本仓的解析侧就是在这堆噪声里挑候选。');
    if (staleSites.length) {
        console.log('  ★ 只点名不收口：换地基须全仓，只换一半等于把病留半边（第 174 轮备忘）。'
            + ' 把某处解析侧换到新地基＝动那一线的候选识别口径，须拍板。');
    }
    console.log('--- 段三 真跑账本对照并对账 ---');
    if (!v.prod) {
        fails.push('段三 生产者列名未取到 ⇒ 真跑对账跳过（不静默放行，已在段一报出）');
    } else {
        const r = spawnSync(process.execPath, [F_PRODUCER], {
            cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024
        });
        const prodExit = (typeof r.status === 'number') ? r.status : -1;
        const prodStdout = r.stdout || '';
        const prodErr = (r.stderr || '').trim();
        const crashMark = /对照器异常|未在 core\/\d+ 注册|未在 core\/[a-z0-9\-]+ 注册|Cannot find module|SyntaxError|TypeError|ReferenceError|ERR_MODULE_NOT_FOUND/i.test(prodErr);
        const noOutput = prodStdout.trim() === '';
        if (noOutput || crashMark) {
            const head = prodErr ? ' / stderr 首行「' + prodErr.split('\n')[0].slice(0, 120) + '」' : '';
            console.log('  ⚠ 生产者 exit=' + prodExit + ' / stdout ' + prodStdout.length + ' 字节' + head);
            fails.push('段三 生产者无有效产出：exit=' + prodExit + '，stdout ' + prodStdout.length + ' 字节' + head
                + ' ⇒ 这是生产者挂了/被跳过，不是列名失配；此时「解析 0 行」不得作为改正则的依据');
        }
        const out = prodStdout + '\n' + (r.stderr || '');
        const cc = crossCheck(out, v.prod, consumers);
        console.log('  解析契约行        ' + cc.rows.length + ' 条（下限 ' + MIN_ROWS + '）');
        console.log('  逐行 dup 求和     ' + cc.sum);
        console.log('  汇总行            ' + (cc.total === null ? '(无)' : '检出重复应用 ' + cc.total + ' 处'));
        for (const x of cc.fails) fails.push('段三 ' + x);
        if (!cc.fails.length) {
            console.log('  ★ 逐行求和与汇总行一致 ⇒ 上下游解析的是同一批行，无静默漏行');
        }
    }
    console.log('--- 段四 自证（牙）---');
    const ts = teeth();
    for (const r of ts) {
        console.log('  ' + (r.ok ? '✅' : '❌') + ' ' + r.id + ' ' + r.desc);
        if (!r.ok) fails.push('自证 ' + r.id + ' 未咬住：' + r.desc);
    }
    const tsc = truthSelfCheck();
    if (!tsc || tsc.ok === false) fails.push('公共件 static-truth-slice 自证未通过');
    console.log('--- 结论 ---');
    if (fails.length === 0) {
        console.log('  RESULT: PASS —— 四条已认领耦合线两边同步（线一列名 / 线二结论行口径'
            + ' / 线三崩溃判定 / 线四场次标签），真跑对账一致，未认领候选 ' + cen + ' 条已点名，'
            + '自证 ' + ts.length + ' 条全咬住');
    } else {
        console.log('  RESULT: FAIL —— ' + fails.length + ' 条：');
        for (const f of fails) console.log('     · ' + f);
        console.log('  ★ 定性：改一行「给人看的文案」会让写死正则的消费者**静默解析出 0 行** ——'
            + ' 不是报错、不是变红，是悄悄变成没看见。本件把这个耦合钉成机械契约。');
    }
    if (fails.length) process.exitCode = 1;
}
main();
