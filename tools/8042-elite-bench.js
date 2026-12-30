// tools/8042-elite-bench.js —— 工具箱「⚔ 精英评级」页签（唯一入口，2026-11-19 上线）
//
// 目标（老板定）：所有精英（明教 + 六大派）放进同一把尺子，跑一次出一张单榜，谁强谁弱看数字。
//
// 机制：
//   ① 采样：复刻交叉赛的完全二部图——明教每个被测 × 六大派每个被测各打 N 场。
//      明教被测换进固定明教骨架（6 普通兵），六大派被测换进固定六大派骨架，双方同时换 → 一对一交手。
//      worker 复用 816 kind:'templateAB'（返回明教视角 wins/draws/runs）。
//   ② 拟合：Bradley-Terry（Elo 的数学原型）解最大似然，平局按半胜计。
//      二部图天然连通（每个明教单位都打全部六大派单位），同阵营内部强弱通过共同对手间接可比。
//   ③ 归一：全体精英几何平均 = 1 → 强度分 =(对「平均精英」期望胜率 − 50%)×100。
//      1 分 = 对平均对手胜率 +1 个百分点，全体平均 = 0，跨版本可比（名单稳定时）。
//   ④ 区间：对每对胜负做 200 次二项重采样（bootstrap），给 95% 区间。
//      区间重叠 = 分不出高低（该加样本），不重叠 = 差距是真的。
//   ⑤ 存档：localStorage 'elite_bench_v1'，重跑后自动算「与上次 Δ」，改数值立刻看出谁涨谁跌。
//
// 与已删三个旧工具的关系：模板战力（靶子饱和、不能排序）、交叉积分赛（积分受对手强弱污染）、
//   关卡精英评分（只反映七关场景）都被本榜取代；2026-11-19 用户拍板全删。
export const VER = 'tools/8042-elite-bench.js V1.3.0';
// V1.3.0 | 2026-12-30 校旧尺③：新增「同池留一主榜 + 相对白板净值辅表」——每个精英单独放进自己阵营白板骨架
//   （同池只留他一个精英），对面全白板；直接给「所属阵营对白板胜率」，并与纯白板基线（POOL|base）作差得净值。
//   交叉赛强度分主榜保留不变（比的是精英之间相对强弱）；同池留一榜补的是「这个精英放进白板队值多少胜率」。
// V1.2.0 | 2026-12-30 校旧尺①：
//   ① 骨架换成真白板（明教撤掉范遥/冷谦、六大派撤掉空闻/空智，换纯无技能普通兵）——原骨架把带技能精英当「普通兵队友」，
//      被测者强度被骨架里的技能垫高/拉低；② pickGeneric 的 c.camp 判定修成按 tags（content 无 camp 字段，原来永远查不到）；
//   ③ 三渡合并成一个组合候选（金刚伏魔阵三人同场），不再拆开单测成阵；
//   ④ bootstrap 每轮一并重抽锚点胜率（原来固定点估计，区间没算进锚点误差）；
//   ⑤ 与上次存档对比先校验名单一致（勾选名单变了就不显示「与上次 Δ」）。
// V1.1.4 | 2026-12-17 进度终态改文案：跑完显示「✅ 跑完了：N 对全部完成（Xs），榜单见下方」，
//   中途显示「⏳ 跑批中 n/N 对」——原来完成时也停在「n/n」，分不清是跑完还是卡住。
// V1.1.3 | 2026-12-17 修「点了跑一次却提示 至少各选一个明教/六大派单位」：collectCands 产出只有 camp、
//   没带 tags，而 run() 用 c.tags.includes('明教') 分两栏 → 两栏恒空、直接 return。现在三个 out.push
//   统一带上 tags: c.tags || []（V1.1.2 修的渲染侧同源）。
// V1.1.2 | 2026-12-17 修「阵营列全显示派、样本恒 0 明教 × 0 六大派」：rows 里只有 camp 没有 tags，
//   渲染时却用 r.tags.includes('明教') 判定 → 判定恒 false。改为一律读 r.camp；信息行补版本号。
// V1.1.0 | 2026-11-29 跨阵营锚点校正：二部图 BT 存在一个「两侧整体等比偏移」的不可辨自由度，
//   原来靠「全体几何平均 = 1」随手把它定成「六大派整体高、明教整体低」，导致明教 6 个单位全垫底。
//   现在额外跑一对镜像锚点（同一无技能普通兵同时放进两侧骨架，各 RUNS×4 场），
//   用锚点明教侧胜率 p 解出骨架强弱比 c = p/(1−p)，把明教侧分数统一乘 c 再归一 → 两侧同一把尺子。
//   同时存档 key 升 v2（口径变了，旧的 Δ 无意义）。
// V1.0.1 | 2026-11-22 空智（只写 mechanics、没有 skills）纳入榜单：
//   原入选条件是「skills 非空」，空智的武痴/偷学全在 mechanics → 被漏掉；
//   现在 skills 或 mechanics 任一非空即算精英。pickGeneric 同步排除 mechanics 单位，避免空智被当普通兵替身。

