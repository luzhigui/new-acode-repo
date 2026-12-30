// tools/8041-weak-elite-eval.js —— 弱精英评测（工具箱「🐦 弱精英评测」页签）：M104/M100/M97 带技能单位同种子直接 A/B 替换，出胜率 Δ
// ~14 KB
export const VER = 'tools/8041-weak-elite-eval.js V1.3.0';
// V1.3.0 | 2026-12-30 校旧尺①：
//   ① 主 Δ 只算干净局（原位配对 inPlace + 白板坑 plainClean），带技能坑/全具名兜底脏局单列不混进主 Δ；
//   ② 格子加 95% 配对噪声半宽（±1.96·√(翻盘数)/干净场），区间跨 0 打灰（分不出真差距）；
//   ③ 总Δ 附「跨关同向一致 k/m」与「净场/总场」；④ 每关默认场次 100 → 400（802 输入框同步）。
// V1.2.4 | 2026-12-02 替换口径改为「评测期整形」：该侧固定留一个同档同职无技能普通兵替身位，
//   候选自然在场也原位重建，不再整场丢弃（配 816 V1.24.5，有效场次 120/120）。
// V1.2.3 | 2026-12-02 ① 每关默认场次 60 → 100（802 输入框初始值与 JS 兜底同步）；
//   ② 总Δ 列删掉 ±95% 噪声带，只留「N 场」；③ 表挂 weak-elite-table，字号/内边距收窄，防手机横向溢出。
// V1.2.2 | 2026-11-29 每关默认场次 100 → 60（802 输入框初始值与 JS 兜底同步）。
// V1.2.1 | 2026-11-13 候选名单按 M 值分档（M104 / M100 / M97 各一组），每组带「全选 / 全不选」，
//   默认全选；按钮只作用于本档，方便单独测某一档。标签去掉重复的 M 值（档位已在组标题）。
// V1.2.0 | 2026-11-12 打开页面自动显示上次结果：快照补存 units/nat/flipWin/flipLose/enemyHex，
//   boot() 里 restoreLatestWeak() 直接渲染最近一条 parts.weak（旧快照按自然胜率折算 nat，Δ 有 ±0.5 场误差）。
// V1.1.1 | 2026-11-11 名单口径改「带技能」：候选过滤由 named===true 改成 skills 非空
//   （依据 content/001-game-data.json：M104/M100/M97 三档且有 skills 的单位，共 14 个——明教 8 / 六大派 6；
//   老板要求「M100 带技能的、M104 的、M97 反伤弟子（带技能）全部放进去」）。
// V1.0.0 | 2026-11-11 从 8013-elite-eval.js（V3.8.0）拆出：弱精英评测独立成工具箱「🐦 弱精英评测」页签，
//   UI 元素 id 全部换新（#weakElite*、.weak-elite-stage-check），跑完写 localStorage['ming_elite_eval_snaps'] 一条只含 parts.weak 的快照。
// V1.1.0 | 2026-11-11 名单与跑批换成 839-reflect-eval.html 那套：
//   ① 候选改成运行时从 game.characters 动态收集 M104/M100/M97 全部具名单位（named===true），side 由 camp 派生——
//      替掉 827 的固定 5 人硬名单；页签新增「候选单位」勾选区（默认全选，#weakEliteCandRow）；
//   ② worker kind 由旧的配对臂 kind 换成 'unitAB'（816 V1.23.0）：同种子跑自然局 + 换入局逐场配对，
//      候选自然已在场场次两臂同弃，产出翻盘↑/↓ 与 95% 噪声带；
//   ③ 呈现仍用 802 的 elite-table / elite-cell / elite-stage 类（明教侧 / 六大派侧两张子表）；
//   ④ 默认场次 400 → 100；快照仍写 parts.weak 一条（结构与 826 读取口径一致，第 3 关变体合并进「标准」桶）。

import { runParallel } from './8018-shared-worker-runner.js';
import { loadGameData, loadHexEnhanceData, VER as ENGINE_VER } from '../core/201-config-5v5.js';

