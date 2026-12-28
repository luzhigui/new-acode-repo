#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanAllBranches, keyOf, bittenKeyOf, findBranchByMsg } from './_lib/rule-branch-extract.mjs';
import { evidenceBlock } from './_lib/stderr-evidence.mjs'; // V1.4.3：剥噪/取真因收口为唯一来源（第 242 轮）
import { runRulesReplay } from './lib/rules-replay-run.mjs';
export const VER = 'tests/rule-branch-idle-selftest.mjs V1.4.4';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const MIN_CASES = 140;
const MIN_RULE_FILES = 45;
const MIN_BRANCHES = 150;
const MIN_FP_RATE = 0.9;      // 可抽取指纹的分支占比下限
const MIN_MATCH_RATE = 0.9;   // fired msg 能匹配到静态指纹的比例下限
export const BITTEN_BASELINE = [
    {
        file: '9022-zhangsanfeng-fortify-round.js',
        rule: '张三丰核心机制回归(严阵以待/如沐春风/生生不息)',
        fp: '复发：严阵以待首次出现在第',
        why: '转交中（挂账③）：同上规则的另一条分支（触发回合数不符），两条分支各自独立，须各登记一条'
    }
];
export const NO_FP_WHITELIST = [];
function fail(msg) {
    console.log('  ❌ ' + msg);
    return msg;
}
function main() {
    const { files, branches } = scanAllBranches();
    const tmp = path.join(os.tmpdir(), 'rule-branch-msgs-' + process.pid + '.json');
    const res = runRulesReplay({ msgsOut: tmp });
    if (!fs.existsSync(tmp)) {
        if (res.status === 3) {
            console.log('❌ 判据分支级空转自检未获结论：回放因脏树护栏拒跑（exit=3），属环境不洁、非代码缺陷');
            console.log('   ↳ 处置：提交或清洁工作树后复跑 node tests/rule-branch-idle-selftest.mjs');
            process.exit(1);
        }
        console.log('❌ 判据分支级空转自检失败：回放未产出分支 msg 落盘（exit=' + res.status + '），无法判定');
        console.log(evidenceBlock(res.stderr, { n: 8 }));
        process.exit(1);
    }
    let dump;
    try {
        dump = JSON.parse(fs.readFileSync(tmp, 'utf8'));
    } catch (e) {
        console.log('❌ 判据分支级空转自检失败：落盘解析失败 ' + (e && e.message ? e.message : e));
        process.exit(1);
    } finally {
        try { fs.unlinkSync(tmp); } catch (e) { /* 清理失败不影响结论 */ }
    }
    const cases = dump.cases || 0;
    const firedByRule = dump.branchMsgs || {};
    const problems = [];
    const bitten = new Set();
    let firedTotal = 0, firedMatched = 0;
    for (const [rule, msgs] of Object.entries(firedByRule)) {
        const cands = branches.filter(b => b.rule === rule && b.fp);
        for (const m of msgs) {
            firedTotal++;
            const hit = findBranchByMsg(cands, m);
            if (hit) { firedMatched++; bitten.add(bittenKeyOf(hit)); }
        }
    }
    const noFp = branches.filter(b => !b.fp);
    console.log('=== 判据分支级空转自检（' + cases + ' 场 / ' + files.length + ' 规则文件 / ' +
        branches.length + ' 分支 ⇒ 本次命中 ' + bitten.size + ' 条）===');
    if (cases < MIN_CASES) problems.push(fail('样本场次掉到 ' + cases + '（下限 ' + MIN_CASES + '）⇒ 结论不可信（样本被裁会让自检恒绿）'));
    if (files.length < MIN_RULE_FILES) problems.push(fail('规则文件数掉到 ' + files.length + '（下限 ' + MIN_RULE_FILES + '）⇒ 结论不可信（规则被批量删除会让自检恒绿）'));
    if (branches.length < MIN_BRANCHES) problems.push(fail('判据分支总数掉到 ' + branches.length + '（下限 ' + MIN_BRANCHES + '）⇒ 结论不可信（分支被批量删除会让自检恒绿）'));
    const noFpKeys = new Set(noFp.map(keyOf));
    const wlKeys = new Set(NO_FP_WHITELIST.map(keyOf));
    for (const k of noFpKeys) {
        if (!wlKeys.has(k)) problems.push(fail('新增无可抽取指纹的分支（不在白名单）：' + k +
            ' ⇒ 本自检无法为它裁定有牙/掉牙，须补静态前缀或显式登记，不得静默放行'));
    }
    for (const k of wlKeys) {
        if (!noFpKeys.has(k)) problems.push(fail('白名单条目已可抽取指纹：' + k +
            ' ⇒ 它已不再是盲区，白名单必须同步收缩，防腐烂'));
    }
    const fpRate = branches.length ? (branches.length - noFp.length) / branches.length : 0;
    if (fpRate < MIN_FP_RATE) problems.push(fail('指纹可抽取率掉到 ' + (fpRate * 100).toFixed(1) + '%（下限 ' +
        (MIN_FP_RATE * 100) + '%）⇒ 抽取口径可能已失效，自检会大面积失去裁定力'));
    for (const b of BITTEN_BASELINE) {
        const k = bittenKeyOf(b);
        if (!bitten.has(k)) {
            problems.push(fail('判据分支掉牙：' + b.rule + ' 的分支「' + b.fp +
                '」本次样本里一次都没报出（基线登记它有牙）⇒ 三种可能：缺陷已被修复（则收缩基线）、' +
                '分支判据被改软（则回滚）、样本被裁或数据源错位（则修）。★ 掉牙是静默事件，回放只会越变越绿，不许放过'));
        }
    }
    const staticKeys = new Set(branches.filter(b => b.fp).map(bittenKeyOf));
    for (const b of BITTEN_BASELINE) {
        const k = bittenKeyOf(b);
        if (!staticKeys.has(k)) {
            problems.push(fail('有牙基线腐烂：' + b.rule + ' 的指纹「' + b.fp +
                '」已不在静态分支集合中（规则改名 / msg 文案被改 / 分支被删）⇒ 基线静默失效，须同步更新'));
        }
    }
    const matchRate = firedTotal ? firedMatched / firedTotal : 1;
    if (firedTotal && matchRate < MIN_MATCH_RATE) {
        problems.push(fail('fired msg 匹配率掉到 ' + (matchRate * 100).toFixed(1) + '%（' + firedMatched + '/' +
            firedTotal + '，下限 ' + (MIN_MATCH_RATE * 100) + '%）⇒ 抽取口径与运行时 msg 已脱节，命中判定失真'));
    }
    const fpsByRule = new Map();
    for (const b of branches) {
        const ps = (b.fps && b.fps.length ? b.fps : (b.fp ? [b.fp] : []));
        if (!ps.length) continue;
        if (!fpsByRule.has(b.rule)) fpsByRule.set(b.rule, []);
        fpsByRule.get(b.rule).push(ps);
    }
    let dupGroups = 0, prefixGroups = 0;
    for (const [rule, groups] of fpsByRule) {
        const owner = new Map();
        groups.forEach((ps, bi) => {
            for (const fpx of ps) {
                if (!owner.has(fpx)) owner.set(fpx, new Set());
                owner.get(fpx).add(bi);
            }
        });
        for (const [fpx, set] of owner) {
            if (set.size > 1) {
                dupGroups++;
                problems.push(fail('同规则内指纹重复：' + rule + ' 有 ' + set.size + ' 条分支共用指纹「' + fpx +
                    '」⇒ 命中判定只会记到其中一条，被抢的那条永久不可判定，须给它们各补可区分的静态前缀'));
            }
        }
        const uniq = [...owner.keys()];
        for (const a of uniq) {
            for (const b2 of uniq) {
                if (a === b2 || !b2.startsWith(a)) continue;
                const oa = owner.get(a), ob = owner.get(b2);
                let cross = false;
                for (const i of oa) { if (!ob.has(i)) { cross = true; break; } }
                if (!cross) continue;
                prefixGroups++;
                problems.push(fail('同规则内指纹互为前缀：' + rule + ' 中「' + a + '」是「' + b2 +
                    '」的前缀 ⇒ 长那条分支永远匹配不到（被短的抢先），须把分叉点提前到静态前缀里'));
            }
        }
    }
    console.log('  · 本次命中（有牙）分支 ' + bitten.size + ' 条：');
    for (const k of bitten) console.log('      ✅ ' + k);
    console.log('  · 有牙基线 ' + BITTEN_BASELINE.length + ' 条（棘轮只许收缩）');
    console.log('  · 未命中分支 ' + (branches.length - noFp.length - bitten.size) +
        ' 条 —— 绝大多数是**回归哨兵本就不该触发**的正确形态，本自检刻意不把它们刷成噪声；' +
        '要证明「哨兵有牙」靠的是变异树取证（牙口矩阵），不是本自检');
    console.log('  · 无指纹（本自检裁定不到）' + noFp.length + ' 条 / 白名单 ' + NO_FP_WHITELIST.length +
        ' 条（★ 第 132 轮已清零，此后新增无指纹分支即判红，不得重新登记）');
    for (const w of NO_FP_WHITELIST) console.log('      - ' + w.file + ' · ' + w.rule + '  ' + w.why);
    console.log('  · 指纹可区分性：重复 ' + dupGroups + ' 组 / 前缀包含 ' + prefixGroups + ' 组（均须为 0，' +
        '撞车会让分支级判定静默退化成规则级）');
    console.log('  · fired msg ' + firedTotal + ' 条，匹配上静态指纹 ' + firedMatched + ' 条（' + (matchRate * 100).toFixed(1) + '%）');
    if (problems.length) {
        console.log('❌ 判据分支级空转自检失败（' + problems.length + ' 项）');
        process.exit(1);
    }
    console.log('✅ 判据分支级空转自检通过（6 项断言：规模闸门 3 / 无指纹白名单恰好相等 + 抽取率 / 有牙棘轮 / 基线在册 / 匹配率 / 指纹可区分性）');
    process.exit(0);
}
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
