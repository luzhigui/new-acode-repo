export const VER = 'tests/health-rules/9027-double-strike.js V7.0.0';
import { plain } from '../9003health-utils.js';
import { getGameData } from '../../core/201-config-5v5.js';
// V7.0.0 | 2027-01-01 看板 #523：改 fact 流判据（不再从渲染文案反推断言）
//   ①越界：每次掷骰（成功/失败）的 uid 必须本回合有连击来源 = buff-summary doubleStrikeUids / 永久海克斯 / 蝶变附身宿主 / 角色自带 doubleAttack 技能；
//   ②重复登记：同回合同 uid 掷骰次数 ≤ 该 uid 的可连击出手次数（连击追加的那一手本身不计，其余出手各至多 1 次；不再把「不限每回合次数」误判成重复）；
//   ③宣告/播报与事实同源：摘要必须列全本回合选中的连击者；成功横幅必须带对触发者名（含小昭·妹永久连击 banner）；失败文案必须与失败 fact 同名。
//   对照 9003 清楚：本规则不再读渲染文案里的中文名做越界判定，签名事实由主代码 DOUBLE_STRIKE/SPIDER_DOUBLE_STRIKE/BUFF_SUMMARY(uid) 提供。

const DS_KEY = 'doubleStrike';
const DS_DERIVED_REASONS = { doubleStrike: true, xiaoZhaoDoubleMiss: true };

function selfDoubleAttackNames() {
    const set = {};
    let gd = null;
    try { gd = getGameData(); } catch (e) { gd = null; }
    const chars = (gd && gd.characters) || {};
    for (const name of Object.keys(chars)) {
        const c = chars[name];
        const mech = c && Array.isArray(c.mechanics) ? c.mechanics : [];
        for (const m of mech) {
            if (m && m.buffType === 'doubleAttack') { set[name] = true; break; }
        }
    }
    return set;
}

function sameName(a, b) {
    if (a == null || b == null) return false;
    const sa = String(a), sb = String(b);
    return sa === sb || (sa && sb && (sa.indexOf(sb) !== -1 || sb.indexOf(sa) !== -1));
}

function buildNameMap(facts, lists) {
    const map = {};
    for (const arr of lists) {
        for (const u of (arr || [])) {
            if (u && u.uid != null && u.name) map[u.uid] = u.name;
        }
    }
    for (const f of (facts || [])) {
        if (!f || !f.data) continue;
        const d = f.data;
        if ((f.factType === 'attack' || f.factType === 'miss' || f.factType === 'immune') && d.attacker && d.attacker.uid != null) {
            if (d.attacker.name) map[d.attacker.uid] = d.attacker.name;
        } else if (f.factType === 'butterflyAttach' || f.factType === 'butterflyReturn') {
            if (d.sisterUid != null && d.sisterName) map[d.sisterUid] = d.sisterName;
            if (d.hostUid != null && d.hostName) map[d.hostUid] = d.hostName;
        } else if ((f.factType === 'doubleStrike' || f.factType === 'spiderDoubleStrike') && d.unitUid != null && d.unitName) {
            map[d.unitUid] = d.unitName;
        }
    }
    return map;
}

function buildPermanentSet(lists) {
    const out = {};
    for (const arr of lists) {
        for (const u of (arr || [])) {
            if (!u || u.uid == null) continue;
            const p = u.state && Array.isArray(u.state._permanentBuffs) ? u.state._permanentBuffs : null;
            if (p && p.some(b => b && b.key === DS_KEY)) out[u.uid] = true;
        }
    }
    return out;
}

function nameList(arr) {
    return (arr || []).filter(x => x != null && x !== '').join('、');
}