const M_TIERS = [104, 100, 97];
const CHUNK = 50; // 每片局数：细粒度分片——填满线程池无尾部空转；种子用 startIndex 口径，分片粗细不改采样

const startBtn = document.getElementById('weakEliteStartBtn');
const runsInput = document.getElementById('weakEliteRunsInput');
const seedInput = document.getElementById('weakEliteSeedInput');
const enemyHexChk = document.getElementById('weakEliteEnemyHex');
const progressEl = document.getElementById('weakEliteProgress');
const resultEl = document.getElementById('weakEliteResult');
const snapStatusEl = document.getElementById('weakEliteSnapStatus');
const snapDropBtn = document.getElementById('weakEliteDropBtn');
const candRowEl = document.getElementById('weakEliteCandRow');

let game = null;

// ============ 快照：跑完自动写一条只含弱精英表的快照（826 平衡告警按表类型跨快照取最新一条） ============
const SNAP_KEY = 'ming_elite_eval_snaps';
const SNAP_LIMIT = 10;                                     // 与 812 共用同一个存储、同一个上限
const TOOL_VER = VER.replace(/^tools\/8041-weak-elite-eval\.js\s*/, '');
const ENGINE_VER_TXT = ENGINE_VER.replace(/^core\/201-config-5v5\.js\s*/, '');
const batchMeta = seed => ({ ts: Date.now(), seed, ver: `${TOOL_VER}｜引擎 ${ENGINE_VER_TXT}` });

// 双海克斯开关：本页签的 #weakEliteEnemyHex（缺失 = 不勾）
const enemyHexOn = () => !!(enemyHexChk && enemyHexChk.checked);

// 种子可复现：输入框填上次的 masterSeed 即按同样随机流重跑；留空才用 Date.now()
function readSeed() {
    const v = seedInput ? parseInt(seedInput.value, 10) : NaN;
    return Number.isFinite(v) && v > 0 ? v : Date.now();
}

// 结果区顶部显示本批次 seed / 版本 / 完成时间（旧数据没有就标「未记录」，不伪造）
function metaLine(m) {
    if (!m) return '';
    if (m.seed == null) return '<p style="color:#888;font-size:11px;margin:2px 0 6px">种子/版本未记录（旧数据）</p>';
    const d = new Date(m.ts || Date.now()), p2 = n => String(n).padStart(2, '0');
    return `<p style="color:#888;font-size:11px;margin:2px 0 6px">种子 masterSeed=<b style="color:#ffd700">${m.seed}</b>｜版本 ${m.ver || '未记录'}`
        + `｜完成 ${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}</p>`;
}

const readSnaps = () => { try { return JSON.parse(localStorage.getItem(SNAP_KEY) || '[]'); } catch (e) { return []; } };

// 826 读的口径是 byStage[st][variant][名字]：桶里 __natural = 自然臂合计、名字 = 换入臂。
//   unitAB 无变体拆桶（第 3 关变体已合并），统一写进「标准」桶，字段名仍按 826 的 runs/wins。
function snapshotPart(stages, runs, byStage, meta) {
    const part = { stages: [...stages], runs, byStage: {}, ts: meta.ts, seed: meta.seed, ver: meta.ver, enemyHex: !!meta.enemyHex, units: [] };
    for (const st of stages) {
        const slot = { __natural: { runs: 0, wins: 0 } };
        for (const [name, a] of Object.entries(byStage[st] || {})) {
            if (!a || !a.runs) continue;
            // nat / flipWin / flipLose 一起存：载入时才能原样还原 Δ 与噪声带（826 只读 runs/wins，多余字段无害）
            slot[name] = { runs: a.runs, wins: a.forceWins, nat: a.natWins, flipWin: a.flipWin, flipLose: a.flipLose, kinds: a.kinds || null };
            slot.__natural.runs += a.runs;
            slot.__natural.wins += a.natWins;
        }
        part.byStage[st] = { '标准': slot };
    }
    // 单位元信息一起存（camp/m/side）：载入时不必再依赖 game.characters，改名/删角色也能还原
    part.units = inferUnits(part, stages);
    return part;
}

