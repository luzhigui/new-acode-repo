// 预估字节数：约 39.7 KB（40640 字节）
// V6.9.35 | 2026-12-22 六大派固定精英关迁入 characters.enemyEliteStages（ELITE_POOL 由 characters 派生，旧 encounters.elitePool 退役）
export const VER = 'core/201-config-5v5-test.js V6.9.35';

import { ROLE_TYPES, MECHANIC_TYPES, MECHANIC_EFFECT_TYPES } from '../infra/106-battle-enums.js';

// 游戏数据加载
// 游戏数据唯一来源：content/001-game-data.json。加载失败直接抛错，不静默回退。
/**
 * content/001-game-data.json 顶层结构（必填表由 validateGameData 加载期校验）。
 * @typedef {Object} GameData
 * @property {string} [version]
 * @property {Object<string, *>} characters
 * @property {Object<string, *>} buffs
 * @property {Object<string, *>} hexes
 * @property {Object<string, *>} encounters
 * @property {Object<string, *>} roster
 * @property {Object<string, *>} roles
 * @property {Object<string, *>} [taunts]
 * @property {Object<string, *>} [dropRates]
 * @property {Object<string, *>} [femaleCharacters]
 */
/** @type {GameData | null} */
let gameData = null;

async function loadGameData() {
    if (gameData) return gameData;
    const resp = await fetch(new URL('../content/001-game-data.json', import.meta.url), { cache: 'no-store' });
    if (!resp.ok) throw new Error(`游戏数据加载失败：HTTP ${resp.status}`);
    gameData = await resp.json();
    validateGameData(gameData);
    // 掉率表真源在 content（引擎与商店页双端可达）：加载即合并进 CONFIG。
    //   禁止在任何 JS/HTML 里再写第二份数字——旧版三份口径（商店页 3%→9% / 通关固定 1% /
    //   击杀 0.2%）让「玩家看到的期望」与「实际体验」差一个数量级（known-transfers 商店三条第 1 项）。
    applyDropRates(gameData.dropRates);
    invalidateConfigCache();  // 数据整体替换后，派生缓存必须作废（防「改了配置读到旧结果」）
    return gameData;
}

// 掉率表合并：content/001 dropRates -> CONFIG（唯一真源出口，引擎与商店页同源）。
//   字段缺失时保留 CONFIG 里的内置默认值（与 content 当前值一致），不静默清空。
function applyDropRates(dr) {
    if (!dr || typeof dr !== 'object') return;
    if (Array.isArray(dr.chestClearByStage) && dr.chestClearByStage.length > 1) CONFIG.CHEST_CLEAR_RATES = dr.chestClearByStage.slice();
    if (typeof dr.chestFirstClearBonus === 'number') CONFIG.CHEST_FIRST_CLEAR_BONUS = dr.chestFirstClearBonus;
    if (typeof dr.chestKill === 'number') CONFIG.CHEST_DROP_RATE = dr.chestKill;
}

// content 必填字段加载期校验（2026-12-19 必填假默认收口）：表型必填字段缺/坏当场 throw，不允许消费侧 `|| []` / `|| {}` 假默认。
//   只校验「全表必填」项；可选字段（mechanics/skills/unitFlags/taunts 等）不在此列。
/**
 * @param {GameData} gd
 */
function validateGameData(gd) {
    const fail = (p, why) => { throw new Error(`[core/201] content/001-game-data.json 必填字段缺失/非法：${p}（${why}）`); };
    const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!isObj(gd) || !isObj(gd.characters)) fail('characters', '应为对象');
    for (const [name, ch] of Object.entries(gd.characters)) {
        if (!isObj(ch) || !Array.isArray(ch.tags)) fail(`characters.${name}.tags`, '应为数组（全角色必填，缺了会给假默认）');
    }
    if (!isObj(gd.hexes) || !Array.isArray(gd.hexes.permanentBuffKeys)) fail('hexes.permanentBuffKeys', '应为数组');
    if (!isObj(gd.roster) || !isObj(gd.roster.enemyElitePos)) fail('roster.enemyElitePos', '应为对象');
    const enc = gd.encounters;
    if (!isObj(enc)) fail('encounters', '应为对象');
    if (!Array.isArray(enc.randomEliteStages)) fail('encounters.randomEliteStages', '应为数组');
    if (!isObj(enc.squadVariants)) fail('encounters.squadVariants', '应为对象');
    if (!isObj(enc.weakElitePools)) fail('encounters.weakElitePools', '应为对象');
    for (const k of ['M107', 'M104', 'M100']) {
        if (!Array.isArray(enc.weakElitePools[k])) fail(`encounters.weakElitePools.${k}`, '应为数组');
    }
    if (!Array.isArray(enc.mingSpecialM100)) fail('encounters.mingSpecialM100', '应为数组');
    if (!Array.isArray(enc.discipleNames)) fail('encounters.discipleNames', '应为数组');
    // 六大派固定精英关已数据化到 characters.*.enemyEliteStages（唯一真源，ELITE_POOL 由它派生）；
    //   旧 encounters.elitePool 严禁双源并存，出现即报错。
    if (enc.elitePool !== undefined) fail('encounters.elitePool', '已退役：固定精英关改由 characters.*.enemyEliteStages 派生（禁止双源）');
    let enemyEliteDeclared = 0;
    for (const [name, ch] of Object.entries(gd.characters)) {
        if (ch.enemyEliteStages === undefined) continue;
        if (!Array.isArray(ch.tags) || !ch.tags.includes('六大派')) fail(`characters.${name}.enemyEliteStages`, '仅六大派角色可声明');
        const stages = ch.enemyEliteStages;
        if (!Array.isArray(stages) || stages.length === 0 || stages.some(s => !Number.isInteger(s) || s < 1)) {
            fail(`characters.${name}.enemyEliteStages`, '应为非空正整数数组（固定精英出场关卡）');
        }
        enemyEliteDeclared++;
    }
    if (enemyEliteDeclared === 0) fail('characters.*.enemyEliteStages', '至少需一个六大派固定精英声明出场关');
}

