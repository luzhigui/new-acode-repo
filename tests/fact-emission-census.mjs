globalThis.fetch = async (url) => {
    const { fileURLToPath } = await import('node:url');
    const { readFileSync } = await import('node:fs');
    const p = fileURLToPath(new URL(url));
    const text = readFileSync(p, 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, loadGameData, loadHexEnhanceData } from '../core/201-config-5v5.js';
import { SeededRNG } from '../infra/102-core-utils.js';
import { createRoundStepper } from '../core/210-battle-round.js';
import { initBattleTeams } from '../modules/330-battle-init.js';
import { tickAndPickBuffs } from './_lib/buff-picker.mjs';
import { FACT_TYPES } from '../infra/106-battle-enums.js';
import { FACT_SPECS } from '../infra/107-fact-contract.js';
import { judgeSample, checkThreshold, selfCheck } from './_lib/sample-sufficiency.mjs';
const VER = 'tests/fact-emission-census.mjs V1.8.0';
import { normalizeForces, resetForces } from './_lib/forced-case-normalize.mjs';
const DIRECTED_CASES = [
    { seed: 9, stage: 2, force: 'brother' },
    { seed: 1, stage: 7, force: 'brother' },
    { seed: 23, stage: 1, force: 'brother' },
    { seed: 22, stage: 1, force: 'brother' },
    { seed: 20, stage: 1, force: 'brother' },
    { seed: 8, stage: 1, force: 'sister' },
    { seed: 8, stage: 5, force: 'sister' },
    { seed: 8, stage: 6, force: 'sister' }
];
const NON_SAMPLE_SPECS = new Map([
    ['spiderDeadTarget', '蛛袭时目标已死才发；发射点 modules/302-elite-skills.js L225，'
        + '判据读目标池过滤式里的 u.alive（目标死亡才进），属收尾帧竞态；'
        + '第 161 轮已由 tests/spider-dead-target-case.mjs 实证：349 次进入目标池 / SPIDER_DEAD_TARGET 恒 0 次'
        + ' ⇒ 静态不可达成立（过滤式含 u.alive 且中途无人改 alive），可提核销']
]);
const DIRECTED_COVERED_SPECS = new Map([
    ['xinHunDeath', '宋青书新婚阵亡时序，modules/310-elite-sixsects-songqingshu.js L226；'
        + '第 161 轮复核 tests/xinhun-death-targeted-case.mjs 段二（钳血 10 场 @ stage 4）实测：'
        + 'XIN_HUN 触发 5 次 / XIN_HUN_DEATH 命中 5 次 ⇒ 链条成立，挂账一的「XIN_HUN 时序核销」应撤销'],
    ['xiaoZhaoHorse', 'HORSE_FORMATION 在发射单位自身 _permanentBuffs 里才召（外部团队 buff 不算）；'
        + '发射点 modules/323-elite-mingjiao-xiaozhao-brother.js L249，判据读 isXiaoZhaoBrother 单位的'
        + 'state._permanentBuffs，永久 buff 唯一入口 addPermanentBuff（modules/302-elite-skills.js L258）'
        + '门槛同为 isXiaoZhaoBrother ⇒ 取证通道 forceXiaoZhao=brother 现成；'
        + '第 165 轮由 tests/xiaozhao-horse-carry-case.mjs 定向实证：140 场全前置就绪 454 次 / 命中 211 次'
        + '（spawnChance 0.7）⇒ 活发射点，原「需变异树」的定性作废'],
    ['xiaoZhaoCarryApply', 'CARRY 在发射单位自身 _permanentBuffs 里才挂（外部团队 buff 不算）；'
        + '发射点同文件 L274，判据同上读 isXiaoZhaoBrother 单位的 state._permanentBuffs，'
        + '取证通道 forceXiaoZhao=brother 现成；'
        + '同上定向实证：140 场全前置就绪 167 次 / 命中 101 次 ⇒ 活发射点，原「需变异树」的定性作废'],
]);
const MIN_BATTLES = 180;
const MIN_FACTS = 60000;
const argv = process.argv.slice(2);
const JSON_ONLY = argv.includes('--json');
const N_SEEDS = Number(process.env.SEEDS_N || (argv.includes('--seeds') ? argv[argv.indexOf('--seeds') + 1] : 30));
const SEEDS = Array.from({ length: N_SEEDS }, (_, i) => i + 1);
const STAGES = [1, 2, 3, 4, 5, 6, 7];
const MAX_ROUND = CONFIG.MAX_ROUND || 35;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
function hasField(fact, rf) {
    if (fact[rf] !== undefined) return true;
    if (fact.data && fact.data[rf] !== undefined) return true;
    return false;
}
function* walkFacts(nodes) {
    for (const n of (nodes || [])) {
        if (!n || typeof n !== 'object') continue;
        if (n.factType) yield n;
        if (n.data && n.data.phantomFact) yield* walkFacts([n.data.phantomFact]);
        const inner = (n.data && Array.isArray(n.data.entries)) ? n.data.entries
            : (Array.isArray(n.entries) ? n.entries : null);
        if (inner) yield* walkFacts(inner);
    }
}
function readDirFiles(dir) {
    let files = [];
    try { files = readdirSync(dir); } catch { return []; }
    const out = [];
    for (const f of files) {
        if (!f.endsWith('.js')) continue;
        try { out.push({ p: join(dir, f), txt: readFileSync(join(dir, f), 'utf8') }); } catch {}
    }
    return out;
}
function countHits(files, re) {
    let n = 0;
    for (const f of files) { const m = f.txt.match(new RegExp(re.source, 'g')); if (m) n += m.length; }
    return n;
}
function engineEmitSites(key) {
    const eng = readDirFiles(join(root, 'core')).concat(readDirFiles(join(root, 'modules')));
    return countHits(eng, new RegExp('FACT_TYPES\\.' + key + '\\b'));
}
function renderRefs(key) {
    const r = readDirFiles(join(root, 'render'));
    return countHits(r, new RegExp('FACT_TYPES\\.' + key + '\\b'));
}
function ruleRefs(key) {
    const rs = readDirFiles(join(root, 'tests', 'health-rules'));
    let n = countHits(rs, new RegExp('FACT_TYPES\\.' + key + '\\b'));
    const bare = countHits(rs, new RegExp("'" + key + "'", 'g'));
    return n + bare;
}
async function main() {
    await import('./_lib/install-mechanics.mjs');
    await loadGameData();
    await loadHexEnhanceData();
    const { GlobalStore } = await import('../infra/104-global-store.js');
    const ftCount = new Map();   // factType -> 出现次数（含嵌套）
    const contractGaps = new Map(); // factType -> Map(必填字段 -> 缺失次数)
    let battles = 0, facts = 0;
    const CASES = [];
    for (const seed of SEEDS) for (const stage of STAGES) CASES.push({ seed, stage, forces: {} });
    for (const d of DIRECTED_CASES) CASES.push({ seed: d.seed, stage: d.stage, forces: normalizeForces(d) });
    for (const cse of CASES) {
        {
            const seed = cse.seed, stage = cse.stage;
            resetForces(GlobalStore);
            for (const [k, v] of Object.entries(cse.forces)) GlobalStore.set(k, v);
            const rng = new SeededRNG(seed);
            const { allyTeam, enemyTeam } = initBattleTeams(stage, rng);
            let battleState = {
                ally: allyTeam.map(u => u.clone()),
                enemy: enemyTeam.map(u => u.clone()),
                round: 1,
                activeBuffs: tickAndPickBuffs([], allyTeam, enemyTeam, 1, seed, true),
                allAllies: allyTeam.map(u => u.clone()),
                _rng: rng
            };
            let winner = null;
            while (battleState.round <= MAX_ROUND) {
                const stepper = createRoundStepper(battleState);
                let lastStep = null;
                for (const step of stepper) {
                    lastStep = step;
                    for (const f of walkFacts(step.log)) {
                        facts++;
                        ftCount.set(f.factType, (ftCount.get(f.factType) || 0) + 1);
                        const spec = FACT_SPECS[f.factType];
                        if (spec && Array.isArray(spec.requiredFields)) {
                            for (const rf of spec.requiredFields) {
                                if (!hasField(f, rf)) {
                                    if (!contractGaps.has(f.factType)) contractGaps.set(f.factType, new Map());
                                    const g = contractGaps.get(f.factType);
                                    g.set(rf, (g.get(rf) || 0) + 1);
                                }
                            }
                        }
                    }
                    if (step.winner) winner = step.winner;
                }
                if (winner) break;
                if (!lastStep) break;
                battleState = {
                    ally: lastStep.ally.map(u => u.clone()),
                    enemy: lastStep.enemy.map(u => u.clone()),
                    round: battleState.round + 1,
                    activeBuffs: tickAndPickBuffs(battleState.activeBuffs, lastStep.ally, lastStep.enemy,
                        battleState.round, seed, battleState.round % 3 === 0),
                    allAllies: battleState.allAllies,
                    _rng: rng
                };
            }
            battles++;
        }
    }
    resetForces(GlobalStore);   // 循环末再全键复位一次（第 159 轮同款边界）
    const emitKeys = new Set(ftCount.keys());           // 已发射的 factType 值（camelCase，如 'clawExecute'）
    const enumKeys = Object.keys(FACT_TYPES);           // 枚举键（UPPER_SNAKE，如 'CLAW_EXECUTE'）
    const valToKey = {};                                // 值 -> 键 反查
    for (const k of enumKeys) valToKey[FACT_TYPES[k]] = k;
    const deadEnum = [], rareEnum = [];
    for (const k of enumKeys) {
        if (emitKeys.has(FACT_TYPES[k])) continue;       // 该 factType 值实际发射过 → 非死
        const sites = engineEmitSites(k);                 // 按枚举键查发射点（FACT_TYPES.K）
        if (sites === 0) deadEnum.push(k);
        else rareEnum.push({ k, sites });
    }
    const blind = [], silent = [];
    for (const [v, n] of [...ftCount.entries()].sort((a, b) => b[1] - a[1])) {
        const spec = FACT_SPECS[v];
        if (spec && !spec.renderFn) { silent.push({ k: v, n }); continue; }
        const k = valToKey[v] || v;
        const rr = renderRefs(k), rl = ruleRefs(k);
        if (rr === 0 && rl === 0) blind.push({ k: v, n });
    }
    const orphanSpec = [], rareSpec = [], deadSilentSpec = [];
    for (const v of Object.keys(FACT_SPECS)) {
        if (emitKeys.has(v)) continue;                  // 实际发射过 → 非腐烂
        const spec = FACT_SPECS[v];
        const k = valToKey[v] || v;                     // 值→枚举键反查（僵尸 spec 可能连枚举键都没了）
        const sites = engineEmitSites(k);
        if (spec && spec.renderFn === false) {
            if (sites === 0) deadSilentSpec.push(v);    // 无渲染且零发射 = 纯僵尸规约
            continue;                                   // 设计静默 + 有发射点 = 仅样本未触发，不报
        }
        if (sites === 0) orphanSpec.push(v);            // 承诺渲染却零发射点 = 真腐烂（可靠红）
        else rareSpec.push({ v, sites });               // 有发射点但样本未触发
    }
    const SAMPLE_B = judgeSample({
        count: battles, floor: MIN_BATTLES, unit: '场', mode: 'floor', source: '样本对局'
    });
    const SAMPLE_F = judgeSample({
        count: facts, floor: MIN_FACTS, unit: '条 fact', mode: 'floor', source: 'fact 收集器'
    });
    const SAMPLE_INSUFFICIENT = SAMPLE_B.insufficient || SAMPLE_F.insufficient;
    const sampleFails = [];
    for (const s of [SAMPLE_B, SAMPLE_F]) {
        const bad = checkThreshold(s);
        if (bad) sampleFails.push('取样门槛自证：' + bad);
    }
    for (const bad of selfCheck()) sampleFails.push('取样公共件自证：' + bad);
    if (SAMPLE_B.insufficient) {
        sampleFails.push(`样本规模闸门：${SAMPLE_B.detail}`
            + ' —— 取样不足时「没查到」一律不成立，不得冒充"零盲区"；'
            + '本普查的死枚举/死规约两栏也会因样本没跑到而失真，先恢复样本规模再看结论');
    }
    if (SAMPLE_F.insufficient) {
        sampleFails.push(`fact 规模闸门：${SAMPLE_F.detail}`
            + ' —— fact 收集面塌了（walkFacts 失配或对局未推进），本普查结论不可信');
    }
    const out = {
        ver: VER, generatedAt: new Date().toISOString(),
        sample: { battles, facts, seeds: SEEDS.length, stages: STAGES.length },
        sampleGate: {
            battles: SAMPLE_B, facts: SAMPLE_F, insufficient: SAMPLE_INSUFFICIENT, fails: sampleFails
        },
        emittedFactTypes: [...ftCount.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n })),
        deadEnumFactTypes: deadEnum,            // 真·死枚举项（枚举有定义、零发射点）
        rareEnumFactTypes: rareEnum,            // 有发射点但样本未触发（稀有/需定向）
        blindSpotCandidates: blind,             // 实际发射 + 非声明静默 + 无渲染注册 + 无规则引用（候选）
        silentByDesign: silent,                 // 58 renderFn:false，by design 不单列战报行
        orphanSpecFactTypes: orphanSpec,        // ⑤ spec rot：spec 声明 renderFn:true 却零发射点（可靠红线候选）
        rareSpecFactTypes: rareSpec,            // spec 有发射点但样本未触发（稀有待定向）
        deadSilentSpecFactTypes: deadSilentSpec,// renderFn:false 且零发射点（纯僵尸规约，提示）
        contractFieldGaps: [...contractGaps.entries()].map(([k, m]) => ({ k, missing: [...m.entries()].map(([rf, n]) => ({ rf, n })) })),
        note: '诊断工具恒 EXIT 0：deadEnum / orphanSpec 为可靠红线候选（引擎零发射点）；blindSpot 为候选（规则按 data 字段消费时会漏计），须定向用例兜底'
    };
    if (JSON_ONLY) {
        console.log(JSON.stringify(out, null, 2));
        return (deadEnum.length + orphanSpec.length + sampleFails.length > 0) ? 1 : 0;
    }
    console.log('=== 样本驱动 fact 发射普查 ' + VER + ' ===');
    console.log(`样本：${battles} 场 / ${facts} 条 fact / ${SEEDS.length} seeds×${STAGES.length} stages`);
    console.log(`取样档位：对局 ${SAMPLE_B.state}（薄线 ${SAMPLE_B.thin} 场）· fact ${SAMPLE_F.state}（薄线 ${SAMPLE_F.thin} 条）`
        + (SAMPLE_INSUFFICIENT ? ' ⇒ **取样不足**：下列「没查到」类结论一律标「不成立」' : ' ⇒ 取样充分'));
    console.log(`枚举 factType 总数：${enumKeys.length}，样本实际发射：${emitKeys.size}`);
    console.log(`\n--- ① 死枚举项（枚举有定义、全库零发射点，可靠红线候选）：${deadEnum.length} 条 ---`);
    if (SAMPLE_INSUFFICIENT) {
        console.log('  ※ 取样不足（' + SAMPLE_B.detail + '）：本栏不受影响（判据是静态零发射点），'
            + '但 ② 稀有栏会因样本没跑到而虚增，勿据此去改引擎');
    }
    for (const k of deadEnum) console.log('  ⚠ ' + k);
    if (!deadEnum.length) console.log('  （无）');
    console.log(`\n--- ② 稀有枚举项（有发射点但样本未触发）：${rareEnum.length} 条 ---`);
    for (const r of rareEnum.slice(0, 15)) console.log('  · ' + r.k + '  引擎发射点 ' + r.sites);
    console.log(`\n--- ③ 盲区候选（实际发射 + 非声明静默 + 无渲染注册 + 无规则引用）：${blind.length} 条 ---`);
    for (const b of blind) console.log('  ? ' + b.k + '  样本 ' + b.n + ' 次');
    if (!blind.length && SAMPLE_INSUFFICIENT) {
        console.log('  （不成立 —— 取样不足（' + SAMPLE_B.detail + '、' + SAMPLE_F.detail + '），'
            + '没查到盲区 ≠ 没有盲区：只跑了这么点样本，剩下的 fact 根本没进本次普查，'
            + '此栏此刻既不计绿也不计红；先恢复样本规模再谈"零盲区"）');
    } else if (!blind.length) {
        console.log('  （无 —— 所有实际发射的 fact 要么有渲染、要么 58 声明静默、要么被规则盯梢）');
    }
    console.log(`--- ④ 声明静默 fact（58 renderFn:false，by design 不单列战报行）：${silent.length} 条 ---`);
    for (const s of silent.slice(0, 12)) console.log('  · ' + s.k + '  样本 ' + s.n + ' 次');
    console.log(`\n--- ⑤ spec rot（FACT_SPECS 声明 renderFn:true 却从未发射）：${orphanSpec.length} 条 ---`);
    for (const v of orphanSpec) console.log('  ⚠ ' + v + '  （规约承诺渲染但引擎零发射点 = 渲染死代码）');
    if (!orphanSpec.length) console.log('  （无 —— 所有声明渲染的 fact 都实际发射过）');
    const rareSample = rareSpec.filter(r => !NON_SAMPLE_SPECS.has(r.v) && !DIRECTED_COVERED_SPECS.has(r.v));
    const rareNonSample = rareSpec.filter(r => NON_SAMPLE_SPECS.has(r.v));
    const rareDirected = rareSpec.filter(r => DIRECTED_COVERED_SPECS.has(r.v));
    console.log(`--- ⑤b 稀有 spec（有发射点但样本未触发）：${rareSpec.length} 条 —— 已分三桶 ---`);
    console.log(`  【⑤b-1 样本缺口 ${rareSample.length} 条｜补定向场次可救】`);
    for (const r of rareSample.slice(0, 15)) console.log('  · ' + r.v + '  引擎发射点 ' + r.sites);
    if (!rareSample.length) console.log('    （无 —— 样本面已覆盖全部可补 spec）');
    console.log(`  【⑤b-2 非样本缺口 ${rareNonSample.length} 条｜干净树结构性不发射，需变异树定向用例】`);
    for (const r of rareNonSample) console.log('  · ' + r.v + '  引擎发射点 ' + r.sites + '  ⟵ ' + NON_SAMPLE_SPECS.get(r.v));
    if (!rareNonSample.length) console.log('    （无）');
    console.log(`  【⑤b-3 定向已覆盖 ${rareDirected.length} 条｜自然流不发射但定向用例逼出来过，**严禁按死代码核销**】`);
    for (const r of rareDirected) console.log('  · ' + r.v + '  引擎发射点 ' + r.sites + '  ⟵ ' + DIRECTED_COVERED_SPECS.get(r.v));
    if (!rareDirected.length) console.log('    （无）');
    for (const k of DIRECTED_COVERED_SPECS.keys()) {
        if (!rareSpec.some(r => r.v === k)) {
            console.log('  ⚠ ⑤b-3 登记项 ' + k + ' 已在自然流发射，分类过期，须从 DIRECTED_COVERED_SPECS 摘除');
        }
    }
    if (deadSilentSpec.length) {
        console.log(`--- ⑤c 纯僵尸规约（renderFn:false 且零发射点）：${deadSilentSpec.length} 条 ---`);
        for (const v of deadSilentSpec) console.log('  · ' + v + '  （无渲染无发射，纯死代码，建议删 spec）');
    }
    console.log(`\n--- ⑥ 契约必填字段完整性（引擎发射却漏 requiredFields，可靠红）：${contractGaps.size} 个 factType 命中 ---`);
    for (const [k, m] of contractGaps) {
        const miss = [...m.entries()].map(([rf, n]) => rf + '×' + n).join('、');
        console.log('  ⚠ ' + k + '  缺失 ' + miss);
    }
    if (!contractGaps.size) console.log('  （无 —— 所有实际发射的 fact 都带齐了契约必填字段）');
    console.log(`\n--- 实际发射 factType 计数（Top）---`);
    let i = 0;
    for (const [k, n] of [...ftCount.entries()].sort((a, b) => b[1] - a[1])) {
        if (i++ >= 20) break;
        console.log('  ' + String(n).padStart(5) + '  ' + k);
    }
    const rot = deadEnum.length + orphanSpec.length + contractGaps.size;
    if (sampleFails.length) {
        console.log('\n⛔ 取样规模红线（' + sampleFails.length + ' 项）：');
        for (const s of sampleFails) console.log('  ❌ ' + s);
    }
    if (rot > 0) {
        const parts = [];
        if (deadEnum.length) parts.push(deadEnum.length + ' 死枚举');
        if (orphanSpec.length) parts.push(orphanSpec.length + ' 死规约');
        if (contractGaps.size) parts.push(contractGaps.size + ' factType 漏发必填字段');
        console.log('\n⛔ 契约腐烂红线：' + parts.join(' + ') + ' —— 须清理对应枚举键 / 规约条目 / 补发必填字段后重跑');
    }
    return (rot > 0 || sampleFails.length > 0) ? 1 : 0;
}
main().then(c => process.exit(c || 0)).catch(e => { console.error(e); process.exit(1); });
