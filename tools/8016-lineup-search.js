import { initBattleTeams } from '../modules/330-battle-init.js';
import { eventBus } from '../infra/101-event-bus.js';
import { SeededRNG } from '../infra/102-core-utils.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { ELITE_UNIT_META, WEAK_UNIT_FLAG } from './8027-tool-registry.js';
import '../modules/301-reg-mechanics.js';   // 机制装配统一入口（25/26/27/30 顶层副作用注册）

const FIXED_ELITES = Object.entries(ELITE_UNIT_META).map(([name, m]) => ({ name, ...m }));
const WEAK_FLAGS = Object.values(WEAK_UNIT_FLAG);
const isFixedElite = u => FIXED_ELITES.some(e => u[e.flag]);
const isAnyElite = u => isFixedElite(u) || WEAK_FLAGS.some(f => u[f]);

const startBtn = document.getElementById('lsStartBtn');
const runsInput = document.getElementById('lsRunsInput');
const seedInput = document.getElementById('lsSeedInput');
const stageSelect = document.getElementById('lsStageSelect');
const forceZhangCb = document.getElementById('lsForceZhang');
const forceWeiCb = document.getElementById('lsForceWei');
const forceXieCb = document.getElementById('lsForceXieXun');
const forceHanCb = document.getElementById('lsForceHanLiSa');
const progressEl = document.getElementById('lsProgress');
const resultEl = document.getElementById('lsResult');

// 📋 复制结果：渲染后把结果区表格刮成 Markdown（一次性委托，跨重渲染有效）
let lastStats = null;
resultEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('.copy-res-btn');
    if (!btn) return;
    if (!lastStats) { progressEl.textContent = '⚠️ 先跑一次采样再复制'; return; }
    const ok = await copyText(tablesToMd(resultEl));
    progressEl.textContent = ok ? '📋 结果已复制到剪贴板' : '复制失败，可手动选中表格复制';
});

startBtn.addEventListener('click', async () => {
    const RUNS = parseInt(runsInput.value) || 200;
    const stage = parseInt(stageSelect.value) || 1;
    // 2026-11-08 种子可复现——填上次的 masterSeed 即按同样随机流重采样；留空才用 Date.now()
    const seedRaw = parseInt(seedInput ? seedInput.value : '', 10);
    const masterSeed = Number.isFinite(seedRaw) && seedRaw > 0 ? seedRaw : Date.now();
    const fz = forceZhangCb.checked;
    const fw = forceWeiCb.checked;
    const fx = forceXieCb.checked;
    const fh = forceHanCb.checked;

    startBtn.disabled = true;
    progressEl.textContent = '开始采样...';
    resultEl.innerHTML = '<div class="elite-empty">运行中...</div>';

    const stats = {
        eliteCount: { 0: 0, 1: 0, 2: 0, 3: 0 },
        combos: {},      // '张'/'韦'/'昭姊'/'昭妹'/'谢'/'寒'/'张+韦'... -> 次数
        elite: {},       // 精英名 -> { count, stdOk, stdPos }
        normals: {}      // 普通兵名 -> { count, pos: {1:n,...} }
    };

    try {
        for (let run = 0; run < RUNS; run++) {
            eventBus.clearAll();
            // 强制精英开关只在本次勾选时生效（GlobalStore 与 index 同源共享，先清残留再按需设置）
            GlobalStore.set('forceZhang', fz ? true : null);
            GlobalStore.set('forceWei', fw ? true : null);
            GlobalStore.set('forceXieXun', fx ? true : null);
            GlobalStore.set('forceHanLiSa', fh ? true : null);
            GlobalStore.set('forceXiaoZhao', null);
            for (const k of ['_forceZhang', '_forceWei', '_forceXieXun', '_forceHanLiSa', '_forceXiaoZhao']) {
                localStorage.removeItem(k);
            }
            GlobalStore.set('currentBattleState', null);
            GlobalStore.flushBattleEvents();
            // 状态已并入 unit.state，随对局对象 GC，无需清理（18-elite-state 已废弃）

            const rng = new SeededRNG(masterSeed + run * 7919 + stage * 131);
            const { allyTeam } = initBattleTeams(stage, rng);

            const elites = allyTeam.filter(isFixedElite);
            stats.eliteCount[elites.length]++;
            const combo = elites.map(e => FIXED_ELITES.find(m => e[m.flag]).tag)
                .sort().join('+') || '无';
            stats.combos[combo] = (stats.combos[combo] || 0) + 1;

            for (const e of elites) {
                const meta = FIXED_ELITES.find(m => e[m.flag]);
                const d = stats.elite[meta.name] || (stats.elite[meta.name] = {
                    count: 0, stdOk: 0, stdPos: meta.stdPos
                });
                d.count++;
                if (e.pos === d.stdPos) d.stdOk++;
            }

            for (const u of allyTeam) {
                if (isAnyElite(u)) continue;
                const d = stats.normals[u.name] || (stats.normals[u.name] = { count: 0, pos: {} });
                d.count++;
                d.pos[u.pos] = (d.pos[u.pos] || 0) + 1;
            }

            if (run % 20 === 0 || run === RUNS - 1) {
                progressEl.textContent = `采样中 ${run + 1}/${RUNS}`;
                await new Promise(res => setTimeout(res, 5));
            }
        }
        renderResult(stats, RUNS, stage, fz, fw, fx, fh, masterSeed);
        progressEl.textContent = '✅ 采样完成';
    } catch (e) {
        resultEl.innerHTML = `<div class="elite-empty">出错：${e.message}</div>`;
        progressEl.textContent = '❌ 采样异常';
    } finally {
        startBtn.disabled = false;
    }
});

