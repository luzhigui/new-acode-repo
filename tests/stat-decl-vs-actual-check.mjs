export const VER = 'tests/stat-decl-vs-actual-check.mjs V3.18.2';
function nestedFacts(f) {
    const d = f && f.data;
    if (!d) return [];
    const out = [];
    if (d.phantomFact) out.push(d.phantomFact);
    if (Array.isArray(d.entries)) for (const e of d.entries) out.push(e);
    return out;
}
import { fileURLToPath } from 'node:url';
globalThis.fetch = async (url) => {
    const path = fileURLToPath(new URL(url));
    const fs = await import('node:fs');
    const text = fs.readFileSync(path, 'utf8');
    return { ok: true, json: async () => JSON.parse(text) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
const SEEDS = [1, 18, 37, 42, 50, 67, 999, 12345, 777, 88888, 17, 77, 103, 128, 142, 154, 43, 39, 15, 23, 31, 34];
const STAGES = [1, 2, 3, 4, 5, 6]; // 第 74 轮加 5：stage 5 含鹿杖客/玄冥中毒（XUAN_MING_DOT 契约专属形态）；第 77 轮加 6：stage 6 含成昆·幻影伪装（PHANTOM_DISGUISE_HEAL 契约专属形态）
import { normalizeForces, resetForces } from './_lib/forced-case-normalize.mjs';
const FORCED_CASES = [
    { seed: 21, stage: 1, force: 'sister' },
    { seed: 21, stage: 2, force: 'sister' },
    { seed: 21, stage: 3, force: 'sister' },
    { seed: 21, stage: 4, force: 'sister' },
    { seed: 17, stage: 2, forces: { forceXieXun: true } },
    { seed: 42, stage: 1, forces: { forceXieXun: true } },
    { seed: 17, stage: 1, force: 'brother' },
    { seed: 17, stage: 4, force: 'brother' }
];
const SAME_STEP_GROUPS = new Set(['fortify', 'baguaArray', 'rageOnHit', 'lionInspire', 'kuLian',
    'rangedGrowth', 'zhangSwitch', 'spiderMastery']);
const LOOSE_IDS = new Set(['RIGHTEOUS_FACE']);
const SELF_CHECK_GROUPS = new Set([
    'absorbed', 'absorbGain', 'lastStandWarrior', 'duanChuiGrow', 'duanChuiHalve'
]);
const AUDIT_ONLY_GROUPS = new Map([
    ['death', '死亡结算 hp 归零（core/214 finalizeDeaths 审计），无机制声明源'],
    ['panelRebase', '面板换底 hp 差（core/214 recordHpAudit），无机制声明源']
]);
let FACT_TYPES = null;
const CONTRACTS = [
    {
        id: 'BREAK_DEF',
        label: '破防',
        group: 'breakDef',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e) return;
                if (e.type === 'detail' && typeof e.text === 'string' && e.text.indexOf('破防：') !== -1) {
                    const tm = e.text.match(/破防：(.+?) 防御 -(\d+)/);
                    if (tm) out.push({ unit: tm[1], stat: 'def', amount: Number(tm[2]) });
                }
                if (!e.data) return;
                if (e.factType && e.factType !== FACT_TYPES.BREAK_DEF) return;
                if (typeof e.data.reduce === 'number' && e.data.targetName) {
                    out.push({ unit: e.data.targetName, stat: 'def', amount: e.data.reduce });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'CARRY_APPLY',
        label: 'carry',
        group: 'carry',
        dir: +1,
        expectSingle: true,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                if (typeof d.unitName === 'string' && typeof d.atk === 'number'
                    && typeof d.def === 'number' && typeof d.hp === 'number') {
                    out.push({ unit: d.unitName, stat: 'atk', amount: d.atk });
                    out.push({ unit: d.unitName, stat: 'def', amount: d.def });
                    out.push({ unit: d.unitName, stat: 'maxHp', amount: d.hp });
                }
            }
            return out;
        }
    },
    {
        id: 'BUTTERFLY',
        label: '蝶变附身',
        group: 'butterfly',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                if (typeof d.hostName === 'string' && typeof d.atkTransfer === 'number'
                    && typeof d.defTransfer === 'number' && typeof d.hpTransfer === 'number') {
                    out.push({ unit: d.hostName, stat: 'atk', amount: d.atkTransfer });
                    out.push({ unit: d.hostName, stat: 'def', amount: d.defTransfer });
                    out.push({ unit: d.hostName, stat: 'maxHp', amount: d.hpTransfer });
                }
            }
            return out;
        }
    },
    {
        id: 'ENDLESS_BREATH',
        label: '生生不息',
        group: 'endlessBreath',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                if (typeof d.unitName === 'string' && typeof d.atkGain === 'number'
                    && typeof d.defGain === 'number' && typeof d.heal === 'number') {
                    if (d.atkGain > 0) out.push({ unit: d.unitName, stat: 'atk', amount: d.atkGain });
                    if (d.defGain > 0) out.push({ unit: d.unitName, stat: 'def', amount: d.defGain });
                }
            }
            return out;
        }
    },
    {
        id: 'ENDLESS_BREATH_COST',
        label: '生生不息·付费消耗',
        group: 'endlessBreathCost',
        dir: -1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.ENDLESS_BREATH) continue;
                const d = f.data;
                if (typeof d.unitName === 'string' && typeof d.cost === 'number' && d.cost > 0) {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'atk', amount: d.cost });
                }
            }
            return out;
        }
    },
    {
        id: 'XING_FEN_COST',
        label: '性奋代价',
        group: 'xingFenCost',
        dir: -1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                if (typeof d.unitName === 'string' && typeof d.penalty === 'number'
                    && typeof d.newMaxHp === 'number' && typeof d.oldMaxHp === 'number') {
                    out.push({ unit: d.unitName, stat: 'maxHp', amount: d.penalty });
                }
            }
            return out;
        }
    },
    {
        id: 'METEOR_GROWTH',
        label: '流星溅射成长',
        group: 'meteorSplashGrowth',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                if (typeof d.unitName === 'string' && typeof d.growth === 'number'
                    && typeof d.newAtk !== 'number' && !d.splashDmg && !d.penalty) {
                    out.push({ unit: d.unitName, stat: 'atk', amount: d.growth });
                }
            }
            return out;
        }
    },
    {
        id: 'FORTIFY',
        label: '坚盾',
        group: 'fortify',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (e && e.data && typeof e.data.unitName === 'string'
                    && typeof e.data.increment === 'number' && typeof e.data.cap === 'number'
                    && typeof e.data.current === 'number' && e.data.increment > 0) {
                    out.push({ unit: e.data.unitName, stat: 'def', amount: e.data.increment });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'BAGUA_ATK',
        label: '八卦阵·削攻',
        group: 'baguaArray',
        dir: -1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.BAGUA_ARRAY) continue;
                const d = f.data;
                if (typeof d.unitName === 'string' && typeof d.atkDelta === 'number'
                    && typeof d.defDelta === 'number' && d.atkDelta < 0) {
                    out.push({ unit: d.unitName, stat: 'atk', amount: Math.abs(d.atkDelta) });
                }
            }
            return out;
        }
    },
    {
        id: 'BAGUA_DEF',
        label: '八卦阵·加防',
        group: 'baguaArray',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.BAGUA_ARRAY) continue;
                const d = f.data;
                if (typeof d.unitName === 'string' && typeof d.atkDelta === 'number'
                    && typeof d.defDelta === 'number' && d.defDelta > 0) {
                    out.push({ unit: d.unitName, stat: 'def', amount: d.defDelta });
                }
            }
            return out;
        }
    },
    {
        id: 'RAGE_ON_HIT',
        label: '莽撞',
        group: 'rageOnHit',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                if (typeof d.unitName === 'string' && typeof d.atkDelta === 'number'
                    && d.atkDelta > 0 && typeof d.defDelta !== 'number' && !Array.isArray(d.targets)) {
                    out.push({ unit: d.unitName, stat: 'atk', amount: d.atkDelta });
                }
            }
            return out;
        }
    },
    {
        id: 'LION_INSPIRE',
        label: '雄狮振奋',
        group: 'lionInspire',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                if (!Array.isArray(d.targets)) continue;
                for (const t of d.targets) {
                    if (t && typeof t.unitName === 'string' && typeof t.atkDelta === 'number'
                        && typeof t.defDelta !== 'number' && typeof t.maxHpDelta !== 'number') {
                        out.push({ unit: t.unitName, stat: 'atk', amount: t.atkDelta });
                    }
                }
            }
            return out;
        }
    },
    {
        id: 'KU_LIAN',
        label: '苦练',
        group: 'kuLian',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                if (!Array.isArray(d.targets)) continue;
                for (const t of d.targets) {
                    if (t && typeof t.unitName === 'string' && typeof t.atkDelta === 'number'
                        && typeof t.defDelta === 'number' && typeof t.maxHpDelta === 'number') {
                        out.push({ unit: t.unitName, stat: 'atk', amount: t.atkDelta });
                        out.push({ unit: t.unitName, stat: 'def', amount: t.defDelta });
                        out.push({ unit: t.unitName, stat: 'maxHp', amount: t.maxHpDelta });
                    }
                }
            }
            return out;
        }
    },
    {
        id: 'RANGED_GROWTH',
        label: '远程成长',
        group: 'rangedGrowth',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (e && e.data && typeof e.data.unitName === 'string' && typeof e.data.growth === 'number'
                    && typeof e.data.newAtk === 'number') {
                    out.push({ unit: e.data.unitName, stat: 'atk', amount: e.data.growth });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'ZHANG_SWITCH',
        label: '近战切换',
        group: 'zhangSwitch',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                if (d.zhang && typeof d.zhang.name === 'string'
                    && typeof d.atkGain === 'number' && typeof d.defGain === 'number'
                    && typeof d.maxHpGain === 'number') {
                    out.push({ unit: d.zhang.name, stat: 'atk', amount: d.atkGain });
                    out.push({ unit: d.zhang.name, stat: 'def', amount: d.defGain });
                    out.push({ unit: d.zhang.name, stat: 'maxHp', amount: d.maxHpGain });
                }
            }
            return out;
        }
    },
    {
        id: 'SPIDER_MASTERY',
        label: '精通',
        group: 'spiderMastery',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data) continue;
                const d = f.data;
                const mg = d.masteryGain;
                if (typeof d.unitName === 'string' && mg && typeof mg.atk === 'number'
                    && typeof mg.def === 'number' && typeof mg.hp === 'number') {
                    out.push({ unit: d.unitName, stat: 'atk', amount: mg.atk });
                    out.push({ unit: d.unitName, stat: 'def', amount: mg.def });
                    out.push({ unit: d.unitName, stat: 'maxHp', amount: mg.hp });
                }
            }
            return out;
        }
    },
    {
        id: 'LION_GROW',
        label: '幼狮成长',
        group: 'lionGrow',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.LION_GROW) continue;
                const d = f.data;
                if (d.unitUid && typeof d.unitName === 'string'
                    && typeof d.atkDelta === 'number' && typeof d.defDelta === 'number'
                    && typeof d.maxHpDelta === 'number') {
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'atk', amount: d.atkDelta });
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'def', amount: d.defDelta });
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'maxHp', amount: d.maxHpDelta });
                }
            }
            return out;
        }
    },
    {
        id: 'SPIDER_TRANSFORM',
        label: '蛛变',
        group: 'spiderTransform',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.SPIDER_TRANSFORM) continue;
                const d = f.data;
                if (d.unitUid && typeof d.unitName === 'string'
                    && typeof d.atkDelta === 'number' && typeof d.defDelta === 'number'
                    && typeof d.maxHpDelta === 'number') {
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'atk', amount: d.atkDelta });
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'def', amount: d.defDelta });
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'maxHp', amount: d.maxHpDelta });
                }
            }
            return out;
        }
    },
    {
        id: 'LEECH_MAXHP',
        label: '吸血上限提升',
        group: 'leechMaxHp',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.WEI_LEECH) return;
                const d = e.data;
                if (typeof d.unitName === 'string' && typeof d.maxHpDelta === 'number' && d.maxHpDelta > 0) {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'maxHp', amount: d.maxHpDelta });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'WEI_HEAL',
        label: '韦一笑吸血',
        group: 'weiLeech',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.DODGE) continue;
                const d = f.data;
                const wh = d.weiHeal;
                if (wh && typeof wh.maxHpDelta === 'number' && wh.maxHpDelta > 0
                    && d.dodger && typeof d.dodger.name === 'string') {
                    out.push({ unit: d.dodger.name, uid: d.dodger.uid || null, stat: 'maxHp', amount: wh.maxHpDelta });
                }
            }
            return out;
        }
    },
    {
        id: 'WEI_DODGE_HEAL',
        label: '韦一笑闪避吸血回血',
        group: 'weiDodgeHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.WEI_DODGE_LEECH) return;
                const d = e.data;
                if (typeof d.unitName === 'string' && typeof d.maxHpDelta === 'number' && d.maxHpDelta > 0) {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'hp', amount: d.maxHpDelta });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'HORSE_REBOUND',
        label: '马形阵反弹伤害',
        group: 'horseRebound',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.HORSE_REBOUND) return;
                const d = e.data;
                if (typeof d.unitName === 'string' && typeof d.rebound === 'number' && d.rebound > 0) {
                    out.push({ unit: d.unitName, uid: d.attackerUid || null, stat: 'hp', amount: d.rebound });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'FORTIFY_REBOUND',
        label: '张无忌反击伤害',
        group: 'fortifyRebound',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.FORTIFY_REBOUND) return;
                const d = e.data;
                if (typeof d.unitName === 'string' && typeof d.reboundDmg === 'number' && d.reboundDmg > 0) {
                    out.push({ unit: d.unitName, uid: d.attackerUid || null, stat: 'hp', amount: d.reboundDmg });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'DISCIPLE_REBOUND',
        label: '反伤弟子反弹伤害',
        group: 'discipleRebound',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.DISCIPLE_REBOUND) return;
                const d = e.data;
                if (typeof d.unitName === 'string' && typeof d.rebound === 'number' && d.rebound > 0) {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'hp', amount: d.rebound });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'SPIDER_STRIKE',
        label: '小昭蛛袭伤害',
        group: 'spiderStrike',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.SPIDER_STRIKE) return;
                const d = e.data;
                if (typeof d.targetName === 'string' && typeof d.totalDmg === 'number' && d.totalDmg > 0) {
                    out.push({ unit: d.targetName, uid: d.targetUid || null, stat: 'hp', amount: d.totalDmg });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'METEOR_SHOWER_SPLASH',
        label: '流星赶月溅射',
        group: 'meteorSplash',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.METEOR_SHOWER_SPLASH) return;
                const d = e.data;
                if (typeof d.splashDmg === 'number' && d.splashDmg > 0 && Array.isArray(d.targets)) {
                    for (const t of d.targets) {
                        if (t && t.uid != null) out.push({ unit: t.name || null, uid: t.uid, stat: 'hp', amount: d.splashDmg });
                    }
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'WIND_ASSAULT_SPLASH',
        label: '乘风突袭溅射',
        group: 'windSplash',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.WIND_ASSAULT_SPLASH) return;
                const d = e.data;
                if (typeof d.splashDmg === 'number' && d.splashDmg > 0 && Array.isArray(d.targets)) {
                    for (const t of d.targets) {
                        if (t && t.uid != null) out.push({ unit: t.name || null, uid: t.uid, stat: 'hp', amount: d.splashDmg });
                    }
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'QIAN_KUN_ATK',
        label: '乾坤衍生加攻',
        group: 'qianKunDerived',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.QIAN_KUN_DERIVED) return;
                const d = e.data;
                if (typeof d.atkGain === 'number' && d.atkGain > 0 && d.atkTargetUid != null) {
                    out.push({ unit: d.atkTargetName || null, uid: d.atkTargetUid, stat: 'atk', amount: d.atkGain });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'QIAN_KUN_HEAL',
        label: '乾坤衍生治疗',
        group: 'qianKunHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.QIAN_KUN_DERIVED) return;
                const d = e.data;
                if (typeof d.heal === 'number' && d.heal > 0 && d.healTargetUid != null) {
                    out.push({ unit: d.healTargetName || null, uid: d.healTargetUid, stat: 'hp', amount: d.heal });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'HE_TAICHONG_RED',
        label: '何太冲红血·职业加成',
        group: 'heTaichongRed',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (f) => {
                if (!f || !f.data || f.factType !== FACT_TYPES.SKILL_ANNOUNCE) return;
                const d = f.data;
                if (d.skillName !== '两仪互换' && d.skillName !== '红血') return;
                if (!Array.isArray(d.grants)) return;
                for (const g of d.grants) {
                    if (!g || g.uid == null) continue;
                    if (typeof g.atk === 'number' && g.atk !== 0) out.push({ unit: null, uid: g.uid, stat: 'atk', amount: g.atk });
                    if (typeof g.def === 'number' && g.def !== 0) out.push({ unit: null, uid: g.uid, stat: 'def', amount: g.def });
                    if (typeof g.maxHp === 'number' && g.maxHp !== 0) out.push({ unit: null, uid: g.uid, stat: 'maxHp', amount: g.maxHp });
                }
            };
            for (const f of stepLog || []) {
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (f && Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'CLAW_HIT',
        label: '九阴白骨爪爪击',
        group: 'clawHit',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.CLAW_HIT) return;
                const d = e.data;
                if (typeof d.targetName === 'string' && typeof d.dmg === 'number' && d.dmg > 0) {
                    out.push({ unit: d.targetName, uid: d.targetUid || null, stat: 'hp', amount: d.dmg });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'KUAI_LE_HEAL',
        label: '快乐回血',
        group: 'kuaiLeHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.KUAI_LE_HEAL) return;
                const d = e.data;
                if (typeof d.unitName === 'string' && typeof d.heal === 'number' && d.heal > 0) {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'hp', amount: d.heal });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'CLAW_HEAL',
        label: '爪击回血',
        group: 'clawHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.CLAW_HEAL) return;
                const d = e.data;
                if (typeof d.totalHeal === 'number' && d.totalHeal > 0 && d.unitUid != null) {
                    out.push({ unit: null, uid: d.unitUid, stat: 'hp', amount: d.totalHeal });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'STAT_CHANGE',
        label: '属性裁定',
        group: 'statChange',
        dir: +1,
        allowNeg: true,  // def 降防时声明为负，须放开严格闸门负值（见比对主循环 declaredNonZero）
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.STAT_CHANGE_APPLY) continue;
                const d = f.data;
                if (d.group === 'lastStandWarrior') continue;
                if (typeof d.field === 'string' && typeof d.delta === 'number') {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: d.field, amount: d.delta });
                }
            }
            return out;
        }
    },
    {
        id: 'RIGHTEOUS_FACE',
        label: '正义国字脸·叠防',
        group: 'righteousFace',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.SKILL_ANNOUNCE) continue;
                const d = f.data;
                if (d.skillName !== '正义国字脸') continue;
                if (typeof d.pangDefGain === 'number' && d.pangDefGain > 0) {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'def', amount: d.pangDefGain });
                }
            }
            return out;
        }
    },
    {
        id: 'AURA',
        label: '空列/残血光环',
        group: 'aura',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.AURA_APPLY) continue;
                const d = f.data;
                if (typeof d.unitName !== 'string') continue;
                for (const key of ['emptyCol', 'bloodAura']) {
                    const v = d[key];
                    if (typeof v === 'number' && v > 0) {
                        out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'atk', amount: v });
                    }
                }
            }
            return out;
        }
    },
    {
        id: 'HOLY_FLAME',
        label: '圣火令',
        group: 'holyFlame',
        dir: +1,
        mul: true,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.HOLY_FLAME_APPLY) continue;
                const d = f.data;
                if (typeof d.unitName !== 'string') continue;
                const field = d.field === 'def' ? 'def' : (d.field === 'atk' ? 'atk' : null);
                if (field && typeof d.ratio === 'number' && d.ratio > 0) {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: field, amount: d.ratio });
                }
            }
            return out;
        }
    },
    {
        id: 'SOUL_DRAIN',
        label: '摄魂',
        group: 'soulDrain',
        dir: +1,
        mul: true,
        allowNeg: true,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.SOUL_DRAIN_APPLY) continue;
                const d = f.data;
                if (typeof d.unitName !== 'string') continue;
                const field = d.field === 'def' ? 'def' : (d.field === 'atk' ? 'atk' : null);
                if (field && typeof d.ratio === 'number') {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: field, amount: d.ratio });
                }
            }
            return out;
        }
    },
    {
        id: 'UNITY',
        label: '众志成城',
        group: 'unity',
        dir: +1,
        mul: true,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.UNITY_APPLY) continue;
                const d = f.data;
                if (typeof d.unitName !== 'string') continue;
                const field = d.field === 'def' ? 'def' : (d.field === 'atk' ? 'atk' : null);
                if (field && typeof d.ratio === 'number' && d.ratio > 0) {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: field, amount: d.ratio });
                }
            }
            return out;
        }
    },
    {
        id: 'LAST_STAND',
        label: '背水一战',
        group: 'lastStand',
        dir: +1,
        mul: true,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.LAST_STAND_APPLY) continue;
                const d = f.data;
                if (typeof d.unitName !== 'string') continue;
                if (d.field === 'atk' && typeof d.ratio === 'number' && d.ratio > 0) {
                    out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'atk', amount: d.ratio });
                }
            }
            return out;
        }
    },
    {
        id: 'TW_DASH',
        label: '唐文亮冲刺转战士',
        group: 'twDash',
        dir: +1,
        extract(stepLog) {
            const out = [];
            for (const f of stepLog || []) {
                if (!f || !f.data || f.factType !== FACT_TYPES.TW_DASH_APPLY) continue;
                const d = f.data;
                if (typeof d.unitName !== 'string') continue;
                if (typeof d.atk === 'number' && d.atk > 0) out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'atk', amount: d.atk });
                if (typeof d.def === 'number' && d.def > 0) out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'def', amount: d.def });
                if (typeof d.maxHp === 'number' && d.maxHp > 0) out.push({ unit: d.unitName, uid: d.unitUid || null, stat: 'maxHp', amount: d.maxHp });
            }
            return out;
        }
    },
    {
        id: 'XUAN_MING_DOT',
        label: '玄冥中毒DoT',
        group: 'xuanMingDot',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data) return;
                if (e.factType && e.factType !== FACT_TYPES.XUAN_MING_DOT) return;
                const d = e.data;
                if (typeof d.dot === 'number' && d.uidD != null && typeof d.unitName === 'string') {
                    out.push({ unit: d.unitName, uid: d.uidD, stat: 'hp', amount: d.dot });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'NINE_YANG_HEAL',
        label: '九阳神功治疗',
        group: 'nineYangHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (f) => {
                if (!f || !f.data || f.factType !== FACT_TYPES.HEAL) return;
                const d = f.data;
                if (d.label !== '九阳神功回复') return;
                if (typeof d.heal !== 'number' || d.heal <= 0) return;
                if (d.unitUid == null) return;
                out.push({ unit: d.unitName || null, uid: d.unitUid, stat: 'hp', amount: d.heal });
            };
            for (const f of stepLog || []) {
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (f && Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'HLS_JIUYANG_HEAL',
        label: '寒离飒九阳神拳治疗',
        group: 'hlsJiuYangHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (f) => {
                if (!f || !f.data || f.factType !== FACT_TYPES.HEAL) return;
                const d = f.data;
                if (d.label !== '左拳·九阳回复') return;
                if (typeof d.heal !== 'number' || d.heal <= 0) return;
                if (d.unitUid == null) return;
                out.push({ unit: d.unitName || null, uid: d.unitUid, stat: 'hp', amount: d.heal });
            };
            for (const f of stepLog || []) {
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (f && Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'HLS_HANDU_DOT',
        label: '寒离飒寒毒DoT',
        group: 'hlsHanDuDot',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (f) => {
                if (!f || !f.data || f.factType !== FACT_TYPES.SKILL_ANNOUNCE) return;
                const d = f.data;
                if (d.skillName !== '寒毒') return;
                if (typeof d.dot === 'number' && d.dot > 0 && d.unitUid != null && typeof d.unitName === 'string') {
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'hp', amount: d.dot });
                }
            };
            for (const f of stepLog || []) {
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (f && Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'HLS_VAMP',
        label: '蓄意轰拳吸血',
        group: 'hlsVamp',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (f) => {
                if (!f || !f.data || f.factType !== FACT_TYPES.SKILL_ANNOUNCE) return;
                const d = f.data;
                const b = d.hlsBurst;
                if (!b || typeof b.vamp !== 'number' || b.vamp <= 0) return;
                if (b.apexUid == null) return;
                out.push({ unit: d.unitName || null, uid: b.apexUid, stat: 'hp', amount: b.vamp });
            };
            for (const f of stepLog || []) {
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (f && Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'HLS_BURST_DMG',
        label: '蓄意轰拳真伤',
        group: 'hlsBurstDmg',
        dir: -1,
        extract(stepLog) {
            const out = [];
            const scan = (f) => {
                if (!f || !f.data || f.factType !== FACT_TYPES.SKILL_ANNOUNCE) return;
                const d = f.data;
                const b = d.hlsBurst;
                if (!b || !Array.isArray(b.hits)) return;
                for (const h of b.hits) {
                    if (h && typeof h.dmg === 'number' && h.dmg > 0 && h.uid != null) {
                        out.push({ unit: null, uid: h.uid, stat: 'hp', amount: h.dmg });
                    }
                }
            };
            for (const f of stepLog || []) {
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (f && Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'PHANTOM_DISGUISE_HEAL',
        label: '成昆幻影伪装治疗',
        group: 'phantomDisguiseHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data) return;
                if (e.factType && e.factType !== FACT_TYPES.PHANTOM_DISGUISE_HEAL) return;
                const d = e.data;
                if (typeof d.heal === 'number' && d.unitUid != null && typeof d.unitName === 'string') {
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'hp', amount: d.heal });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'BLOOD_THIRST_LEECH',
        label: '嗜血狂刀吸血',
        group: 'bloodthirstLeech',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data) return;
                if (e.factType && e.factType !== FACT_TYPES.BLOOD_THIRST_LEECH) return;
                const d = e.data;
                if (typeof d.leechVal === 'number' && d.leechVal > 0 && d.unitUid != null && typeof d.unitName === 'string') {
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'hp', amount: d.leechVal });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'HOT_BLOOD_HEAL',
        label: '热血奋战回血',
        group: 'hotBloodHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data) return;
                if (e.factType && e.factType !== FACT_TYPES.HOT_BLOOD_HEAL) return;
                const d = e.data;
                if (typeof d.leech === 'number' && d.leech > 0 && d.unitUid != null && typeof d.unitName === 'string') {
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'hp', amount: d.leech });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'FLYER_REGEN',
        label: '飞行再生',
        group: 'flyerRegen',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data) return;
                if (e.factType && e.factType !== FACT_TYPES.FLYER_REGEN) return;
                const d = e.data;
                if (typeof d.heal === 'number' && d.heal > 0 && d.unitUid != null && typeof d.unitName === 'string') {
                    out.push({ unit: d.unitName, uid: d.unitUid, stat: 'hp', amount: d.heal });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'SPIDER_LAND_HEAL',
        label: '飞天落地回血',
        group: 'spiderLandHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e || !e.data || e.factType !== FACT_TYPES.SPIDER_RETURN) return;
                const d = e.data;
                if (d.spiderUid != null && typeof d.landHeal === 'number' && d.landHeal > 0) {
                    out.push({ unit: d.unitName || null, uid: d.spiderUid, stat: 'hp', amount: d.landHeal });
                }
            };
            for (const f of stepLog || []) {
                if (!f) continue;
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'SPIDER_EGG',
        label: '蜘蛛卵结茧属性',
        group: 'spiderEgg',
        dir: +1,
        allowNeg: true,
        extract(stepLog) {
            const out = [];
            const scan = (f) => {
                if (!f || !f.data || f.factType !== FACT_TYPES.SKILL_ANNOUNCE) return;
                const d = f.data;
                if (d.skillName !== '蜘蛛卵') return;
                if (typeof d.unitName !== 'string' || d.unitUid == null) return;
                if (typeof d.eggAtkDelta === 'number' && d.eggAtkDelta !== 0) out.push({ unit: d.unitName, uid: d.unitUid, stat: 'atk', amount: d.eggAtkDelta });
                if (typeof d.eggDefDelta === 'number' && d.eggDefDelta !== 0) out.push({ unit: d.unitName, uid: d.unitUid, stat: 'def', amount: d.eggDefDelta });
            };
            for (const f of stepLog || []) {
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (f && Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'PANG_HIT_HEAL',
        label: '胖远桥命中蓄力回血',
        group: 'pangHitHeal',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (f) => {
                if (!f || !f.data || f.factType !== FACT_TYPES.HEAL) return;
                const d = f.data;
                if (d.label !== '攻击回血') return;
                if (typeof d.heal !== 'number' || d.heal <= 0) return;
                if (d.unitUid == null) return;
                out.push({ unit: null, uid: d.unitUid, stat: 'hp', amount: d.heal });
            };
            for (const f of stepLog || []) {
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (f && Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'HUI_CHUN',
        label: '唐文亮回春术回复',
        group: 'huiChun',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (f) => {
                if (!f || !f.data || f.factType !== FACT_TYPES.HEAL) return;
                const d = f.data;
                if (d.label !== '回春术') return;
                if (typeof d.heal !== 'number' || d.heal <= 0) return;
                if (d.unitUid == null) return;
                out.push({ unit: null, uid: d.unitUid, stat: 'hp', amount: d.heal });
            };
            for (const f of stepLog || []) {
                scan(f);
                for (const e of nestedFacts(f)) scan(e);
                if (f && Array.isArray(f.entries)) for (const e of f.entries) scan(e);
            }
            return out;
        }
    },
    {
        id: 'YING_WANG_WEI_YA',
        label: '殷天正鹰王威压削敌',
        group: 'yingWangWeiYa',
        dir: -1,
        allowNeg: true,
        extract(stepLog) {
            const out = [];
            const scanText = (t) => {
                const m = t.match(/殷天正鹰王威压：(.+?) 攻 −(\d+)、防 −(\d+)(?:、血上限 −(\d+))?/);
                if (!m) return;
                out.push({ unit: m[1], stat: 'atk', amount: Number(m[2]) });
                out.push({ unit: m[1], stat: 'def', amount: Number(m[3]) });
                if (m[4]) out.push({ unit: m[1], stat: 'maxHp', amount: Number(m[4]) });
            };
            const scan = (e) => {
                if (!e) return;
                if (e.type === 'info' && typeof e.text === 'string' && e.text.indexOf('鹰王威压') !== -1) scanText(e.text);
                for (const x of nestedFacts(e)) scan(x);
                if (Array.isArray(e.entries)) for (const e2 of e.entries) scan(e2);
            };
            for (const f of stepLog || []) scan(f);
            return out;
        }
    },
    {
        id: 'LAO_DANG_YI_ZHUANG',
        label: '殷天正老当益壮成长',
        group: 'laoDangYiZhuang',
        dir: +1,
        extract(stepLog) {
            const out = [];
            const scan = (e) => {
                if (!e) return;
                if (e.type === 'info' && typeof e.text === 'string') {
                    const m = e.text.match(/殷天正老当益壮：攻 \+(\d+)、防 \+(\d+)(?:、血上限 \+(\d+))?/);
                    if (m) {
                        out.push({ unit: '殷天正', stat: 'atk', amount: Number(m[1]) });
                        out.push({ unit: '殷天正', stat: 'def', amount: Number(m[2]) });
                        if (m[3]) out.push({ unit: '殷天正', stat: 'maxHp', amount: Number(m[3]) });
                    }
                }
                for (const x of nestedFacts(e)) scan(x);
                if (Array.isArray(e.entries)) for (const e2 of e.entries) scan(e2);
            };
            for (const f of stepLog || []) scan(f);
            return out;
        }
    }
];
async function main() {
    const [{ CONFIG, loadGameData, loadHexEnhanceData }, { SeededRNG }, { createRoundStepper },
           { initBattleTeams }, { getStat }, { CAMP_TYPES, BUFF_TYPES, FACT_TYPES: FT, ROLE_TYPES },
           { getRoleBonus }] = await Promise.all([
        import('../core/201-config-5v5.js'),
        import('../infra/102-core-utils.js'),
        import('../core/210-battle-round.js'),
        import('../modules/330-battle-init.js'),
        import('../core/214-battle-shared.js'),
        import('../infra/106-battle-enums.js'),
        import('../core/202-unit.js')   // V3.17.0：背水战士派生值的配置真源
    ]);
    const { tickAndPickBuffs } = await import('./_lib/buff-picker.mjs');
    const { GlobalStore } = await import('../infra/104-global-store.js');
    const { hasCarryTarget } = await import('../modules/329-buff-tools.js');
    await import('./_lib/install-mechanics.mjs');
    await loadGameData();
    await loadHexEnhanceData();
    FACT_TYPES = FT; // 供顶层契约 extract 的 factType 守卫使用
    const MAX_ROUND = CONFIG.MAX_ROUND || 35;
    let fp = 0x811c9dc5 >>> 0;
    const fpBuf = (s) => { for (let i = 0; i < s.length; i++) { fp = (fp ^ s.charCodeAt(i)) >>> 0; fp = Math.imul(fp, 0x01000193) >>> 0; } };
    const snapStats = (units) => {
        const m = new Map();
        for (const u of units || []) {
            if (!u) continue;
            m.set(u.uid, {
                uid: u.uid,
                name: u.name,
                atk: Math.floor(getStat(u, 'atk')),
                def: Math.floor(getStat(u, 'def')),
                maxHp: Math.floor(getStat(u, 'maxHp')),
                hp: Math.round(u.hp)
            });
        }
        return m;
    };
    const byName = (m, name) => {
        for (const v of m.values()) if (v.name === name) return v;
        return null;
    };
    const countName = (m, name) => {
        let n = 0;
        for (const v of m.values()) if (v.name === name) n++;
        return n;
    };
    const LEDGER_STATS = ['atk', 'def', 'maxHp', 'hp'];
    const snapLedger = (units) => {
        const m = new Map();
        for (const u of units || []) {
            if (!u) continue;
            const per = {};
            for (const st of LEDGER_STATS) {
                const arr = st === 'hp'
                    ? [...((u._audit && u._audit.hp) || []), ...((u._mods && u._mods[st]) || [])]
                    : ((u._mods && u._mods[st]) || []);
                const mm = new Map();
                for (const mod of arr) if (mod) mm.set(mod, mod); // 元素引用作 key
                per[st] = mm;
            }
            m.set(u.uid, per);
        }
        return m;
    };
    const diffLedger = (prevLed, afterLed, uid, stat) => {
        const p = prevLed.get(uid), a = afterLed.get(uid);
        const added = [], removed = [];
        if (!p || !a) return null;             // 该单位在某一步不在场（召唤/阵亡）→ 账本不可用
        const pm = p[stat], am = a[stat];
        if (!pm || !am) return null;
        for (const [ref, mod] of am) if (!pm.has(ref)) added.push(mod);
        for (const [ref, mod] of pm) if (!am.has(ref)) removed.push(mod);
        return { added, removed };
    };
    const groupDelta = (diff, group) => {
        if (!diff) return null;
        let sum = 0, mulSum = 0, touched = false, mulTouched = false, roundTouched = false;
        for (const m of diff.added) {
            if (m.group !== group) continue;
            touched = true;
            if (m.op === 'mul') { mulTouched = true; mulSum += (Number(m.value) || 0); }
            else if (m.ttl === 'round') { roundTouched = true; sum += (Number(m.value) || 0); }
            else sum += (Number(m.value) || 0);
        }
        for (const m of diff.removed) {
            if (m.group !== group) continue;
            touched = true;
            if (m.op === 'mul') { mulTouched = true; }
            else if (m.ttl === 'round') { roundTouched = true; }
            else sum -= (Number(m.value) || 0);
        }
        return touched ? { sum, mulSum, mulTouched, roundTouched } : null;
    };
    const FP = process.argv.includes('--fingerprint');
    const SCAN = process.argv.includes('--scan-groups');
    const rawArgs = process.argv.slice(2).filter(a => a !== '--fingerprint' && a !== '--scan-groups');
    const verbose = rawArgs.length > 0;
    const groupSeen = new Map();   // group -> { stats:Set, sources:Set, n }
    const seenModRefs = new Set(); // 去重：同一个词条在多个步反复出现只算一条
    const cons = { sum: new Map(), perUnit: new Map() };
    let caseId = -1;
    const recordGroups = (led) => {
        for (const [uid, per] of led.entries()) {
            for (const st of LEDGER_STATS) {
                const mm = per && per[st];
                if (!mm) continue;
                for (const mod of mm.values()) {
                    if (!mod || seenModRefs.has(mod)) continue;
                    seenModRefs.add(mod);
                    const g = mod.group || '(无group)';
                    let rec = groupSeen.get(g);
                    if (!rec) { rec = { stats: new Set(), sources: new Set(), n: 0 }; groupSeen.set(g, rec); }
                    rec.stats.add(st);
                    if (mod.source) rec.sources.add(mod.source);
                    rec.n++;
                    if (mod.op === 'mul' || !SELF_CHECK_GROUPS.has(g)) continue;
                    const v = Number(mod.value) || 0;
                    const k = g + '|' + st;
                    const s = cons.sum.get(k) || { sum: 0, n: 0 };
                    s.sum += v; s.n++;
                    cons.sum.set(k, s);
                    if (g === 'duanChuiHalve' || g === 'duanChuiGrow' || g === 'lastStandWarrior') {
                        const uk = caseId + '|' + uid;
                        let r = cons.perUnit.get(uk);
                        if (!r) { r = { halve: [], grow: [], warrior: [] }; cons.perUnit.set(uk, r); }
                        if (g === 'duanChuiHalve') r.halve.push(v);
                        else if (g === 'duanChuiGrow') r.grow.push(v);
                        else r.warrior.push({ st, v });
                    }
                }
            }
        }
    };
    const checkSelfConsistent = () => {
        const issues = [];
        let checked = 0;
        const eq = (a, b) => Math.abs(a - b) < 1e-6;
        for (const st of ['atk', 'def', 'maxHp']) {
            const a = cons.sum.get('absorbed|' + st), g = cons.sum.get('absorbGain|' + st);
            if (!a || !g) continue;
            checked += a.n + g.n;
            if (!eq(a.sum + g.sum, 0)) issues.push(`吸星 ${st} 不守恒：被吸 ${a.sum} + 吸得 ${g.sum} = ${a.sum + g.sum}（应为 0）`);
        }
        const bonus = getRoleBonus(ROLE_TYPES.WARRIOR);
        for (const [uk, r] of cons.perUnit) {
            if (r.halve.length) {
                checked += r.halve.length + r.grow.length;
                const N = Math.abs(r.halve[0]);
                if (r.halve.some(v => !eq(Math.abs(v), N))) issues.push(`断锤减半量不一致 ${uk}`);
                if (r.grow.some(v => !eq(v, N))) issues.push(`断锤成长 +N 与减半量不符 ${uk}（N=${N}）`);
            }
            for (const { st, v } of r.warrior) {
                checked++;
                if (typeof bonus[st] === 'number' && !eq(v, bonus[st])) issues.push(`背水战士 ${st}=${v} ≠ 配置 ${bonus[st]} ${uk}`);
            }
        }
        return { checked, issues };
    };
    const cases = rawArgs.length > 0
        ? rawArgs.map(s => { const [sd, st] = s.split(':'); return { seed: Number(sd), stage: Number(st) }; })
        : SEEDS.flatMap(seed => STAGES
            .map(stage => ({ seed, stage })))
            .concat(FORCED_CASES.map(f => ({ seed: f.seed, stage: f.stage, forces: normalizeForces(f) })));
    const hits = [];
    const stat = {}; // contractId -> { declared, dup }
    for (const c of CONTRACTS) stat[c.id] = { declared: 0, dup: 0, ambiguous: 0, checked: 0, mismatch: 0, mismatchEg: '' };
    for (const { seed, stage, forces } of cases) {
        caseId++;  // V3.17.0：自洽校验的 perUnit 按场次隔离
        resetForces(GlobalStore);
        for (const [k, v] of Object.entries(forces || {})) GlobalStore.set(k, v);
        const rng = new SeededRNG(seed);
        const { allyTeam, enemyTeam } = initBattleTeams(stage, rng);
        let battleState = {
            ally: allyTeam.map(u => u.clone()),
            enemy: enemyTeam.map(u => u.clone()),
            round: 1,
            activeBuffs: tickAndPickBuffs([], allyTeam, enemyTeam, 1, seed, true),
            allAllies: allyTeam.map(u => u.clone()),
            _rng: rng
        };
        let prev = snapStats([...battleState.ally, ...battleState.enemy]);
        let prevLed = snapLedger([...battleState.ally, ...battleState.enemy]);
        recordGroups(prevLed); // V2.9.0：默认模式也记录账本 group，供零触发两级判定（绑定 group 到底出没出现）
        let winner = null;
        while (battleState.round <= MAX_ROUND) {
            const stepper = createRoundStepper(battleState);
            let lastStep = null;
            for (const step of stepper) {
                lastStep = step;
                const after = snapStats([...(step.ally || []), ...(step.enemy || [])]);
                const afterLed = snapLedger([...(step.ally || []), ...(step.enemy || [])]);
                recordGroups(afterLed); // V2.9.0：默认模式也记录（同上）
                if (FP) {
                    const parts = [];
                    for (const v of after.values()) parts.push(`${v.uid}:${v.atk},${v.def},${v.maxHp},${v.hp}`);
                    fpBuf(parts.sort().join('|'));
                }
                for (const c of CONTRACTS) {
                    const agg = new Map(); // "unit|stat"（有 uid 时用 uid）-> { sum, count }
                    for (const d of c.extract(step.log)) {
                        stat[c.id].declared++;
                        const key = (d.uid ? '#uid:' + d.uid + '#' : d.unit) + '|' + d.stat;
                        const cur = agg.get(key) || { unit: d.unit, uid: d.uid || null, statName: d.stat, sum: 0, count: 0, amounts: [] };
                        cur.sum += d.amount;
                        cur.count += 1;
                        cur.amounts.push(d.amount);
                        agg.set(key, cur);
                    }
                    for (const { unit, uid, statName, sum, count, amounts } of agg.values()) {
                        let p, a;
                        if (uid) {
                            p = prev.get(uid);
                            a = after.get(uid);
                            if (!p || !a) continue;
                        } else {
                            if (countName(prev, unit) !== 1 || countName(after, unit) !== 1) {
                                stat[c.id].ambiguous++;
                                continue;
                            }
                            p = byName(prev, unit);
                            a = byName(after, unit);
                            if (!p || !a) continue;
                        }
                        let actual;
                        let gd = null;
                        if (c.group) {
                            const diff = diffLedger(prevLed, afterLed, p.uid, statName);
                            gd = diff && groupDelta(diff, c.group);
                            if (c.mul) actual = gd ? gd.mulSum * c.dir : 0;
                            else actual = gd ? gd.sum * c.dir : (c.group ? null : (a[statName] - p[statName]) * c.dir);
                        } else {
                            actual = (a[statName] - p[statName]) * c.dir;
                        }
                        if (verbose) {
                            console.log(`  [${c.id}] r${battleState.round} ${unit}.${statName} 声明=${sum}(${count}条) 实际=${actual}`);
                        }
                        if (gd && c.group) {
                            stat[c.id].checked++;
                            if (actual !== sum) {
                                stat[c.id].mismatch++;
                                if (!stat[c.id].mismatchEg) {
                                    stat[c.id].mismatchEg = `r${battleState.round} ${unit}.${statName} 声明=${sum} 实际=${actual}`;
                                }
                            }
                        }
                        const strict = c.group && gd && !LOOSE_IDS.has(c.id);
                        const declaredNonZero = sum !== 0 && (sum > 0 || c.allowNeg);
                        if (strict) {
                            if (declaredNonZero && actual !== sum) {
                                const kind = actual === 0 ? '完全没加' : (actual > sum ? `多加 ${actual - sum}` : `少加 ${sum - actual}`);
                                stat[c.id].dup++;
                                const msg = `[seed=${seed} stage=${stage} r${battleState.round}] ${c.label} ${unit}.${statName} 声明+${sum}(${count}条) 实际${c.dir > 0 ? '+' : '-'}${actual}（${kind}）`;
                                if (hits.length < 12) hits.push(msg);
                            }
                        } else {
                            if (sum > 0 && actual > sum && actual % sum === 0) {
                                const k = actual / sum;
                                stat[c.id].dup++;
                                const msg = `[seed=${seed} stage=${stage} r${battleState.round}] ${c.label} ${unit}.${statName} 声明+${sum}(${count}条) 实际${c.dir > 0 ? '+' : '-'}${actual}（${k}倍）`;
                                if (hits.length < 12) hits.push(msg);
                            }
                            if (SAME_STEP_GROUPS.has(c.group) && gd && sum > 0 && sum > actual) {
                                stat[c.id].dup++;
                                const msg = `[seed=${seed} stage=${stage} r${battleState.round}] ${c.label} ${unit}.${statName} 声明+${sum}(${count}条) > 实际+${actual}（虚报/少加 ${sum - actual}）`;
                                if (hits.length < 12) hits.push(msg);
                            }
                        }
                        if (c.expectSingle && count >= 2) {
                            const single = amounts[0];
                            let evidence = '';
                            if (single > 0 && actual % single === 0) {
                                evidence = `，实际增量 ${actual} = ${actual / single} × 单条 ${single}（属性${actual > single ? '确实被叠加' : '未叠加'}）`;
                            } else {
                                evidence = `，实际增量 ${actual}（无法按单条量整除，可能夹了其他来源）`;
                            }
                            stat[c.id].dup++;
                            const msg = `[seed=${seed} stage=${stage} r${battleState.round}] ${c.label} ${unit}.${statName} 同一步出现 ${count} 条声明（应为 1 条）${evidence}`;
                            if (hits.length < 12) hits.push(msg);
                        }
                    }
                }
                prev = after;
                prevLed = afterLed;
                if (step.winner) winner = step.winner;
            }
            if (winner) break;
            if (!lastStep) break;
            battleState = {
                ally: lastStep.ally.map(u => u.clone()),
                enemy: lastStep.enemy.map(u => u.clone()),
                round: battleState.round + 1,
                activeBuffs: tickAndPickBuffs(battleState.activeBuffs, lastStep.ally, lastStep.enemy,
                    battleState.round, seed, battleState.round % 3 === 0),
                allAllies: battleState.allAllies,
                _rng: rng
            };
            prev = snapStats([...battleState.ally, ...battleState.enemy]);
            prevLed = snapLedger([...battleState.ally, ...battleState.enemy]);
        }
        if (verbose) console.log(`seed=${seed} stage=${stage} winner=${winner || '平局'}`);
    }
    if (FP) {
        console.log('FINGERPRINT ' + fp.toString(16));
        process.exit(0);
    }
    if (SCAN) {
        const covered = new Set(CONTRACTS.map(c => c.group).filter(Boolean));
        const rows = [...groupSeen.entries()].sort((a, b) => b[1].n - a[1].n);
        console.log('\n=== 账本 group 覆盖扫描（--scan-groups）===');
        console.log(`本场次真实出现 ${rows.length} 个 group；CONTRACTS 已绑定 ${covered.size} 个\n`);
        console.log('group                         | 词条数 | 属性            |契约| 来源样例');
        console.log('------------------------------|--------|-----------------|----|--------');
        let uncovered = 0;
        const missList = [];
        for (const [g, r] of rows) {
            const has = covered.has(g);
            if (!has) { uncovered++; missList.push(g); }
            const stats = [...r.stats].join(',');
            const src = [...r.sources].slice(0, 2).join('/');
            console.log(`${g.padEnd(30)}| ${String(r.n).padStart(6)} | ${stats.padEnd(15)} | ${has ? ' ✅' : ' ❌'} | ${src}`);
        }
        console.log(`\n❌ 未覆盖 ${uncovered} 个：${missList.join(', ') || '（无）'}`);
        console.log('   ↑ 这些机制真的改了 atk/def/maxHp，但体检一条契约都没盯 —— 把数值写错也查不出。');
        const notAppeared = [...covered].filter(g => !groupSeen.has(g));
        if (notAppeared.length) {
            console.log(`\n⚠️  契约已绑定但本场次未出现（结构性稀有 / 需特定阵容）：${notAppeared.join(', ')}`);
        }
        return;
    }
    resetForces(GlobalStore);
    console.log('\n=== 数值声明 vs 实际属性增量（逐步真值对照）===');
    let hardFail = false;
    for (const c of CONTRACTS) {
        const s = stat[c.id];
        console.log(`${c.id.padEnd(12)} 声明 ${String(s.declared).padStart(4)} 条 · 重复应用 ${s.dup} · 歧义跳过 ${s.ambiguous} · 严格比对 ${String(s.checked).padStart(4)} 条 / 偏差 ${s.mismatch}`);
        if (s.mismatch > 0) {
            console.log(`  ⚠ 首次偏差样例：${s.mismatchEg}`);
        }
        if (s.declared === 0) {
            const gRec = c.group && groupSeen.get(c.group);
            if (c.group && gRec) {
                console.log(`  ⚠ 零触发(样本未覆盖该形态)：${c.id} 在 ${cases.length} 场无声明，但 group「${c.group}」账本已出现 ${gRec.n} 词条——非空转；加大 SEEDS/STAGES 或 --scan-groups 复核`);
            } else {
                console.log(`  ✗ 零触发：${c.id} 在 ${cases.length} 场未产生任何声明，且 group「${c.group || '(无)'}」账本中完全没出现——契约空转（装配/字段路径错误，覆盖度缺口）`);
                hardFail = true;
            }
        }
        if (s.declared > 0 && s.checked === 0) {
            console.log(`  ⚠ 警告态(账本空，非真比对)：${c.id} 有 ${s.declared} 条声明，但 group「${c.group || '(无)'}」账本无对应条目——严格比对 0 条，"偏差 0" 不作数；待主代码补记账`);
        }
    }
    if (hits.length > 0) {
        console.log('命中明细（最多列 12 条）：');
        for (const m of hits) console.log('  ✗ ' + m);
    }
    if (hardFail || CONTRACTS.some(c => stat[c.id].dup > 0)) {
        const total = CONTRACTS.reduce((n, c) => n + stat[c.id].dup, 0);
        console.log(`\n✗ 检出重复应用 ${total} 处${hardFail ? '（另有契约零触发）' : ''}`);
        process.exit(1);
    }
    console.log('\n✅ 全部数值声明的实际属性增量均 == 声明值（无重复应用）');
    process.exit(0);
}
main().catch(e => { console.error('对照器异常：', e); process.exit(1); });