import { runParallel } from './8018-shared-worker-runner.js';
import { loadGameData, getGameData } from '../core/201-config-5v5.js';

const startBtn = document.getElementById('ebStartBtn');
const runsInput = document.getElementById('ebRuns');
const progressEl = document.getElementById('ebProgress');
const resultEl = document.getElementById('ebResult');
const copyBtn = document.getElementById('ebCopyBtn');
const candEl = document.getElementById('ebCands');

// 固定骨架（真白板普通兵：无技能、无机制；队友永远同一批）
//   V1.2.0：原来混了范遥/冷谦/空闻/空智（都是有技能/机制的精英）进「普通兵」骨架，已换成同阵营纯白板、同职业同档 M。
const MING_SKEL = [
    { name: '颜垣', role: '防战', pos: 1 },
    { name: '吴劲草', role: '战士', pos: 2 },
    { name: '明教石虎', role: '战士', pos: 3 },
    { name: '明教弟子1', role: '战士', pos: 4 },
    { name: '明教洪午', role: '远程', pos: 7 },
    { name: '明教岳山', role: '远程', pos: 8 }
];
const SECT_SKEL = [
    { name: '俞岱岩', role: '防战', pos: 1 },
    { name: '莫声谷', role: '战士', pos: 2 },
    { name: '清虚', role: '战士', pos: 3 },
    { name: '清风', role: '战士', pos: 4 },
    { name: '明月', role: '远程', pos: 7 },
    { name: '静玄', role: '远程', pos: 8 }
];

// 跨阵营锚点：同一个「无技能普通兵」同时放进两侧骨架
//   它两侧战力相同 → 其明教侧胜率只反映骨架本身强弱，用来钉住 BT 的整体偏移
const ANCHOR = { name: '清虚', role: '战士' };

const STORE_KEY = 'elite_bench_v2';
const ROLES = ['防战', '战士', '远程', '飞行', '标枪'];
const front = r => r === '防战' || r === '战士';

let lastRows = [];
let lastText = '';

function roleOf(name) {
    const chars = getGameData()?.characters || {};
    const ch = chars[name] || chars[String(name).split('·')[0]];
    if (!ch) return null;
    if (ch.role) return ch.role;
    for (const r of ROLES) if ((ch.tags || []).includes(r)) return r;
    return null;
}

// 全部精英 = 有技能的单位（明教 + 六大派），按 M 值分档展示。
//   2026-11-19 三条口径（老板提的）：
//   ① 玄冥二老合并成一个评价单位（连体、同进同出）：采样时两人同时进六大派骨架（占 2 个实体）。
//   ② 小昭拆姐妹两档（主游戏 forceXiaoZhao 形态）：姐姐固定职业、妹妹职业随机。
//   ③ 无职业标签的具名精英（素问/说不得等 tags 里没有职业）也要进榜：
//      优先取关卡阵容里官方给过的职业（第3关变体 俞莲舟=防战 / 张松溪=远程），
//      查不到的主游戏本来就是随机四选一——榜里同样每场随机掷职业（randomRole），不按战士计。
function roleFromEncounters(name) {
    const enc = getGameData()?.encounters || {};
    const lists = Object.values(enc.enemySquads || {});
    for (const arr of Object.values(enc.squadVariants || {})) for (const v of arr) lists.push(v?.squad || []);
    for (const list of lists) {
        const hit = (list || []).find(it => it && it.name === name && it.role);
        if (hit) return hit.role;
    }
    return null;
}

