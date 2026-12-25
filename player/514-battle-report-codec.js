// player/514-battle-report-codec.js — 战报净化/增量瘦身/还原/版本搬家纯函数（从 player/513 拆出）
// 预估字节数：约 9.2 KB（9382 字节）
// V1.0.0 | 2026-12-25 从 player/513-battle-export.js 拆出录制净化与回放还原编解码，513 专注录制态与文件导出
export const VER = 'player/514-battle-report-codec.js V1.0.0';

import { copyAllStateFields } from '../core/218-state-keys.js';

/** 从 steps 里数回合数（roundStart 条目数），meta 没记 rounds 时的兜底。 */
export function countRounds(steps) {
    let n = 0;
    for (const s of steps) {
        if ((s.log || []).some(e => e && e.factType === 'roundStart')) n++;
    }
    return n;
}

// ---- 净化：把引擎 step 变成可 JSON 的普通对象 ----
// 注意：与 infra/109-net-pvp.js 的 plainStep 是**两份、职责不同**，不是重复实现，不要合并：
//   · 本文件（战报导出）：state 必须按 core/218 schema 深拷（copyAllStateFields）断引用——
//     引擎行动循环原地改 unit.state（_acted 等），浅引用会让整份战报在 finish 序列化时
//     全部读到「整场终态」→ 回放全程全灰。
//   · infra/109（联机从机）：单位浅拷即可——从机不跑引擎、不拿 step 里的 state 做后续判定，
//     渲染层只读 state._fsmPhase 镜像，且下一步整份覆盖，深拷纯属多余开销。
// 为什么不能合并：player→infra 单向合法，但 infra 不能反向依赖 core/218 的 schema 深拷（业务依赖）。

export function plainUnit(u) {
    if (!u) return u;
    const o = {};
    for (const k of Object.keys(u)) {
        const v = u[k];
        if (typeof v === 'function') continue;          // 方法不存
        if (v instanceof Set) { o[k] = [...v]; continue; } // Set 不进 JSON
        if (k === '_fsm') continue;                     // 状态机不进战报：渲染层已改读 state._fsmPhase
        o[k] = v;
    }
    // 战报全灰修复：state 必须按 schema 深拷断引用。
    // 引擎行动循环原地改 unit.state（_acted/_resting 等），浅引用会让整份战报
    // 在 finish 序列化时全部读到"整场终态"——回合开始步也全灰，回放自然全程灰。
    // copyAllStateFields 覆盖回合级+整场+妆造相位（_fsmPhase）全部字段，数组逐项拷。
    o.state = copyAllStateFields(u.state || {}, {});
    // _mods / _audit 同样是引擎原地 push 的活体容器：浅拷会让所有步共享终态词条，
    // 回放时格子兜底 getStat 读到整场成长（庄铮断锤成长叠满显示 132 攻，日志只写当步 90 几）。
    o._mods = {
        atk: [...((u._mods && u._mods.atk) || [])],
        def: [...((u._mods && u._mods.def) || [])],
        maxHp: [...((u._mods && u._mods.maxHp) || [])]
    };
    o._audit = { hp: [...((u._audit && u._audit.hp) || [])] };
    return o;
}

export function plainBuffs(buffs) {
    if (!buffs) return [];
    return buffs.map(b => (b ? { ...b, ...(b.cols ? { cols: [...b.cols] } : {}), ...(b.rows ? { rows: [...b.rows] } : {}) } : null));
}

export function plainFrozenValues(fv) {
    if (!fv) return {};
    const out = {};
    for (const uid of Object.keys(fv)) {
        const v = fv[uid] || {};
        out[uid] = { ...v, badge: v.badge ? { ...v.badge } : v.badge };
    }
    return out;
}

export function plainStep(step, activeBuffs) {
    return {
        log: step.log || [],
        events: step.events || [],
        ally: (step.ally || []).map(plainUnit),
        enemy: (step.enemy || []).map(plainUnit),
        winner: step.winner || null,
        done: !!step.done,
        doubleStrikeUid: step.doubleStrikeUid || null,
        stageActions: step.stageActions || [],
        activeBuffs: plainBuffs(activeBuffs),
        // 本步冻结真值（core/210 makeStep 下发）：文件回放同实时播放一样读 _frozen，
        // 不存会让回放退回 getStat 兜底，读到共享 _mods 的终态成长。
        frozenValues: plainFrozenValues(step.frozenValues)
    };
}

// ---- 增量瘦身----
// 每步带两队完整快照是 2.2MB 的元凶，但相邻两步绝大多数单位一字未动。
// 存储侧：与前一步逐 uid 比序列化结果，没变的单位从本步剔除（首步全量）。
// 读取侧：rehydrateReport 按序合并还原全量。来回均有探针断言保真（tests/_tmp-export-probe.mjs 同款逻辑）。

