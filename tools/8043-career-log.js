// tools/8043-career-log.js — 生涯记录统计报表与导出（运行时记账已拆到 modules/332-career-log）
// 预估字节数：约 58.4 KB（59824 字节）
// 只存摘要（阵容/结果/单位统计/回合走势），不存 steps——localStorage 约 5MB，
//   完整战报单局几百 KB 到 2MB，只有「保存战报」按钮按需导出单局时才用。
// 摘要单局约 2~3KB，上限 200 局约 600KB。
// 写入失败（配额满/隐私模式）静默跳过，不打断战斗。
import { CONFIG } from '../core/201-config-5v5-test.js';
// 运行时读写唯一真源：modules/332-career-log.js（player/503-player-core 直接 import 它，不再经 tools）。
import { getCareerRecords, getCareerMeta, CAREER_MAX_RECORDS, getCareerModeCounts } from '../modules/332-career-log.js';
// 兼容旧调用面（dev-index 动态 import 本文件）：运行时函数原样转出。
export { summarizeRoundStep, buildCareerRecord, appendCareerRecord, getCareerRecords, clearCareerRecords, getCareerModeCounts } from '../modules/332-career-log.js';
// 海克斯中文名单一来源：与 108 表头 / 126 告警文案同源（见 8027-tool-registry.js 文件头）。
// 以前本文件另存一份手写副本，加新海克斯时若只改 127 忘改这里，就会退化成英文 key。
import { HEX_NAMES, BOSS_ELITES, SOLO_ELITES, WEAK_ELITES, M100_SKILL_ALLIES, STATS_TH } from './8027-tool-registry.js';

// ===== V2.9.2：本文件内部唯一读取入口，一律返回「按时间正序」的记录数组 =====
// 根因：modules/332 的 getCareerRecords() 在「全部模式」下是 单库.concat(双库)，
//   两库各自按时间追加，但拼接后整体不是时间序（单库全部排在双库全部前面）。
//   凡涉及「最近 / 局序 / 先后对比」的统计，直接对这个数组切片就会算错：
//   V2.9.1 只修了 recent 一处，getCareerTrend 的「最近20局 vs 前20局」和
//   exportCareerCSV 的「局序」列仍在踩同一个坑。这里下沉成统一入口，一次堵住所有消费点。
//   稳定排序：ts 相同或缺失时按原下标保序，不重排；与顺序无关的聚合统计结果不受影响。
function readRecords(hexMode) {
    return getCareerRecords(hexMode)
        .map((r, i) => ({ r, i }))
        .sort((a, b) => (Number(a.r.ts) || 0) - (Number(b.r.ts) || 0) || a.i - b.i)
        .map(x => x.r);
}

export const VER = 'tools/8043-career-log.js V3.0.1';
// V3.0.0 | 2026-11-21 | 英雄跨局聚合 getHeroAggregates 排序改「按胜率降序」（胜率相同按出场多在前）：
//   原来按出场次数排，出场最多的英雄恒排第一，强弱信息被埋（典型：135 局 41% 压在最前）。
//   小样本虚高仍由 reliable/95% 区间标注提示，排序不做隐藏过滤；报告表头与 dev-index 面板标题同步改口径。
// V2.9.3 | 2026-11-08 | 导出汇总补「版本」行：引擎版本 + content 版本取自记录（modules/332 V1.3.0 起落盘），
//   同批里跨版本或混有旧记录无版本时显式出「⚠️ 跨版本混榜」——此前只能靠 14 天新鲜度猜，看不出混版本。
// V2.9.2 | 2026-11-08 | 修「两库拼接非时间序」的剩余尾巴（工具侧一次改透）：
//   V2.9.1 只在 getCareerInsights 的 recent 局部按 ts 排序，但同一个 arr 还被
//   getCareerTrend 的「最近20 vs 前20」和 exportCareerCSV 的「局序」列按尾部切片使用，
//   在「全部模式」下这两处拿到的仍是错乱尾巴 → 趋势结论与导出的时间轴都是假的。
//   改为本文件唯一读取入口 readRecords()（稳定按 ts 正序），11 处读取全部走它；
//   recent 的局部排序随之移除。与顺序无关的聚合统计（胜率/英雄/海克斯）数值不变。
//   ★ 真源 modules/332 已在 V1.1.1 源侧按 ts 稳定升序（2026-11-08 转交落地）；本文件 re-export 的
//     getCareerRecords 现直接返回时间序，readRecords 的二次排序与之幂等，兼容外部调用面不变。
// V2.6.0 | 2026-10-30 | 联机局与体检局不再写库（老板拍板「干脆去除」）：联机是人与人、体检是 full-auto
//   无人值守，与玩家实打完全不同源，混在一起会污染胜率/英雄/海克斯全部统计。
//   ① buildCareerRecord 拒收 mode==='pvp' 与 careerLogSuppress（tests/121 V6.9.1 游戏就绪时在
//     体检 iframe 的 GlobalStore 上置真，会话期常驻）——从源头不产生这两类记录；
//   ② getCareerRecords 读取侧剔除存量联机局（历史库里有 mode:'pvp' 的旧记录）；
//   ③ 历史体检局旧记录没有任何标记、无法事后区分，要清就走「清空历史」按钮。
// V2.5.0 | 2026-10-29 | 补完模块剩余朴素指标：① 败因分析 getLossAnalysis 四条结论从「均值阈值」改 Welch 两样本均值差 95% 区间,
//   区间跨 0 即判噪声内（不再把小样本误判成「被速推/团灭/输出打不出/承伤偏高」）；突破口改用 Wilson 区间，下界过半才认。
//   ② getCareerInsights 的 hardest/easiest 加 Wilson 区间 + sig，区间跨总体胜率才认「真偏难/偏易」。与 V2.3/V2.4 同一显著性口径。
// V2.8.0 | 2026-10-31 | 双海克斯分库 + 只记人工对局：所有读取/导出函数加 hexMode 参数（'single'/'dual'/省略=合并）；
//   写入端 modules/332-career-log 已按 hexMode 分库存、按 enemyAutoHex 判定、并排除全自动（full-auto）对局；
//   报告/明细/界面均按所选模式呈现，不再把两种模式混在一起算胜率。
// V2.8.1 | 2026-10-31 | 导出补「自动级别」列：记录里已存 autoLevel（手动/自动/全自动），但此前 CSV/报告没透出，
//   无法追溯「这条是不是人工打的」。CSV 加「自动级别」列、Markdown 汇总加「人工对局构成」行。
// V2.9.1 | 2026-11-06 | ① 败因分析重写：旧版每个指标都要「区间不跨0 且 幅度够大」才下结论，小样本下全被压成
//   「噪声内/随机波动」车轱辘话，看了等于没看。改为按 |输局−赢局差距| 排序挑主因/次因（带置信度），并补
//   「输局最集中关卡」「突破口英雄」两条可直接落地的结论。② getCareerInsights 的 recent 改按 ts 排序，
//   修「全部模式」下两库拼接非时间序导致「最近」取到错乱尾巴、看起来全灰的 bug。③ 「较同关」列改名「难度校准」，
//   表头提示与报告脚注改用大白话（去掉「扣掉关卡难度」这类黑话）。
// V2.9.0 | 2026-11-06 | ① 生涯记录面板九宫格「海克斯」卡片改按胜率最高选（原按出场次数最高，回答的是"最常选"而非"最赢"）；
//   门槛 8 局防 2 局全胜假冠军，无达标时回退≥2局里胜率最高保证不空；dev-index 卡片标签改为「最赢海克斯」。
//   ② 英雄跨局表现纳入明教侧 M100 带技能角色（说不得/周颠/反伤弟子，见 827 M100_SKILL_ALLIES），与精英同列；
//   六大派侧带技能(俞莲舟/素问)是敌方、不计入明教英雄表。