function collectCands() {
    const out = [];
    const chars = getGameData()?.characters || {};
    for (const [n, c] of Object.entries(chars)) {
        if (!(c.tags || []).includes('明教') && !(c.tags || []).includes('六大派')) continue;
        // V1.0.1：空智这类「只写 mechanics、没有 skills」的精英也要进榜（武痴/偷学全在 mechanics）
        const hasSkill = Object.keys(c.skills || {}).length > 0 || (Array.isArray(c.mechanics) && c.mechanics.length > 0);
        if (!hasSkill) continue;
        const role = c.role || ROLES.find(r => (c.tags || []).includes(r)) || null;
        if (n === '鹤笔翁') continue;
        // 三渡（金刚伏魔阵）：三人同场成阵、共享回能，拆开单测测的是「脱离阵型的三渡」→ 合并成一个组合候选
        if (n === '渡厄') {
            out.push({
                name: '三渡', camp: '六大派', tags: ['六大派', '少林', '精英'], m: c.m || 115, role: '防战',
                members: [{ name: '渡厄', role: '防战' }, { name: '渡劫', role: '战士' }, { name: '渡难', role: '飞行' }],
                note: '金刚伏魔阵，三人同场'
            });
            continue;
        }
        if (n === '渡劫' || n === '渡难') continue;
        if (n === '鹿杖客') {
            out.push({
                name: '玄冥二老', camp: (c.tags || []).includes('明教') ? '明教' : (c.tags || []).includes('六大派') ? '六大派' : '?', tags: c.tags || [], m: c.m || 0, role: '远程',
                members: [{ name: '鹿杖客', role: '远程' }, { name: '鹤笔翁', role: '飞行' }],
                note: '连体，两人同场'
            });
            continue;
        }
        if (n === '小昭') {
            out.push({ name: '小昭·姊', base: '小昭', camp: (c.tags || []).includes('明教') ? '明教' : (c.tags || []).includes('六大派') ? '六大派' : '?', tags: c.tags || [], m: c.m || 0, role: role || '远程', forceXiaoZhao: 'sister' });
            out.push({ name: '小昭·妹', base: '小昭', camp: (c.tags || []).includes('明教') ? '明教' : (c.tags || []).includes('六大派') ? '六大派' : '?', tags: c.tags || [], m: c.m || 0, role: role || '远程', forceXiaoZhao: 'brother', note: '职业随机' });
            continue;
        }
        const inferred = role || roleFromEncounters(n);
        out.push({
            name: n, camp: (c.tags || []).includes('明教') ? '明教' : (c.tags || []).includes('六大派') ? '六大派' : '?', tags: c.tags || [], m: c.m || 0,
            role: inferred || null,
            randomRole: !inferred,
            note: inferred ? '' : '职业随机（每场四选一）'
        });
    }
    return out.sort((a, b) => b.m - a.m || a.name.localeCompare(b.name, 'zh'));
}

// 同阵营同职业、无技能的普通兵（用于把骨架里与被测同名的位洗净）
//   V1.2.0：content 的 character 没有 camp 字段（阵营只在 tags 里）——原来 `c.camp !== camp` 恒 true → 永远返回 null，
//   sanitize 实际没生效；改成按 tags 判阵营。
const campOfCh = (c) => ((c && c.tags) || []).includes('明教') ? '明教' : ((c && c.tags) || []).includes('六大派') ? '六大派' : '?';
const genericCache = new Map();
function pickGeneric(camp, role) {
    const key = camp + '|' + role;
    if (genericCache.has(key)) return genericCache.get(key);
    const chars = getGameData()?.characters || {};
    let best = null;
    for (const [n, c] of Object.entries(chars)) {
        if (campOfCh(c) !== camp) continue;
        if (Object.keys(c.skills || {}).length !== 0) continue;
        if (Array.isArray(c.mechanics) && c.mechanics.length) continue;   // V1.0.1 空智（mechanics 精英）不算普通兵替身
        const r = c.role || ROLES.find(x => (c.tags || []).includes(x));
        if (r !== role) continue;
        const m = c.m || 0;
        if (!best || m < best.m) best = { name: n, m };
    }
    const v = best ? best.name : null;
    genericCache.set(key, v);
    return v;
}

// 骨架净化：若被测单位本就在骨架里，先把该位换成同职业普通兵，
//   否则「换入 = 阵容不变」会让该单位强度被拉向骨架基线（假 0 分）。
function sanitize(skel, camp, candName) {
    return skel.map(u => {
        if (u.name !== candName) return { ...u };
        const g = pickGeneric(camp, u.role);
        return g ? { name: g, role: u.role, pos: u.pos } : { ...u };
    });
}

// 一次换入多个成员（玄冥二老连体：鹿+鹤同时进骨架，各占一个实体位）
function composeMany(skel, camp, members) {
    let arr = skel.map(u => ({ ...u }));
    for (const mem of members) arr = sanitize(arr, camp, mem.name);
    const used = new Set();
    for (const mem of members) {
        let i = arr.findIndex(u => !used.has(u.pos) && u.role === mem.role);
        if (i < 0) i = arr.findIndex(u => !used.has(u.pos) && front(u.role) === front(mem.role));
        if (i < 0) i = arr.findIndex(u => !used.has(u.pos));
        if (i < 0) continue;
        used.add(arr[i].pos);
        arr[i] = { name: mem.name, role: mem.role, pos: arr[i].pos };
    }
    return arr;
}