function renderResult(stats, runs, stage, fz, fw, fx, fh, masterSeed) {
    lastStats = stats;
    const pct = n => (n / runs * 100).toFixed(1) + '%';
    const flag = `${fz ? ' · 强制张无忌' : ''}${fw ? ' · 强制韦一笑' : ''}${fx ? ' · 强制谢逊' : ''}${fh ? ' · 强制寒离飒' : ''}`;

    let html = `<button class="copy-res-btn" style="background:#444;color:#eee;border:none;border-radius:6px;padding:4px 12px;font-weight:bold;cursor:pointer;font-family:monospace;margin:2px 0 6px;">📋 复制结果</button>`
        + `<div class="hex-log-verdict">采样 ${runs} 场 · 第${stage}关${flag}｜种子 masterSeed=${masterSeed}</div>`;

    // 精英数量分布（规则见 modules/330-battle-init：Boss 30%；无 Boss 时强精英 1 个 90% / 2 个 10%；Boss 局 70% 带搭档）
    html += `<h3 style="color:#ffd700;margin:12px 0 6px;">精英数量分布（只数六名固定精英，未计弱精英混入）</h3>
    <table class="elite-table"><tr><th>0 个</th><th>1 个</th><th>2 个</th><th>3 个</th></tr><tr>
        <td>${stats.eliteCount[0]}（${pct(stats.eliteCount[0])}）</td>
        <td>${stats.eliteCount[1]}（${pct(stats.eliteCount[1])}）</td>
        <td>${stats.eliteCount[2]}（${pct(stats.eliteCount[2])}）</td>
        <td>${stats.eliteCount[3]}（${pct(stats.eliteCount[3])}）</td>
    </tr></table>`;

    // 组合频率
    const combos = Object.entries(stats.combos).sort((a, b) => b[1] - a[1]);
    html += `<h3 style="color:#ffd700;margin:12px 0 6px;">精英出场组合</h3>
    <table class="elite-table"><tr><th>组合</th><th>次数</th><th>占比</th></tr>`;
    for (const [combo, n] of combos) {
        html += `<tr><td>${combo || '无精英'}</td><td>${n}</td><td>${pct(n)}</td></tr>`;
    }
    html += '</table>';

    // 精英出场与固定站位验证
    const elites = Object.entries(stats.elite).sort((a, b) => b[1].count - a[1].count);
    html += `<h3 style="color:#ffd700;margin:12px 0 6px;">精英出场与固定站位</h3>
    <table class="elite-table"><tr><th>精英</th><th>出场</th><th>出场率</th><th>标准位正确</th></tr>`;
    for (const [name, d] of elites) {
        const okRate = d.count > 0 ? (d.stdOk / d.count * 100).toFixed(0) + '%' : '-';
        const color = d.stdOk === d.count ? '#4caf50' : '#ffd700';
        html += `<tr><td class="elite-stage">${name}</td><td>${d.count}</td><td>${pct(d.count)}</td>
            <td style="color:${color};font-weight:bold;">${d.stdOk}/${d.count}（P${d.stdPos} · ${okRate}）</td></tr>`;
    }
    html += '</table>';

    // 明教普通兵频率与站位分布
    const normals = Object.entries(stats.normals).sort((a, b) => b[1].count - a[1].count);
    html += `<h3 style="color:#ffd700;margin:12px 0 6px;">明教普通兵出现频率与站位分布（P1–P9）</h3>
    <table class="elite-table"><tr><th>单位</th><th>出场</th><th>占比</th><th>站位分布</th></tr>`;
    for (const [name, d] of normals) {
        const posTxt = Object.entries(d.pos).sort((a, b) => a[0] - b[0])
            .map(([p, c]) => `P${p}:${c}（${pct(c)}）`).join('  ');
        html += `<tr><td class="elite-stage">${name}</td><td>${d.count}</td><td>${pct(d.count)}</td>
            <td style="text-align:left;font-size:11px;color:#bbb;">${posTxt}</td></tr>`;
    }
    html += '</table>';
    resultEl.innerHTML = html;
}

// 把容器内所有 <table> 刮成 Markdown（带就近标题），用于「📋 复制结果」
function prevHeading(table) {
    let n = table.previousElementSibling;
    while (n) { if (/^H[1-6]$/.test(n.tagName)) return n.textContent.trim(); n = n.previousElementSibling; }
    return '';
}
function tablesToMd(container) {
    const tables = Array.from(container.querySelectorAll('table'));
    if (!tables.length) return '';
    const lines = [];
    for (const t of tables) {
        const h = prevHeading(t);
        if (h) lines.push('## ' + h);
        const mdRows = Array.from(t.querySelectorAll('tr')).map(r => Array.from(r.children)
            .map(c => c.textContent.replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim())
            .join(' | '));
        if (mdRows.length) {
            lines.push(mdRows[0]);
            lines.push(mdRows[0].split(' | ').map(() => '---').join(' | '));
            for (let i = 1; i < mdRows.length; i++) lines.push(mdRows[i]);
        }
        lines.push('');
    }
    return lines.join('\n').trim();
}
async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) { /* 落到下面兜底 */ }
    try {
        const ta = document.createElement('textarea');
        ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    } catch (e) { return false; }
}
