#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanHexKeyRefs } from './_lib/hex-key-refs.mjs';
export const VER = 'tests/hex-config-closure-check.mjs V1.1.1';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const P002 = path.join(root, 'content', '002-hex-enhance.json');
const P001 = path.join(root, 'content', '001-game-data.json');
const problems = [];
const notes = [];
const hex = JSON.parse(fs.readFileSync(P002, 'utf8'));
const game = JSON.parse(fs.readFileSync(P001, 'utf8'));
const baseKeys = Object.keys(game.buffs || {});
const sisterKeys = Object.keys(hex.sister || {});
const brotherKeys = Object.keys(hex.brother || {});
notes.push(`⓪ 配置面：普通 ${baseKeys.length} 键 / sister ${sisterKeys.length} 键 / brother ${brotherKeys.length} 键`);
const { refs, problems: scanProblems } = scanHexKeyRefs({
    root,
    relDirs: ['core', 'modules', 'player', 'ui', 'render', 'infra', 'fx'],
    baseKeys
});
for (const p of scanProblems) problems.push(p);
const deadSister = sisterKeys.filter(k => !refs.sister[k]);
const deadBrother = brotherKeys.filter(k => !refs.brother[k]);
if (deadSister.length) notes.push('① 死键（002 sister 有、代码不读）：' + deadSister.join(', '));
if (deadBrother.length) notes.push('① 死键（002 brother 有、代码不读）：' + deadBrother.join(', '));
if (!deadSister.length && !deadBrother.length) notes.push('① 死键扫描：0 条（sister/brother 全部有消费方）');
for (const sec of ['sister', 'brother']) {
    const cfgKeys = sec === 'sister' ? sisterKeys : brotherKeys;
    for (const k of Object.keys(refs[sec])) {
        if (!cfgKeys.includes(k)) problems.push(`① 反向缺口：代码读 ${sec}.${k}，但 002 里没有这个键（运行期拿到 undefined）`);
    }
}
globalThis.fetch = async (url) => {
    const p = fileURLToPath(url);
    const text = fs.readFileSync(p, 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
const cfg = await import('../core/201-config-5v5.js');
await cfg.loadGameData();
await cfg.loadHexEnhanceData();
const eff = await import('../modules/358-hex-effect-impls.js');
const { loadMechanic } = await import('./_lib/install-mechanics.mjs');
const m302 = await loadMechanic('302-elite-skills');
const siteA = [{ isXiaoZhaoSister: true, alive: true }];
let dispatchChecked = 0, dispatchSkipped = [];
for (const k of sisterKeys) {
    const live = cfg.getSkillParams('小昭', 'hexEnhance')[k];
    if (!live || typeof live !== 'object') { dispatchSkipped.push(k + ':非对象'); continue; }
    const numKey = Object.keys(live).find(kk => typeof live[kk] === 'number');
    if (!numKey) { dispatchSkipped.push(k + ':无标量值'); continue; }
    const original = live[numKey];
    live[numKey] = original + 0.137;
    const got = m302.getXiaoZhaoHexEnhance(siteA, [{ key: k }], k);
    const seen = got && got[numKey];
    live[numKey] = original;
    if (seen !== original + 0.137) {
        problems.push(`② 派发闭环断：改 sister.${k}.${numKey} 后 302 返回 ${JSON.stringify(seen)}（应 ${original + 0.137}）—— 配置改动不生效`);
    } else dispatchChecked++;
}
notes.push(`② 派发闭环：${dispatchChecked}/${sisterKeys.length} 键实测通过` + (dispatchSkipped.length ? '（跳过：' + dispatchSkipped.join('；') + '）' : ''));
function withMut(obj, key, val, fn) {
    const orig = obj[key];
    obj[key] = val;
    try { return fn(); } finally { obj[key] = orig; }
}
const sisterLive = cfg.getSkillParams('小昭', 'hexEnhance');
{
    const sentinel = 0.4219;
    const got = withMut(sisterLive.cloudBody, 'dodgeBonus', sentinel, () => eff.applyCloudBodyDodge_Sister());
    if (Math.abs(got - sentinel) > 1e-9) problems.push(`③ 效果值闭环断：sister.cloudBody.dodgeBonus=${sentinel} 时姊闪避返回 ${got}（硬编码或读别的键）`);
    else notes.push(`③ 流云身法(姊)：改 ${sentinel} → 实际 ${got} ✓`);
}
{
    const brotherLive = cfg.getBrotherHexEnhance('cloudBody');
    const sentinel = 0.137;
    const base = game.buffs.cloudBody.dodgeBonus;
    const got = withMut(brotherLive, 'dodgeRatio', sentinel, () => eff.applyCloudBodyDodge_Brother());
    const want = base * sentinel;
    if (Math.abs(got - want) > 1e-9) problems.push(`③ 效果值闭环断：brother.cloudBody.dodgeRatio=${sentinel} 时妹闪避返回 ${got}（应 ${want}）`);
    else notes.push(`③ 流云身法(妹)：改 ${sentinel} → 实际 ${got}（=普通 ${base} × 比值）✓`);
}
{
    const sentinel = 0.3137;
    const unit = { name: '闭环测试甲', pos: 1, camp: 'ming', state: {}, _mods: { atk: [], def: [] } };
    const buff = [{ key: 'holyFlame', cols: [1], rows: [1] }];
    const atk = withMut(sisterLive.holyFlame, 'atkBonus', sentinel, () => {
        unit._mods.atk = [];
        eff.applyHolyFlame_Sister(unit, [unit], buff, []);
        return (unit._mods.atk[0] || {}).value;
    });
    if (Math.abs(atk - sentinel) > 1e-9) problems.push(`③ 效果值闭环断：sister.holyFlame.atkBonus=${sentinel} 时实际加攻 ${atk}`);
    else notes.push(`③ 圣火令(姊)加攻：改 ${sentinel} → 实际 ${atk} ✓`);
    const def = withMut(sisterLive.holyFlame, 'defBonus', sentinel, () => {
        unit._mods.def = [];
        eff.applyHolyFlame_Sister(unit, [unit], buff, []);
        return (unit._mods.def[0] || {}).value;
    });
    if (Math.abs(def - sentinel) > 1e-9) problems.push(`③ 效果值闭环断：sister.holyFlame.defBonus=${sentinel} 时实际加防 ${def}`);
    else notes.push(`③ 圣火令(姊)加防：改 ${sentinel} → 实际 ${def} ✓`);
}
notes.push('③ 覆盖说明：有数值出口的键已实测（流云身法姊/妹、圣火令姊）；其余键经 ② 派发闭环 + 回放规则取证，本件不重复整局。');
const { filterAvailableBuffs, explainBuffPool } = await import('../modules/329-buff-tools.js');
const sampleTeam = [{ name: '甲', alive: true, role: '战士' }, { name: '乙', alive: true, role: '防战' }, { name: '丙', alive: true, role: '远程' }];
const sampleEnemy = [{ alive: true, role: '战士' }, { alive: true, role: '战士' }, { alive: true, role: '战士' }];
const poolCases = [
    { active: [], team: sampleTeam, opts: { enemyTeam: sampleEnemy, usedKeys: [] } },
    { active: [{ key: 'carry', remaining: 3 }], team: sampleTeam, opts: { enemyTeam: [], usedKeys: ['carry'] } }
];
let poolOk = 0;
for (const c of poolCases) {
    const viaFilter = filterAvailableBuffs(c.active, c.team, c.opts).slice().sort();
    const viaExplain = explainBuffPool(c.team, { ...c.opts, activeBuffs: c.active }).filter(x => x.inPool).map(x => x.key).sort();
    if (JSON.stringify(viaFilter) !== JSON.stringify(viaExplain)) {
        problems.push(`④ explainBuffPool 与 filterAvailableBuffs 进池集合不一致：filter=${viaFilter.length} explain=${viaExplain.length}`);
    } else poolOk++;
}
notes.push(`④ 海克斯池诊断：explainBuffPool 与 filterAvailableBuffs ${poolOk}/${poolCases.length} 组一致`);
if (game.encounters && game.encounters.elitePool !== undefined) {
    problems.push('④ encounters.elitePool 旧键回潮（应只保留 characters.enemyEliteStages）');
}
let eliteEntries = 0, eliteBad = 0;
for (const [st, list] of Object.entries(cfg.CONFIG.ELITE_POOL || {})) {
    for (const e of list || []) {
        eliteEntries++;
        const ch = game.characters[e && e.name];
        if (!ch || !Array.isArray(ch.enemyEliteStages) || !ch.enemyEliteStages.includes(Number(st))) {
            eliteBad++;
            if (eliteBad <= 3) problems.push(`④ ELITE_POOL stage ${st} 的 ${e && e.name} 不在 characters.enemyEliteStages`);
        }
    }
}
if (!eliteEntries) problems.push('④ ELITE_POOL 为空（enemyEliteStages 派生链断）');
notes.push(`④ 精英数据化：ELITE_POOL ${eliteEntries} 条 / 异常 ${eliteBad} 条，与 enemyEliteStages 同源`);
for (const n of notes) console.log(n);
if (problems.length) {
    for (const p of problems) console.log('❌ ' + p);
    console.log('RESULT: FAIL — ' + problems.length + ' 项');
    process.exit(1);
}
console.log('RESULT: PASS');
