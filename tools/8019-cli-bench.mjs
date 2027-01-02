// tools/8019-cli-bench.mjs V1.6.0 | 2027-01-02
// V1.6.0 校旧尺④：energy 新增「四臂对照」（--four-arm，默认关）——同种子多跑 开对关（我方有能量、敌方无）/ 关对开（我方无、敌方有）两臂，
//   配套 开对开(on) / 关对关(off) 共四态，分清能量收益是己方吃到的还是对面吃到的；附「我方收益 / 敌方收益」两列 + z 值。
//   开四臂时自动不跑「强制通用」臂（省时）。worker 侧 fourArm 走 Unit.clone 屏蔽被禁侧 _energy（V1.32.0）。
// V1.5.2 同步「击杀回能」：新参数 config.energyUlt.killGain（modules/373 V2.11.0）；--no-energy 关能量臂同时置 killGain=0。
// V1.5.1 修 bug：energy 子命令的 --units（选强精英单核）连带把 weakUnits 候选也筛空，导致
//   `energy --weak all --units none` 的弱精英从 14 个缩水成 10 个默认（漏 木桩/反伤/拼命/防化 4 个弟子）；
//   --units 过滤只对 weak 子命令生效（energy 的 --units 只管 solo 名单）。
// V1.5.0 校旧尺③：新增 rolemix 子命令「四职业人数配比曲线」——明教 6 人阵里目标职业人数 1→6，
//   其余坑位按 防战→战士→飞行→远程 顺序循环补齐，打固定白板标准阵（防1 战2 飞1 远2），输出 4×6 胜率表。
// V1.4.0 校旧尺②：energy 新增「能量三臂对照」（默认开，--no-generic-arm 关）：同种子多跑一臂
//   「强制通用奥义」（摘掉专属奥义触发器，全员只放职业通用奥义），表里加「强制通用」「专属Δ」两列，
//   分辨能量收益里多少来自专属奥义、多少来自通用奥义。
// V1.3.0 校旧尺①：① weak/solo 种子改按候选名 mixSeed 哈希（原用过滤后下标 u*7717，单跑一个和全量跑种子不同）；
//   ② weak/solo/energy 默认双海克斯（与 8041/8046 网页对齐），要关传 --enemy-hex 0；
//   ③ weak 表改「干净局 Δ + 95% 噪声半宽 + 干净场/全样本场」，自然胜率列正名「替身臂明教胜率」；
//   ④ --no-energy 关能量改 hitMin=hitMax=1 + max=1e9（不跳过 RNG 摇号）；⑤ weak 默认场次 100 → 400。
// 命令行版跑批器：不开浏览器、不点按钮，直接在本机用同一套 816 引擎跑评测出结果。
//
// 用法（在 new-acode-repo 目录下）：
//   node tools/8019-cli-bench.mjs energy --runs 20                   # 能量对照：关卡整体+强精英单核+奥义归因/伤害治疗增益
//   node tools/8019-cli-bench.mjs energy --runs 30 --weak all --careers 1   # 加跑弱精英（--weak 杨逍,范遥 可指定）与四职业通用奥义
//   node tools/8019-cli-bench.mjs weak  --runs 400                  # 弱精英：M104/M100/M97 同种子 A/B 替换（干净局 Δ，默认双海克斯）
//   node tools/8019-cli-bench.mjs weak  --runs 400 --stages 2,3     # 只跑第2、3关
//   node tools/8019-cli-bench.mjs weak  --runs 400 --units 唐文亮,素问
//   node tools/8019-cli-bench.mjs solo  --runs 100                  # 强精英单核（张无忌/韦一笑/小昭姐妹/谢逊/寒离飒）
//   node tools/8019-cli-bench.mjs elite --runs 100                  # 主表·自然出场（六名精英谁在场记给谁）
//   node tools/8019-cli-bench.mjs none  --runs 100                  # 无精英基线（明教胜率）
//   node tools/8019-cli-bench.mjs variant --runs 200 --stages 8     # 阵容变体胜率（第8关：三渡·正三角 / 三渡·倒三角；第3关：胖远桥/宋青书）
//   node tools/8019-cli-bench.mjs balance --runs 100 --hex --enemy-hex  # 四职业平衡（16 格 × N 场，与 809 默认同口径：双海克斯）
//   node tools/8019-cli-bench.mjs balance --runs 400                 # 四职业平衡·无海克斯（与 809 关掉海克斯同口径）
//   node tools/8019-cli-bench.mjs rolemix --runs 100                  # 四职业人数配比曲线（某职业 1→6 人胜率）
//
// 可选参数：--seed 123456（复现同一批随机流）、--jobs 6（并行子进程数，默认核数-1）、
//   --hex（四职业平衡明教侧选海克斯；与 --enemy-hex 同用即双海克斯，与 809 默认一致）、
//   --enemy-hex（默认开=六大派也选海克斯，与网页默认双海克斯对齐；传 --enemy-hex 0 关闭）、
//   --no-energy（正式评测关闭能量机制：子进程把 energyUlt 调成 attackGain=0 / killGain=0 / hitMin=hitMax=1 / max=1e9，
//     照常消耗 RNG 摇号次数但永远攒不满放不出奥义，用于对照能量影响）
//   --four-arm（energy 专用，默认关：同种子加跑 开对关 / 关对开 两臂，出「四臂对照」表：开对开/开对关/关对关/关对开 +
//     我方收益(开对关−关对关) / 敌方收益(关对开−关对关)；开时自动不跑强制通用臂）
//
// 实现：每个子进程各自 import 816 worker（用 Node 侧 shim 顶掉 window/self/localStorage/fetch），
//   父进程收齐后打印表格。与网页端同引擎、同 job 口径，数值可直接对照。
// 预估字节数：约 47 KB

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fork } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROLE_TYPES } from '../infra/106-battle-enums.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const M_TIERS = [104, 100, 97];
const CHUNK = 50;
const ALL_STAGES = [1, 2, 3, 4, 5, 6, 7, 8];
const SOLO_LIST = ['张无忌', '韦一笑', '小昭·姊', '小昭·妹', '金毛狮王谢逊', '寒离飒'];

// 工具层种子混合（同 8017 mixSeed）：按候选名派生独立随机流，别用过滤后下标当种子（过滤一变种子就变）
function mixSeed(base, salt) {
    let h = ((Number(base) >>> 0) ^ 0x9e3779b9) >>> 0;
    const s = String(salt == null ? '' : salt);
    for (let i = 0; i < s.length; i++) {
        h = Math.imul(h ^ s.charCodeAt(i), 0x85ebca6b) >>> 0;
        h = (h ^ (h >>> 13)) >>> 0;
    }
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h || 1;
}

const isChild = process.argv.includes('--child');

