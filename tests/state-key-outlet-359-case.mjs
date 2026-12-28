#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { runLedger } from './lib/coverage-ledger-run.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
import { lexCleanCore } from './_lib/js-lex-core.js';
export const VER = 'tests/state-key-outlet-359-case.mjs V1.2.2';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
warnIfDirty(_wtg, { label: 'state-key-outlet-359-case', maxShow: 6 }); // 主线约定：只警告不 exit（本仓无 exitDirtyByGuard，跨线依赖不搬）
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));
const stripComments = lexCleanCore;
const VALUE_FIELDS = ['dotPercents', 'duration', 'ratio', 'bonus', 'bonusRatio', 'value', 'stacks', 'maxStacks', 'perStack', 'percent', 'threshold'];
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const STATE_KEY_DECL_RE = (k) => new RegExp(`stateKey\\s*:\\s*'${escapeIdent(k)}'`);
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
let realOut = '';
{
    const run = runLedger();
    realOut = (run.stdout || '') + (run.stderr || '');
    check('K359g 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    check('K359g 口径逐字未动（只加读数的反证）：full 17 / partial 24 / none 1',
        /口径：full 17 \/ partial 24 \/ none 1（共 42 项）/.test(realOut),
        (realOut.match(/口径：full.*/) || ['(无)'])[0].slice(0, 60));
    const m2 = realOut.match(/无出口状态键（第 359 轮新增[^\n]*：(\d+) 项/);
    check('K359g 真树无出口状态键 2 项（名单按所在树重录：鹿杖客/鹤笔翁 _xuanmingPoison）',
        m2 && Number(m2[1]) === 2
        && /鹿杖客\([^)]*_xuanmingPoison/.test(realOut)
        && /鹤笔翁\([^)]*_xuanmingPoison/.test(realOut),
        (realOut.match(/无出口状态键.*/) || ['(无)'])[0].slice(0, 120));
    const outletLine = (realOut.match(/无出口状态键（第 359 轮新增.*/) || [''])[0];
    check('K359g 收窄后的反证：布尔标记不进桶（真树无出口名单里 _acted/_isDead 这类一条都不在）',
        !/_acted\[/.test(outletLine) && !/_isDead\[/.test(outletLine));
    const enf = runLedger({ enforce: true });
    check('K359g 新读数不进 --enforce 判定（既有缺口使 enforce 仍退 1，但与本桶无关：本桶不参与 exit 条件）',
        enf.status === 1 && /判定：不服从/.test(enf.stdout || ''));
}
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