// ============ 打开页面自动恢复：直接渲染最近一条含 parts.weak 的快照 ============
// 旧快照没有 units / nat / flip 字段：units 用 game.characters 反查补齐，nat 按该关自然胜率折算（Δ 会有 ±0.5 场误差）。
function inferUnits(p, stages) {
    const names = new Set();
    for (const st of stages) {
        const slot = (p.byStage?.[st] && p.byStage[st]['标准']) || {};
        for (const n of Object.keys(slot)) if (n !== '__natural') names.add(n);
    }
    return [...names].map(n => {
        const c = (game && game.characters && game.characters[n]) || {};
        return { name: n, camp: (c.tags || []).includes('明教') ? '明教' : (c.tags || []).includes('六大派') ? '六大派' : '?', m: c.m, side: (c.tags || []).includes('明教') ? 'ally' : 'enemy' };
    }).filter(u => M_TIERS.includes(u.m));
}

function restoreLatestWeak() {
    const rec = readSnaps().find(s => s && s.parts && s.parts.weak && s.parts.weak.byStage);
    if (!rec) return false;
    const p = rec.parts.weak;
    const stages = (p.stages || []).slice();
    if (!stages.length) return false;
    const byStage = {};
    for (const st of stages) {
        const slot = (p.byStage?.[st] && p.byStage[st]['标准']) || {};
        const natAll = slot.__natural || { runs: 0, wins: 0 };
        const natRate = natAll.runs ? natAll.wins / natAll.runs : 0;
        byStage[st] = {};
        for (const [name, e] of Object.entries(slot)) {
            if (name === '__natural' || !e || !e.runs) continue;
            byStage[st][name] = {
                runs: e.runs,
                natWins: e.nat != null ? e.nat : Math.round(e.runs * natRate),
                forceWins: e.wins || 0,
                flipWin: e.flipWin || 0,
                flipLose: e.flipLose || 0,
                kinds: e.kinds || null
            };
        }
    }
    const units = (p.units && p.units.length ? p.units : inferUnits(p, stages)).filter(u => M_TIERS.includes(u.m));
    if (!units.length) return false;
    renderWeakResults(byStage, units, stages, { ts: p.ts, seed: p.seed, ver: p.ver, runs: p.runs, enemyHex: p.enemyHex });
    if (progressEl) progressEl.textContent = '📂 已载入上次结果（想刷新就再点「开始评测」）';
    return true;
}

// 存一条只含 weak 的快照：结构与 812 的表级记录一致（stages/runs/byStage/ts/seed/ver），826 直接读 parts.weak
function saveWeakSnap(part) {
    // 弱精英只保留最新一条：本页只会恢复最新一条、826 也只取最新一条含 weak 的快照，
    //   旧 weak-only 快照没人回放，留着只会把 812 的精英快照挤出共用的 10 条上限。
    const snaps = readSnaps().filter(s => !(s && s.parts && s.parts.weak && Object.keys(s.parts).length === 1));
    const rec = { id: 'snap_' + Date.now(), ts: Date.now(), parts: { weak: part } };
    snaps.unshift(rec);                                    // 新的排最前
    if (snaps.length > SNAP_LIMIT) snaps.length = SNAP_LIMIT;
    try {
        localStorage.setItem(SNAP_KEY, JSON.stringify(snaps));
    } catch (e) {
        return { ok: false, msg: `⚠️ 存盘失败（${(e && e.name) || e}）——本地存储配额已满，先点上方「🗑 清空本页历史」或到「⚔️ 精英战力评测」页签点「🗑 清空历史」再跑` };
    }
    return { ok: true, msg: `✅ 已存弱精英快照（覆盖上一条弱精英），历史库共 ${snaps.length} 条（含精英评测）` };
}