function parseFactRounds(facts) {
    const rounds = [];
    let cur = null;
    let touched = 0;
    const newRound = () => ({ declaredUidOrder: [], declaredUids: {}, rolls: [], basesUid: {}, attaches: {} });
    for (const f of (facts || [])) {
        if (!f || !f.factType) continue;
        const t = f.factType;
        const d = f.data || {};
        if (t === 'roundStart') {
            if (cur) rounds.push(cur);
            cur = newRound();
            continue;
        }
        if (!cur) cur = newRound();
        if (t === 'buffSummary') {
            if (d.buff && d.buff.key === DS_KEY && Array.isArray(d.doubleStrikeUids)) {
                for (const uid of d.doubleStrikeUids) {
                    if (uid == null) continue;
                    if (!cur.declaredUids[uid]) { cur.declaredUids[uid] = true; cur.declaredUidOrder.push(uid); }
                }
                touched++;
            }
            continue;
        }
        if (t === 'doubleStrike' || t === 'spiderDoubleStrike') {
            const hostUids = [];
            for (const s of Object.keys(cur.declaredUids)) {
                const h = cur.attaches[s];
                if (h != null) hostUids.push(h);
            }
            cur.rolls.push({
                kind: t === 'spiderDoubleStrike' ? 'spider' : 'double',
                success: t === 'spiderDoubleStrike' ? true : !!d.success,
                unitUid: d.unitUid != null ? d.unitUid : null,
                unitName: d.unitName != null ? String(d.unitName) : null,
                source: d.source || null,
                hostUids
            });
            touched++;
            continue;
        }
        if (t === 'attack' || t === 'miss' || t === 'immune') {
            const atk = d.attacker || {};
            const uid = atk.uid;
            if (uid == null) continue;
            const lr = t === 'attack' ? (d.snap && d.snap.linkReason) : d.linkReason;
            // 命中(attack) / 未命中(miss) / 护罩挡下(immune+absorb=shield) 都算一次可触发连击的出手；
            //   免疫未落地(absorb!=='shield') 与连击追加的那一手不算。
            const triggers = t !== 'immune' || d.absorb === 'shield';
            if (triggers && !DS_DERIVED_REASONS[lr]) cur.basesUid[uid] = (cur.basesUid[uid] || 0) + 1;
            continue;
        }
        if (t === 'butterflyAttach') {
            if (d.sisterUid != null && d.hostUid != null) cur.attaches[d.sisterUid] = d.hostUid;
            continue;
        }
        if (t === 'butterflyReturn' || t === 'butterflyHostDead') {
            if (d.sisterUid != null) delete cur.attaches[d.sisterUid];
            continue;
        }
    }
    if (cur) rounds.push(cur);
    return { rounds, touched };
}

function parseLogRounds(log) {
    const rounds = [];
    let cur = null;
    const newRound = () => ({ declaredNames: [], banners: [], fails: [] });
    for (const e of (log || [])) {
        if (!e) continue;
        if (e.type === 'round-start') { cur = newRound(); rounds.push(cur); continue; }
        if (e.type === 'round-end') continue;
        if (!cur) { cur = newRound(); rounds.push(cur); }
        const txt = plain(e.text);
        if (e.type === 'buff-summary' && (Array.isArray(e.doubleStrikeNames) || txt.indexOf('概率连击：') !== -1)) {
            let names = [];
            if (Array.isArray(e.doubleStrikeNames)) names = e.doubleStrikeNames;
            else {
                const m = txt.match(/概率连击：(.+?)\s*\d+%/);
                if (m) names = String(m[1]).split('、');
            }
            for (const n of names) { const s = String(n || '').trim(); if (s) cur.declaredNames.push(s); }
            continue;
        }
        if (e.isDoubleStrikeBanner === true) {
            cur.banners.push(e.doubleStrikeName !== undefined ? (e.doubleStrikeName || null) : null);
            continue;
        }
        if (txt.indexOf('概率连击触发失败') !== -1) {
            const m = txt.match(/概率连击触发失败，(.+?)\s*未能再次攻击/);
            cur.fails.push(m ? String(m[1]).trim() : null);
        }
    }
    return rounds;
}

function compareNamedMultiset(factNames, logNames, label, problems) {
    if (factNames.length !== logNames.length) {
        problems.push('连击' + label + '与事实不符：事实 ' + factNames.length + ' 条[' + nameList(factNames) + ']，战报 ' + logNames.length + ' 条[' + nameList(logNames) + ']');
        return;
    }
    const used = new Array(logNames.length).fill(false);
    const left = [];
    for (const fn of factNames) {
        let hit = -1;
        for (let j = 0; j < logNames.length; j++) {
            if (!used[j] && sameName(fn, logNames[j])) { hit = j; break; }
        }
        if (hit >= 0) used[hit] = true;
        else left.push(fn);
    }
    if (left.length) {
        problems.push('连击' + label + '归属错位：事实[' + nameList(factNames) + '] 战报[' + nameList(logNames) + ']');
    }
}