/**
 * 同步获取（如果还没加载完就返回 null，调用方需要处理）
 * @returns {GameData | null}
 */
function getGameData() {
    return gameData;
}

/**
 * buff 专属必填字段统一取值：缺字段直接 throw，不给假默认（2026-12-19 收口；模板同 modules/344-common-mech-poison-monk.js）。
 * @param {string} buffKey
 * @param {string} field
 * @returns {*}
 */
export function requireBuffField(buffKey, field) {
    const b = gameData?.buffs?.[buffKey];
    if (!b || b[field] == null) {
        throw new Error(`[core/201] content/001-game-data.json 缺 buffs.${buffKey}.${field}（必填字段，禁止默认值兜底）`);
    }
    return b[field];
}

// content 版本（content/001-game-data.json 的 version 字段）：生涯记录/跑批据此判「混版本榜」，
//   不再靠记录时间猜。未加载返回 null（浏览器实战路径此时必已加载）。
function getContentVersion() {
    return gameData?.version || null;
}

// 女性角色名单（双面观音免疫）：唯一真源 content/001 顶层 femaleCharacters.names，
//   禁止任何 JS 再写第二份名单。未加载返回空数组（实战路径此时必已加载）。
export function getFemaleCharacters() {
    return (gameData && gameData.femaleCharacters && Array.isArray(gameData.femaleCharacters.names))
        ? gameData.femaleCharacters.names : [];
}

// 海克斯强化数据（姊妹/妹永久），单独文件 content/002-hex-enhance.json。
//   缺 sister / brother 段直接抛错；段内缺子键由各消费方「缺哪键报哪键」显式抛错，不回落到 CONFIG.BUFFS 普通版。
let hexEnhanceData = null;

async function loadHexEnhanceData() {
    if (hexEnhanceData) return hexEnhanceData;
    const resp = await fetch(new URL('../content/002-hex-enhance.json', import.meta.url), { cache: 'no-store' });
    if (!resp.ok) throw new Error(`海克斯强化数据加载失败：HTTP ${resp.status}`);
    hexEnhanceData = await resp.json();
    return hexEnhanceData;
}

function getHexEnhanceData() { return hexEnhanceData; }
// 姊强化：团队 buff 生效中。返回 null 表示该海克斯没强化配置
function getSisterHexEnhance(key) { return (hexEnhanceData && hexEnhanceData.sister && hexEnhanceData.sister[key]) || null; }
// 妹永久：团队 buff 过期后生效。返回 null 表示没配置（消费方须显式抛错，不回落普通版）
function getBrotherHexEnhance(key) { return (hexEnhanceData && hexEnhanceData.brother && hexEnhanceData.brother[key]) || null; }

// 从 gameData 读取角色技能参数，取不到返回 null（调用方按需 throw）
function getSkillParams(characterName, skillKey) {
    // 小昭.hexEnhance（姊强化）已整段迁出 200 → content/002-hex-enhance.json 的 sister 段。
    //   不设回落：201 缺失 = 启动加载失败，整个游戏本就起不来；运行期这里缺失说明有人绕过启动流程，必须炸。
    if (characterName === '小昭' && skillKey === 'hexEnhance') {
        if (!hexEnhanceData || !hexEnhanceData.sister) {
            throw new Error('[getSkillParams] 002-hex-enhance.json 缺 sister 段（小昭.hexEnhance 已迁出 200，不允许回落）');
        }
        return hexEnhanceData.sister;
    }
    const ch = gameData?.characters?.[characterName];
    const skill = ch?.skills?.[skillKey];
    return skill?.params || null;
}

function getSkillParamsJealous(characterName, skillKey) {
    const ch = gameData?.characters?.[characterName];
    const skill = ch?.skills?.[skillKey];
    return skill?.paramsJealous || null;
}

// 是否「具名角色」：唯一真源 = characters[name].named（每条必填的显式布尔，不从「键在不在 characters 里」反推）。
//   用途：名字颜色分档里「蓝=弱精英（104 档具名）」的唯一判据——只按 m 值判会把所有 104 无名兵一起涂蓝。
//   契约：characters 每条都必须写 "named"（具名 true / 杂兵 false）；缺失即数据缺陷，由
//   tests/smoke-headless.mjs「数据 + 契约」段的数据卫生断言报错——不靠默认值兜底，也不按「键在不在表里」猜。
//   新增角色照字段表填即可，本文件不用改。
function isNamedCharacter(name) {
    return gameData?.characters?.[name]?.named === true;
}

// 是否带有技能/机制（用来判定 M100 普通兵里的「特殊角色」）
function hasSkills(name) {
    const ch = gameData?.characters?.[name];
    return !!(ch && (Array.isArray(ch.mechanics) || ch.skills));
}

function getSkillName(characterName, skillKey) {
    const ch = gameData?.characters?.[characterName];
    const skill = ch?.skills?.[skillKey];
    return skill?.name || skillKey;
}

