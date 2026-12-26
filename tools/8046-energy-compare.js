// tools/8046-energy-compare.js — 能量对照评测（顶栏独立入口，原「平衡告警」按钮位；2026-12-26 新增）
// 预估字节数：约 15.2 KB（约 15200 字节）
// V1.0.1 | 2026-12-26 入口口径纠正：顶栏独立「⚡ 能量对照评测」按钮（不占用备用工具平衡告警卡位）
// V1.0.0 | 2026-12-26 初版：同一批种子、同一建队/海克斯随机流，每场跑两臂（开能量 / 关能量），
//   调 worker kind:'energyAB' 按场配对统计；输出「关卡整体」与「强精英单核」两张表：
//   开/关胜率、Δ 百分点、翻盘 +/−（关→开赢 / 开→关赢）与配对判读（|z|≥1.96 才算显著）。
export const VER = 'tools/8046-energy-compare.js V1.0.1';
import { runParallel, getPoolSize } from './8018-shared-worker-runner.js';

const $ = (id) => document.getElementById(id);
const STORE_KEY = 'ming_energy_compare_v1';
const CHUNK = 20;
const DEFAULT_STAGES = [2, 3, 4, 5, 6, 7];
const SOLO_UNITS = ['张无忌', '韦一笑', '小昭·姊', '小昭·妹', '金毛狮王谢逊', '寒离飒'];
const EMPTY = () => ({ runs: 0, onWins: 0, offWins: 0, drawsOn: 0, drawsOff: 0, flipWin: 0, flipLose: 0, bothWin: 0, bothLose: 0 });

let running = false;
let lastData = null;

function mergeAgg(into, src) {
    if (!into || !src) return into;
    for (const k of Object.keys(EMPTY())) into[k] = (into[k] || 0) + (Number(src[k]) || 0);
    return into;
}
function pctText(wins, n) {
    return n > 0 ? `${(wins / n * 100).toFixed(1)}%` : '—';
}
function deltaNum(onWins, offWins, n) {
    return n > 0 ? (onWins - offWins) / n * 100 : null;
}
function fmtDelta(d) {
    if (d === null) return '—';
    return `${d > 0 ? '+' : ''}${d.toFixed(1)}pp`;
}
function deltaClass(d) {
    if (d === null || Math.abs(d) < 0.05) return 'ec-dim';
    return d > 0 ? 'ec-good' : 'ec-bad';
}
function verdictOf(agg) {
    const m = (agg.flipWin || 0) + (agg.flipLose || 0);
    if (!agg.runs) return { text: '—', cls: 'ec-dim' };
    if (!m) return { text: '无差别', cls: 'ec-dim' };
    const z = (agg.flipWin - agg.flipLose) / Math.sqrt(m);
    if (z >= 1.96) return { text: `能量有利 z=${z.toFixed(2)}`, cls: 'ec-good' };
    if (z <= -1.96) return { text: `能量拖累 z=${z.toFixed(2)}`, cls: 'ec-bad' };
    return { text: `波动内 z=${z.toFixed(2)}`, cls: 'ec-dim' };
}
function stageCheckboxes() {
    return Array.from(document.querySelectorAll('#ecStages input[type="checkbox"]'));
}
function unitCheckboxes() {
    return Array.from(document.querySelectorAll('#ecUnits input[type="checkbox"]'));
}

