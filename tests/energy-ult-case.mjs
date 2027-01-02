#!/usr/bin/env node
export const VER = 'tests/energy-ult-case.mjs V1.0.7';
// V1.0.7 | 2027-01-02 补 K373t 击杀回能回归：击杀非召唤敌方角色凶手 +killGain(10)；毒死/反伤死不记击杀、召唤物不计
// V1.0.6 | 2027-01-02 第十八批：附身姊回能测试读数改读 butterflyHost 效果实例
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { getEffectInstance, addEffectInstance } from '../core/248-effect-instances.js';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const U = (p) => pathToFileURL(join(ROOT, p)).href;
globalThis.window = globalThis;
globalThis.self = globalThis;
globalThis.localStorage = { _d: new Map(), getItem(k) { return this._d.has(k) ? this._d.get(k) : null; }, setItem(k, v) { this._d.set(k, String(v)); }, removeItem(k) { this._d.delete(k); } };
globalThis.fetch = async (url) => {
    let p = decodeURIComponent(typeof url === 'string' ? url : (url.pathname || String(url)));
    if (!/^[A-Za-z]:[\\/]/.test(p)) {
        const m = p.replace(/\\/g, '/').match(/(?:^|\/)(content\/.+)$/);
        p = m ? join(ROOT, m[1]) : join(ROOT, p.replace(/^\/+/, ''));
    }
    const text = readFileSync(p, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text) };
};
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));
const cfgMod = await import(U('core/201-config-5v5.js'));
const { Unit } = await import(U('core/202-unit.js'));
const { setUnitKind, UNIT_KINDS } = await import(U('core/232-unit-kind.js'));
const { SeededRNG } = await import(U('infra/102-core-utils.js'));
const { createRoundStepper } = await import(U('core/210-battle-round.js'));
const { CAMP_TYPES, FACT_TYPES, SIGNAL_TYPES } = await import(U('infra/106-battle-enums.js'));
const { eventBus } = await import(U('infra/101-event-bus.js'));
const { getMissBreakdown } = await import(U('core/203-battle-utils.js'));
const { resolveAttackHit } = await import(U('core/258-attack-hit.js'));
const { setBattleRng } = await import(U('core/239-battle-runtime-context.js'));
const { registerRoundHook } = await import(U('core/208-registry-elite.js'));
const { renderLog } = await import(U('render/406-fact-registry.js'));
await import(U('render/407-facts-attack.js'));   // 注册 SKILL_ANNOUNCE 等 fact 渲染器
await import(U('tests/_lib/install-mechanics.mjs'));
const C = cfgMod.CONFIG;
const game = await cfgMod.loadGameData();
if (cfgMod.loadHexEnhanceData) await cfgMod.loadHexEnhanceData();
const EU = () => game.config.energyUlt;
const ORIG_EU = { max: EU().max, attackGain: EU().attackGain, hitMin: EU().hitMin, hitMax: EU().hitMax };
function roleOf(name, rng) {
    const tags = (game.characters[name] || {}).tags || [];
    const hit = tags.find(t => C.ROLES.includes(t));
    return hit || C.ROLES[rng.nextInt(0, C.ROLES.length - 1)];
}
function buildUnit(spec, camp, idx, rng) {
    const m = spec.m != null ? spec.m : 104;
    const role = spec.role || roleOf(spec.name, rng);
    const u = new Unit(spec.name, m, role, camp);
    if (spec.sister) {
        u.isXiaoZhaoSister = true;
        u.initXiaoZhao();
        u.applyBonus(true);
        u.state._baseMaxHp = u.maxHp; u.state._baseAtk = u.atk; u.state._baseDef = u.def;
    } else if (spec.brother) {
        setUnitKind(u, UNIT_KINDS.XIAO_ZHAO_BROTHER);
        u.initXiaoZhao();
        u.applyBonus(true);
        u.state._baseMaxHp = u.maxHp; u.state._baseAtk = u.atk; u.state._baseDef = u.def;
    } else {
        u.init(rng);
        u.applyBonus();
    }
    if (spec.hp != null) { u.maxHp = spec.hp; u.hp = spec.hp; }
    if (spec.atk != null) u.atk = spec.atk;
    if (spec.def != null) u.def = spec.def;
    u.pos = idx + 1;
    return u;
}
function makeBattle(allySpecs, enemySpecs, rng) {
    const ally = allySpecs.map((s, i) => buildUnit(s, CAMP_TYPES.ALLY, i, rng));
    const enemy = enemySpecs.map((s, i) => buildUnit(s, CAMP_TYPES.ENEMY, i, rng));
    return { ally, enemy };
}
function runBattle(allySpecs, enemySpecs, { seed = 20261226, prepare = () => {}, maxRounds = 4, stopOn = null } = {}) {
    const rng = new SeededRNG(seed);
    const { ally, enemy } = makeBattle(allySpecs, enemySpecs, rng);
    const state = { ally, enemy, round: 1, activeBuffs: [], allAllies: ally.map(u => u.clone()), _rng: rng };
    prepare(state);
    const initA = state.ally.map(u => ({ uid: u.uid, name: u.name, atk: u.atk, def: u.def, maxHp: u.maxHp, hp: u.hp }));
    const facts = [];
    let last = null, winner = null, stopHit = false;
    for (let r = 0; r < maxRounds && !winner && !stopHit; r++) {
        const stepper = createRoundStepper(state, { ui: false });
        let roundLast = null;
        for (const step of stepper) {
            if (step.log) {
                for (const f of step.log) {
                    if (f && f.factType === FACT_TYPES.SKILL_ANNOUNCE && f.data) facts.push({ fact: f, data: f.data, stepRound: state.round });
                }
            }
            if (stopOn && stopOn({ facts, step })) { stopHit = true; roundLast = step; break; }
            if (step.winner) { winner = step.winner; roundLast = step; break; }
            roundLast = step;
        }
        if (!roundLast) break;
        last = roundLast;
        state.ally = roundLast.ally; state.enemy = roundLast.enemy; state.round++;
    }
    const snaps = [...((last && last.ally) || []), ...((last && last.enemy) || [])];
    return {
        facts, last, winner, initA,
        snapOf(uid) { return snaps.find(u => u.uid === uid) || null; },
        initOf(uid) { return initA.find(u => u.uid === uid) || null; }
    };
}
const audit = {
    active: false,
    violations: [],
    counts: { attack: 0, miss: 0, dodge: 0, hit: 0, blocked: 0, nonAttack: 0, nonAttackByReason: {}, sisterSync: 0, clawSrc: 0, clawTarget: 0 },
    notes: [],
    addViolation(type, detail) { if (this.violations.length < 12) this.violations.push(type + '：' + detail); this._vc = (this._vc || 0) + 1; }
};
function energyOf(u) { return (u && u.state && typeof u.state._energy === 'number') ? u.state._energy : 0; }
function installAuditHooks() {
    if (!audit.active) return;
    const pre = new Map();
    const key = (sig, uid) => sig + '|' + uid;
    const preTake = (sig, u) => {
        if (!u) return undefined;
        const b = pre.get(key(sig, u.uid));
        pre.delete(key(sig, u.uid));
        return b;
    };
    const preSave = (sig, u) => { if (u && u.uid != null) pre.set(key(sig, u.uid), energyOf(u)); };
    const unitsIn = (d) => {
        const set = new Set();
        for (const arr of [d && d.allySide, d && d.enemySide, d && d.A, d && d.B]) {
            if (!Array.isArray(arr)) continue;
            for (const u of arr) if (u && u.uid != null) set.add(u);
        }
        return [...set];
    };
    const attachedSistersOf = (d) => !(d && d.unit) ? [] : unitsIn(d).filter(u => u.alive && u.isXiaoZhaoSister && u.state && (((getEffectInstance(u, 'butterflyHost') || {}).hostUid) || null) === d.unit.uid);
    for (const sig of [SIGNAL_TYPES.AFTER_ATTACK, SIGNAL_TYPES.AFTER_MISS, SIGNAL_TYPES.ON_DODGE]) {
        eventBus.on(sig, 32, (d) => {
            if (!d) return;
            preSave(sig, d.unit);
            if (sig === SIGNAL_TYPES.ON_DODGE) preSave(sig + '#dodger', d.target);
            for (const s of attachedSistersOf(d)) preSave(sig + '#sis', s);
        });
        eventBus.on(sig, 34, (d) => {
            if (!d) return;
            const unit = d.unit;
            const b = preTake(sig, unit);
            const tag = sig === SIGNAL_TYPES.AFTER_ATTACK ? 'attack' : (sig === SIGNAL_TYPES.AFTER_MISS ? 'miss' : 'dodge');
            if (unit && unit.alive && b !== undefined) {
                audit.counts[tag]++;
                const delta = energyOf(unit) - b;
                const expected = ORIG_EU.attackGain;
                if (Math.abs(delta - expected) > 1e-9) audit.addViolation(`K373a ${tag} 出手者应 +${expected}`, `${unit.name} 实际 ${delta}`);
            }
            if (sig === SIGNAL_TYPES.ON_DODGE && d.target) {
                const db = preTake(sig + '#dodger', d.target);
                if (db !== undefined && db !== energyOf(d.target)) audit.addViolation('K373e 闪避方本身不回能', `${d.target.name} 变化 ${energyOf(d.target) - db}`);
            }
            for (const s of attachedSistersOf(d)) {
                const sb = preTake(sig + '#sis', s);
                if (sb === undefined) continue;
                audit.counts.sisterSync++;
                const sd = energyOf(s) - sb;
                if (Math.abs(sd - ORIG_EU.attackGain) > 1e-9) audit.addViolation('K373e 附身中姊随宿主出手应同步 +10', `${s.name} 实际 ${sd}`);
            }
        });
    }
    eventBus.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, 32, (d) => {
        if (!d) return;
        preSave(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, d.target);
        if (d.unit && d.target && d.unit.uid !== d.target.uid) preSave(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED + '#src', d.unit);
    });
    eventBus.on(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, 34, (d) => {
        if (!d || !d.target) return;
        const t = d.target;
        const b = preTake(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED, t);
        if (d.unit && d.unit.uid !== t.uid) {
            const sb = preTake(SIGNAL_TYPES.AFTER_DAMAGE_APPLIED + '#src', d.unit);
            if (sb !== undefined && energyOf(d.unit) !== sb) audit.addViolation('K373d 造成普攻伤害方不回能', `${d.unit.name} 变化 ${energyOf(d.unit) - sb}`);
        }
        if (b === undefined || !t.alive || t.hp <= 0) return;
        const delta = energyOf(t) - b;
        if (d.hpLossApplied > 0) {
            audit.counts.hit++;
            if (!(delta >= ORIG_EU.hitMin && delta <= ORIG_EU.hitMax)) audit.addViolation('K373b 普攻掉血受击应 3~6', `${t.name} 实际 +${delta} (hpLoss=${d.hpLossApplied})`);
        } else {
            audit.counts.blocked++;
            if (delta !== 0) audit.addViolation('K373c 被挡成 0 掉血不回能', `${t.name} 实际 +${delta}`);
        }
    });
    eventBus.on(SIGNAL_TYPES.HP_LOSS_APPLIED, 32, (d) => {
        if (!d) return;
        preSave(SIGNAL_TYPES.HP_LOSS_APPLIED, d.target);
        if (d.source && d.target && d.source.uid !== d.target.uid) preSave(SIGNAL_TYPES.HP_LOSS_APPLIED + '#src', d.source);
    });
    eventBus.on(SIGNAL_TYPES.HP_LOSS_APPLIED, 34, (d) => {
        if (!d || !d.target) return;
        const t = d.target, src = d.source;
        const tb = preTake(SIGNAL_TYPES.HP_LOSS_APPLIED, t);
        if (src && t && src.uid !== t.uid) {
            const sb = preTake(SIGNAL_TYPES.HP_LOSS_APPLIED + '#src', src);
            const isBoneClawReason = d.reason === '九阴白骨爪' || d.reason === '白骨爪斩杀';
            const isZhouClaw = isBoneClawReason && src.name === '周芷若';
            if (sb !== undefined && energyOf(src) !== sb) {
                const sd = energyOf(src) - sb;
                if (isZhouClaw) {
                    audit.counts.clawSrc++;
                    if (!(sd >= ORIG_EU.hitMin && sd <= ORIG_EU.hitMax)) audit.addViolation('K373d 白骨爪施法者回能应 3~6', `${src.name} 变化 ${sd}`);
                } else {
                    audit.addViolation('K373d 造成非普攻伤害方不回能', `${src.name} 对 ${t.name}（${d.reason || '未标'}）变化 ${sd}`);
                }
            }
        }
        const qualifies = d.reason !== '攻击伤害' && d.dmg > 0 && t.alive && t.hp > 0 && src && src.uid !== t.uid && src.camp && t.camp && src.camp !== t.camp;
        if (!qualifies || tb === undefined) return;
        audit.counts.nonAttack++;
        const reason = d.reason || '(未标)';
        audit.counts.nonAttackByReason[reason] = (audit.counts.nonAttackByReason[reason] || 0) + 1;
        if ((reason === '九阴白骨爪' || reason === '白骨爪斩杀') && src.name === '周芷若') audit.counts.clawTarget++;
        const delta = energyOf(t) - tb;
        if (!(delta >= ORIG_EU.hitMin && delta <= ORIG_EU.hitMax)) audit.addViolation('K373d 非普攻掉血受击应 3~6', `${t.name} 因「${reason}」实际 +${delta}`);
    });
}
registerRoundHook(installAuditHooks);
{
    EU().max = 1000000;   // 禁放奥义，只观察回能原始差分
    audit.active = true;
    const allyNames = ['张无忌', '韦一笑', '小昭', '杨逍', '冷谦'];
    const enemyNames = ['空智', '空见', '灭绝师太', '周芷若', '宋青书'];
    let crashes = 0;
    for (let g = 0; g < 30; g++) {
        const seed = 20261225 + g;
        const rng = new SeededRNG(seed);
        try {
            const ally = allyNames.map((n, i) => {
                let u;
                if (n === '小昭') {
                    const isSis = (seed % 2 === 0);
                    u = buildUnit(isSis ? { name: '小昭·姊', m: 107, role: '蝴蝶', sister: true } : { name: '小昭·妹', m: 107, role: '蜘蛛', brother: true }, CAMP_TYPES.ALLY, i, rng);
                } else u = buildUnit({ name: n, m: (C.MING_M && C.MING_M[n]) || 100 }, CAMP_TYPES.ALLY, i, rng);
                return u;
            });
            const enemy = enemyNames.map((n, i) => buildUnit({ name: n, m: (C.ENEMY_M && C.ENEMY_M[n]) || 100 }, CAMP_TYPES.ENEMY, i, rng));
            const state = { ally, enemy, round: 1, activeBuffs: [], allAllies: ally.map(u => u.clone()), _rng: rng };
            let winner = null;
            for (let r = 0; r < 40 && !winner; r++) {
                const stepper = createRoundStepper(state, { ui: false });
                let last = null;
                for (const step of stepper) { if (step.winner) { winner = step.winner; last = step; break; } last = step; }
                if (!last) break;
                state.ally = last.ally; state.enemy = last.enemy; state.round++;
            }
        } catch (e) { crashes++; if (crashes <= 2) audit.addViolation('对局异常', `seed=${seed} ${e.message}`); }
    }
    audit.active = false;
    EU().max = ORIG_EU.max;
    EU().attackGain = ORIG_EU.attackGain; EU().hitMin = ORIG_EU.hitMin; EU().hitMax = ORIG_EU.hitMax;
    console.log(`  [审计读数] 30 局：出手 ${audit.counts.attack}（攻击）+ ${audit.counts.miss}（未命中）+ ${audit.counts.dodge}（被闪避）｜普攻掉血受击 ${audit.counts.hit}｜被挡 0 掉血 ${audit.counts.blocked}｜非普攻掉血 ${audit.counts.nonAttack}｜附身姊同步 ${audit.counts.sisterSync}｜违规 ${audit.violations.length ? audit._vc : 0}`);
    check('K373a 回能规则 30 局事件差分审计 0 违规（含出手/未命中/被闪避 +10）',
        audit.violations.length === 0, audit.violations.slice(0, 6).join('；'));
    check('K373b 审计样本覆盖：出手三态、普攻掉血、被挡 0、非普攻掉血、附身姊同步均有真实事件',
        audit.counts.attack > 0 && audit.counts.miss > 0 && audit.counts.dodge > 0
        && audit.counts.hit > 0 && audit.counts.blocked > 0 && audit.counts.nonAttack > 0 && audit.counts.sisterSync > 0,
        JSON.stringify({ a: audit.counts.attack, m: audit.counts.miss, d: audit.counts.dodge, h: audit.counts.hit, b: audit.counts.blocked, n: audit.counts.nonAttack, s: audit.counts.sisterSync }));
    check('K373e 非普攻掉血来源多样（非单一来源，且来源方不回能已查）',
        Object.keys(audit.counts.nonAttackByReason).length >= 2,
        JSON.stringify(audit.counts.nonAttackByReason));
    check('K373r 白骨爪双方回能：施法者与受击方均有真实样本且按受击档 3~6',
        audit.counts.clawSrc > 0 && audit.counts.clawTarget > 0,
        JSON.stringify({ src: audit.counts.clawSrc, target: audit.counts.clawTarget }));
}
const DUMMY = { name: '何太冲', m: 104, hp: 5000, atk: 1, def: 0 };
const findUlt = (res, name) => res.facts.find(x => x.data.energyUlt === true && x.data.skillName === name);
async function testUlt(label, allySpecs, expectSkill, verify) {
    const targetSpec = allySpecs[0];
    const res = runBattle(allySpecs, [DUMMY], {
        seed: 20261226,
        maxRounds: 5,
        prepare: (st) => { const u = st.ally[0]; u.state._energy = 99; },
        stopOn: ({ facts }) => facts.some(x => x.data.energyUlt === true && x.data.skillName === expectSkill)
    });
    const fact = findUlt(res, expectSkill);
    const snap = res.snapOf(res.initA[0].uid);
    const init = res.initA[0];
    const ui = fact ? renderLog(FACT_TYPES.SKILL_ANNOUNCE, fact.data) : null;
    const conds = {
        cast: !!fact,
        flag: !!fact && fact.data.energyUlt === true && fact.data.needsSeparator === true,
        rendered: !!ui && String(ui.text || '').includes('energy-ult-line') && String(ui.text || '').includes(expectSkill),
        energyDrop: !!snap && snap.state._energy < 100
    };
    if (verify) Object.assign(conds, verify(res, fact, snap, init) || {});
    check(`K373 ${label}：${expectSkill} 触发 + 公告标记 + 醒目渲染 + 能量清零`,
        Object.values(conds).every(Boolean),
        Object.entries(conds).filter(([, v]) => !v).map(([k]) => k).join(',') + (fact ? '' : '（未触发）'));
}
await testUlt('张无忌·九阳大成', [{ name: '张无忌', m: 104 }], '奥义·九阳大成', (res, fact, snap) => {
    const hasGroup = (stat) => !!snap && !!(snap._mods && (snap._mods[stat] || []).some(m => m.group === 'energyUltZhang'));
    return {
        growth: hasGroup('atk') && hasGroup('def') && hasGroup('maxHp'),
        note: !!fact && String(fact.data.note || '').includes('九阳')
    };
});
await testUlt('韦一笑·青翼幻影', [{ name: '韦一笑', m: 104 }], '奥义·青翼幻影', (res, fact, snap) => ({
    dodge: !!snap && (((snap.state._effects || []).find(e => e && e.kind === 'energyDodge') || {}).value || 0) >= 0.05 - 1e-9
}));
await testUlt('小昭·姊·蝶附双飞', [{ name: '小昭·姊', m: 104, role: '蝴蝶', sister: true }, { name: '胖远桥', m: 104 }], '奥义·蝶附·双飞', (res, fact) => ({
    note: !!fact && String(fact.data.note || '').includes('额外行动')
}));
await testUlt('小昭·妹·天罗地网', [{ name: '小昭·妹', m: 104, role: '蜘蛛', brother: true }], '奥义·天罗地网', (res, fact) => ({
    note: !!fact && String(fact.data.note || '').includes('蛛袭')
}));
await testUlt('空智·醍醐灌顶', [{ name: '空智', m: 104 }], '奥义·醍醐灌顶', (res, fact, snap) => ({
    wuchi: !!snap && ((((getEffectInstance(snap, 'wuChiBonus') || {}).dodge) || 0) >= 0.01 - 1e-9) && ((((getEffectInstance(snap, 'wuChiBonus') || {}).hit) || 0) >= 1 - 1e-9),
    note: !!fact && String(fact.data.note || '').includes('七项顿悟')
}));
await testUlt('通用·防战固守', [{ name: '空见', m: 104 }], '奥义·固守', (res, fact) => ({
    note: !!fact && String(fact.data.note || '').includes('回复 20% 生命')
}));
await testUlt('通用·战士职业精进', [{ name: '胖远桥', m: 104 }], '奥义·职业精进', (res, fact, snap) => ({
    note: !!fact && String(fact.data.note || '').includes('职业加成'),
    mods: !!snap && !!(snap._mods && ((snap._mods.atk || []).some(m => m.group === 'energyUltRoleBonus') || (snap._mods.def || []).some(m => m.group === 'energyUltRoleBonus') || (snap._mods.maxHp || []).some(m => m.group === 'energyUltRoleBonus')))
}));
await testUlt('通用·飞行凌空', [{ name: '防化弟子', m: 104 }], '奥义·凌空', (res, fact, snap) => ({
    layers: !!snap && ((getEffectInstance(snap, 'energyFlyer') || {}).charges || 0) === 3,
    note: !!fact && String(fact.data.note || '').includes('未命中概率 +30%'),
    miss: (() => { const mb = getMissBreakdown({ role: '战士', state: {} }, [], [], snap); return mb.sources.some(s => s.label === '凌空×3' && s.value === 30); })()
}));
await testUlt('通用·远程追击', [{ name: '拼命弟子', m: 104 }], '奥义·追击', (res, fact) => ({
    note: !!fact && String(fact.data.note || '').includes('再攻击一次')
}));
{
    let holdRes = null, holdSeed = 0;
    for (let s = 0; s < 12 && !holdRes; s++) {
        const seed = 20261226 + s;
        const res = runBattle(
            [{ name: '小昭·姊', m: 104, role: '蝴蝶', sister: true }, { name: '胖远桥', m: 104 }],
            [{ ...DUMMY, atk: 20 }],
            {
                seed,
                maxRounds: 2,
                prepare: (st) => { st.ally[0].state._energy = 99; },
                stopOn: ({ step }) => !!step && (step.ally || []).some(u => u && u.state && u.state._energy >= 100 && u._energyHold === true)
            }
        );
        const snap = res.snapOf(res.initA[0].uid);
        if (snap && snap.state._energy >= 100 && snap._energyHold === true) { holdRes = { res, snap }; holdSeed = seed; }
    }
    check('K373m 小昭·姊满 100 但尚未附身无宿主：保持 100 能量 + _energyHold=true（满能待发）',
        !!holdRes && !!holdRes.snap && holdRes.snap.state._energy >= 100 && holdRes.snap._energyHold === true,
        holdRes ? `energy=${holdRes.snap.state._energy} hold=${holdRes.snap._energyHold}` : '12 个种子均未出现待发快照');
    check('K373m 克隆保留 _energyHold（core/202 clone 显式拷贝，render 才能读到）',
        !!holdRes && !!holdRes.res.last && holdRes.snap._energyHold === true,
        holdRes ? `seed=${holdSeed}` : '无待发快照');
}
{
    const energyFactData = { unitName: '张无忌', unitUid: 1, camp: CAMP_TYPES.ALLY, skillName: '奥义·九阳大成', note: '☀ 战士加成 +1 层', energyUlt: true, needsSeparator: true, separatorForce: true };
    const r1 = renderLog(FACT_TYPES.SKILL_ANNOUNCE, energyFactData);
    check('K373n 奥义公告渲染为醒目行（energy-ult-line + 单位名 + 技能名）',
        !!r1 && String(r1.text || '').includes('energy-ult-line') && String(r1.text || '').includes('张无忌') && String(r1.text || '').includes('奥义·九阳大成')
        && r1.needsSeparator === true && r1.separatorForce === true);
    const r2 = renderLog(FACT_TYPES.SKILL_ANNOUNCE, { unitName: '冷谦', unitUid: 2, camp: CAMP_TYPES.ALLY, skillName: '冷面寒铁', note: '普通播报' });
    check('K373n 普通技能公告不被当奥义渲染（无 energy-ult-line）', !!r2 && !String(r2.text || '').includes('energy-ult-line'));
    const r3 = renderLog(FACT_TYPES.SKILL_ANNOUNCE, { unitName: '张无忌', unitUid: 1, camp: CAMP_TYPES.ALLY, skillName: '奥义·九阳大成', note: '☀ 效果', energyUlt: true, line: false });
    check('K373n line:false 的奥义公告仍不落行（返回 null）', r3 === null);
}
{
    let ok = false, detail = '';
    try {
        const rng = new SeededRNG(20261228);
        const { ally, enemy } = makeBattle(
            [{ name: '空闻', m: 104, hp: 5000, atk: 1, def: 0 }],
            [{ name: '何太冲', m: 104, hp: 5000, atk: 1, def: 0 }], rng);
        const state = { ally, enemy, round: 1, activeBuffs: [], allAllies: ally.map(u => u.clone()), _rng: rng };
        const stepper = createRoundStepper(state, { ui: false });
        stepper.next();
        const a = state.ally[0], b = state.enemy[0];
        a.state._energy = 0; b.state._energy = 0;
        eventBus.emit(SIGNAL_TYPES.HP_LOSS_APPLIED, { target: a, dmg: 10, source: null, reason: '业火焚身' });
        eventBus.emit(SIGNAL_TYPES.HP_LOSS_APPLIED, { target: b, dmg: 10, source: b, reason: '业火焚身' });
        const ea = energyOf(a), eb = energyOf(b);
        ok = ea >= 3 && ea <= 6 && eb >= 3 && eb <= 6;
        detail = `ally=${ea} enemy=${eb}`;
    } catch (e) { detail = e.message; }
    check('K373q 空闻业火：己方与敌方中招掉血都按受击回 3~6 能量', ok, detail);
}
{
    EU().max = ORIG_EU.max; EU().attackGain = ORIG_EU.attackGain; EU().hitMin = ORIG_EU.hitMin; EU().hitMax = ORIG_EU.hitMax;
    let ok = false, detail = '';
    try {
        const rng = new SeededRNG(20270102);
        const { ally, enemy } = makeBattle([{ name: '张无忌', m: 104 }], [{ name: '何太冲', m: 104 }, { name: '宋青书', m: 104 }], rng);
        const state = { ally, enemy, round: 1, activeBuffs: [], allAllies: ally.map(u => u.clone()), _rng: rng };
        const stepper = createRoundStepper(state, { ui: false });
        stepper.next();
        const a = state.ally[0];
        const em = (t) => eventBus.emit(SIGNAL_TYPES.ON_UNIT_DEATH, { deadUnits: [t], allySide: state.ally, enemySide: state.enemy, log: [] });
        const prep = (t, credit) => { addEffectInstance(t, 'deathKiller', { owner: t.name, label: '致命一击归因', killerUid: a.uid, rounds: 0 }); t.state._killCredit = credit; t.alive = false; };
        a.state._energy = 0;
        prep(state.enemy[0], true); em(state.enemy[0]);
        const killGain = energyOf(a);
        a.state._energy = 0;
        prep(state.enemy[1], false); em(state.enemy[1]);                           // 毒死/反伤死不记击杀
        const poisonGain = energyOf(a);
        a.state._energy = 0;
        state.enemy[1].state._killCredit = true; state.enemy[1].isSummon = true;   // 召唤物不计
        em(state.enemy[1]);
        const summonGain = energyOf(a);
        ok = killGain === 10 && poisonGain === 0 && summonGain === 0;
        detail = `击杀+${killGain} 毒死+${poisonGain} 召唤物+${summonGain}`;
    } catch (e) { detail = e.stack || e.message; }
    check('K373t 击杀回能：击杀非召唤敌方角色凶手 +10（killGain）；毒死/反伤死不记击杀、召唤物不计', ok, detail);
}
{
    EU().max = ORIG_EU.max; EU().attackGain = 0; EU().hitMin = 0; EU().hitMax = 0;
    let ok = false, detail = '';
    try {
        const res = runBattle([{ name: '张无忌', m: 104 }], [DUMMY], { seed: 20261226, maxRounds: 2 });
        const u = res.snapOf(res.initA[0].uid);
        const e = res.snapOf(DUMMY ? undefined : undefined);
        const allEnergy0 = [...((res.last && res.last.ally) || []), ...((res.last && res.last.enemy) || [])].every(x => !x || !x.state || (x.state._energy || 0) === 0);
        const noUlt = !res.facts.some(x => x.data.energyUlt === true);
        ok = allEnergy0 && noUlt;
        detail = `energy0=${allEnergy0} noUlt=${noUlt}`;
    } catch (e) { detail = e.message; }
    EU().attackGain = ORIG_EU.attackGain; EU().hitMin = ORIG_EU.hitMin; EU().hitMax = ORIG_EU.hitMax;
    check('K373o attackGain/hitMin/hitMax 全 0：对局正常跑完、全体能量恒 0、无奥义', ok, detail);
}
{
    // K373s 凌空 3 层：伪 RNG 固定掷 20（地面基础未命中 6 + 凌空 30 = 36），每次都应判定未命中并扣 1 层
    let ok = true, detail = '';
    try {
        const rng = new SeededRNG(20261229);
        const { ally, enemy } = makeBattle(
            [{ name: '张无忌', m: 104, role: '飞行', hp: 5000, atk: 10, def: 0 }, DUMMY, DUMMY, DUMMY, DUMMY],
            [{ name: '何太冲', m: 104, role: '战士', hp: 5000, atk: 10, def: 0 }, DUMMY, DUMMY, DUMMY, DUMMY], rng);
        const target = ally[0], attacker = enemy[0];
        addEffectInstance(target, 'energyFlyer', { owner: target.name, label: '飞行·凌空', rounds: 0, charges: 3 });
        const state = { ally, enemy, round: 1, activeBuffs: [], allAllies: ally.map(u => u.clone()), _rng: rng };
        const rig = new SeededRNG(20261229);
        rig.nextInt = () => 20;
        setBattleRng(rig);
        const trace = [];
        for (let i = 0; i < 3; i++) {
            const before = (getEffectInstance(target, 'energyFlyer') || {}).charges || 0;
            const res = resolveAttackHit(attacker, target, {}, { dodgeBonus: 0 }, eventBus, { A: ally, B: enemy, log: [], state });
            const afterC = (getEffectInstance(target, 'energyFlyer') || {}).charges || 0;
            trace.push(`${before}->${afterC}:${res && res.skipped ? 'miss' : 'hit'}`);
            if (!res || res.skipped !== true || afterC !== before - 1) ok = false;
        }
        if (((getEffectInstance(target, 'energyFlyer') || {}).charges || 0) !== 0) ok = false;
        detail = trace.join(' ');
    } catch (e) { ok = false; detail = e && e.stack ? e.stack.split('\n')[0] : String(e); }
    check('K373s 凌空 3 层每层都吃 +30% 未命中且判定后再扣层', ok, detail);
}
{
    const s373 = readFileSync(join(ROOT, 'modules/373-energy-ult.js'), 'utf8');
    const s403 = readFileSync(join(ROOT, 'render/403-grid-render.js'), 'utf8');
    const s407 = readFileSync(join(ROOT, 'render/407-facts-attack.js'), 'utf8');
    const sHtml = readFileSync(join(ROOT, 'index.html'), 'utf8');
    const s202 = readFileSync(join(ROOT, 'core/202-unit.js'), 'utf8');
    const s8019 = readFileSync(join(ROOT, 'tools/8019-cli-bench.mjs'), 'utf8');
    check('K373p 373 含满能待发写入 + 奥义公告标记 + hitMin/hitMax 0 早退',
        s373.includes('_energyHold') && s373.includes('energyUlt: true') && s373.includes('if (!(hi > 0)) return;'));
    check('K373p 403 读 _energyHold 且区分 energy-ready / energy-hold 并带 title 提示',
        s403.includes('_energyHold') && s403.includes('energy-hold') && s403.includes('title="${energyTip}"'));
    check('K373p 407 含 energyUlt 醒目行渲染；index.html 含待发静态金边与奥义行 CSS',
        s407.includes('energy-ult-line') && s407.includes('if (fact.energyUlt)')
        && sHtml.includes('.energy-bar-wrap.energy-hold') && sHtml.includes('.energy-ult-line'));
    check('K373p core/202 clone 保留 _energyHold；8019 支持 --no-energy 并透传子进程',
        s202.includes('if (typeof this._energyHold === \'boolean\') c._energyHold = this._energyHold;')
        && s8019.includes('--no-energy') && s8019.includes('MF818_NO_ENERGY') && s8019.includes('eu.attackGain = 0') && s8019.includes('eu.hitMin = 1') && s8019.includes('eu.hitMax = 1'));
    check('K373p 凌空走未命中（246/258 传 target）、不再挂闪避规则；业火双方掉血回能',
        readFileSync(join(ROOT, 'core/246-battle-relations.js'), 'utf8').includes('getMissBreakdown(unit, mySide, oppSide, target = null)')
        && readFileSync(join(ROOT, 'core/258-attack-hit.js'), 'utf8').includes('getMissBreakdown(unit, missAllySide, missEnemySide, target)')
        && !s373.includes("if ((getEffectInstance(unit, 'energyFlyer') || {}).charges > 0) bonus +=")
        && s373.includes('if (data.reason === \'业火焚身\') {')
        && s373.includes('addHitEnergy(t, { log: null, A: _teams.A, B: _teams.B });'));
}
console.log('==== 能量机制回归自证 ====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 能量机制回归自证 ' + oks.length + '/' + total + '，不成立 ' + fails.length + ' 条');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 能量机制回归自证 ' + oks.length + '/' + total + ' 全绿');
}