// 英雄/组合少于此场次 → 标「样本少」，胜率仅供参考（3 局 100% 不等于这个英雄强）
const HERO_MIN_GAMES = STATS_TH.HERO_MIN_GAMES;
// 败因归类至少要有这么多输局才下结论（少于这个数只报「样本太少」）
const LOSS_MIN = 5;

// 海克斯显示名单一出口（V2.0.0）：content 官名 → 127 单源 → 兜底英文 key。
// 以前「取中文名」这段在 insights / getHexWinRates 里各抄一份，而 CSV 导出和 Markdown 逐局明细
// 压根没走它——直接 join('/') 原始 key，于是导出的文件里是 mindControl/meteorShower。
// 现在全部收口到这里，加新海克斯只改 content 或 127 一处。
function hexLabel(k) {
    if (!k) return '';
    try {
        const n = CONFIG.BUFFS && CONFIG.BUFFS[k] && CONFIG.BUFFS[k].name;
        if (n) return n;
    } catch (e) { /* 配置没加载（纯导出场景）就退到 127 的表 */ }
    return HEX_NAMES[k] || k;
}

// 模式显示名（V2.0.0）：CSV/报告里以前直接写 single / pvp，夹在一堆中文列里很突兀
function modeLabel(k) {
    return k === 'single' ? '单机' : (k === 'pvp' ? '联机' : (k || '未知'));
}
// 海克斯模式显示名（V2.8.0）：单海克斯 / 双海克斯，UI 与报告用
function hexModeLabel(k) {
    return k === 'dual' ? '双海克斯' : (k === 'single' ? '单海克斯' : '全部模式');
}
// 自动级别显示名（V2.8.0）：记录里存了 autoLevel，便于追溯这条是不是人工打的
function autoLevelLabel(k) {
    return k === 'manual' ? '手动' : (k === 'auto' ? '自动' : (k === 'full-auto' ? '全自动' : (k || '未知')));
}

// 明教侧「真英雄」名单（V2.1.0）：只算 Boss + 强精英 + 明教侧弱精英，名单全部取自 127 注册表，不另建副本。
//   为什么必须过滤：生涯记录里的 ally[] 混着一堆非英雄单位——普通兵（明教弟子1/2/3）、召唤物（拒马）、
//   谢逊的三狮（雄狮/幼狮/母狮）。这些单位几乎每局都在场，场次天然最高，
//   而它们的「胜率」就是队伍胜率，于是「明教弟子2 57 场 79%」稳稳霸占榜首，
//   真正该看的英雄被挤到 12 名开外。那不是英雄强度，是"跟着赢"。
//   注意 小昭 的两个形态（·姊 / ·妹）按基础名归一后再比对，避免漏掉。
// V2.9.0：纳入明教侧 M100 普通兵·带技能角色（说不得/周颠/反伤弟子，见 827 M100_SKILL_ALLIES）。
//   它们有 mechanics/skills、是真英雄，却因不是精英被旧口径当成「普通兵」挤出英雄表；
//   实际出场率不低，混在 hero 表才对得起战斗数据。六大派侧带技能角色(俞莲舟/素问)是敌方不在此列。
const ALLY_HERO_BASE = new Set(
    [...BOSS_ELITES, ...SOLO_ELITES, ...WEAK_ELITES.filter(w => w.side === 'ally').map(w => w.name), ...M100_SKILL_ALLIES]
        .map(n => String(n).split('·')[0])
);
function baseName(name) { return String(name || '').split('·')[0]; }
function isAllyHero(name) { return ALLY_HERO_BASE.has(baseName(name)); }

// Wilson 95% 区间（V1.3.0）：与 tools/126 平衡告警同口径。
// 为什么不从 126 import：126 是带 DOM 副作用的 IIFE，为了十几行数学把整个告警面板拉进来不值得。
// 公式是常数，不会漂；两端都按 z=1.96。
function wilson95(wins, n) {
    if (!(n > 0)) return null;
    const z = 1.96, p = wins / n;
    const denom = 1 + z * z / n;
    const center = (p + z * z / (2 * n)) / denom;
    const half = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / denom;
    return [Math.max(0, center - half), Math.min(1, center + half)];
}

// 共享聚合：被 exportCareerMarkdown / getCareerInsights 复用，避免「各关胜率」「主力英雄」
// 两套循环在两份导出里各写一遍（改一处忘改另一处就会漂移，输出对不上）。
// byStage: {stage: {n, w}}；byStageAsc: 升序 stage（数字字符串，如 '3'）。
export function computeCareerStats(arr) {
    const total = arr.length;
    const winA = arr.filter(r => r.winner === '明教').length;
    const winE = arr.filter(r => r.winner === '六大派').length;
    const byStage = {};
    for (const r of arr) {
        const s = r.stage || 0;
        if (!byStage[s]) byStage[s] = { n: 0, w: 0 };
        byStage[s].n++;
        if (r.winner === '明教') byStage[s].w++;
    }
    const byStageAsc = Object.keys(byStage).sort((a, b) => a - b);
    const appear = {}, heroWins = {};
    for (const r of arr) {
        const seen = new Set();
        for (const u of (r.ally || [])) {
            // V2.1.0：主力英雄也只算真英雄，否则「主力」会被每局都在的普通兵抢走
            if (!isAllyHero(u.name)) continue;
            if (seen.has(u.name)) continue;
            seen.add(u.name);
            appear[u.name] = (appear[u.name] || 0) + 1;
            if (r.winner === '明教') heroWins[u.name] = (heroWins[u.name] || 0) + 1;
        }
    }
    return { total, winA, winE, byStage, byStageAsc, appear, heroWins };
}

// V2.9.3：版本口径——记录带 engineVer / contentVer（modules/332 V1.3.0 起）。
//   同批数据跨版本（或混有旧记录无版本）必须显式告警：光看「14 天内」新鲜度分不出版本混榜。
function careerVerLine(arr) {
    const ev = [...new Set(arr.map(r => r.engineVer).filter(Boolean))];
    const cv = [...new Set(arr.map(r => r.contentVer).filter(Boolean))];
    const missing = arr.filter(r => !r.engineVer || !r.contentVer).length;
    const parts = [];
    if (ev.length) parts.push('引擎 ' + ev.join(' / '));
    if (cv.length) parts.push('内容 ' + cv.join(' / '));
    let line = '版本：' + (parts.length ? parts.join(' ｜ ') : '未记录（旧记录）');
    if (missing) line += ` ｜ ${missing} 局无版本`;
    if (ev.length > 1 || cv.length > 1 || missing > 0) {
        line += ' ｜ ⚠️ 跨版本混榜：不同引擎/内容版本（或缺版本的旧记录）不可直接横比';
    }
    return line;
}