function readForm() {
    const stages = stageCheckboxes().filter(el => el.checked).map(el => Number(el.value)).filter(n => n >= 1 && n <= 8);
    const units = unitCheckboxes().filter(el => el.checked).map(el => el.value).filter(n => SOLO_UNITS.includes(n));
    const runsRaw = Number($('ecRuns').value);
    const runs = Math.max(5, Math.min(200, Math.round(Number.isFinite(runsRaw) ? runsRaw : 20)));
    const seedRaw = ($('ecSeed').value || '').trim();
    let seed = Number(seedRaw);
    if (!Number.isFinite(seed) || seed <= 0) seed = Math.floor(Date.now() % 1000000000);
    seed = Math.floor(seed);
    return { stages, units, runs, seed, enemyHex: !!$('ecEnemyHex').checked };
}
function buildJobs(cfg) {
    const jobs = [];
    const chunks = Math.max(1, Math.ceil(cfg.runs / CHUNK));
    for (const stage of cfg.stages) {
        for (let c = 0; c < chunks; c++) {
            const n = Math.min(CHUNK, cfg.runs - c * CHUNK);
            if (n <= 0) continue;
            jobs.push({
                type: 'stage', stage, elite: null, seed: cfg.seed + stage * 131,
                startIndex: c * CHUNK, runs: n, enemyHex: cfg.enemyHex,
                label: `第${stage}关·整体 ${c + 1}/${chunks}`
            });
        }
        cfg.units.forEach((unit, u) => {
            for (let c = 0; c < chunks; c++) {
                const n = Math.min(CHUNK, cfg.runs - c * CHUNK);
                if (n <= 0) continue;
                jobs.push({
                    type: 'solo', stage, elite: unit, seed: cfg.seed + stage * 131 + u * 7717,
                    startIndex: c * CHUNK, runs: n, enemyHex: cfg.enemyHex,
                    label: `第${stage}关·${unit} ${c + 1}/${chunks}`
                });
            }
        });
    }
    return jobs;
}

function render() {
    const data = lastData;
    const box = $('ecResult');
    if (!box) return;
    if (!data) {
        box.innerHTML = '<div class="ec-empty">选好关卡与强精英后点「开始对照」。每场都跑两遍：开能量 vs 关能量（同种子），只比差值。</div>';
        return;
    }
    const meta = $('ecMeta');
    if (meta) {
        meta.textContent = `seed=${data.seed} · 每格 ${data.runs} 对（开+关共 ${data.runs * 2} 场）· 关卡 ${data.stages.join(',')} · ${data.enemyHex ? '双海克斯' : '仅明教海克斯'} · ${new Date(data.ts).toLocaleString()}`;
    }
    const stageRows = data.stages.map(stage => {
        const a = data.stageAgg[stage] || EMPTY();
        const d = deltaNum(a.onWins, a.offWins, a.runs);
        const v = verdictOf(a);
        return `<tr>
            <td>第${stage}关</td>
            <td>${pctText(a.onWins, a.runs)} <span class="ec-sub">(${a.onWins}/${a.runs})</span></td>
            <td>${pctText(a.offWins, a.runs)} <span class="ec-sub">(${a.offWins}/${a.runs})</span></td>
            <td class="${deltaClass(d)}">${fmtDelta(d)}</td>
            <td><span class="ec-good">+${a.flipWin || 0}</span> / <span class="ec-bad">-${a.flipLose || 0}</span></td>
            <td class="${v.cls}">${v.text}</td>
        </tr>`;
    }).join('');
    const unitRows = data.units.map(unit => {
        const a = data.unitAgg[unit] || EMPTY();
        const d = deltaNum(a.onWins, a.offWins, a.runs);
        const v = verdictOf(a);
        const perStage = data.stages.map(stage => {
            const s = (data.unitStageAgg[unit] && data.unitStageAgg[unit][stage]) || EMPTY();
            const sd = deltaNum(s.onWins, s.offWins, s.runs);
            return `<span class="ec-stage-chip"><b>${stage}关</b> <span class="${deltaClass(sd)}">${fmtDelta(sd)}</span></span>`;
        }).join(' ');
        return `<tr>
            <td>${unit}</td>
            <td>${pctText(a.onWins, a.runs)} <span class="ec-sub">(${a.onWins}/${a.runs})</span></td>
            <td>${pctText(a.offWins, a.runs)} <span class="ec-sub">(${a.offWins}/${a.runs})</span></td>
            <td class="${deltaClass(d)}">${fmtDelta(d)}</td>
            <td><span class="ec-good">+${a.flipWin || 0}</span> / <span class="ec-bad">-${a.flipLose || 0}</span></td>
            <td class="${v.cls}">${v.text}</td>
            <td class="ec-per-stage">${perStage}</td>
        </tr>`;
    }).join('');
    box.innerHTML = `
        <div class="ec-block">
            <div class="ec-block-title">关卡整体 <span class="ec-sub">自然局 · Δ = 开能量胜率 − 关能量胜率</span></div>
            <div class="ec-table-wrap">
                <table class="elite-table ec-table">
                    <thead><tr><th>关卡</th><th>开能量</th><th>关能量</th><th>Δ</th><th>翻盘 +/−</th><th>判读</th></tr></thead>
                    <tbody>${stageRows || '<tr><td colspan="6" class="ec-dim">未勾选关卡</td></tr>'}</tbody>
                </table>
            </div>
        </div>
        <div class="ec-block">
            <div class="ec-block-title">强精英单核 <span class="ec-sub">明教侧只保留该精英 · 分关 Δ 见最后一列</span></div>
            <div class="ec-table-wrap">
                <table class="elite-table ec-table">
                    <thead><tr><th>单位</th><th>开能量</th><th>关能量</th><th>总Δ</th><th>翻盘 +/−</th><th>判读</th><th>分关Δ</th></tr></thead>
                    <tbody>${unitRows || '<tr><td colspan="7" class="ec-dim">未勾选强精英</td></tr>'}</tbody>
                </table>
            </div>
            <div class="ec-note">翻盘 + = 关能量输、开能量赢；翻盘 − = 开能量输、关能量赢。判读用配对 z（|z|≥1.96 才算显著），样本少时会显示波动内。</div>
        </div>`;
}

