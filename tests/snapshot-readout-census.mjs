#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
export const VER = 'tests/snapshot-readout-census.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const READOUT_WORDS = /有读|仅写|字面量|零出现|引擎旁路|模块侧|真盲区|命中落点|落点|无出口|项|档|键|读 \d|写 \d|L[123]|A 有|B 仅|C 仅|D 零/;
export function readoutRegexes(line) {
    if (!/\.(?:test|match)\s*\(/.test(line)) return [];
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
export function readoutFragments(line) {
    const frags = readoutRegexes(line).map(body => {
        const inner = body.replace(/^\//, '').replace(/\/[gimsuy]*$/, '');
        return inner;
    });
    return frags;
}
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
function selfCheck() {
    const ok = [];
    const check = (name, cond) => ok.push({ name, cond: !!cond });
    const line1 = `    check('K1 真树 A 有读 217 · B 仅写 6', /A 有读 217 · B 仅写 6/.test(line), raw);`;
    check('① 识别写死读数行', readoutRegexes(line1).length >= 1);
    const line2 = `    check('K2 固定输入 1+1=2', /1\\+1=2/.test(x), raw);`;
    check('② 固定输入行不误抓', readoutRegexes(line2).length === 0);
    const line3 = `    check('K3 真实 5 项 · L2 引擎旁路 4 · L3 模块侧 1', /：5 项 · L2 引擎旁路 4/.test(s), raw);`;
    check('③ 数字写法变体识别', readoutRegexes(line3).length >= 1);
    const hits = census([{ file: 'f.mjs', src: line1 + '\n' + line3 }]);
    const realHit = compareReal(hits, '登记表...A 有读 217 · B 仅写 6...');
    check('④a 对得上→稳', realHit[0].realMatched === true);
    check('④b 对不上→疑似漂移', realHit[1].realMatched === false);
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