// ================================ 子进程：等父进程派活 ================================
if (isChild) {
    await runChild();
    await new Promise(() => {});   // 不许自己退：等父进程发 {type:'end'}
}

async function runChild() {
    globalThis.window = globalThis;
    globalThis.self = globalThis;
    let readyMsg = null;
    let onReady = null;
    let onJob = null;
    globalThis.postMessage = (m) => {
        if (process.env.MF818_DEBUG) console.error('[child msg]', JSON.stringify(m).slice(0, 200));
        if (m && m.kind === 'worker-ready') { readyMsg = m; onReady && onReady(m); return; }
        onJob && onJob(m);
    };
    globalThis.fetch = async (u) => {
        const s = String(u);
        const rel = s.includes('002-hex') ? 'content/002-hex-enhance.json' : 'content/001-game-data.json';
        const body = fs.readFileSync(path.join(ROOT, rel), 'utf8');
        return new Response(body, { status: 200, headers: { 'content-type': 'application/json' } });
    };

    await import(pathToFileURL(path.join(HERE, '8017-role-balance-worker.js')).href);
    if (!readyMsg) {
        await new Promise((resolve, reject) => {
            onReady = (m) => (m.ok ? resolve() : reject(new Error('worker 载入失败: ' + m.error)));
            setTimeout(() => reject(new Error('worker 60s 未就绪')), 60000);
        });
    } else if (!readyMsg.ok) {
        throw new Error('worker 载入失败: ' + readyMsg.error);
    }
    // --no-energy：数据加载完后把能量获取参数置 0（模块 373 已对 0 早退，不会把 0 范围丢给 RNG）
    if (process.env.MF818_NO_ENERGY === '1') {
        const cfgMod = await import(pathToFileURL(path.join(ROOT, 'core/201-config-5v5.js')).href);
        const eu = cfgMod.getGameData && cfgMod.getGameData() && cfgMod.getGameData().config && cfgMod.getGameData().config.energyUlt;
        if (eu) { eu.attackGain = 0; eu.killGain = 0; eu.hitMin = 1; eu.hitMax = 1; eu.max = 1e9; }
    }

    const send = (msg) => new Promise((resolve, reject) => {
        onJob = (m) => {
            if (!m || m.jobId !== msg.jobId) return;
            onJob = null;
            m.ok === false ? reject(new Error(m.error)) : resolve(m.result);
        };
        self.onmessage({ data: msg });
    });

    // 子进程兜底：引擎抛出来的未捕获异常不许把进程直接打崩，报给父进程后退出（父进程会重排那片）
    const fatal = (e) => {
        const text = String((e && (e.stack || e.message)) || e);
        try { process.send({ type: 'fatal', error: text }); } catch (err) { /* 父进程没了 */ }
        setTimeout(() => process.exit(1), 30);
    };
    process.on('uncaughtException', fatal);
    process.on('unhandledRejection', fatal);

    process.on('message', async (m) => {
        if (!m) return;
        if (m.type === 'end') process.exit(0);
        if (m.type !== 'job') return;
        const t0 = Date.now();
        try {
            const result = await send(m.msg);
            process.send({ type: 'result', key: m.key, stage: m.stage, result, ms: Date.now() - t0 });
        } catch (e) {
            process.send({ type: 'result', key: m.key, stage: m.stage, error: String(e && e.message || e), ms: Date.now() - t0 });
        }
    });
    process.send({ type: 'ready' });
}

// ================================ 父进程 ================================
const args = parseArgs(process.argv.slice(2));
const cmd = args._[0];
if (!['weak', 'solo', 'elite', 'none', 'variant', 'balance', 'energy', 'rolemix'].includes(cmd)) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(0, 24).join('\n'));
    process.exit(cmd ? 1 : 0);
}

const RUNS = Number(args.runs || (cmd === 'weak' ? 400 : 100));
const SEED = Number(args.seed || Date.now());
const HEX = !!args['hex'];
// 默认双海克斯（与 8041/8046 网页一致）；要关传 --enemy-hex 0 / --enemy-hex false
const ENEMY_HEX = args['enemy-hex'] === undefined ? true : !(args['enemy-hex'] === '0' || args['enemy-hex'] === 'false');
const ARM_GENERIC = cmd === 'energy' && !(args['no-generic-arm'] === true || args['no-generic-arm'] === '1' || args['no-generic-arm'] === 'true');
// 四臂对照（energy 专用）：同种子加跑 开对关 / 关对开 两臂（配套 开对开=on / 关对关=off）；开时不再跑强制通用臂
const FOUR_ARM = cmd === 'energy' && args['four-arm'] !== undefined && !['0', 'false'].includes(String(args['four-arm']));
const NO_ENERGY = cmd === 'energy' ? false : !!args['no-energy'];   // energy 子命令由 worker 内部同种子切 on/off，不吃外部 --no-energy
const ENERGY_CAREER_LIST = [ROLE_TYPES.DEFENDER, ROLE_TYPES.WARRIOR, ROLE_TYPES.FLYER, ROLE_TYPES.RANGED];
const ENERGY_WEAK_DEFAULT = ['杨逍', '殷天正', '范遥', '冷谦', '彭莹玉', '周颠', '说不得', '庄铮', '胡青牛', '张中'];
const STAGES = parseStages(args.stages);

// 弱精英候选：与 846 同口径——M104/M100/M97 且有技能，side 由阵营派生
const gameData = JSON.parse(fs.readFileSync(path.join(ROOT, 'content/001-game-data.json'), 'utf8'));
const weakUnits = (() => {
    // 只有 weak 子命令用 --units 筛弱精英候选；energy 子命令的 --units 是选强精英单核（solo），不能连带筛空 weakUnits
    const want = cmd === 'weak' && args.units && args.units !== 'all' ? String(args.units).split(/[,，]/).map(s => s.trim()) : null;
    const out = [];
    for (const [name, c] of Object.entries(gameData.characters || {})) {
        if (!(c.tags || []).includes('明教') && !(c.tags || []).includes('六大派')) continue;
        if (Object.keys(c.skills || {}).length === 0) continue;
        if (!M_TIERS.includes(c.m)) continue;
        if (want && !want.includes(name)) continue;
        out.push({ name, side: (c.tags || []).includes('明教') ? 'ally' : 'enemy' });
    }
    return out;
})();

const t0 = Date.now();