// ─────────────────────────────────────────────────────────────────────────
// 文案占位符 → 引擎真值出处
//
// 背景：skills.<键>.params 与 characters.<角色>.mechanics 曾各存一份同一个数（技能说明的
//   {占位符} 从前者取、引擎战斗从后者读），改一处另一处不跟 → 面板数字与实战漂移。
//   收口后：mechanics（引擎实际读的那份）是**唯一真值**，技能说明里的这些占位符一律到这里查表，
//   params 里的死副本已从 content/001-game-data.json 删除。
//
// 结构：skillKey → { character, fields: { 占位符名: { type, field, scale } } }
//   · type  = mechanics 里承载该数值的对象类型。可能是顶层条目（如 chainClaw / kuLian / xinHun /
//             phantomDisguise 的 type 就写在这一层），也可能是 onHitEffects / beforeDamageEffects /
//             dodgeRules 等**数组内层元素**的 type（如 healMaxHpPct / poison / ignoreDef）。
//   · field = 该对象上承载数值的字段名。
//   · scale = 换算口径：100 = 「1 就是 100%」的比例 → 百分数（0.12→12、0.015→1.5、0.01→1）；
//             1   = 原样输出（倍率/回合数/点数一类）。
//   数组（如 dotPercents）一律按「每项 ×scale 后拼 %，用 → 连接」（4%→2%→1%）。
//
// 维护：新增「一句话里要显示 mechanics 真值」的技能时，在此补一行；登记后由
//   tests/health-rules/9037-desc-truth-drift.js 守护（技能说明数字必须等于引擎真值）。
export const DESC_TRUTH = {
    nineYinClaw: { character: '周芷若', fields: {
        baseDmg:          { type: MECHANIC_TYPES.CHAIN_CLAW, field: 'baseDmg',          scale: 1 },
        lostHpRatio:      { type: MECHANIC_TYPES.CHAIN_CLAW, field: 'lostHpRatio',      scale: 100 },
        maxHpRatio:       { type: MECHANIC_TYPES.CHAIN_CLAW, field: 'maxHpRatio',       scale: 100 },
        executeThreshold: { type: MECHANIC_TYPES.CHAIN_CLAW, field: 'executeThreshold', scale: 100 }
    } },
    rebelStrike: { character: '宋青书', fields: {
        currentHpRatio:   { type: MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.BONUS_TARGET_CURRENT_HP, field: 'ratio', scale: 100 }
    } },
    kuLian: { character: '宋青书', fields: {
        atkBonus: { type: MECHANIC_TYPES.KU_LIAN, field: 'atkBonus', scale: 1 },
        defBonus: { type: MECHANIC_TYPES.KU_LIAN, field: 'defBonus', scale: 1 },
        hpBonus:  { type: MECHANIC_TYPES.KU_LIAN, field: 'hpBonus',  scale: 1 }
    } },
    xinHun: { character: '宋青书', fields: {
        hpDeduct:   { type: MECHANIC_TYPES.XIN_HUN, field: 'hpDeduct',   scale: 1 },
        healLevels: { type: MECHANIC_TYPES.XIN_HUN, field: 'healLevels', scale: 100 }
    } },
    phantomThunder: { character: '成昆', fields: {
        lostHpRatio: { type: MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.BONUS_LOST_HP, field: 'ratio', scale: 100 }
    } },
    phantomDisguise: { character: '成昆', fields: {
        baseChance:   { type: MECHANIC_TYPES.PHANTOM_DISGUISE, field: 'baseChance',   scale: 100 },
        per10pctLost: { type: MECHANIC_TYPES.PHANTOM_DISGUISE, field: 'per10pctLost', scale: 100 }
    } },
    hornStrike: { character: '鹤笔翁', fields: {
        defIgnore:     { type: MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.IGNORE_DEF, field: 'ratio', scale: 100 },
        poisonedBonus: { type: MECHANIC_EFFECT_TYPES.BEFORE_DAMAGE.DAMAGE_MULTIPLIER_IF_POISONED, field: 'bonus', scale: 100 }
    } },
    xuanmingPalm: { character: '鹿杖客', fields: {
        duration:    { type: MECHANIC_EFFECT_TYPES.ON_HIT.POISON, field: 'duration',    scale: 1 },
        dotPercents: { type: MECHANIC_EFFECT_TYPES.ON_HIT.POISON, field: 'dotPercents', scale: 100 }
    } },
    nineYang: { character: '张无忌', fields: {
        healPct: { type: MECHANIC_EFFECT_TYPES.ON_HIT.HEAL_MAX_HP_PCT, field: 'pct', scale: 100 }
    } },
    bloodSiphon: { character: '韦一笑', fields: {
        leechMin: { type: MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, field: 'minRatio', scale: 100 },
        leechMax: { type: MECHANIC_EFFECT_TYPES.ON_HIT.LEECH, field: 'maxRatio', scale: 100 }
    } },
    bloodDodge: { character: '韦一笑', fields: {
        maxRatio: { type: MECHANIC_EFFECT_TYPES.DODGE_RULES.LOST_HP_PERCENT, field: 'max', scale: 100 }
    } },
    // 武当俞莲舟·吸星大法：absorb 技能无 params，概率只存在于 mechanics(statAbsorb).prob，
    //   故必须走 DESC_TRUTH 取真值；否则 desc 原样渲染出 {prob}（156 卫生扫描会红）。
    absorb: { character: '俞莲舟', fields: {
        prob: { type: MECHANIC_TYPES.STAT_ABSORB, field: 'prob', scale: 100 }
    } }
};

/**
 * 在 mechanics 里按对象 type 找字段真值。
 * 先在顶层条目上找（type 与字段同层，如 chainClaw.baseDmg），再下钻各数组元素
 * （onHitEffects / beforeDamageEffects / dodgeRules 等，如 healMaxHpPct.pct）。
 * 找不到返回 undefined。**刻意不递归**进任意嵌套对象，避免误取 chainClaw.jealous 里的强化档同名字段。
 */
