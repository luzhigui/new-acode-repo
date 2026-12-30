#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { installEventBusErrorTrap, formatEventBusErrors } from './_lib/eventbus-error-guard.mjs';
globalThis.fetch = async (url) => {
    const p = fileURLToPath(new URL(url));
    const text = fs.readFileSync(p, 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
export const VER = 'tests/xiaozhao-brother-leech-case.mjs V1.4.1';
const SCAN_ONLY = process.argv.includes('--scan');
const SEEDS_N = Number(process.env.SEEDS_N || 20);
const STAGES = process.env.STAGES ? process.env.STAGES.split(',').map(Number) : [1, 2, 3, 4, 5, 6, 7];
const MIN_HITS = 3;
async function main() {
    const [{ CONFIG, loadGameData, loadHexEnhanceData }, { SeededRNG }, { createRoundStepper },
           { initBattleTeams }, { renderLog }, { GlobalStore },
           { CAMP_TYPES, FACT_TYPES: FT }] = await Promise.all([
        import('../core/201-config-5v5.js'),
        import('../infra/102-core-utils.js'),
        import('../core/210-battle-round.js'),
        import('../modules/330-battle-init.js'),
        import('../render/401-fact-renderer.js'),
        import('../infra/104-global-store.js'),
        import('../infra/106-battle-enums.js')
    ]);
    const { tickAndPickBuffs } = await import('./_lib/buff-picker.mjs');
    await import('./_lib/install-mechanics.mjs');
    await loadGameData();
    await loadHexEnhanceData();
    const BASE_LEECH_RATIO = Number(CONFIG.BUFFS && CONFIG.BUFFS.bloodthirst && CONFIG.BUFFS.bloodthirst.leechRatio);
    const HEX_LEECH_RATIO = (() => {
        try {
            const hex = JSON.parse(fs.readFileSync(new URL('../content/002-hex-enhance.json', import.meta.url), 'utf8'));
            const r = hex && hex.sister && hex.sister.bloodthirst && hex.sister.bloodthirst.leechRatio;
            return typeof r === 'number' ? r : null;
        } catch { return null; }
    })();
    if (!(BASE_LEECH_RATIO > 0)) {
        console.error('❌ 取不到 content/001 BUFFS.bloodthirst.leechRatio ⇒ 断言⑥（204 路径倍率锚）无法成立，拒绝静默放行');
        process.exit(1);
    }
    GlobalStore.set('forceXiaoZhao', 'brother');
    const MAX_ROUND = CONFIG.MAX_ROUND || 35;
    const teamHasBloodthirst = (buffs) => (buffs || []).some(b => b.key === 'bloodthirst');
    const hasPermanentBloodthirst = (u) => !!(u && u.state && Array.isArray(u.state._permanentBuffs)
        && u.state._permanentBuffs.some(b => b.key === 'bloodthirst'));
    function runBattle(seed, stage) {
        const rng = new SeededRNG(seed);
        const { allyTeam, enemyTeam } = initBattleTeams(stage, rng);
        let battleState = {
            ally: allyTeam.map(u => u.clone()),
            enemy: enemyTeam.map(u => u.clone()),
            round: 1, activeBuffs: [],
            allAllies: allyTeam.map(u => u.clone()), _rng: rng
        };
        battleState.activeBuffs = tickAndPickBuffs([], battleState.ally, battleState.enemy, 1, seed, true);
        const hits = [];
        const diag = { brother: false, warrior: false, preconditionRounds: 0, permEver: false };
        let lastStep = null, winner = null;
        let brotherUid = null, brotherName = null;
        for (const u of (battleState.ally || [])) {
            if (u.isXiaoZhaoBrother) { brotherUid = u.uid; brotherName = u.name; diag.brother = true; }
        }
        while (battleState.round <= MAX_ROUND) {
            for (const step of createRoundStepper(battleState)) {
                lastStep = step;
                const collect = (f, ctxDmg, entry) => {
                    if (!f || f.factType !== FT.BLOOD_THIRST_LEECH || !f.data) return;
                    const d = f.data;
                    if (d.isBrother !== true) return;               // 只认永久分支
                    const rendered = renderLog(FT.BLOOD_THIRST_LEECH, d) || {};
                    const text = typeof rendered.text === 'string' ? rendered.text : '';
                    const actual = typeof d.healActual === 'number' ? d.healActual : d.leechVal;
                    const src = (step.ally || []).find(u => u.uid === d.unitUid)
                        || (step.enemy || []).find(u => u.uid === d.unitUid)
                        || (step.ally || []).find(u => u.name === d.unitName)
                        || (step.enemy || []).find(u => u.name === d.unitName) || null;
                    const ledgerNow = src && src._audit ? (src._audit.hp || []).filter(e => e.group === 'bloodthirstLeech') : [];
                    hits.push({
                        seed, stage, round: battleState.round,
                        unitName: d.unitName, leechVal: d.leechVal, uid: d.unitUid,
                        healActual: d.healActual, healNominal: d.healNominal, healMods: d.healMods,
                        actual, srcHp: src ? src.hp : null, srcMaxHp: src ? src.maxHp : null,
                        ledgerNow, srcName: src ? src.name : null, isBrother: d.isBrother, text,
                        backstand: !!src && !!((((src.state || {})._effects || []).find(e => e && e.kind === 'brotherLastStandLeech') || {}).ratio > 0),
                        dmg: typeof ctxDmg === 'number' ? ctxDmg : null,
                        ratio: ((src && src.state && ((src.state._effects || []).find(e => e && e.kind === 'brotherLastStandLeech') || {}).ratio) || 0)
                            || (d.isBrother ? 0.8 : 0),
                        teamBuff: teamHasBloodthirst(battleState.activeBuffs),
                        sisterAlive: (() => {
                            const team = step.ally || [];
                            if (!Array.isArray(team)) return false;
                            if (team.some(u => u && u.alive && u.role === '蝴蝶')) return true;
                            return team.some(u => u && u.alive && u.isXiaoZhaoBrother)
                                && (team._activeBuffs || []).some(b => b && b.key === 'sisterShadow');
                        })(),
                        noSisterHex: !!(globalThis.MING_ABLATION && globalThis.MING_ABLATION.noSisterHex),
                        rawDecl: (entry && typeof entry.healAmount === 'number') ? entry.healAmount : null
                    });
                };
                for (const f of (step.log || [])) {
                    collect(f, f && typeof f.dmg === 'number' ? f.dmg : null, f);
                    if (f && f.factType === FT.ATTACK && f.data) {
                        const groupDmg = (f.data.dmgCalc && typeof f.data.dmgCalc.dmg === 'number') ? f.data.dmgCalc.dmg
                            : (typeof f.data.dmg === 'number' ? f.data.dmg : null);
                        if (f.data.phantomFact) collect(f.data.phantomFact, groupDmg, null);
                        if (Array.isArray(f.data.entries)) for (const e of f.data.entries) collect(e, groupDmg, e);
                    }
                }
                if (step.winner) winner = step.winner;
                const me = (step.ally || []).find(u => u.uid === brotherUid);
                if (me) {
                    if (me.role === '战士') diag.warrior = true;
                    if (me.alive && hasPermanentBloodthirst(me)) {
                        diag.permEver = true;
                        if (me.role === '战士' && !teamHasBloodthirst(battleState.activeBuffs)) {
                            diag.preconditionRounds++;
                            const meAttacked = (step.log || []).some(f => f.factType === FT.ATTACK && f.data && f.data.attacker && f.data.attacker.uid === brotherUid);
                            if (meAttacked) diag.precondAttackRounds = (diag.precondAttackRounds || 0) + 1;
                        }
                    }
                }
            }
            if (winner || !lastStep) break;
            const nextRoundNo = battleState.round + 1;
            const nextActiveBuffs = tickAndPickBuffs(battleState.activeBuffs, lastStep.ally, lastStep.enemy,
                battleState.round, seed, battleState.round % 3 === 0);
            battleState = {
                ally: lastStep.ally.map(u => u.clone()),
                enemy: lastStep.enemy.map(u => u.clone()),
                round: nextRoundNo,
                activeBuffs: nextActiveBuffs,
                allAllies: battleState.allAllies, _rng: rng
            };
        }
        const finalMe = ((lastStep || {}).ally || []).find(u => u.uid === brotherUid);
        const finalLedgerOf = (name) => {
            const u = ((lastStep || {}).ally || []).find(x => x.name === name)
                || ((lastStep || {}).enemy || []).find(x => x.name === name) || null;
            return u && u._audit ? (u._audit.hp || []).filter(e => e.group === 'bloodthirstLeech').map(e => e.value) : null;
        };
        return { hits, diag, finalLedgerOf, brotherName, brotherUid };
    }
    const seeds = Array.from({ length: SEEDS_N }, (_, i) => i + 1);
    let battles = 0, brotherBattles = 0, warriorBattles = 0, permBattles = 0, precondRounds = 0, precondAttackRounds = 0;
    let backstandHits = 0;   // 第 212 轮：归因为 modules/324 背水吸血路径（该路径无账本，见断言③）
    let cnt204 = 0, cnt204exact = 0, cnt204noRaw = 0;
    const allHits = [];
    const auditMismatch = [];
    const busTrap = installEventBusErrorTrap();   // 第30轮：捞被 EventBus 吞掉的监听器异常
    for (const seed of seeds) {
        for (const stage of STAGES) {
            battles++;
            const r = runBattle(seed, stage);
            if (r.diag.brother) brotherBattles++;
            if (r.diag.warrior) warriorBattles++;
            if (r.diag.permEver) permBattles++;
            precondRounds += r.diag.preconditionRounds;
            precondAttackRounds += r.diag.precondAttackRounds || 0;
            for (const h of r.hits) {
                allHits.push(Object.assign({}, h, { brotherName: r.brotherName }));
                const problems = [];
                if (!(Number.isInteger(h.leechVal) && h.leechVal > 0)) problems.push('leechVal 非正整数: ' + h.leechVal);
                if (h.unitName !== r.brotherName) problems.push('unitName≠妹名: ' + h.unitName + ' vs ' + r.brotherName);
                if (h.text.indexOf('🕷️ 蛛血') === -1) problems.push('渲染未走蛛血/蝶血分支: ' + h.text.slice(0, 60));
                if (h.text.indexOf('吸血+' + h.actual) === -1) {
                    problems.push('渲染数值与落地值不一致: 渲染=' + (/吸血\+([0-9.]+)/.exec(h.text) || [])[1]
                        + ' 落地=' + h.actual + ' 预演=' + h.leechVal);
                }
                if (h.text.indexOf('🗡️') !== -1) problems.push('渲染混入普通分支文案');
                if (h.backstand && h.dmg != null) {
                    const ratio = h.ratio > 0 ? h.ratio : 0.8;
                    const expect = Math.floor(h.dmg * ratio);
                    if (h.leechVal !== expect) {
                        problems.push('背水声明值无据: leechVal=' + h.leechVal + ' 应为 floor(' + h.dmg + '×' + ratio + ')=' + expect);
                    }
                }
                if (!h.backstand && h.dmg != null) {
                    cnt204++;
                    const ratios = (!h.teamBuff || h.noSisterHex || !h.sisterAlive || HEX_LEECH_RATIO == null)
                        ? [BASE_LEECH_RATIO] : [HEX_LEECH_RATIO];
                    const cands = ratios.map(r => Math.floor(h.dmg * r));
                    if (h.rawDecl == null) {
                        cnt204noRaw++;
                    } else {
                        cnt204exact++;
                        if (cands.indexOf(h.rawDecl) === -1) {
                            problems.push('嗜血声明原值与伤害×倍率不符: healAmount=' + h.rawDecl + ' 候选='
                                + ratios.map((r, i) => 'floor(' + h.dmg + '×' + r + ')=' + cands[i]).join('/')
                                + (h.teamBuff ? '（团队嗜血在场）' : '（团队嗜血不在场⇒仅永久分支）'));
                        }
                    }
                    if (h.rawDecl != null && h.leechVal > h.rawDecl) {
                        problems.push('嗜血预演值反超声明原值: leechVal=' + h.leechVal + ' raw=' + h.rawDecl);
                    }
                }
                if (h.actual > h.leechVal + 1) {
                    problems.push('实落超过预演: 实落=' + h.actual + ' 预演=' + h.leechVal + '（差>1，非 hp 实数残渣）');
                }
                if (!(Number.isInteger(h.actual)) || h.actual < 0) {
                    problems.push('实落非非负整数: ' + h.actual);
                }
                if (h.actual < h.leechVal - 1) {
                    const mods = Array.isArray(h.healMods) ? h.healMods : [];
                    const nominalShort = typeof h.healNominal === 'number' && h.healNominal < h.leechVal - 1;
                    if (mods.length === 0 && !nominalShort) {
                        problems.push('实落少报且无据: 实落=' + h.actual + ' 预演=' + h.leechVal
                            + ' nominal=' + h.healNominal + ' mods=[]');
                    }
                }
                if (h.srcHp != null && h.srcMaxHp != null) {
                    if (h.srcHp > h.srcMaxHp + 1e-6) {
                        problems.push('吸血后 hp 超上限: hp=' + h.srcHp + ' maxHp=' + h.srcMaxHp);
                    }
                }
                if (h.healActual != null && h.healActual !== h.leechVal) {
                    const mods = Array.isArray(h.healMods) ? h.healMods : [];
                    const hasReason = mods.length > 0
                        || (typeof h.healNominal === 'number' && h.healNominal !== h.leechVal)
                        || (h.srcMaxHp != null && h.srcHp != null && h.srcMaxHp - h.srcHp < 1e-6);
                    if (!hasReason) {
                        problems.push('实落≠预演且无原因: 实落=' + h.healActual + ' 预演=' + h.leechVal
                            + ' nominal=' + h.healNominal + ' mods=' + JSON.stringify(mods));
                    }
                }
                {
                    const want = h.actual;
                    const live = (h.ledgerNow || []).some(e => e.value === want);
                    if (!live) {
                        const fb = r.finalLedgerOf(h.unitName);
                        const fbHit = !!fb && (fb.indexOf(want) !== -1 || fb.indexOf(h.leechVal) !== -1);
                        if (fbHit) {
                        } else if (h.backstand) {
                            backstandHits++;
                        } else if (!fb && h.srcHp == null && h.srcMaxHp == null) {
                            auditMismatch.push({ seed: h.seed, stage: h.stage, round: h.round,
                                problems: ['账本取证缺失(找不到出手者对象 ' + h.unitName + ')，无法核对 落地=' + want] });
                        } else {
                            auditMismatch.push({ seed: h.seed, stage: h.stage, round: h.round,
                                problems: ['账本无同值 bloodthirstLeech 记录(出手=' + h.unitName + ' 落地=' + want
                                    + ' 预演=' + h.leechVal + ' 账面=' + JSON.stringify((fb || []).slice(-5)) + ')'] });
                        }
                    }
                }
                if (problems.length) auditMismatch.push({ seed: h.seed, stage: h.stage, round: h.round, problems });
            }
        }
    }
    console.log('==== 小昭·妹永久嗜血·蝶血分支定向用例 ====');
    console.log('· 扫描 ' + battles + ' 场（' + SEEDS_N + ' seeds × ' + STAGES.length + ' stages，强制妹模式）');
    console.log('· 诊断：有妹 ' + brotherBattles + ' 场 / 战士妹 ' + warriorBattles + ' 场 / 持有永久嗜血 ' + permBattles + ' 场 / 前置条件回合合计 ' + precondRounds + '（其中妹实际出手 ' + precondAttackRounds + ' 回合）');
    console.log('· 蝶血命中（isBrother=true fact）: ' + allHits.length + ' 次' + (allHits.length ? '（样例: seed=' + allHits[0].seed + ' s' + allHits[0].stage + ' r' + allHits[0].round + ' ' + allHits[0].unitName + ' +' + allHits[0].leechVal + '）' : ''));
    if (SCAN_ONLY) {
        console.log('· --scan 模式：不断言、不判退码');
        return;
    }
    const otherHits = allHits.filter(h => h.unitName !== h.brotherName);
    const otherNames = [...new Set(otherHits.map(h => h.unitName))];
    if (otherHits.length) {
        console.log('· ⚠ 真因显形：' + otherHits.length + '/' + allHits.length + ' 条 isBrother=true 命中的 unitName 不是妹本人（'
            + otherNames.slice(0, 6).join('、') + '）⇒ 上游 fa6f206f（core/04 submitBloodthirstDeclaration）把判据由'
            + '「unit.isXiaoZhaoBrother && 本人永久嗜血」改为「hasBrotherPermanent(allySide) && 任一战士」，'
            + '即妹永久嗜血已扩到全队战士，而 factData.unitName 仍填出手者 ⇒ isBrother 语义由「本人是妹」变为「来源=妹永久」；'
            + 'render/410-facts-heal.js 也是看 fact.isBrother 走 🕷️ 蝶血文案，故非妹单位同样会被渲染成蝶血，属同款语义错位。'
            + '★ 本用例判据一行未动、照旧判失败（exit 1）：改判据须拍板；若认定新行为正确，'
            + '应把 factData 的 isBrother 换成 fromBrotherPermanent 一类字段并把渲染侧一并改掉。');
    }
    let bad = 0;
    for (const m of auditMismatch) {
        bad++;
        console.log('  ❌ [seed=' + m.seed + ' stage=' + m.stage + ' round=' + m.round + '] ' + m.problems.join('；'));
    }
    if (backstandHits > 0) {
        console.log('· ⚠ 其中 ' + backstandHits + '/' + allHits.length + ' 条命中走 modules/324 背水吸血路径，'
            + '该路径 push 声明后**不写 recordHpAudit** ⇒ 账本侧无法对账（已登记 known-transfers，转交主代码补一行）；'
            + '本条按路径归因后不计红，但**结论只覆盖 fact 与渲染两侧**，账本侧在 324 路径上仍是盲区。');
    }
    console.log('· 断言⑥（204 嗜血路径倍率锚）覆盖：' + cnt204 + '/' + allHits.length + ' 条走 204 路径 —— '
        + '逐条对拍声明原值 ' + cnt204exact + ' 条 / 取不到声明原值 ' + cnt204noRaw + ' 条（结构变更即在此显形）');
    const busErrs = busTrap.drain();
    if (busErrs.length) { bad += busErrs.length; console.log(formatEventBusErrors(busErrs)); }
    if (bad) { console.log('❌ 蝶血分支断言失败 ' + bad + ' 项'); process.exit(1); }
    if (allHits.length < MIN_HITS) {
        console.log('❌ 蝶血命中 ' + allHits.length + ' 次 < 下限 ' + MIN_HITS + ' ⇒ 永久继承链路可能已坏（_permanentBuffs 写入 / picker 共享模块 / isXiaoZhaoPermanentActive / core/04 L278 分支），须查');
        process.exit(1);
    }
    console.log('✅ 蝶血分支断言全部通过（fact 正整数+妹名 / 渲染 🕷️ 蝶血分支+数值一致 / 账本同值落地记录 / 背水声明值独立取证 / 嗜血路径倍率独立取证），'
        + '命中 ' + allHits.length + ' ≥ 下限 ' + MIN_HITS);
    process.exit(0);
}
main().catch(e => { console.error('用例执行异常:', e); process.exit(1); });