// 换入被测：同职业优先，退到同站位类（前排/后排），再退末位
//   无职业单位（randomRole）：站位固定末位，职业留给 worker 每场随机掷
function compose(skel, camp, cand) {
    const arr = sanitize(skel, camp, cand.name);
    let i = cand.role ? arr.findIndex(u => u.role === cand.role) : -1;
    if (i < 0 && cand.role) i = arr.findIndex(u => front(u.role) === front(cand.role));
    if (i < 0) i = arr.length - 1;
    arr[i] = cand.randomRole
        ? { name: cand.name, role: null, randomRole: true, pos: arr[i].pos }
        : { name: cand.name, role: cand.role, pos: arr[i].pos };
    return arr;
}

function renderCands() {
    if (!candEl) return;
    const cands = collectCands();
    if (!cands.length) { candEl.innerHTML = '<span style="color:#888;font-size:12px;">没有匹配候选（带技能的精英）</span>'; return; }
    const tiers = [...new Set(cands.map(c => c.m))].sort((a, b) => b - a);
    candEl.innerHTML = tiers.map(m => {
        const list = cands.filter(c => c.m === m);
        return `<div class="eb-cand-group" data-m="${m}">`
            + `<span class="eb-tier">M${m}（${list.length}）</span>`
            + '<button type="button" class="eb-all" data-act="all">全选</button>'
            + '<button type="button" class="eb-all" data-act="none">全不选</button>'
            + list.map(c => `<label><input type="checkbox" class="eb-cand" value="${c.name}" checked>${c.name}`
                + (c.note ? `<span style="color:#666">（${c.note}）</span>` : '')
                + `<span style="color:#777">·${(c.tags || []).includes('明教') ? '明' : '派'}</span></label>`).join('')
            + '</div>';
    }).join('');
    candEl.querySelectorAll('.eb-all').forEach(btn => btn.addEventListener('click', () => {
        const on = btn.dataset.act === 'all';
        btn.closest('.eb-cand-group').querySelectorAll('.eb-cand').forEach(cb => { cb.checked = on; });
    }));
}

// ============ Bradley-Terry 拟合 ============
// pairs: [{ i, j, w, n }]  i = 明教单位，j = 六大派单位，w = 明教胜 + 0.5×平局，n = 总场
// 返回 Map<name, s>，几何平均 = 1
function fitBT(pairs, ids, iters) {
    const s = new Map(ids.map(id => [id, 1]));
    for (let it = 0; it < iters; it++) {
        const num = new Map(ids.map(id => [id, 0]));
        const den = new Map(ids.map(id => [id, 0]));
        for (const p of pairs) {
            const si = s.get(p.i), sj = s.get(p.j);
            const d = si + sj;
            num.set(p.i, num.get(p.i) + p.w);
            num.set(p.j, num.get(p.j) + (p.n - p.w));
            den.set(p.i, den.get(p.i) + p.n / d);
            den.set(p.j, den.get(p.j) + p.n / d);
        }
        for (const id of ids) {
            const v = num.get(id) / den.get(id);
            s.set(id, Number.isFinite(v) && v > 0 ? v : 1e-9);
        }
        const g = Math.exp(ids.reduce((a, id) => a + Math.log(s.get(id)), 0) / ids.length);
        for (const id of ids) s.set(id, s.get(id) / g);
    }
    return s;
}

// 强度分 = (对平均对手期望胜率 − 50%) × 100，单位：胜率百分点
const toScore = si => (si / (si + 1) - 0.5) * 100;

// 二项重采样（正态近似，n 足够大）
function resample(w, n) {
    const p = w / n;
    const sd = Math.sqrt(Math.max(p * (1 - p), 1e-6) / n);
    const z = Math.sqrt(-2 * Math.log(Math.random() + 1e-12)) * Math.cos(2 * Math.PI * Math.random());
    return Math.min(n, Math.max(0, (p + z * sd) * n));
}

function loadStore() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch (e) { return null; }
}
function saveStore(rows, meta) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ ts: Date.now(), meta, rows })); } catch (e) {}
}

const fmt = v => (v >= 0 ? '+' : '') + v.toFixed(1);

