import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
const REPO = fileURLToPath(new URL('..', import.meta.url));
export const VER = 'tests/spider-tier-leap-guard.mjs V1.1.2';
// V1.1.2 | 2026-12-30 同步拆文件：decideSpiderTier 主实现改从 modules/380 读，调用点合并 modules/323 一起核对
export function checkCallSiteArity(src) {
    const text = String(src || '');
    const sig = /function\s+decideSpiderTier\s*\(([^)]*)\)/.exec(text);
    if (!sig) return ['找不到 decideSpiderTier 函数签名 ⇒ 无法核对调用点'];
    const count = (s) => s.split(',').map(x => x.trim()).filter(Boolean).length;
    const want = count(sig[1]);
    const fails = [];
    let calls = 0;
    for (const m of text.matchAll(/decideSpiderTier\s*\(([^)]*)\)/g)) {
        if (text.slice(Math.max(0, m.index - 12), m.index).includes('function')) continue; // 跳过定义本身
        calls++;
        const got = count(m[1]);
        const line = text.slice(0, m.index).split('\n').length;
        if (got !== want) fails.push('④ 调用点 L' + line + ' 传了 ' + got + ' 个参数，函数签名要 ' + want
            + ' 个 ⇒ 改签名后漏改调用点，hpAfter 会接到错误位置（静默失真，非语法错）');
    }
    if (!calls) fails.push('④ 一个 decideSpiderTier 调用点都没抓到 ⇒ 取样面塌陷，不许把「没查」当「没问题」');
    return fails;
}
const TIER_SRC = 'modules/380-xiaozhao-brother-helpers.js';
const CALLER_SRC = 'modules/323-elite-mingjiao-xiaozhao-brother.js';
const CONTENT = 'content/001-game-data.json';
function readThresholds() {
    let raw;
    try {
        raw = JSON.parse(readFileSync(join(REPO, CONTENT), 'utf8'));
    } catch (e) {
        return { error: '读不到内容表 ' + CONTENT + '：' + e.message };
    }
    const walk = (o, path) => {
        let cur = o;
        for (const k of path) {
            if (!cur || typeof cur !== 'object' || !(k in cur)) return undefined;
            cur = cur[k];
        }
        return cur;
    };
    let p = walk(raw, ['characters', '小昭', 'skills', 'spiderFly', 'params']);
    if (!p) {
        const skills = walk(raw, ['characters', '小昭', 'skills']);
        const arr = Array.isArray(skills) ? skills : Object.values(skills || {});
        const hit = arr.find(s => s && (s.id === 'spiderFly' || s.name === '飞天' || s.key === 'spiderFly'));
        p = hit && hit.params;
    }
    if (!p || !Array.isArray(p.hpThresholds) || p.hpThresholds.length === 0) {
        return { error: '内容表里找不到 小昭.spiderFly.params.hpThresholds（结构变了，先修本守卫）' };
    }
    return { hpThresholds: p.hpThresholds.slice(), maxTriggers: p.maxTriggers };
}
function readTierChain(src) {
    const start = src.indexOf('function decideSpiderTier');
    if (start < 0) return { error: '在 ' + TIER_SRC + ' 里找不到 function decideSpiderTier' };
    const end = src.indexOf('\n}', start);
    const body = src.slice(start, end < 0 ? undefined : end);
    const order = [];
    const re = /return\s+'([A-Za-z0-9_]+)'/g;
    let m;
    while ((m = re.exec(body)) !== null) order.push(m[1]);
    if (!order.length) return { error: 'decideSpiderTier 里没抓到任何 return 档位字面量' };
    const sig = /function\s+decideSpiderTier\s*\(([^)]*)\)/.exec(body);
    const params = sig ? sig[1].split(',').map(s => s.trim()).filter(Boolean) : [];
    const hasBeforeInfo = /\b(hpBefore|dmg|beforeHp|incomingDmg)\b/.test(body)
        || params.some(p => /hpBefore|dmg|before/i.test(p));
    return { order, params, hasBeforeInfo, body };
}
function severityRank(tier, thresholds) {
    if (tier === 'death') return 0;                     // 最严重
    const n = parseFloat(tier);
    if (Number.isFinite(n)) {
        const th = thresholds.find(t => Math.round(t * 100) === Math.round(n)) ?? n / 100;
        return 1 + th;                                   // 0.4 → 1.4，0.7 → 1.7（越小越严重）
    }
    return 99;
}
function decideByChain(state, maxHp, hpAfter, thresholds, order) {
    for (const tier of order) {
        if (tier === 'death') {
            if (!state._spiderTriggeredDeath && hpAfter <= 0) return 'death';
            continue;
        }
        const n = parseFloat(tier);
        const th = thresholds.find(t => Math.round(t * 100) === Math.round(n)) ?? n / 100;
        const flag = '_spiderTriggered' + tier;
        if (!state[flag] && hpAfter <= maxHp * th) return tier;
    }
    return null;
}
function runGuard({ chain, thresholds, verbose = false }) {
    const fails = [];
    const notes = [];
    const ranks = chain.order.map(t => severityRank(t, thresholds));
    let orderOk = true;
    for (let i = 1; i < ranks.length; i++) {
        if (ranks[i] < ranks[i - 1]) orderOk = false;
    }
    if (!orderOk) {
        fails.push('① 判定序列不是「严重度降序」：实际 ' + chain.order.join(' → ')
            + '（' + ranks.map(r => r.toFixed(2)).join(' / ') + '）。'
            + '升序 + 只吃 hpAfter ⇒ 一击致命会被最轻的档先接住，致死档永远轮不到');
    } else {
        notes.push('① 判定序列按严重度降序（' + chain.order.join(' → ') + '）');
    }
    if (!chain.hasBeforeInfo) {
        fails.push('② decideSpiderTier 的入参/函数体都没有「受击前血量」信息（现为 ' + chain.params.join(', ')
            + '）：hpAfter=0 与 hpAfter=1 无从区分谁该走致死档 ⇒ 无法判定「本击是否致死」');
    } else {
        notes.push('② 判定函数能还原受击前血量（入参含 ' + chain.params.join(', ') + '）');
    }
    const maxHp = 400;
    const leaps = [];
    const reasonable = [];
    let sampled = 0;
    const untouchedWorstThreshold = () => {
        const nums = thresholds.slice().sort((a, b) => a - b);
        return nums[0];
    };
    const worstTh = untouchedWorstThreshold();
    for (let pct = 1; pct <= 100; pct++) {          // 受击前血量占最大生命百分比
        const hpBefore = Math.round(maxHp * pct / 100);
        for (let dmg = 1; dmg <= hpBefore; dmg++) { // 伤害 1..hpBefore（含致死）
            const hpAfter = hpBefore - dmg;
            if (hpAfter > 0) continue;              // 只看致死击
            sampled++;
            const got = decideByChain({}, maxHp, hpAfter, thresholds, chain.order);
            const isLeap = (hpBefore / maxHp) <= worstTh;
            if (isLeap && got !== 'death') leaps.push({ hpBefore, dmg, pct, got });
            else if (!isLeap && got !== null) reasonable.push({ hpBefore, dmg, pct, got });
        }
    }
    if (leaps.length) {
        const minPct = Math.min(...leaps.map(l => l.pct));
        const maxPct = Math.max(...leaps.map(l => l.pct));
        const gotSet = [...new Set(leaps.map(l => l.got))].join('/');
        fails.push('③ 跨档致死缺口：' + leaps.length + ' 个合成样本被判成 ' + gotSet + ' 档而非 death 档'
            + '（受击前血量 ' + minPct + '%–' + maxPct + '%，即已在 ' + (worstTh * 100) + '% 线上或之下，'
            + '跳过该档直接归零）。例：受击前 ' + leaps[0].hpBefore + '（' + leaps[0].pct + '%）、伤害 '
            + leaps[0].dmg + ' ⇒ 返回 ' + leaps[0].got + '（应 death）⇒ 该击直接打死，'
            + '最严重档与致死档（结茧）都不执行');
    } else {
        const gotDist = [...new Set(reasonable.map(r => String(r.got)))].sort().join('/') || 'null';
        notes.push('③ 合成穷举 ' + sampled + ' 个致死击，跨档形态（受击前已在线下）全部正确判 death'
            + '（另有 ' + reasonable.length + ' 个「从阈值之上一次打死」的非跨档样本，实际判为 ' + gotDist
            + '；本守卫不对此类选档拍板）');
    }
    if (verbose) for (const n of notes) console.log('  ✅ ' + n);
    return { fails, notes, sampled };
}
function selfTest() {
    const th = [0.7, 0.4];
    const bad = { order: ['70', '40', 'death'], params: ['state', 'maxHp', 'hpAfter', 'fp'], hasBeforeInfo: false, body: '' };
    const good = { order: ['death', '40', '70'], params: ['state', 'maxHp', 'hpBefore', 'hpAfter', 'fp'], hasBeforeInfo: true, body: '' };
    let err = 0;
    const b = runGuard({ chain: bad, thresholds: th });
    if (b.fails.length !== 3) { console.log('✗ 自检失败：「升序 + 无 hpBefore」应命中 3 条，实际 ' + b.fails.length); err++; }
    const g = runGuard({ chain: good, thresholds: th });
    if (g.fails.length !== 0) { console.log('✗ 自检失败：「降序 + 有 hpBefore」应全过，实际 ' + g.fails.length); err++; }
    const half = { order: ['death', '40', '70'], params: ['state', 'maxHp', 'hpAfter'], hasBeforeInfo: false, body: '' };
    const h = runGuard({ chain: half, thresholds: th });
    if (h.fails.length !== 1) { console.log('✗ 自检失败：「降序但无 hpBefore」应只命中 1 条，实际 ' + h.fails.length); err++; }
    const OLD_SRC = [
        'function decideSpiderTier(state, maxHp, hpAfter, fp) {',
        "    if (!state._spiderTriggered70 && hpAfter <= maxHp * fp.hpThresholds[0]) return '70';",
        "    if (!state._spiderTriggered40 && hpAfter <= maxHp * fp.hpThresholds[1]) return '40';",
        "    if (!state._spiderTriggeredDeath && hpAfter <= 0) return 'death';",
        '    return null;',
        '}',
        '// 后面还有别的代码：验证函数体截取不越界'
    ].join('\n');
    const FIXED_SRC = [
        'function decideSpiderTier(state, maxHp, hpBefore, hpAfter, fp) {',
        "    if (!state._spiderTriggeredDeath && hpBefore > 0 && hpAfter <= 0) return 'death';",
        "    if (!state._spiderTriggered40 && hpAfter <= maxHp * fp.hpThresholds[1]) return '40';",
        "    if (!state._spiderTriggered70 && hpAfter <= maxHp * fp.hpThresholds[0]) return '70';",
        '    return null;',
        '}'
    ].join('\n');
    try {
        const cOld = readTierChain(OLD_SRC);
        const cFix = readTierChain(FIXED_SRC);
        if (cOld.error || cFix.error) {
            console.log('✗ 自检失败：真源码样本抽取器报错 ' + (cOld.error || cFix.error)); err++;
        } else {
            const fOld = runGuard({ chain: cOld, thresholds: th }).fails;
            const fFix = runGuard({ chain: cFix, thresholds: th }).fails;
            if (!fOld.length || !fOld.some(x => x.includes('跨档致死缺口'))) {
                console.log('✗ 自检失败：现状真源码竟没报跨档致死缺口 ⇒ 守卫把真缺陷洗绿了'); err++;
            }
            if (fFix.length) {
                console.log('✗ 自检失败：按验收口径修好的真源码仍报 ' + fFix.length + ' 处（' + fFix[0] + '）'); err++;
            }
            if (cOld.order.join() !== '70,40,death' || cFix.order.join() !== 'death,40,70') {
                console.log('✗ 自检失败：真源码判定序列抽取错位'); err++;
            }
        }
    } catch (e) {
        console.log('✗ 自检失败：真源码正负路径抛异常 ' + (e && e.message ? e.message : String(e))); err++;
    }
    const ARITY_OK = [
        'function decideSpiderTier(state, maxHp, hpAfter, fp) {',
        '    return null;',
        '}',
        'const a = decideSpiderTier(s, m, hpAfter, fp);',
        'const b = decideSpiderTier(s, m, hpAfter, fp);'
    ].join('\n');
    const ARITY_BAD = ARITY_OK.replace('function decideSpiderTier(state, maxHp, hpAfter, fp)',
        'function decideSpiderTier(state, maxHp, hpBefore, hpAfter, fp)');
    if (checkCallSiteArity(ARITY_OK).length) { console.log('✗ 自检失败：签名与两个调用点一致竟报 ④ ⇒ 假红'); err++; }
    const aBad = checkCallSiteArity(ARITY_BAD);
    if (aBad.length !== 2 || !aBad.every(x => x.includes('④ 调用点'))) {
        console.log('✗ 自检失败：改了签名漏改两个调用点竟没被逐一点名，实际 ' + aBad.length + ' 条'); err++;
    }
    if (!checkCallSiteArity('// 没有函数也没有调用').length) {
        console.log('✗ 自检失败：取样面空了竟没报 ④ ⇒ 把「没查」当「没问题」'); err++;
    }
    const gNotes = runGuard({ chain: good, thresholds: th }).notes;
    if (!gNotes.some(n => n.includes('实际判为')) || gNotes.some(n => n.includes('按 70 档接住'))) {
        console.log('✗ 自检失败：③ 结论文案回潮成写死档位或没如实报分布'); err++;
    }
    console.log(err ? '\n❌ 自检未通过 ' + err + ' 例（守卫判定逻辑本身坏了，结论一律不作数）'
        : '\n✅ 自检全部通过（三条判据 + 手搓链 3 例 + 真源码正负 2 例 + 签名护栏/文案 3 例）');
    return err ? 1 : 0;
}
function main() {
    if (process.argv.includes('--self-test')) return selfTest();
    const th = readThresholds();
    if (th.error) { console.log('⚠ 守卫前提失效：' + th.error); return 2; }
    const srcArg = process.argv.find(a => a.startsWith('--src='));
    const srcRel = srcArg ? srcArg.slice('--src='.length) : TIER_SRC;
    if (srcArg) console.log('⚙ 注入源码副本（仅验证用，结论不代表当前主代码）：' + srcRel);
    let src;
    try {
        src = readFileSync(srcArg ? resolve(REPO, srcRel) : join(REPO, TIER_SRC), 'utf8');
    } catch (e) {
        console.log('⚠ 守卫前提失效：读不到 ' + srcRel + '：' + e.message);
        return 2;
    }
    const chain = readTierChain(src);
    if (chain.error) { console.log('⚠ 守卫前提失效：' + chain.error); return 2; }
    const guard = runGuard({ chain, thresholds: th.hpThresholds, verbose: true });
    let aritySrc = src;
    if (!srcArg) {
        try {
            aritySrc = src + '\n' + readFileSync(join(REPO, CALLER_SRC), 'utf8');
        } catch (e) {
            console.log('⚠ 守卫前提失效：读不到调用点文件 ' + CALLER_SRC + '：' + e.message);
            return 2;
        }
    }
    const fails = guard.fails.concat(checkCallSiteArity(aritySrc));
    const notes = guard.notes;
    console.log('\n飞天三档跨档判定守卫（阈值 ' + th.hpThresholds.map(t => (t * 100) + '%').join(' / ')
        + '，判定序列 ' + chain.order.join(' → ') + '）');
    if (fails.length) {
        console.log('❌ 发现 ' + fails.length + ' 处问题（跨档判定 / 签名同步；机械静态判定，未改主代码）：');
        for (const f of fails) console.log('  ❌ ' + f);
        console.log('\n处置：按本守卫 --self-test 的验收口径改 decideSpiderTier（判定序列按严重度降序'
            + ' + 入参补受击前血量，本击致死优先）；改完可用 --src=<副本> 在不碰主代码的前提下先验证本守卫转 0。'
            + '三条判据与阈值来源均不动，不需要放宽任何标准。');
        return 1;
    }
    console.log('✅ 飞天三档跨档判定合规：' + notes.join('；'));
    return 0;
}
process.exit(main());
