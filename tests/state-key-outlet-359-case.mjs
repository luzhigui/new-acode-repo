#!/usr/bin/env node
// tests/state-key-outlet-359-case.mjs | V1.1.0 | 2026-12-13 夜间第 359 轮 · 2026-12-17 第205轮取样面收窄（反证只看无出口名单行）
// 咬什么：359 轮只加一个读数 —— **无出口状态键**（coverage-ledger V1.6.0 §3e）。
//   由头是 358 §7 下轮优先②：「表面命中 9 项逐项量判据到底在哪个文件」。
//   量的第一步先纠口径：358 在 module 里找「断言行」，可 module 是引擎 —— 逐节点扫过 25 个读过 value 字段的 module，
//   测试语句一条都没有。那个读数说的是「本模块内没人直接断言」，不是「没有断言」。
//   本仓的断言链只有两条（规则按 fact 记账 / stat-decl 按契约核），两条的入口都是「状态 → fact」。
//   于是 359 换成一个可复算的问法：这个带数值载荷的 state 键，有没有人把它结算成 fact？
//
// 为什么必须固定输入：读数吃「树现状」（多一行 recordHpAudit 就翻数）。固定输入把「判据行为」与「树现状」切开；
//   真树那一路只证明「判据真接上了」。
//
// 牙（每条都能独立变红）：
//   K359a 写了带数值载荷的 state 键、无记账、无 stateKey、规则没点名 ⇒ 进桶
//   K359b 同一写法，但同模块有以词干为 group 的 recordHpAudit ⇒ 不进桶 ★反向
//   K359c 键名只在**注释**里被规则点名 ⇒ 仍进桶 ★反向（注释替判据签字是 356 刚清掉的病）
//   K359d `state._acted = true` 这类布尔标记 ⇒ 不进桶 ★反向（第一版就是这样印出 26 项 206 键的）
//   K359e 键名在 content 里有 stateKey 声明 ⇒ 不进桶（dotTick 范式也是出口）
//   K359f 带数值载荷但键名一字不差地出现在记账 group 里 ⇒ 不进桶（整键匹配也要能中）
//   K359g 真树端到端：口径 17/24/1 逐字未动、无出口 5 项且名单固定、进报告、不进 --enforce
//     （第360轮 main 实测 5 项，夜间树原为 4 项；名单随树重录，判据「数值载荷 + 无记账 + 无 stateKey + 规则未点名」不变）
//   K359h 落地证据：两处版本一致且 ≥ V1.6.0、新读数真接进报告、文件里留了 359 说明
//

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/state-key-outlet-359-case.mjs V1.1.0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
warnIfDirty(_wtg, { label: 'state-key-outlet-359-case', maxShow: 6 }); // 主线约定：只警告不 exit（本仓无 exitDirtyByGuard，跨线依赖不搬）

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 判据复刻（与 coverage-ledger.mjs §3e 一字对应） ----------
const stripComments = (src) => {
    let out = '';
    let i = 0;
    let st = 0;
    let quote = null;
    while (i < src.length) {
        const c = src[i];
        const n = src[i + 1];
        if (st === 0) {
            if (quote) {
                out += c;
                if (c === '\\') { out += n === undefined ? '' : n; i += 2; continue; }
                if (c === quote) quote = null;
                i += 1; continue;
            }
            if (c === '"' || c === "'" || c === '`') { quote = c; out += c; i += 1; continue; }
            if (c === '/' && n === '/') { st = 1; i += 2; continue; }
            if (c === '/' && n === '*') { st = 2; i += 2; continue; }
            out += c; i += 1; continue;
        }
        if (st === 1) { if (c === '\n') { st = 0; out += c; } i += 1; continue; }
        if (c === '*' && n === '/') { st = 0; i += 2; continue; }
        i += 1;
    }
    return out;
};
const VALUE_FIELDS = ['dotPercents', 'duration', 'ratio', 'bonus', 'bonusRatio', 'value', 'stacks', 'maxStacks', 'perStack', 'percent', 'threshold'];
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const STATE_KEY_DECL_RE = (k) => new RegExp(`stateKey\\s*:\\s*'${escapeIdent(k)}'`);

