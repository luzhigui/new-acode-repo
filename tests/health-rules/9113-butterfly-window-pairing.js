export const VER = 'tests/health-rules/9113-butterfly-window-pairing.js V1.0.0';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const BUTTERFLY_RESIDUE_LABEL = '蝶变词条残留：宿主机 ';
export const rule262 = {
    group: '附身窗口',
    name: '蝶变附身窗口成对与宿主归属(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const fails = [];
        const open = new Map();   // sisterUid -> { hostUid, index, round }
        let attachN = 0, returnN = 0, hostDeadN = 0, round = 0;
        const CLOSERS = [FACT_TYPES.BUTTERFLY_RETURN, FACT_TYPES.BUTTERFLY_HOST_DEAD];
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f) continue;
            if (f.factType === FACT_TYPES.ROUND_START) {
                round = (f.data && typeof f.data.round === 'number') ? f.data.round : round + 1;
                continue;
            }
            if (f.factType === FACT_TYPES.BUTTERFLY_ATTACH) {
                const d = f.data || {};
                attachN++;
                const key = d.sisterUid;
                if (open.has(key)) fails.push(`第${round}回合附身时上一个窗口还没关（sister=${String(key)}）`);
                if (typeof d.hostUid !== 'string' || d.hostUid === '') fails.push(`附身 fact 缺 hostUid（sister=${String(key)}）`);
                open.set(key, { hostUid: d.hostUid, index: i, round: round });
                continue;
            }
            if (!CLOSERS.includes(f.factType)) continue;
            const d = f.data || {};
            const key = d.sisterUid;
            const w = open.get(key);
            if (f.factType === FACT_TYPES.BUTTERFLY_RETURN) returnN++;
            else hostDeadN++;
            if (!w) {
                fails.push(`第${round}回合窗口关闭无对应附身（${f.factType}，sister=${String(key)}）`);
                continue;
            }
            if (f.factType === FACT_TYPES.BUTTERFLY_HOST_DEAD) {
                if (typeof d.hostUid !== 'string' || d.hostUid === '') {
                    fails.push(`第${round}回合宿主阵亡 fact 缺 hostUid（窗口宿主是 ${String(w.hostUid)}）`);
                } else if (d.hostUid !== w.hostUid) {
                    fails.push(`第${round}回合宿主阵亡 uid 不符：关闭=${d.hostUid} 附身=${String(w.hostUid)}`);
                }
            }
            open.delete(key);
        }
        for (const [key, w] of open) {
            fails.push(`附身窗口未关闭：sister=${String(key)} 自第${w.round}回合起一直挂着`);
        }
        if (attachN === 0) return 'skip';
        const openHosts = new Set();
        for (const w of open.values()) if (typeof w.hostUid === 'string') openHosts.add(w.hostUid);
        const hasButterflyMod = (u) => {
            if (!u || !u._mods) return false;
            for (const stat in u._mods) {
                const list = u._mods[stat];
                if (!Array.isArray(list)) continue;
                for (const m of list) {
                    if (m && (m.group === 'butterfly' || m.source === '蝶变附身')) return true;
                }
            }
            return false;
        };
        const ended = (afterA || []).concat(afterE || []);
        for (const u of ended) {
            if (!u || typeof u.uid !== 'string' || openHosts.has(u.uid)) continue;
            if (hasButterflyMod(u)) fails.push(BUTTERFLY_RESIDUE_LABEL + `${u.name || '?'}(${u.uid})`);
        }
        const observe = `附身 ${attachN} 次 / 飞回 ${returnN} 次 / 宿主阵亡 ${hostDeadN} 次，配对违规 ${fails.length} 条`;
        if (fails.length) {
            const residue = fails.filter(f => f.startsWith(BUTTERFLY_RESIDUE_LABEL));
            if (residue.length === fails.length) {
                return { fail: true, msg: `${BUTTERFLY_RESIDUE_LABEL}${residue[0].slice(BUTTERFLY_RESIDUE_LABEL.length)}` };
            }
            return { fail: true, msg: `蝶变附身窗口成对违规：${fails[0]}${fails.length > 1 ? `（另有 ${fails.length - 1} 条）` : ''}` };
        }
        return { fail: false, observe: observe };
    }
};