function reportText(data) {
    const lines = [];
    lines.push(`能量对照评测（${data.ver}）`);
    lines.push(`seed=${data.seed} ｜ 每格 ${data.runs} 对 ｜ 关卡 ${data.stages.join(',')} ｜ ${data.enemyHex ? '双海克斯' : '仅明教海克斯'}`);
    lines.push('');
    lines.push('【关卡整体】');
    for (const stage of data.stages) {
        const a = data.stageAgg[stage] || EMPTY();
        const d = deltaNum(a.onWins, a.offWins, a.runs);
        const v = verdictOf(a);
        lines.push(`第${stage}关：开 ${pctText(a.onWins, a.runs)} (${a.onWins}/${a.runs}) ｜ 关 ${pctText(a.offWins, a.runs)} (${a.offWins}/${a.runs}) ｜ Δ ${fmtDelta(d)} ｜ 翻盘 +${a.flipWin || 0}/-${a.flipLose || 0} ｜ ${v.text}`);
    }
    lines.push('');
    lines.push('【强精英单核】');
    for (const unit of data.units) {
        const a = data.unitAgg[unit] || EMPTY();
        const d = deltaNum(a.onWins, a.offWins, a.runs);
        const v = verdictOf(a);
        const per = data.stages.map(stage => {
            const s = (data.unitStageAgg[unit] && data.unitStageAgg[unit][stage]) || EMPTY();
            return `${stage}关${fmtDelta(deltaNum(s.onWins, s.offWins, s.runs))}`;
        }).join(' ');
        lines.push(`${unit}：开 ${pctText(a.onWins, a.runs)} (${a.onWins}/${a.runs}) ｜ 关 ${pctText(a.offWins, a.runs)} (${a.offWins}/${a.runs}) ｜ 总Δ ${fmtDelta(d)} ｜ 翻盘 +${a.flipWin || 0}/-${a.flipLose || 0} ｜ ${v.text} ｜ ${per}`);
    }
    lines.push('');
    lines.push('翻盘 + = 关能量输、开能量赢；翻盘 − = 开能量输、关能量赢。');
    return lines.join('\n');
}

function saveData(data) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(data)); } catch (e) { /* 忽略 */ }
}
function loadData() {
    try {
        const raw = localStorage.getItem(STORE_KEY);
        if (!raw) return null;
        const d = JSON.parse(raw);
        if (!d || !d.stageAgg || !d.unitAgg || !Array.isArray(d.stages) || !Array.isArray(d.units)) return null;
        return d;
    } catch (e) { return null; }
}