export const rule93 = {
    group: '技能效果回归',
    name: '概率连击触发越界/重复(回归)',
    test: function (ctx, log, beforeA, beforeE, afterA, afterE, factsArg) {
        const facts = (Array.isArray(factsArg) && factsArg.length) ? factsArg
            : ((ctx && Array.isArray(ctx.facts) && ctx.facts.length) ? ctx.facts : null);
        if (!facts) return 'skip';
        const { rounds: factRounds, touched } = parseFactRounds(facts);
        if (!touched) return 'skip'; // 本场没有连击 Buff 出场
        const logRounds = parseLogRounds(log);
        const nameMap = buildNameMap(facts, [beforeA, beforeE, afterA, afterE]);
        const permSet = buildPermanentSet([beforeA, beforeE, afterA, afterE]);
        const selfSkill = selfDoubleAttackNames();
        const permNames = Object.keys(permSet).map(u => nameMap[u]).filter(Boolean);
        const problems = [];
        for (let i = 0; i < factRounds.length; i++) {
            const rd = factRounds[i];
            const lr = logRounds[i] || null;
            const declaredNames = rd.declaredUidOrder.map(u => nameMap[u]).filter(Boolean);
            const declaredUidSet = rd.declaredUids;

            const resolveUid = (r) => {
                if (r.unitUid != null) return r.unitUid;
                if (!r.unitName) return null;
                const hits = Object.keys(nameMap).filter(k => sameName(nameMap[k], r.unitName));
                return hits.length === 1 ? hits[0] : null;
            };

            // ① 越界：掷骰者必须本回合拥有连击来源
            const selfSkillAvailable = Object.keys(selfSkill).length > 0;
            for (const r of rd.rolls) {
                const uid = resolveUid(r);
                const nm = (uid != null && nameMap[uid]) || r.unitName || null;
                let ok = false;
                if (uid != null) {
                    if (declaredUidSet[uid]) ok = true;
                    else if (permSet[uid]) ok = true;
                    else if (nameMap[uid] && selfSkill[nameMap[uid]]) ok = true;
                    else if (Array.isArray(r.hostUids) && r.hostUids.some(h => String(h) === String(uid))) ok = true;
                }
                // 角色自带 doubleAttack 技能（渡劫）：模块 342 显式标 source='selfSkill'；
                //   配置可读时再核对其确实带 doubleAttack 机制（防冒名单位）
                if (!ok && r.source === 'selfSkill') {
                    if (!selfSkillAvailable || (nm && selfSkill[nm]) || (r.unitName && selfSkill[r.unitName])) ok = true;
                }
                if (!ok && r.unitUid == null && nm) {
                    // 老 fact 缺 unitUid：按名字兜底比对（新主代码恒带 unitUid）
                    if (declaredNames.some(n => sameName(n, nm)) || permNames.some(n => sameName(n, nm)) || selfSkill[nm]) ok = true;
                }
                if (!ok) {
                    problems.push('连击越界：' + (nm || ('uid=' + uid)) + ' 本回合无连击来源（宣告[' + (nameList(declaredNames) || '无') + ']）' + (r.success ? '' : '（失败判定）'));
                }
            }

            // ② 重复登记：同回合同单位掷骰次数 ≤ 该单位本回合的可连击出手次数
            const rollCount = {};
            for (const r of rd.rolls) {
                const uid = resolveUid(r);
                if (uid == null) continue;
                rollCount[uid] = (rollCount[uid] || 0) + 1;
            }
            for (const uid of Object.keys(rollCount)) {
                const bases = rd.basesUid[uid] || 0;
                if (rollCount[uid] > bases) {
                    const nm = nameMap[uid] || ('uid=' + uid);
                    problems.push('同回合' + nm + '触发连击' + rollCount[uid] + '次（可连击出手仅 ' + bases + ' 次：额外攻击被重复登记，攻击次数膨胀）');
                }
            }

            // ③ 宣告完整性 + 横幅/失败文案与事实同源
            if (lr) {
                if (declaredNames.length) {
                    const logNames = lr.declaredNames;
                    const missing = declaredNames.filter(en => !logNames.some(an => sameName(an, en)));
                    if (missing.length) {
                        problems.push('连击宣告漏名：本回合选中[' + nameList(declaredNames) + ']，摘要只写[' + nameList(logNames) + ']');
                    }
                    const extra = logNames.filter(an => !declaredNames.some(en => sameName(an, en)));
                    if (extra.length) {
                        problems.push('连击宣告越界：摘要写[' + nameList(logNames) + ']，本回合选中[' + nameList(declaredNames) + ']');
                    }
                } else if (lr.declaredNames.length) {
                    problems.push('连击宣告与事实不符：战报宣告[' + nameList(lr.declaredNames) + '] 但本回合无连击宣告 fact');
                }
                const factSuccNames = rd.rolls.filter(r => r.success).map(r => r.unitName || nameMap[r.unitUid] || null);
                const factFailNames = rd.rolls.filter(r => !r.success).map(r => r.unitName || nameMap[r.unitUid] || null);
                compareNamedMultiset(factSuccNames, lr.banners, '成功横幅', problems);
                compareNamedMultiset(factFailNames, lr.fails, '失败文案', problems);
            }
        }
        if (!problems.length) return { fail: false };
        const pOver = problems.filter(x => x.indexOf('连击越界：') === 0);
        if (pOver.length) return { fail: true, msg: '复发：概率连击越界（作用到未被宣告的单位）—— ' + pOver.slice(0, 3).join(' | ') + (pOver.length > 3 ? '（共 ' + pOver.length + ' 条）' : '') };
        const pDup = problems.filter(x => x.indexOf('同回合') === 0);
        if (pDup.length) return { fail: true, msg: '复发：连击同回合重复登记 —— 明细：' + pDup.slice(0, 3).join(' | ') + (pDup.length > 3 ? '（共 ' + pDup.length + ' 条）' : '') };
        return { fail: true, msg: '复发：连击宣告/播报与事实不同源 —— ' + problems.slice(0, 4).join(' | ') + (problems.length > 4 ? '（共 ' + problems.length + ' 条）' : '') };
    }
};

