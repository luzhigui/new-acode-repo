// ui/737-bug-context.js — Bug 现场切片（对症精简/全量快照/场单位列表，从 ui/702 拆出）
// 预估字节数：约 10.7 KB（10960 字节）
// V1.0.0 | 2026-12-25 从 ui/702-main-5v5-test.js 拆出 Bug 上下文构建，返回纯数据对象，浏览器桥仍由 702 挂载
export const VER = 'ui/737-bug-context.js V1.0.0';

import { GlobalStore } from '../infra/104-global-store.js';
import { CONFIG } from '../core/201-config-5v5-test.js';

export function createBugContext({ getState, VER, CFG_VER, stripTags }) {
    // Bug 现场切片（对症精简，目标 1~2KB）：
    //   自动记录 → 只带报错涉及的 1~2 个单位 + 相关状态字段；
    //   手动记录 → 带场上十人一行简表（名字/血/攻/防/站位/存活）。
    //   两种都带：回合、当前 buff、最近 5 条战斗日志、播放进度、面板/加速状态、版本、时间。
    function flattenBugLog(entries) {
        return (entries || []).map(e => {
            if (!e) return '';
            if (typeof e === 'string') return e;
            const parts = [];
            if (Array.isArray(e.entries)) {
                e.entries.forEach(x => { if (x && x.text) parts.push(stripTags(String(x.text))); });
            } else if (e.text) {
                parts.push(stripTags(String(e.text)));
            }
            return parts.join(' ').replace(/\s+/g, ' ').trim();
        }).filter(Boolean);
    }

    function buildTargetedBugContext(hintText, opts) {
        const hint = String(hintText || '');
        const manual = !!(opts && opts.mode === 'manual');
        const pickedUids = Array.isArray(opts && opts.picked) ? opts.picked : [];
        const ui = getState.UI();
        const all = [...((ui && ui.allyTeam) || []), ...((ui && ui.enemyTeam) || [])].filter(Boolean);
        const byUid = new Map(all.map(u => [u.uid, u]));
        const facts = (GlobalStore.get('battleFacts') || []).slice(-5);
        const battleLog = GlobalStore.get('battleLog') || [];
        // 每条日志留 200 字：一条战斗日志常 40~80 字，截 60 字会把伤害值/剩余血量切掉
        const recentLog = flattenBugLog(battleLog.slice(-5)).map(s => s.slice(0, 200));

        // 自动记录：报错文字点名的单位 → 最近 fact 里出现过的单位 → 最近日志点名的单位 → 前两个存活
        let picked = all.filter(u => u.name && hint.includes(u.name)).slice(0, 2);
        if (!picked.length) {
            const uids = new Set();
            const collect = (o, depth) => {
                if (!o || typeof o !== 'object' || depth > 3) return;
                if (typeof o.uid === 'string' && o.uid && byUid.has(o.uid)) uids.add(o.uid);
                if (Array.isArray(o)) { o.forEach(v => collect(v, depth + 1)); return; }
                for (const k of Object.keys(o)) {
                    const v = o[k];
                    if (v && typeof v === 'object') collect(v, depth + 1);
                }
            };
            facts.forEach(f => collect(f && f.data, 0));
            picked = [...uids].map(uid => byUid.get(uid)).filter(Boolean).slice(0, 2);
        }
        if (!picked.length) {
            const logText = recentLog.join(' ');
            picked = all.filter(u => u.name && logText.includes(u.name)).slice(0, 2);
        }
        if (!picked.length) picked = all.filter(u => u.alive).slice(0, 2);
        const focused = pickedUids.map(uid => byUid.get(uid)).filter(Boolean);
        if (manual && focused.length) picked = focused.slice(0, 2);
        picked = picked.filter(Boolean);

        // 只留与报错相关的状态字段；没命中就取前 5 个活跃字段
        const activeKeysOf = (u) => Object.keys(u.state || {}).filter(k => {
            const v = u.state[k];
            if (v === null || v === undefined || v === 0 || v === false) return false;
            return !(Array.isArray(v) && !v.length);
        });
        const activeKeys = new Set();
        picked.forEach(u => activeKeysOf(u).forEach(k => activeKeys.add(k)));
        const related = [...activeKeys].filter(k => hint.includes(k));
        const compactVal = (v) => {
            if (v === null || v === undefined || typeof v === 'number' || typeof v === 'boolean') return v;
            if (typeof v === 'string') return v.length > 40 ? v.slice(0, 40) + '…' : v;
            let s;
            try { s = JSON.stringify(v); } catch (e) { s = String(v); }
            if (s && s.length <= 60) return v;                 // 小对象/小数组保持结构，避免转义后更肥
            return s ? s.slice(0, 60) + '…' : v;
        };
        const compactUnit = (u, withState) => {
            const out = {
                name: u.name, camp: u.camp, pos: u.pos,
                hp: u.hp, maxHp: u.maxHp, alive: !!u.alive
            };
            if (withState) {
                const keys = activeKeysOf(u);
                const use = (related.length ? related.filter(k => keys.includes(k)) : keys).slice(0, 5);
                const st = {};
                use.forEach(k => { st[k] = compactVal(u.state[k]); });
                out.state = st;
            }
            return out;
        };

        const units = manual
            ? all.slice(0, 10).map(u => [
                u.name, u.camp === 'ally' ? '明' : '六',
                u.hp, u.maxHp, u.atk, u.def, u.pos, u.alive ? 1 : 0
            ])
            : picked.slice(0, 2).map(u => compactUnit(u, true));

        const buffs = (getState.activeBuffs() || []).slice(-8).map(b => ({
            key: b.key, name: b.name, target: b.target, remaining: b.remaining
        }));

        // 出错位置：报错文字里点到过的 buff/技能名；没有就退回最近一条日志
        let skill = null;
        try {
            const buffCfg = CONFIG.BUFFS || {};
            for (const k of Object.keys(buffCfg)) {
                const cfg = buffCfg[k];
                if (cfg && cfg.name && hint.includes(cfg.name)) { skill = cfg.name; break; }
            }
        } catch (e) { skill = null; }
        if (!skill && related.length) {
            const cfg = CONFIG.BUFFS && CONFIG.BUFFS[related[0]];
            skill = (cfg && cfg.name) || related[0];
        }

        // actions 带关键参数（类型 + data 紧凑 JSON ≤160 字）：排查"谁对谁、多少数值"必需
        const compactFact = (f) => {
            if (!f || !f.factType) return null;
            let s = '';
            try { s = JSON.stringify(f.data); } catch (e) { s = String(f.data); }
            if (!s) return f.factType;
            return f.factType + ' ' + (s.length > 160 ? s.slice(0, 160) + '…' : s);
        };

        const out = {
            ver: VER,
            cfgVer: CFG_VER,
            page: location.pathname + (location.hash || ''),   // 在哪个界面（对症分支原本不带 location，补这条）
            stage: getState.currentStage(),
            round: ui && ui.round,
            gs: getState.gs(),
            paused: !!GlobalStore.get('isPaused'),
            speed: GlobalStore.get('speed'),
            nextRound: !!getState.waitingForNextRound(),
            adjustMode: !!getState.adjustMode(),
            buffIndex: GlobalStore.get('selectedBuffIndex'),
            playStep: battleLog.length,
            factTotal: (GlobalStore.get('battleFacts') || []).length,
            mode: manual ? 'manual' : 'auto',
            where: { skill: skill, lastAction: recentLog[recentLog.length - 1] || null },
            actions: facts.map(compactFact).filter(Boolean),
            log: recentLog,
            buffs: buffs,
            units: units,
            autoLevel: getState.autoLevel()
        };
        if (manual) {
            out.unitFields = ['名字', '阵营', '血', '血上限', '攻', '防', '站位', '存活'];
            if (focused.length) out.focus = focused.map(u => u.name);
        }
        return out;
    }
    function getUnits() {
    try {
                const ui = getState.UI();
                return [...((ui && ui.allyTeam) || []), ...((ui && ui.enemyTeam) || [])]
                    .filter(Boolean).slice(0, 10)
                    .map(u => ({ uid: u.uid, name: u.name, camp: u.camp, pos: u.pos, alive: !!u.alive }));
            } catch (e) { return []; }
    }

    function getContext(opts) {
    const full = !!(opts && opts.full);
            if (opts && opts.targeted) {
                return buildTargetedBugContext(opts.hint, { mode: opts.mode, picked: opts.picked });
            }
            const limit = (opts && Number(opts.limit)) || (full ? 200 : 25);
            const domChars = full ? 30000 : 6000;
            const ui = getState.UI();
            const snap = getState.snapshot();
            // 单位只留排查必需的字段：原版把整个 u.state 塞进来，里面全是 buff 数组，最占体积
            const slimUnit = (u) => u ? ({
                uid: u.uid, name: u.name, camp: u.camp, pos: u.pos,
                hp: u.hp, maxHp: u.maxHp, alive: u.alive, atk: u.atk, def: u.def, role: u.role,
                // 只留状态里"有值"的键，空数组/0 全丢弃 —— 一个单位能从 ~300 字符压到 ~120
                state: (() => {
                    const s = u.state || {};
                    const o = {};
                    for (const k of Object.keys(s)) {
                        const v = s[k];
                        if (v === null || v === undefined || v === 0 || v === false) continue;
                        if (Array.isArray(v) && !v.length) continue;
                        o[k] = v;
                    }
                    return o;
                })()
            }) : null;
            const take = (arr, n) => (Array.isArray(arr) ? arr.slice(-n) : []);
            const out = {
                stage: getState.currentStage(),
                round: ui && ui.round,
                gs: getState.gs(),
                autoLevel: getState.autoLevel(),
                netRole: GlobalStore.get('netRole'),
                adjustMode: getState.adjustMode(),
                activeBuffs: take(getState.activeBuffs(), 10),
                ally: (ui.allyTeam || []).map(slimUnit),
                enemy: (ui.enemyTeam || []).map(slimUnit),
                battleLog: take(GlobalStore.get('battleLog'), limit),
                battleFacts: take(GlobalStore.get('battleFacts'), limit),
                domLogText: (() => { const el = document.getElementById('log'); return el ? el.innerText.slice(-domChars) : ''; })()
            };
            // 快照只在全量档附带：95% 的情况和 ally/enemy 重复，白占一半体积
            if (full) {
                out.snapshotAlly = take(snap && snap.ally, 12).map(slimUnit);
                out.snapshotEnemy = take(snap && snap.enemy, 12).map(slimUnit);
            }
            return out;
    }

    return { flattenBugLog, buildTargetedBugContext, getUnits, getContext };
}
