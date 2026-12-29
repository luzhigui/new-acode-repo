export const VER = 'tests/health-rules/9169-d6-summon-authorship.js V1.0.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const TEAM_LEVEL_BY_NAME = new Set(['众志成城', '小昭·妹']);
export const rule327 = {
    group: '召唤契约',
    name: '召唤者身份归属byName/byUid(回归)',
    test: function (ctx, log, beforeA, beforeE) {
        const facts = ctx && Array.isArray(ctx.facts) ? ctx.facts : [];
        if (facts.length === 0) return 'skip';
        const nameByUid = new Map();
        for (const u of (beforeA || []).concat(beforeE || [])) {
            if (u && typeof u.uid === 'string' && u.uid !== '') nameByUid.set(u.uid, u.name);
        }
        const summonNames = new Map();
        for (const f of facts) {
            const d = (f && f.data) || {};
            if (f && f.factType === FACT_TYPES.SUMMON_UNIT && typeof d.summonUid === 'string' && d.summonUid !== '') {
                summonNames.set(d.summonUid, d.summonName || '召唤物');
            }
        }
        let total = 0, named = 0, chainN = 0, teamLabelN = 0, noAuthorN = 0;
        const noAuthorNames = new Set();
        const fails = [];
        for (let i = 0; i < facts.length; i++) {
            const f = facts[i];
            if (!f || f.factType !== FACT_TYPES.SUMMON_UNIT) continue;
            const d = f.data || {};
            if (typeof d.summonUid !== 'string' || d.summonUid === '') continue;
            total++;
            const label = `${d.summonName || '召唤物'}(${d.summonUid})`;
            const byUid = typeof d.byUid === 'string' && d.byUid !== '' ? d.byUid : null;
            const byName = typeof d.byName === 'string' && d.byName !== '' ? d.byName : null;
            if (byUid) {
                named++;
                if (!byName) {
                    fails.push(`${label} 有 byUid(${byUid}) 却缺 byName`);
                    continue;
                }
                if (byUid === d.summonUid) {
                    fails.push(`${label} byUid 指向自己（自召）`);
                    continue;
                }
                if (summonNames.has(byUid)) {
                    chainN++;
                    if (summonNames.get(byUid) !== byName) {
                        fails.push(`${label} byName(${byName}) 与召唤者 ${summonNames.get(byUid)} 不符`);
                    }
                    continue;
                }
                const actual = nameByUid.has(byUid) ? nameByUid.get(byUid) : null;
                if (actual == null) {
                    fails.push(`${label} byUid(${byUid}) 不属于开局己方名单，召唤者身份无法核对`);
                } else if (actual !== byName && !(actual === '少林圆真' && byName === '成昆')) {
                    // 少林圆真=成昆伪装（modules/336 现形前显示少林圆真，机制真名成昆）
                    fails.push(`${label} byName(${byName}) 与召唤者真实名字(${actual}) 不符`);
                }
                continue;
            }
            if (byName) {
                if (!TEAM_LEVEL_BY_NAME.has(byName)) {
                    fails.push(`${label} 有 byName(${byName}) 无 byUid，且不是团队补召白名单（众志成城/小昭·妹）`);
                } else {
                    teamLabelN++;
                }
                continue;
            }
            noAuthorN++;
            noAuthorNames.add(d.summonName || '召唤物');
        }
        if (total === 0) return 'skip';
        const observe = `召唤 ${total} 次 / 具名(byUid) ${named} 次（其中召唤者是召唤物 ${chainN} 次） / 团队补召标签 ${teamLabelN} 次 / 无召唤者归属 ${noAuthorN} 次`
            + (noAuthorN ? `（${[...noAuthorNames].slice(0, 5).join('、')}）` : '') + `，身份违规 ${fails.length} 条`;
        if (fails.length) return { fail: true, msg: fails.slice(0, 3).join('；') };
        return { fail: false, observe: observe };
    }
};