// 先把所有 job 摊平，再按进程数轮转切片：单关也能吃满全部进程（之前按关切片，只跑一关就只有 1 个进程）
const allJobs = [];
if (cmd === 'balance') {
    // 四职业平衡（与 809 同口径）：只取四基础职业（不含 标枪/蝴蝶/蜘蛛/炎魔 等身份职业）
    const BAL_ROLES = [ROLE_TYPES.DEFENDER, ROLE_TYPES.WARRIOR, ROLE_TYPES.FLYER, ROLE_TYPES.RANGED];
    const positions = {};
    for (const r of BAL_ROLES) positions[r] = [3, 4, 6, 8];
    for (let ai = 0; ai < BAL_ROLES.length; ai++) {
        for (let ei = 0; ei < BAL_ROLES.length; ei++) {
            // 与网页 809 一致：每格单 job 整批跑。worker balance 没有 startIndex，
            // 若按 CHUNK 拆片，每片会用同一批种子重开（400 场实际只算 50 场重复 8 次）。
            allJobs.push({
                key: `${ai}_${ei}`, stage: 0,
                msg: {
                    jobId: 0, kind: 'balance',
                    ai, ei, allyRole: BAL_ROLES[ai], enemyRole: BAL_ROLES[ei], rounds: RUNS,
                    positions, hexEnabled: HEX, enemyHex: HEX && ENEMY_HEX, masterSeed: SEED, pairedSeed: true
                }
            });
        }
    }
} else if (cmd === 'energy') {
    const wantUnits = args.units && args.units !== 'all'
        ? String(args.units).split(/[,，]/).map(s => s.trim()).filter(s => SOLO_LIST.includes(s)) : SOLO_LIST;
    const weakSel = args.weak
        ? (args.weak === 'all'
            ? [...new Set([...ENERGY_WEAK_DEFAULT, ...weakUnits.filter(w => w.side === 'ally').map(w => w.name)])]
            : String(args.weak).split(/[,，]/).map(s => s.trim()).filter(Boolean)) : [];
    const careerSel = args.careers
        ? (args.careers === true || args.careers === '1' || args.careers === 'all'
            ? ENERGY_CAREER_LIST : String(args.careers).split(/[,，]/).map(s => s.trim()).filter(r => ENERGY_CAREER_LIST.includes(r))) : [];
    const pushE = (key, stage, seed, extra, c, chunk, runs) => {
        allJobs.push({
            key, stage,
            msg: { jobId: 0, kind: 'energyAB', stage, seed, startIndex: c * CHUNK, runs, elite: null, enemyHex: ENEMY_HEX, armGeneric: ARM_GENERIC && !FOUR_ARM, fourArm: FOUR_ARM, ...extra }
        });
    };
    for (const stage of STAGES) {
        for (let c = 0; c < Math.ceil(RUNS / CHUNK); c++) {
            const runs = Math.min(CHUNK, RUNS - c * CHUNK);
            if (runs <= 0) continue;
            pushE('stage:*', stage, SEED + stage * 131, {}, c, CHUNK, runs);
            wantUnits.forEach((u) => pushE('solo:' + u, stage, mixSeed(SEED + stage * 131, 'solo|' + u), { elite: u }, c, CHUNK, runs));
            weakSel.forEach((u) => pushE('weak:' + u, stage, mixSeed(SEED + stage * 131 + 500000, 'weak|' + u), { weakUnit: u }, c, CHUNK, runs));
            careerSel.forEach((r) => pushE('career:' + r, stage, mixSeed(SEED + stage * 131 + 900000, 'career|' + r), { career: r }, c, CHUNK, runs));
        }
    }
} else if (cmd === 'rolemix') {
    const MIX_ROLES = [ROLE_TYPES.DEFENDER, ROLE_TYPES.WARRIOR, ROLE_TYPES.FLYER, ROLE_TYPES.RANGED];
    const positions = {};
    for (const r of MIX_ROLES) positions[r] = [3, 4, 6, 8];
    for (const role of MIX_ROLES) {
        for (let k = 1; k <= 6; k++) {
            allJobs.push({
                key: `${role}_${k}`, stage: 0,
                msg: {
                    jobId: 0, kind: 'roleMix', role, allyCount: k, runs: RUNS,
                    masterSeed: SEED, positions, hexEnabled: HEX, enemyHex: HEX && ENEMY_HEX
                }
            });
        }
    }
} else for (const stage of STAGES) {
    if (cmd === 'weak') {
        for (let u = 0; u < weakUnits.length; u++) {
            const unit = weakUnits[u];
            for (let c = 0; c < Math.ceil(RUNS / CHUNK); c++) {
                const runs = Math.min(CHUNK, RUNS - c * CHUNK);
                if (runs <= 0) continue;
                allJobs.push({
                    key: unit.name, stage,
                    msg: {
                        jobId: 0, kind: 'unitAB', stage,
                        // 按候选名哈希派生种子：单跑某单位与全量跑该单位种子一致（原用过滤后下标 u，过滤一变种子就变）
                        seed: mixSeed(SEED + stage * 131, 'weak|' + unit.name),
                        startIndex: c * CHUNK, runs, elite: unit.name, side: unit.side, enemyHex: ENEMY_HEX
                    }
                });
            }
        }
    } else if (cmd === 'solo') {
        for (let u = 0; u < SOLO_LIST.length; u++) {
            for (let c = 0; c < Math.ceil(RUNS / CHUNK); c++) {
                const runs = Math.min(CHUNK, RUNS - c * CHUNK);
                if (runs <= 0) continue;
                allJobs.push({
                    key: SOLO_LIST[u], stage,
                    msg: {
                        jobId: 0, kind: 'soloElite', stage,
                        seed: mixSeed(SEED + stage * 131, 'solo|' + SOLO_LIST[u]),
                        startIndex: c * CHUNK, runs, elite: SOLO_LIST[u], enemyHex: ENEMY_HEX
                    }
                });
            }
        }
    } else {
        for (let c = 0; c < Math.ceil(RUNS / CHUNK); c++) {
            const runs = Math.min(CHUNK, RUNS - c * CHUNK);
            if (runs <= 0) continue;
            allJobs.push({
                key: '*', stage,
                msg: {
                    jobId: 0, kind: cmd === 'none' ? 'noElite' : (cmd === 'variant' ? 'variant' : 'elite'), stage,
                    seed: SEED + stage * 131, startIndex: c * CHUNK, runs, enemyHex: ENEMY_HEX
                }
            });
        }
    }
}

const pool = Math.max(1, Math.min(Number(args.jobs || (os.cpus().length - 1) || 2), allJobs.length));
const hexTag = (cmd === 'balance' || cmd === 'rolemix')
    ? (HEX ? (ENEMY_HEX ? ' ｜ 双海克斯' : ' ｜ 明教海克斯') : '')
    : (ENEMY_HEX ? ' ｜ 双海克斯' : '');
console.log(`# ${cmd} ｜ 每格 ${RUNS} 场 ｜ 关卡 ${STAGES.join(',')} ｜ seed=${SEED} ｜ 并行 ${pool} 进程｜ 共 ${allJobs.length} 片${hexTag}${NO_ENERGY ? ' ｜ 能量关闭' : ''}`);