// —— --selftest（V7.0.0 正反样本，缺一即退码 1）——
function mkRoundStart() { return { factType: 'roundStart', data: { round: 1 } }; }
function mkAtk(uid, name, linkReason) { return { factType: 'attack', data: { attacker: { uid, name }, target: { uid: 999, name: '靶' }, snap: { linkReason: linkReason || null } } }; }
function mkMiss(uid, name, linkReason) { return { factType: 'miss', data: { type: 'miss', attacker: { uid, name }, target: { uid: 999, name: '靶' }, linkReason: linkReason || null } }; }
function mkImmuneShield(uid, name, linkReason) { return { factType: 'immune', data: { type: 'immune', attacker: { uid, name }, target: { uid: 999, name: '靶' }, absorb: 'shield', linkReason: linkReason || null } }; }
function mkBuffSummary(uids, names) { return { factType: 'buffSummary', data: { buff: { key: 'doubleStrike' }, allyTeamUids: uids, doubleStrikeUids: uids, doubleStrikeNames: names } }; }
function mkDS(uid, name, success, source) { return { factType: 'doubleStrike', data: { success, unitName: name, unitUid: uid, source: source || null } }; }
function mkSpider(uid, name) { return { factType: 'spiderDoubleStrike', data: { unitName: name, unitUid: uid } }; }
function mkLogRound(declNames, bannerNames, failNames) {
    const out = [{ type: 'round-start' }];
    if (declNames !== undefined && declNames !== null) {
        const names = Array.isArray(declNames) ? declNames : [declNames];
        out.push({ type: 'buff-summary', text: `<span class="gold">⚡ 概率连击：${names.join('、')} 80%概率额外攻击一次</span>`, doubleStrikeNames: names.slice() });
    }
    for (const b of (bannerNames || [])) out.push({ type: 'info', text: '<span class="gold">⚡ 概率连击触发！</span>', isDoubleStrikeBanner: true, doubleStrikeName: b });
    for (const f of (failNames || [])) out.push({ type: 'info', text: `<span class="gray">⚡ 概率连击触发失败，${f} 未能再次攻击</span>` });
    return out;
}
function mkRoster(uid, name, permDS) {
    return { uid, name, state: { _permanentBuffs: permDS ? [{ key: 'doubleStrike' }] : [] } };
}

