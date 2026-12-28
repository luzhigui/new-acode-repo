// core/242-skill-desc.js — 技能说明占位符解析（真值映射 / 模板单位换算），从 core/201 拆出
// 预估字节数：约 5.9 KB（6052 字节）
// V1.0.0 | 2026-12-25 从 core/201-config-5v5.js 拆出文案解析；201 只负责加载数据并注入 gameData
let _gameData = null;
export function setSkillDescGameData(gd) { _gameData = gd; }

export const VER = 'core/242-skill-desc.js V1.0.0';

// ─────────────────────────────────────────────────────────────────────────
// 文案占位符 → 引擎真值出处
//
// 背景：skills.<键>.params 与 characters.<角色>.mechanics 曾各存一份同一个数（技能说明的
//   {占位符} 从前者取、引擎战斗从后者读），改一处另一处不跟 → 面板数字与实战漂移。
//   收口后：mechanics（引擎实际读的那份）仍是唯一真值；每个技能需要参与真值校验的字段
//   直接登记在 content/001-game-data.json 的 characters.<角色>.skills.<技能>.descTruth，
//   core 不再维护角色/技能名单，只负责按 mechanics 真实数据解析。
//
// 结构（content 内）：skillKey → { 占位符名: { type, field, scale } }
//   · type  = mechanics 里承载该数值的对象类型（顶层或有数组内层元素的 type）
//   · field = 该对象上承载数值的字段名
//   · scale = 换算口径：100 = 比例转百分数（0.12→12）；1 = 原样输出
export const DESC_TRUTH = {};

function rebuildDescTruth(gd) {
    for (const key of Object.keys(DESC_TRUTH)) delete DESC_TRUTH[key];
    for (const [character, ch] of Object.entries(gd?.characters || {})) {
        for (const [skillKey, skill] of Object.entries(ch?.skills || {})) {
            if (!skill || !skill.descTruth || typeof skill.descTruth !== 'object') continue;
            DESC_TRUTH[skillKey] = { character, fields: skill.descTruth };
        }
    }
}

/**
 * 在 mechanics 里按对象 type 找字段真值。
 * 先在顶层条目上找（type 与字段同层，如 chainClaw.baseDmg），再下钻各数组元素
 * （onHitEffects / beforeDamageEffects / dodgeRules 等，如 healMaxHpPct.pct）。
 * 找不到返回 undefined。**刻意不递归**进任意嵌套对象，避免误取 chainClaw.jealous 里的强化档同名字段。
 */
function getMechanicField(characterName, type, field) {
    const mechs = _gameData?.characters?.[characterName]?.mechanics || [];
    for (const m of mechs) {
        if (!m) continue;
        if (m.type === type && m[field] !== undefined) return m[field];
        for (const k of Object.keys(m)) {
            const arr = m[k];
            if (!Array.isArray(arr)) continue;
            for (const el of arr) {
                if (el && el.type === type && el[field] !== undefined) return el[field];
                // Q5：参数化效果已并轨 blocks（{ key, params:{kind,...} }），按 kind 兼容取字段
                if (el && el.params && el.params.kind === type && el.params[field] !== undefined) return el.params[field];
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

// 技能说明里的百分数占位符：由模板自描述决定单位——占位符紧跟 % 且参数为小数（|值|≤1）时按「1 = 100%」换算；
//   已直接写成 20/70 这类整数百分数的字段原样输出；倍率/点数/回合数不跟 % 原样输出，不再维护手工白名单。
function getSkillDesc(characterName, skillKey, jealous) {
    const ch = _gameData?.characters?.[characterName];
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
    return template.replace(/\{([\w.]+)\}/g, (match, key, offset) => {
        if (tier === 0) {
            const truth = resolveDescValue(characterName, skillKey, key);
            if (truth !== undefined) return truth;
        }
        // 点路径逐段下钻；单段直接取
        let val = params;
        for (const seg of key.split('.')) { val = val == null ? undefined : val[seg]; }
        if (val === undefined || val === null) return `{${key}}`;
        // 单位口径由模板自描述：数组 → 逐项换算拼 %；占位符紧跟 % 且为小数 → ×100；其余原样
        if (Array.isArray(val)) return val.map(v => (typeof v === 'number' && v < 1 ? Math.round(v * 1000) / 10 : v) + '%').join('→');
        const followedByPct = template.charAt(offset + match.length) === '%';
        if (followedByPct && typeof val === 'number' && Math.abs(val) <= 1) return String(Math.round(val * 1000) / 10);
        return val;
    });
}



export { rebuildDescTruth, getMechanicField, resolveDescValue, getSkillDesc };
