// tools/8046-energy-compare.js — 能量对照评测（顶栏独立入口；2026-12-26 新增）
// 预估字节数：约 28.5 KB（约 28486 字节）
// V1.2.0 | 2026-12-30 校旧尺③：接入能量三臂对照（与 8019 CLI 同口径）——面板新增「三臂对照(强制通用)」勾选框（默认勾），
//   worker energyAB 传 armGeneric：同种子多跑一臂「强制通用奥义」，表里多「强制通用」「专属Δ」两列（专属Δ=开能量−强制通用），
//   分辨能量收益来自专属奥义还是职业通用奥义；旧快照无 genRuns 字段时仍按两臂显示，不报错。
// V1.1.0 | 2026-12-28 能量对照升级：
//   ① 新增「奥义归因与能量受益」表（worker energyAB unitStats）：放出率、场均奥义、首次奥义均回合、
//      主放奥义、同种子配对场均伤害增益/治疗增益；支持按关卡、阵营筛选与多口径排序。
//   ② 新增可选「弱精英/带技能单位（明教侧带该单位）」与「四职业通用奥义（第6人模板，无海克斯）」对照，默认不勾不占额外场次。
//   ③ 全部新数据随本地快照落盘、随「复制结果」导出；旧快照字段缺失时兼容显示。
// V1.0.1 | 2026-12-26 入口口径纠正：顶栏独立「⚡ 能量对照评测」按钮（不占用备用工具平衡告警卡位）
// V1.0.0 | 2026-12-26 初版：同一批种子、同一建队/海克斯随机流，每场跑两臂（开能量 / 关能量），
//   调 worker kind:'energyAB' 按场配对统计；输出「关卡整体」与「强精英单核」两张表。
export const VER = 'tools/8046-energy-compare.js V1.2.0';
import { runParallel, getPoolSize } from './8018-shared-worker-runner.js';

const $ = (id) => document.getElementById(id);
const STORE_KEY = 'ming_energy_compare_v1';
const CHUNK = 20;
const DEFAULT_STAGES = [2, 3, 4, 5, 6, 7];
const SOLO_UNITS = ['张无忌', '韦一笑', '小昭·姊', '小昭·妹', '金毛狮王谢逊', '寒离飒'];
const WEAK_CANDIDATES = ['杨逍', '殷天正', '范遥', '冷谦', '彭莹玉', '周颠', '说不得', '庄铮', '胡青牛', '张中'];
const CAREER_UNITS = ['防战', '战士', '远程', '飞行'];
const EMPTY = () => ({ runs: 0, onWins: 0, offWins: 0, drawsOn: 0, drawsOff: 0, flipWin: 0, flipLose: 0, bothWin: 0, bothLose: 0, genWins: 0, genRuns: 0, ownWinOnly: 0, genWinOnly: 0 });
const STAT_NUM_FIELDS = ['apps', 'casts', 'castApps', 'firstRoundSum', 'dmgApps', 'dmgOn', 'dmgOff', 'healOn', 'healOff'];

let running = false;
let lastData = null;

function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