// 动态派活：谁先空出来谁领下一个 job —— 单位之间耗时差很大（35 回合的磨血局能比速杀慢十几倍），
//   静态切分会把长尾全压在一个进程上（实测 5 进程只快 1.2 倍）；动态派活才能按实际速度摊平。
const queue = allJobs.map((j, i) => ({ ...j, msg: { ...j.msg, jobId: i + 1 } }));
const total = queue.length;
const results = [];
const procs = [];
let doneCount = 0;
const retried = new Set();
await new Promise((resolve, reject) => {
    let exited = 0;
    let failed = false;
    const state = new Map();   // child -> { alive, current }
    const assignTo = (child) => {
        const st = state.get(child);
        if (!st || !st.alive) return;
        const job = queue.shift();
        if (!job) { try { child.send({ type: 'end' }); } catch (e) { /* 已退出 */ } return; }
        st.current = job;
        try { child.send({ type: 'job', key: job.key, stage: job.stage, msg: job.msg }); } catch (e) { /* 已退出 */ }
    };
    const tick = () => process.stderr.write(`\r进度 ${doneCount}/${total} 片` + (doneCount === total ? '\n' : ''));
    for (let i = 0; i < pool; i++) {
        const child = fork(fileURLToPath(import.meta.url), ['--child'], { stdio: ['ignore', 'ignore', 'inherit', 'ipc'], execArgv: ['--no-warnings'], env: { ...process.env, MF818_NO_ENERGY: NO_ENERGY ? '1' : '' } });
        procs.push(child);
        state.set(child, { alive: true, current: null });
        // IPC 写失败（子进程已死）是异步 error 事件，不接住会把整个父进程打崩
        child.on('error', () => { const st = state.get(child); if (st) st.alive = false; });
        child.on('message', (m) => {
            if (!m) return;
            const st = state.get(child);
            if (m.type === 'ready') { assignTo(child); return; }
            if (m.type === 'fatal') {
                const job = st.current;
                st.current = null;
                if (job && !retried.has(job.msg.jobId)) {
                    retried.add(job.msg.jobId);
                    queue.push(job);
                } else if (job) {
                    results.push({ key: job.key, stage: job.stage, error: '子进程崩溃: ' + String(m.error).split('\n')[0].slice(0, 160) });
                    doneCount++;
                    tick();
                }
                return;
            }
            if (m.type === 'result') {
                st.current = null;
                results.push(m);
                doneCount++;
                tick();
                assignTo(child);
            }
        });
        child.on('exit', (code) => {
            const st = state.get(child);
            st.alive = false;
            exited++;
            // 子进程异常退出：把它手上的那片塞回队列重试一次（引擎偶发崩溃不该让整批作废）
            if (code !== 0 && st.current && !retried.has(st.current.msg.jobId)) {
                retried.add(st.current.msg.jobId);
                queue.push(st.current);
            }
            if (code !== 0 && !failed) {
                failed = true;
                process.stderr.write(`\n[818] 子进程异常退出（code ${code}），已重排手上那片并继续\n`);
            }
            if (exited === procs.length) resolve();
        });
    }
    if (!pool) resolve();
});

printTable(cmd, results);
console.log(`# 总耗时 ${((Date.now() - t0) / 1000).toFixed(1)}s`);

// ---------------- 聚合与输出 ----------------
function sumVariants(result) {
    // solo/elite 返回 { 变体桶: {runs,wins,...} }；none 是 { variants: {...} }
    const out = { runs: 0, wins: 0, draws: 0 };
    const src = result && result.variants ? result.variants : result;
    for (const v of Object.values(src || {})) {
        if (!v || typeof v.runs !== 'number') continue;
        out.runs += v.runs || 0; out.wins += v.wins || 0; out.draws += v.draws || 0;
    }
    return out;
}

function wilson(wins, n) {
    const p = wins / n, z = 1.96;
    const d = 1 + z * z / n;
    const c = p + z * z / (2 * n);
    const m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n));
    return [(c - m) / d, (c + m) / d];
}

// 四职业平衡输出（口径同 809：矩阵 + 双向净强度 + Wilson 95%）
function printBalance(results) {
    const roles = [ROLE_TYPES.DEFENDER, ROLE_TYPES.WARRIOR, ROLE_TYPES.FLYER, ROLE_TYPES.RANGED];
    const errs = results.filter(r => r.error);
    if (errs.length) console.log(`! ${errs.length} 片出错（已重试仍失败），结果可能偏低`);
    const cell = new Map();
    for (const r of results) {
        if (r.error) continue;
        cell.set(r.key, (cell.get(r.key) || 0) + ((r.result && r.result.wins) || 0));
    }
    const win = (ai, ei) => cell.get(`${ai}_${ei}`) || 0;
    const n = 4 * RUNS;

    console.log('\n## 4×4 对阵矩阵（明教视角胜率，每格 ' + RUNS + ' 场）');
    console.log('明教 \\ 六大派 | ' + roles.join(' | '));
    for (let ai = 0; ai < roles.length; ai++) {
        console.log(roles[ai] + ' | ' + roles.map((_, ei) => (win(ai, ei) / RUNS * 100).toFixed(1) + '%').join(' | '));
    }

    const rows = roles.map((role, i) => {
        const allyW = roles.reduce((s, _, ei) => s + win(i, ei), 0);
        const enemyW = roles.reduce((s, _, ai) => s + win(ai, i), 0);
        const allyRate = allyW / n, enemyRate = enemyW / n;
        const net = (allyRate + (1 - enemyRate)) / 2;
        const ci = wilson(n * net, n);
        return { role, allyRate, enemyRate, net, ci, ok: ci[0] <= 0.5 && 0.5 <= ci[1] };
    }).sort((a, b) => b.net - a.net);

    console.log('\n## 净强度（我方第6格 + 敌方第6格 双向平均，每职业 ' + n + ' 场）');
    console.log('排名 | 职业 | 我方胜率 | 敌方式胜率 | 净强度 | 95%区间 | 判定');
    rows.forEach((x, idx) => {
        console.log(`#${idx + 1} | ${x.role} | ${(x.allyRate * 100).toFixed(1)}% | ${(x.enemyRate * 100).toFixed(1)}% | ${(x.net * 100).toFixed(1)}% | ${(x.ci[0] * 100).toFixed(1)}–${(x.ci[1] * 100).toFixed(1)}% | ${x.ok ? '噪声内' : '显著偏离 50%'}`);
    });
}