// Markdown 导出（给 AI 分析：比 JSON 省 token 且可读）。hexMode: 'single'/'dual'/省略=合并
export function exportCareerMarkdown(hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length === 0) return null;
    const lines = [];
    lines.push(`# 光明顶 5v5 生涯记录（共 ${arr.length} 局${hexMode ? ' · ' + hexModeLabel(hexMode) : ''}）`, '');

    const { total, winA, winE, byStage, byStageAsc, appear, heroWins } = computeCareerStats(arr);
    lines.push('## 汇总');
    lines.push(`总场次 ${total} ｜ 明教 ${winA} 胜 ｜ 六大派 ${winE} 胜 ｜ 平局 ${total - winA - winE}`);
    lines.push(careerVerLine(arr));
    // 模式分布（V1.6.0 加；V1.7.0 补各模式胜率）：单机/联机分开看，且给出各自胜率，
    //   才能判断「单机局是不是把整体胜率拉高/压低」而不是只数场次
    try {
        const insM = getCareerInsights(hexMode);
        if (insM && insM.byMode && Object.keys(insM.byMode).length) {
            lines.push('模式：' + Object.entries(insM.byMode).map(([k, v]) => `${v.label} ${v.n}局(${v.winRate}%)`).join(' ｜ '));
        }
    } catch (e) {}
    // V2.8.1：人工对局构成——记录里已剔除全自动（full-auto），这里把手动/自动拆分出来，便于追溯「是不是人打的」
    try {
        const ac = {};
        for (const r of arr) { const k = r.autoLevel || '未知'; ac[k] = (ac[k] || 0) + 1; }
        if (Object.keys(ac).length) lines.push('人工对局构成：' + Object.entries(ac).map(([k, v]) => `${autoLevelLabel(k)} ${v}局`).join(' ｜ '));
    } catch (e) {}

    lines.push('各关明教胜率：' + byStageAsc
        .map(s => `s${s} ${Math.round(byStage[s].w / byStage[s].n * 100)}%(${byStage[s].n})`)
        .join(' '));

    const top = Object.entries(appear).sort((a, b) => b[1] - a[1]).slice(0, 12);
    lines.push('明教出场率 Top：' + top.map(([n, c]) =>
        `${n} ${c}局(${Math.round((heroWins[n] || 0) / c * 100)}%)`).join(' / '));
    lines.push('');

    // 分析结论（V1.6.0）：导出的 Markdown 不再只是原始数据，带上聚合/搭配/败因/趋势，
    //   直接丢给 AI 就能分析，不用它再从头算一遍。
    try {
        const agg = getHeroAggregates(false, hexMode);
        if (agg && agg.length) {
            lines.push('## 英雄表现（Boss + 强弱精英 + 明教M100带技能；按胜率降序，<8 局标「样本少」）');
            lines.push('| 英雄 | 出场 | 胜率 | 95%区间 | 难度校准 | 每回合输出 | 每回合承伤 | 每回合治疗 | 存活率 |');
            lines.push('|---|---|---|---|---|---|---|---|---|');
            for (const a of agg.slice(0, 15)) {
                const f = v => (v === null ? '—' : v);
                lines.push(`| ${a.name} | ${a.games} | ${a.winRate}%${a.reliable === false ? '（样本少）' : ''} | `
                    + `${a.ci ? a.ci[0] + '–' + a.ci[1] + '%' : '—'} | ${a.vsStagePP > 0 ? '+' : ''}${a.vsStagePP}pp | `
                    + `${f(a.dmgPerRound)} | ${f(a.takenPerRound)} | ${f(a.healPerRound)} | ${a.aliveRate}% |`);
            }
            // 交代被排除的普通兵/召唤物（V2.1.0）：不写出来，看报告的人会以为它们没出过场
            try {
                const ex = getExcludedUnits(hexMode);
                if (ex && ex.length) {
                    lines.push('> 本表只统计 Boss + 强弱精英。另有 ' + ex.length + ' 个非英雄单位未计入：'
                        + ex.slice(0, 8).map(u => `${u.name}(${u.games}局)`).join('、') + (ex.length > 8 ? ' 等' : '')
                        + '——它们几乎每局都在场，胜率就等于队伍胜率，混进来会把真英雄挤下去。');
                    lines.push('');
                }
            } catch (e) {}
            lines.push('> 口径：胜率右边「难度校准」= 这个英雄的胜率，比他出场的那些关的平均胜率高/低多少个百分点（正数=比同关平均更常赢，负数=在难一点的关就拉胯；用来去掉「只在简单关出场」的虚高）；'
                + '输出/承伤/治疗按「每存活回合」计，不用整局累计——否则第 3 回合就倒的人会被当成输出低，其实是活得短。');
            lines.push('');
        }
    } catch (e) {}
    try {
        const hi = getHeroImpact(hexMode);
        if (hi && hi.length) {
            const shown = hi.filter(h => h.reliable !== false);
            if (shown.length) {
                lines.push('## 英雄影响力（活到结束胜率 − 阵亡胜率，= 生死对胜负的拉动）');
                lines.push('| 英雄 | 出场 | 活着胜率 | 阵亡胜率 | 影响力 | 95%区间 | 判读 |');
                lines.push('|---|---|---|---|---|---|---|');
                for (const h of shown.slice(0, 15)) {
                    const ci = h.ciPP
                        ? `[${h.ciPP[0] > 0 ? '+' : ''}${h.ciPP[0]}pp, ${h.ciPP[1] > 0 ? '+' : ''}${h.ciPP[1]}pp]`
                        : '—';
                    lines.push(`| ${h.name} | ${h.games} | ${h.aliveWinRate}% | ${h.deadWinRate}% | `
                        + `${h.impactPP > 0 ? '+' : ''}${h.impactPP}pp | ${ci} | ${h.verdict || '—'} |`);
                }
                lines.push('');
                lines.push('> 这是相关不是因果：强英雄总最后倒，活着与赢自然相关；只看「拉动方向」，不归因。');
                lines.push('> 判读为「噪声内」= 95% 区间跨过 0、阵亡局太少分不出真假——别把 +Npp 当强弱铁证。');
                lines.push('');
            }
        }
    } catch (e) {}
    try {
        const pairs = getHeroPairs(HERO_MIN_GAMES, hexMode);
        if (pairs && pairs.length) {
            // V2.4.0：只把「受控对照显著」的对子当协同/拖累；不显著的 delta≥8 也压住，不冒充结论。
            const good = pairs.filter(p => p.verdict && p.verdict.startsWith('真协同')).slice(0, 5);
            const bad = pairs.filter(p => p.verdict && p.verdict.startsWith('拖累')).slice(-3).reverse();
            const noise = pairs.filter(p => p.verdict && p.verdict.startsWith('噪声内') && Math.abs(p.delta) >= 8).slice(0, 3);
            if (good.length || bad.length || noise.length) {
                lines.push('## 英雄搭配（组合胜率 vs 两人单独胜率均值；已做受控对照，只认显著项）');
                for (const p of good) lines.push(`- 协同：${p.a} + ${p.b} → ${p.winRate}%（${p.n} 局，高于各自均值 ${p.delta}pp；两人都在显著优于各自单上）`);
                for (const p of bad) lines.push(`- 拖累：${p.a} + ${p.b} → ${p.winRate}%（${p.n} 局，低于各自均值 ${-p.delta}pp；两人都在显著更差）`);
                if (noise.length) lines.push(`- 噪声内（不列协同/拖累）：${noise.map(p => `${p.a}+${p.b}(${p.delta > 0 ? '+' : ''}${p.delta}pp)`).join('、')} —— 组合与各自单上对照不显著，可能是第三人强被冒领，别当结论。`);
                lines.push('');
            }
        }
    } catch (e) {}
    try {
        const la = getLossAnalysis(hexMode);
        if (la && la.findings.length) {
            lines.push(`## 败因（${la.losses} 败 / ${la.wins} 胜）`);
            for (const f of la.findings) lines.push(`- ${f.text}`);
            lines.push('');
        }
    } catch (e) {}
    try {
        const tr = getCareerTrend(20, hexMode);
        if (tr && tr.enough) {
            lines.push(`## 最近 ${tr.window} 局 vs 之前 ${tr.window} 局（只反映先后差异，不代表因果）`);
            lines.push(`- 胜率：${tr.earlier.winRate}% → ${tr.recent.winRate}%（${tr.delta.winRate > 0 ? '+' : ''}${tr.delta.winRate}pp，20 局波动约 ±11pp）`);
            lines.push(`- 平均回合：${tr.earlier.avgRounds} → ${tr.recent.avgRounds}`);
            lines.push(`- 平均存活：${tr.earlier.avgAlive} → ${tr.recent.avgAlive}`);
            lines.push('');
        }
    } catch (e) {}

    lines.push('## 逐局明细');
    for (let i = arr.length - 1; i >= 0; i--) {
        const r = arr[i];
        const hex = (r.hex && r.hex.length) ? ` ｜ 海克斯: ${r.hex.map(hexLabel).join('/')}` : '';
        // 降到 ### —— 上面已经有了 ## 逐局明细，同级会撞层级（V1.6.0 调整）
        lines.push(`### 第 ${i + 1} 局 ｜ s${r.stage} ｜ ${r.winner}胜 ｜ ${r.rounds} 回合${hex}`);
        lines.push('明教：' + (r.ally || []).map(u =>
            `${u.name}(${u.role} ${u.pos}号) ${u.dmgDealt}输出/${u.dmgTaken}承伤${u.alive ? '' : '☠'}`).join(' ｜ '));
        lines.push('六大派：' + (r.enemy || []).map(u =>
            `${u.name}(${u.role} ${u.pos}号) ${u.dmgDealt}输出/${u.dmgTaken}承伤${u.alive ? '' : '☠'}`).join(' ｜ '));
        lines.push('走势：' + (r.roundsSummary || []).map(x =>
            `R${x.r} ${x.aDmg}:${x.eDmg}${(x.kills && x.kills.length) ? `(斩${x.kills.join('、')})` : ''}`).join(' '));
        lines.push('');
    }
    return lines.join('\n');
}