function mergeAgg(into, src) {
    if (!into || !src) return into;
    for (const k of Object.keys(EMPTY())) into[k] = (into[k] || 0) + (Number(src[k]) || 0);
    return into;
}
function mergeUnitStats(into, src) {
    if (!into || !src) return into;
    for (const [key, s] of Object.entries(src)) {
        if (!s || typeof s !== 'object') continue;
        const t = into[key] || (into[key] = {
            name: s.name || key, camp: s.camp || '', role: s.role || '',
            apps: 0, casts: 0, castApps: 0, firstRoundSum: 0,
            dmgApps: 0, dmgOn: 0, dmgOff: 0, healOn: 0, healOff: 0, skills: {}
        });
        if (!t.role && s.role) t.role = s.role;
        for (const f of STAT_NUM_FIELDS) t[f] += Number(s[f]) || 0;
        for (const [sk, n] of Object.entries(s.skills || {})) t.skills[sk] = (t.skills[sk] || 0) + (Number(n) || 0);
    }
    return into;
}
function pctText(wins, n) {
    return n > 0 ? `${(wins / n * 100).toFixed(1)}%` : '—';
}
function deltaNum(onWins, offWins, n) {
    return n > 0 ? (onWins - offWins) / n * 100 : null;
}
function fmtDelta(d) {
    if (d === null || !Number.isFinite(d)) return '—';
    return `${d > 0 ? '+' : ''}${d.toFixed(1)}pp`;
}
function fmtSigned(v, digits = 1) {
    if (v === null || !Number.isFinite(v)) return '—';
    return `${v > 0 ? '+' : ''}${v.toFixed(digits)}`;
}
function deltaClass(d) {
    if (d === null || !Number.isFinite(d) || Math.abs(d) < 0.05) return 'ec-dim';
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
function checkedValues(id) {
    return Array.from(document.querySelectorAll(`#${id} input[type="checkbox"]`)).filter(el => el.checked).map(el => el.value);
}
function renderChecks(id, items) {
    const wrap = $(id);
    if (!wrap) return;
    wrap.innerHTML = items.map(u => `<label><input type="checkbox" value="${esc(u)}" checked> ${esc(u)}</label>`).join('');
}
function renderOptionalChecks(id, items) {
    const wrap = $(id);
    if (!wrap) return;
    wrap.innerHTML = items.map(u => `<label><input type="checkbox" value="${esc(u)}"> ${esc(u)}</label>`).join('');
}

function readForm() {
    const stages = Array.from(document.querySelectorAll('#ecStages input[type="checkbox"]'))
        .filter(el => el.checked).map(el => Number(el.value)).filter(n => n >= 1 && n <= 8);
    const units = checkedValues('ecUnits').filter(n => SOLO_UNITS.includes(n));
    const weakUnits = checkedValues('ecWeakUnits').filter(n => WEAK_CANDIDATES.includes(n));
    const careers = checkedValues('ecCareers').filter(n => CAREER_UNITS.includes(n));
    const runsRaw = Number($('ecRuns').value);
    const runs = Math.max(5, Math.min(200, Math.round(Number.isFinite(runsRaw) ? runsRaw : 20)));
    const seedRaw = ($('ecSeed').value || '').trim();
    let seed = Number(seedRaw);
    if (!Number.isFinite(seed) || seed <= 0) seed = Math.floor(Date.now() % 1000000000);
    seed = Math.floor(seed);
    const armEl = $('ecGenericArm');
    return { stages, units, weakUnits, careers, runs, seed, enemyHex: !!$('ecEnemyHex').checked, armGeneric: armEl ? !!armEl.checked : true };
}

function buildJobs(cfg) {
    const jobs = [];
    const chunks = Math.max(1, Math.ceil(cfg.runs / CHUNK));
    const pushChunks = (makeJob) => {
        for (let c = 0; c < chunks; c++) {
            const n = Math.min(CHUNK, cfg.runs - c * CHUNK);
            if (n <= 0) continue;
            jobs.push({ ...makeJob(c), startIndex: c * CHUNK, runs: n });
        }
    };
    for (const stage of cfg.stages) {
        pushChunks((c) => ({
            type: 'stage', stage, elite: null, seed: cfg.seed + stage * 131,
            label: `第${stage}关·整体 ${c + 1}/${chunks}`
        }));
        cfg.units.forEach((unit, u) => {
            for (let c = 0; c < chunks; c++) {
                const n = Math.min(CHUNK, cfg.runs - c * CHUNK);
                if (n <= 0) continue;
                jobs.push({
                    type: 'solo', stage, elite: unit, weakUnit: null, career: null,
                    seed: cfg.seed + stage * 131 + u * 7717, startIndex: c * CHUNK, runs: n,
                    label: `第${stage}关·${unit} ${c + 1}/${chunks}`
                });
            }
        });
        cfg.weakUnits.forEach((unit, u) => {
            pushChunks((c) => ({
                type: 'weak', stage, elite: null, weakUnit: unit, career: null,
                seed: cfg.seed + stage * 131 + 500000 + u * 7919,
                label: `第${stage}关·弱精英${unit} ${c + 1}/${chunks}`
            }));
        });
        cfg.careers.forEach((role, r) => {
            pushChunks((c) => ({
                type: 'career', stage, elite: null, weakUnit: null, career: role,
                seed: cfg.seed + stage * 131 + 900000 + r * 1313,
                label: `第${stage}关·四职业${role} ${c + 1}/${chunks}`
            }));
        });
    }
    return jobs;
}

function pairRowsHtml(list, stageAggMap, totalAggMap, stages, withGen) {
    return list.map(name => {
        const a = totalAggMap[name] || EMPTY();
        const d = deltaNum(a.onWins, a.offWins, a.runs);
        const dg = a.genRuns ? (a.onWins - a.genWins) / a.genRuns * 100 : null;
        const v = verdictOf(a);
        const perStage = stages.map(stage => {
            const s = ((stageAggMap[name] || {})[stage]) || EMPTY();
            const sd = deltaNum(s.onWins, s.offWins, s.runs);
            return `<span class="ec-stage-chip"><b>${stage}关</b> <span class="${deltaClass(sd)}">${fmtDelta(sd)}</span></span>`;
        }).join(' ');
        const genCells = withGen
            ? `<td>${a.genRuns ? pctText(a.genWins, a.genRuns) + ' <span class="ec-sub">(' + a.genWins + '/' + a.genRuns + ')</span>' : '—'}</td>`
              + `<td class="${deltaClass(dg)}">${fmtDelta(dg)}</td>`
              + `<td><span class="ec-good">+${a.ownWinOnly || 0}</span> / <span class="ec-bad">-${a.genWinOnly || 0}</span></td>`
            : '';
        return `<tr>
            <td>${esc(name)}</td>
            <td>${pctText(a.onWins, a.runs)} <span class="ec-sub">(${a.onWins}/${a.runs})</span></td>
            ${genCells}
            <td>${pctText(a.offWins, a.runs)} <span class="ec-sub">(${a.offWins}/${a.runs})</span></td>
            <td class="${deltaClass(d)}">${fmtDelta(d)}</td>
            <td><span class="ec-good">+${a.flipWin || 0}</span> / <span class="ec-bad">-${a.flipLose || 0}</span></td>
            <td class="${v.cls}">${v.text}</td>
            <td class="ec-per-stage">${perStage}</td>
        </tr>`;
    }).join('');
}

function pairTableHtml(title, sub, list, stageAggMap, totalAggMap, stages, emptyText, withGen) {
    if (!list || !list.length) return '';
    const rows = pairRowsHtml(list, stageAggMap, totalAggMap, stages, withGen);
    const head = withGen
        ? '<th>单位</th><th>开能量(专属)</th><th>强制通用</th><th>专属Δ</th><th>专属翻盘 +/−</th><th>关能量</th><th>总Δ</th><th>翻盘 +/−</th><th>判读</th><th>分关Δ</th>'
        : '<th>单位</th><th>开能量</th><th>关能量</th><th>总Δ</th><th>翻盘 +/−</th><th>判读</th><th>分关Δ</th>';
    const cols = withGen ? 10 : 7;
    return `
        <div class="ec-block">
            <div class="ec-block-title">${esc(title)} <span class="ec-sub">${esc(sub)}</span></div>
            <div class="ec-table-wrap">
                <table class="elite-table ec-table">
                    <thead><tr>${head}</tr></thead>
                    <tbody>${rows || `<tr><td colspan="${cols}" class="ec-dim">${esc(emptyText || '暂无数据')}</td></tr>`}</tbody>
                </table>
            </div>
        </div>`;
}

function topSkillName(skills) {
    let best = '', bestN = -1;
    for (const [k, n] of Object.entries(skills || {})) {
        if (n > bestN) { best = k; bestN = n; }
    }
    return best || '—';
}

function attrRowsHtml(data) {
    const stageKey = $('ecAttrStage') ? $('ecAttrStage').value : 'all';
    const campFilter = $('ecAttrCamp') ? $('ecAttrCamp').value : 'all';
    const sortKey = $('ecAttrSort') ? $('ecAttrSort').value : 'dDmg';
    let pool = {};
    if (stageKey === 'all') pool = data.unitStatsAll || {};
    else pool = (data.unitStatsByStage || {})[stageKey] || {};

    const metricOf = (st) => {
        const apps = st.apps || 0;
        return {
            st,
            dDmg: st.dmgApps > 0 ? (st.dmgOn - st.dmgOff) / st.dmgApps : null,
            avgCasts: apps > 0 ? st.casts / apps : 0,
            castRate: apps > 0 ? st.castApps / apps : 0,
            firstR: st.castApps > 0 ? st.firstRoundSum / st.castApps : 999
        };
    };
    const rows = Object.values(pool)
        .map(metricOf)
        .filter(x => x.st.apps > 0 && (campFilter === 'all' || (campFilter === 'ally' ? x.st.camp === '明教' : x.st.camp !== '明教')));

    rows.sort((a, b) => {
        if (sortKey === 'avgCasts') return b.avgCasts - a.avgCasts || (b.dDmg || 0) - (a.dDmg || 0);
        if (sortKey === 'castRate') return b.castRate - a.castRate || b.avgCasts - a.avgCasts;
        if (sortKey === 'firstR') return a.firstR - b.firstR || b.avgCasts - a.avgCasts;
        if (sortKey === 'dDmgAsc') return (a.dDmg === null ? -9999 : a.dDmg) - (b.dDmg === null ? -9999 : b.dDmg);
        return (b.dDmg === null ? -9999 : b.dDmg) - (a.dDmg === null ? -9999 : a.dDmg);
    });

    if (!rows.length) return { html: '<tr><td colspan="9" class="ec-dim">本筛选条件下暂无奥义/伤害样本；旧快照需重跑一次才会生成归因数据。</td></tr>', count: 0 };
    const html = rows.map(({ st, dDmg }) => {
        const apps = st.apps || 0;
        const dHeal = st.dmgApps > 0 ? (st.healOn - st.healOff) / st.dmgApps : null;
        const avgDmgOn = st.dmgApps > 0 ? st.dmgOn / st.dmgApps : 0;
        const avgDmgOff = st.dmgApps > 0 ? st.dmgOff / st.dmgApps : 0;
        return `<tr>
            <td><b>${esc(st.name)}</b></td>
            <td>${esc(st.camp)}${st.role ? '·' + esc(st.role) : ''}</td>
            <td>${apps}</td>
            <td>${(st.castApps / apps * 100).toFixed(0)}%</td>
            <td>${(st.casts / apps).toFixed(2)}</td>
            <td>${st.castApps > 0 ? (st.firstRoundSum / st.castApps).toFixed(1) : '—'}</td>
            <td>${esc(topSkillName(st.skills))}</td>
            <td class="${deltaClass(dDmg)}" title="开能量场均伤害 ${avgDmgOn.toFixed(1)} vs 关能量 ${avgDmgOff.toFixed(1)}（同 uid 配对 ${st.dmgApps} 人次）">${fmtSigned(dDmg, 1)}</td>
            <td class="${deltaClass(dHeal)}">${fmtSigned(dHeal, 1)}</td>
        </tr>`;
    }).join('');
    return { html, count: rows.length };
}

function renderAttrSection(data, keep) {
    const stages = Array.isArray(data.stages) ? data.stages : [];
    const selStage = (keep && keep.stage) || 'all';
    const selCamp = (keep && keep.camp) || 'all';
    const selSort = (keep && keep.sort) || 'dDmg';
    const stageOpts = `<option value="all"${selStage === 'all' ? ' selected' : ''}>全部关卡合计</option>` +
        stages.map(s => `<option value="${s}"${String(s) === String(selStage) ? ' selected' : ''}>仅第 ${s} 关</option>`).join('');
    const attr = attrRowsHtml(data);
    return `
        <div class="ec-block">
            <div class="ec-block-title">奥义归因与能量受益 <span class="ec-sub">开能量臂实测 · 同种子配对开/关场均伤害差与回血差</span></div>
            <div class="elite-config" style="margin:4px 0 8px">
                <label>关卡</label><select id="ecAttrStage">${stageOpts}</select>
                <label>阵营</label><select id="ecAttrCamp">
                    <option value="all"${selCamp === 'all' ? ' selected' : ''}>全部</option>
                    <option value="ally"${selCamp === 'ally' ? ' selected' : ''}>仅明教</option>
                    <option value="enemy"${selCamp === 'enemy' ? ' selected' : ''}>仅六大派</option>
                </select>
                <label>排序</label><select id="ecAttrSort">
                    <option value="dDmg"${selSort === 'dDmg' ? ' selected' : ''}>能量伤害增益（高→低）</option>
                    <option value="dDmgAsc"${selSort === 'dDmgAsc' ? ' selected' : ''}>能量伤害受损（低→高）</option>
                    <option value="avgCasts"${selSort === 'avgCasts' ? ' selected' : ''}>场均奥义次数</option>
                    <option value="castRate"${selSort === 'castRate' ? ' selected' : ''}>奥义放出率</option>
                    <option value="firstR"${selSort === 'firstR' ? ' selected' : ''}>首次奥义最早回合</option>
                </select>
                <span class="ec-sub">共 ${attr.count} 个单位</span>
            </div>
            <div class="ec-table-wrap">
                <table class="elite-table ec-table">
                    <thead><tr>
                        <th>单位</th><th>阵营·职业</th><th>上场人次</th><th>放出率</th><th>场均奥义</th>
                        <th>首次均回合</th><th>主放奥义</th><th>伤害增益/人</th><th>回血增益/人</th>
                    </tr></thead>
                    <tbody>${attr.html}</tbody>
                </table>
            </div>
            <div class="ec-note">「放出率」= 该单位上场后至少放出 1 次奥义的人次占比；「伤害/回血增益」= 同一开局坑位开能量场均值 − 关能量场均值，只统计两臂都有对应人的坑位人次；召唤物只计奥义与放出率，不硬配对差值。</div>
        </div>`;
}

function render() {
    const data = lastData;
    const box = $('ecResult');
    if (!box) return;
    if (!data) {
        box.innerHTML = '<div class="ec-empty">选好关卡与强精英后点「开始对照」。每场都跑两遍：开能量 vs 关能量（同种子），只比差值，并附奥义归因表。</div>';
        return;
    }
    const keep = { stage: stageKeyValue('ecAttrStage'), camp: stageKeyValue('ecAttrCamp'), sort: stageKeyValue('ecAttrSort') };
    const meta = $('ecMeta');
    if (meta) {
        meta.textContent = `seed=${data.seed} · 每格 ${data.runs} 对（${data.armGeneric === false ? '开+关共 ' + data.runs * 2 : '三臂共 ' + data.runs * 3} 场）· 关卡 ${data.stages.join(',')} · ${data.enemyHex ? '双海克斯' : '仅明教海克斯'}${data.armGeneric === false ? '' : ' · 三臂(强制通用)'} · ${new Date(data.ts).toLocaleString()}`;
    }
    const allAggs = [...Object.values(data.stageAgg || {}), ...Object.values(data.unitAgg || {}), ...Object.values(data.weakAgg || {}), ...Object.values(data.careerAgg || {})];
    const withGen = data.armGeneric !== false && allAggs.some(a => a && a.genRuns > 0);
    const stageRows = data.stages.map(stage => {
        const a = data.stageAgg[stage] || EMPTY();
        const d = deltaNum(a.onWins, a.offWins, a.runs);
        const dg = a.genRuns ? (a.onWins - a.genWins) / a.genRuns * 100 : null;
        const v = verdictOf(a);
        const genCells = withGen
            ? `<td>${a.genRuns ? pctText(a.genWins, a.genRuns) + ' <span class="ec-sub">(' + a.genWins + '/' + a.genRuns + ')</span>' : '—'}</td>`
              + `<td class="${deltaClass(dg)}">${fmtDelta(dg)}</td>`
            : '';
        return `<tr>
            <td>第${stage}关</td>
            <td>${pctText(a.onWins, a.runs)} <span class="ec-sub">(${a.onWins}/${a.runs})</span></td>
            ${genCells}
            <td>${pctText(a.offWins, a.runs)} <span class="ec-sub">(${a.offWins}/${a.runs})</span></td>
            <td class="${deltaClass(d)}">${fmtDelta(d)}</td>
            <td><span class="ec-good">+${a.flipWin || 0}</span> / <span class="ec-bad">-${a.flipLose || 0}</span></td>
            <td class="${v.cls}">${v.text}</td>
        </tr>`;
    }).join('');

    const units = data.units || [];
    const weakUnits = data.weakUnits || [];
    const careers = data.careers || [];
    box.innerHTML = `
        <div class="ec-block">
            <div class="ec-block-title">关卡整体 <span class="ec-sub">自然局 · Δ = 开能量胜率 − 关能量胜率${withGen ? ' · 专属Δ = 开能量(专属) − 强制通用' : ''}</span></div>
            <div class="ec-table-wrap">
                <table class="elite-table ec-table">
                    <thead><tr>${withGen
                        ? '<th>关卡</th><th>开能量(专属)</th><th>强制通用</th><th>专属Δ</th><th>关能量</th><th>Δ</th><th>翻盘 +/−</th><th>判读</th>'
                        : '<th>关卡</th><th>开能量</th><th>关能量</th><th>Δ</th><th>翻盘 +/−</th><th>判读</th>'}</tr></thead>
                    <tbody>${stageRows || `<tr><td colspan="${withGen ? 8 : 6}" class="ec-dim">未勾选关卡</td></tr>`}</tbody>
                </table>
            </div>
        </div>
        ${pairTableHtml('强精英单核', '明教侧只保留该精英 · 分关 Δ 见最后一列', units, data.unitStageAgg || {}, data.unitAgg || {}, data.stages, null, withGen)}
        ${pairTableHtml('弱精英 / 带技能单位能量对照', '明教侧带该单位（自然已在场则保留）· Δ 越大说明能量越抬这个单位', weakUnits, data.weakStageAgg || {}, data.weakAgg || {}, data.stages, null, withGen)}
        ${pairTableHtml('四职业通用奥义能量对照', '明教第6人=该职业 vs 敌方第6人四职业轮转 · 无海克斯模板局 · Δ=能量带来的胜率变化', careers, data.careerStageAgg || {}, data.careerAgg || {}, data.stages, null, withGen)}
        ${renderAttrSection(data, keep)}
        <div class="ec-note">翻盘 + = 关能量输、开能量赢；翻盘 − = 开能量输、关能量赢。判读用配对 z（|z|≥1.96 才算显著），样本少时会显示波动内。${withGen ? '<br>三臂口径：强制通用 = 同样开能量但临时摘掉专属奥义触发器，全员只放职业通用奥义；专属Δ>0 表示专属奥义比职业通用奥义更赚，专属翻盘 +/− = 同种子下专属赢/通用赢的场数。' : ''}</div>`;

    for (const id of ['ecAttrStage', 'ecAttrCamp', 'ecAttrSort']) {
        const el = $(id);
        if (el) el.addEventListener('change', () => { if (lastData) render(); });
    }
}

function stageKeyValue(id) {
    const el = $(id);
    return el ? el.value : '';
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
        const dgS = a.genRuns ? (a.onWins - a.genWins) / a.genRuns * 100 : null;
        lines.push(`第${stage}关：开 ${pctText(a.onWins, a.runs)} (${a.onWins}/${a.runs})${a.genRuns ? ` ｜ 通用 ${pctText(a.genWins, a.genRuns)} (${a.genWins}/${a.genRuns}) ｜ 专属Δ ${fmtDelta(dgS)}` : ''} ｜ 关 ${pctText(a.offWins, a.runs)} (${a.offWins}/${a.runs}) ｜ Δ ${fmtDelta(d)} ｜ 翻盘 +${a.flipWin || 0}/-${a.flipLose || 0} ｜ ${v.text}`);
    }
    const appendGroup = (title, list, aggMap, stMap) => {
        if (!list || !list.length) return;
        lines.push('');
        lines.push(`【${title}】`);
        for (const unit of list) {
            const a = aggMap[unit] || EMPTY();
            const d = deltaNum(a.onWins, a.offWins, a.runs);
            const v = verdictOf(a);
            const per = data.stages.map(stage => {
                const s = ((stMap[unit] || {})[stage]) || EMPTY();
                return `${stage}关${fmtDelta(deltaNum(s.onWins, s.offWins, s.runs))}`;
            }).join(' ');
            const dgU = a.genRuns ? (a.onWins - a.genWins) / a.genRuns * 100 : null;
            lines.push(`${unit}：开 ${pctText(a.onWins, a.runs)} (${a.onWins}/${a.runs})${a.genRuns ? ` ｜ 通用 ${pctText(a.genWins, a.genRuns)} (${a.genWins}/${a.genRuns}) ｜ 专属Δ ${fmtDelta(dgU)} ｜ 专属翻盘 +${a.ownWinOnly || 0}/-${a.genWinOnly || 0}` : ''} ｜ 关 ${pctText(a.offWins, a.runs)} (${a.offWins}/${a.runs}) ｜ 总Δ ${fmtDelta(d)} ｜ 翻盘 +${a.flipWin || 0}/-${a.flipLose || 0} ｜ ${v.text} ｜ ${per}`);
        }
    };
    appendGroup('强精英单核', data.units || [], data.unitAgg || {}, data.unitStageAgg || {});
    appendGroup('弱精英/带技能单位能量对照（明教侧带该单位）', data.weakUnits || [], data.weakAgg || {}, data.weakStageAgg || {});
    appendGroup('四职业通用奥义能量对照（第6人模板，无海克斯）', data.careers || [], data.careerAgg || {}, data.careerStageAgg || {});
    lines.push('');
    lines.push('【奥义归因与能量受益（按能量伤害增益排序前 25）】');
    const attrRows = Object.values(data.unitStatsAll || {})
        .filter(st => st.apps > 0)
        .sort((a, b) => ((b.dmgOn - b.dmgOff) / Math.max(1, b.dmgApps)) - ((a.dmgOn - a.dmgOff) / Math.max(1, a.dmgApps)))
        .slice(0, 25);
    for (const st of attrRows) {
        const dDmg = st.dmgApps > 0 ? (st.dmgOn - st.dmgOff) / st.dmgApps : NaN;
        const dHeal = st.dmgApps > 0 ? (st.healOn - st.healOff) / st.dmgApps : NaN;
        lines.push(`${st.camp}|${st.name}：上场 ${st.apps} 人次 ｜ 放出率 ${(st.castApps / st.apps * 100).toFixed(0)}% ｜ 场均奥义 ${(st.casts / st.apps).toFixed(2)} ｜ 首次 ${st.castApps ? (st.firstRoundSum / st.castApps).toFixed(1) : '—'} 回合 ｜ 主放 ${topSkillName(st.skills)} ｜ 伤害增益 ${fmtSigned(dDmg, 1)} ｜ 回血增益 ${fmtSigned(dHeal, 1)}`);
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
        d.weakUnits = Array.isArray(d.weakUnits) ? d.weakUnits : [];
        d.careers = Array.isArray(d.careers) ? d.careers : [];
        return d;
    } catch (e) { return null; }
}