function printEnergy(results) {
    const errs = results.filter(r => r.error);
    if (errs.length) console.log(`! ${errs.length} 片出错：${errs[0].error}`);
    const fmtP = (w, n) => n ? (w / n * 100).toFixed(1) + '%' : '—';
    const fmtD = (w1, w2, n) => n ? `${(w1 - w2) / n * 100 >= 0 ? '+' : ''}${((w1 - w2) / n * 100).toFixed(1)}pp` : '—';
    const mergePair = (into, r) => {
        into.runs += r.result.runs || 0; into.onWins += r.result.onWins || 0; into.offWins += r.result.offWins || 0;
        into.fw += r.result.flipWin || 0; into.fl += r.result.flipLose || 0;
        into.genWins = (into.genWins || 0) + (r.result.genWins || 0);
        into.genRuns = (into.genRuns || 0) + (r.result.genRuns || 0);
        into.ow = (into.ow || 0) + (r.result.ownWinOnly || 0);
        into.gw = (into.gw || 0) + (r.result.genWinOnly || 0);
        into.fourRuns = (into.fourRuns || 0) + (r.result.fourRuns || 0);
        into.aoWins = (into.aoWins || 0) + (r.result.aoWins || 0);
        into.oaWins = (into.oaWins || 0) + (r.result.oaWins || 0);
        into.aoFw = (into.aoFw || 0) + (r.result.aoFw || 0);
        into.aoFl = (into.aoFl || 0) + (r.result.aoFl || 0);
        into.oaFw = (into.oaFw || 0) + (r.result.oaFw || 0);
        into.oaFl = (into.oaFl || 0) + (r.result.oaFl || 0);
    };
    const hasGen = results.some(r => !r.error && r.result && (r.result.genRuns || 0) > 0);
    // 四臂（fourArm）：开对关 = 我方有能量/敌方无；关对开 = 我方无/敌方有；都相对 关对关 记同种子翻盘
    const hasFour = results.some(r => !r.error && r.result && (r.result.fourRuns || 0) > 0);
    const zPair = (fw, fl) => {
        const m = (fw || 0) + (fl || 0);
        if (!m) return '—';
        const z = (fw - fl) / Math.sqrt(m);
        return `${Math.abs(z) >= 1.96 ? (z >= 0 ? '显著+' : '显著−') : '波动'} z=${z.toFixed(2)}`;
    };
    const zText = (a) => {
        const m = a.fw + a.fl;
        if (!m) return '无差别';
        const z = (a.fw - a.fl) / Math.sqrt(m);
        return Math.abs(z) >= 1.96 ? `${z >= 0 ? '能量有利' : '能量拖累'} z=${z.toFixed(2)}` : `波动内 z=${z.toFixed(2)}`;
    };

    const stAgg = new Map();
    for (const st of STAGES) stAgg.set(st, { runs: 0, onWins: 0, offWins: 0, fw: 0, fl: 0 });
    for (const r of results) {
        if (r.error || r.key !== 'stage:*') continue;
        mergePair(stAgg.get(r.stage), r);
    }
    console.log('\n## 关卡整体（自然局，开能量 − 关能量）');
    console.log(hasGen
        ? '| 关卡 | 开能量(专属) | 强制通用 | 关能量 | 能量Δ(开−关) | 专属Δ(开−通用) | 翻盘+/− | 判读 |'
        : '| 关卡 | 开能量 | 关能量 | Δ | 翻盘+/− | 判读 |');
    console.log(hasGen ? '| --- | --- | --- | --- | --- | --- | --- | --- |' : '| --- | --- | --- | --- | --- | --- |');
    for (const [st, a] of [...stAgg.entries()].sort((x, y) => x[0] - y[0])) {
        if (!a.runs) continue;
        if (hasGen) {
            console.log(`| 第${st}关 | ${fmtP(a.onWins, a.runs)} | ${a.genRuns ? fmtP(a.genWins, a.genRuns) : '—'} | ${fmtP(a.offWins, a.runs)} | ${fmtD(a.onWins, a.offWins, a.runs)} | ${a.genRuns ? fmtD(a.onWins, a.genWins, a.genRuns) : '—'} | +${a.fw}/-${a.fl} | ${zText(a)} |`);
        } else {
            console.log(`| 第${st}关 | ${fmtP(a.onWins, a.runs)} | ${fmtP(a.offWins, a.runs)} | ${fmtD(a.onWins, a.offWins, a.runs)} | +${a.fw}/-${a.fl} | ${zText(a)} |`);
        }
    }
    if (hasGen) console.log('> 三臂口径：开能量=各用各的奥义（含专属）；强制通用=同样开能量但临时摘掉专属奥义触发器（core/247），全员只放职业通用奥义；关能量=不攒能。专属Δ>0=专属奥义比该职业通用奥义更赚；专属翻盘+/−=同种子下「专属赢通用输 / 专属输通用赢」的场数。');

    if (hasFour) {
        console.log('\n## 关卡整体·四臂对照（开对开 / 开对关 / 关对关 / 关对开）');
        console.log('| 关卡 | 开对开(旧开) | 开对关 | 关对关(旧关) | 关对开 | 我方收益(开对关−关对关) | 敌方收益(关对开−关对关) | 总Δ(开对开−关对关) | 我方判读 | 敌方判读 |');
        console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
        for (const [st, a] of [...stAgg.entries()].sort((x, y) => x[0] - y[0])) {
            if (!a.runs) continue;
            const n4 = a.fourRuns || 0;
            console.log(`| 第${st}关 | ${fmtP(a.onWins, a.runs)} | ${fmtP(a.aoWins, n4)} | ${fmtP(a.offWins, a.runs)} | ${fmtP(a.oaWins, n4)} | ${fmtD(a.aoWins, a.offWins, n4)} | ${fmtD(a.oaWins, a.offWins, n4)} | ${fmtD(a.onWins, a.offWins, a.runs)} | ${zPair(a.aoFw, a.aoFl)} | ${zPair(a.oaFw, a.oaFl)} |`);
        }
        console.log('> 四臂口径：开对开=双方都有能量（旧 on 臂）；开对关=只有明教有能量、六大派无；关对关=都没有（旧 off 臂）；关对开=只有六大派有能量。我方收益=开对关−关对关（正=能量帮明教）；敌方收益=关对开−关对关（负=对面有能量害明教）。判读按相对 关对关 的同种子翻盘场 z 值。');
    }

    for (const [prefix, title] of [['solo:', '强精英单核'], ['weak:', '弱精英/普通兵（明教侧带该单位）'], ['career:', '四职业通用奥义（第6人模板，无海克斯）']]) {
        const groups = new Map();
        for (const r of results) {
            if (r.error || !r.key.startsWith(prefix)) continue;
            const name = r.key.slice(prefix.length);
            if (!groups.has(name)) groups.set(name, { total: { runs: 0, onWins: 0, offWins: 0, fw: 0, fl: 0 }, perStage: new Map() });
            const g = groups.get(name);
            mergePair(g.total, r);
            const ps = g.perStage.get(r.stage) || { runs: 0, onWins: 0, offWins: 0, fw: 0, fl: 0 };
            mergePair(ps, r);
            g.perStage.set(r.stage, ps);
        }
        if (!groups.size) continue;
        console.log(`\n## ${title}`);
        console.log(hasGen
            ? '| 对象 | 开能量(专属) | 强制通用 | 关能量 | 能量总Δ | 专属Δ | 专属翻盘+/− | 翻盘+/− | 判读 | 分关Δ |'
            : '| 对象 | 开能量 | 关能量 | 总Δ | 翻盘+/− | 判读 | 分关Δ |');
        console.log(hasGen ? '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |' : '| --- | --- | --- | --- | --- | --- | --- |');
        for (const [name, g] of [...groups.entries()].sort((x, y) => (y[1].total.onWins - y[1].total.offWins) - (x[1].total.onWins - x[1].total.offWins))) {
            const t = g.total;
            const per = [...g.perStage.entries()].sort((a, b) => a[0] - b[0]).map(([st, a]) => `${st}关${fmtD(a.onWins, a.offWins, a.runs)}`).join(' ');
            if (hasGen) {
                console.log(`| ${name} | ${fmtP(t.onWins, t.runs)} | ${t.genRuns ? fmtP(t.genWins, t.genRuns) : '—'} | ${fmtP(t.offWins, t.runs)} | ${fmtD(t.onWins, t.offWins, t.runs)} | ${t.genRuns ? fmtD(t.onWins, t.genWins, t.genRuns) : '—'} | +${t.ow}/-${t.gw} | +${t.fw}/-${t.fl} | ${zText(t)} | ${per} |`);
            } else {
                console.log(`| ${name} | ${fmtP(t.onWins, t.runs)} | ${fmtP(t.offWins, t.runs)} | ${fmtD(t.onWins, t.offWins, t.runs)} | +${t.fw}/-${t.fl} | ${zText(t)} | ${per} |`);
            }
        }
        if (hasFour) {
            console.log(`\n## ${title}·四臂对照`);
            console.log('| 对象 | 开对开 | 开对关 | 关对关 | 关对开 | 我方收益 | 敌方收益 | 总Δ | 我方判读 | 敌方判读 |');
            console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
            for (const [name, g] of [...groups.entries()].sort((x, y) => (y[1].total.onWins - y[1].total.offWins) - (x[1].total.onWins - x[1].total.offWins))) {
                const t = g.total;
                const n4 = t.fourRuns || 0;
                console.log(`| ${name} | ${fmtP(t.onWins, t.runs)} | ${fmtP(t.aoWins, n4)} | ${fmtP(t.offWins, t.runs)} | ${fmtP(t.oaWins, n4)} | ${fmtD(t.aoWins, t.offWins, n4)} | ${fmtD(t.oaWins, t.offWins, n4)} | ${fmtD(t.onWins, t.offWins, t.runs)} | ${zPair(t.aoFw, t.aoFl)} | ${zPair(t.oaFw, t.oaFl)} |`);
            }
        }
    }

    // 奥义归因合计：角色表按 阵营|名字 合并（同名跨坑位职业并成一行，主职业取人次最多的）；career 第6格模板单独按职业汇总
    const uMap = new Map();
    const cMap = new Map();
    const legacyMap = new Map();
    const mergeInto = (t, s) => {
        for (const f of ['apps', 'casts', 'castApps', 'firstRoundSum', 'ultDmgSum', 'ultHealSum', 'dmgApps', 'dmgOn', 'dmgOff', 'healOn', 'healOff']) t[f] += Number(s[f]) || 0;
        for (const [sk, n] of Object.entries(s.skills || {})) t.skills[sk] = (t.skills[sk] || 0) + n;
    };
    for (const r of results) {
        if (r.error || !r.result) continue;
        if (r.result.careerExtraStats) {
            for (const [cm, s] of Object.entries(r.result.careerExtraStats)) {
                const mk = `career|${cm}`;
                const t = cMap.get(mk) || { name: `${cm}第6格`, camp: '模板局', role: cm, apps: 0, casts: 0, castApps: 0, firstRoundSum: 0, ultDmgSum: 0, ultHealSum: 0, dmgApps: 0, dmgOn: 0, dmgOff: 0, healOn: 0, healOff: 0, skills: {} };
                mergeInto(t, s);
                cMap.set(mk, t);
            }
        }
        if (!r.result.unitStats) continue;
        for (const [k, s] of Object.entries(r.result.unitStats)) {
            if (r.key && String(r.key).startsWith('career:')) continue;
            const lt = legacyMap.get(k) || { name: s.name, camp: s.camp, apps: 0, casts: 0, castApps: 0, firstRoundSum: 0, ultDmgSum: 0, ultHealSum: 0, dmgApps: 0, dmgOn: 0, dmgOff: 0, healOn: 0, healOff: 0, skills: {} };
            mergeInto(lt, s);
            legacyMap.set(k, lt);
            if (s.summon) continue;
            const t = uMap.get(k) || { name: s.name, camp: s.camp, role: s.role || '', _roleApps: {}, apps: 0, casts: 0, castApps: 0, firstRoundSum: 0, ultDmgSum: 0, ultHealSum: 0, dmgApps: 0, dmgOn: 0, dmgOff: 0, healOn: 0, healOff: 0, skills: {} };
            if (s.role) t._roleApps[s.role] = (t._roleApps[s.role] || 0) + (Number(s.apps) || 0);
            mergeInto(t, s);
            uMap.set(k, t);
        }
    }
    for (const t of uMap.values()) {
        const best = Object.entries(t._roleApps).sort((a, b) => b[1] - a[1])[0];
        t.role = best ? best[0] : (t.role || '—');
    }

    // V1.2.0 大招成绩单：全量非召唤角色（不只前 30），放出率低/当场收益低的排前面，方便一眼找出「放不出来」和「放了没感觉」
    const toReportRow = (st) => {
        const rate = st.apps ? st.castApps / st.apps : 0;
        const perDmg = st.casts ? st.ultDmgSum / st.casts : 0;
        const perHeal = st.casts ? st.ultHealSum / st.casts : 0;
        const mainSkill = Object.entries(st.skills || {}).sort((a, b) => b[1] - a[1])[0];
        return { ...st, rate, perDmg, perHeal, mainSkill: mainSkill ? mainSkill[0] : '—' };
    };
    const fmtPct = (r) => (r > 0 && r < 0.005 ? '<1%' : `${(r * 100).toFixed(0)}%`);
    const fmtAvg = (v) => (v > 0 && v < 0.01 ? '<0.01' : v.toFixed(2));
    const printReportTable = (title, list, showRole) => {
        console.log(`\n${title}`);
        console.log(showRole ? '| 角色 | 阵营·主职业 | 上场人次 | 放出率 | 场均次数 | 首次均回合 | 单次大招伤害 | 单次大招回血 | 主要奥义 |'
            : '| 第6格职业 | 上场人次 | 放出率 | 场均次数 | 首次均回合 | 单次大招伤害 | 单次大招回血 | 主要奥义 |');
        console.log(showRole ? '| --- | --- | --- | --- | --- | --- | --- | --- | --- |' : '| --- | --- | --- | --- | --- | --- | --- | --- |');
        for (const st of list) {
            const tail = [`${st.apps}`, fmtPct(st.rate), fmtAvg(st.casts / st.apps), `${st.castApps ? (st.firstRoundSum / st.castApps).toFixed(1) : '—'}`, `${st.casts ? st.perDmg.toFixed(1) : '—'}`, `${st.casts ? st.perHeal.toFixed(1) : '—'}`, st.mainSkill];
            const head = showRole ? [st.name, `${st.camp}·${st.role || '—'}`] : [st.role || st.name];
            console.log('| ' + [...head, ...tail].join(' | ') + ' |');
        }
    };
    const sortRows = (m) => [...m.values()].map(toReportRow).sort((a, b) => a.rate - b.rate || (a.perDmg + a.perHeal) - (b.perDmg + b.perHeal));
    printReportTable('## 🎯 大招成绩单（全量非召唤角色；按放出率从低到高排，越靠前越「放不出来」或「当场收益低」）', sortRows(uMap), true);
    if (cMap.size) printReportTable('## 🎯 四职业通用奥义成绩单（只统计第 6 格该职业者，裸机模板局，加 --careers 1 跑）', sortRows(cMap), false);
    console.log('> 口径：放出率=至少放出 1 次大招的上场比例；场均次数=总次数÷上场人次；单次伤害/回血=大招自身当场血条实际增减（已扣满血溢出，追击额外一刀计入追击伤害；单次回血含加血上限同步补的当前血）。');
    console.log('> 注意：护盾吸收/新叠护盾、加攻防、加闪避、挂未命中、给额外行动都不直接扣加血条，这类收益不计入单次伤害/回血（如凌空/青翼幻影/蝶附双飞显示 0 属机制特性），要配合开/关能量胜率差一起看。');

    const rows = [...legacyMap.values()].map(st => ({
        ...st, dDmg: st.dmgApps ? (st.dmgOn - st.dmgOff) / st.dmgApps : null, dHeal: st.dmgApps ? (st.healOn - st.healOff) / st.dmgApps : null
    })).sort((a, b) => (b.dDmg ?? -9999) - (a.dDmg ?? -9999)).slice(0, 30);
    console.log('\n## 奥义归因与能量受益（前 30，按能量伤害增益排序）');
    console.log('| 单位 | 上场人次 | 放出率 | 场均奥义 | 首次均回合 | 伤害增益/人 | 回血增益/人 |');
    console.log('| --- | --- | --- | --- | --- | --- | --- |');
    for (const st of rows) {
        console.log(`| ${st.name}（${st.camp}） | ${st.apps} | ${(st.castApps / st.apps * 100).toFixed(0)}% | ${(st.casts / st.apps).toFixed(2)} | ${st.castApps ? (st.firstRoundSum / st.castApps).toFixed(1) : '—'} | ${st.dDmg === null ? '—' : (st.dDmg >= 0 ? '+' : '') + st.dDmg.toFixed(1)} | ${st.dHeal === null ? '—' : (st.dHeal >= 0 ? '+' : '') + st.dHeal.toFixed(1)} |`);
    }
}