async function startCompare() {
    if (running) return;
    const cfg = readForm();
    if (!cfg.stages.length) { $('ecProgress').textContent = '至少勾选一个关卡'; return; }
    if (!cfg.units.length) { $('ecProgress').textContent = '至少勾选一个强精英'; return; }
    running = true;
    const btn = $('ecStartBtn');
    const copyBtn = $('ecCopyBtn');
    if (btn) btn.disabled = true;
    if (copyBtn) copyBtn.disabled = true;
    const jobs = buildJobs(cfg);
    const totalPairs = jobs.reduce((s, j) => s + j.runs, 0);
    $('ecProgress').textContent = `准备 ${jobs.length} 片 · 共 ${totalPairs} 对（实际跑 ${totalPairs * 2} 场）…`;
    const stageAgg = {};
    const unitAgg = {};
    const unitStageAgg = {};
    for (const st of cfg.stages) stageAgg[st] = EMPTY();
    for (const u of cfg.units) { unitAgg[u] = EMPTY(); unitStageAgg[u] = {}; for (const st of cfg.stages) unitStageAgg[u][st] = EMPTY(); }
    const t0 = Date.now();
    try {
        await runParallel({
            jobs,
            kind: 'energyAB',
            poolSize: Math.max(1, Math.min(getPoolSize(), jobs.length)),
            nextJobMsg: (job) => ({
                jobId: job.__id, kind: 'energyAB', stage: job.stage, seed: job.seed,
                startIndex: job.startIndex, runs: job.runs, elite: job.elite, enemyHex: !!job.enemyHex
            }),
            onJobDone: (done, total, job, res) => {
                if (job.type === 'stage') {
                    mergeAgg(stageAgg[job.stage], res);
                } else if (job.elite) {
                    mergeAgg(unitAgg[job.elite], res);
                    if (!unitStageAgg[job.elite][job.stage]) unitStageAgg[job.elite][job.stage] = EMPTY();
                    mergeAgg(unitStageAgg[job.elite][job.stage], res);
                }
                $('ecProgress').textContent = `跑到 ${done}/${total} 片（${Math.round(done / total * 100)}%）…`;
            }
        });
        lastData = {
            ver: VER, ts: Date.now(), seed: cfg.seed, runs: cfg.runs,
            stages: cfg.stages.slice(), units: cfg.units.slice(), enemyHex: cfg.enemyHex,
            stageAgg, unitAgg, unitStageAgg
        };
        saveData(lastData);
        render();
        const sec = ((Date.now() - t0) / 1000).toFixed(1);
        $('ecProgress').textContent = `✅ 完成：${totalPairs} 对 / ${totalPairs * 2} 场，用时 ${sec}s`;
    } catch (e) {
        console.error('[能量对照评测] 失败', e);
        $('ecProgress').textContent = `❌ 失败：${e && e.message ? e.message : e}`;
    } finally {
        running = false;
        if (btn) btn.disabled = false;
        if (copyBtn) copyBtn.disabled = !lastData;
    }
}

function init() {
    const stageWrap = $('ecStages');
    if (stageWrap) {
        stageWrap.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map(n =>
            `<label><input type="checkbox" value="${n}"${DEFAULT_STAGES.includes(n) ? ' checked' : ''}> 第${n}关</label>`
        ).join('');
    }
    const unitWrap = $('ecUnits');
    if (unitWrap) {
        unitWrap.innerHTML = SOLO_UNITS.map(u =>
            `<label><input type="checkbox" value="${u}" checked> ${u}</label>`
        ).join('');
    }
    const startBtn = $('ecStartBtn');
    if (startBtn) startBtn.addEventListener('click', startCompare);
    const copyBtn = $('ecCopyBtn');
    if (copyBtn) copyBtn.addEventListener('click', async () => {
        if (!lastData) return;
        const text = reportText(lastData);
        try {
            await navigator.clipboard.writeText(text);
        } catch (e) {
            const ta = document.createElement('textarea');
            ta.value = text; document.body.appendChild(ta); ta.select();
            try { document.execCommand('copy'); } catch (err) { /* 忽略 */ }
            ta.remove();
        }
        const old = copyBtn.textContent;
        copyBtn.textContent = '已复制';
        setTimeout(() => { copyBtn.textContent = old; }, 1200);
    });
    const allStages = $('ecStageAll');
    if (allStages) allStages.addEventListener('click', () => {
        const boxes = stageCheckboxes();
        const on = boxes.some(b => !b.checked);
        boxes.forEach(b => { b.checked = on; });
    });
    const allUnits = $('ecUnitAll');
    if (allUnits) allUnits.addEventListener('click', () => {
        const boxes = unitCheckboxes();
        const on = boxes.some(b => !b.checked);
        boxes.forEach(b => { b.checked = on; });
    });
    const saved = loadData();
    if (saved) {
        lastData = saved;
        render();
        if (copyBtn) copyBtn.disabled = false;
        const p = $('ecProgress');
        if (p) p.textContent = '已载入上次结果；可直接改参数重新跑。';
    } else {
        if (copyBtn) copyBtn.disabled = true;
        render();
    }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
else init();