// 只清本页的弱精英快照（weak-only），不碰 812 的精英/主表历史
if (snapDropBtn) snapDropBtn.addEventListener('click', () => {
    if (!confirm('确认删除全部弱精英快照？只删本页存的快照，不影响「精英战力评测」的历史和页面上当前的结果')) return;
    const rest = readSnaps().filter(s => !(s && s.parts && s.parts.weak && Object.keys(s.parts).length === 1));
    try {
        localStorage.setItem(SNAP_KEY, JSON.stringify(rest));
    } catch (e) { /* 配额满时删条目反而更小，不处理 */ }
    if (snapStatusEl) snapStatusEl.textContent = `🗑 弱精英快照已清空（保留其他 ${rest.length} 条）`;
});

// ============ 候选单位：运行时从游戏数据收集 M104/M100/M97 且带技能的单位 ============
// 依据 content/001-game-data.json：M104/M100/M97 三档且有 skills 的单位，共 14 个（明教 8 / 六大派 6）。
//   以「带技能」为准，不再依赖 named 标记。
function collectCands() {
    const out = [];
    for (const [n, c] of Object.entries((game && game.characters) || {})) {
        if (!M_TIERS.includes(c.m) || Object.keys(c.skills || {}).length === 0) continue;
        out.push({ name: n, camp: (c.tags || []).includes('明教') ? '明教' : (c.tags || []).includes('六大派') ? '六大派' : '?', m: c.m, side: (c.tags || []).includes('明教') ? 'ally' : 'enemy' });
    }
    return out;
}
// 2026-11-13：按 M 值分档展示，每档一组「全选 / 全不选」，默认全选；
//   这样后期可以只勾某一档（如只测 M104）跑批，不用逐个点。
function renderCands() {
    if (!candRowEl) return;
    const cands = collectCands();
    if (!cands.length) {
        candRowEl.innerHTML = '<span style="color:#888;font-size:12px;">没有匹配候选（M104/M100/M97 带技能单位）</span>';
        return;
    }
    const groups = M_TIERS
        .map(m => ({ m, list: cands.filter(c => c.m === m).sort((a, b) => a.name.localeCompare(b.name, 'zh')) }))
        .filter(g => g.list.length);
    candRowEl.innerHTML = groups.map(g =>
        `<div class="weak-cand-group" data-m="${g.m}">`
        + `<span class="weak-cand-tier">M${g.m}（${g.list.length}）</span>`
        + '<button type="button" class="weak-cand-all" data-act="all">全选</button>'
        + '<button type="button" class="weak-cand-all" data-act="none">全不选</button>'
        + g.list.map(c => `<label><input type="checkbox" class="weak-elite-cand-check" value="${c.name}" checked>${c.name}（${c.camp}）</label>`).join('')
        + '</div>').join('');
    // 档位按钮只作用于本组，不碰其他档位
    candRowEl.querySelectorAll('.weak-cand-all').forEach(btn => {
        btn.addEventListener('click', () => {
            const on = btn.dataset.act === 'all';
            btn.closest('.weak-cand-group').querySelectorAll('.weak-elite-cand-check').forEach(cb => { cb.checked = on; });
        });
    });
}

// 启动：加载游戏数据后渲染候选；元素缺失则整块不启动（不注册监听、不抛错）
async function boot() {
    if (!startBtn || !candRowEl) return;
    try {
        await loadHexEnhanceData();
        game = await loadGameData();
        renderCands();
        restoreLatestWeak();                 // 上次跑过就直接把表摆出来，不用重跑也不用选历史
    } catch (e) {
        candRowEl.innerHTML = `<span style="color:#ff5252;font-size:12px;">候选名单加载失败：${(e && e.message) || e}</span>`;
    }
}