function getMechanicField(characterName, type, field) {
    const mechs = gameData?.characters?.[characterName]?.mechanics || [];
    for (const m of mechs) {
        if (!m) continue;
        if (m.type === type && m[field] !== undefined) return m[field];
        for (const k of Object.keys(m)) {
            const arr = m[k];
            if (!Array.isArray(arr)) continue;
            for (const el of arr) {
                if (el && el.type === type && el[field] !== undefined) return el[field];
            }
        }
    }
    return undefined;
}

/** 真值 → 技能说明里的显示文本（scale 见 DESC_TRUTH 注释） */
function formatDescValue(raw, scale) {
    const one = v => (typeof v === 'number' && scale === 100) ? Math.round(v * 1000) / 10 : v;
    if (Array.isArray(raw)) return raw.map(v => one(v) + '%').join('→');
    return String(one(raw));
}

/**
 * 解一个已收口占位符的真值文本；未登记（或真值缺失）返回 undefined，交调用方回落 params。
 */
function resolveDescValue(characterName, skillKey, key) {
    const entry = DESC_TRUTH[skillKey];
    if (!entry) return undefined;
    const spec = entry.fields[key];
    if (!spec) return undefined;
    const raw = getMechanicField(characterName, spec.type, spec.field);
    if (raw === undefined) return undefined;
    return formatDescValue(raw, spec.scale);
}

// 技能说明里的百分数占位符：这些字段的模板自己带 %，params 一律按「1 = 100%」存储，
//   下落分支按 ×100 输出人话（0.1 → 10）。与 DESC_TRUTH 的 scale:100 同一口径。
//   V6.5.0：登记口径从「字段名里含 ratio 就换算」的猜测，改为**显式白名单**——
//   猜测分支把倍率字段 dmgRatio（0.6）误当成百分数，面板显示成「伤害×60」。现只认本表：
//     · 带 % 的百分数占位符 → 登记在此（未登记的新字段请补进来，否则会显示 0.xx%）
//     · 倍率/点数/回合数一类 → 不登记，原样输出（如 dmgRatio 0.6 → 「伤害×0.6」）
//     · 需要显示 mechanics 真值的 → 走上面的 DESC_TRUTH，与本表无关
const PCT_PARAM_KEYS = new Set(['reducePct', 'reboundPct', 'selfDmgPct', 'leechMin', 'leechMax',
    'procChance', 'healPct', 'prob',
    'atkRatioRight', 'defRatioLeft', 'hpRatio',           // 小昭·蝶变附身三项
    'landHealRatio', 'landHealRatioDeath', 'eggHatchHpRatio',   // 小昭·飞天落地回血档位比（70/40 1% / 致死 5%）+ 孵化保留血量比 30%
    'lostHpRatio', 'maxHpRatio', 'executeThreshold',
    'openChance', 'hitChance', 'disguiseChance', 'openingChance',   // 周芷若九阴白骨爪（强化档走 paramsJealous 回落，模板自带 %）；本轮圆真/彭莹玉的触发概率
    'triggerChance', 'protectBranchChance', 'redHpThreshold', 'captureMaxHpPct', 'protectMaxHpPct']);   // 说不得·布袋（content/001 skills.bagTrap.params）

function getSkillDesc(characterName, skillKey, jealous) {
    const ch = gameData?.characters?.[characterName];
    const skill = ch?.skills?.[skillKey];
    if (!skill) return '';
    // 嫉妒档（2026-11-20）：2 = 嫉妒2（小昭姐妹在场）；1/true = 嫉妒1（无忌在场）；0/false = 普通
    const tier = jealous === 2 ? 2 : (jealous ? 1 : 0);
    const template = tier === 2 ? (skill.descJealous2 || skill.descJealous || skill.desc)
        : tier === 1 ? (skill.descJealous || skill.desc) : skill.desc;
    const params = tier === 2 ? (skill.paramsJealous2 || skill.paramsJealous || skill.params)
        : tier === 1 ? (skill.paramsJealous || skill.params) : (skill.params || {});
    // 替换 {key} 占位符：key 支持点路径（如 grow.prob），逐段下钻 params。
    //   非强化档一律「真值优先」——命中 DESC_TRUTH 走 mechanics，未命中回落 params
    return template.replace(/\{([\w.]+)\}/g, (_, key) => {
        if (tier === 0) {
            const truth = resolveDescValue(characterName, skillKey, key);
            if (truth !== undefined) return truth;
        }
        // 点路径逐段下钻；单段直接取
        let val = params;
        for (const seg of key.split('.')) { val = val == null ? undefined : val[seg]; }
        if (val === undefined || val === null) return `{${key}}`;
        // 单位口径按末段字段名判断（父级点路径不影响）：数组 → 逐项换算拼 %；白名单 → ×100；其余原样
        const lastKey = key.includes('.') ? key.slice(key.lastIndexOf('.') + 1) : key;
        if (Array.isArray(val)) return val.map(v => (typeof v === 'number' && v < 1 ? Math.round(v * 1000) / 10 : v) + '%').join('→');
        if (PCT_PARAM_KEYS.has(lastKey)) return typeof val === 'number' ? String(Math.round(val * 1000) / 10) : val;
        return val;
    });
}

// 导出加载函数供外部使用
export { loadGameData, getGameData, getContentVersion, loadHexEnhanceData, getHexEnhanceData, getSisterHexEnhance, getBrotherHexEnhance, getSkillParams, getSkillParamsJealous, getSkillName, getSkillDesc, getMechanicField, resolveDescValue, isNamedCharacter, hasSkills, invalidateConfigCache };

// 配置
// 数据型配置全部直读 gameData（单一数据源，缺失即抛错）；此处仅保留纯规则常量。

