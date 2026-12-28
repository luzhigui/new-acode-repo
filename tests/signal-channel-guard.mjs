export const VER = 'tests/signal-channel-guard.mjs V1.3.0';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
globalThis.fetch = async (url) => {
    const p = fileURLToPath(new URL(url));
    const text = fs.readFileSync(p, 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const SCAN_ONLY = process.argv.includes('--scan');
const SEEDS_N = Number(process.env.SEEDS_N || 6);
const STAGES = [1, 2, 3, 4, 5, 6, 7];
const MIN_EMIT_TOTAL = 500;
const MIN_EMIT_PER_BATTLE = 1;
const KNOWN_SPOTS = new Set(['entries', 'phantomFact']);
const spotHits = new Map();      // 字段名 -> 命中次数
const spotSamples = new Map();   // 字段名 -> 样例 factType
function scanHidingSpots(nodes, depth) {
    if (!Array.isArray(nodes) || depth > 6) return;
    for (const n of nodes) {
        if (!n || typeof n !== 'object') continue;
        const d = n.data;
        if (d && typeof d === 'object') {
            for (const k of Object.keys(d)) {
                const v = d[k];
                if (!v || typeof v !== 'object') continue;
                const inner = Array.isArray(v) ? v : [v];
                let got = 0, sample = '';
                for (const e of inner) {
                    if (e && typeof e === 'object' && e.factType) { got++; if (!sample) sample = String(e.factType); }
                }
                if (got > 0) {
                    spotHits.set(k, (spotHits.get(k) || 0) + got);
                    if (!spotSamples.has(k)) spotSamples.set(k, sample);
                }
            }
        }
        const next = [];
        if (d && Array.isArray(d.entries)) next.push(...d.entries);
        if (d && d.phantomFact) next.push(d.phantomFact);
        if (next.length) scanHidingSpots(next, depth + 1);
    }
}
const problems = [];
const notes = [];
async function main() {
    console.log('=== node 侧信号通道守门 ' + VER + ' ===');
    console.log('--- ⓪ 静态自证（clearAll 契约 + 发射点 + 订阅点）---');
    const contract = await (async () => {
        const m = await import('./_lib/signal-probe.mjs');
        return m.verifyClearAllContract(root);
    })();
    for (const f of Object.keys(contract.files)) {
        const v = contract.files[f];
        console.log('  ' + (v.clearAll !== false ? '✅' : '❌') + ' ' + f + ' ' + JSON.stringify(v));
    }
    for (const r of contract.reasons) { problems.push('⓪ ' + r); console.log('  ❌ ' + r); }
    const signals = [
        { name: 'BEFORE_SELECT_TARGET', src: 'core/247-attack-select-target.js' },
        { name: 'AFTER_SELECT_TARGET', src: null },
        { name: 'BEFORE_DAMAGE_CALC', src: null }
    ];
    for (const s of signals) {
        let emitters = 0;
        const files = walkAll(root).filter(f => /\.(m?js)$/.test(f));
        for (const f of files) {
            const txt = fs.readFileSync(f, 'utf8');
            if (txt.includes('SIGNAL_TYPES.' + s.name)) emitters++;
        }
        if (emitters === 0) problems.push('⓪ 信号 ' + s.name + ' 在主代码里已经没有任何引用（发射点被删）⇒ 相关定向用例的前提已作废');
        else console.log('  ✅ 信号 ' + s.name + ' 在 ' + emitters + ' 个文件里出现（含发射与订阅）');
    }
    if (fs.existsSync(path.join(root, 'core/247-attack-select-target.js'))) {
        const t = fs.readFileSync(path.join(root, 'core/247-attack-select-target.js'), 'utf8');
        const ok = /eventBus\.emit\(SIGNAL_TYPES\.BEFORE_SELECT_TARGET/.test(t);
        console.log('  ' + (ok ? '✅' : '❌') + ' BEFORE_SELECT_TARGET 发射点仍在 core/247-attack-select-target.js（selectAttackTarget 内无条件发射）');
        if (!ok) problems.push('⓪ BEFORE_SELECT_TARGET 发射点消失 ⇒ 第 162 轮那条「通道不通」由假变态真，须立刻重估所有走该信号的分支');
    }
    const { eventBus } = await import('../infra/101-event-bus.js');
    const { SIGNAL_TYPES } = await import('../infra/106-battle-enums.js');
    const { isAliveProbe } = await import('./_lib/signal-probe.mjs');
    console.log('--- ① 探针本体自检（收不到 ⇒ 任何「零触发」结论不可采信）---');
    const selfSig = '__SIGNAL_PROBE_SELFTEST__';
    const alive = isAliveProbe(eventBus, selfSig, 'SIGNAL_CHANNEL_GUARD_SELFTEST');
    console.log('  ' + (alive ? '✅' : '❌') + ' 探针本体' + (alive ? '确认可用（登记姿势正确，总线响应正常）' : '收不到自己发出的自检信号 —— 登记姿势错了或总线被换实例'));
    if (!alive) problems.push('① 探针本体自检不过 ⇒ 本件及所有定向用例的信号计数一律不可采信');
    console.log('--- ② 运行期实证（跨回合存活探针，' + SEEDS_N + ' seed × 7 stage）---');
    const [{ CONFIG, loadGameData, loadHexEnhanceData }, { SeededRNG }, { createRoundStepper },
           { initBattleTeams }, { GlobalStore }] = await Promise.all([
        import('../core/201-config-5v5.js'),
        import('../infra/102-core-utils.js'),
        import('../core/210-battle-round.js'),
        import('../modules/330-battle-init.js'),
        import('../infra/104-global-store.js')
    ]);
    const { tickAndPickBuffs } = await import('./_lib/buff-picker.mjs');
    const { createSignalProbe } = await import('./_lib/signal-probe.mjs');
    await import('./_lib/install-mechanics.mjs');
    await loadGameData();
    await loadHexEnhanceData();
    const MAX_ROUND = CONFIG.MAX_ROUND || 35;
    const probe = createSignalProbe({
        bus: eventBus, SIGNAL_TYPES,
        signal: SIGNAL_TYPES.BEFORE_SELECT_TARGET,
        priority: 9999, key: 'SIGNAL_CHANNEL_GUARD_V1'
    });
    let total = 0, lowSeeds = [], battles = 0;
    for (let seed = 1; seed <= SEEDS_N; seed++) {
        for (const stage of STAGES) {
            const before = probe.count;
            GlobalStore.set('forceXiaoZhao', 'brother');
            const rng = new SeededRNG(seed);
            const { allyTeam, enemyTeam } = initBattleTeams(stage, rng);
            let battleState = {
                ally: allyTeam.map(u => u.clone()), enemy: enemyTeam.map(u => u.clone()),
                round: 1, activeBuffs: [],
                allAllies: allyTeam.map(u => u.clone()), _rng: rng
            };
            battleState.activeBuffs = tickAndPickBuffs([], battleState.ally, battleState.enemy, 1, seed, true);
            let lastStep = null, winner = null;
            while (battleState.round <= MAX_ROUND) {
                for (const step of createRoundStepper(battleState)) {
                    probe.ensure();                 // ★ 躲过每回合 clearAll 的关键一行
                    scanHidingSpots(step.log, 0);   // ④ 顺路普查 fact 藏匿点
                    lastStep = step;
                    if (step.winner) winner = step.winner;
                }
                if (winner || !lastStep) break;
                const nextRoundNo = battleState.round + 1;
                const nextActiveBuffs = tickAndPickBuffs(battleState.activeBuffs, lastStep.ally, lastStep.enemy,
                    battleState.round, seed, battleState.round % 3 === 0);
                battleState = {
                    ally: lastStep.ally.map(u => u.clone()), enemy: lastStep.enemy.map(u => u.clone()),
                    round: nextRoundNo, activeBuffs: nextActiveBuffs,
                    allAllies: battleState.allAllies, _rng: rng
                };
            }
            GlobalStore.set('forceXiaoZhao', null);
            const got = probe.count - before;
            total += got;
            battles++;
            if (got < MIN_EMIT_PER_BATTLE) lowSeeds.push('seed ' + seed + ' stage ' + stage + ' 只收到 ' + got + ' 次（别场动辄上百 ⇒ 探针在该局被非预期清除）');
        }
    }
    console.log('  BEFORE_SELECT_TARGET 合计 ' + total + ' 次（' + battles + ' 场，均 ' + Math.round(total / battles) + ' 次/场）');
    console.log('  探针重登 ' + probe.registrations + ' 次 / ensure 调用 ' + probe.ensureCalls + ' 步 ⇒ '
        + (probe.registrations > 1 ? '确认每回合被 clearAll 清过（这正是第 162 轮读成零触发的原因）' : '尚未观察到跨回合清理'));
    if (total === 0) {
        problems.push('② BEFORE_SELECT_TARGET 在 node 侧零触发 ⇒ 通道真缺口，⑤b 那几条「非样本缺口」结论须重估');
    } else if (total < MIN_EMIT_TOTAL) {
        problems.push('② BEFORE_SELECT_TARGET 总量 ' + total + ' < 下限 ' + MIN_EMIT_TOTAL + ' ⇒ 通道疑似退化，走该信号的取证结论须降级为 UNKNOWN');
    } else if (lowSeeds.length) {
        for (const s of lowSeeds.slice(0, 8)) problems.push('② ' + s + '（单场低于下限 ' + MIN_EMIT_PER_BATTLE + '）');
    } else {
        notes.push('② node 侧 BEFORE_SELECT_TARGET 实发 ' + total + ' 次 ⇒ 第 162 轮疑点乙（怀疑 node 通道不发该信号）本轮证伪：零触发是探针未跨回合重登所致，非产品缺陷');
    }
    console.log('--- ③ fact 藏匿点（phantomFact 是否还在各位扫描器的视野里）---');
    const CHAIN_SRC = path.join(root, 'core/259-attack-group.js');
    if (fs.existsSync(CHAIN_SRC)) {
        const t = fs.readFileSync(CHAIN_SRC, 'utf8');
        const ok = /data:\s*\{[\s\S]{0,400}?phantomFact,/.test(t) || /phantomFact,\s*\n\s*entries:/.test(t);
        console.log('  ' + (ok ? '✅' : '❌') + ' attackFact.data 里仍有 phantomFact 字段（与 entries 并列）');
        if (!ok) problems.push('③ core/259-attack-group.js buildAttackGroup 里找不到 attackFact.data.phantomFact ⇒ 幻影 fact 换了挂点，全仓库扫描口径须同步改');
        else notes.push('③ phantomFact 挂点仍未移位');
    }
    const SCANNERS = [
        { rel: 'tests/fact-emission-census.mjs',         kind: 'fact-input',  why: 'fact 发射普查，全量采集' },
        { rel: 'tests/structural-dead-branch-scan.mjs',  kind: 'fact-input',  why: '结构不可达判定的唯一依据，漏层即误判死代码' },
        { rel: 'tests/rules-replay.mjs',                 kind: 'fact-input',  why: '喂给规则的 facts，少一层即规则恒不命中' },
        { rel: 'tests/fuzz-invariants.mjs',              kind: 'fact-input',  why: '大样本不变量，逐条查 fact 数值' },
        { rel: 'tests/isdead-fix-guard.mjs',             kind: 'fact-input',  why: 'isDead 修复回归护栏' },
        { rel: 'tests/fact-dead-field-scan.mjs',         kind: 'fact-input',  why: '载荷死字段普查（A/B 桶人工复核的上游）' },
        { rel: 'tests/stat-decl-vs-actual-check.mjs',    kind: 'fact-input',  why: '声明 vs 实际账本对照' },
        { rel: 'tests/xiaozhao-brother-leech-case.mjs',  kind: 'fact-input',  why: '兄分支吸血定向取证' },
        { rel: 'tests/mutation-teeth.mjs',               kind: 'static-only', why: '改源码注入变异、只看体检退码，不消费战报' },
        { rel: 'tests/smoke-headless.mjs',               kind: 'static-only', why: '只加载合同与渲染器验证导出，不扫 fact' },
        { rel: 'tests/contract-guard-selftest.mjs',      kind: 'static-only', why: '纯静态自检' }
    ];
    const missLayer = [];
    for (const s of SCANNERS) {
        const p = path.join(root, s.rel);
        if (!fs.existsSync(p)) { problems.push('③ 目标脚本不存在：' + s.rel); continue; }
        const t = fs.readFileSync(p, 'utf8');
        const consumes = /(step\.log|stepLog|walkFacts|collectFacts)/.test(t);
        const ok = t.includes('phantomFact') || t.includes('fact-collect');
        if (s.kind === 'fact-input') {
            console.log('  ' + (ok ? '✅' : '❌') + ' ' + s.rel + (ok ? ' 已认 phantomFact 层' : ' **不认** phantomFact ⇒ 幻影 fact 对它恒不可见'));
            if (!ok) {
                missLayer.push(s.rel);
                problems.push('③ ' + s.rel + '（' + s.why + '）fact 采集没覆盖 data.phantomFact ⇒ 幻影 fact 恒读成零命中，可能误导核销建议');
            }
        } else {
            if (consumes) {
                console.log('  ❌ ' + s.rel + ' 登记为 static-only 却在消费 step.log ⇒ 分类过期');
                problems.push('③ ' + s.rel + ' 登记为 static-only（理由：' + s.why + '）但源码里在消费 step.log ⇒ 分类过期，须改判 fact-input 并补 phantomFact 层');
            } else {
                console.log('  ⚪ ' + s.rel + ' 非 fact 输入（' + s.why + '），豁免');
            }
        }
    }
    if (missLayer.length) {
        console.log('  ★ 本轮漏网 ' + missLayer.length + ' 个：' + missLayer.join(' / '));
    }
    console.log('--- ④a 补采自然流样本（不强制 forceXiaoZhao，防止普查自己以偏概全）---');
    GlobalStore.set('forceXiaoZhao', null);
    let naturalBattles = 0;
    for (let seed = 1; seed <= 3; seed++) {
        for (const stage of STAGES) {
            const rng = new SeededRNG(seed + 500);
            const { allyTeam, enemyTeam } = initBattleTeams(stage, rng);
            let bs = {
                ally: allyTeam.map(u => u.clone()), enemy: enemyTeam.map(u => u.clone()),
                round: 1, activeBuffs: [],
                allAllies: allyTeam.map(u => u.clone()), _rng: rng
            };
            bs.activeBuffs = tickAndPickBuffs([], bs.ally, bs.enemy, 1, seed + 500, true);
            let lastStep = null, winner = null;
            while (bs.round <= MAX_ROUND) {
                for (const step of createRoundStepper(bs)) {
                    scanHidingSpots(step.log, 0);
                    lastStep = step;
                    if (step.winner) winner = step.winner;
                }
                if (winner || !lastStep) break;
                const nextRoundNo = bs.round + 1;
                const nextActiveBuffs = tickAndPickBuffs(bs.activeBuffs, lastStep.ally, lastStep.enemy,
                    bs.round, seed + 500, bs.round % 3 === 0);
                bs = {
                    ally: lastStep.ally.map(u => u.clone()), enemy: lastStep.enemy.map(u => u.clone()),
                    round: nextRoundNo, activeBuffs: nextActiveBuffs,
                    allAllies: bs.allAllies, _rng: rng
                };
            }
            naturalBattles++;
        }
    }
    console.log('  自然流补采 ' + naturalBattles + ' 场完成，与 ② 的 ' + battles + ' 场 brother 样本合并统计');
    console.log('--- ④ fact 藏匿点穷尽性普查（不再假定字段名，逐 key 翻）---');
    const spots = [...spotHits.entries()].sort((a, b) => b[1] - a[1]);
    for (const [k, n] of spots) {
        const known = KNOWN_SPOTS.has(k);
        console.log('  ' + (known ? '✅' : '❌') + ' data.' + k + ' 里藏着 ' + n + ' 条 fact（样例 ' + spotSamples.get(k) + '）'
            + (known ? ' —— 已知挂点，采集已覆盖' : ' —— ★ 第三处藏匿点'));
        if (!known) problems.push('④ 发现新的 fact 藏匿点 data.' + k + '（样例 ' + spotSamples.get(k) + '，共 ' + n + ' 条）⇒ 全仓库扫描口径须再补一层，否则该处 fact 恒读成零命中');
    }
    if (spots.length === 0) {
        console.log('  ❌ 一场都没扫到嵌套 fact ⇒ 普查本身可能没跑起来，结论不可采信');
        problems.push('④ 藏匿点普查零结果 ⇒ 扫描没接上，本段结论不可采信（与 ① 同源的「测量本身先自证」要求）');
    } else {
        notes.push('④ 藏匿点普查覆盖 ' + spots.length + ' 个挂点字段（' + spots.map(s => s[0]).join(' / ')
            + '）⇒ 未见第三处藏匿点，第 163/164 两轮的补层对当前样本是完备的');
    }
    console.log('---------------------------------------------------------');
    if (problems.length === 0) {
        console.log('✅ 信号通道守门通过：探针本体可用、clearAll 契约在位、node 侧 ' + SIGNAL_TYPES.BEFORE_SELECT_TARGET
            + ' 实发 ' + total + ' 次 ⇒ 走该信号的定向用例具备取证能力');
        if (SCAN_ONLY) console.log('（--scan 模式：只打印计数，不做棘轮断言）');
        process.exit(0);
    }
    console.log('❌❌ 信号通道守门失败 ' + problems.length + ' 条：');
    for (const p of problems) console.log('   · ' + p);
    if (SCAN_ONLY) { console.log('（--scan 模式：只打印，不改退码）'); process.exit(0); }
    process.exit(1);
}
function walkAll(dir) {
    const out = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (ent.name === 'node_modules' || ent.name === '.mut' || ent.name === '.git') continue;
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) out.push(...walkAll(p));
        else out.push(p);
    }
    return out;
}
main().catch(e => { console.error('❌ 信号通道守门异常：', e); process.exit(1); });