async function run() {
    const chars = getGameData()?.characters || {};
    const picked = candEl ? [...candEl.querySelectorAll('.eb-cand:checked')].map(el => el.value) : [];
    const all = collectCands().filter(c => picked.includes(c.name));
    const ming = all.filter(c => (c.tags || []).includes('明教'));
    const six = all.filter(c => (c.tags || []).includes('六大派'));
    if (!ming.length || !six.length) { progressEl.textContent = '至少各选一个明教 / 六大派单位'; return; }

    const RUNS = Math.max(10, Math.min(300, parseInt(runsInput.value, 10) || 60));
    const jobs = [];
    for (const m of ming) for (const s of six) {
        jobs.push({
            key: m.name + '|' + s.name,
            m, s,
            // 六大派侧预先换好（worker 只认一个 cand，换的是 bUnits 明教侧）；
            //   玄冥二老走 composeMany：鹿+鹤同时进骨架（占 2 个实体位）
            aUnits: s.members ? composeMany(SECT_SKEL, '六大派', s.members) : compose(SECT_SKEL, '六大派', s),
            // 明教侧只净化同名片，换入交给 worker 的 cand（与 849 同口径）
            bUnits: sanitize(MING_SKEL, '明教', m.base || m.name),
            cand: { name: m.base || m.name, role: m.role },
            forceXiaoZhao: m.forceXiaoZhao || null,
            runs: RUNS
        });
    }
    // 跨阵营锚点对：同一普通兵同时进两侧骨架（多跑几场，单对要估得准）
    jobs.push({
        key: 'ANCHOR',
        m: ANCHOR, s: ANCHOR,
        aUnits: compose(SECT_SKEL, '六大派', ANCHOR),
        bUnits: sanitize(MING_SKEL, '明教', ANCHOR.name),
        cand: { name: ANCHOR.name, role: ANCHOR.role },
        forceXiaoZhao: null,
        runs: RUNS * 4
    });
    // V1.3.0 同池留一：纯白板基线 + 每个精英单独放进自己阵营白板骨架（对面全白板）
    jobs.push({
        key: 'POOL|base',
        aUnits: SECT_SKEL.map(u => ({ ...u })), bUnits: MING_SKEL.map(u => ({ ...u })),
        cand: null, forceXiaoZhao: null, runs: Math.max(RUNS * 2, 20)
    });
    for (const c of all) {
        if ((c.tags || []).includes('明教')) {
            jobs.push({
                key: 'POOL|' + c.name,
                aUnits: SECT_SKEL.map(u => ({ ...u })),
                bUnits: sanitize(MING_SKEL, '明教', c.base || c.name),
                cand: { name: c.base || c.name, role: c.role },
                forceXiaoZhao: c.forceXiaoZhao || null,
                runs: RUNS
            });
        } else {
            jobs.push({
                key: 'POOL|' + c.name,
                aUnits: c.members ? composeMany(SECT_SKEL, '六大派', c.members) : compose(SECT_SKEL, '六大派', c),
                bUnits: MING_SKEL.map(u => ({ ...u })),
                cand: null, forceXiaoZhao: null,
                runs: RUNS
            });
        }
    }
    progressEl.textContent = `准备 ${jobs.length} 对 × ${RUNS} 场 = ${jobs.length * RUNS} 场…`;
    startBtn.disabled = true;
    const t0 = performance.now();

    const acc = new Map();
    try {
        await runParallel({
            jobs,
            kind: 'templateAB',
            nextJobMsg: (job, id) => ({
                jobId: id, kind: 'templateAB',
                aUnits: job.aUnits, bUnits: job.bUnits,
                cand: job.cand,
                forceXiaoZhao: job.forceXiaoZhao,
                runs: job.runs, startIndex: 0
            }),
            onJobDone: (done, total, job, part) => {
                const cur = acc.get(job.key) || { wins: 0, draws: 0, runs: 0 };
                cur.wins += Number(part?.wins || 0);
                cur.draws += Number(part?.draws || 0);
                cur.runs += Number(part?.runs || 0);
                acc.set(job.key, cur);
                if (done === total) {
                    // 终态单独给一句明确的「跑完了」，不再显示 done/total，避免 n/n 到底完成还是卡住看不出来
                    progressEl.textContent = `✅ 跑完了：${total} 对全部完成（${Math.round((performance.now() - t0) / 1000)}s），榜单见下方`;
                } else if (done % 10 === 0) {
                    progressEl.textContent = `⏳ 跑批中 ${done}/${total} 对（${Math.round((performance.now() - t0) / 1000)}s）…`;
                }
            }
        });
    } catch (e) {
        progressEl.textContent = '跑批中断：' + (e?.message || e);
        startBtn.disabled = false;
        return;
    }

    // 平滑（Laplace 半分）防全胜/全负分离
    const pairs = [];
    for (const m of ming) for (const s of six) {
        const r = acc.get(m.name + '|' + s.name);
        if (!r || !r.runs) continue;
        pairs.push({
            i: m.name, j: s.name,
            n: r.runs + 1,
            w: r.wins + 0.5 * r.draws + 0.5
        });
    }
    const ids = all.map(c => c.name);
    const meta = new Map(all.map(c => [c.name, c]));
    const mingIds = new Set(ming.map(m => m.name));

    // 锚点校正：p = 锚点明教侧胜率 → 明教骨架相对六大派骨架的强弱比 c
    const ar = acc.get('ANCHOR');
    const anchorP = ar && ar.runs ? (ar.wins + 0.5 * ar.draws) / ar.runs : 0.5;
    const pc = Math.min(0.95, Math.max(0.05, anchorP));
    const campScale = pc / (1 - pc);
    // 明教侧分数 ÷ c（剥掉骨架弱项：同一单位在明教骨架里胜率更低，说明明教骨架更弱，需把它抬回来），
    //   然后重新把全体几何平均压回 1
    const applyCampScale = (sMap, cScale = campScale) => {
        for (const id of ids) if (mingIds.has(id)) sMap.set(id, Math.max(1e-12, sMap.get(id) / cScale));
        const g = Math.exp(ids.reduce((a, id) => a + Math.log(Math.max(1e-12, sMap.get(id))), 0) / ids.length);
        for (const id of ids) sMap.set(id, sMap.get(id) / g);
        return sMap;
    };

    const s0 = applyCampScale(fitBT(pairs, ids, 300));
    const score = new Map(ids.map(id => [id, toScore(s0.get(id))]));

    // bootstrap 200 次（V1.2.0：锚点本身也是采样估计，每轮一并重抽——原来固定点估计，区间没算进锚点误差）
    const boots = new Map(ids.map(id => [id, []]));
    for (let b = 0; b < 200; b++) {
        const rs = pairs.map(p => ({ i: p.i, j: p.j, n: p.n, w: resample(p.w, p.n) }));
        let cBoot = campScale;
        if (ar && ar.runs) {
            const pBoot = Math.min(0.95, Math.max(0.05, resample(ar.wins + 0.5 * ar.draws, ar.runs) / ar.runs));
            cBoot = pBoot / (1 - pBoot);
        }
        const sb = applyCampScale(fitBT(rs, ids, 120), cBoot);
        for (const id of ids) boots.get(id).push(toScore(sb.get(id)));
    }
    const lo = new Map(), hi = new Map();
    for (const id of ids) {
        const arr = boots.get(id).sort((a, b) => a - b);
        lo.set(id, arr[Math.floor(arr.length * 0.025)]);
        hi.set(id, arr[Math.floor(arr.length * 0.975)]);
    }

    // 与上次存档对比：只有本轮名单与上次完全一致才对比（勾选池变了，「与上次 Δ」没有意义）
    const idsKey = ids.slice().sort().join('|');
    const prev = loadStore();
    const samePool = !!prev && prev.meta && prev.meta.idsKey === idsKey;
    const prevMap = new Map((samePool ? (prev.rows || []) : []).map(r => [r.name, r.score]));

    // V1.3.0 同池留一榜数据：白板基线 + 各候选单边胜率（六大派侧换算成自己阵营胜率）
    const poolBase = acc.get('POOL|base');
    const poolBaseMing = poolBase && poolBase.runs ? (poolBase.wins + 0.5 * poolBase.draws) / poolBase.runs : 0.5;
    const poolBaseSect = 1 - poolBaseMing;
    const rows = all.map(c => {
        // 该单位参与的对战：明教单位 = 与每个六大派的对局；六大派同理
        let w = 0, d = 0, n = 0;
        if ((c.tags || []).includes('明教')) {
            for (const x of six) { const v = acc.get(c.name + '|' + x.name); if (v) { w += v.wins; d += v.draws; n += v.runs; } }
        } else {
            for (const x of ming) { const v = acc.get(x.name + '|' + c.name); if (v) { w += v.wins; d += v.draws; n += v.runs; } }
        }
        const pr = acc.get('POOL|' + c.name);
        let poolOwn = null, poolNet = null;
        const poolRuns = pr && pr.runs ? pr.runs : 0;
        const poolWins = pr ? (pr.wins || 0) : 0;
        const poolDraws = pr ? (pr.draws || 0) : 0;
        if (poolRuns) {
            const ownW = (poolWins + 0.5 * poolDraws) / poolRuns;
            const isMing = (c.tags || []).includes('明教');
            poolOwn = isMing ? ownW : 1 - ownW;
            poolNet = (poolOwn - (isMing ? poolBaseMing : poolBaseSect)) * 100;
        }
        return {
            name: c.name, camp: (c.tags || []).includes('明教') ? '明教' : (c.tags || []).includes('六大派') ? '六大派' : '?', m: c.m, role: c.role,
            score: score.get(c.name),
            lo: lo.get(c.name), hi: hi.get(c.name),
            wins: w, draws: d, runs: n,
            prev: prevMap.has(c.name) ? prevMap.get(c.name) : null,
            poolOwn, poolNet, poolRuns, poolWins, poolDraws
        };
    }).sort((a, b) => b.score - a.score);

    const metaSave = { runs: RUNS, ming: ming.length, six: six.length, idsKey, anchor: { name: ANCHOR.name, p: anchorP, c: campScale }, poolBase: { ming: poolBaseMing, runs: poolBase ? poolBase.runs : 0 }, ms: Math.round(performance.now() - t0) };
    saveStore(rows, metaSave);
    render(rows, {
        runs: RUNS, total: pairs.length * RUNS,
        anchor: { name: ANCHOR.name, p: anchorP, c: campScale },
        poolBase: { ming: poolBaseMing, runs: poolBase ? poolBase.runs : 0 },
        ms: Math.round(performance.now() - t0),
        prevNote: (prev && prev.rows && prev.rows.length && !samePool) ? '上次存档名单与本轮不同，Δ 列不对比' : ''
    });
    startBtn.disabled = false;
}