// 带数值载荷的状态写入：key -> 行内出现的值字段
const payloadWritesOf = (code) => {
    const out = new Map();
    for (const ln of code.split('\n')) {
        const m2 = ln.match(/\bstate\.(_[A-Za-z][A-Za-z0-9_]*)\s*=(?!=)([^;]*)/);
        if (!m2) continue;
        const fields = VALUE_FIELDS.filter((f) => new RegExp(`\\b${f}\\b`).test(m2[2]));
        if (!fields.length) continue;
        out.set(m2[1], fields);
    }
    return out;
};
// judges: { ruleCode: string, declCode: string }
const outletOrphans = (code, judges) => {
    const writes = payloadWritesOf(code);
    const auditGroups = [...code.matchAll(/recordHpAudit\([^,]+,\s*'([^']+)'/g)].map((m2) => m2[1]);
    const stemOf = (k) => k.replace(/^_+/, '');
    const out = [];
    for (const [k, f] of writes) {
        const stem = stemOf(k);
        const hasAudit = auditGroups.some((g) => g.toLowerCase().includes(stem.toLowerCase()));
        const namedInJudges = (judges.ruleCode || '').includes(k) || (judges.declCode || '').includes(k);
        if (hasAudit || namedInJudges || STATE_KEY_DECL_RE(k).test(code)) continue;
        out.push({ k, f });
    }
    return out;
};

// ---------- K359a / K359b / K359d / K359e / K359f ----------
{
    const plain = 'target.state._hanDu = { remaining: 3, dotPercents: [0.04] };\n';
    check('K359a 带数值载荷的 state 键 + 无记账 + 无 stateKey + 规则没点名 ⇒ 进桶',
        outletOrphans(plain, {}).length === 1 && outletOrphans(plain, {})[0].k === '_hanDu',
        JSON.stringify(outletOrphans(plain, {})));

    const withAudit = plain + "recordHpAudit(target, 'hanDuDot', -dot, '寒毒');\n";
    check('K359b 同写法但同模块有以词干（hanDu）为 group 的 recordHpAudit ⇒ 不进桶 ★反向',
        outletOrphans(withAudit, {}).length === 0, JSON.stringify(outletOrphans(withAudit, {})));

    check('K359d state._acted = true 这类布尔标记 ⇒ 不进桶 ★反向（第一版印出 26 项 206 键全是这种）',
        outletOrphans('target.state._acted = true;\ntarget.state._fsmPhase = 2;\n', {}).length === 0);

    check('K359e content 有 stateKey 声明 ⇒ 不进桶（dotTick 范式也是出口）',
        outletOrphans(plain + "const m = { stateKey: '_hanDu', factKey: 'HAN_DU' };\n", {}).length === 0);

    const exactAudit = plain + "recordHpAudit(target, '_hanDu', -dot, '寒毒');\n";
    check('K359f 整键一字不差地做成记账 group ⇒ 不进桶（整键也要能中，不能只靠词干）',
        outletOrphans(exactAudit, {}).length === 0);
}

// ---------- K359c：注释点名不算出口 ★反向 ----------
{
    const src = '// 规则 159 里提过 _jinMai 的抑疗打折\n' + 'target.state._jinMai = { rounds: 2, ratio: 0.5 };\n';
    const code = stripComments(src);
    const judgesFromComments = { ruleCode: '// 提过 _jinMai\nconst x = 1;\n' };
    const judgesFromCode = { ruleCode: "const r = target.state?._jinMai;\n" };
    check('K359c 键名只在**注释**里被点名 ⇒ 仍进桶 ★反向（注释替判据签字是 356 清掉的病）',
        outletOrphans(code, judgesFromComments).length === 0
        && outletOrphans(code, { ruleCode: stripComments(judgesFromComments.ruleCode) }).length === 1,
        JSON.stringify({ keptAfterStrip: outletOrphans(code, { ruleCode: stripComments(judgesFromComments.ruleCode) }).length }));
    check('K359c 键名出现在规则**代码**里 ⇒ 不进桶（真点名就是真出口旁证）',
        outletOrphans(code, judgesFromCode).length === 0);
}

// ---------- K359g：真树端到端 ----------
let realOut = '';
{
    const run = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs')], { encoding: 'utf8', cwd: ROOT });
    realOut = (run.stdout || '') + (run.stderr || '');
    check('K359g 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    check('K359g 口径逐字未动（只加读数的反证）：full 17 / partial 24 / none 1',
        /口径：full 17 \/ partial 24 \/ none 1（共 42 项）/.test(realOut),
        (realOut.match(/口径：full.*/) || ['(无)'])[0].slice(0, 60));
    const m2 = realOut.match(/无出口状态键（第 359 轮新增[^\n]*：(\d+) 项/);
    // 主线融合（第360轮）：真树快照按 main 现状重录——夜间树的 4 项名单与其 module 现状绑定；
    //   main 树实测 5 项：宋青书 _baiGuHanDu / 鹿杖客·鹤笔翁 _xuanmingPoison / 杨逍 _jinMai / 彭莹玉 _crossdressRounds。
    //   名单是「树现状」观测值；判据（数值载荷 + 无记账 + 无 stateKey + 规则未点名）一字未动。
    check('K359g 真树无出口状态键 5 项（名单按所在树重录：宋青书 _baiGuHanDu / 玄冥二老 _xuanmingPoison / 杨逍 _jinMai / 彭莹玉 _crossdressRounds）',
        m2 && Number(m2[1]) === 5
        && /宋青书\([^)]*_baiGuHanDu/.test(realOut) && /鹿杖客\([^)]*_xuanmingPoison/.test(realOut)
        && /鹤笔翁\([^)]*_xuanmingPoison/.test(realOut) && /杨逍\([^)]*_jinMai/.test(realOut)
        && /彭莹玉[^)]*_crossdressRounds/.test(realOut),
        (realOut.match(/无出口状态键.*/) || ['(无)'])[0].slice(0, 120));
    // 第205轮：原断言扫整个 realOut，361 新增「写读角色」行里的 _acted[ 会误伤；改为只看无出口状态键那一行（判据口径不变）。
    const outletLine = (realOut.match(/无出口状态键（第 359 轮新增.*/) || [''])[0];
    check('K359g 收窄后的反证：布尔标记不进桶（真树无出口名单里 _acted/_isDead 这类一条都不在）',
        !/_acted\[/.test(outletLine) && !/_isDead\[/.test(outletLine));
    const enf = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs'), '--enforce'], { encoding: 'utf8', cwd: ROOT });
    check('K359g 新读数不进 --enforce 判定（既有缺口使 enforce 仍退 1，但与本桶无关：本桶不参与 exit 条件）',
        enf.status === 1 && /判定：不服从/.test(enf.stdout || ''));
}

// ---------- K359h：落地证据 ----------
{
    const cl = read('tests/coverage-ledger.mjs');
    const key = (m2) => (Array.isArray(m2) && m2.length ? Number(m2[1]) * 1e6 + Number(m2[2]) * 1e3 + Number(m2[3]) : -1);
    const hdr = cl.match(/^\/\/ tests\/coverage-ledger\.mjs — 体检覆盖总账 V(\d+)\.(\d+)\.(\d+)/m);
    const out = cl.match(/=== 体检覆盖总账 V(\d+)\.(\d+)\.(\d+) ===/);
    check('K359h 两处版本一致且不低于 V1.6.0（改判据必须抬版本）',
        hdr && out && key(hdr) === key(out) && key(hdr) >= 1006000, `hdr=${hdr ? hdr[0] : '?'} out=${out ? out[0] : '?'}`);
    check('K359h 新读数真接进报告（不是算了不印）', /line\(`  无出口状态键/.test(cl));
    check('K359h 新读数不进 --enforce 判定（观察桶不判红）',
        !/if \(ENFORCE && \([^)]*deadStateKeys/.test(cl));
    check('K359h 文件里留了第 359 轮说明（含口径纠错那一段）',
        cl.includes('第 359 轮') && cl.includes('358 的「表面命中」在 module 里找'));
}

// ---------- 输出 ----------
console.log('==== 无出口状态键自证（第 359 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 无出口状态键自证 ' + oks.length + '/' + total + '，'
        + fails.length + ' 条不成立：判据被写松 / 写反 / 或渗进 --enforce 判红');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 无出口状态键自证 ' + oks.length + '/' + total
        + '（闸门 5 · 注释反向 2 · 真树 5 · 落地 4）');
}
