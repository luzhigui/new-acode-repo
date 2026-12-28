#!/usr/bin/env node
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    VER as TRUTH_VER, selfCheck as truthSelfCheck,
    auditStripCopies, STRIP_COPY_ALLOWLIST, STRIP_COPY_RATCHET,
    auditDupFnNames, DUP_FN_ALLOWLIST, DUP_FN_RATCHET,
    auditSharedLiteralSets, LITERAL_MIN_SHARED, LITERAL_MIN_JACCARD
} from './_lib/static-truth-slice.mjs';
const VER = 'tests/second-source-scan.mjs V1.2.0';
const here = path.dirname(fileURLToPath(import.meta.url));
function main() {
    const scFails = truthSelfCheck();
    for (const f of scFails) console.log('❌ 公共件自证：' + f);
    const a = auditStripCopies(here);
    console.log('第二份快照普查（剥注释/串掩码类）：');
    console.log('  已收口（改用公共件）' + a.closed.length + ' 条：');
    for (const c of a.closed) console.log('    ✓ ' + c.file + '（' + c.fns.join(' / ') + '）');
    console.log('  未收口 ' + a.open.length + ' 条 / 棘轮上限 ' + STRIP_COPY_RATCHET + '：');
    for (const o of a.open) {
        const w = STRIP_COPY_ALLOWLIST.find(x => x.file === o.file);
        console.log('    ' + (w ? '⚠ 已登记豁免 ' : '✗ 未登记 ') + o.file + '（' + o.fns.join(' / ') + '）'
            + (w ? ' —— ' + w.why : ' —— 请改为复用公共件'));
    }
    const bad0 = scFails.length + a.fails.length;
    for (const f of a.fails) console.log('❌ ' + f);
    const d = auditDupFnNames(here);
    console.log('跨文件重复函数普查（同名函数 ≥2 处各定义一遍）：');
    console.log('  【逐字重复 · 铁证如山的第二份】' + d.identical.length + ' 组 / 棘轮上限 ' + DUP_FN_RATCHET + '：');
    for (const r of d.identical) {
        console.log('    ✗ ' + r.name + ' ×' + r.copies + ' —— ' + r.files.join(' , ') + '：' + r.why);
    }
    console.log('  【同名但函数体不同 · 待人工判定】' + d.sameNameOnly.length + ' 组：');
    for (const r of d.sameNameOnly) {
        console.log('    ⚠ ' + r.name + ' ×' + r.copies + ' —— ' + r.files.join(' , '));
    }
    const skipNames = DUP_FN_ALLOWLIST.map(x => x.name).join(' / ');
    console.log('  已按设计排除（本来就该各写一份）：' + skipNames);
    for (const f of d.fails) console.log('❌ ' + f);
    const s = auditSharedLiteralSets(here);
    console.log('第三条线索普查（不看名字不看函数体，只看取值 —— 兜「换个名字重写一遍」）：');
    console.log('  扫到字符串清单常量 ' + s.items.length + ' 条 ⇒ 命中 '
        + (s.renamed.length + s.divergent.length) + ' 对（进网门槛：共享 ≥'
        + LITERAL_MIN_SHARED + ' 且重叠度 ≥' + LITERAL_MIN_JACCARD + '）');
    console.log('  【取值全等但名字不同 · 铁证的改名重写】' + s.renamed.length + ' 对：');
    for (const r of s.renamed) {
        console.log('    ✗ ' + r.a.name + '@' + r.a.file + ' ⇄ ' + r.b.name + '@' + r.b.file
            + '（' + r.shared + ' 元素全等，仅顺序或名字不同）');
    }
    console.log('  【取值高度重叠 · 疑似同一题材各写一遍且口径已分叉】' + s.divergent.length + ' 对：');
    for (const r of s.divergent) {
        const diff = (r.onlyA.length ? ' 前者多 ' + r.onlyA.join(',') : '')
            + (r.onlyB.length ? '；后者多 ' + r.onlyB.join(',') : '');
        console.log('    ⚠ ' + r.a.name + '@' + r.a.file + '（' + r.a.vals.length + '）⇄ '
            + r.b.name + '@' + r.b.file + '（' + r.b.vals.length + '）'
            + ' —— 共享 ' + r.shared + ' / 重叠度 ' + r.jac + '：' + (diff || '元素相同但条数不同'));
    }
    for (const f of s.fails) console.log('❌ ' + f);
    const bad = bad0 + d.fails.length + s.fails.length;
    if (bad === 0) {
        console.log('RESULT: PASS —— 第二份快照 ' + a.open.length + ' 条（均在豁免表内），已收口 ' + a.closed.length + ' 条'
            + '；逐字重复函数 ' + d.identical.length + ' 组（棘轮上限 ' + DUP_FN_RATCHET + '），同名异体 ' + d.sameNameOnly.length + ' 组待人工判定'
            + '；第三条线索改名对 ' + s.renamed.length + ' 组 / 分叉对 ' + s.divergent.length + ' 组（只点名不收口，改覆盖面须拍板）');
    } else {
        console.log('RESULT: FAIL —— ' + bad + ' 项');
    }
    console.log('VER: ' + VER + ' | ' + TRUTH_VER);
    return bad === 0 ? 0 : 1;
}
process.exit(main());
