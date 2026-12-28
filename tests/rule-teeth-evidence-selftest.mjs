#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs'; // 第191轮移植：main 侧守卫仍是 V1.0.1（未提供 exitDirtyByGuard），保留本仓告警口径
import { scanAllBranches, bittenKeyOf, findBranchByMsg } from './_lib/rule-branch-extract.mjs';
import { BITTEN_BASELINE, NO_FP_WHITELIST } from './rule-branch-idle-selftest.mjs';
export const VER = 'tests/rule-teeth-evidence-selftest.mjs V1.0.19';
const here = path.dirname(fileURLToPath(import.meta.url));
const EVIDENCE = path.join(here, '.mut', 'teeth-results.txt');
const MIN_MUT_BLOCKS = 40;    // 变异体块数（46 颗牙 + _base，这里只数 m-* 变异体）
const MIN_FAIL_ENTRIES = 150; // fail>0 的规则条目数
const MIN_EVID_MSGS = 400;    // 证据 msg 条数
const MIN_PARSE_RATE = 0.95;  // 证据可解析率（能匹配到当前静态指纹的比例）
const MIN_TEETH_BITTEN = 15;  // 变异树证出有牙的分支数
const MAX_AGG_BRANCHES = 6;   // 聚合型分支数（棘轮：只许收缩，详见断言⑦）
const SINGLE_AGG_CAP = 20;    // 单条聚合度硬上限（防“合并分支骗过总数”的绕过：把多条聚合分支并成 1 条超大分支，
const ROTTEN_WHITELIST = [
];
function normMsg(m) { return m.replace(/\d+/g, '#'); }
export function aggNormMsg(m) {
    const n = normMsg(m);
    const i = n.indexOf('；');
    const head = i === -1 ? n : n.slice(0, i);
    const KEEP = /(不同源|不一致|越界|自环|重复|缺失|未生效|不符|超限|越权|非法|脱钩|串了|偏离|虚报|脱节|错位|异常|不合格|未落地|非整数|负数|为负|零活|无旧标|未过期|格式|未声明|无声明)/g;
    let s = head;
    s = s.replace(/\{[^{}]*\}/g, '{…}');
    const j = s.indexOf(' | ');
    if (j !== -1) s = s.slice(0, j);
    s = s.replace(/#\.#/g, '#');
    s = s.replace(/\{…\}/g, '{…}').replace(/\{[^}]*\}/g, '{…}');
    s = s.replace(/\b(?:undefined|null|NaN)\b/g, '◇');
    s = s.replace(/·/g, '◆');
    s = s.replace(/（[^（）]*共\s*#\s*(?:处|次|条|组|项|例|个)[^（）]*）/g, '');
    s = s.replace(/\(\s*(?:total\s*)?#\s*hits?\s*\)/gi, '');
    s = s.replace(/第\s*#\s*(?:回合|轮|局|场)/g, '第#回合');
    for (let k = 0; k < 3; k++) s = s.replace(/（[^（）]*）\s*$/, '');
    s = s.replace(/<\/?\s*$/, '');
    const tags = [];
    s = s.replace(/【[^】]*】/g, (x) => { tags.push(x.replace(/\d+/g, '#')); return '\u0001' + (tags.length - 1) + '\u0001'; });
    const marks = [];
    s = s.replace(KEEP, (x) => { marks.push(x); return '\u0000' + (marks.length - 1) + '\u0000'; });
    s = s.replace(/[\u4e00-\u9fa5]+#*/g, '◆');
    s = s.replace(/◆+/g, '◆');
    s = s.replace(/[\u4e00-\u9fa5]+/g, '◆');
    s = s.replace(/\u0000(\d+)\u0000/g, (_, k) => marks[Number(k)]);
    s = s.replace(/\u0001(\d+)\u0001/g, (_, k) => tags[Number(k)]);
    return s;
}
export function selfCheckAggNorm() {
    const fails = [];
    const eq = (a, b, why) => {
        if (aggNormMsg(a) !== aggNormMsg(b)) fails.push('正路径「' + why + '」应归一到同一键却不同 ⇒ 噪声会虚增聚合分支');
    };
    const ne = (a, b, why) => {
        if (aggNormMsg(a) === aggNormMsg(b)) fails.push('负路径「' + why + '」是不同病因却归一成同一键 ⇒ 归一化把红洗掉了');
    };
    try {
        eq('乘率词条与配置不同源·圣火不熄：张无忌 atk 账本 3 不在 {1/2/3} 档配置里',
           '乘率词条与配置不同源·圣火不熄：明教弟子3 atk 账本 5 不在 {1/2/3/4/5/6/7/8} 档配置里',
           '同一病因换单位名与配置档位数');
        eq('位移载荷异常（共 3 处位移载荷异常）', '位移载荷异常', '同一病因的计数尾巴');
        eq('目标不可选；另一条同类明细', '目标不可选', '分号聚合外壳');
        eq('样例：「a | b」', '样例：「a', '竖线多条目外壳');
    } catch (e) {
        fails.push('正路径样本抛异常（' + (e && e.message ? e.message : String(e)) + '）');
    }
    try {
        ne('数值不同源：账本与声明不符', '数值越界：超过上限', '不同源 vs 越界');
        ne('伤害缺失：没有落地行', '伤害重复：同一击发两遍', '缺失 vs 重复');
        ne('【嗜血狂刀吸血】不同源', '【青翼蝠王】不同源', '两个不同出口标签');
        const distinct = [
            '不同源：账本与声明', '越界：数值超上限', '缺失：落地行不见',
            '重复：一击两遍', '非法：格式不对', '未落地：宣告了没执行'
        ];
        const keys = new Set(distinct.map(aggNormMsg));
        if (keys.size < 5) {
            fails.push('负路径：6 个明显不同病因只归一成 ' + keys.size + ' 个键（应 ≥ 5）⇒ 归一化疑似退化成恒等映射，聚合棘轮会被洗绿');
        }
        if (typeof aggNormMsg('') !== 'string') fails.push('边界：空串未返回字符串');
        if (typeof aggNormMsg('12345') !== 'string') fails.push('边界：纯数字未返回字符串');
    } catch (e) {
        fails.push('负路径样本抛异常（' + (e && e.message ? e.message : String(e)) + '）');
    }
    return fails;
}
function rottenKey(e) { return e.rule + '|' + normMsg(e.msg); }
function structKey(m) { return m.replace(/\b(?:undefined|null|NaN)\b/g, '◇').replace(/[\u4e00-\u9fa5]+/g, '◆').replace(/\d+/g, '#'); }
function fmtAggBranch(k, s, indent, marker) {
    marker = marker || '⚠️';
    const ss = [...s];
    const structMap = new Map(); // structKey 模板 -> 代表样本（取首次出现）
    for (const m of ss) { const t = structKey(m); if (!structMap.has(t)) structMap.set(t, m); }
    const sset = new Set(structMap.keys());
    const sev = sset.size >= 10 ? '严重黑洞·优先拆' : (sset.size >= 3 ? '需拆' : (sset.size >= 2 ? '观察' : '实例差异·不必拆'));
    const lines = [];
    lines.push(indent + marker + ' ' + k + ' —— ' + s.size + ' 种子病因 [结构模板 ' + sset.size + ' 类] [' + sev + ']');
    if (sset.size >= 3) {
        let i = 0;
        for (const [t, m] of structMap) {
            i++;
            lines.push(indent + '   类' + i + ' [' + t + '] ← 「' + m.slice(0, 50) + (m.length > 50 ? '…' : '') + '」');
        }
    } else if (ss.length) {
        lines.push(indent + '   样本：' + ss.slice(0, 3).map(x => '「' + x.slice(0, 42) + (x.length > 42 ? '…' : '') + '」').join(' / '));
    }
    return lines.join('\n');
}
function computeTeethMaps(evid, branches) {
    const byRuleFp = new Map();   // 证出有牙的分支 (file|rule|fp) -> 证据条数
    const rotten = new Map();     // 对不上号的证据 (规则|归一化msg) -> {rule,msg,n}
    const aggLoad = new Map();    // 聚合型分支 (file|rule|fp) -> 承载的归一化子病因集合
    let totalMsg = 0, parsedMsg = 0;
    for (const e of evid) {
        const cands = branches.filter(b => b.rule === e.rule);
        for (const raw of e.msgs) {
            totalMsg++;
            const msg = stripLoc(raw);
            const hit = findBranchByMsg(cands, msg);
            if (hit) {
                parsedMsg++;
                const k = bittenKeyOf(hit);
                byRuleFp.set(k, (byRuleFp.get(k) || 0) + 1);
                if (!aggLoad.has(k)) aggLoad.set(k, new Set());
                aggLoad.get(k).add(aggNormMsg(msg));
            } else {
                const rk = rottenKey({ rule: e.rule, msg });
                if (!rotten.has(rk)) rotten.set(rk, { rule: e.rule, msg, norm: normMsg(msg), n: 0 });
                rotten.get(rk).n++;
            }
        }
    }
    const aggBranches = [...aggLoad.entries()].filter(([, s]) => s.size >= 2);
    return { byRuleFp, rotten, aggLoad, aggBranches, totalMsg, parsedMsg };
}
const STALE_KINDS = [
    { short: 'VER', re: /判据版本不符|缺少 #META VER/ },
    { short: 'MUTFP', re: /变异表指纹不符|缺少 #META MUTFP/ },
    { short: 'RULEFP', re: /规则文件指纹不符|缺少 #META RULEFP/ },
    { short: 'ENGFP', re: /引擎源码指纹不符|缺少 #META ENGFP/ },
    { short: '覆盖', re: /结果覆盖不全/ },
    { short: '树', re: /变异树已重建但未重跑/ },
];
export function summarizeStale(txt) {
    const lines = String(txt == null ? '' : txt).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const items = lines.filter(l => l.startsWith('·'));
    const kinds = [], detail = [];
    for (const k of STALE_KINDS) {
        const hit = items.find(l => k.re.test(l));
        if (!hit) continue;
        kinds.push(k.short);
        const m = hit.match(/结果侧\s*([0-9a-f]{6,})[，,]\s*当前\s*([0-9a-f]{6,})/i);
        if (m) detail.push(k.short + ' ' + m[1].slice(0, 8) + '≠' + m[2].slice(0, 8));
        else {
            const n = hit.match(/（(\d+)\s*条缺结果块）/);
            detail.push(k.short + ' ' + (n ? '缺' + n[1] + '块' : '不符'));
        }
    }
    return { kinds, detail, text: kinds.join('/') };
}
function checkEvidenceFreshness() {
    const allowStale = process.argv.includes('--allow-stale');
    const reportArgv = [path.join(here, 'mutation-teeth.mjs'), '--report'];
    try {
        execFileSync('node', reportArgv, {
            cwd: path.resolve(here, '..'), encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        return; // 新鲜，放行
    } catch (e) {
        const errTxt = ((e.stdout || '') + '\n' + (e.stderr || '')).trim();
        const stale = summarizeStale(errTxt);
        const fpDetail = stale.detail.filter(d => /FP/.test(d)).slice(0, 2);
        const staleOneLine = '❌ 陈旧点名 ' + stale.kinds.length + ' 项：'
            + (stale.kinds.length ? stale.text : '未能从输出解析出不符项（原始输出见上，勿当作无问题）')
            + (fpDetail.length ? ' —— ' + fpDetail.join(' ') : '');
        if (allowStale && /陈旧|stale|ENGFP|MUTFP/i.test(errTxt)) {
            console.log('  ⚠️ 牙口证据结果已陈旧（引擎/变异表已变），因 --allow-stale 放行——七条断言即便全绿也基于过期证据，须重跑变异树取证刷新');
            console.log('  ' + staleOneLine);
            return;
        }
        console.log('❌ 牙口证据结果已陈旧，须重跑变异树取证刷新 ' + EVIDENCE + '：');
        console.log(errTxt.split('\n').slice(0, 14).map(l => '    ' + l).join('\n'));
        if (stale.detail.length) console.log('   ↳ 陈旧归因：' + stale.detail.join(' / '));
        try {
            const evid = parseEvidence(fs.readFileSync(EVIDENCE, 'utf8')).filter(e => e.mut && e.mut !== '_base' && e.fail > 0);
            const { branches } = scanAllBranches();
            const { aggBranches } = computeTeethMaps(evid, branches);
            const sorted = [...aggBranches].sort((a, b) => b[1].size - a[1].size);
            if (sorted.length) {
                console.log('    [诊断·陈旧证据下仍可用] 聚合型分支（一条指纹承载多种病因，掉任一种都看不出）共 ' + sorted.length + ' 条：');
                for (const [k, s] of sorted.slice(0, 20)) {
                    console.log(fmtAggBranch(k, s, '      ', '·'));
                }
            }
        } catch (_) { /* 证据不可读/结构异常时跳过诊断，不阻断主闸门 */ }
        console.log('    处置：node tests/mutation-teeth.mjs --emit-prep > tests/.mut/prep.sh && bash tests/.mut/prep.sh && node tests/mutation-teeth.mjs --emit-run > tests/.mut/run.sh && bash tests/.mut/run.sh');
        console.log(staleOneLine);
        process.exit(1);
    }
}
function isEvidenceMsgLine(l) {
    return /^(?:@M@)?\s{6,}\[seed=\d+\s+stage=\d+\]/.test(l);
}
function parseEvidence(txt) {
    const lines = txt.split(/\r?\n/);
    const entries = [];
    let curMut = null;
    let inObservations = false;
    for (let i = 0; i < lines.length; i++) {
        const L = lines[i].replace(/^@[SMR]@/, '');
        const mm = L.match(/^#####\s+MUT\s+(\S+)\s+#####/);
        if (mm) { curMut = mm[1]; inObservations = false; continue; }
        if (/^===\s*观察项/.test(L)) { inObservations = true; continue; }
        if (inObservations) {
            if (/^(RESULT:|BASELINE:|STAT:|FP:|#####)/.test(L) || L.trim() === '') inObservations = false;
            else continue;
        }
        const m = L.match(/^(?:❌|⚠️\s|✅|⏭\s)\s*(.+?)\s+pass=(\d+)\s+fail=(\d+)\s+skip=(\d+)/);
        if (!m) continue;
        const msgs = [];
        for (let j = i + 1; j < lines.length && isEvidenceMsgLine(lines[j]); j++) msgs.push(lines[j].replace(/^@M@/, '').trim());
        entries.push({ mut: curMut, rule: m[1], pass: +m[2], fail: +m[3], skip: +m[4], msgs });
        i += msgs.length;
    }
    return entries;
}
function stripLoc(raw) {
    const m = raw.match(/^\[seed=\d+\s+stage=\d+\]\s*(.*)$/);
    return m ? m[1] : raw;
}
function fail(msg) {
    console.log('  ❌ ' + msg);
    return msg;
}
function main() {
    const g = checkWorktreeClean(import.meta.url);
    if (g.dirty) {
        warnIfDirty(g, { label: 'rule-teeth-evidence-selftest', maxShow: 6 });
        console.log('⚠️ 脏树警告：当前工作树非干净，恒空转/假绿/覆盖不足结论作废，请在干净 detached worktree 重跑后再下判定。');
        process.exit(1);
    }
    const normFails = selfCheckAggNorm();
    if (normFails.length) {
        console.log('❌ aggNormMsg 自证失败 ' + normFails.length + ' 处（归一化口径已坏，聚合型判定不可信）：');
        for (const x of normFails) console.log('  · ' + x);
        process.exit(1);
    }
    console.log('· aggNormMsg 自证：归一有效 / 不同病因可分 / 出口标签保住 / 恒等化防护，全过');
    const { files, branches } = scanAllBranches();
    if (!fs.existsSync(EVIDENCE)) {
        console.log('⚠️ [仅本地] 牙口证据链对账跳过：变异树产物 ' + EVIDENCE +
            ' 不存在（被 .gitignore 排除，CI checkout 不含此文件）。');
        console.log('   ⇒ 本项在 CI push 门禁下按「仅本地」处理、不计入红项；本地运行 node tests/mutation-teeth.mjs 生成产物后即全量校验。');
        process.exit(0);
    }
    const txt = fs.readFileSync(EVIDENCE, 'utf8');
    checkEvidenceFreshness();
    const all = parseEvidence(txt);
    const mutBlocks = new Set(all.filter(e => e.mut && e.mut !== '_base').map(e => e.mut));
    const evid = all.filter(e => e.mut && e.mut !== '_base' && e.fail > 0);
    const { byRuleFp, rotten, aggLoad, aggBranches, totalMsg, parsedMsg } = computeTeethMaps(evid, branches);
    const parseRate = totalMsg ? parsedMsg / totalMsg : 0;
    console.log('=== 牙口证据链对账（' + mutBlocks.size + ' 变异体 / ' + evid.length + ' 条有牙证据 / ' +
        totalMsg + ' 条证据 msg ⇒ 证出有牙分支 ' + byRuleFp.size + ' 条，对不上号 ' + rotten.size + ' 条）===');
    const problems = [];
    if (mutBlocks.size < MIN_MUT_BLOCKS) problems.push(fail('变异体块数掉到 ' + mutBlocks.size + '（下限 ' +
        MIN_MUT_BLOCKS + '）⇒ 牙口取证已被裁剪，本自检与牙口结论双双失去地基'));
    if (evid.length < MIN_FAIL_ENTRIES) problems.push(fail('有牙证据条目数掉到 ' + evid.length + '（下限 ' +
        MIN_FAIL_ENTRIES + '）⇒ 变异体大面积证不出牙，取证结果疑似被裁'));
    if (totalMsg < MIN_EVID_MSGS) problems.push(fail('证据 msg 条数掉到 ' + totalMsg + '（下限 ' +
        MIN_EVID_MSGS + '）⇒ 结果文件疑似被截断'));
    if (parseRate < MIN_PARSE_RATE) problems.push(fail('证据可解析率掉到 ' + (parseRate * 100).toFixed(1) +
        '%（' + parsedMsg + '/' + totalMsg + '，下限 ' + (MIN_PARSE_RATE * 100) + '%）⇒ ' +
        '证据与当前规则文件大面积脱节，牙口结论整体可疑，须重跑变异树'));
    const rottenKeys = new Set(rotten.keys());
    const wlKeys = new Set(ROTTEN_WHITELIST.map(w => w.rule + '|' + w.norm));
    for (const k of rottenKeys) {
        if (!wlKeys.has(k)) problems.push(fail('新增对不上号的牙口证据（不在白名单）：' + k +
            ' ⇒ 这条牙口结论在当前代码上无法复现。三选一：改回文案 / 拆掉聚合外壳 / 重跑变异树，**不许静默放行**'));
    }
    for (const k of wlKeys) {
        if (!rottenKeys.has(k)) problems.push(fail('白名单条目已复通：' + k +
            ' ⇒ 它又有指纹可定位了，白名单必须同步收缩，防腐烂条目挂着骗人'));
    }
    if (byRuleFp.size < MIN_TEETH_BITTEN) problems.push(fail('变异树证出有牙的分支掉到 ' + byRuleFp.size +
        ' 条（下限 ' + MIN_TEETH_BITTEN + '）⇒ 牙口取证退化，154 条哨兵的牙口失去证据'));
    const staticRuleNames = new Set(branches.map(b => b.rule).filter(Boolean));
    const evidRuleNames = new Set(evid.map(e => e.rule));
    for (const rn of evidRuleNames) {
        if (!staticRuleNames.has(rn)) problems.push(fail('牙口证据指向的规则已消失：' + rn +
            ' ⇒ 变异树证过它有牙，但当前规则文件里已没有这条规则（被删 / 改名）⇒ 它的牙口结论整体作废'));
    }
    for (const b of BITTEN_BASELINE) {
        const k = bittenKeyOf(b);
        if (!byRuleFp.has(k)) problems.push(fail('运行时有牙但牙口没证过：' + k +
            ' ⇒ 日常样本里它在咬，变异树却没证到它 ⇒ 两套口径已分叉，必有一套是假的'));
    }
    const worstAgg = [...aggBranches].sort((a, b) => b[1].size - a[1].size)[0];
    const aggTotalOver = aggBranches.length > MAX_AGG_BRANCHES;
    const aggPeakOver = worstAgg && worstAgg[1].size > SINGLE_AGG_CAP;
    if (aggTotalOver || aggPeakOver) {
        let why = '聚合型分支';
        if (aggTotalOver) why += '数涨到 ' + aggBranches.length + ' 条（上限 ' + MAX_AGG_BRANCHES + '，棘轮只许收缩）';
        if (aggPeakOver) why += (aggTotalOver ? '；' : '') + '单条聚合度峰值达 ' + worstAgg[1].size
            + ' 种（上限 ' + SINGLE_AGG_CAP + '，堵“合并分支骗过总数”的绕过：把多条并成 1 条超大分支，总数可压到 6 内转绿但黑洞更严重）';
        problems.push(fail(why + ' ⇒ 多种子病因塞进一条指纹，掉其中任何一种都看不出来。须把子病因拆成各自独立的 fail 分支'));
    }
    console.log('  · 证出有牙分支 ' + byRuleFp.size + ' 条（棘轮下限 ' + MIN_TEETH_BITTEN + '）：');
    for (const [k, n] of [...byRuleFp.entries()].sort((a, b) => b[1] - a[1])) {
        console.log('      ✅ ' + k + '  （' + n + ' 条证据）');
    }
    console.log('  · 对不上号的牙口证据 ' + rotten.size + ' 条 / 白名单 ' + ROTTEN_WHITELIST.length + ' 条（棘轮只许收缩）：');
    for (const r of rotten.values()) {
        console.log('      ⚠️ ' + r.rule + '  「' + r.norm.slice(0, 60) + (r.norm.length > 60 ? '…' : '') + '」×' + r.n);
    }
    console.log('  · 聚合型分支（一条指纹承载 ≥2 种子病因 ⇒ 掉其中任何一种都看不出来）' + aggBranches.length +
        ' 条 / 棘轮总数上限 ' + MAX_AGG_BRANCHES + ' / 单条峰值上限 ' + SINGLE_AGG_CAP +
        (worstAgg ? '，最严重 ' + worstAgg[1].size + ' 种：' + worstAgg[0] : '') + '：');
    const sortedAgg = [...aggBranches].sort((a, b) => b[1].size - a[1].size);
    for (const [k, s] of sortedAgg) {
        console.log(fmtAggBranch(k, s, '      '));
    }
    console.log('  · 证据规模：变异体 ' + mutBlocks.size + ' / 有牙证据条目 ' + evid.length + ' / 证据 msg ' + totalMsg +
        '；可解析 ' + parsedMsg + ' 条（' + (parseRate * 100).toFixed(1) + '%）');
    console.log('  · 运行时有牙基线 ' + BITTEN_BASELINE.length + ' 条，其中被牙口证据佐证 ' +
        BITTEN_BASELINE.filter(b => byRuleFp.has(bittenKeyOf(b))).length + ' 条');
    console.log('  · 本自检只做静态证据对账，不跑变异树、不改任何判据、不重录任何证据');
    if (problems.length) {
        console.log('❌ 牙口证据链对账失败（' + problems.length + ' 项）');
        process.exit(1);
    }
    console.log('✅ 牙口证据链对账通过（7 项断言：证据规模 3 / 可解析率 / 腐烂棘轮 / 覆盖面 / 在册 / 运行时交叉验证 / 聚合型棘轮）· ' +
        files.length + ' 规则文件');
    process.exit(0);
}
if (process.argv[1] && /rule-teeth-evidence-selftest\.mjs$/.test(process.argv[1])) main();