function printRoleMix(results) {
    const errs = results.filter(r => r.error);
    if (errs.length) console.log(`! ${errs.length} 片出错：${errs[0].error}`);
    const roles = [ROLE_TYPES.DEFENDER, ROLE_TYPES.WARRIOR, ROLE_TYPES.FLYER, ROLE_TYPES.RANGED];
    const cell = new Map();
    for (const r of results) if (!r.error && r.result) cell.set(r.key, r.result);
    const pct = (w, n) => n ? (w / n * 100).toFixed(1) + '%' : '—';
    console.log('\n## 四职业人数配比曲线（明教 6 人阵里该职业人数 1→6，胜率＝明教视角）');
    console.log('明教 \\ 人数 | 1人 | 2人 | 3人 | 4人 | 5人 | 6人');
    console.log('| --- | --- | --- | --- | --- | --- | --- |');
    for (const role of roles) {
        const cells = [];
        for (let k = 1; k <= 6; k++) {
            const r = cell.get(`${role}_${k}`);
            cells.push(r ? pct(r.wins, r.runs) : '—');
        }
        console.log(`| ${role} | ${cells.join(' | ')} |`);
    }
    console.log(`> 口径：明教 = 该职业 k 人 + 其余坑位按 防战→战士→飞行→远程 顺序循环补齐（模板白板 M100）；六大派固定标准阵 防战1/战士2/飞行1/远程2；每格 ${RUNS} 场；同 --seed 下各人数逐场同种子配对。`);
}

