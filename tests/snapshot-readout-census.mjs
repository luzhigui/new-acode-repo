#!/usr/bin/env node
// tests/snapshot-readout-census.mjs | V1.0.0 | 2026-12-17（看板 #211）
// 咬什么：观察桶 case（*-case.mjs）里有一类断言把「真树读数」写死成正则字面量——
//   A 有读 217 · B 仅写 6、L2 引擎旁路 3 · L3 模块侧 2、命中落点 12 项……这些数字随
//   core/modules 的主代码改动（如状态查询收编 isUntargetable/isImmuneTo/isControlled）自然
//   漂移。#210 已坐实 370/371/372 三 case 因此变红并重录；但没人系统盘点「还有多少条
//   同类写死读数断言正处漂移」——run-all 里另有 357/359/360/361 四桶红着，就是这个病。
//
// ★ 为什么不判红：这是一台只读普查仪，输出「写死读数断言清单 + 真树实测对照 + 漂移名单」，
//   给人逐条决定「重录读数」还是「判据真被改」。判红只会把观测闸门永远挂红。改每份 case
//   的读数由人拍板（纯 tests/ 读数字符串 + 版本，判据/退码口径不许动）。
//
// 三项查法（全部静态读源码，不跑引擎回放）：
//   ① 扫 tests/*-case.mjs 里形如 check('...N 项 / L2 x / A 有读 y...', /写死数字的正则/) 的断言行
//      —— 用「正则字面量里含 \d 或具体数字」+「断言标题/正则含真树读数词（项/档/有读/仅写/旁路/落点…）」识别。
//   ② 每条标注：文件:行号 + 断言名 + 写死的读数片段（原文截断）。
//   ③ --real（可选）：spawnSync 跑一次 coverage-ledger.mjs，把写死读数片段拿到真树输出里
//      逐条 includes 比对，对不上的标「⚠ 疑似漂移」。不跑引擎、不依赖回放产物。
//
// 咬牙自证（--selftest，全离线夹具）：
//   ① 识别器能抓「写死读数」行 ② 不抓纯固定输入夹具行（反例） ③ 数字写法变体（中文数字/空格）识别
//   ④ --real 对照能判「对得上→稳 / 对不上→漂移」 ⑤ 咬牙：把一条夹具读数改掉⇒漂移名单显形。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

export const VER = 'tests/snapshot-readout-census.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// 真树读数特征词：标题或正则里出现这些词 + 数字，才算「写死真树读数」断言
const READOUT_WORDS = /有读|仅写|字面量|零出现|引擎旁路|模块侧|真盲区|命中落点|落点|无出口|项|档|键|读 \d|写 \d|L[123]|A 有|B 仅|C 仅|D 零/;