function render(rows, meta) {
    lastRows = rows;
    const campTag = r => r.camp === '明教'
        ? '<span style="color:#ffd700">明</span>'
        : '<span style="color:#4fc3f7">派</span>';
    const delta = r => r.prev == null ? '—' : `<span style="color:${r.score >= r.prev ? '#4caf50' : '#f44336'}">${fmt(r.score - r.prev)}</span>`;
    const overlap = (a, b) => !(a.hi < b.lo || b.hi < a.lo);

    let html = `<p style="color:#888;font-size:12px;line-height:1.6;margin:0 0 10px">`
        + `强度分 =(对「平均精英」期望胜率 − 50%)×100，单位：胜率百分点，全体平均 = 0。<br>`
        + `样本：${rows.filter(r => r.camp === '明教').length} 明教 × ${rows.filter(r => r.camp === '六大派').length} 六大派，每对 ${meta.runs} 场，共 ${meta.total} 场，耗时 ${Math.round(meta.ms / 1000)}s。｜版本 ${VER.replace(/^tools\/8042-elite-bench\.js\s*/, '')}<br>`
        + (meta.anchor
            ? `跨阵营锚点：${meta.anchor.name} 同时放两侧，明教侧胜率 ${(meta.anchor.p * 100).toFixed(1)}% → 骨架强弱比 ${meta.anchor.c.toFixed(3)}，已按此把明教侧分数校正到同一把尺子。<br>`
            : '')
        + `区间重叠 = 分不出高低（样本不够），不重叠 = 差距是真的。Δ = 与上次存档对比${meta.prevNote ? `（${meta.prevNote}）` : ''}。</p>`;
    html += '<table class="elite-table"><thead><tr>'
        + '<th>#</th><th>单位</th><th>营</th><th>M</th><th>职业</th>'
        + '<th>强度分</th><th>95% 区间</th><th>Δ 上次</th><th>胜-平-负</th><th>场次</th>'
        + '</tr></thead><tbody>';
    rows.forEach((r, i) => {
        const bg = (r.tags || []).includes('明教') ? 'rgba(255,215,0,.05)' : 'rgba(79,195,247,.05)';
        html += `<tr style="background:${bg}">`
            + `<td>${i + 1}</td><td><b>${r.name}</b></td><td>${campTag(r)}</td><td>${r.m || '—'}</td><td>${r.role || '随机'}</td>`
            + `<td style="color:${r.score >= 0 ? '#4caf50' : '#f44336'};font-weight:bold">${fmt(r.score)}</td>`
            + `<td style="color:#888">${fmt(r.lo)} ~ ${fmt(r.hi)}</td>`
            + `<td>${delta(r)}</td>`
            + `<td>${r.wins}-${r.draws}-${r.runs - r.wins - r.draws}</td>`
            + `<td>${r.runs}</td></tr>`;
    });
    html += '</tbody></table>';

    // 相邻单位区间是否可分，给一句结论
    const strong = rows[0], weak = rows[rows.length - 1];
    if (strong && weak) {
        const sep = overlap(strong, weak) ? '最强与最弱区间仍重叠，样本不足' : `最强（${strong.name} ${fmt(strong.score)}）与最弱（${weak.name} ${fmt(weak.score)}）差距显著`;
        html += `<p style="color:#aaa;font-size:12px;margin-top:10px">${sep}；极差 ${(strong.score - weak.score).toFixed(1)} 点。</p>`;
    }

    // V1.3.0 同池留一主榜 + 相对白板净值辅表（旧存档没有 poolRuns 字段则跳过）
    const poolRows = rows.filter(r => r.poolRuns > 0 && r.poolOwn != null).slice().sort((a, b) => b.poolOwn - a.poolOwn);
    if (poolRows.length) {
        html += `<h4 style="margin:18px 0 6px;color:#ffd700">同池留一主榜 · 单放白板队</h4>`
            + `<p style="color:#888;font-size:12px;line-height:1.6;margin:0 0 8px">每个精英单独放进自己阵营白板骨架（同池只留他一个精英），对面全白板。`
            + `「对白板胜率」= 他以所属阵营视角的胜率（含平局半分）；「相对白板净值」= 该胜率 − 纯白板骨架基线（明教基线 ${meta.poolBase ? (meta.poolBase.ming * 100).toFixed(1) + '%' : '—'} / 六大派基线 ${meta.poolBase ? ((1 - meta.poolBase.ming) * 100).toFixed(1) + '%' : '—'}，${meta.poolBase ? meta.poolBase.runs : 0} 场），单位百分点，含 M 档差 + 技能机制总贡献。</p>`;
        html += '<table class="elite-table"><thead><tr>'
            + '<th>#</th><th>单位</th><th>营</th><th>M</th><th>职业</th><th>对白板胜率</th><th>相对白板净值</th><th>胜-平-负</th><th>场次</th>'
            + '</tr></thead><tbody>';
        poolRows.forEach((r, i) => {
            const bg = (r.tags || []).includes('明教') ? 'rgba(255,215,0,.05)' : 'rgba(79,195,247,.05)';
            html += `<tr style="background:${bg}">`
                + `<td>${i + 1}</td><td><b>${r.name}</b></td><td>${campTag(r)}</td><td>${r.m || '—'}</td><td>${r.role || '随机'}</td>`
                + `<td style="font-weight:bold">${(r.poolOwn * 100).toFixed(1)}%</td>`
                + `<td style="color:${r.poolNet >= 0 ? '#4caf50' : '#f44336'}">${fmt(r.poolNet)}</td>`
                + `<td>${r.poolWins}-${r.poolDraws}-${r.poolRuns - r.poolWins - r.poolDraws}</td>`
                + `<td>${r.poolRuns}</td></tr>`;
        });
        html += '</tbody></table>';
    }
    resultEl.innerHTML = html;

    const L = [['#', '单位', '阵营', 'M', '职业', '强度分', 'lo', 'hi', 'Δ上次', '胜', '平', '负', '场次'].join('\t')];
    rows.forEach((r, i) => L.push([i + 1, r.name, r.camp, r.m || '', r.role || '随机', r.score.toFixed(1), r.lo.toFixed(1), r.hi.toFixed(1),
        r.prev == null ? '' : (r.score - r.prev).toFixed(1), r.wins, r.draws, r.runs - r.wins - r.draws, r.runs].join('\t')));
    if (poolRows.length) {
        L.push('');
        L.push(['同池留一主榜（单放白板队）', '', '', '', '', '对白板胜率', '相对白板净值', '胜', '平', '负', '场次'].join('\t'));
        poolRows.forEach((r, i) => L.push([i + 1, r.name, r.camp, r.m || '', r.role || '随机', (r.poolOwn * 100).toFixed(1) + '%',
            fmt(r.poolNet), r.poolWins, r.poolDraws, r.poolRuns - r.poolWins - r.poolDraws, r.poolRuns].join('\t')));
    }
    lastText = L.join('\n');
}

startBtn?.addEventListener('click', run);
copyBtn?.addEventListener('click', async () => {
    if (!lastText) return;
    try { await navigator.clipboard.writeText(lastText); copyBtn.textContent = '已复制'; }
    catch (e) { copyBtn.textContent = '复制失败'; }
    setTimeout(() => { copyBtn.textContent = '复制榜单'; }, 1500);
});

// 启动：载入游戏数据 → 渲染候选 + 上次存档
(async () => {
    if (!startBtn) return;
    try { await loadGameData(); } catch (e) { progressEl.textContent = '游戏数据加载失败：' + (e?.message || e); return; }
    renderCands();
    const prev = loadStore();
    if (prev?.rows?.length) {
        render(prev.rows, { runs: prev.meta?.runs || 0, total: prev.meta?.runs * prev.meta?.ming * prev.meta?.six || 0, ms: prev.meta?.ms || 0, poolBase: prev.meta?.poolBase || null });
        progressEl.textContent = `已载入上次榜单（${new Date(prev.ts).toLocaleString('zh-CN', { hour12: false })}）`;
    }
})();