// ── 角色池推导：characters 是唯一真源（B 方案，2026-11-07）──
//   规则/字段口径见 tools/8029-verify-pools.mjs 与 05 迁移清单；roster 旧表不再被运行期读取。
const HERO_ROLE_TAGS = [ROLE_TYPES.WARRIOR, ROLE_TYPES.DEFENDER, ROLE_TYPES.RANGED, ROLE_TYPES.FLYER,
    ROLE_TYPES.JAVELIN, ROLE_TYPES.BUTTERFLY];

// 派生结果缓存：每场战斗要读几百次池表（330 建队 + 204 每回合读 BUFFS），
//   不缓存就是每次重扫一遍 characters 82 条（实测 0.15 ms/次 → 单场 90 ms）。
//   content 运行期不可变；若外部（故障注入 / 参数实验）原地改写 characters 或 buffs，
//   必须调用 invalidateConfigCache()，否则会读到旧结果。
let heroPoolsCache = null;
let buffsCache = null;

function invalidateConfigCache() {
    heroPoolsCache = null;
    buffsCache = null;
}

function getHeroPools() {
    if (heroPoolsCache) return heroPoolsCache;
    const data = getGameData();
    if (!data) throw new Error('gameData 未加载：角色池为 characters 推导，不能为空');
    const H = data.characters;
    const names = Object.keys(H);
    const order = (key) => (a, b) => ((H[a][key] ?? 1e9) - (H[b][key] ?? 1e9));
    const pick = (fn) => names.filter(fn);
    const roleOf = (n) => H[n].tags.find(t => HERO_ROLE_TAGS.includes(t)) || null;
    const mapOf = (list) => Object.fromEntries(list.map(n => [n, H[n].m]));
    // 池档与数值档分离：入池资格只看 poolTier（= 拆字段时冻结的原 m 值），面板数值仍走 m。
    //   everyday 角色缺 poolTier 直接抛错——不做「缺了就用 m」的静默回落，否则等于没拆。
    const poolTierOf = (n) => {
        const t = H[n].poolTier;
        if (typeof t !== 'number') throw new Error(`characters.${n} 缺 poolTier（everyday 入池角色必填，与数值档 m 解耦）`);
        return t;
    };
    const poolTierMap = (list) => Object.fromEntries(list.map(n => [n, poolTierOf(n)]));
    const mingEveryday = pick(n => H[n].tags.includes('明教') && H[n].everyday).sort(order('mingOrder'));
    const enemyEveryday = pick(n => H[n].tags.includes('六大派') && H[n].everyday).sort(order('enemyOrder'));
    const titles = {};
    for (const sect of data.roster.enemySects) {
        // 门派名册 = enemyTitles 原成员（含何太冲这类「在名册里的弱精英」）；靠 titleOrder 标记，不按 tier 猜
        titles[sect] = enemyEveryday.filter(n => H[n].sect === sect && H[n].titleOrder != null).sort(order('titleOrder'));
    }
    titles.default = data.roster.enemySects.map(s => `${s}弟子`);
    // 众志召唤池（2026-11-19 老板拍板）：带技能即入池，不再只看 summon 开关，也不看 M 高低。
    //   判据 = skills 里有真技能（排除白板 basicStrike「基础挥砍」），或有 mechanics（反伤弟子这类被动机制）。
    const hasSkill = (n) => {
        const h = H[n];
        const skills = h.skills || {};
        const realSkill = Object.keys(skills).some(k => {
            const s = skills[k];
            return !!(s && s.name && s.name !== '基础挥砍' && s.name !== '基础攻击');
        });
        return realSkill || (Array.isArray(h.mechanics) && h.mechanics.length > 0);
    };
    // 多形态母条目（小昭）不能整条进池：召唤出来只是空壳（无姊附身、无妹飞天/蛛变）。
    //   展开成具体形态（小昭·姊 / 小昭·妹），带各自 flag，由 204 召唤时落旗、组件正常挂载。
    const recruit = (camp) => {
        const out = [];
        for (const n of pick(n => H[n].tags.includes(camp) && (H[n].summon || hasSkill(n))).sort(order('recruitOrder'))) {
            const h = H[n];
            const forms = h.forms && typeof h.forms === 'object' ? Object.values(h.forms) : null;
            if (forms && forms.length) {
                for (const f of forms) if (f && f.name) out.push({ name: f.name, role: f.role || '战士', flag: f.flag || null });
                continue;
            }
            out.push({ name: n, role: roleOf(n) || '战士', flag: h.flag || null });
        }
        return out;
    };
    // 六大派固定精英池：按 characters.*.enemyEliteStages 派生（与明教 eliteOrder 同思路；
    //   加一个固定精英只需改 characters 自己的字段，不再改 encounters 第二份名单）。
    const enemyElitePool = {};
    for (const n of names) {
        const ch = H[n];
        if (!Array.isArray(ch.tags) || !ch.tags.includes('六大派') || !Array.isArray(ch.enemyEliteStages)) continue;
        for (const st of ch.enemyEliteStages) {
            const k = String(st);
            (enemyElitePool[k] || (enemyElitePool[k] = [])).push({ name: n, role: ch.role || roleOf(n), m: ch.m });
        }
    }
    heroPoolsCache = {
        mingAll: pick(n => H[n].mingAll).sort(order('mingOrder')),
        mingM: mapOf(mingEveryday),
        enemyM: mapOf(enemyEveryday),
        mingPoolTier: poolTierMap(mingEveryday),
        enemyPoolTier: poolTierMap(enemyEveryday),
        enemyElitePool,
        eliteConfigs: pick(n => H[n].tags.includes('明教') && (H[n].tier === 'boss' || H[n].tier === 'strong'))
            .sort(order('eliteOrder'))
            .map(n => ({ name: n, m: H[n].m, role: roleOf(n), flag: H[n].flag ?? H[n].forms?.brother?.flag ?? null, tier: H[n].tier })),
        enemyTitles: titles,
        recruitPool: { ally: recruit('明教'), enemy: recruit('六大派') }
    };
    return heroPoolsCache;
}