function printTable(cmd, results) {
    if (cmd === 'balance') { printBalance(results); return; }
    if (cmd === 'rolemix') { printRoleMix(results); return; }
    if (cmd === 'energy') { printEnergy(results); return; }
    const errs = results.filter(r => r.error);
    for (const e of errs.slice(0, 5)) console.log(`! ${e.key}·第${e.stage}关 出错：${e.error}`);

    if (cmd === 'weak') {
        const emptyKind = () => ({ runs: 0, natWins: 0, forceWins: 0, flipWin: 0, flipLose: 0 });
        const agg = new Map();
        for (const r of results) {
            if (r.error) continue;
            const k = r.key + '|' + r.stage;
            const a = agg.get(k) || { runs: 0, nat: 0, force: 0, fw: 0, fl: 0, kinds: {} };
            a.runs += r.result.runs || 0;
            a.nat += r.result.natWins || 0;
            a.force += r.result.forceWins || 0;
            a.fw += r.result.flipWin || 0;
            a.fl += r.result.flipLose || 0;
            for (const [kk, vv] of Object.entries(r.result.kinds || {})) {
                const dst = a.kinds[kk] || (a.kinds[kk] = emptyKind());
                for (const f of Object.keys(dst)) dst[f] += Number(vv && vv[f]) || 0;
            }
            agg.set(k, a);
        }
        console.log('\n| 关卡 | 单位 | 阵营 | 干净Δ | 噪声± | 干净场 | 全样本Δ | 全场次 |');
        console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
        const rows = [...agg.entries()].map(([k, a]) => {
            const [name, stage] = k.split('|');
            const unit = weakUnits.find(u => u.name === name) || { side: '?' };
            const cl = emptyKind();
            for (const kk of ['inPlace', 'plainClean']) {
                const v = a.kinds[kk];
                if (!v) continue;
                for (const f of Object.keys(cl)) cl[f] += v[f] || 0;
            }
            const hasKinds = Object.keys(a.kinds).length > 0;
            const cd = cl.runs ? (cl.forceWins - cl.natWins) / cl.runs * 100 : null;
            const half = cl.runs ? 1.96 * Math.sqrt(cl.flipWin + cl.flipLose) / cl.runs * 100 : null;
            const d = a.runs ? (a.force - a.nat) / a.runs * 100 : null;
            return { name, stage: Number(stage), side: unit.side, cd, half, cleanRuns: cl.runs, d, runs: a.runs, hasKinds };
        }).sort((a, b) => a.stage - b.stage || (b.cd ?? -999) - (a.cd ?? -999));
        const sign = (v) => (v >= 0 ? '+' : '');
        for (const r of rows) {
            let cdTxt = '—', halfTxt = '—';
            if (!r.hasKinds) {
                // 旧 worker 无分类数据：干净Δ 列用全样本 Δ 兜底（带 * 标记）
                cdTxt = r.d == null ? '—' : `${sign(r.d)}${r.d.toFixed(1)}pp*`;
            } else if (r.cd != null) {
                cdTxt = `${sign(r.cd)}${r.cd.toFixed(1)}pp${Math.abs(r.cd) <= r.half ? '≈' : ''}`;
                halfTxt = `±${r.half.toFixed(1)}`;
            }
            const dTxt = r.d == null ? '—' : `${sign(r.d)}${r.d.toFixed(1)}pp`;
            console.log(`| ${r.stage} | ${r.name} | ${r.side === 'ally' ? '明教' : '六大派'} | ${cdTxt} | ${halfTxt} | ${r.cleanRuns} | ${dTxt} | ${r.runs} |`);
        }
        console.log('> 口径：干净Δ=只算白板坑/原位配对局（同种子逐场配对，「替身臂明教胜率 − 自然臂明教胜率」，正=明教胜率升高）；≈=落在 95% 噪声半宽内分不出真差距；全样本Δ含带技能坑/全具名兜底脏局，仅参考。');
        return;
    }

    if (cmd === 'solo') {
        const agg = new Map();
        for (const r of results) {
            if (r.error) continue;
            const s = sumVariants(r.result);
            const k = r.key + '|' + r.stage;
            const a = agg.get(k) || { runs: 0, wins: 0, draws: 0 };
            a.runs += s.runs; a.wins += s.wins; a.draws += s.draws;
            agg.set(k, a);
        }
        console.log('\n| 关卡 | 单核精英 | 胜率 | 场次 |');
        console.log('| --- | --- | --- | --- |');
        for (const [k, a] of [...agg.entries()].sort((x, y) => Number(x[0].split('|')[1]) - Number(y[0].split('|')[1]) || x[0].localeCompare(y[0], 'zh'))) {
            const [name, stage] = k.split('|');
            console.log(`| ${stage} | ${name} | ${a.runs ? (a.wins / a.runs * 100).toFixed(1) : '0.0'}% | ${a.runs} |`);
        }
        return;
    }

    // 阵容变体胜率（2026-11-24）：明教自然满编 vs 各变体，专看第6关正三角/倒三角差异
    if (cmd === 'variant') {
        const agg = new Map();
        for (const r of results) {
            if (r.error) continue;
            const src = (r.result && r.result.variants) || {};
            for (const [name, v] of Object.entries(src)) {
                if (!v || typeof v.runs !== 'number') continue;
                const k = name + '|' + r.stage;
                const a = agg.get(k) || { runs: 0, wins: 0 };
                a.runs += v.runs; a.wins += v.wins;
                agg.set(k, a);
            }
        }
        console.log('\n| 关卡 | 敌方阵容变体 | 明教胜率 | 场次 |');
        console.log('| --- | --- | --- | --- |');
        const rows = [...agg.entries()].sort((x, y) => Number(x[0].split('|')[1]) - Number(y[0].split('|')[1]) || x[0].localeCompare(y[0], 'zh'));
        for (const [k, a] of rows) {
            const [name, stage] = k.split('|');
            console.log(`| ${stage} | ${name} | ${a.runs ? (a.wins / a.runs * 100).toFixed(1) + '%' : '—'} | ${a.runs} |`);
        }
        return;
    }

    // elite：结果是「变体桶 → { 精英名: agg }」两层，按精英名汇总；none：变体桶一层
    const agg = new Map();
    for (const r of results) {
        if (r.error) continue;
        const src = r.result && r.result.variants ? r.result.variants : r.result;
        for (const [outer, bucket] of Object.entries(src || {})) {
            if (cmd === 'none') {
                if (!bucket || typeof bucket.runs !== 'number') continue;
                const k = '明教|' + r.stage;
                const a = agg.get(k) || { runs: 0, wins: 0 };
                a.runs += bucket.runs; a.wins += bucket.wins;
                agg.set(k, a);
                continue;
            }
            if (!bucket || typeof bucket !== 'object') continue;
            for (const [name, v] of Object.entries(bucket)) {
                if (!v || typeof v.runs !== 'number' || v.runs === 0) continue;
                const k = name + '|' + r.stage;
                const a = agg.get(k) || { runs: 0, wins: 0 };
                a.runs += v.runs; a.wins += v.wins;
                agg.set(k, a);
            }
        }
    }
    console.log(cmd === 'none' ? '\n| 关卡 | 明教胜率 | 场次 |' : '\n| 关卡 | 在场精英 | 胜率 | 场次 |');
    console.log(cmd === 'none' ? '| --- | --- | --- |' : '| --- | --- | --- | --- |');
    for (const [k, a] of agg.entries()) {
        const [name, stage] = k.split('|');
        const rate = a.runs ? (a.wins / a.runs * 100).toFixed(1) + '%' : '0.0%';
        console.log(cmd === 'none' ? `| ${stage} | ${rate} | ${a.runs} |` : `| ${stage} | ${name} | ${rate} | ${a.runs} |`);
    }
}

// ---------------- 参数 ----------------
function parseArgs(argv) {
    const out = { _: [] };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a.startsWith('--')) {
            const k = a.slice(2);
            const next = argv[i + 1];
            if (next && !next.startsWith('--')) { out[k] = next; i++; } else out[k] = true;
        } else out._.push(a);
    }
    return out;
}

function parseStages(v) {
    if (!v || v === 'all') return ALL_STAGES;
    // 2026-11-29 上限跟着 ALL_STAGES 走（原写死 <=7，三渡独立第8关后 --stages 8 被静默过滤成 0 片）
    return String(v).split(/[,，]/).map(Number).filter(n => ALL_STAGES.includes(n));
}