async function selftest() {
    try {
        const m = await import('../../core/201-config-5v5.js');
        if (m.loadGameData) await m.loadGameData();
    } catch (e) { /* 配置未加载时渡劫样本会走不到，下面会报出来 */ }
    const bad = [];
    const run = (facts, log, afterA, afterE) => rule93.test({ facts }, log, [], [], afterA || [], afterE || [], facts);

    // ① 正样本：宣告者出手→80%成功→【连击】出手（不限次数设计下的一次正常触发）
    {
        const facts = [mkRoundStart(), mkBuffSummary([1], ['甲']), mkAtk(1, '甲'), mkDS(1, '甲', true), mkAtk(1, '甲', 'doubleStrike')];
        const log = mkLogRound(['甲'], ['甲'], []);
        const r = run(facts, log, [mkRoster(1, '甲', false)]);
        if (!r || r.fail) bad.push('①宣告者正常触发被判红：' + JSON.stringify(r));
    }
    // ② 正样本：同单位同回合多次出手（含联动出手）各触发一次应放行（不限每回合次数设计）
    {
        const facts = [mkRoundStart(), mkBuffSummary([1], ['甲']), mkAtk(1, '甲'), mkDS(1, '甲', true), mkAtk(1, '甲', 'doubleStrike'),
            mkAtk(1, '甲', 'xuanmingLink'), mkDS(1, '甲', true), mkAtk(1, '甲', 'doubleStrike')];
        const log = mkLogRound(['甲'], ['甲', '甲'], []);
        const r = run(facts, log, [mkRoster(1, '甲', false)]);
        if (!r || r.fail) bad.push('②同回合两次出手各触发一次被误判重复：' + JSON.stringify(r));
    }
    // ③ 反例（#523 双侧 handler 双掷形状）：单次出手发两条成功 fact → 必红
    {
        const facts = [mkRoundStart(), mkBuffSummary([1], ['甲']), mkAtk(1, '甲'), mkDS(1, '甲', true), mkDS(1, '甲', true), mkAtk(1, '甲', 'doubleStrike')];
        const log = mkLogRound(['甲'], ['甲', '甲'], []);
        const r = run(facts, log, [mkRoster(1, '甲', false)]);
        if (!r || r.fail !== true) bad.push('③单次出手双掷（两次成功 fact）未判红 → 判据放松');
    }
    // ④ 反例：未宣告且无永久/技能来源的单位触发连击 → 必红
    {
        const facts = [mkRoundStart(), mkBuffSummary([1], ['甲']), mkAtk(2, '乙'), mkDS(2, '乙', true)];
        const log = mkLogRound(['甲'], ['乙'], []);
        const r = run(facts, log, [mkRoster(1, '甲', false), mkRoster(2, '乙', false)]);
        if (!r || r.fail !== true) bad.push('④未宣告单位触发连击未判红 → 越界判据放松');
    }
    // ⑤ 正样本：小昭·妹永久海克斯连击（不在轮盘宣告里、走 spiderDoubleStrike）应放行
    {
        const facts = [mkRoundStart(), mkAtk(9, '小昭·妹'), mkSpider(9, '小昭·妹')];
        const log = mkLogRound(null, ['小昭·妹'], []);
        const r = run(facts, log, [mkRoster(9, '小昭·妹', true)]);
        if (!r || r.fail) bad.push('⑤小昭·妹永久连击被误判越界：' + JSON.stringify(r));
    }
    // ⑥ 正样本：渡劫自带双攻击技能（内容 doubleAttack，无轮盘宣告）应放行
    {
        const facts = [mkRoundStart(), mkAtk(3, '渡劫'), mkDS(3, '渡劫', true, 'selfSkill')];
        const log = mkLogRound(null, ['渡劫'], []);
        const r = run(facts, log, [], [mkRoster(3, '渡劫', false)]);
        if (!r || r.fail) bad.push('⑥渡劫自带概率连击被误判越界：' + JSON.stringify(r));
    }
    // ⑦ 反例（seed8 s3 形态）：宣告选中两人但摘要漏写第二人（金毛狮王谢逊）→ 必红
    {
        const facts = [mkRoundStart(), mkBuffSummary([7, 242], ['小昭·姊', '金毛狮王谢逊']), mkAtk(242, '金毛狮王谢逊'), mkDS(242, '金毛狮王谢逊', false)];
        const log = mkLogRound(['小昭·姊'], [], ['金毛狮王谢逊']);
        const r = run(facts, log, [mkRoster(7, '小昭·姊', false), mkRoster(242, '金毛狮王谢逊', false)]);
        if (!r || r.fail !== true) bad.push('⑦宣告漏写被选中单位未判红 → 宣告完整性判据失效');
    }
    // ⑧ 反例：成功横幅未带触发者名（小昭·妹 banner 缺 doubleStrikeName 旧形状）→ 必红
    {
        const facts = [mkRoundStart(), mkAtk(9, '小昭·妹'), mkSpider(9, '小昭·妹')];
        const log = mkLogRound(null, [null], []);
        const r = run(facts, log, [mkRoster(9, '小昭·妹', true)]);
        if (!r || r.fail !== true) bad.push('⑧连击横幅缺触发者名未判红 → 播报同源判据失效');
    }
    // ⑨ 反例：失败 fact 写甲、失败文案写乙 → 必红
    {
        const facts = [mkRoundStart(), mkBuffSummary([1], ['甲']), mkAtk(1, '甲'), mkDS(1, '甲', false)];
        const log = mkLogRound(['甲'], [], ['乙']);
        const r = run(facts, log, [mkRoster(1, '甲', false)]);
        if (!r || r.fail !== true) bad.push('⑨连击失败文案与事实不同名未判红');
    }
    // ⑩ 正样本：小昭·姊蝶变附身张无忌期间，宣告的姊→宿主出手触发连击应放行
    {
        const facts = [mkRoundStart(), mkBuffSummary([7], ['小昭·姊']),
            { factType: 'butterflyAttach', data: { sisterName: '小昭·姊', sisterUid: 7, hostName: '张无忌', hostUid: 1 } },
            mkAtk(1, '张无忌'), mkDS(1, '张无忌', true), mkAtk(1, '张无忌', 'doubleStrike')];
        const log = mkLogRound(['小昭·姊'], ['张无忌'], []);
        const r = run(facts, log, [mkRoster(7, '小昭·姊', false), mkRoster(1, '张无忌', false)]);
        if (!r || r.fail) bad.push('⑩蝶变宿主继承连击被误判越界：' + JSON.stringify(r));
    }
    // ⑪ 正样本：无连击出场的对局返回 skip
    {
        const facts = [mkRoundStart(), mkAtk(1, '甲')];
        const log = mkLogRound(null, [], []);
        const r = run(facts, log, [mkRoster(1, '甲', false)]);
        if (r !== 'skip') bad.push('⑪无连击出场应 skip，实际：' + JSON.stringify(r));
    }
    // ⑫ 正样本：普攻未命中（miss fact）也是一次可触发连击的出手
    {
        const facts = [mkRoundStart(), mkBuffSummary([1], ['甲']), mkMiss(1, '甲'), mkDS(1, '甲', true), mkAtk(1, '甲', 'doubleStrike')];
        const log = mkLogRound(['甲'], ['甲'], []);
        const r = run(facts, log, [mkRoster(1, '甲', false)]);
        if (!r || r.fail) bad.push('⑫普攻未命中触发连击被误判重复/越界：' + JSON.stringify(r));
    }
    // ⑬ 正样本：普攻被护罩（金刚不坏）挡下（immune absorb=shield）也算一次可触发连击的出手
    {
        const facts = [mkRoundStart(), mkBuffSummary([1], ['甲']), mkImmuneShield(1, '甲'), mkDS(1, '甲', true), mkAtk(1, '甲', 'doubleStrike')];
        const log = mkLogRound(['甲'], ['甲'], []);
        const r = run(facts, log, [mkRoster(1, '甲', false)]);
        if (!r || r.fail) bad.push('⑬护罩挡下后触发连击被误判重复/越界：' + JSON.stringify(r));
    }
    if (bad.length) { console.log('❌ 9027 --selftest：' + bad.join('；')); process.exit(1); }
    console.log('✅ 9027 --selftest 13/13 PASS（宣告者正常触发 / 同回合两次出手各一次 / 单次出手双掷判红 / 未宣告越界判红 / 妹永久连击放行 / 渡劫自带技能放行 / 宣告漏名判红 / 横幅缺名判红 / 失败文案错名判红 / 蝶变宿主放行 / 无连击 skip / 未命中触发放行 / 护罩挡下触发放行）');
    process.exit(0);
}

if (process.argv.includes('--selftest')) selftest();