// 生涯统计卡片：给弹窗顶部用。纯读已有记录，不新增存储。
export function getCareerInsights(hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length === 0) return null;
    const total = arr.length;
    const wins = arr.filter(r => r.winner === '明教').length;
    const winRate = Math.round(wins / total * 100);
    const avgRounds = Math.round(arr.reduce((s, r) => s + (r.rounds || 0), 0) / total * 10) / 10;

    // 各关胜率 / 主力英雄来自共享聚合；hardest 与 easiest 统一要求 ≥3 局样本，
    // 避免 1 局 100% 胜率被当成「最难 / 最易」关卡（旧版 easiest 有此保护、hardest 漏了）
    const { byStage, byStageAsc, appear, heroWins } = computeCareerStats(arr);
    const stages = byStageAsc.map(s => ({ stage: +s, n: byStage[s].n, rate: byStage[s].w / byStage[s].n }));
    const hardest = stages.filter(x => x.n >= 3).sort((a, b) => a.rate - b.rate)[0] || null;
    const easiest = stages.filter(x => x.n >= 3).sort((a, b) => b.rate - a.rate)[0] || null;
    // V2.5.0：hardest/easiest 之前只按 n≥3 + 极值挑，没有「是否真偏难/偏易」的检验。
    // 现在算 Wilson 区间，区间不跨总体胜率才认「真偏难/偏易」，否则标 sig=false（区间宽、可能只是样本少）。
    const overallRate = total ? wins / total : 0.5;
    const stageSig = (o) => {
        if (!o) return null;
        const c = wilson95(byStage[o.stage].w, byStage[o.stage].n);
        const sig = o.rate < overallRate ? (c && c[1] < overallRate) : (c && c[0] > overallRate);
        return { ci: c ? [c[0], c[1]] : null, sig: !!sig };
    };
    const hardestSig = stageSig(hardest), easiestSig = stageSig(easiest);

    // 主力英雄：明教侧出场次数最多
    const topEntry = Object.entries(appear).sort((a, b) => b[1] - a[1])[0];

    // 单局最高输出：跨所有局、双方所有单位取最大 dmgDealt
    let bestHit = null;
    for (const r of arr) {
        const all = (r.ally || []).concat(r.enemy || []);
        for (const u of all) {
            const d = u.dmgDealt || 0;
            if (!bestHit || d > bestHit.dmg) bestHit = { name: u.name, dmg: Math.round(d), stage: r.stage };
        }
    }

    // 海克斯胜率：只统计出场 >=2 次的，避免单局噪声
    const hexStat = {};
    for (const r of arr) {
        for (const k of (r.hex || [])) {
            if (!hexStat[k]) hexStat[k] = { n: 0, w: 0 };
            hexStat[k].n++;
            if (r.winner === '明教') hexStat[k].w++;
        }
    }
    // V2.9.0：海克斯卡片改为按「胜率最高」选，而非「出场次数最高」。
    //   原来按出场次数排，回答的是"最常选哪个"，但卡片大数字已是胜率——选错对象就自相矛盾。
    //   用户要看的是"最赢哪个"：一个海克斯可能人人都选(出场高)却胜率平平。
    //   门槛 8 局（与 getHexWinRates 的 HEX_MIN_GAMES 同口径），避免 2 局全胜=100% 的假冠军；
    //   没有任何海克斯达 8 局时，回退到「≥2 局里胜率最高」保证卡片不空（仍按胜率，不按出场）。
    const pickHexByRate = (minN) => Object.entries(hexStat)
        .filter(([, v]) => v.n >= minN)
        .sort((a, b) => (b[1].w / b[1].n) - (a[1].w / a[1].n))[0];
    const hexTopEntry = pickHexByRate(8) || pickHexByRate(2);
    let hexTop = null;
    if (hexTopEntry) {
        const k = hexTopEntry[0], v = hexTopEntry[1];
        hexTop = { key: k, name: hexLabel(k), rate: Math.round(v.w / v.n * 100), n: v.n };
    }

    // 最近 10 局战绩（arr 已由 readRecords 保证按时间正序，老的在前，可直接取尾部）。
    const recent = arr.slice(-10).map(r => r.winner || '平局');

    // 一句话总结（纯规则，不打分）
    let summaryLine = '';
    if (total < 5) summaryLine = '样本太少（' + total + ' 局），仅供参考。';
    else if (winRate >= 80) summaryLine = '明教 ' + winRate + '% 胜率，阵容强势。';
    else if (winRate <= 30) summaryLine = '明教 ' + winRate + '% 胜率，明显吃力。';
    if (avgRounds > 0) {
        const pace = avgRounds < 8 ? '速推型对局' : (avgRounds > 15 ? '鏖战居多' : '节奏正常');
        summaryLine += (summaryLine ? ' ' : '') + '平均 ' + avgRounds + ' 回合，' + pace + '。';
    }

    // 数据覆盖时间 + 被上限挤掉的局数（V1.4.0）。
    // 没有这两个数时，用户看到「200 局、62% 胜率」无法判断：这是最近三天的还是两个月的？
    // 中间有没有因为超上限丢过大半数据？——而现在上限一到就静默 shift，看的人根本不知道。
    const tsList = arr.map(r => r.ts).filter(t => typeof t === 'number' && t > 0);
    let span = null;
    if (tsList.length) {
        const from = Math.min(...tsList), to = Math.max(...tsList);
        span = { from, to, days: Math.max(0, Math.round((to - from) / 86400000)) };
    }
    const dropped = getCareerMeta().dropped || 0;
    // 按模式分（V1.6.0 只数了场次，是半成品）：single=单机打 AI、pvp=联机。
    //   加 byMode 的初衷是「单机可能挂机刷/开调试，会稀释或抬高整体胜率」，
    //   但只显示「单机 N 局」用户仍无法判断它把胜率拉高还是压低 —— 必须给出各模式各自的胜率才用得上。
    //   所以这里存 {n, wins, winRate, label}，下面的数据健康/导出都按这个结构读。
    const byMode = {};
    for (const r of arr) {
        const k = r.mode || 'unknown';
        const rec = byMode[k] || (byMode[k] = { n: 0, wins: 0 });
        rec.n++;
        if (r.winner === '明教') rec.wins++;
    }
    for (const k of Object.keys(byMode)) {
        const rec = byMode[k];
        rec.winRate = rec.n ? Math.round(rec.wins / rec.n * 100) : 0;
        rec.label = modeLabel(k);
    }
    // 按海克斯模式分（V2.8.0）：单/双海克斯是两个不同游戏模式，胜率不可直接相加；
    //   查看「全部」时这里给出各自局数与胜率，便于判断某模式是否把整体胜率拉高/压低。
    const byHexMode = {};
    for (const r of arr) {
        const k = r.hexMode || 'single';
        const rec = byHexMode[k] || (byHexMode[k] = { n: 0, wins: 0 });
        rec.n++;
        if (r.winner === '明教') rec.wins++;
    }
    for (const k of Object.keys(byHexMode)) {
        const rec = byHexMode[k];
        rec.winRate = rec.n ? Math.round(rec.wins / rec.n * 100) : 0;
        rec.label = hexModeLabel(k);
    }

    return {
        total, wins, winRate, avgRounds,
        hardest: hardest ? { stage: hardest.stage, rate: Math.round(hardest.rate * 100), n: hardest.n, ci: hardestSig.ci, sig: hardestSig.sig } : null,
        easiest: easiest ? { stage: easiest.stage, rate: Math.round(easiest.rate * 100), n: easiest.n, ci: easiestSig.ci, sig: easiestSig.sig } : null,
        topHero: topEntry
            ? { name: topEntry[0], games: topEntry[1], rate: Math.round((heroWins[topEntry[0]] || 0) / topEntry[1] * 100) }
            : null,
        bestHit, hexTop, recent, summaryLine,
        span, dropped, maxRecords: CAREER_MAX_RECORDS, byMode, byHexMode
    };
}