export function applyDelta(report) {
    if (!report || !Array.isArray(report.steps) || report.steps.length === 0) return;
    let prevAlly = null, prevEnemy = null;
    for (const s of report.steps) {
        const fullAlly = s.ally || [], fullEnemy = s.enemy || [];
        if (prevAlly) {
            s.ally = fullAlly.filter(u => unitChanged(u, prevAlly));
            s.enemy = fullEnemy.filter(u => unitChanged(u, prevEnemy));
        }
        prevAlly = new Map(fullAlly.map(u => [u.uid, u]));
        prevEnemy = new Map(fullEnemy.map(u => [u.uid, u]));
    }
    report.meta.delta = true;
}

export function unitChanged(u, prevMap) {
    const prev = prevMap.get(u && u.uid);
    if (!prev) return true;   // 新登场的单位（召唤）必须存
    return JSON.stringify(u) !== JSON.stringify(prev);
}

/** 读文件侧调用：把增量 steps 还原成全量（v1.0 全量文件无 delta 标记，原样返回）。 */
export function rehydrateReport(report) {
    if (!report || !report.meta || report.meta.delta !== true) return report;
    let ally = [], enemy = [];
    for (const s of report.steps) {
        ally = mergeUnits(ally, s.ally || []);
        enemy = mergeUnits(enemy, s.enemy || []);
        // 消散的拒马从本步起标死（见 V1.6.1）：阻断后续快照的假 alive=true 把它捞出 DESTROY 黑名单
        for (const f of (s.log || [])) {
            const d = f && f.data;
            if (f && f.factType === 'horseDestroy' && d) {
                const uid = d.unitUid || d.horseUid || d.uid;
                for (const arr of [ally, enemy]) {
                    const u = arr.find(x => x.uid === uid);
                    if (u) { u.alive = false; u.state = { ...(u.state || {}), _isDead: true }; }
                }
            }
        }
        // 每步给独立副本，避免跨步共享引用（网络路径每步都是新对象，这里对齐）
        s.ally = ally.map(rehydrateUnit);
        s.enemy = enemy.map(rehydrateUnit);
    }
    report.meta.delta = false;   // 已还原，防止二次 rehydrate
    return report;
}

// 读文件侧合并后每步仍要断开 _mods / _audit 引用；否则增量还原的步骤又共享同一份终态词条
export function rehydrateUnit(u) {
    return {
        ...u,
        state: { ...(u.state || {}) },
        _mods: {
            atk: [...((u._mods && u._mods.atk) || [])],
            def: [...((u._mods && u._mods.def) || [])],
            maxHp: [...((u._mods && u._mods.maxHp) || [])]
        },
        _audit: { hp: [...((u._audit && u._audit.hp) || [])] }
    };
}

export function mergeUnits(prev, partial) {
    const out = prev.map(u => {
        const nu = partial.find(p => p.uid === u.uid);
        return nu ? rehydrateUnit(nu) : u;
    });
    for (const p of partial) {
        if (!out.some(u => u.uid === p.uid)) out.push(rehydrateUnit(p));
    }
    return out;
}

// ---- 版本号 + 搬家链----
// CURRENT_REPORT_VERSION：当前游戏写出的战报格式版本。今天格式没变所以是 1。
// 以后 step 格式一变：这里 +1，同时在下面挂一个搬家函数（v1→v2 的钥匙挂 1 号钩位，依此类推）。
export const CURRENT_REPORT_VERSION = 1;

const REPORT_MIGRATIONS = {
    // 示例（v2 上线时照抄这个形状）：
    // 1: (report) => ({ ...report, version: 2, steps: report.steps.map(...) })
};

/**
 * 老文件搬家：顺着搬家链把旧版本战报逐级升到当前版本。
 * 没挂钥匙的版本（如今天的 1→1）原样返回，等价于直通。
 * 与 rehydrateReport 的分工：搬家管「格式年代」，rehydrate 管「增量→全量」，先搬家后还原。
 */
export function migrateReport(report) {
    let v = report.version || 1;   // v1.0 老文件没盖 version 章，一律按 1 号算
    while (v < CURRENT_REPORT_VERSION) {
        const stepUp = REPORT_MIGRATIONS[v];
        if (!stepUp) break;        // 搬家链断档（不该发生）：按现状放，不让老文件因为基建缺失被拒
        report = stepUp(report);
        v = report.version || (v + 1);
    }
    return report;
}

// ---- 下载（顺序：fs直写→系统分享→dataURL下载→剪贴板→手动复制弹窗，每层失败 console.error 留痕）----

export function makeFileName(report) {
    const d = new Date(report.meta.endedAt || Date.now());
    const pad = (n) => String(n).padStart(2, '0');
    const stage = report.meta.stage ? `-第${report.meta.stage}关` : '';
    const w = report.meta.winner ? `-${report.meta.winner}` : '';
    // 日期打头：旧格式关卡/胜负在前、日期压尾——文件名排序按关卡走，翻新旧要肉眼扫尾部。
    //   日期提到最前 → 按名字排序=按时间排序，长名被截断也先保住日期。
    return `战报-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${stage}${w}.json`;
}
