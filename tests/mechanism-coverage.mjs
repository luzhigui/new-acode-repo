// tests/mechanism-coverage.mjs
// 预估字节数：约 18 KB
// 版本：V1.1.1（2026-12-07 第330轮）
// V1.1.1：默认 JSON 产物改落 tests/.mut/（gitignored）。实证：run-all 的「孤儿自检普查」
//   会代跑本脚本，旧行为把 tests/_out/mechanism-coverage-*.json 写成未跟踪文件，
//   工作树在跑批中途变脏 ⇒ 上游落地预演 / 事实覆盖交叉自检 / 变异锚点绊线整批退 3。
//   需要旧路径时显式 --json-out tests/_out；判据、样本、阈值、退码一字未动。
//
// 全量机制「实际触发频次」普查 × 零触发 / 低触发清单。
// 引擎代码一行不改：统计靠无头跑批 + tests/_lib/mechanism-probe.mjs 的测试态 monkey-patch。
//
// 用法：
//   node tests/mechanism-coverage.mjs --verify [--only 1]
//   node tests/mechanism-coverage.mjs --sample [--only 1] [--seed-mode both|fixed|random] [--no-probe]
//   node tests/mechanism-coverage.mjs --full   [--seed-mode ...] [--no-probe]
//
// 输出：控制台三张表 + tests/.mut/mechanism-coverage-<sample|full>-<seedmode>.json
//       （显式 --json-out tests/_out 才写回旧目录；默认不污染工作树）
//
// 三维统计（每维独立计数）：
//   选到层：buff 被选中次数 / 精英被抽出次数 / mechanic type 被 install 次数（注入器）
//   生效层：SKILL_ANNOUNCE 按 skillName / 9 种联动 reason / addMod 按 source（注入器）
//           / buff 生效次数（fact 反推：BUFF_FACT_MAP，与 addMod source 并列且不混）
//   结算层：effectHandler 各 effectType 结算次数（注入器）
//
// 诚实标注：注入器没覆盖到的维度一律单列「无法观测（非真零）」，不混进真零清单。
//
// 2026-12-02 教训：一致性验证方案（两个全新子进程对比带/不带注入器）必须在写注入器之前就想清楚——同进程连跑会因 uid 计数器累积产生假差异，先写探针后想验证会把结论全废。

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

import { mkdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONFIG, loadGameData, loadHexEnhanceData } from '../core/201-config-5v5-test.js';
import { SeededRNG } from '../infra/102-core-utils.js';
import { runBattle } from '../core/206-battle-runner.js';
import { initBattleTeams } from '../modules/330-battle-init.js';
import { createBuffObject, filterAvailableBuffs, buffsOfCamp } from '../modules/329-buff-tools.js';
import { CAMP_TYPES, BUFF_TYPES, MECHANIC_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { EFFECT_TYPES } from '../infra/101-event-bus.js';
import { EFFECT_HANDLER_CONTRACTS } from '../core/217-effect-handlers.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { collectFacts } from './_lib/fact-collect.mjs';

export const VER = 'tests/mechanism-coverage.mjs V1.1.1';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const jsonOutIdx = process.argv.indexOf('--json-out');
const JSON_OUT = jsonOutIdx >= 0 ? process.argv[jsonOutIdx + 1] : null;
const OUT_DIR = JSON_OUT ? join(root, JSON_OUT) : join(root, 'tests', '.mut');

const LINK_REASONS = [
    'counterAttack', 'followAttack', 'lionFollow', 'xuanmingLink', 'chaseAttack',
    'doubleStrike', 'brotherLastStrike', 'bloodthirst', 'xiaoZhaoDoubleMiss'
];

// ── buff 生效次数：由专属 fact 反推 ──
//   键 = buff 显示名（运行期从 CONFIG.BUFFS[key].name 取，避免文案改动后静默失配）；
//   值 = 该 buff 的「生效层」专属 factType 数组（全部已在 FACT_TYPES 中注册）。
//   定位字段（fact.data）：
//     热血奋战 HOT_BLOOD_HEAL        → unitUid / unitName（回血单位），isBrother 区分兄弟变体
//     嗜血狂刀 BLOOD_THIRST_LEECH    → unitUid / unitName（吸血单位），isBrother 区分兄弟变体
//     流星赶月 METEOR_SHOWER_MAIN    → targetUid / targetName（主箭目标）+ attacker 声明
//              METEOR_SHOWER_SPLASH  → targets[{uid,name}]（溅射目标）
//     乘风突袭 WIND_ASSAULT_SPLASH   → targets[{uid,name}]（同行溅射目标）
//     圣火令   HOLY_FLAME_APPLY      → unitUid / unitName / camp / field / ratio
//     背水一战 LAST_STAND_APPLY      → unitUid / unitName / camp / field / ratio
//     众志成城 UNITY_APPLY           → unitUid / unitName / camp / field / ratio
//     摄魂     SOUL_DRAIN_APPLY      → unitUid / unitName / camp / field / ratio
//   METEOR_SPLASH_GROWTH 是「溅射成长」账本（core/217，按单位发增长值），不是一次溅射命中，故不并入。
let BUFF_FACT_MAP = null;              // buff 显示名 -> [factType]
let FACT_TO_BUFF = new Map();          // factType -> buff 显示名

function initBuffFactMap() {
    const B = CONFIG.BUFFS || {};
    const map = {};
    const add = (key, facts) => {
        const def = B[key];
        if (def && def.name) map[def.name] = facts.slice();
    };
    add('hotBlood', [FACT_TYPES.HOT_BLOOD_HEAL]);
    add('bloodthirst', [FACT_TYPES.BLOOD_THIRST_LEECH]);
    add('meteorShower', [FACT_TYPES.METEOR_SHOWER_MAIN, FACT_TYPES.METEOR_SHOWER_SPLASH]);
    add('windAssault', [FACT_TYPES.WIND_ASSAULT_SPLASH]);
    add('holyFlame', [FACT_TYPES.HOLY_FLAME_APPLY]);
    add('lastStand', [FACT_TYPES.LAST_STAND_APPLY]);
    add('unity', [FACT_TYPES.UNITY_APPLY]);
    add('soulDrain', [FACT_TYPES.SOUL_DRAIN_APPLY]);
    BUFF_FACT_MAP = map;
    FACT_TO_BUFF = new Map();
    for (const [name, facts] of Object.entries(map)) {
        for (const t of facts) FACT_TO_BUFF.set(t, name);
    }
}

// ── 命令行 ──
const argv = process.argv.slice(2);
const has = (f) => argv.includes(f);
const val = (f, d) => (argv.includes(f) ? argv[argv.indexOf(f) + 1] : d);
const MODE_VERIFY = has('--verify');
const MODE_FULL = has('--full');
const MODE_SAMPLE = has('--sample') && !MODE_FULL && !MODE_VERIFY;
const NO_PROBE = has('--no-probe');
const SEED_MODE = val('--seed-mode', 'both');
const ONLY = val('--only', null);
const ONLY_STAGE = ONLY != null ? Number(ONLY) : null;

const ALL_STAGES = [1, 2, 3, 4, 5, 6, 7, 8];
const STAGES = ONLY_STAGE != null ? [ONLY_STAGE] : ALL_STAGES;
const MAX_ROUND = CONFIG.MAX_ROUND || 35;

// 联调：每场开始前清全局（与 tools/816 clearBattleGlobals 同口径，保证跨场不污染）
function resetGlobals() {
    for (const k of ['forceZhang', 'forceWei', 'forceXiaoZhao', 'forceXieXun', 'forcePang',
        'forceHanLiSa', 'forceWeakElite', 'forceSoloWeakElite']) {
        GlobalStore.set(k, null);
    }
    GlobalStore.set('currentBattleState', null);
    GlobalStore.set('usedBuffKeys', []);
}

function aliveCount(team) { return (team || []).filter(u => u && !u.alive).length; }

let probe = null;

function makePickers(teams, record) {
    let liveEnemy = null, liveAlly = null;
    const pick = (camp, side, opponent, activeBuffs, rng) => {
        const own = buffsOfCamp(activeBuffs, camp);
        const available = filterAvailableBuffs(own, side, {
            enemyTeam: (opponent || []).filter(u => u && u.alive)
        });
        if (available.length === 0) return null;
        const key = available[rng.nextInt(0, available.length - 1)];
        const def = CONFIG.BUFFS[key] || {};
        const duration = def.duration || CONFIG.BUFF_DURATION || 4;
        const nb = createBuffObject(key, duration, camp, side || []);
        if (record) record.buffs.set(key, (record.buffs.get(key) || 0) + 1);
        return nb;
    };
    return {
        allyPicker: (ab, allySide, rng) => pick(CAMP_TYPES.ALLY, allySide, liveEnemy || teams.enemyTeam, ab, rng),
        enemyPicker: (ab, enemySide, allySide, rng) => pick(CAMP_TYPES.ENEMY, enemySide, aliveSide(allySide, liveAlly) || teams.allyTeam, ab, rng),
        onStep: (step) => {
            if (!step) return;
            if (Array.isArray(step.enemy)) liveEnemy = step.enemy;
            if (Array.isArray(step.ally)) liveAlly = step.ally;
        }
    };
}
function aliveSide(side, live) { return (side && side.length) ? side : live; }

// 跑一局，返回结果 + 本局观测（可选）
function runOnce(stage, seed, record) {
    resetGlobals();
    const rng = new SeededRNG(seed);
    const teams = initBattleTeams(stage, rng);
    const p = makePickers(teams, record);
    const stepFacts = [];
    const res = runBattle({
        ally: teams.allyTeam,
        enemy: teams.enemyTeam,
        seed,
        maxRounds: MAX_ROUND,
        hexPicker: p.allyPicker,
        enemyHexPicker: p.enemyPicker,
        onStep: (step) => {
            p.onStep(step);
            if (step && step.log) collectFacts(step.log, stepFacts);
        }
    });
    if (record) {
        for (const f of stepFacts) {
            if (!f || !f.factType) continue;
            if (f.factType === FACT_TYPES.ATTACK) {
                record.attacks++;
                const lr = f.data && f.data.snap ? f.data.snap.linkReason : null;
                if (lr) record.links.set(lr, (record.links.get(lr) || 0) + 1);
            } else if (f.factType === FACT_TYPES.SKILL_ANNOUNCE) {
                const name = (f.data && (f.data.skillName || f.data.name)) || f.skillName || '(缺skillName·存疑)';
                record.skills.set(name, (record.skills.get(name) || 0) + 1);
            }
            const buffName = FACT_TO_BUFF.get(f.factType);
            if (buffName) {
                const d = f.data || {};
                // 兄弟变体（isBrother）不是该 buff 本体，剔掉，避免把明教兄弟共用逻辑算进 buff 账
                const isBrotherVariant = d.isBrother === true
                    && (f.factType === FACT_TYPES.BLOOD_THIRST_LEECH || f.factType === FACT_TYPES.HOT_BLOOD_HEAL);
                if (!isBrotherVariant) record.buffFacts.set(buffName, (record.buffFacts.get(buffName) || 0) + 1);
            }
        }
        record.rounds += res.rounds || 0;
        record.battles++;
        const names = new Set([...(teams.allyTeam || []), ...(teams.enemyTeam || [])].map(u => u && u.name));
        for (const n of names) if (record.eliteSet.has(n)) record.elites.set(n, (record.elites.get(n) || 0) + 1);
        if (teams.encounterVariant) record.variants.set(teams.encounterVariant, (record.variants.get(teams.encounterVariant) || 0) + 1);
    }
    return {
        winner: res.winner || '平局',
        rounds: res.rounds,
        allyKills: aliveCount(res.ally),
        enemyKills: aliveCount(res.enemy),
        variant: teams.encounterVariant || null
    };
}

function newRecord(eliteSet) {
    return {
        battles: 0, rounds: 0, attacks: 0,
        buffs: new Map(), elites: new Map(), skills: new Map(), links: new Map(),
        buffFacts: new Map(),
        variants: new Map(),
        eliteSet
    };
}

// ── 精英名集合（用于「被抽出次数」）──
function buildEliteSet() {
    const s = new Set();
    for (const c of CONFIG.ELITE_CONFIGS || []) if (c && c.name) s.add(c.name);
    // 明教弱精英池（330 由 HERO_FLAGS − 固定精英派生）；当前为杨逍 / 殷天正
    s.add('杨逍'); s.add('殷天正');
    for (const pool of Object.values(CONFIG.ELITE_POOL || {})) {
        for (const e of pool || []) if (e && e.name) s.add(e.name);
    }
    for (const arr of Object.values(CONFIG.ENCOUNTER_VARIANTS || {})) {
        for (const v of arr || []) for (const it of (v && v.squad) || []) if (it && it.name) s.add(it.name);
    }
    s.add('小昭·姊'); s.add('小昭·妹');
    // 基础名「小昭」在 content 里是精英配置名，但场上单位名一律是「小昭·姊 / 小昭·妹」，
    //   留着会产出一条永远为零的假零触发，故删掉基础名（真实形态已单列）。
    s.delete('小昭');
    return s;
}

// ── 一致性验证 ──
// ★ 为什么用「子进程 + 全新进程」而不是同进程跑两遍：
//   实测同进程连跑两遍「无注入器」的 [1,2] 关 × 20 局，第 2 遍有 10 局与第 1 遍不同
//   （进程级全局态随对局数累积：uid 计数器 / 模块缓存等）。也就是说同进程前后对比会把
//   「顺序漂移」误判成「注入器改变行为」。正确做法：两个全新子进程各自只跑一遍被测序列
//   （唯一差异 = 注入器 on/off），起始进程态完全相同，比较才有意义。
function runVerifyWorker() {
    const stages = ONLY_STAGE != null ? [ONLY_STAGE] : [1, 2];
    const probeOn = val('--probe', 'off') === 'on';
    if (probeOn) { probe.install(); probe.reset(); }
    const eliteSet = buildEliteSet();
    const out = [];
    for (const stage of stages) {
        for (let seed = 1; seed <= 20; seed++) {
            const r = runOnce(stage, seed, newRecord(eliteSet));
            out.push({
                stage, seed,
                key: `${r.winner}|${r.rounds}|${r.allyKills}|${r.enemyKills}`
            });
        }
    }
    if (probeOn) probe.uninstall();
    console.log('__VERIFY_JSON__' + JSON.stringify(out));
    return 0;
}

function runVerify() {
    const stages = ONLY_STAGE != null ? [ONLY_STAGE] : [1, 2];
    console.log(`=== 一致性验证 --verify ===\n关卡 ${stages.join(',')} × 20 局（两个全新子进程，唯一差异=注入器 on/off）`);

    const selfPath = fileURLToPath(import.meta.url);
    const baseArgs = [selfPath, '--verify-worker'];
    if (ONLY_STAGE != null) baseArgs.push('--only', String(ONLY_STAGE));

    const runChild = (probeFlag) => {
        const r = spawnSync(process.execPath, [...baseArgs, '--probe', probeFlag], {
            cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024
        });
        if (r.status !== 0) {
            console.error('子进程失败：', r.stderr || r.stdout);
            process.exit(1);
        }
        const line = (r.stdout || '').split(/\r?\n/).find(l => l.startsWith('__VERIFY_JSON__'));
        if (!line) { console.error('子进程未输出验证 JSON'); process.exit(1); }
        return JSON.parse(line.slice('__VERIFY_JSON__'.length));
    };

    const withProbe = runChild('on');
    const without = runChild('off');

    let bad = 0;
    for (let i = 0; i < withProbe.length; i++) {
        const a = withProbe[i], b = without[i];
        if (!b || a.key !== b.key) {
            bad++;
            console.log(`  ❌ 不一致 stage=${a.stage} seed=${a.seed}  带注入器[${a.key}]  不带[${b ? b.key : '缺失'}]`);
        }
    }
    console.log(`比较 ${withProbe.length} 局，差异 ${bad} 局`);
    if (bad > 0) {
        console.log('❌ 注入器改变了行为，作废重写');
        return 1;
    }
    console.log('✅ 注入器未改变行为：每局 winner / rounds / 双方击杀数逐局一致');
    return 0;
}

// ── 三层清单构造 ──
function caliberExpected(layer) {
    // 三种口径：每局一次类 / 每回合类 / 每次出手类
    if (layer === '选到') return { caliber: '每局一次类', expected: '_battles' };
    if (layer === '生效') return { caliber: '每次出手类', expected: '_attacks' };
    return { caliber: '每次出手类', expected: '_attacks' };
}

function buildRows(rec, snap) {
    const rows = [];
    const push = (name, layer, count, extra = {}) => {
        const ce = extra.caliber ? { caliber: extra.caliber, expected: extra.expected } : caliberExpected(layer);
        rows.push({ name, layer, count, caliber: ce.caliber, expected: ce.expected, note: extra.note || null });
    };
    const buffUniverse = Object.values(BUFF_TYPES);
    for (const k of buffUniverse) push(`buff:${k}`, '选到', rec.buffs.get(k) || 0);
    for (const n of [...rec.eliteSet].sort()) push(`elite:${n}`, '选到', rec.elites.get(n) || 0);
    for (const t of Object.values(MECHANIC_TYPES)) {
        // mechanic install 在每回合安装期都会跑一遍（不是每局一次），故按每回合口径标注
        push(`mechanic:${t}`, '选到', (snap.mechanicInstalls || {})[t] || 0,
            { caliber: '每回合类', expected: '_rounds' });
    }
    for (const r of LINK_REASONS) push(`link:${r}`, '生效', rec.links.get(r) || 0);
    for (const [name, n] of rec.skills) push(`skill:${name}`, '生效', n);
    // buff 生效次数（fact 反推）：已映射的 buff 全列，0 次也进表 A；与 modSource 各占一行、不合并
    for (const name of Object.keys(BUFF_FACT_MAP || {})) push(`buffFact:${name}`, '生效', rec.buffFacts.get(name) || 0);
    for (const [src, n] of Object.entries(snap.addModBySource || {})) push(`modSource:${src}`, '生效', n);
    const effectTypes = [...Object.keys(EFFECT_HANDLER_CONTRACTS)];
    if (EFFECT_TYPES.ROUND_STAT_GRANT) effectTypes.push(EFFECT_TYPES.ROUND_STAT_GRANT);
    for (const t of effectTypes) push(`effect:${t}`, '结算', (snap.effectSettles || {})[t] || 0);
    return rows;
}

function breakAtOf(row) {
    if (row.count > 0) return '';
    if (row.layer === '选到') {
        if (row.name.startsWith('buff:')) return '没选到';
        if (row.name.startsWith('elite:')) return '没抽出';
        return '没装到（未出场 / 未安装）';
    }
    if (row.layer === '生效') return '选了没生效';
    return '生效没结算';
}

// ── 统计主流程 ──
async function runStats() {
    const mode = MODE_FULL ? 'full' : 'sample';
    initBuffFactMap();
    const nPerStage = MODE_FULL ? 500 : 50;
    const nPerVariant = MODE_FULL ? 300 : 50;
    const variantStages = new Set(Object.keys(CONFIG.ENCOUNTER_VARIANTS || {}).map(Number));

    console.log(`=== 机制覆盖普查 ${VER} ===`);
    console.log(`模式 ${mode} ｜ 关卡 ${STAGES.join(',')} ｜ seed-mode ${SEED_MODE} ｜ 注入器 ${NO_PROBE ? '关（对照）' : '开'}`);

    const eliteSet = buildEliteSet();
    const rec = newRecord(eliteSet);
    if (!NO_PROBE) { probe.install(); probe.reset(); }

    for (const stage of STAGES) {
        const isVariant = MODE_FULL && variantStages.has(stage);
        const target = isVariant ? nPerVariant : nPerStage;
        const maxAttempts = isVariant ? target * 8 : nPerStage * (SEED_MODE === 'both' ? 2 : 1);
        let i = 0;
        const variantCount = new Map();
        while (i < maxAttempts) {
            const seedBase = SEED_MODE === 'random' ? Math.floor(Math.random() * 1e9) : 100000 + stage * 10007 + i;
            const curSeedMode = SEED_MODE === 'both' ? (i % 2 === 0 ? 'fixed' : 'random') : SEED_MODE;
            const seed = curSeedMode === 'random' ? Math.floor(Math.random() * 1e9) : seedBase;
            const r = runOnce(stage, seed, rec);
            i++;
            if (!isVariant) {
                if (i >= target * (SEED_MODE === 'both' ? 2 : 1)) break;
            } else {
                const v = r.variant || 'unknown';
                variantCount.set(v, (variantCount.get(v) || 0) + 1);
                let allFull = true;
                for (const vk of Object.keys(CONFIG.ENCOUNTER_VARIANTS[stage] || {}).map((_, k) => `v${k + 1}`)) {
                    if ((variantCount.get(vk) || 0) < target) { allFull = false; break; }
                }
                if (allFull) break;
            }
        }
        console.log(`  关卡 ${stage}：${i} 局${isVariant ? `（变体 ${[...variantCount.entries()].map(([k, v]) => k + ':' + v).join(' / ')}）` : ''}`);
    }

    let snap = { addModBySource: {}, mechanicInstalls: {}, effectSettles: {} };
    if (!NO_PROBE) { snap = probe.snapshot(); probe.uninstall(); }

    const rows = buildRows(rec, snap);
    const battles = rec.battles || 1;

    // 表 A：零触发（只收「可枚举且可观测」的机制）
    //   skill / modSource 是动态集合，只能看到「出现的」，未出现的无法枚举 ⇒ 单列无法观测
    const zero = rows.filter(r => r.count === 0)
        .map(r => ({ ...r, breakAt: breakAtOf(r) }));

    // 表 B：低触发
    //   样本量 >= 200 局：触发率 < 1% 且触发次数 > 0
    //   样本量 < 200 局：触发次数 > 0 且 < 3（百分比在小样本下失真，改用绝对次数）
    const LOW_SAMPLE_CUTOFF = 200;
    const absoluteLow = battles < LOW_SAMPLE_CUTOFF;
    const lowThresholdDesc = absoluteLow
        ? '触发次数 > 0 且 < 3（样本 < 200 局，用绝对次数）'
        : '触发率 < 1% 且触发次数 > 0（样本 >= 200 局）';
    const low = rows.filter(r => {
        if (r.count <= 0) return false;
        return absoluteLow ? r.count < 3 : (r.count / battles) < 0.01;
    })
        .map(r => ({ ...r, rate: r.count / battles }))
        .sort((a, b) => a.count - b.count);

    // 表 C：分布
    const dist = [...rows].sort((a, b) => b.count - a.count);
    const distByLayer = {
        选到: dist.filter(r => r.layer === '选到'),
        生效: dist.filter(r => r.layer === '生效'),
        结算: dist.filter(r => r.layer === '结算')
    };

    const mappedBuffNames = new Set(Object.keys(BUFF_FACT_MAP || {}));
    const unmappedBuffNames = Object.values(BUFF_TYPES)
        .map(k => (CONFIG.BUFFS[k] || {}).name)
        .filter(n => n && !mappedBuffNames.has(n));
    const unobservable = [
        'buff 生效次数：仅 BUFF_FACT_MAP 映射到专属 fact 的 buff 可反推；「buffFact」栏与「addMod source」栏并列，两账不混。',
        `未映射到 fact 的 buff（继续无法观测，只走 BUFF_SUMMARY 或直接改属性，无专属可计数 fact）：${unmappedBuffNames.join(' / ')}。`,
        'SKILL_ANNOUNCE 的技能名是运行期动态集合：未出现过的技能名无法枚举，不进零触发清单。',
        'addMod source 同样是动态集合：只统计实际出现过的 source，未出现的无法判零。',
        NO_PROBE ? '本次以 --no-probe 运行：选到层的 mechanic install、生效层的 addMod、结算层的 effectType 全部无法观测。' : ''
    ].filter(Boolean);

    const out = {
        ver: VER,
        generatedAt: new Date().toISOString(),
        mode, seedMode: SEED_MODE, probe: !NO_PROBE,
        stages: STAGES,
        sample: {
            battles: rec.battles, rounds: rec.rounds, attacks: rec.attacks,
            variants: Object.fromEntries(rec.variants)
        },
        zero, low,
        lowThreshold: { mode: absoluteLow ? 'absolute' : 'rate', desc: lowThresholdDesc, cutoffBattles: LOW_SAMPLE_CUTOFF },
        buffFactCounts: Object.fromEntries(rec.buffFacts),
        distribution: dist,
        distributionByLayer: distByLayer,
        unobservable
    };
    mkdirSync(OUT_DIR, { recursive: true });
    const outFile = join(OUT_DIR, `mechanism-coverage-${mode}-${SEED_MODE}${ONLY_STAGE != null ? '-stage' + ONLY_STAGE : ''}.json`);
    writeFileSync(outFile, JSON.stringify(out, null, 2), 'utf8');

    const print = (title, list, extra) => {
        console.log(`\n--- ${title}：${list.length} 条 ---`);
        for (const r of list.slice(0, 20)) {
            const ex = extra ? extra(r) : '';
            console.log(`  ${String(r.count).padStart(5)}  ${r.name}  [${r.layer}]  ${r.caliber}${ex ? '  ' + ex : ''}`);
        }
        if (list.length > 20) console.log(`  … 其余 ${list.length - 20} 条见 JSON`);
    };
    console.log(`\n样本：${rec.battles} 局 / ${rec.rounds} 回合 / ${rec.attacks} 次出手`);
    const mainDist = dist.filter(r => !r.name.startsWith('buffFact:'));
    const buffFactRows = dist.filter(r => r.name.startsWith('buffFact:')).sort((a, b) => b.count - a.count);
    print('表 A · 零触发清单（断在哪层）', zero, (r) => `断点=${r.breakAt}`);
    print(`表 B · 低触发清单（阈值：${lowThresholdDesc}）`, low, (r) => `触发率=${(r.rate * 100).toFixed(2)}%`);
    print('表 C · 分布表（三层合计，Top；addMod source 栏）', mainDist, (r) => `预期口径=${r.caliber}`);
    print('表 C · buff 生效次数（fact 反推，与 addMod source 并列不混）', buffFactRows, (r) => `预期口径=${r.caliber}`);
    console.log(`\n无法观测（非真零）：`);
    for (const u of unobservable) console.log('  · ' + u);
    console.log(`\nJSON 已写入：${outFile}`);
    return 0;
}

async function main() {
    await import('./_lib/install-mechanics.mjs');
    await loadGameData();
    await loadHexEnhanceData();
    probe = await import('./_lib/mechanism-probe.mjs');

    if (has('--verify-worker')) return runVerifyWorker();
    if (MODE_VERIFY) return runVerify();
    return runStats();
}

main().then(c => process.exit(c || 0)).catch(e => { console.error(e); process.exit(1); });