// V1.1.0 新增：英雄跨局聚合——看每个英雄的「出场次数 / 胜率 / 输出承伤」，直接喂平衡判断。
// V2.2.0 改口径（原来三个数不可横比）：
//   ① 「均输出/均承伤/均治疗」是**整局累计**，而每局回合数 6~13 不等、有人第 3 回合就倒，
//      死得早的输出自然低——那不是弱，是活得短。改为「每存活回合」：分子只累加存活回合内的伤害，
//      分母是该英雄累计存活回合数。没有 survivedRounds 的旧记录单独计数，不参与除法（否则会拉低均值）。
//   ② 胜率没控制关卡分布：总在 s1 出场的人胜率虚高，总在 s7 的相反。
//      用「直接标准化」扣掉关卡难度——对每一局累加该关整体胜率作期望值，
//      实际胜率 − 期望胜率 = vsStagePP（正=他在场的那些关里比同关平均更好）。
export function getHeroAggregates(includeEnemy = false, hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length === 0) return null;
    // 先算每关的整体胜率（明教视角），作为「同关基准」
    const stageStat = {};
    for (const r of arr) {
        const s = r.stage || 0;
        const o = stageStat[s] || (stageStat[s] = { n: 0, w: 0 });
        o.n++;
        if (r.winner === '明教') o.w++;
    }
    const stageRateOf = (stage, mingSide) => {
        const o = stageStat[stage || 0];
        if (!o || !o.n) return 0.5;                    // 单关只有这一局时无基准，取 0.5 不夸大
        const p = o.w / o.n;
        return mingSide ? p : 1 - p;
    };
    const M = {};
    const touch = (u, won, stageRate) => {
        const a = M[u.name] || (M[u.name] = {
            name: u.name, games: 0, wins: 0, expWins: 0,
            alive: 0, dmgAlive: 0, takenAlive: 0, healAlive: 0, survRounds: 0, noRoundData: 0
        });
        a.games++;
        if (won) a.wins++;
        a.expWins += stageRate;                        // 该局所属关卡的整体胜率，作为期望值
        if (u.alive) a.alive++;
        const sr = +u.survivedRounds || 0;
        if (sr > 0) {
            a.survRounds += sr;
            a.dmgAlive += Math.round(u.dmgDealt || 0);
            a.takenAlive += Math.round(u.dmgTaken || 0);
            a.healAlive += Math.round(u.healDone || 0);
        } else a.noRoundData++;                        // 旧记录没记存活回合，不能拿来除
    };
    for (const r of arr) {
        const mWin = r.winner === '明教', eWin = r.winner === '六大派';
        // V2.1.0：只收真英雄（Boss + 强弱精英），普通兵/召唤物/三狮不进这张表
        // 同名单位一局多个（召唤/补员）只算 1 次出场，避免样本灌水
        const seenAlly = new Set();
        for (const u of (r.ally || [])) {
            if (!isAllyHero(u.name) || seenAlly.has(u.name)) continue;
            seenAlly.add(u.name);
            touch(u, mWin, stageRateOf(r.stage, true));
        }
        // V1.3.0 修：默认只统计明教侧。旧版把敌方英雄也并进同一张表，
        //   而敌方英雄「胜率高」= 明教输得多，含义正好相反，极容易被读反
        //   （测试里就出现过「张无忌 100% 胜率」其实是明教必输的假象）。
        //   要看敌方英雄强度请走 112 精英评测，那里有正确的单核对照。
        if (includeEnemy) for (const u of (r.enemy || [])) touch(u, eWin, stageRateOf(r.stage, false));
    }
    const perRound = (num, a) => (a.survRounds > 0 ? Math.round(num / a.survRounds * 10) / 10 : null);
    return Object.values(M).map(a => {
        const ci = wilson95(a.wins, a.games);
        return {
            name: a.name,
            games: a.games,
            wins: a.wins,
            winRate: Math.round(a.wins / a.games * 100),
            // 区间 + 可靠标记（V1.3.0）：3 局 100%、2 局 0% 这类会被区间宽度和场次门槛挡下来，
            //   不再把运气当实力（和 126 对海克斯/精英的处理同一口径）。
            ci: ci ? [Math.round(ci[0] * 100), Math.round(ci[1] * 100)] : null,
            reliable: a.games >= HERO_MIN_GAMES,
            // V2.2.0：关卡调整后的胜率差（pp）。正 = 他在场的那些关里，比同关平均赢得更多。
            vsStagePP: Math.round((a.wins / a.games - a.expWins / a.games) * 100),
            // V2.2.0：每存活回合的产出（不再是整局累计，跨局可比）
            dmgPerRound: perRound(a.dmgAlive, a),
            takenPerRound: perRound(a.takenAlive, a),
            healPerRound: perRound(a.healAlive, a),
            perRoundGames: a.games - a.noRoundData,     // 参与每回合计算的有效局数
            aliveRate: Math.round(a.alive / a.games * 100)
        };
    // V3.0.0：改按胜率降序（用户口径：按出场排会把强弱信息埋掉）。
    //   胜率相同按出场多的在前——样本大更可信；小样本虚高交给 reliable/95% 区间提示，不在排序里隐藏。
    }).sort((a, b) => b.winRate - a.winRate || b.games - a.games);
}

// V1.8.0 新增：逐海克斯实战胜率——给 126 规则八做「逐海克斯 模拟 vs 实战」对照用。
// 52 每局已经记了 hex（player/503-player-core.js 写的是 c.activeBuffs.map(b=>b.key)），
// 与 108 模拟日志的 buffs（116 写的是 buffsPicked.map(b=>b.key)）是同一套 CONFIG.BUFFS key，可直接按 key 匹配。
// mode 可过滤：传 'single' 只取单机（vs AI）对局，与 108 常规榜（也是 vs AI、随机带海克斯）口径对齐；
//   不传则汇总所有模式（含联机——联机是人与人，108 没有对应模拟，混进来会污染对照）。
export function getHexWinRates(mode = null, hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length === 0) return null;
    const HEX_MIN_GAMES = STATS_TH.HEX_MIN_GAMES;   // 逐海克斯门槛（真源 827）
    const stat = {};
    for (const r of arr) {
        if (mode && r.mode !== mode) continue;
        if (hexMode && r.hexMode !== hexMode) continue;
        for (const k of (r.hex || [])) {
            const rec = stat[k] || (stat[k] = { n: 0, w: 0 });
            rec.n++;
            if (r.winner === '明教') rec.w++;
        }
    }
    if (!Object.keys(stat).length) return null;
    const out = Object.entries(stat).map(([k, v]) => {
        const ci = wilson95(v.w, v.n);
        return {
            key: k, name: hexLabel(k), n: v.n, wins: v.w,
            winRate: Math.round(v.w / v.n * 100),
            ci: ci ? [Math.round(ci[0] * 100), Math.round(ci[1] * 100)] : null,
            reliable: v.n >= HEX_MIN_GAMES
        };
    }).sort((a, b) => b.n - a.n);
    return out;
}