// ============ 弱精英评测：同种子直接 A/B（自然局 vs 换入局，逐场配对） ============
// 口径（同 839 V3.1.0 / 816 kind:'unitAB' V1.28.0）：自然局 = 建队流原样；换入局 = 同种子重建阵容后把该侧一名普通成员
//   换成候选（站位继承、独立 rng 初始化），逐场配对。评测期该侧留一个同档同职无技能白板替身位；候选自然在场则原位配白板。
//   Δ = 干净局（原位配对/白板坑）内的 (换入胜 − 自然胜)/配对场；带技能坑、全具名兜底局不算进主 Δ（脏局）。
//   噪声半宽 = 1.96·√(翻盘数)/干净场×100，区间跨 0 = 分不出真差距（打灰）。胜 = 明教。
async function runWeakEval() {
    const stages = Array.from(document.querySelectorAll('.weak-elite-stage-check:checked')).map(cb => parseInt(cb.value));
    if (stages.length === 0) { alert('请至少选择一个关卡'); return; }
    const cands = collectCands();
    const checked = new Set(Array.from(document.querySelectorAll('.weak-elite-cand-check:checked')).map(cb => cb.value));
    const units = cands.filter(c => checked.has(c.name));
    if (!units.length) { alert('请至少勾选一个候选单位'); return; }

    const RUNS = parseInt(runsInput && runsInput.value, 10) || 400;
    const enemyHex = enemyHexOn();
    const startT = performance.now();
    const masterSeed = readSeed();

    startBtn.disabled = true;
    resultEl.innerHTML = '<div class="elite-empty">运行中...</div>';
    progressEl.textContent = `准备开跑：${stages.length} 关 × ${RUNS} 场 × ${units.length} 候选 × 2 局/场（自然+换入）…`;

    // byStage[st][名字] = 该单位在该关的配对累加器（同 816 runUnitABJob 返回口径）
    const newAgg = () => ({ runs: 0, natWins: 0, forceWins: 0, flipWin: 0, flipLose: 0, sumDmg: 0, sumTaken: 0, sumSurv: 0, sumRebound: 0, kinds: {} });
    const byStage = {};
    for (const st of stages) {
        byStage[st] = {};
        for (const u of units) byStage[st][u.name] = newAgg();
    }

    // 每关每个分片一个 seed，该分片内所有候选共用——同种子逐场配对才干净
    const jobs = [];
    for (const stage of stages) {
        const chunks = Math.ceil(RUNS / CHUNK);
        for (let c = 0; c < chunks; c++) {
            const n = Math.min(CHUNK, RUNS - c * CHUNK);
            if (n <= 0) continue;
            const seed = masterSeed + stage * 131;
            for (const u of units) jobs.push({ stage, seed, startIndex: c * CHUNK, runs: n, elite: u.name, side: u.side, label: `第${stage}关#${c + 1}·${u.name}` });
        }
    }

    try {
        await runParallel({
            jobs,
            kind: 'unitAB',
            nextJobMsg: (job, id) => ({ jobId: id, kind: 'unitAB', stage: job.stage, seed: job.seed, startIndex: job.startIndex, runs: job.runs, elite: job.elite, side: job.side, enemyHex }),
            onJobDone: (finished, total, job, part) => {
                const slot = byStage[job.stage] && byStage[job.stage][job.elite];
                if (slot) {
                    for (const k of Object.keys(slot)) {
                        if (k === 'kinds') continue;
                        if (typeof slot[k] === 'number') slot[k] += Number((part && part[k]) || 0);
                    }
                    const pk = (part && part.kinds) || {};
                    for (const [kk, vv] of Object.entries(pk)) {
                        const dst = slot.kinds[kk] || (slot.kinds[kk] = { runs: 0, natWins: 0, forceWins: 0, flipWin: 0, flipLose: 0 });
                        for (const f of ['runs', 'natWins', 'forceWins', 'flipWin', 'flipLose']) dst[f] += Number(vv && vv[f]) || 0;
                    }
                }
                progressEl.textContent = `${job.label} 完成 (${finished}/${total}，已用 ${((performance.now() - startT) / 1000).toFixed(1)}s)`;
            },
            onAllDone: () => {
                const meta = batchMeta(masterSeed);
                renderWeakResults(byStage, units, stages, { ...meta, runs: RUNS, enemyHex });
                progressEl.textContent = `✅ 弱精英评测完成，总耗时 ${((performance.now() - startT) / 1000).toFixed(1)}s`;
                if (snapStatusEl) snapStatusEl.textContent = saveWeakSnap(snapshotPart(stages, RUNS, byStage, meta)).msg;    // 跑完自动存（不必手点）
            }
        });
    } catch (e) {
        console.error('[weak-elite-eval] 弱精英评测异常:', e);
        resultEl.innerHTML = `<div class="elite-empty">出错：${e.message}<br>完整堆栈已输出到 F12 控制台</div>`;
        progressEl.textContent = '❌ 弱精英评测异常';
    } finally {
        startBtn.disabled = false;
    }
}

