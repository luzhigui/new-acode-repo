#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';
import { runRulesReplay } from './lib/rules-replay-run.mjs';
export const VER = 'tests/rule-idle-selftest.mjs V1.5.4';
import { judgeSample, checkThreshold, selfCheck } from './_lib/sample-sufficiency.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const RULE_DIR = path.join(root, 'tests', 'health-rules');
const MIN_CASES = 140;
const MIN_RULES = 45;
const IDLE_WHITELIST = [
    {
        name: '圣火令主动伤害治疗与斩杀落账(回归)',
        file: '9182-hex-active-damage-heal.js',
        why: '结构性恒空转：HEX_ACTIVE_HEAL/DMG 仅由 UI 拖拽入队产出，rules-replay 无 UI 队列零触发；'
            + '可咬性由 tests/hex-active-heal-dmg-selftest.mjs 离线 22 条定向注入自证（已挂 run-all CHECKS）'
    }
];
function fail(msg) {
    console.log('  ❌ ' + msg);
    return msg;
}
function main() {
    const g = checkWorktreeClean(import.meta.url);
    if (g.dirty) {
        warnIfDirty(g, { label: 'rule-idle-selftest', maxShow: 6 });
        console.log('⚠️ 脏树警告：当前工作树非干净，恒空转/假绿/覆盖不足结论作废，请在干净 detached worktree 重跑后再下判定。');
        process.exit(1);
    }
    const tmp = path.join(os.tmpdir(), 'rule-idle-stats-' + process.pid + '.json');
    const res = runRulesReplay({ statsOut: tmp });
    if (res.status !== 0) {
        if (!fs.existsSync(tmp)) {
            console.log('❌ 规则恒空转自检失败：回放未产出统计（exit=' + res.status + '），无法判定恒空转');
            process.exit(1);
        }
    }
    let stats;
    try {
        stats = JSON.parse(fs.readFileSync(tmp, 'utf8'));
    } catch (e) {
        console.log('❌ 规则恒空转自检失败：统计文件解析失败 ' + (e && e.message ? e.message : e));
        process.exit(1);
    } finally {
        try { fs.unlinkSync(tmp); } catch (e) { /* 清理失败不影响结论 */ }
    }
    const cases = stats.cases || 0;
    const names = Object.keys(stats.agg || {});
    const problems = [];
    const vacuous = [];
    console.log('=== 规则恒空转自检（' + cases + ' 场 / ' + names.length + ' 条规则）===');
    if (cases < MIN_CASES) problems.push(fail('样本规模掉到 ' + cases + ' 场（下限 ' + MIN_CASES + '）⇒ 恒空转结论不可信（样本被裁会让自检恒绿）'));
    if (names.length < MIN_RULES) problems.push(fail('规则条数掉到 ' + names.length + '（下限 ' + MIN_RULES + '）⇒ 恒空转结论不可信（规则被批量删除会让自检恒绿）'));
    const SAMPLE_C = judgeSample({
        count: cases, floor: MIN_CASES, unit: '场', mode: 'floor', source: '规则回放'
    });
    const SAMPLE_R = judgeSample({
        count: names.length, floor: MIN_RULES, unit: '条', mode: 'floor', source: '规则集'
    });
    const SAMPLE_INSUFFICIENT = SAMPLE_C.insufficient || SAMPLE_R.insufficient;
    console.log('  · 取样档位：样本 ' + SAMPLE_C.state + '（薄线 ' + SAMPLE_C.thin + ' 场）· 规则 '
        + SAMPLE_R.state + '（薄线 ' + SAMPLE_R.thin + ' 条）'
        + (SAMPLE_INSUFFICIENT ? ' ⇒ **取样不足**：恒空转逐条定性不成立，真因先查样本规模' : ' ⇒ 取样充分'));
    const idle = names.filter(n => {
        const a = stats.agg[n];
        return a.pass === 0 && a.fail === 0;
    });
    const wlNames = IDLE_WHITELIST.map(w => w.name);
    const newIdle = [];
    for (const n of idle) {
        if (!wlNames.includes(n)) {
            const a = stats.agg[n];
            newIdle.push(n + '(skip=' + a.skip + ')');
        }
    }
    if (newIdle.length && SAMPLE_INSUFFICIENT) {
        vacuous.push('新增恒空转 ' + newIdle.length + ' 条（' + newIdle.slice(0, 8).join('、')
            + (newIdle.length > 8 ? ' 等' : '') + '）—— 取样不足（' + SAMPLE_C.detail + '、' + SAMPLE_R.detail
            + '）时「pass=0 fail=0」极可能只是样本没跑到，不作「判据键过期 / 数据源错位」定性；'
            + '真因先查样本规模（红由 ⑤ 规模闸门无条件兜住）');
    } else if (newIdle.length) {
        problems.push(fail('新增恒空转规则（不在白名单）：' + newIdle.join('、') +
            ' ⇒ 三种病因之一（样本未覆盖 / 判据键过期 / 数据源错位），必须取证后修或显式登记，不得静默放行'));
    }
    for (const w of IDLE_WHITELIST) {
        if (!idle.includes(w.name)) {
            const a = stats.agg[w.name];
            if (!a) {
                continue;
            }
            problems.push(fail('白名单条目已不再恒空转：' + w.name + '  pass=' + a.pass + ' fail=' + a.fail +
                ' skip=' + a.skip + ' ⇒ 它已被激活（或病因已消除），白名单必须同步收缩，防腐烂'));
        }
    }
    for (const w of IDLE_WHITELIST) {
        if (!names.includes(w.name)) {
            problems.push(fail('白名单腐烂：' + w.name + ' 已不在规则名集合中（规则改名或被删）⇒ 白名单静默失效，须同步更新'));
        }
    }
    for (const w of IDLE_WHITELIST) {
        if (w.file && !fs.existsSync(path.join(RULE_DIR, w.file))) {
            problems.push(fail('白名单腐烂：' + w.name + ' 对应的规则文件 ' + w.file + ' 已不存在 ⇒ 白名单静默失效，须同步更新'));
        }
    }
    console.log('  · 恒空转（pass=0 fail=0）' + idle.length + ' 条：' + (idle.join(' / ') || '（无）'));
    console.log('  · 白名单 ' + IDLE_WHITELIST.length + ' 条（棘轮只许收缩）');
    for (const w of IDLE_WHITELIST) console.log('      - ' + w.name + '  [' + w.file + ']  ' + w.why);
    const transferring = names.filter(n => stats.agg[n].fail > 0);
    if (transferring.length) {
        console.log('  · 有失败（转交中·不计本自检退码）' + transferring.length + ' 条：' + transferring.join(' / '));
    }
    for (const bad of selfCheck()) {
        problems.push(fail('取样充分性公共判定器自证未过：' + bad
            + ' —— tests/_lib/sample-sufficiency.mjs 已腐烂，恒空转结论此刻不可信'));
    }
    for (const [tag, s] of [['样本', SAMPLE_C], ['规则', SAMPLE_R]]) {
        const bad = checkThreshold(s);
        if (bad) problems.push(fail(tag + '取样门槛：' + bad));
    }
    for (const v of vacuous) console.log('  ⚠️  ' + v);
    if (problems.length) {
        console.log('❌ 规则恒空转自检失败（' + problems.length + ' 项'
            + (vacuous.length ? '，另有 ' + vacuous.length + ' 项因取样不足**不成立**、不计绿也不计红' : '') + '）');
        process.exit(1);
    }
    console.log('✅ 规则恒空转自检通过（' + (5 + IDLE_WHITELIST.length * 2) + ' 项断言：规模闸门 2 / 恒空转集合恰好等于白名单 / 白名单名在册 / 白名单文件在册 / 取样公共件自证 1 / 取样门槛自证 2）');
    process.exit(0);
}
main();