/** @type {Record<string, *>} */
const CONFIG = {
    get MING_ALL() {
        return getHeroPools().mingAll;
    },
    get MING_M() {
        return getHeroPools().mingM;
    },
    // 池档（入池资格）与 MING_M（数值档）分离；不要拿 MING_M 的值当筛池条件
    get MING_POOL_TIER() {
        return getHeroPools().mingPoolTier;
    },
    get ENEMY_SECTS() {
        return getGameData().roster.enemySects;
    },
    get ENEMY_TITLES() {
        return getHeroPools().enemyTitles;
    },
    ROLES: [ROLE_TYPES.WARRIOR, ROLE_TYPES.DEFENDER, ROLE_TYPES.RANGED, ROLE_TYPES.FLYER],
    ATK_VAR: 6, DEF_VAR: 4, HP_BONUS_MIN: 0, HP_BONUS_MAX: 5,
    // 未命中率统一「1 = 100%」：读点 core/203 getMissBreakdown 内 ×100 转百分点域。
    //   该函数对外契约仍是百分点（日志、详情弹窗、体检 145 均按 % 比对），只在"存储 → 计算"这一步换算。
    //   注：×100 写在同一括号内（如 C.X * 100），与旧值逐位一致（0.06*100 === 6，无 ulp 漂移）。
    // 2026-11-05 老板拍板：地面 / 远程（含蝴蝶）未命中率与飞行对齐，统一提升到 6%。
    RANGED_MISS_CHANCE: 0.06,
    FLY_MISS_CHANCE: 0.10,
    GROUND_MISS_CHANCE: 0.06,
    FLY_MISS_LOWHP_BONUS: 0.10,
    FLY_BLOOD_AURA_ATK: 3,           // 残血光环与飞行猎杀共用攻击加成（同口径同数值）
    // 空列未命中减免：2026-11-02 起全局所有职业生效（原飞行专属），0.12 → 0.10。
    //   键名保留 FLY_ 前缀：改名会断 core/203 引用与体检 145 断言，语义看本注释
    FLY_MISS_EMPTYCOL_REDUCE: 0.10,
    FANG_LEVELS: [0.150, 0.200, 0.240, 0.270, 0.290, 0.310, 0.330, 0.350, 0.370, 0.390, 0.410, 0.430, 0.460, 0.490, 0.530, 0.570, 0.620, 0.670, 0.730, 0.800, 0.900],
    FANG_K: [0.05, 0.06, 0.07, 0.08, 0.09, 0.10, 0.12, 0.13, 0.15, 0.17, 0.20, 0.23, 0.27, 0.31, 0.36, 0.47, 0.67, 0.89, 1.17, 1.80, 2.66],
    // 防战血量伤害系数（z 值）分档表：按初始血量占比锁档，占比越高档位越高（core/202 getHpDmgRatio）
    // 血量生成区间为 [0.4m, 0.6m]，占比达不到 0.57 以上极少，故最高档门槛为 0.57
    HP_DMG_RATIO_TIERS: [
        { min: 0.57, ratio: 0.06 },
        { min: 0.54, ratio: 0.05 },
        { min: 0.51, ratio: 0.04 },
        { min: 0.48, ratio: 0.03 },
        { min: 0.45, ratio: 0.025 },
        { min: 0.43, ratio: 0.02 }
    ],
    HP_DMG_RATIO_FLOOR: 0.015,
    // 属性生成（core/202 Unit.init / initXiaoZhao）
    HP_ROLL_RANGE: [0.4, 0.6],       // 血量掷点区间（× m）
    HP_TO_MAXHP_MUL: 2.5,            // 掷出血量 → 生命上限 倍率
    XIAO_ZHAO_HP_ROLL: 0.5,          // 小昭血量分配比例（floor(m × 该值)），兼作她的 _hpDmgRatio 占比
    DEFENDER_DEF_ROLL: [0.5, 1],     // 防战防御掷点区间（× rem，上界再夹到 rem-1）
    DEFENDER_ATK_DEF_MAXGAP: 20,     // 防战约束：防 - 攻 ≤ 该值
    DPS_DEF_ROLL: [0.3, 0.5],        // 非防战防御掷点区间（× rem）
    DPS_ATK_DEF_GAP: [3, 13],        // 非防战约束：攻 - 防 ∈ 该区间
    // 胖远桥「正义国字脸 / 年轻气盛」二选一阈值（modules/312）：
    //   T = min(cap, base + (atk - atkRef) / atkDiv)；p_打歪 = clamp((1 - 血量比) / (1 - T), 0, 1)
    PANG_CLUMSY_FORMULA: { base: 0.10, atkRef: 30, atkDiv: 200, cap: 0.95 },
    MAX_ROUND: 35,
    HEX_INTERVAL: 3,
    // 精英出场人数骰（29battle-init 用，重定）：<0 出 3 人（已禁用）/ <0.05 出 2 人（5%）/
    //   <0.95 出 1 人（90%）/ 其余 0 人（5%）——即「九成必有 1 个，5% 两个，5% 一个都没有，不出三个」
    ELITE_COUNT_THRESHOLDS: [0, 0.05, 0.95],
    // 小昭形态骰（29battle-init 用）：默认 50% 为「小昭·姊」；图鉴选 xz 偏向姊、选 xm 偏向妹
    XIAO_ZHAO_SISTER_PROB: { default: 0.5, xz: 0.85, xm: 0.15 },
    // 弱精英混入率（29battle-init 用）：
    //   ① 明教侧——固定精英轮盘只留张无忌/韦一笑/小昭/谢逊，其余具名身份（杨逍/殷天正/寒离飒）按本率
    //      随机替换一个普通位混入正常阵容；② 六大派侧——何太冲/唐文亮同按本率锁定一处 M104 数字空位。
    //   两侧均「每局至多一名」，共用一个率值（老板拍板同值）
    WEAK_ELITE_MIX_RATE: 0.30,
    BASE_DODGE_FLY: 0.15,
    BASE_DODGE_GROUND: 0.05,
    DODGE_REBOUND_RATIO: 0.5,
    WARRIOR_BREAK_DEF: 2,
    // 战士破防分档表
    // 按目标防御值落档：defMax 为档位上限（null = 兜底档），reduce 破防量，chance 触发率（口径 1 = 100%）
    WARRIOR_BREAK_DEF_TIERS: [
        { defMax: 40,   reduce: 2, chance: null },   // 低防：概率 = 防御 × WARRIOR_BREAK_CHANCE_PER_DEF（比例，读点 ×100 回百分点域）
        { defMax: 50,   reduce: 3, chance: 1 },
        { defMax: 60,   reduce: 4, chance: 1 },
        { defMax: 70,   reduce: 5, chance: 1 },
        { defMax: 80,   reduce: 6, chance: 1 }
    ],
    // 防御 >80 之后一直延伸：每再多 10 点防御，100% 破防量 +1
    WARRIOR_BREAK_DEF_EXTEND: { fromDef: 80, baseReduce: 6, stepDef: 10, stepReduce: 1 },
    // 每点防御的破防概率（口径 1 = 100%：0.02 = 2%）
    WARRIOR_BREAK_CHANCE_PER_DEF: 0.02,
    RANGED_GROWTH_ATK: 2,
    FORTIFY_INCREMENT: 1,
    FORTIFY_CAP: 4,
    TOKEN_DROP_RATES: [0, 1.5, 2, 2.5, 4, 5.5, 6, 7], // 索引=关卡号，1.5→7 递增。统一口径：对齐 player/511 通关奖励的 10-02 定案表（此前两张表各修一半方向相反：core 头补0[0,0,1.5,...,6] vs 48 尾补7；统一后 s1 局内击杀也掉令1.5%，s7=7%）
    // 宝箱掉率三项：真源 content/001 dropRates（加载时覆盖），此处仅为「content 缺失」时的默认值，
    //   值必须与 content 一致；改数值请只改 content/001，别在这里改。
    CHEST_DROP_RATE: 0.2,          // 击杀掉率（%）：每次击杀独立掷
    CHEST_CLEAR_RATES: [0, 3, 4, 5, 6, 8, 8, 9],   // 通关掉率（%），索引 = 关卡号
    CHEST_FIRST_CLEAR_BONUS: 5,    // 首通额外加成（%）
    BUFF_DURATION: 4,
    BUFF_CHOICES: 3,
    BGM_LOCAL: 'assets/sfx_xinai.mp3',
    // BGM 曲目表：默认仅展示前两首；第三首为隐藏曲目（需弹窗标题连点 5 次解锁）
    BGM_TRACKS: [
        { id: 'bgm_a', name: '中国风武侠', file: 'assets/bgm-wuxia.mp3', volBoost: 1.0 },
        { id: 'bgm_b', name: 'China Chinese', file: 'assets/bgm-chinese.mp3', volBoost: 1.0 },
        { id: 'bgm_xinai', name: '心爱(隐藏)', file: 'assets/sfx_xinai.mp3', volBoost: 2.0 }
    ],
    SFX: {
        [ROLE_TYPES.RANGED]: 'assets/sfx_arrow.mp3',
        [ROLE_TYPES.FLYER]: 'assets/sfx_fly.mp3',
        [ROLE_TYPES.WARRIOR]: 'assets/sfx_melee.mp3'
    },
    get BUFFS() {
        if (buffsCache) return buffsCache;
        const b = getGameData().buffs;
        if (!b || !b.unity) return b;
        // 众志召唤池由 characters.summon 推导；其余 buff 配置原样透传
        buffsCache = { ...b, unity: { ...b.unity, recruitPool: getHeroPools().recruitPool } };
        return buffsCache;
    },
    BUFF_ROLE_REQUIREMENTS: {
        bloodthirst: ROLE_TYPES.WARRIOR,
        fortify: ROLE_TYPES.DEFENDER,
        meteorShower: ROLE_TYPES.RANGED,
        windAssault: ROLE_TYPES.FLYER
    },
    get XIAO_ZHAO_PERMANENT_BUFFS() {
        return getGameData().hexes.permanentBuffKeys;
    },
    get ELITE_POWER() {
        return getGameData().roster.elitePower;
    },
    get ELITE_RATE() {
        return getGameData().roster.eliteRate;
    },
    // 明教精英出场配置（name/m/role/flag/tier）——由 characters 推导（tier=boss/strong）
    get ELITE_CONFIGS() {
        return getHeroPools().eliteConfigs;
    },
    // 六大派精英身份 → 站位优先数组（{ flag: [优先级数组] }）——数据源 content.roster.enemyElitePos
    // 加新精英：若需要固定站位就在 content 加一行
    get ENEMY_ELITE_POS_FLAGS_MAP() {
        return getGameData().roster.enemyElitePos;
    },
    get NORMAL_POWER() {
        return getGameData().roster.normalPower;
    },
    get ENEMY_M() {
        return getHeroPools().enemyM;
    },
    // 池档（入池资格）与 ENEMY_M（数值档）分离；槽位筛池一律读本表，不再比对 ENEMY_M 的 m 值
    get ENEMY_POOL_TIER() {
        return getHeroPools().enemyPoolTier;
    },
    // 随机精英关（2026-11-13）：列在这的关卡从所有六大派具名精英里随机抽 N 人组队
    get RANDOM_ELITE_STAGES() {
        return getGameData().encounters.randomEliteStages;
    },
    get ENEMY_SQUADS() {
        return getGameData().encounters.enemySquads;
    },
    get ENEMY_POS_TEMPLATES() {
        return getGameData().encounters.enemyPosTemplates;
    },
    // 关卡阵容变体：encounters.squadVariants[stage] 存在时，330-battle-init 每局随机抽一组
    //   现有变体关：第 3 关（宋青书 / 胖远桥）、第 8 关（魔化谢逊+三渡 / 炎魔狮王+三渡）
    get ENCOUNTER_VARIANTS() {
        return getGameData().encounters.squadVariants;
    },
    ELITE_POS_PRIORITY: {
        [ROLE_TYPES.WARRIOR]: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        [ROLE_TYPES.DEFENDER]: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        [ROLE_TYPES.FLYER]: [1, 2, 3, 4, 5, 6, 7, 8, 9],
        [ROLE_TYPES.RANGED]: [7, 8, 9, 4, 5, 6, 1, 2, 3]
    },
    // 六大派精英站位优先表已数据化到 content.roster.enemyElitePos（getter = ENEMY_ELITE_POS_FLAGS_MAP）
    // 未命中身份时的兜底表
    ENEMY_ELITE_POS_FALLBACK: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    XUANMING_EXTRA_M: 104,            // 第 5 关玄冥二老齐出时额外补的普通兵 M 值
    // 关卡补员规则表（原则1 数据化，2026-12-17）：关卡=stage 且 requireNames 全员在场 → 额外补 1 名 extraM 档普通兵。
    //   modules/330 只按本表执行，不再写死关卡号/人名；新增同类补员规则在此加一行即可（不改 330）。
    get STAGE_EXTRA_RECRUITS() {
        return [{ stage: 5, requireNames: ['鹿杖客', '鹤笔翁'], extraM: this.XUANMING_EXTRA_M }];
    },

    // ── 参数体系收敛批 3：战斗通用规则常量 ──
    // 红血唯一定义：血条变红 / 残血光环判据 / 圣火令可用门槛 全部引用本值（2026-11-20 拍板，禁止再各写一份）
    LOW_HP_THRESHOLD: 0.4,
    EXEC_THRESHOLD: 0.10,                  // 战士斩杀阈值（03）
    EXEC_THRESHOLD_BLOODTHIRST: 0.15,      // 嗜血状态下战士斩杀阈值（03）
    HORSE_M: 15,                           // 拒马单位预算 M（05 spawnHorse）
    HOT_BLOOD_CRIT_INTERVAL: 3,            // 热血奋战双倍吸血间隔（04）
    DEF_WAVE_THRESHOLD: 7,                 // 攻击波动「防御波动」台词阈值（12，defVar + hpBonus 达标）

    SPIDER_MIND_CONTROL_CHANCE: 0.20,      // 永久惑心误伤概率（27）
    ZHANG_NEAR_ATK_LIMIT: 3,               // 张无忌近战次数上限（融会贯通，27 / 03）
    ZHANG_RONGHUI_RATIO: 0.8,              // 融会贯通真伤系数：|目标攻 − 目标防| × 本系数（2026-11-19 由「攻+防 × 0.5」改差值口径）
    HEAL_REDUCE_MULT: 0.67,                // 全局禁疗/抑疗统一乘数（=减疗 33%）：寒毒/玄冥毒/蹦寒毒/杨逍截脉/拼命弟子共用此单一真源（2026-11-21 由 XUANMING_POISON_HEAL_REDUCE 改名）
    ZHANG_EXCLUSIVE_CHANCE: 0.2,           // 【已废弃 2026-11-17】原「开局专属三选一弹窗出现概率」。
                                           //   老板改口径：专属与普通海克斯等概率进普通池、任何回合都能抽到，
                                           //   不再有开局弹窗与独立概率。保留键名只为防旧引用报错，勿再使用。
    MASTERY_FULL_BONUS_LAYERS: 2,          // 小昭全精通后额外加的层数（20）

    get ELITE_POOL() {
        return getHeroPools().enemyElitePool;
    },
    // V6.9.30：六大派额外混入三档名单迁入 content encounters.weakElitePools（唯一数据源）
    get SIX_SECTS_WEAK_ELITE_POOLS() {
        return getGameData().encounters.weakElitePools;
    },
    // V6.9.31：三渡阵型（正三角/枯禅倒三角）名单、站位、职业映射迁入 content encounters.sanDuLayouts
    get SAN_DU_LAYOUTS() {
        return getGameData().encounters.sanDuLayouts;
    },
    // V6.9.32：明教带技能普通兵池（M100 档补位）与机制弟子四选一名单迁入 content encounters
    get MING_SPECIAL_M100() {
        return getGameData().encounters.mingSpecialM100;
    },
    get DISCIPLE_NAMES() {
        return getGameData().encounters.discipleNames;
    },
    // V6.9.33：无名杂兵补名的五门派弟子名迁入 content encounters.fallbackDiscipleNames（顺序不变）
    get FALLBACK_DISCIPLE_NAMES() {
        return getGameData().encounters.fallbackDiscipleNames;
    }
    // 精英技能参数在 gameData.characters.*.mechanics，读取统一走 getSkillParams（缺失即配置错误，调用方 throw）
};

const STATE = { IDLE: 'IDLE', RUNNING: 'RUNNING', PAUSED: 'PAUSED', GAMEOVER: 'GAMEOVER' };

export { CONFIG, STATE };