// ============ 结果渲染：明教侧 / 六大派侧两张子表，DOM 与样式沿用 elite-table 系列 ============
// 单元格式（同 839 语义）：单关 = Δ；总行 = Δ + 配对场次
// 着色只按「对明教胜率」的方向：Δ>0 = 换入后明教更容易赢（绿），Δ<0 = 明教更难赢（红）。
// 不再按己方阵营反转，也不再让噪声带把所有格子染灰。
const deltaColor = (d) => (d > 0 ? '#4caf50' : '#ff5252');

// 干净局 = 原位配对（候选自然在场，换白板替身）+ 白板坑（顶掉无技能普通兵）；脏局单列不混进主 Δ
const CLEAN_KINDS = ['inPlace', 'plainClean'];
const newStat = () => ({ runs: 0, natWins: 0, forceWins: 0, flipWin: 0, flipLose: 0 });
function sumKinds(kinds, list) {
    if (!kinds) return null;
    const out = newStat();
    let any = false;
    for (const k of list) {
        const v = kinds[k];
        if (!v) continue;
        any = true;
        for (const f of Object.keys(out)) out[f] += Number(v[f]) || 0;
    }
    return any ? out : null;
}
const dOfStat = (st) => (st && st.runs ? (st.forceWins - st.natWins) / st.runs * 100 : null);
const noiseHalfOf = (st) => (st && st.runs ? 1.96 * Math.sqrt(Math.max(0, (st.flipWin || 0) + (st.flipLose || 0))) / st.runs * 100 : null);
const sigColor = (d, half) => (d == null ? '#888' : d - half > 0 ? '#4caf50' : d + half < 0 ? '#ff5252' : '#888');

function deltaOf(stAgg, name) {
    const e = stAgg && stAgg[name];
    if (!e || !e.runs) return null;
    const clean = sumKinds(e.kinds, CLEAN_KINDS);
    const cd = clean ? dOfStat(clean) : null;
    const half = clean ? noiseHalfOf(clean) : null;
    return {
        d: dOfStat(e), wr: e.forceWins / e.runs * 100, runs: e.runs, flipWin: e.flipWin, flipLose: e.flipLose,
        hasKinds: !!e.kinds,
        dirtyRuns: e.kinds ? Math.max(0, e.runs - (clean ? clean.runs : 0)) : 0,
        clean: clean && clean.runs ? { d: cd, half, runs: clean.runs } : null
    };
}