// V1.9.0 新增：英雄影响力 getHeroImpact()（V1.9.0）
//   每局都记了每个英雄的 alive（是否活到战斗结束）与胜负，却从没算过「这个英雄活着时 vs 阵亡时，
//   明教胜率差多少」——这正是玩家最该知道的「胜负手」：活=carry、死=崩盘的是谁。
//   数据现成（r.ally[].alive + r.winner），纯聚合、不新增存储。
//   诚实边界：这是相关不是因果——一个英雄总是最后才倒（因为他强），活着和赢当然相关；
//   结论只标「影响力方向」，不下「该英雄导致胜负」的因果断言。样本要求：总出场≥12 且
//   存活/阵亡两边各≥5 局，否则只报「样本不足」避免小样本误读。
// 被过滤掉的非英雄单位（V2.1.0）：明教侧的普通兵 / 召唤物 / 谢逊三狮。
//   静默丢弃会让人以为它们没出过场，所以界面和报告里把「排除了谁、各多少局」一并交代出来。
export function getExcludedUnits(hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length === 0) return null;
    const M = {};
    for (const r of arr) {
        const seen = new Set();
        for (const u of (r.ally || [])) {
            if (isAllyHero(u.name) || seen.has(u.name)) continue;
            seen.add(u.name);
            M[u.name] = (M[u.name] || 0) + 1;
        }
    }
    return Object.entries(M).sort((a, b) => b[1] - a[1]).map(([name, games]) => ({ name, games }));
}

// 两比例差（独立样本）的 95% 区间 + 显著性（V2.3.0）。
// 为什么必须做：英雄影响力 = 活着胜率 − 阵亡胜率，而「阵亡」往往只有几局——
//   一个 84 局里只死 6 次的人，阵亡胜率基于 6 局，区间宽到 ±40pp，
//   算出来的 +20pp 完全可能是噪声，却被当成「胜负手」。这跟 126/138 用 z 检验拦噪声是同一套口径。
// 用 Agresti-Caffo 校正（各格 +1/+2）避免 p=0 或 p=1 时标准误为 0、区间退化成一个点。
function twoPropDiff(w1, n1, w2, n2) {
    if (!(n1 > 0) || !(n2 > 0)) return null;
    const diff = w1 / n1 - w2 / n2;
    const p1 = (w1 + 1) / (n1 + 2), p2 = (w2 + 1) / (n2 + 2);
    const se = Math.sqrt(p1 * (1 - p1) / (n1 + 2) + p2 * (1 - p2) / (n2 + 2));
    const z = se > 0 ? diff / se : 0;
    return {
        diff,
        se,
        z,
        ci: [diff - 1.96 * se, diff + 1.96 * se],
        sig: Math.abs(z) >= 1.96
    };
}

export function getHeroImpact(hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length === 0) return null;
    const IMPACT_MIN_TOTAL = 12, IMPACT_MIN_SIDE = 5;
    const M = {};
    const touch = (name, alive, won) => {
        const a = M[name] || (M[name] = { name, games: 0, aliveWins: 0, aliveGames: 0, deadWins: 0, deadGames: 0 });
        a.games++;
        if (alive) { a.aliveGames++; if (won) a.aliveWins++; }
        else { a.deadGames++; if (won) a.deadWins++; }
    };
    for (const r of arr) {
        const mWin = r.winner === '明教';
        // 同名单位一局多个只算 1 次出场（取首个＝本体，召唤物追加在后面）
        const seenAlly = new Set();
        for (const u of (r.ally || [])) {
            if (!isAllyHero(u.name) || seenAlly.has(u.name)) continue;
            seenAlly.add(u.name);
            touch(u.name, !!u.alive, mWin);
        }
    }
    return Object.values(M).map(a => {
        const aliveWR = a.aliveGames ? a.aliveWins / a.aliveGames : null;
        const deadWR = a.deadGames ? a.deadWins / a.deadGames : null;
        const impact = (aliveWR !== null && deadWR !== null) ? aliveWR - deadWR : null;
        const enough = a.games >= IMPACT_MIN_TOTAL && a.aliveGames >= IMPACT_MIN_SIDE && a.deadGames >= IMPACT_MIN_SIDE;
        // V2.3.0：显著才算数。阵亡局少时区间极宽，不显著就不下强弱结论。
        const st = (a.aliveGames && a.deadGames) ? twoPropDiff(a.aliveWins, a.aliveGames, a.deadWins, a.deadGames) : null;
        let verdict = null;
        if (enough && impact !== null) {
            const pp = Math.round(impact * 100);
            if (!st || !st.sig) verdict = '差异在噪声内（阵亡局太少，样本撑不起结论）';
            else if (pp >= 20) verdict = '胜负手·活着他赢面大涨';
            else if (pp <= -20) verdict = '反向·他倒下时明教反而更稳（多半是别人在扛）';
            else if (pp >= 5) verdict = '有正向影响力';
            else if (pp <= -5) verdict = '略偏反向';
            else verdict = '生灭对胜负影响不大';
        }
        return {
            name: a.name, games: a.games,
            aliveGames: a.aliveGames, aliveWinRate: aliveWR === null ? null : Math.round(aliveWR * 100),
            deadGames: a.deadGames, deadWinRate: deadWR === null ? null : Math.round(deadWR * 100),
            impactPP: impact === null ? null : Math.round(impact * 100),
            // 95% 区间（pp）+ 是否显著；界面把它放进悬浮提示，避免「+20pp」被当成铁证
            ciPP: st ? [Math.round(st.ci[0] * 100), Math.round(st.ci[1] * 100)] : null,
            sig: st ? st.sig : null,
            reliable: enough, verdict
        };
    }).sort((a, b) => (b.impactPP === null ? -99 : b.impactPP) - (a.impactPP === null ? -99 : a.impactPP));
}

// V1.1.0 新增：CSV 导出——每行一个单位，表格软件（Excel/WPS）直接透视/排序。
// 列：局序/关卡/模式/胜方/回合/海克斯/阵营/角色名/定位/位置/输出/承伤/治疗/存活/闪避/暴击/生存回合
export function exportCareerCSV(hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length === 0) return null;
    const head = ['局序', '关卡', '模式', '海克斯模式', '自动级别', '胜方', '回合', '海克斯', '阵营', '角色名', '定位', '位置',
        '输出', '承伤', '治疗', '存活', '闪避', '暴击', '生存回合'];
    const cell = v => {
        const s = String(v == null ? '' : v);
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    const lines = [head.join(',')];
    arr.forEach((r, gi) => {
        const hex = (r.hex || []).map(hexLabel).join('/');
        const pushRow = (list, camp) => {
            for (const u of (list || [])) {
                lines.push([
                    gi + 1, r.stage, modeLabel(r.mode), hexModeLabel(r.hexMode), autoLevelLabel(r.autoLevel), r.winner, r.rounds, hex, camp, u.name, u.role, u.pos,
                    Math.round(u.dmgDealt || 0), Math.round(u.dmgTaken || 0), Math.round(u.healDone || 0),
                    u.alive ? 1 : 0, u.dodgeCount || 0, u.critCount || 0, u.survivedRounds || 0
                ].map(cell).join(','));
            }
        };
        pushRow(r.ally, '明教');
        pushRow(r.enemy, '六大派');
    });
    return lines.join('\n');
}

