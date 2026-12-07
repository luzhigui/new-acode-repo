#!/usr/bin/env node
// tests/two-ledger-selfcheck.mjs | V1.1.0 | 2026-12-02（第79轮 #121；第125轮补记）
// V1.1.0 | 2026-12-02 第125轮：已知口径问题清单按 name/rule 双字段标 G 编号（VER 已抬、头注释漏抬，本轮补齐）。
//   只读汇总口径、判据、退码一字未动。
// 两本账口径自检：把散落在多条规则里的「声明 vs 落地差1」汇总成像。
//   ★ 只读回放产物（RULE_STATS_OUT 落盘的 JSON），绝不自跑回放——不造第二份真相。
//   背景：#115伤害公式(明细积1.5/总量1)、#117乾坤(15vs16)/吸血(2vs3)/飞行猎杀(2.5vs2)、
//         #120乾坤字段不对称、#122多条血量链——都是同一类病：引擎有两本账(声明时/落地时)，
//         规则按单本账校验。本件把它们按规则+差值分组输出，让人一眼看出系统性而非个案。
// 用法：
//   RULE_STATS_OUT=path node tests/rules-replay.mjs ...   # 先让回放落盘
//   node tests/two-ledger-selfcheck.mjs <同一path>          # 再喂给本件
//   无文件时退 2「不可判」（没产物，不是没病）。
// 判据：只做只读汇总，不改任何规则/阈值/基线/退码；不新增红项。
export const VER = 'tests/two-ledger-selfcheck.mjs V1.1.0';

import { readFileSync } from 'node:fs';

// 无参数时用约定路径（仓库外，不污染主仓）：run-all 挂 OBSERVES 后无参调用即可。
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const DEFAULT_FILE = path.join(path.dirname(ROOT), '_仓库外产物', 'rule-stats.json');
const file = process.argv[2] || DEFAULT_FILE;

// 已知口径问题清单：命中规则就标 G 编号，让人一眼分出「已诊断口径」vs「新问题」。
const GAPS_FILE = path.join(HERE, '_registry', 'KNOWN_CRITERIA_GAPS.json');
let gaps = [];
try { gaps = (JSON.parse(readFileSync(GAPS_FILE, 'utf8')).gaps) || []; } catch (e) { /* 清单坏了不影响汇总 */ }
const gapTag = (ruleName) => {
    const hit = gaps.filter(g => (g.name && ruleName.includes(g.name)) || (g.rule && ruleName.includes(g.rule.replace(/\.js$/, ''))));
    return hit.length ? '  [已知口径 ' + hit.map(g => g.id).join(',') + ']' : '';
};
let data;
try {
    data = JSON.parse(readFileSync(file, 'utf8'));
} catch (e) {
    console.log('RESULT: 不可判 —— 回放产物读不出来：' + String(e && e.message || e));
    process.exit(2);
}
if (!data || !data.agg || typeof data.agg !== 'object') {
    console.log('RESULT: 不可判 —— 产物里没有 agg 字段（不是 rules-replay 的 RULE_STATS_OUT？）');
    process.exit(2);
}

// 「声明 vs 落地」类 msg 的特征词（只认呈现文本，不改任何判据）
const PATTERNS = [
    /声明.*(?:vs|与).*(?:账本|落地|实际)/, /明细积.*总量/, /不同源/,
    /maxHpDelta/, /账本.*应|应.*账本/, /decl.*ledger/i, /delta=/
];
const isTwoLedger = (s) => PATTERNS.some(r => r.test(s));

// 从 msg 里抠差值（形如 15vs16 / 2.5vs2 / heal=2 但 maxHpDelta=3 / 明细积=1.5 / 总量=1）
function diffOf(s) {
    const out = [];
    // 一条 msg 里可能有多组「声明N vs 账本M」(乾坤一次报多个 uid)，全抠出来
    const re = /(-?\d+(?:\.\d+)?)\s*vs\s*[^\d\n]{0,6}(-?\d+(?:\.\d+)?)/gi;
    let m;
    while ((m = re.exec(s)) !== null) out.push(Number(m[2]) - Number(m[1]));
    const m2 = s.match(/明细积=(-?\d+(?:\.\d+)?)\s*\/\s*总量=(-?\d+(?:\.\d+)?)/);
    if (m2) out.push(Number(m2[2]) - Number(m2[1]));
    // 「+2.5）...应+2」这种无 vs 的，抠「（+数字）」与「应+数字」
    const m3 = s.match(/（\+(\d+(?:\.\d+)?)）.*?应\s*\+(\d+(?:\.\d+)?)/);
    if (m3) out.push(Number(m3[1]) - Number(m3[2]));
    return out.length ? out : null; // 抠不出来就如实说，不猜
}

const groups = new Map(); // key: 规则名 -> {count, diffs:[]}
let hit = 0;
for (const [name, a] of Object.entries(data.agg)) {
    if (!a || !Array.isArray(a.msgs)) continue;
    const msgs = a.msgs.filter(m => isTwoLedger(String(m)));
    if (!msgs.length) continue;
    hit++;
    const g = groups.get(name) || { count: 0, diffs: [], samples: [] };
    for (const m of msgs) {
        g.count++;
        const d = diffOf(m);
        if (d != null) g.diffs.push(...d);
        if (g.samples.length < 2) g.samples.push(String(m).slice(0, 140));
    }
    groups.set(name, g);
}

console.log('=== 两本账口径自检（只读回放产物，不新增红项）===');
console.log('样本场次 ' + (data.cases || '?') + ' / 规则 ' + (data.ruleCount || '?') + ' 条');
if (!groups.size) {
    console.log('✅ 未发现「声明 vs 落地」类失败明细（只读汇总，不代表没有病，别当全绿）');
    console.log('RESULT: PASS —— 0 条规则命中两本账特征');
    process.exit(0);
}
for (const [name, g] of [...groups.entries()].sort((x, y) => y[1].count - x[1].count)) {
    const diffText = g.diffs.length
        ? '差值集合=[' + [...new Set(g.diffs)].join(',') + ']'
        : '差值=未解析(见样本)';
    console.log('  · ' + name + '  命中' + g.count + '条  ' + diffText + gapTag(name));
    for (const s of g.samples) console.log('      ' + s);
}
console.log('RESULT: 汇总完成 —— ' + groups.size + ' 条规则命中两本账特征（只呈现，不改判据/退码）');
process.exit(0);