function renderWeakResults(byStage, units, stages, meta) {
    const fmtD = d => `${d >= 0 ? '+' : ''}${d.toFixed(1)}`;

    // 只留「对胜率的帮助」：行 = 单位，列 = 各关 Δ + 总Δ；行按 M 值分档（M104 / M100 / M97）
    const rowsOf = (list) => list.map(u => {
        const cells = stages.map(st => deltaOf(byStage[st], u.name));
        const t = newStat();
        const kAgg = {};
        for (const st of stages) {
            const a = byStage[st] && byStage[st][u.name];
            if (!a) continue;
            for (const k of Object.keys(t)) t[k] += a[k] || 0;
            for (const [kk, vv] of Object.entries(a.kinds || {})) {
                const dst = kAgg[kk] || (kAgg[kk] = newStat());
                for (const f of Object.keys(dst)) dst[f] += Number(vv[f]) || 0;
            }
        }
        const hasKinds = Object.keys(kAgg).length > 0;
        const tc = sumKinds(kAgg, CLEAN_KINDS);
        const totD = dOfStat(t);
        const totClean = tc && tc.runs ? { d: dOfStat(tc), half: noiseHalfOf(tc), runs: tc.runs } : null;
        // 跨关一致性：干净 Δ 与总Δ同向（同号）的关卡数 / 有干净局数据的关卡数
        const cds = cells.map(c => (c && c.clean ? c.clean.d : null)).filter(v => v != null);
        const dir = totClean ? Math.sign(totClean.d) : 0;
        const agree = dir === 0 ? null : { n: cds.filter(v => Math.sign(v) === dir).length, m: cds.length };
        return { u, cells, t, totD, totClean, hasKinds, agree };
    }).sort((a, b) => {
        const av = a.u.side === 'ally' ? 1 : -1;   // 按「对己方阵营的增益」排序
        const ad = a.totClean ? a.totClean.d : (a.totD == null ? -999 : a.totD);
        const bd = b.totClean ? b.totClean.d : (b.totD == null ? -999 : b.totD);
        return av * bd - av * ad;
    });

    const sideBlock = (title, list, note) => {
        let html = `<div style="font-weight:bold;margin:14px 0 6px">${title}</div>`;
        if (!list.length) return html + '<div class="elite-empty">本次未勾选该侧候选</div>';
        const rows = rowsOf(list);
        const span = stages.length + 2;

        html += '<table class="elite-table weak-elite-table"><tr><th class="elite-th" style="text-align:left">单位</th>';
        for (const st of stages) html += `<th class="elite-th">第${st}关</th>`;
        html += '<th class="elite-th">总Δ</th></tr>';

        for (const mTier of M_TIERS) {
            const tierRows = rows.filter(r => r.u.m === mTier);
            if (!tierRows.length) continue;
            html += `<tr><td colspan="${span}" style="text-align:left;color:#7fb3ff;background:#1e2a45;font-weight:bold;padding:5px 8px">M${mTier}</td></tr>`;
            for (const { u, cells, t, totD, totClean, hasKinds, agree } of tierRows) {
                html += `<tr><td class="elite-stage" style="text-align:left">${u.name}</td>`;
                for (const c of cells) {
                    if (!c) { html += '<td class="elite-cell">—</td>'; continue; }
                    if (!c.hasKinds) {   // 旧快照/旧 worker：无分类数据，退回全样本 Δ
                        html += `<td class="elite-cell"><span style="color:${deltaColor(c.d)}">${fmtD(c.d)}</span>`
                            + `<div class="cell-sub">${c.runs}场·旧口径</div></td>`;
                    } else if (c.clean) {
                        html += `<td class="elite-cell"><span style="color:${sigColor(c.clean.d, c.clean.half)}">${fmtD(c.clean.d)}</span>`
                            + `<div class="cell-sub">±${c.clean.half.toFixed(1)} · ${c.clean.runs}场</div></td>`;
                    } else {
                        html += `<td class="elite-cell"><span style="color:#888">—</span>`
                            + `<div class="cell-sub">无干净场（脏${c.dirtyRuns}场）</div></td>`;
                    }
                }
                let totHtml;
                if (!hasKinds) {
                    const totStyle = totD == null ? 'color:#888' : `color:${deltaColor(totD)}`;
                    totHtml = `<span style="${totStyle};font-weight:bold">${totD == null ? '—' : fmtD(totD)}</span>`
                        + `<div class="cell-sub">${t.runs} 场</div>`;
                } else if (totClean) {
                    const ag = agree && agree.m ? ` · 一致 ${agree.n}/${agree.m}` : '';
                    totHtml = `<span style="color:${sigColor(totClean.d, totClean.half)};font-weight:bold">${fmtD(totClean.d)}</span>`
                        + `<div class="cell-sub">±${totClean.half.toFixed(1)} · 净${totClean.runs}/${t.runs}场${ag}</div>`;
                } else {
                    totHtml = `<span style="color:#888;font-weight:bold">—</span>`
                        + `<div class="cell-sub">无干净场（脏${t.runs}场）</div>`;
                }
                html += `<td class="elite-cell">${totHtml}</td></tr>`;
            }
        }
        html += '</table>';
        html += `<div style="font-size:11px;color:#999;margin-top:6px;">${note}</div>`;
        return html;
    };

    const ally = units.filter(u => u.side === 'ally');
    const enemy = units.filter(u => u.side === 'enemy');
    let html = metaLine(meta);
    html += sideBlock(`🐦 明教侧带技能单位（M${M_TIERS.join('/M')}，选 ${ally.length} 个）`, ally,
        'Δ = 干净局内的配对胜率差（换入 − 白板替身，单位 %，胜=明教）：只算白板坑/原位配对的局，顶掉带技能者（带技能坑）和全具名兜底局剔除不算。± 为 95% 配对噪声半宽，区间跨 0 打灰 = 分不出真差距。绿 = 换入后明教更容易赢，红 = 更难赢。子行「净/总场」= 干净场/全部配对场；「一致 k/m」= 各关干净 Δ 与总Δ同向的关数。');
    html += sideBlock(`🗡 六大派侧带技能单位（M${M_TIERS.join('/M')}，选 ${enemy.length} 个）`, enemy,
        'Δ 仍是明教胜率的变化：红 = 换入后明教胜率被压下去（该单位对明教威胁大），绿 = 反而帮了明教；灰 = 落在噪声内分不出。');
    html += `<div style="font-size:11px;color:#999;margin-top:8px;">seed=${meta.seed} · ${meta.enemyHex ? '双' : '单'}海克斯 · 每关目标 ${meta.runs == null ? '?' : meta.runs} 场（见各表「场」）。单关列噪声大，跨关结论看总Δ+一致关数。</div>`;
    resultEl.innerHTML = html;
    attachCopyBtn(resultEl);
}

