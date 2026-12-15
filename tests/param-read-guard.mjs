// tests/param-read-guard.mjs V1.6.0 | 预估 ~16800 bytes
// V1.6.0 | 2026-12-15（看板 #185）：补「params 作为实参传进 helper」的抽取路径——
//   按实参位置精确映射 helper 形参，收集形参在 helper 体内读的 .field，把 ENGINE_READ_MANUAL
//   的 spiderFly.hpThresholds / qianKunDerived.defToReduce 两键机器化（真实形态是传参，
//   不是立项假设的 requireField(x,"字段") 字面调用——全仓 requireField 零调用）。
//   MANUAL 字段在 missing-field 侧同等豁免：机器终于扫到也不反手报「表遗漏」，
//   现有 14 项漂移集合逐字不变、判定口径/阈值/退码/表一字未动。自证 6→9 条。
// V1.5.0 | 2026-12-14（第153轮 / 看板 #184）：补 `--selftest` 抽取器夹具 + 挂进 run-all OBSERVES。
//   起因：本脚本自第 146 轮起就被记「红了却不在跑批清单里，红了多久无人知晓」，一直靠人手动敲。
//   夹具 6 条（A 赋值新写法 / B 链式老写法 / C 裸调用 / D 包装函数定义行 / E 注释 / F 字符串），
//   A~C 必须扫到、D~F 必须扫不到。挂观察项不改 CHECKS 分母（改分母属既有结论口径，须拍板）。
// V1.4.0 | 2026-12-14：补扫 requireSkillParams( 读参形态。modules/305 的 requireSkillParams(name,key)
//   是 getSkillParams 的强制存在版薄包装（缺键即抛），全仓 69 个调用点 vs getSkillParams 23 个 ⇒
//   旧版只认 getSkillParams，近四分之三的真实读参看不见，33 个技能键被误判「表陈旧」。本版把它当
//   同一种读形态（实参同为 (角色名,技能键)，键取第 2 个实参），后端作用域取字段逻辑完全复用。
//   判据方向未变、阈值未改；只补漏扫，不新增放宽。
// 附：第 152 轮取证的根因——不是表过时，是扫描器瞎。
// 2026-09-29 立；V1.1.0 增「孤儿登记」一侧：skills.params「引擎真读字段」漂移守卫 —— 静态扫全仓
//   getSkillParams( 调用点，提取每个技能键被读的字段，与 tools/8025-param-lab-glossary.js 的
//   ENGINE_READ / ENGINE_READ_DYNAMIC / ENGINE_READ_NONE / ENGINE_READ_ORPHAN 双向比对。表一旦过时
//   （引擎新增/删除某种读取）本检查立刻报红并打印差异。
//   孤儿登记（ENGINE_READ_ORPHAN）= 源码里确实存在读取点、但所在函数全仓无调用点（孤儿/死代码），
//   实际不生效。登记在案不算漂移；**反向也管住** —— 源码里那个读取点消失了（例如孤儿函数被删）
//   就报「孤儿登记已失效，请从 ENGINE_READ_ORPHAN 里删掉」，避免登记表自己腐烂。
//
// 为什么要有它：glossary 那张 ENGINE_READ 表是**手写的源码快照**，引擎侧以后改读取不会自动同步；
//   最危险的漂移是「某字段真被读了，表里却仍标成仅文案」——会误导人跳过有效旋钮。本守卫把「表 == 源码」
//   变成机器可校验的事实；表只此一份（直接 import，不复制），没有第二个腐化点。
//
// 扫描范围：只扫 core/、modules/、render/ 三个引擎目录 —— getSkillParams 的**计算侧**读取都在这里
//   （见 glossary 表头「读取点」清单）。刻意排除：
//     · tools/  —— 工具侧读取（如 tools/8010-hex-dashboard.js 做展示）算不到引擎头上；
//     · tests/  —— 体检自用（如 health-rules/141 读 tenRoundFortify.round 做判据）同理；
//     · ui/ player/ fx/ infra/ —— 现无读取点，且属表现/基础设施层，不承担战斗数值。
//
// 提取策略（务实、不求 100% JS 语义分析）：
//   1) 先把注释与字符串/模板内容掩成空格（保留长度与换行），得到「结构性视图」，在其上做括号配对、
//      取字段、找变量 —— 避免字符串里的花括号/字段名造成误判；
//   2) 调用形态三选一：
//      a. 直接链式 getSkillParams(...).prop / ?.prop   → 记该 prop；
//      b. 赋值 const NAME = getSkillParams(...)         → 在该**最内层花括号块**（= const 的作用域）内，
//         找 NAME 后续被访问的字段名（同一文件里 else 分支/另一个函数里的同名 const 互不干扰）；
//      c. 裸调用（存在性校验，如 if (!getSkillParams(...))）→ 记「未读」。
//   3) NAME[动态键]（如 s[hexKey]）→ 记「整包动态读」，归 ENGINE_READ_DYNAMIC 一边，不逐字段比对、不误报。
//
// 双向比对（两类都算失败）：
//   ① 表里登记被读、源码里没扫到 → 「表陈旧（多了）」；
//   ② 源码里扫到被读、表里没登记 → 「表遗漏（少了）」。
//   子字段规则：表登记父路径时其任意子字段算已登记（表值 = 顶层字段名即可满足引擎现状）。
//
// 运行：node tests/param-read-guard.mjs        → 一致退出码 0；发现漂移退出码 1
export const VER = 'tests/param-read-guard.mjs V1.6.0';