async function startCompare() {
    if (running) return;
    const cfg = readForm();
    if (!cfg.stages.length) { $('ecProgress').textContent = '至少勾选一个关卡'; return; }
    running = true;
    const btn = $('ecStartBtn');
    const copyBtn = $('ecCopyBtn');
    if (btn) btn.disabled = true;
    if (copyBtn) copyBtn.disabled = true;
    const jobs = buildJobs(cfg);
    const totalPairs = jobs.reduce((s, j) => s + j.runs, 0);
    $('ecProgress').textContent = `准备 ${jobs.length} 片 · 共 ${totalPairs} 对（实际跑 ${totalPairs * (cfg.armGeneric ? 3 : 2)} 场）…`;
    const stageAgg = {}, unitAgg = {}, unitStageAgg = {};
    const weakAgg = {}, weakStageAgg = {}, careerAgg = {}, careerStageAgg = {};
    const unitStatsAll = {}, unitStatsByStage = {};
    for (const st of cfg.stages) { stageAgg[st] = EMPTY(); unitStatsByStage[st] = {}; }
    for (const u of cfg.units) { unitAgg[u] = EMPTY(); unitStageAgg[u] = {}; for (const st of cfg.stages) unitStageAgg[u][st] = EMPTY(); }
    for (const u of cfg.weakUnits) { weakAgg[u] = EMPTY(); weakStageAgg[u] = {}; for (const st of cfg.stages) weakStageAgg[u][st] = EMPTY(); }
    for (const r of cfg.careers) { careerAgg[r] = EMPTY(); careerStageAgg[r] = {}; for (const st of cfg.stages) careerStageAgg[r][st] = EMPTY(); }

    const t0 = Date.now();
    try {
        await runParallel({
            jobs,
            kind: 'energyAB',
            poolSize: Math.max(1, Math.min(getPoolSize(), jobs.length)),
            nextJobMsg: (job) => ({
                jobId: job.__id, kind: 'energyAB', stage: job.stage, seed: job.seed,
                startIndex: job.startIndex, runs: job.runs, elite: job.elite || null,
                weakUnit: job.weakUnit || null, career: job.career || null,
                enemyHex: !!job.enemyHex, armGeneric: !!cfg.armGeneric
            }),
            onJobDone: (done, total, job, res) => {
                if (!res) return;
                if (job.type === 'stage') {
                    mergeAgg(stageAgg[job.stage], res);
                } else if (job.type === 'solo' && job.elite) {
                    mergeAgg(unitAgg[job.elite], res);
                    mergeAgg(unitStageAgg[job.elite][job.stage], res);
                } else if (job.type === 'weak' && job.weakUnit) {
                    mergeAgg(weakAgg[job.weakUnit], res);
                    mergeAgg(weakStageAgg[job.weakUnit][job.stage], res);
                } else if (job.type === 'career' && job.career) {
                    mergeAgg(careerAgg[job.career], res);
                    mergeAgg(careerStageAgg[job.career][job.stage], res);
                }
                mergeUnitStats(unitStatsAll, res.unitStats);
                if (!unitStatsByStage[job.stage]) unitStatsByStage[job.stage] = {};
                mergeUnitStats(unitStatsByStage[job.stage], res.unitStats);
                $('ecProgress').textContent = `跑到 ${done}/${total} 片（${Math.round(done / total * 100)}%）…`;
            }
        });
        lastData = {
            ver: VER, ts: Date.now(), seed: cfg.seed, runs: cfg.runs,
            stages: cfg.stages.slice(), units: cfg.units.slice(),
            weakUnits: cfg.weakUnits.slice(), careers: cfg.careers.slice(),
            enemyHex: cfg.enemyHex, armGeneric: cfg.armGeneric,
            stageAgg, unitAgg, unitStageAgg, weakAgg, weakStageAgg, careerAgg, careerStageAgg,
            unitStatsAll, unitStatsByStage
        };
        saveData(lastData);
        render();
        const sec = ((Date.now() - t0) / 1000).toFixed(1);
        $('ecProgress').textContent = `✅ 完成：${totalPairs} 对 / ${totalPairs * (cfg.armGeneric ? 3 : 2)} 场，用时 ${sec}s`;
    } catch (e) {
        console.error('[能量对照评测] 失败', e);
        $('ecProgress').textContent = `❌ 失败：${e && e.message ? e.message : e}`;
    } finally {
        running = false;
        if (btn) btn.disabled = false;
        if (copyBtn) copyBtn.disabled = !lastData;
    }
}

function bindToggleAll(btnId, wrapId) {
    const btn = $(btnId);
    if (!btn) return;
    btn.addEventListener('click', () => {
        const boxes = Array.from(document.querySelectorAll(`#${wrapId} input[type="checkbox"]`));
        const on = boxes.some(b => !b.checked);
        boxes.forEach(b => { b.checked = on; });
    });
}

function init() {
    const stageWrap = $('ecStages');
    if (stageWrap) {
        stageWrap.innerHTML = [1, 2, 3, 4, 5, 6, 7, 8].map(n =>
            `<label><input type="checkbox" value="${n}"${DEFAULT_STAGES.includes(n) ? ' checked' : ''}> 第${n}关</label>`
        ).join('');
    }
    renderChecks('ecUnits', SOLO_UNITS);
    renderOptionalChecks('ecWeakUnits', WEAK_CANDIDATES);
    renderOptionalChecks('ecCareers', CAREER_UNITS);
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
    bindToggleAll('ecStageAll', 'ecStages');
    bindToggleAll('ecUnitAll', 'ecUnits');
    bindToggleAll('ecWeakAll', 'ecWeakUnits');
    bindToggleAll('ecCareerAll', 'ecCareers');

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
