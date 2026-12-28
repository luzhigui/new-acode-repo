#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
export const VER = 'tests/contract-guard-selftest.mjs V1.4.1';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
import { judgeSample, verdict, checkThreshold, thinFloorOf, selfCheck, VERDICT } from './_lib/sample-sufficiency.mjs';
const KNOWN_ZERO_TRIGGER = ['BAGUA_DEF'];
const TEETH_GUARDIAN = {
    A1: 'BREAK_DEF', A2: 'FORTIFY', A3: 'CARRY_APPLY', A4: 'ZHANG_SWITCH',
    A5: 'METEOR_GROWTH', A6: 'KU_LIAN', A7: 'ENDLESS_BREATH', A8: 'BUTTERFLY',
    A9: 'BAGUA_ATK', A10: 'RAGE_ON_HIT', A11: 'WEI_HEAL', A12: 'XING_FEN_COST',
    A13: 'XING_FEN_COST', A14: 'LION_INSPIRE', A15: 'LION_GROW', A16: 'RANGED_GROWTH',
    A17: 'SPIDER_MASTERY', A18: 'KU_LIAN', A19: 'BUTTERFLY', A20: 'LEECH_MAXHP',
    A21: 'SPIDER_TRANSFORM', A22: 'STAT_CHANGE', A23: 'RIGHTEOUS_FACE', A24: 'AURA',
    A25: 'HOLY_FLAME', A28: 'SOUL_DRAIN',
    T2: 'FORTIFY', T3: 'METEOR_GROWTH', T7: 'KU_LIAN'
};
const MIN_CONTRACTS = 50;
const THIN_SAMPLE_MAX = thinFloorOf(MIN_CONTRACTS, 'floor');
const MIN_GUARDIAN = 25;
function runComparer() {
    const r = spawnSync(process.execPath, [path.join(root, 'tests/stat-decl-vs-actual-check.mjs')],
        { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    return ((r.stdout || '') + '\n' + (r.stderr || ''));
}
function parseContracts(out) {
    const list = [];
    for (const line of out.split('\n')) {
        const m = line.match(/^([A-Z][A-Z_0-9]*)\s+声明\s+(\d+)\s+条\s+·\s+重复应用\s+(\d+)\s+·\s+歧义跳过\s+(\d+)\s+·\s+严格比对\s+(\d+)\s+条\s*\/\s*偏差\s+(\d+)/);
        if (m) {
            list.push({
                id: m[1], decl: Number(m[2]), hit: Number(m[3]),
                skip: Number(m[4]), strict: Number(m[5]), mismatch: Number(m[6])
            });
        }
    }
    return list;
}
const fails = [];
const notes = [];
const vacuous = [];
const out = runComparer();
const contracts = parseContracts(out);
const CRASH_RE = /对照器异常|^\s*Error:|throw |台词池缺失|击杀台词池缺失/;
const crashLine = out.split('\n').find(l => CRASH_RE.test(l));
const CRASH_FLAG = Boolean(crashLine);
const SAMPLE = judgeSample({
    count: contracts.length, floor: MIN_CONTRACTS, unit: '条', mode: 'floor', source: '对照器'
});
const SAMPLE_INSUFFICIENT = SAMPLE.insufficient;
const SAMPLE_STATE = SAMPLE.detail;
if (crashLine) {
    fails.push('⓪ 对照器本次根本没跑完（异常中断）：' + crashLine.trim().slice(0, 160)
        + ' —— 下述 ①~⑤ 的解析结论**全部不成立**（拿空输出去判"格式漂移/契约改名"是假诊断），'
        + '先修对照器崩这一条主代码回归，再谈解析');
}
if (contracts.length < MIN_CONTRACTS) {
    fails.push(`① 契约表解析到 ${contracts.length} 条，低于下限 ${MIN_CONTRACTS} —— `
        + (CRASH_FLAG
            ? '取样为空且 ⓪ 已判定对照器崩溃 ⇒ 本条与 ⓪ **同根因**（不是输出格式漂移，别去改解析正则）'
            : '对照器输出格式可能已变（逐契约行解析不出 ⇒ 18 颗 ATTR 牙的「对照器兜住」集体失去依据，且不报错）'));
} else {
    notes.push(`① 契约表解析正常：${contracts.length} 条（下限 ${MIN_CONTRACTS}）`);
}
const byId = new Map(contracts.map(c => [c.id, c]));
const dirty = contracts.filter(c => c.hit > 0);
const v2 = verdict(dirty.length > 0, SAMPLE);
if (v2 === VERDICT.FAIL) {
    fails.push(`② 干净树上有 ${dirty.length} 条契约命中>0（${dirty.map(c => c.id + ':' + c.hit).join('、')}）`
        + ' —— 对照器自身已在报红；同时 mutation-teeth 的「对照器侧不得作证」闸门开始生效，'
        + '被判定为脏的契约其命中不再计入「有牙」，牙口结论会整体降级');
} else if (v2 === VERDICT.VACUOUS) {
    vacuous.push(`② 「干净树零命中」不成立 —— ${SAMPLE_STATE}，零命中是没得比、不是比过没问题`
        + '（mutation-teeth「对照器侧不得作证」闸门此刻无从判断）');
} else {
    notes.push(`② 干净树 ${contracts.length} 条契约命中皆为 0 —— 「不得作证」闸门当前为空操作（零判定迁移）`);
}
const zeroTrigger = contracts.filter(c => c.decl === 0 && c.strict === 0).map(c => c.id);
const unknownZero = zeroTrigger.filter(id => !KNOWN_ZERO_TRIGGER.includes(id));
const v3 = verdict(unknownZero.length > 0, SAMPLE);
if (v3 === VERDICT.FAIL) {
    fails.push(`③ 新增恒空转契约 ${unknownZero.length} 条（${unknownZero.join('、')}）`
        + ' —— 声明 0 且严格比对 0 ⇒ 「偏差 0」是没得比、不是比过了没偏差，这类契约守不住任何牙；'
        + '已知白名单只允许收缩，新增一律判失败');
} else if (v3 === VERDICT.VACUOUS) {
    vacuous.push(`③ 恒空转契约棘轮不成立 —— ${SAMPLE_STATE}，白名单收缩与否无从判断`
        + '（此刻新增的恒空转契约会被漏掉，棘轮暂时失效）');
} else {
    const blind = [];
    let blindEntries = 0;
    for (const line of out.split('\n')) {
        const m = line.match(/零触发.*?：([A-Z][A-Z_0-9]*)\s+在\s+\d+\s+场无声明.*?账本已出现\s+(\d+)\s+词条/);
        if (m && zeroTrigger.includes(m[1])) { blind.push(`${m[1]}(账本${m[2]}条)`); blindEntries += Number(m[2]); }
    }
    notes.push(`③ 恒空转契约 ${zeroTrigger.length} 条，全部在已知白名单内 —— 无新增；`
        + `但它们守着的账本词条合计 ${blindEntries} 条（${blind.join('、')}）一条都没比对上`
        + ' ⇒ 这部分数值改错查不出，已立待办（不是放宽，是如实标注）');
}
const missing = [];
for (const [tooth, cid] of Object.entries(TEETH_GUARDIAN)) {
    if (!byId.has(cid)) missing.push(`${tooth}→${cid}`);
}
const guardCount = Object.keys(TEETH_GUARDIAN).length;
const v4 = SAMPLE.insufficient ? VERDICT.VACUOUS : verdict(missing.length > 0, SAMPLE);
if (v4 === VERDICT.VACUOUS) {
    vacuous.push(`④ 归属表 ${guardCount} 项存在性校验不成立 —— ${SAMPLE_STATE}，`
        + `其中 ${missing.length} 项查不到对应契约（${missing.slice(0, 8).join('、') || '无'}）`
        + ' ⇒ 无法区分「契约真改名」与「取样没带到」，不作改名定性（红由 ① 无条件兜住）');
} else if (v4 === VERDICT.FAIL) {
    fails.push(`④ 归属表里有 ${missing.length} 项指向不存在的契约（${missing.join('、')}）`
        + ' —— 契约改名会让该牙的「对照器兜住」静默失效');
} else {
    notes.push(`④ 归属表 ${guardCount} 项逐条命中现存契约，无改名失效`);
}
const deadGuard = [];
for (const [tooth, cid] of Object.entries(TEETH_GUARDIAN)) {
    if (zeroTrigger.includes(cid)) deadGuard.push(`${tooth}→${cid}`);
}
const v5 = verdict(deadGuard.length > 0, SAMPLE);
if (v5 === VERDICT.VACUOUS) {
    vacuous.push(`⑤ 守卫契约非空转校验不成立 —— ${SAMPLE_STATE}，`
        + `恒空转集合里查到 ${deadGuard.length} 项守卫契约（${deadGuard.slice(0, 6).join('、') || '无'}）`
        + ' ⇒ 取样不足时「decl 0 / strict 0」可能是对照器中途中断所致，不作死契约定性，明细照列（信息不丢）');
} else if (v5 === VERDICT.FAIL) {
    fails.push(`⑤ ${deadGuard.length} 颗牙的守卫契约是恒空转契约（${deadGuard.join('、')}）`
        + ' —— 守着它的是个死契约，「对照器兜住」属自欺');
} else {
    notes.push(`⑤ ${guardCount} 项守卫契约均非恒空转，无「死契约兜住」假象`);
}
{
    const synthCrash = '对照器异常： Error: 台词池缺失: 小昭·姊';
    if (!CRASH_RE.test(synthCrash)) {
        fails.push('⑥a 崩溃行识别正则在合成崩溃样本上失配 —— ⓪ 已失效，'
            + '① 会被重新归因成「输出格式漂移」，本线开始指错方向（先修本文件，不是主代码）');
    } else {
        notes.push('⑥a 崩溃行识别正则在合成崩溃样本上命中 —— ⓪ 未腐烂');
    }
    if (guardCount < MIN_GUARDIAN) {
        fails.push(`⑥b 牙→守卫契约 归属表只剩 ${guardCount} 项，低于下限 ${MIN_GUARDIAN} —— `
            + '表被清空会让 ④ 恒过（什么都不用比就"无改名失效"）');
    } else {
        notes.push(`⑥b 归属表 ${guardCount} 项（下限 ${MIN_GUARDIAN}）—— ④ 不会因表被清空而恒过`);
    }
    const synthLine = 'LEECH_MAXHP  声明  185 条 · 重复应用 0 · 歧义跳过 0 · 严格比对  185 条 / 偏差 0';
    if (parseContracts(synthLine).length !== 1) {
        fails.push('⑥c 契约行解析器在合成样本上解析不出 1 条 —— 解析器已腐烂，'
            + '① 会恒红、②③⑤ 会恒空转，本线结论全不可信（先修本文件）');
    } else {
        notes.push('⑥c 契约行解析器在合成契约行上解析正常 —— 抽取器未腐烂');
    }
    const thBad = checkThreshold(SAMPLE);
    if (thBad) {
        fails.push('⑥d ' + thBad + '（先修门槛来源，不是主代码）');
    } else {
        notes.push(`⑥d 薄取样门槛 ${THIN_SAMPLE_MAX} 条落在合理区间（0 < ${THIN_SAMPLE_MAX} < ${MIN_CONTRACTS}）`
            + ' —— ②③⑤ 既不恒绿也不恒虚');
    }
    const libBad = selfCheck();
    if (libBad.length) {
        fails.push('⑥e 取样充分性公共判定器自证未过（' + libBad.join('；') + '）'
            + ' —— tests/_lib/sample-sufficiency.mjs 已腐烂，②③⑤ 与绑定线③ 的结论此刻全部不可信');
    } else {
        notes.push('⑥e 取样充分性公共判定器自证通过（三档判定 / 有罪豁免 / 门槛两端）'
            + ' —— ②③⑤ 与绑定线③ 共用同一份口径，不存在第二份分叉');
    }
}
for (const n of notes) console.log('  ✅ ' + n);
for (const v of vacuous) console.log('  ⚠️  ' + v);
if (fails.length) {
    console.log(`\n❌ 对照器守卫自检失败 ${fails.length}/${notes.length + vacuous.length + fails.length} 项`
        + (vacuous.length ? `（另有 ${vacuous.length} 项因取样不足**不成立**，不计绿也不计红）` : '') + '：');
    for (const f of fails) console.log('  ❌ ' + f);
    process.exit(1);
}
console.log(`\n✅ 对照器守卫自检通过（${notes.length}/${notes.length} 项断言：契约表可解析 / 干净树零命中 / 恒空转棘轮 / 归属表存在 / 守卫非死契约 / 自证四条）`);
process.exit(0);