import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { ENGINE_READ, ENGINE_READ_DYNAMIC, ENGINE_READ_NONE, ENGINE_READ_ORPHAN, ENGINE_READ_MANUAL } from '../tools/8025-param-lab-glossary.js';
import { auditAnchorSites, selfCheck as truthSelfCheck } from './_lib/static-truth-slice.mjs';

const ROOTS = ['../core/', '../modules/', '../render/'];

// 报「命中」用的锚点：与 extractFromFile 抽取所用同一处形态
// V1.4.0：requireSkillParams( 是 getSkillParams 的强制存在版薄包装（modules/305:112），实参同形，
//   算同一种读形态。70 个调用点里 69 个走它，旧锚点看不见。
const CALL_ANCHOR = [
    { id: 'getSkillParams(', re: /(?<![\w$.])getSkillParams\s*\(/g },
    { id: 'requireSkillParams(', re: /(?<![\w$.])requireSkillParams\s*\(/g }
];

// ---- 文本视图：注释 + 字符串/模板内容 → 空格（保留长度与换行），并记录字符串字面量值 ----
function maskLiterals(code) {
    const chars = code.split('');
    const literals = [];
    const n = code.length;
    let i = 0;
    const blank = (k) => { if (code[k] !== '\n') chars[k] = ' '; };
    while (i < n) {
        const c = code[i], d = code[i + 1];
        if (c === '/' && d === '/') { while (i < n && code[i] !== '\n') { blank(i); i++; } continue; }
        if (c === '/' && d === '*') {
            blank(i); blank(i + 1); i += 2;
            while (i < n && !(code[i] === '*' && code[i + 1] === '/')) { blank(i); i++; }
            if (i < n) { blank(i); blank(i + 1); i += 2; }
            continue;
        }
        if (c === '"' || c === "'") {
            const q = c, start = i;
            blank(i); i++;
            let value = '';
            while (i < n) {
                const ch = code[i];
                if (ch === '\\') { blank(i); i++; if (i < n) { blank(i); i++; } continue; }
                if (ch === q) { blank(i); i++; break; }
                value += ch; blank(i); i++;
            }
            literals.push({ start, end: i, value });
            continue;
        }
        // 模板字符串：静态文本掩掉，但 ${...} 里的**是代码**（很多字段读取就写在插值里，
        //   如 `${counter.dmgRatio}`）；整段掩掉会把真实读取漏掉 —— 必须保留插值内容。
        if (c === '`') {
            const start = i;
            blank(i); i++;
            let value = '';
            while (i < n) {
                const ch = code[i];
                if (ch === '\\') { blank(i); i++; if (i < n) { blank(i); i++; } continue; }
                if (ch === '`') { blank(i); i++; break; }
                if (ch === '$' && code[i + 1] === '{') {
                    blank(i); blank(i + 1); i += 2;
                    let depth = 1;
                    while (i < n && depth > 0) {
                        const cc = code[i];
                        if (cc === '{') depth++;
                        else if (cc === '}') { depth--; if (depth === 0) { blank(i); i++; break; } }
                        i++;
                    }
                    continue;
                }
                value += ch; blank(i); i++;
            }
            literals.push({ start, end: i, value });
            continue;
        }
        i++;
    }
    return { masked: chars.join(''), literals };
}

// 从 idx 起读取一次属性访问 `.prop` / `?.prop`（允许中间空白）；无则返回 null
function propAt(s, idx) {
    let j = idx;
    while (j < s.length && /\s/.test(s[j])) j++;
    if (s[j] === '?' && s[j + 1] === '.') j += 2;
    else if (s[j] === '.') j += 1;
    else return null;
    const m = /^[A-Za-z_$][\w$]*/.exec(s.slice(j));
    if (!m) return null;
    return { prop: m[0], next: j + m[0].length };
}

// 最内层花括号块 [start,end)（= const 的文本作用域）
// 注意：相对深度降到 **-1** 才是「包住 idx 的那层」的闭合括号；降到 0 只是 idx 之后的
//   某个独立代码块（如 push({...}) 的对象字面量）闭合。起初写成 ==0，导致作用域被提前截断，
//   同一函数后半段的字段读取（modules/27 的 s.defToHeal/defToAtk）扫不到 —— 是真漏，不是保守。
function enclosingBlock(s, idx) {
    let depth = 0, start = -1;
    for (let i = idx - 1; i >= 0; i--) {
        if (s[i] === '}') depth++;
        else if (s[i] === '{') { if (depth === 0) { start = i; break; } depth--; }
    }
    depth = 0;
    let end = s.length;
    for (let i = idx; i < s.length; i++) {
        if (s[i] === '{') depth++;
        else if (s[i] === '}') { depth--; if (depth < 0) { end = i; break; } }
    }
    return { start, end };
}

// callStart 紧邻左侧是否 `const/let/var NAME =`，是则返回 NAME
function assignNameBefore(s, callStart) {
    let j = callStart - 1;
    while (j >= 0 && /\s/.test(s[j])) j--;
    if (s[j] !== '=' || s[j - 1] === '=' || s[j - 1] === '!' || s[j - 1] === '<' || s[j - 1] === '>') return null;
    j--;
    while (j >= 0 && /\s/.test(s[j])) j--;
    const end = j + 1;
    while (j >= 0 && /[\w$]/.test(s[j])) j--;
    const name = s.slice(j + 1, end);
    if (!/^[A-Za-z_$][\w$]*$/.test(name)) return null;
    let k = j;
    while (k >= 0 && /\s/.test(s[k])) k--;
    const kwEnd = k + 1;
    while (k >= 0 && /[a-z]/.test(s[k])) k--;
    const kw = s.slice(k + 1, kwEnd);
    return /^(const|let|var)$/.test(kw) ? name : null;
}

// 解析调用实参：返回 [{start,end}]（顶层逗号切分）；括号已配平
function parseArgs(s, openParen) {
    const args = [];
    let depth = 1, i = openParen + 1, segStart = i;
    while (i < s.length) {
        const c = s[i];
        if (c === '(' || c === '[' || c === '{') depth++;
        else if (c === ')' || c === ']' || c === '}') { depth--; if (depth === 0) { args.push({ start: segStart, end: i }); return { args, close: i }; } }
        else if (c === ',' && depth === 1) { args.push({ start: segStart, end: i }); segStart = i + 1; }
        i++;
    }
    return { args, close: -1 };
}

// V1.6.0（看板 #185）：params 对象作为实参传进 helper 的抽取路径。
//   真实形态：const fp = requireSkillParams("小昭","spiderFly"); ... decideSpiderTier(..., fp);
//   而字段在 helper 体内读 fp.hpThresholds —— 旧抽取器只在 const 的同一花括号块内找 fp.field，
//   跨函数就读不到，只能靠 ENGINE_READ_MANUAL 人工补 2 键（新机制同款写法会静默漏）。
//   本路径：对绑定到技能键的形参变量，按实参位置精确映射到 helper 形参，再收集该形参在函数体内
//   读到的 .field 归到技能键。限同文件、限具名 function 定义；不做跨文件/对象方法/闭包捕获
//   （当前主代码无这些形态，遇到即静默不收，避免误归；若日后出现须补抽取并加自证）。

// 找本文件内形如 helper(..., ARG, ...) 的调用：ARG 是绑定到技能键的变量名。
// 返回 [{ helper, formals }]：formals 是「ARG 所在的实参位置对应的形参名」（精确位置，不取全形参）。
function helperTargetsOfVar(masked, varName) {
    const out = [];
    const callRe = new RegExp('(?<![\\w$.])([A-Za-z_$][\\w$]*)\\s*\\(', 'g');
    let m;
    while ((m = callRe.exec(masked)) !== null) {
        const helper = m[1];
        if (helper === 'if' || helper === 'for' || helper === 'while' || helper === 'switch' || helper === 'catch') continue;
        const openParen = m.index + m[0].length - 1;
        const { args } = parseArgs(masked, openParen);
        // 形参列表（按位置，跳过默认值）
        const defRe = new RegExp('(?<![\\w$.])function\\s+' + helper + '\\s*\\(([^)]*)\\)', 'g');
        const dm = defRe.exec(masked);
        if (!dm) continue;                       // 非本文件具名 function 定义 ⇒ 跳过
        const formals = dm[1].split(',').map(x => x.trim())
            .map(x => x.replace(/=.*$/, '').trim());
        for (let i = 0; i < args.length && i < formals.length; i++) {
            const seg = masked.slice(args[i].start, args[i].end).trim();
            if (seg !== varName) continue;
            if (!/^[A-Za-z_$][\w$]*$/.test(formals[i])) continue;
            out.push({ helper, formal: formals[i] });
        }
    }
    return out;
}

// 在 helper 函数体内找「指定形参名」被读的 .field（掩码后代码，剥注释/字符串）。
function fieldReadOfFormal(masked, helper, formal) {
    const defRe = new RegExp('(?<![\\w$.])function\\s+' + helper + '\\s*\\(([^)]*)\\)', 'g');
    const dm = defRe.exec(masked);
    if (!dm) return new Set();
    let i = dm.index + dm[0].length;
    while (i < masked.length && /\s/.test(masked[i])) i++;
    if (masked[i] !== '{') return new Set();
    let depth = 0, end = -1;
    for (let j = i; j < masked.length; j++) {
        if (masked[j] === '{') depth++;
        else if (masked[j] === '}') { depth--; if (depth === 0) { end = j; break; } }
    }
    if (end < 0) return new Set();
    const body = masked.slice(i + 1, end);
    const out = new Set();
    const useRe = new RegExp('(?<![\\w$.])' + formal + '(?![\\w$])', 'g');
    let u;
    while ((u = useRe.exec(body)) !== null) {
        let j = u.index + formal.length;
        const pv = propAt(body, j);
        if (pv) out.add(pv.prop);
    }
    return out;
}

function extractFromFile(rel, code, acc) {
    const { masked, literals } = maskLiterals(code);
    const callRe = /(?<![\w$.])(?:getSkillParams|requireSkillParams)\s*\(/g;
    let m;
    while ((m = callRe.exec(masked)) !== null) {
        const callStart = m.index;
        const openParen = callStart + m[0].length - 1;
        const { args, close } = parseArgs(masked, openParen);
        if (close < 0) continue;
        // 只认 (字符串, 字符串) 两参形态；其余（含 core/01 的定义行、变量参数）跳过
        const strs = args.map(a => {
            const seg = masked.slice(a.start, a.end).trim();
            if (seg !== '') return null;
            const hit = literals.find(l => l.start >= a.start && l.end <= a.end);
            return hit ? hit.value : null;
        });
        if (args.length !== 2 || strs.some(v => v === null)) continue;
        const key = strs[1];
        const callEnd = close + 1;
        const entry = acc.get(key) || { fields: new Set(), dynamic: false, noneOnly: false, sites: [] };
        entry.sites.push(rel);
        // 形态 a：直接链式
        const chain = propAt(masked, callEnd);
        if (chain) {
            entry.fields.add(chain.prop);
        } else {
            // 形态 b：赋值变量
            const name = assignNameBefore(masked, callStart);
            if (name) {
                const { end } = enclosingBlock(masked, callStart);
                const block = masked.slice(callEnd, end);
                const useRe = new RegExp('(?<![\\w$.])' + name + '(?![\\w$])', 'g');
                let u;
                while ((u = useRe.exec(block)) !== null) {
                    const abs = callEnd + u.index + name.length;
                    let j = abs; while (j < masked.length && /\s/.test(masked[j])) j++;
                    if (masked[j] === '[') { entry.dynamic = true; continue; }
                    const p = propAt(masked, abs);
                    if (p) entry.fields.add(p.prop);
                }
                // V1.6.0 #185：本文件内以 name 为实参传给 helper 的「对应形参」字段读取
                //   按实参位置精确映射形参，避免同一变量出现在多个实参位时误收别的形参字段
                for (const tgt of helperTargetsOfVar(masked, name)) {
                    for (const f of fieldReadOfFormal(masked, tgt.helper, tgt.formal)) entry.fields.add(f);
                }
            } else {
                // 形态 c：裸调用 = 仅存在性校验
                entry.noneOnly = true;
            }
        }
        acc.set(key, entry);
    }
}

async function collectFiles(dirUrl) {
    const out = [];
    let entries;
    try { entries = await readdir(dirUrl, { withFileTypes: true }); } catch (e) { return out; }
    for (const e of entries) {
        const child = new URL(e.name + (e.isDirectory() ? '/' : ''), dirUrl);
        if (e.isDirectory()) out.push(...await collectFiles(child));
        else if (e.name.endsWith('.js')) out.push(child);
    }
    return out;
}

// ---- 第二侧：技能说明数字 == 引擎真值（复用 156 规则的同一实现，不另写判据）----
async function checkDescTruthDrift() {
    // Node 的 fetch 不支持 file://：垫一个读本地文件的 shim，再 loadGameData（health-rules/156 依赖它）
    const fs = await import('node:fs');
    globalThis.fetch = async (url) => {
        const p = fileURLToPath(new URL(url));
        return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
    };
    const { loadGameData, loadHexEnhanceData } = await import('../core/201-config-5v5-test.js');
    await loadGameData();
    // 第 162 轮：上游把小昭.hexEnhance 整段迁到 content/002-hex-enhance.json，启动链必须一并 loadHexEnhanceData（缺口由 tests/hex-boot-chain-guard.mjs 点名）
    await loadHexEnhanceData();
    const { checkDescTruth } = await import('./health-rules/9037-desc-truth-drift.js');
    return checkDescTruth();
}

// ---- --selftest：抽取器自证（离线夹具，不扫仓库、不依赖 tools/ 表） ----
//   正路径：三种真读形态必须扫到（新写法赋值、老写法链式、裸调用存在性校验）
//   负路径：包装函数定义行 / 注释里 / 字符串里 —— 必须扫不到（否则等于把假读当真读）
function selfTest() {
    const cases = [];
    const extract = (name, code) => { const acc = new Map(); extractFromFile(name, code, acc); return acc; };

    const a = extract('fixtureA.js',
        'const x = requireSkillParams("某人","某技");\nfunction f(){\n  return x.atk + x.def;\n}\n');
    const ea = a.get('某技');
    cases.push({ name: 'A 新写法赋值→取字段', ok: !!ea && ea.fields.has('atk') && ea.fields.has('def'), got: ea ? [...ea.fields] : [] });

    const b = extract('fixtureB.js', 'const r = getSkillParams("某人","老技").ratio;\n');
    const eb = b.get('老技');
    cases.push({ name: 'B 老写法链式', ok: !!eb && eb.fields.has('ratio'), got: eb ? [...eb.fields] : [] });

    const c = extract('fixtureC.js', 'if (!requireSkillParams("某人","检技")) return;\n');
    const ec = c.get('检技');
    cases.push({ name: 'C 裸调用=仅存在性校验', ok: !!ec && ec.noneOnly === true && ec.fields.size === 0, got: ec ? [...ec.fields] : [] });

    const d = extract('fixtureD.js', 'export function requireSkillParams(characterName, skillKey) {\n  return 1;\n}\n');
    cases.push({ name: 'D 包装函数定义行不认', ok: d.size === 0, got: [...d.keys()] });

    const e = extract('fixtureE.js', '// requireSkillParams("某人","注释技")\n/* getSkillParams("某人","块注技") */\n');
    cases.push({ name: 'E 注释里的不认', ok: e.size === 0, got: [...e.keys()] });

    const f = extract('fixtureF.js', 'const s = "requireSkillParams(\\"某人\\",\\"串技\\")";\n');
    cases.push({ name: 'F 字符串里的不认', ok: f.size === 0, got: [...f.keys()] });

    // V1.6.0 #185：params 作为实参传进 helper、helper 体内读形参字段
    const g = extract('fixtureG.js',
        'function tier(state, hpAfter, fp) {\ return hpAfter <= fp.hpThresholds[1] + fp.eggDef; }\n' +
        'function run() { const p = requireSkillParams("小昭","spiderFly"); return tier(state, 3, p); }\n');
    const eg = g.get('spiderFly');
    cases.push({ name: 'G 传参helper读形参字段(hpThresholds/eggDef)', ok: !!eg && eg.fields.has('hpThresholds') && eg.fields.has('eggDef'), got: eg ? [...eg.fields] : [] });

    const h = extract('fixtureH.js',
        'function calc(dmg, s) { return dmg / (s.defToReduce * 100); }\n' +
        'function go() { const q = requireSkillParams("小昭","qianKunDerived"); return calc(5, q); }\n');
    const eh = h.get('qianKunDerived');
    cases.push({ name: 'H 传参helper(defToReduce)真读', ok: !!eh && eh.fields.has('defToReduce'), got: eh ? [...eh.fields] : [] });

    // 负向：helper 读了别的形参字段，不归到技能键（避免把无关字段算进来）
    const i = extract('fixtureI.js',
        'function tier2(other, hpAfter, fp) { return other.foo + hpAfter.bar + fp.hpThresholds; }\n' +
        'function run2() { const p = requireSkillParams("小昭","spiderFly"); const q = getOther(); return tier2(q, 3, p); }\n');
    const ei = i.get('spiderFly');
    cases.push({ name: 'I 别的变量占other位→其foo/bar不误归，技能键p只认fp位hpThresholds', ok: !!ei && !ei.fields.has('foo') && !ei.fields.has('bar') && ei.fields.has('hpThresholds'), got: ei ? [...ei.fields] : [] });

    let bad = 0;
    console.log('=== param-read-guard 抽取器自证（离线夹具 9 条）===');
    for (const c of cases) {
        if (!c.ok) bad++;
        console.log(`  ${c.ok ? '✅' : '❌'} ${c.name}${c.ok ? '' : '  实得：' + JSON.stringify(c.got)}`);
    }
    if (bad === 0) {
        console.log(`✅ RESULT: PASS —— 抽取器自证 ${cases.length}/${cases.length}（7 正 2 负：A/B/C/G/H/I 抽取 + D/E/F 不认）`);
        process.exit(0);
    }
    console.log(`❌ RESULT: FAIL —— 抽取器自证 ${cases.length - bad}/${cases.length}，${bad} 条不成立`);
    process.exit(1);
}

async function main() {
    const acc = new Map();
    let fileCount = 0;
    const scanned = [];
    // V1.3.0：报「命中」不再用行注释野路子，改走公共件三视图中的 strip 视图（与抽取侧同源）
    let phantomLine = 0, phantomTail = 0, naiveCount = 0;
    for (const root of ROOTS) {
        const dirUrl = new URL(root, import.meta.url);
        for (const url of await collectFiles(dirUrl)) {
            const code = await readFile(url, 'utf8');
            const rel = fileURLToPath(url).split(/[\\/]new-acode-repo[\\/]/).pop();
            fileCount++;
            // 旧口径留作对照（只打印，不作结论）：与真值口径的差值就是"这套报告历史上掺了多少水"
            if (/(?:getSkillParams|requireSkillParams)\s*\(/.test(code.replace(/\/\/.*$/gm, ''))) naiveCount++;
            const a = auditAnchorSites({ src: code, anchors: CALL_ANCHOR });
            for (const row of a.rows) { phantomLine += row.phantomLine; phantomTail += row.phantomTail; }
            if (a.rows.reduce((n, r) => n + r.strip, 0) > 0) scanned.push(rel);
            extractFromFile(rel, code, acc);
        }
    }

    const orphanKeys = new Set(Object.keys(ENGINE_READ_ORPHAN));
    const tableKeys = new Set([...Object.keys(ENGINE_READ), ...ENGINE_READ_DYNAMIC, ...ENGINE_READ_NONE, ...orphanKeys]);
    const problems = [];

    // ① 表陈旧：登记了、源码没扫到（孤儿登记另有专门的「失效」判据）
    for (const k of tableKeys) {
        if (acc.has(k)) continue;
        if (orphanKeys.has(k)) problems.push({ kind: 'orphan-stale', key: k, fields: ENGINE_READ_ORPHAN[k] });
        else problems.push({ kind: 'stale-key', key: k });
    }

    // ② 已登记的键：字段双向比对
    for (const k of tableKeys) {
        if (!acc.has(k)) continue;
        const s = acc.get(k);
        if (ENGINE_READ_DYNAMIC.has(k)) continue;              // 动态整包：不逐字段
        if (ENGINE_READ_NONE.has(k)) {
            if (s.fields.size > 0) problems.push({ kind: 'should-be-engine', key: k, fields: [...s.fields] });
            continue;
        }
        // 孤儿登记：读取点还在 → 认账，不算漂移；登记的那几个字段在源码里找不到 → 报「登记失效」
        if (orphanKeys.has(k)) {
            const of = ENGINE_READ_ORPHAN[k];
            for (const t of of) {
                if (![...s.fields].some(f => f === t || f.startsWith(t + '.'))) problems.push({ kind: 'orphan-stale', key: k, field: t });
            }
            for (const f of s.fields) {
                if (!of.some(t => f === t || f.startsWith(t + '.'))) problems.push({ kind: 'missing-field', key: k, field: f });
            }
            continue;
        }
        const tf = ENGINE_READ[k] || [];
        // ENGINE_READ_MANUAL：引擎真读但扫描器看不见的字段（params 作参数传进 helper 的形态），
        //   已人工追调用链证实——比对时按「扫描结果 ∪ 人工补充」算，避免把真读误报成「表陈旧」。
        const manual = ENGINE_READ_MANUAL[k] || [];
        const eff = new Set([...s.fields, ...manual]);
        for (const t of tf) {
            if (![...eff].some(f => f === t || f.startsWith(t + '.'))) problems.push({ kind: 'stale-field', key: k, field: t });
        }
        // V1.6.0 #185：MANUAL 是人工追链证实的真读字段。机器一旦扫到同字段，
        //   不能反手报「表遗漏」——它本就在人工白名单里、语义上已认账；
        //   此处豁免只针对 MANUAL 登记过的字段，其余字段的 missing 判据一字未动。
        for (const f of s.fields) {
            if (manual.some(m => f === m || f.startsWith(m + '.'))) continue;
            if (!tf.some(t => f === t || f.startsWith(t + '.'))) problems.push({ kind: 'missing-field', key: k, field: f });
        }
    }

    // ③ 源码扫到、表里完全没有
    for (const [k, s] of acc) {
        if (tableKeys.has(k)) continue;
        if (s.fields.size > 0) problems.push({ kind: 'missing-key', key: k, fields: [...s.fields] });
        else if (s.dynamic) problems.push({ kind: 'dynamic-unregistered', key: k });
        else problems.push({ kind: 'none-unregistered', key: k });
    }

    console.log('=== skills.params 引擎真读字段 · 漂移守卫 ===');
    console.log(`扫描 core/ modules/ render/：${fileCount} 文件；命中 getSkillParams 的文件 ${scanned.length} 个（真值口径 strip 视图）；技能键 ${acc.size} 个`);
    console.log(`取样面口径审计（第 146 轮新增）：旧行注释野路口径同为 ${naiveCount} 个 —— 两套口径今日同数；` +
        `\n   只活在注释里的伪写法：整行注释 ${phantomLine} 处 / 行尾注释 ${phantomTail} 处` +
        `\n   ★ 这是运气不是担保：旧口径不认块注释、且会被字符串里的 // 截断整行 —— 哪天出现即说明报告与抽取脱节`);
    for (const bad of truthSelfCheck()) console.log('  ✗ 静态真值口径公共件自证：' + bad);
    console.log(`登记表：ENGINE_READ ${Object.keys(ENGINE_READ).length} 键 · DYNAMIC ${ENGINE_READ_DYNAMIC.size} 键 · NONE ${ENGINE_READ_NONE.size} 键 · 孤儿登记 ${orphanKeys.size} 项 · 人工补充 ${Object.keys(ENGINE_READ_MANUAL).length} 键`);

    const descProblems = await checkDescTruthDrift();

    if (problems.length === 0 && descProblems.length === 0) {
        console.log('\n✅ 表与源码双向一致（引擎读取无漂移）');
        console.log('✅ 技能说明数字与引擎真值一致（DESC_TRUTH 全部命中）');
        process.exit(0);
    }

    if (problems.length === 0) {
        console.log('\n✅ 表与源码双向一致（引擎读取无漂移）');
    } else {
        const label = {
            'stale-key': '表陈旧（源码已不读该技能键）',
            'stale-field': '表陈旧（源码已不读该字段）',
            'missing-field': '表遗漏（源码读了，表未登记）',
            'missing-key': '表遗漏（整键未登记）',
            'should-be-engine': '分类错误（表列为仅校验，源码实读字段）',
            'dynamic-unregistered': '表遗漏（源码整包动态读，未列入 DYNAMIC）',
            'none-unregistered': '表遗漏（源码仅存在性校验，未列入 NONE）',
            'orphan-stale': '孤儿登记已失效（源码已无该读取点，请从 ENGINE_READ_ORPHAN 删掉）'
        };
        console.log('\n发现漂移：');
        for (const p of problems) {
            const extra = p.field ? ` 字段「${p.field}」` : (p.fields ? ` 字段 ${p.fields.join('、')}` : '');
            console.log(`  ✗ [${label[p.kind]}] ${p.key}${extra}`);
        }
        console.log(`\n✗ 共 ${problems.length} 项漂移 —— ENGINE_READ 表已过时，请同步 tools/8025-param-lab-glossary.js`);
    }
    if (descProblems.length) {
        console.log('\n技能说明数字 vs 引擎真值 漂移：');
        for (const d of descProblems) console.log(`  ✗ ${d}`);
        console.log(`\n✗ 共 ${descProblems.length} 项 —— 请同步 content/001-game-data.json 与 core/201-config-5v5-test.js 的 DESC_TRUTH`);
    }
    process.exit(1);
}

if (process.argv.includes('--selftest')) selfTest();
else main().catch(e => { console.error('[param-read-guard] 异常：', e); process.exit(1); });