// 从一段源码里抽出「写死读数的正则字面量」。
// 只认真正接在 .test(/.match( 前的 /.../（断言体），不把标题字符串里的「/」误当定界符
// （如 '39 键 / 白名单 20 / permanent 11' 这种常量说明不是写死读数断言）。
// 跨行 check 也能抓：正则与 .test( 在同一行即可，check 名在上一行由 census 回溯。
export function readoutRegexes(line) {
    if (!/\.(?:test|match)\s*\(/.test(line)) return [];
    // 排除源码自检：匹配对象是 cl/win/src/源码文本变量，不是 coverage-ledger 真树输出。
    if (/\.\s*(?:test|match)\s*\(\s*(?:cl|win|src|source|code|realSrc|clText)\b/.test(line)) return [];
    const found = [];
    const re = /\/(?:\\.|[^/\n])+\/[gimsuy]*(?=\s*\.\s*(?:test|match)\s*\()/g;
    let m;
    while ((m = re.exec(line)) !== null) {
        const body = m[0];
        if (/\\d|\d/.test(body) && READOUT_WORDS.test(line)) found.push(body);
    }
    return found;
}

// 抽「数字串」用于真树对照：把正则里的 \d / \d+ 还原成通配，其余数字取字面，
// 实际对照用「把正则当正则去真树输出里 find 一段能匹配的句子」——这里只取可读片段。
export function readoutFragments(line) {
    const frags = readoutRegexes(line).map(body => {
        // 去掉首尾 / 与 flags，得到可读片段；\d 保留为 \d 供调用方转正则
        const inner = body.replace(/^\//, '').replace(/\/[gimsuy]*$/, '');
        return inner;
    });
    return frags;
}

// 纯函数：输入 caseSources = [{ file, src }]，输出写死读数断言行清单。
// 跨行 check 支持：正则所在行往上回溯最多 3 行找 check('断言名'。
export function census(caseSources) {
    const hits = [];
    for (const { file, src } of caseSources) {
        const lines = String(src).split(/\r?\n/);
        lines.forEach((line, i) => {
            const frags = readoutFragments(line);
            if (!frags.length) return;
            let name = null;
            for (let j = i; j >= Math.max(0, i - 3); j--) {
                const nameM = lines[j].match(/check\(\s*['"]([^'"]+)['"]/);
                if (nameM) { name = nameM[1]; break; }
            }
            // 非 check(...) 条目（如数组里的 [名, 正则] 固定输入夹具）不是真树读数断言，跳过。
            if (name === null) return;
            hits.push({
                file,
                line: i + 1,
                name,
                frags,
                raw: line.trim().slice(0, 180),
            });
        });
    }
    return hits;
}

// 真树对照：把片段里的 \d+ /\d 当正则，去 realOutput 里 find 一段。命中=稳，未命中=疑似漂移。
export function compareReal(hits, realOutput) {
    return hits.map(h => {
        const matched = h.frags.some(frag => {
            try {
                return new RegExp(frag).test(realOutput);
            } catch {
                return false;
            }
        });
        return { ...h, realMatched: matched };
    });
}

function collectCaseSources() {
    const dir = path.join(ROOT, 'tests');
    const files = fs.readdirSync(dir).filter(f => f.endsWith('-case.mjs')).sort();
    return files.map(f => ({ file: f, src: fs.readFileSync(path.join(dir, f), 'utf8') }));
}

function realOutput() {
    const r = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs')], { encoding: 'utf8', cwd: ROOT });
    return (r.stdout || '') + (r.stderr || '');
}

function main() {
    const useReal = process.argv.includes('--real');
    const sources = collectCaseSources();
    let hits = census(sources);
    if (useReal) hits = compareReal(hits, realOutput());
    const drifted = useReal ? hits.filter(h => !h.realMatched) : [];

    console.log(`=== 写死读数断言普查 V1.0.0（只读，不判红）===`);
    console.log(`扫描 ${sources.length} 个 *-case.mjs → 写死读数断言行 ${hits.length} 条`);
    for (const h of hits) {
        const tag = useReal ? (h.realMatched ? '✓稳' : '⚠疑似漂移') : '·';
        console.log(`  ${tag} ${h.file}:${h.line}  ${h.name.slice(0, 40)}`);
        console.log(`        ${h.raw}`);
    }
    if (useReal) {
        console.log(`--- 疑似漂移 ${drifted.length} 条（真树实测对不上写死读数，待逐条定性：重录 or 判据被改）---`);
        for (const h of drifted) console.log(`  ⚠ ${h.file}:${h.line} ${h.name.slice(0, 50)}`);
    } else {
        console.log(`· 加 --real 跑一次 coverage-ledger 做真树实测对照（不跑引擎回放）。`);
    }
    console.log(`✅ RESULT: 普查完成，只报不判红。`);
}

// ---------- 自证夹具 ----------
function selfCheck() {
    const ok = [];
    const check = (name, cond) => ok.push({ name, cond: !!cond });

    // ① 识别写死读数行
    const line1 = `    check('K1 真树 A 有读 217 · B 仅写 6', /A 有读 217 · B 仅写 6/.test(line), raw);`;
    check('① 识别写死读数行', readoutRegexes(line1).length >= 1);
    // ② 反例：纯固定输入（无真树读数词）不抓
    const line2 = `    check('K2 固定输入 1+1=2', /1\\+1=2/.test(x), raw);`;
    check('② 固定输入行不误抓', readoutRegexes(line2).length === 0);
    // ③ 数字写法变体：L2 引擎旁路 3 / 中文 N 项
    const line3 = `    check('K3 真实 5 项 · L2 引擎旁路 4 · L3 模块侧 1', /：5 项 · L2 引擎旁路 4/.test(s), raw);`;
    check('③ 数字写法变体识别', readoutRegexes(line3).length >= 1);
    // ④ 真树对照：对得上/对不上
    const hits = census([{ file: 'f.mjs', src: line1 + '\n' + line3 }]);
    const realHit = compareReal(hits, '登记表...A 有读 217 · B 仅写 6...');
    check('④a 对得上→稳', realHit[0].realMatched === true);
    check('④b 对不上→疑似漂移', realHit[1].realMatched === false);
    // ⑤ 咬牙：夹具读数改成真树里没有的数字 ⇒ 漂移名单显形
    const line5 = `    check('K5 真树落点 999 项', /落点 999 项/.test(line), raw);`;
    const hit5 = compareReal(census([{ file: 'g.mjs', src: line5 }]), '真树落点 12 项');
    check('⑤ 咬牙：改读数⇒漂移显形', hit5.length === 1 && hit5[0].realMatched === false);

    const pass = ok.filter(x => x.cond).length;
    const fail = ok.length - pass;
    for (const x of ok) console.log(`  ${x.cond ? '✅' : '❌'} ${x.name}`);
    console.log(`${fail ? '❌' : '✅'} RESULT: 自证 ${pass}/${ok.length}${fail ? `，${fail} 条不成立` : ''}`);
    process.exitCode = fail ? 1 : 0;
}

if (process.argv.includes('--selftest')) selfCheck();
else main();