// V1.5.0 新增：最近 N 局 vs 之前 N 局——改完数值有没有变化。
// 200 局上限下这是唯一还能做的「趋势」：拿最近 20 局和紧挨着的前 20 局比。
// 【诚实边界】只反映「先后差异」，不知道你什么时候改的数值、改了什么——
//   两组各 20 局的差异本身噪声不小（20 局胜率的标准误差约 ±11pp），所以这里不做显著性判断，
//   只把数字摆出来，方向由人判断。
export function getCareerTrend(recentN = 20, hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length < recentN * 2) {
        return { enough: false, need: recentN * 2, have: arr.length, window: recentN };
    }
    const stat = list => ({
        n: list.length,
        winRate: Math.round(list.filter(r => r.winner === '明教').length / list.length * 100),
        avgRounds: Math.round(list.reduce((s, r) => s + (r.rounds || 0), 0) / list.length * 10) / 10,
        avgAlive: Math.round(list.reduce((s, r) => s + (r.ally || []).filter(u => u.alive).length, 0) / list.length * 10) / 10
    });
    // V2.9.2：arr 已按时间正序（readRecords），下面两个 slice 才是真正的「最近 N」和「紧邻的前 N」。
    //   修前「全部模式」拿的是 单库.concat(双库) 的拼接尾巴，两组可能来自完全不同的时间段，趋势是假的。
    const recent = stat(arr.slice(-recentN));
    const earlier = stat(arr.slice(-recentN * 2, -recentN));
    return {
        enough: true, window: recentN, recent, earlier,
        delta: {
            winRate: recent.winRate - earlier.winRate,
            avgRounds: Math.round((recent.avgRounds - earlier.avgRounds) * 10) / 10,
            avgAlive: Math.round((recent.avgAlive - earlier.avgAlive) * 10) / 10
        }
    };
}

// V1.3.0 新增：英雄两两组合——「谁和谁一起上更容易赢」。
// 口径与 126 的海克斯组合一致：组合胜率 vs 两人各自胜率的均值（彼此无协同应接近该均值）。
// 已知局限（V2.4.0 已部分解决，写在这里也写在界面上）：一局 5 人只有 10 个对子，样本天然稀疏；
//   而且「第三个人特别强」会被误算成这一对的功劳——V2.4.0 用「组合 vs 各自单上」受控对照把这条砍掉，
//   只把两边都显著更好的对子当真协同。门槛仍设 8 局，结论仍只当线索看。
export function getHeroPairs(minGames = HERO_MIN_GAMES, hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length === 0) return null;
    const solo = {}, pair = {}, ctrl = {};
    const bump = (m, k, won) => {
        const rec = m[k] || (m[k] = { n: 0, w: 0 });
        rec.n++; if (won) rec.w++;
    };
    // V2.4.0：受控对照计数——每对记「两人都在 / 只 A 在 / 只 B 在」三态，
    //   用来把组合和各自单上比，砍「第三人强被误算成这对功劳」的硬伤。
    const bumpC = (m, k, slot, won) => {
        const rec = m[k] || (m[k] = { ab: { n: 0, w: 0 }, aOnly: { n: 0, w: 0 }, bOnly: { n: 0, w: 0 } });
        rec[slot].n++; if (won) rec[slot].w++;
    };
    const HEROES = [...ALLY_HERO_BASE];   // 所有明教英雄基名（用于受控对照的「对方不在场」判定）
    for (const r of arr) {
        const won = r.winner === '明教';
        // 取本局明教英雄的基名（小昭·姊/·妹 归一为 小昭），排序后拼 key 避免 "A␀B"/"B␀A" 分裂
        const presentBase = [...new Set((r.ally || []).filter(u => isAllyHero(u.name)).map(u => baseName(u.name)))].sort();
        const setB = new Set(presentBase);
        const absent = HEROES.filter(h => !setB.has(h));   // 本局未上场的明教英雄全集
        for (const n of presentBase) bump(solo, n, won);
        for (let i = 0; i < presentBase.length; i++) for (let j = i + 1; j < presentBase.length; j++) {
            const key = presentBase[i] + '\u0000' + presentBase[j];
            bump(pair, key, won);
            bumpC(ctrl, key, 'ab', won);   // 两人都在
        }
        // V2.4.0：受控对照——本局在场的每个人 × 本局缺席的每个人，累计「只 A 在 / 只 B 在」。
        //   跨所有局累计，所以即便某对从不在同一局出场也能拿到对照基线（不会因 n=0 退化成 null）。
        for (let i = 0; i < presentBase.length; i++) for (let k = 0; k < absent.length; k++) {
            const a = presentBase[i], b = absent[k];
            const key = [a, b].sort().join('\u0000');
            const first = key.split('\u0000')[0];
            bumpC(ctrl, key, a === first ? 'aOnly' : 'bOnly', won);
        }
    }
    const rows = [];
    for (const [key, d] of Object.entries(pair)) {
        if (d.n < minGames) continue;
        const [a, b] = key.split('\u0000');
        const sa = solo[a], sb = solo[b];
        if (!sa || !sb || !sa.n || !sb.n) continue;
        const p = d.w / d.n;
        const base = (sa.w / sa.n + sb.w / sb.n) / 2;
        const ci = wilson95(d.w, d.n);
        // V2.4.0：受控对照显著性——组合 vs 各自单上，两边都显著更好才认真协同，都更差才认拖累。
        const c = ctrl[key];
        const stA = c && c.aOnly.n ? twoPropDiff(d.w, d.n, c.aOnly.w, c.aOnly.n) : null;
        const stB = c && c.bOnly.n ? twoPropDiff(d.w, d.n, c.bOnly.w, c.bOnly.n) : null;
        const upA = !!(stA && stA.sig && stA.diff > 0), upB = !!(stB && stB.sig && stB.diff > 0);
        const dnA = !!(stA && stA.sig && stA.diff < 0), dnB = !!(stB && stB.sig && stB.diff < 0);
        const sig = (upA && upB) || (dnA && dnB);
        let verdict;
        if (upA && upB) verdict = '真协同·两人都在显著优于各自单上';
        else if (dnA && dnB) verdict = '拖累·两人都在显著更差';
        else if ((upA || upB) || (dnA || dnB)) verdict = '对照显著但方向不一致（可能某一方单上就强）';
        else verdict = '噪声内·对照不显著（分不出真假）';
        rows.push({
            a, b, n: d.n, wins: d.w,
            winRate: Math.round(p * 100),
            base: Math.round(base * 100),
            delta: Math.round((p - base) * 100),
            ci: ci ? [Math.round(ci[0] * 100), Math.round(ci[1] * 100)] : null,
            // V2.4.0 新增：受控对照的 95% 区间 + 显著性（砍第三人冒领）
            ciA: stA ? [Math.round(stA.ci[0] * 100), Math.round(stA.ci[1] * 100)] : null,
            ciB: stB ? [Math.round(stB.ci[0] * 100), Math.round(stB.ci[1] * 100)] : null,
            sig, verdict,
            reliable: d.n >= minGames
        });
    }
    return rows.sort((x, y) => y.delta - x.delta);
}