// ============ 复制结果表（同 812） ============
function fallbackCopyElite(text) {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    return ok;
}
function attachCopyBtn(host) {
    if (!host) return;
    const old = host.querySelector('.elite-copy');
    if (old) old.remove();
    if (!host.querySelector('table')) return;
    const btn = document.createElement('button');
    btn.className = 'elite-copy';
    btn.textContent = '📋 复制这张表';
    btn.style.cssText = 'display:block;margin:8px 0 4px;background:#4fc3f7;color:#1a1a2e;border:0;border-radius:6px;padding:6px 12px;font-weight:bold;cursor:pointer;font-family:monospace;font-size:12px';
    btn.addEventListener('click', async () => {
        const md = [...host.querySelectorAll('table')].map(tbl =>
            [...tbl.querySelectorAll('tr')].map((tr, i) => {
                const cells = [...tr.children].map(td => (td.textContent || '').trim().replace(/\s+/g, ' ').replace(/\|/g, '\\|') || ' ');
                let line = '| ' + cells.join(' | ') + ' |';
                if (i === 0) line += '\n| ' + cells.map(() => '---').join(' | ') + ' |';
                return line;
            }).join('\n')
        ).join('\n\n');
        let ok = true;
        try { await navigator.clipboard.writeText(md); } catch (e) { ok = fallbackCopyElite(md); }
        btn.textContent = ok ? '✅ 已复制' : '复制失败';
        setTimeout(() => { btn.textContent = '📋 复制这张表'; }, 1200);
    });
    host.appendChild(btn);
}

// 页签未挂载（元素缺失）时整块不启动：不注册监听、不抛错
if (startBtn && runsInput && progressEl && resultEl && candRowEl) {
    startBtn.addEventListener('click', runWeakEval);
    boot();
}
