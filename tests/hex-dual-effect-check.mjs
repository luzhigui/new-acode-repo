#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/hex-dual-effect-check.mjs V1.1.0';
const FP_RE = /^\[指纹\] seed=(\d+) stage=(\d+) winner=(\S+) rounds=(\d+) allyLoss=(-?\d+(?:\.\d+)?) enemyLoss=(-?\d+(?:\.\d+)?)$/;
export function parseFingerprints(stdout) {
    const out = new Map();
    for (const line of String(stdout || '').split(/\r?\n/)) {
        const m = line.match(FP_RE);
        if (!m) continue;
        out.set(m[1] + ':' + m[2], line.trim());
    }
    return out;
}
export function judge(dual, single) {
    if (dual.size === 0 || single.size === 0) {
        return { fail: true, msg: '指纹行一条都没抓到（STATS 探针可能被改坏或回放没跑起来）' };
    }
    if (dual.size !== single.size) {
        return { fail: true, msg: '两遍场次数不一致：双档 ' + dual.size + ' / 单档 ' + single.size + '（有场次没跑完，结论不可信）' };
    }
    let diff = 0, compared = 0;
    for (const k of dual.keys()) {
        if (!single.has(k)) continue;
        compared++;
        if (single.get(k) !== dual.get(k)) diff++;
    }
    if (compared === 0) return { fail: true, msg: '两遍场次 key 完全不重叠（指纹行格式或口径变了）' };
    if (diff === 0) {
        return { fail: true, msg: '双档与单档逐场结果完全一致（' + compared + ' 场零差异）—— 敌方海克斯"选了、挂上了、但对战局零影响"，双档是摆设' };
    }
    return { fail: false, diff, total: compared };
}
function runReplay(seedList, stageList, enemyHex) {
    const env = {
        ...process.env,
        SEEDS: seedList, STAGES: stageList, STATS: '1', ENEMY_HEX: enemyHex ? '1' : '0'
    };
    const r = spawnSync(process.execPath, [fileURLToPath(new URL('./rules-replay.mjs', import.meta.url))], {
        env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 300000
    });
    if (r.error) throw r.error;
    return parseFingerprints(r.stdout || '');
}
function selftest() {
    const ok = [];
    const bad = [];
    const same = new Map([['1:1', '[指纹] seed=1 stage=1 winner=明教 rounds=10 allyLoss=434.2 enemyLoss=745']]);
    const same2 = new Map([['1:1', '[指纹] seed=1 stage=1 winner=明教 rounds=10 allyLoss=434.2 enemyLoss=745']]);
    const diff2 = new Map([['1:1', '[指纹] seed=1 stage=1 winner=六大派 rounds=12 allyLoss=677.5 enemyLoss=328.8']]);
    (judge(same, same2).fail ? ok : bad).push('全同 → 判红');
    (judge(same, diff2).fail ? bad : ok).push('有差异 → 放行');
    (judge(new Map([['1:1', 'x'], ['1:2', 'y']]), diff2).fail ? ok : bad).push('两遍场次数不一致 → 判红');
    (judge(new Map(), new Map()).fail ? ok : bad).push('零指纹 → 判红');
    ('[指纹] seed=1 stage=1 winner=明教 rounds=10'.match(FP_RE) ? bad : ok).push('缺字段行 → 不认');
    console.log(ok.map(s => '  ✅ ' + s).join('\n'));
    if (bad.length) { console.log(bad.map(s => '  ❌ ' + s).join('\n')); console.log('SELFTEST FAIL'); process.exit(1); }
    console.log('SELFTEST PASS');
}
async function perKey() {
    const fs = await import('node:fs');
    globalThis.fetch = async (url) => {
        const p = fileURLToPath(url);
        return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
    };
    globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    globalThis.window = globalThis;
    globalThis.self = globalThis;
    const cfg = await import('../core/201-config-5v5.js');
    await cfg.loadGameData();
    await cfg.loadHexEnhanceData();
    await import('./_lib/install-mechanics.mjs');
    const { initBattleTeams } = await import('../modules/330-battle-init.js');
    const { SeededRNG } = await import('../infra/102-core-utils.js');
    const { runBattle } = await import('../core/206-battle-runner.js');
    const { CAMP_TYPES } = await import('../infra/106-battle-enums.js');
    const { hasCarryTarget } = await import('../modules/329-buff-tools.js');
    const keys = Object.keys(cfg.CONFIG.BUFFS).sort();
    const combos = (process.env.HE_KEY_COMBOS || '1:1,2:3,1:5').split(',').map(s => {
        const [seed, stage] = s.split(':').map(Number);
        return { seed, stage: stage || 1 };
    });
    const lossOf = (team) => (team || []).reduce((n, u) => {
        if (!u) return n;
        const hp = (u.state && u.state.hp != null) ? u.state.hp : u.hp;
        const max = (u.state && u.state.maxHp != null) ? u.state.maxHp : (u.maxHp || u._baseMaxHp);
        return n + (max != null && hp != null ? Math.max(0, max - hp) : 0);
    }, 0);
    const fpOf = (r) => (r.winner || 'null') + '|' + r.rounds + '|' + lossOf(r.ally).toFixed(1) + '|' + lossOf(r.enemy).toFixed(1);
    const reds = [], warns = [], passed = [], skipped = [];
    for (const key of keys) {
        const def = cfg.CONFIG.BUFFS[key] || {};
        const role = cfg.CONFIG.BUFF_ROLE_REQUIREMENTS && cfg.CONFIG.BUFF_ROLE_REQUIREMENTS[key];
        const keyStats = { applied: 0, diff: 0, combs: 0 };
        const skipReasons = [];
        for (const c of combos) {
            const rng = new SeededRNG(c.seed);
            const { allyTeam, enemyTeam } = initBattleTeams(c.stage, rng);
            if (key === 'carry' && !hasCarryTarget(enemyTeam)) { skipReasons.push('stage' + c.stage + ' 敌方无 carry 位'); continue; }
            if (role && !enemyTeam.some(u => u && u.role === role)) { skipReasons.push('stage' + c.stage + ' 敌方无 ' + role + ' 职业'); continue; }
            const base = runBattle({ ally: allyTeam, enemy: enemyTeam, seed: c.seed, hexPicker: null, enemyHexPicker: null, collectFacts: false });
            let lastStep = null;
            const buff = { key, target: CAMP_TYPES.ENEMY, remaining: 4, name: def.name || key, cols: [1, 2], rows: [1, 2] };
            const r = runBattle({
                ally: allyTeam, enemy: enemyTeam, seed: c.seed, hexPicker: null,
                enemyHexPicker: () => buff, collectFacts: false, onStep: (s) => { lastStep = s; }
            });
            keyStats.combs++;
            const campBuffs = (lastStep && lastStep.enemy && lastStep.enemy._activeBuffs) || [];
            let unitHas = false;
            for (const u of ((lastStep && lastStep.enemy) || [])) {
                if (u && (u._activeBuffs || []).some(b => b && b.key === key)) unitHas = true;
            }
            const applied = campBuffs.some(b => b && b.key === key) || unitHas;
            if (applied) keyStats.applied++;
            const fpBase = fpOf(base), fpKey = fpOf(r);
            if (fpBase !== fpKey) keyStats.diff++;
            else if (!applied) reds.push(`敌方从未挂上 ${key}（stage${c.stage} seed${c.seed}）`);
        }
        if (!keyStats.combs) { skipped.push(key + '（' + [...new Set(skipReasons)].join('；') + '）'); continue; }
        if (keyStats.diff === 0) warns.push(`${key}：${keyStats.combs} 局均无差异（挂上 ${keyStats.applied}/${keyStats.combs}）`);
        else passed.push(`${key}：${keyStats.diff}/${keyStats.combs} 局有差异`);
    }
    console.log('=== 逐条目覆盖（敌方定向挂载 vs 零 buff 基线）===');
    if (passed.length) console.log('  生效：' + passed.join(' ｜ '));
    if (warns.length) console.log('  ⚠ 零差异：' + warns.join(' ｜ '));
    if (skipped.length) console.log('  跳过：' + skipped.join(' ｜ '));
    if (reds.length) {
        for (const r of reds) console.log('  ❌ ' + r);
        console.log('RESULT: FAIL — ' + reds.length + ' 项');
        process.exit(1);
    }
    console.log(`覆盖 ${keys.length} 键：生效 ${passed.length} / 零差异 ${warns.length} / 跳过 ${skipped.length}`);
    console.log('RESULT: PASS');
}
async function main() {
    if (process.argv.includes('--selftest')) return selftest();
    if (process.argv.includes('--keys')) return perKey();
    const seedList = process.env.HE_DUAL_SEEDS || '1,2';
    const stageList = process.env.HE_DUAL_STAGES || '1,4,7';
    console.log('=== 双海克斯效应哨兵：seed=' + seedList + ' stage=' + stageList
        + '（含回放固定追加的定向场次，两遍同口径）===');
    const dual = runReplay(seedList, stageList, true);
    const single = runReplay(seedList, stageList, false);
    let shown = 0;
    for (const k of dual.keys()) {
        const a = dual.get(k), b = single.get(k);
        if (b === undefined) { console.log('  ❌ ' + k + ' 单档口径缺这一场'); continue; }
        if (a !== b && shown < 6) {
            shown++;
            console.log('  差异 ' + k + '\n     双档: ' + a + '\n     单档: ' + b);
        }
    }
    const v = judge(dual, single);
    if (v.fail) { console.log('RESULT: FAIL — ' + v.msg); process.exit(1); }
    console.log('差异场次 ' + v.diff + '/' + v.total + '（说明敌方海克斯实际参与了结算）');
    console.log('RESULT: PASS');
}
main();