// V1.3.0 新增：败因归类——输的局到底输在哪。
// 只做「能量化的共同点」：回合数、剩余人数、总输出/承伤、最常见的「最先倒的人」。
// 不猜走位和操作（记录里没有这些数据，猜就是编）。样本不足时直说不下结论。
export function getLossAnalysis(hexMode = null) {
    const arr = readRecords(hexMode);
    if (arr.length === 0) return null;
    const losses = arr.filter(r => r.winner === '六大派');
    const wins = arr.filter(r => r.winner === '明教');
    const avg = (list, fn) => list.length ? list.reduce((s, r) => s + fn(r), 0) / list.length : null;
    const of = list => ({
        n: list.length,
        rounds: avg(list, r => r.rounds || 0),
        alive: avg(list, r => (r.ally || []).filter(u => u.alive).length),
        dead: avg(list, r => (r.ally || []).filter(u => !u.alive).length),
        dmg: avg(list, r => (r.ally || []).reduce((s, u) => s + (u.dmgDealt || 0), 0)),
        taken: avg(list, r => (r.ally || []).reduce((s, u) => s + (u.dmgTaken || 0), 0))
    });
    const L = of(losses), W = of(wins);
    const f1 = v => (v === null || v === undefined) ? '—' : v.toFixed(1);
    const f0 = v => (v === null || v === undefined) ? '—' : Math.round(v).toString();

    // 「最先倒的人」只统计输局：存活回合最少的已阵亡单位（并列都算）
    const firstDead = {};
    for (const r of losses) {
        const dead = (r.ally || []).filter(u => !u.alive && (u.survivedRounds || 0) > 0);
        if (!dead.length) continue;
        const min = Math.min(...dead.map(u => u.survivedRounds));
        for (const u of dead) if (u.survivedRounds === min) firstDead[u.name] = (firstDead[u.name] || 0) + 1;
    }
    const firstDeadTop = Object.entries(firstDead)
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => {
            const share = losses.length ? count / losses.length : 0;
            const c = wilson95(count, losses.length);
            return {
                name, count, share,
                ci: c ? [c[0], c[1]] : null,
                // 显著 = 样本够（≥10 局，小样本 Wilson 下界易虚高）且即便取区间下界仍过半（不是偶然当突破口）
                sig: count >= 10 && c && c[0] >= 0.5
            };
        });

    // 连续指标两样本均值差 95% 区间（Welch：SE=√(vL/nL + vW/nW)，正态近似 z=1.96）。
    // diff = 输局均值 − 赢局均值；区间跨 0（lo<0<hi）即「噪声内、分不出真假」。
    const meanVar = (list, fn) => {
        const xs = list.map(fn).filter(v => typeof v === 'number' && !isNaN(v));
        const n = xs.length; if (n < 2) return null;
        const m = xs.reduce((s, v) => s + v, 0) / n;
        const v = xs.reduce((s, x) => s + (x - m) * (x - m), 0) / (n - 1);
        return { n, m, v };
    };
    const diffCI = (LA, WA, fn) => {
        const a = meanVar(LA, fn), b = meanVar(WA, fn);
        if (!a || !b) return null;
        const se = Math.sqrt(a.v / a.n + b.v / b.n);
        const diff = a.m - b.m;
        // 方差为 0（两组内部完全一样）→ 区间坍缩成点，仍按方向判显著（不丢结论）
        if (!(se > 0)) return { diff, lo: diff, hi: diff, nL: a.n, nW: b.n };
        return { diff, lo: diff - 1.96 * se, hi: diff + 1.96 * se, nL: a.n, nW: b.n };
    };
    const ci = {
        rounds: diffCI(losses, wins, r => r.rounds || 0),
        alive: diffCI(losses, wins, r => (r.ally || []).filter(u => u.alive).length),
        dmg: diffCI(losses, wins, r => (r.ally || []).reduce((s, u) => s + (u.dmgDealt || 0), 0)),
        taken: diffCI(losses, wins, r => (r.ally || []).reduce((s, u) => s + (u.dmgTaken || 0), 0))
    };

    const findings = [];
    if (losses.length < LOSS_MIN) {
        findings.push({
            kind: 'insufficient', sig: false,
            text: `输局只有 ${losses.length} 局（需 ≥${LOSS_MIN} 局才归因），样本太少，现在说什么都是猜。多打几局再看。`
        });
    } else {
        // 败因分析重写（V2.9.1）：旧版对每个指标都要「区间不跨 0 且 幅度够大」才下结论，
        //   小样本下几乎全被压成「噪声内/随机波动」——于是永远只蹦那三句车轱辘话，看了等于没看。
        //   新口径：4 个指标统一量出「输局−赢局差距 + 95% 区间」，按 |差距| 排序挑最强信号当主因/次因，
        //   显著才标高置信、否则标「中/低·可能波动」但照样报出来（方向本身就有参考价值）；
        //   另补「输局关卡集中」「突破口英雄」两条可直接落地的结论，让分析真的能指导调整。
        const metrics = [];
        const consider = (key, dir, c, label, strongTxt, weakTxt) => {
            if (!c) return;
            const significant = dir === 'lt' ? c.hi < 0 : c.lo > 0;
            metrics.push({ key, c, significant, mag: Math.abs(c.diff), label, strongTxt, weakTxt });
        };
        consider('rush', 'lt', ci.rounds, '回合',
            `被速推——输局平均 ${f1(L.rounds)} 回合就崩，赢局要 ${f1(W.rounds)} 回合`,
            `输局回合偏短（${f1(L.rounds)} vs 赢局 ${f1(W.rounds)}）`);
        consider('wipe', 'lt', ci.alive, '存活',
            `团灭型——输局平均只剩 ${f1(L.alive)} 人，赢局剩 ${f1(W.alive)} 人`,
            `输局存活人数偏少（${f1(L.alive)} vs 赢局 ${f1(W.alive)}）`);
        consider('dps', 'lt', ci.dmg, '输出',
            `输出打不出——输局我方总输出 ${f0(L.dmg)}，赢局 ${f0(W.dmg)}（少 ${W.dmg ? Math.round((1 - L.dmg / W.dmg) * 100) : 0}%）`,
            `输局输出偏低（${f0(L.dmg)} vs 赢局 ${f0(W.dmg)}）`);
        consider('tank', 'gt', ci.taken, '承伤',
            `挨打太多——输局我方总承伤 ${f0(L.taken)}，赢局 ${f0(W.taken)}`,
            `输局承伤偏高（${f0(L.taken)} vs 赢局 ${f0(W.taken)}）`);
        metrics.sort((a, b) => b.mag - a.mag);
        const primary = metrics[0];
        if (primary) {
            const conf = primary.significant ? '（高置信）' : '（中·样本有限，方向参考）';
            const advice = primary.key === 'rush' ? '前期站不住，先补前排/减伤，堆输出救不了。'
                : primary.key === 'wipe' ? '是整体崩盘，不是某一个英雄拖后腿，查整体减伤/治疗。'
                : primary.key === 'dps' ? '更像被控/被秒，不是单纯数值不够。'
                : '先查减伤/治疗够不够，别只堆输出。';
            findings.push({ kind: primary.key, sig: primary.significant, text: `主因${conf}：${primary.strongTxt}。${advice}` });
        }
        const secondary = metrics[1];
        if (secondary && primary && secondary.mag >= 0.3 * primary.mag) {
            const conf = secondary.significant ? '（高置信）' : '（低·可能波动）';
            findings.push({ kind: secondary.key, sig: secondary.significant, text: `次因${conf}：${secondary.weakTxt}。` });
        }
        // 输局关卡集中：直接可行动（这些关重点调阵容/海克斯）
        const lossByStage = {};
        for (const r of losses) lossByStage[r.stage || 0] = (lossByStage[r.stage || 0] || 0) + 1;
        const topStages = Object.entries(lossByStage).sort((a, b) => b[1] - a[1]).slice(0, 3);
        if (topStages.length) {
            const txt = topStages.map(([s, n]) => `s${s}（${n}局·${Math.round(n / losses.length * 100)}%）`).join('、');
            findings.push({ kind: 'stage', sig: false, text: `输局最集中关卡：${txt} —— 这几关优先调阵容/海克斯。` });
        }
        // 突破口英雄：最常最先倒的人
        const top = firstDeadTop[0];
        if (top && top.count >= LOSS_MIN) {
            const conf = top.sig ? '（高置信）' : '（待观察）';
            findings.push({ kind: 'firstblood', sig: top.sig, text: `突破口${conf}：${top.name} 最常最先倒（${top.count} 局·${Math.round(top.share * 100)}%），优先保他血量/站位。` });
        }
        // 兜底：四项指标 + 关卡 + 突破口全没信号 → 真·随机
        const hard = findings.filter(f => f.kind !== 'stage' && f.kind !== 'firstblood');
        if (hard.length === 0) {
            findings.push({ kind: 'even', sig: false, text: `输赢在回合/存活/输出/承伤上没有稳定差距（${losses.length} 败 vs ${wins.length} 胜）→ 更像单局随机波动，或问题在没被记录的维度（站位/技能时机）。` });
        }
    }
    return {
        losses: losses.length, wins: wins.length,
        loss: L, win: W,
        firstDead: firstDeadTop.slice(0, 5),
        findings
    };
}
