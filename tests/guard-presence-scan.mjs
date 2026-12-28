#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { VER as TRUTH_VER, selfCheck as truthSelfCheck, stripCommentsMapped } from './_lib/static-truth-slice.mjs';
const VER = 'tests/guard-presence-scan.mjs V1.0.0';
const here = path.dirname(fileURLToPath(import.meta.url));
export const TARGET_FILE = 'commit-claim-audit.mjs';
export const GUARD_INVARIANTS = [
    {
        id: 'define', re: /export\s+function\s+guardCheck\s*\(/,
        why: 'guardCheck 的定义不见了 ⇒ 守门人被连根拔掉，两通道查都没人查'
    },
    {
        id: 'channels', re: /export\s+const\s+GUARD_CHANNELS\s*=/,
        why: 'GUARD_CHANNELS 不见了 ⇒ 通道名单没了，校验无从枚举'
    },
    {
        id: 'reg-indep', re: /guard\s*\.\s*indep\s*=/,
        why: '通道 indep（独立复算，置于扫描之前）的登记语句被摘掉 ⇒ 链条断在源头'
    },
    {
        id: 'reg-bucket', re: /guard\s*\.\s*bucket\s*=/,
        why: '通道 bucket（桶内命中，置于扫描之后）的登记语句被摘掉 ⇒ 链条断在末端'
    },
    {
        id: 'called', re: /guardCheck\s*\(\s*guard\s*\)/,
        why: 'guardCheck 定义了却没被调用 ⇒ 守门人没上岗，登记了也没人验'
    },
    {
        id: 'counted', re: /guardFails\s*\.\s*length/,
        why: 'guardFails 没有计进退码 ⇒ 第 154 轮牙C2 已实证：摘掉计入后打印仍在、退码仍是 0，守门人退化成「看得见但不拦」'
    },
    {
        id: 'printed', re: /独立复算=/,
        why: '结论行不再打印守门状态 ⇒ 连肉眼也看不见了'
    }
];
export const CHANNELS_REQUIRED = ['indep', 'bucket'];
export function channelsOf(code) {
    const m = code.match(/export\s+const\s+GUARD_CHANNELS\s*=\s*\[([^\]]*)\]/);
    if (!m) return [];
    return (m[1].match(/['"]([^'"]+)['"]/g) || []).map(s => s.slice(1, -1));
}
export function auditGuardPresence(src) {
    const res = { missing: [], hits: [], chanMissing: [], fails: [] };
    if (typeof src !== 'string' || !src.length) {
        res.fails.push('目标文件源码为空 ⇒ 本件没有真的取到东西（不许把"取不到"当成"没问题"）');
        return res;
    }
    const m = stripCommentsMapped(src);
    const code = m.code || '';
    const lineOf = (idxInCode) => {
        const o = m.owner && m.owner[idxInCode];
        if (typeof o !== 'number') return 0;
        return src.slice(0, o).split('\n').length;
    };
    for (const inv of GUARD_INVARIANTS) {
        const hit = code.match(inv.re);
        if (hit) res.hits.push({ id: inv.id, line: lineOf(hit.index) });
        else res.missing.push({ id: inv.id, why: inv.why });
    }
    const got = channelsOf(code);
    for (const c of CHANNELS_REQUIRED) if (!got.includes(c)) res.chanMissing.push(c);
    for (const c of got) {
        if (!res.hits.some(h => h.id === 'reg-' + c)) {
            res.fails.push('GUARD_CHANNELS 里登记了通道「' + c + '」却找不到它的登记语句 ⇒ 名单与代码分叉，校验形同虚设');
        }
    }
    return res;
}
export function selfCheck() {
    const fails = [];
    const L = (s) => s;
    const CHAN_FULL = L('export const GUARD_CHANNELS = ') + '[' + "'indep'" + ', ' + "'bucket'" + '];';
    const CHAN_HALF = L('export const GUARD_CHANNELS = ') + '[' + "'indep'" + '];';
    const good = [
        CHAN_FULL,
        L('export function guardCheck(g) { return []; }'),
        L('guard.indep = endToEndGuard({});'),
        L('guard.bucket = { ran: true, hit: true };'),
        L('const guardFails = guardCheck(guard);'),
        L('let bad = scFails.length + guardFails.length;'),
        L("console.log('端到端守门：独立复算=' + mark('indep'));")
    ].join('\n');
    const inComment = good.replace(L('export function guardCheck(g) { return []; }'), '')
        + '\n// export function guardCheck(g) { return []; }\n';
    const r19 = auditGuardPresence(inComment);
    if (!r19.missing.some(x => x.id === 'define')) {
        fails.push('自证⑲失效：guardCheck 只写在注释里却没报缺失 ⇒ 注释能兑声称，本件形同虚设');
    }
    const noReg = good.replace(L('guard.indep = endToEndGuard({});'), '')
        .replace(L('guard.bucket = { ran: true, hit: true };'), '');
    const r20 = auditGuardPresence(noReg);
    if (!r20.missing.some(x => x.id === 'reg-indep') || !r20.missing.some(x => x.id === 'reg-bucket')) {
        fails.push('自证⑳失效：两通道登记语句都被摘掉却没有逐条报 ⇒ 整段关掉仍能蒙混过关');
    }
    const noCount = good.replace(L('let bad = scFails.length + guardFails.length;'), L('let bad = scFails.length;'));
    const r21 = auditGuardPresence(noCount);
    if (!r21.missing.some(x => x.id === 'counted')) {
        fails.push('自证㉑失效：guardFails 没计进退码却没报 ⇒ 牙C2 那款"承重件被摘"仍能蒙混过关');
    }
    const noCall = good.replace(L('const guardFails = guardCheck(guard);'), L('const guardFails = [];'));
    const r22 = auditGuardPresence(noCall);
    if (!r22.missing.some(x => x.id === 'called')) {
        fails.push('自证㉒失效：guardCheck 定义了却没被调用、没报 ⇒ 守门人不上岗也没人知道');
    }
    const shrink = good.replace(CHAN_FULL, CHAN_HALF);
    const r23 = auditGuardPresence(shrink);
    if (!r23.chanMissing.includes('bucket')) {
        fails.push('自证㉓失效：GUARD_CHANNELS 少写一个通道却没报 ⇒ 改小名单就能让校验恒通过');
    }
    const r24 = auditGuardPresence(good);
    if (r24.missing.length || r24.chanMissing.length || r24.fails.length) {
        fails.push('自证㉔失效：齐全的真形态样本被误报 '
            + (r24.missing.length + r24.chanMissing.length + r24.fails.length) + ' 项 ⇒ 本件在恒红');
    }
    const r25 = auditGuardPresence('');
    if (!r25.fails.length) {
        fails.push('自证㉕失效：源码为空（取不到文件）却没报 ⇒ 取样失败被当成没问题');
    }
    return fails;
}
function main() {
    const scFails = truthSelfCheck();
    for (const f of scFails) console.log('❌ 公共件自证：' + f);
    const myFails = selfCheck();
    for (const f of myFails) console.log('❌ 本件自证：' + f);
    const target = path.join(here, TARGET_FILE);
    let src = '';
    try {
        src = fs.readFileSync(target, 'utf8');
    } catch (e) {
        console.log('❌ 读不到目标文件 ' + TARGET_FILE + '：' + (e && e.message || e));
    }
    const a = auditGuardPresence(src);
    console.log('守门人的守门人（静态点名 · 目标 ' + TARGET_FILE + '）：');
    console.log('  【在真代码里找到】' + a.hits.length + ' / ' + GUARD_INVARIANTS.length + ' 条不变量：');
    for (const h of a.hits) {
        const inv = GUARD_INVARIANTS.find(x => x.id === h.id);
        console.log('    ✓ ' + h.id.padEnd(11) + ' 第 ' + h.line + ' 行 —— 在真代码里（非注释）');
    }
    console.log('  【缺失 · 即守门人被关掉或改坏】' + a.missing.length + ' 条：');
    for (const x of a.missing) console.log('    ✗ ' + x.id.padEnd(11) + ' —— ' + x.why);
    if (a.chanMissing.length) {
        console.log('  【通道名单缺】' + a.chanMissing.join(' / ') + ' ⇒ 校验覆盖不到该通道');
    }
    for (const f of a.fails) console.log('❌ ' + f);
    const bad = scFails.length + myFails.length + a.missing.length + a.chanMissing.length + a.fails.length;
    if (bad === 0) {
        console.log('RESULT: PASS —— 七条不变量在剥注释后的真代码里全部在位（两通道登记 + 第三处校验 + 退码计入 + 结论行打印），'
            + '守门人未被整段关掉');
    } else {
        console.log('RESULT: FAIL —— ' + bad + ' 项');
    }
    console.log('VER: ' + VER + ' | ' + TRUTH_VER);
    return bad === 0 ? 0 : 1;
}
process.exit(main());
