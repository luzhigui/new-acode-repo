// tools/8054-architecture-dossier.mjs — 角色机制档案 + type handler 终态分类表（只读信息工具，不是门禁）
// 预估字节数：约 10.5 KB
// V1.1.1 | 2027-01-02 第十九批：新增 --strict 开关（配合 --effects/--state 未登记时 exit 1，供 pre-commit/CI 门禁固定调用；不带 --strict 保持只告警）
// V1.1.0 | 2027-01-01 P3：--effects/--state 优先读 core/263 效果实例登记目录与 core/264 state 字段登记表（元数据真源），
//   源码正则只做引用位置兜底；未登记只告警不拦；旧表格列/JSON 字段保持兼容。
// V1.0.0 | 2026-12-29 架构持续优化 1+2：输入角色名输出「内容声明 / 积木 / 技能卡 / 出现文件」总览；
//   --handlers 输出 core/219 剩余 29 个 type handler 的终态归属分类；--json 输出机器可读结果。
// 用法：
//   node tools/8054-architecture-dossier.mjs 张无忌
//   node tools/8054-architecture-dossier.mjs --handlers
//   node tools/8054-architecture-dossier.mjs --state
//   node tools/8054-architecture-dossier.mjs --effects
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

// 登记面元数据加载：读单一真源文件后用 data URL 动态 import（避免 Node 对无 type:module 的 .js 反复告警）。
const registryModuleCache = new Map();
async function loadRegistryModule(relPath) {
    if (registryModuleCache.has(relPath)) return registryModuleCache.get(relPath);
    try {
        const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
        const mod = await import(`data:text/javascript;base64,${Buffer.from(src, 'utf8').toString('base64')}`);
        registryModuleCache.set(relPath, mod);
        return mod;
    } catch (err) {
        console.error(`⚠ 登记表加载失败 ${relPath}：${err.message}`);
        registryModuleCache.set(relPath, null);
        return null;
    }
}

const catalogMod = await loadRegistryModule('core/263-effect-instance-catalog.js');
const stateRegistryMod = await loadRegistryModule('core/264-state-field-registry.js');
const EFFECT_CATALOG = catalogMod && catalogMod.EFFECT_INSTANCE_CATALOG ? catalogMod.EFFECT_INSTANCE_CATALOG : null;
const STATE_FIELD_REGISTRY = stateRegistryMod && stateRegistryMod.STATE_FIELD_REGISTRY ? stateRegistryMod.STATE_FIELD_REGISTRY : null;
const STATE_OWNER_LABELS = (stateRegistryMod && stateRegistryMod.STATE_FIELD_OWNER_LABELS) || {};
const STATE_RESET_LABELS = (stateRegistryMod && stateRegistryMod.STATE_FIELD_RESET_LABELS) || {};

const gd = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', '001-game-data.json'), 'utf8'));
const chars = gd.characters || {};
const names = Object.keys(chars);

const DIRS = ['core', 'modules', 'ui', 'player', 'render', 'fx'];
const srcFiles = [];
for (const dir of DIRS) {
    const p = path.join(ROOT, dir);
    if (!fs.existsSync(p)) continue;
    for (const f of fs.readdirSync(p).filter(x => x.endsWith('.js'))) {
        srcFiles.push({ file: `${dir}/${f}`, src: fs.readFileSync(path.join(p, f), 'utf8') });
    }
}

function parseCards() {
    const cards = [];
    for (const { file, src } of srcFiles) {
        let idx = 0;
        while ((idx = src.indexOf('registerAbilityCard(', idx)) >= 0) {
            const seg = src.slice(idx, idx + 4000);
            const id = (seg.match(/\bid\s*:\s*['"]([^'"]+)['"]/) || [])[1] || '(未命名)';
            let owner = (seg.match(/owner\s*:\s*['"]([^'"]+)['"]/) || [])[1] || '';
            if (!owner) {
                const ref = seg.match(/owner\s*:\s*([A-Za-z_$][\w$]*)\s*\.\s*name/);
                if (ref) {
                    const constRe = new RegExp(`const\\s+${ref[1]}\\s*=\\s*\\{[\\s\\S]{0,400}?name\\s*:\\s*['"]([^'"]+)['"]`);
                    owner = (src.match(constRe) || [])[1] || '';
                }
            }
            const label = (seg.match(/label\s*:\s*['"]([^'"]+)['"]/) || [])[1] || '';
            const mechanicType = (seg.match(/mechanicType\s*:\s*['"]([^'"]+)['"]/) || [])[1] || '';
            cards.push({ id, owner, label, mechanicType, file });
            idx += 'registerAbilityCard('.length;
        }
    }
    return cards;
}

function parseHandlers() {
    const out = [];
    for (const { file, src } of srcFiles) {
        const re = /registerMechanicHandler\(MECHANIC_TYPES\.([A-Z_0-9]+)/g;
        let m;
        while ((m = re.exec(src))) {
            const line = src.slice(0, m.index).split('\n').length;
            out.push({ type: m[1], file, line });
        }
    }
    return out;
}

// 终态分类表：不追求 100% 卡化；专属复杂机制归舞台/卡，通用管线留 type。
const HANDLER_TARGET = {
    // 通用管线 / 参数化机制（跨角色共用或已是纯数据参数化）
    DOT_TICK: ['通用管线', 'DOT 结算原语，由 stateKey/factKey 参数化'],
    DAMAGE_REFLECT: ['通用管线', '反伤护盾，由 reflectRatio/defDown 参数化'],
    STAT_ABSORB: ['通用管线', '属性吸收，参数化机制'],
    LINK_ATTACK: ['通用管线', '联动攻击管线'],
    FOLLOW_ATTACK: ['通用管线', '追击管线'],
    CHAIN_CLAW: ['通用管线', '锁链爪管线'],
    MONK_FIXED_BUFF: ['通用管线', '少林固定增益'],
    TAIJI_PUSH: ['通用管线', '太极推人'],
    SHAOLIN_YI_JIN: ['通用管线', '少林易筋'],
    KONGTONG_QI_SHANG: ['通用管线', '崆峒七伤'],
    EMEI_SWORD_INTENT: ['通用管线', '峨眉剑意'],
    KU_LIAN: ['通用管线', '苦练累计'],
    XIN_HUN: ['通用管线', '心魂标记'],
    XING_FEN: ['通用管线', '兴奋状态'],
    YUANZHEN_REVEAL: ['通用管线', '元真显形'],
    BAG_TRAP: ['通用管线', '布袋陷阱，数据驱动'],
    PHANTOM_DISGUISE: ['通用管线', '幻影伪装'],
    STEAL_SKILL: ['通用管线', '偷学技能管线'],
    WU_CHI: ['通用管线', '无忌专属通用管线'],
    ANTI_POISON: ['通用管线', '防化解毒，数据驱动'],
    DESPERATE: ['通用管线', '拼命弟子，数据驱动'],
    // 专属复杂舞台 / 技能卡候选（改卡不改核心）
    CRAZY: ['专属舞台/卡', '周颠癫传导，多段状态舞台'],
    SUMMON_BENGBENG: ['专属舞台/卡', '召唤蹦蹦，跨回合召唤舞台'],
    HU_QING_NIU_FIELD: ['已迁技能卡', '2026-12-29 迁为 huQingNiu.jianSiBuJiu（mechanicType 接管）'],
    KONG_WEN_FIRE: ['专属舞台/卡', '空闻业火焚身多阶段'],
    BAN_SHU_XIAN_POISON: ['专属舞台/卡', '半熟仙毒专属流程'],
    BLAZE_LION_KING: ['已迁技能卡', '2026-12-29 迁为 blazeLionKing.jinGangLock（mechanicType 接管）'],
    DEMON_XIEXUN: ['专属舞台/卡', '魔化谢逊魔王舞台'],
    KONG_XING_CLAW: ['已迁技能卡', '2026-12-29 迁为 kongXing.yiWuHuiYou（mechanicType 接管）'],
    // 伴侣/特殊单位内部机制
    CRAZY_PENDING: ['专属舞台/卡', '占位']
};

function cardOf(name) { return parseCards().filter(c => c.owner === name); }

function roleDossier(name) {
    const ch = chars[name];
    if (!ch) return null;
    const mechs = Array.isArray(ch.mechanics) ? ch.mechanics : [];
    const skills = ch.skills && typeof ch.skills === 'object' ? Object.keys(ch.skills) : [];
    const mechanics = mechs.map(m => ({
        type: m && m.type ? m.type : '',
        blocks: m && Array.isArray(m.blocks) ? m.blocks.map(b => b.key).filter(Boolean) : [],
        targetRule: m && m.targetRule ? m.targetRule : '',
        hasLegacyInner: !!(m && ['onHitEffects', 'beforeDamageEffects', 'attributeMods', 'dodgeRules'].some(k => Array.isArray(m[k]) && m[k].length > 0))
    }));
    const cards = cardOf(name);
    const files = srcFiles.filter(x => x.src.includes(`'${name}'`) || x.src.includes(`"${name}"`)).map(x => x.file);
    return {
        name,
        skills,
        mechanics,
        cards,
        files,
        energyUlt: srcFiles.filter(x => /registerEnergyUlt\s*\(/.test(x.src) && (x.src.includes(name) || x.file.includes('373'))).map(x => x.file)
    };
}

function collectEffectKinds() {
    const map = new Map();
    const push = (kind, loc) => {
        if (!kind || kind.includes("'") || kind.includes('"')) return;
        if (!map.has(kind)) map.set(kind, []);
        const arr = map.get(kind);
        if (!arr.includes(loc)) arr.push(loc);
    };
    const poisonMap = {};
    const c248 = srcFiles.find(x => x.file.includes('248-effect-instances'));
    if (c248) {
        const pm = c248.src.match(/POISON_KIND_BY_STATE_KEY\s*=\s*\{([\s\S]*?)\}/);
        if (pm) {
            for (const m of pm[1].matchAll(/(_\w+)\s*:\s*['"]([^'"]+)['"]/g)) poisonMap[m[1]] = m[2];
        }
    }
    for (const { file, src } of srcFiles) {
        const consts = {};
        for (const cm of src.matchAll(/(?:const|let)\s+([A-Z][A-Z0-9_]*)\s*=\s*['"]([^'"]+)['"]/g)) consts[cm[1]] = cm[2];
        const lineOf = (idx) => `${file}:${src.slice(0, idx).split('\n').length}`;
        for (const m of src.matchAll(/(?:addEffectInstance|getEffectInstance|updateEffectInstance|removeEffectInstance|hasEffectInstance)\s*\(\s*[^,]+,\s*['"]([^'"]+)['"]/g)) {
            push(m[1], lineOf(m.index));
        }
        for (const m of src.matchAll(/(?:addEffectInstance|getEffectInstance|updateEffectInstance|removeEffectInstance|hasEffectInstance)\s*\(\s*[^,]+,\s*([A-Z][A-Z0-9_]*)\s*[,)]/g)) {
            if (consts[m[1]]) push(consts[m[1]], lineOf(m.index));
        }
        for (const m of src.matchAll(/registerEffectBehavior\s*\(\s*['"]([^'"]+)['"]/g)) {
            push(m[1], lineOf(m.index));
        }
        for (const m of src.matchAll(/(?:getPoisonPayload|setPoisonPayload)\s*\(\s*[^,]+,\s*['"](_\w+)['"]/g)) {
            if (poisonMap[m[1]]) push(poisonMap[m[1]], lineOf(m.index));
        }
        for (const m of src.matchAll(/getPoisonPayload|setPoisonPayload/g)) {
            if (poisonMap[m[0]]) push(poisonMap[m[0]], lineOf(m.index));
        }
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length).map(([kind, refs]) => ({ kind, refs }));
}

function collectStateFields() {
    const counter = new Map();
    for (const { src } of srcFiles) {
        const re = /\.state\.(_[A-Za-z0-9_]+)\s*=(?!=)|\.state\.(_[A-Za-z0-9_]+)\b/g;
        let m;
        while ((m = re.exec(src))) {
            const key = m[1] || m[2];
            const rec = counter.get(key) || { key, reads: 0, writes: 0 };
            if (m[1]) rec.writes++; else rec.reads++;
            counter.set(key, rec);
        }
    }
    return [...counter.values()].sort((a, b) => (b.writes + b.reads) - (a.writes + a.reads));
}

function printRole(d) {
    console.log(`══ 角色机制档案：${d.name} ══`);
    console.log(`技能键（${d.skills.length}）：${d.skills.join('、') || '无'}`);
    if (!d.mechanics.length) console.log('内容机制：无（纯数据白板或仅技能参数）');
    d.mechanics.forEach((m, i) => {
        const bits = [];
        if (m.type) bits.push(`type=${m.type}`);
        if (m.blocks.length) bits.push(`blocks=${m.blocks.join('+')}`);
        if (m.targetRule) bits.push(`targetRule=${m.targetRule}`);
        if (m.hasLegacyInner) bits.push('⚠旧内层效果数组');
        console.log(`机制[${i}]：${bits.join(' · ') || '（仅参数/文案）'}`);
    });
    if (d.cards.length) d.cards.forEach(c => console.log(`技能卡：${c.id}（${c.label || '无标题'}）@ ${c.file}${c.mechanicType ? ` · mechanicType=${c.mechanicType}` : ''}`));
    else console.log('技能卡：无');
    console.log(`涉及源码文件（${d.files.length}）：${d.files.join('、') || '无'}`);
}

const args = process.argv.slice(2);
const json = args.includes('--json');

if (args.includes('--handlers')) {
    const handlers = parseHandlers();
    const rows = handlers.map(h => {
        const hit = HANDLER_TARGET[h.type] || ['未分类', '新出现 handler，请补终态分类'];
        return { type: h.type, category: hit[0], reason: hit[1], file: h.file, line: h.line };
    }).filter(r => r.type !== 'CRAZY_PENDING');
    if (json) {
        console.log(JSON.stringify(rows, null, 2));
    } else {
        console.log(`type handler 终态分类表（共 ${rows.length} 个）`);
        console.log('类型\t终态归属\t位置\t说明');
        for (const r of rows) console.log(`${r.type}\t${r.category}\t${r.file}:${r.line}\t${r.reason}`);
        const unknown = rows.filter(r => r.category === '未分类');
        if (unknown.length) { console.error(`⚠ 未分类 handler ${unknown.length} 个`); process.exitCode = 1; }
    }
} else if (args.includes('--effects')) {
    const kinds = collectEffectKinds();
    const catalog = EFFECT_CATALOG || {};
    const rows = kinds.map(k => {
        const meta = catalog[k.kind] || null;
        return {
            kind: k.kind,
            refs: k.refs,
            registered: !!meta,
            owner: meta ? meta.owner : null,
            fields: meta ? meta.fields : null,
            lifecycle: meta ? meta.lifecycle : null,
            badge: meta ? meta.badge : null,
            summary: meta ? meta.summary : null
        };
    });
    const missing = rows.filter(r => !r.registered).map(r => r.kind);
    const scanned = new Set(rows.map(r => r.kind));
    const extra = Object.keys(catalog).filter(k => !scanned.has(k));
    if (json) {
        console.log(JSON.stringify(rows, null, 2));
    } else {
        console.log(`core/248 效果实例 kind 使用清单（${rows.length} 个）`);
        console.log('kind\t引用数\t位置（前 6 处）\t归属\t关键字段\t持续/清理\t徽章');
        for (const k of rows) {
            const fields = Array.isArray(k.fields) && k.fields.length ? k.fields.join(',') : '-';
            console.log(`${k.kind}\t${k.refs.length}\t${k.refs.slice(0, 6).join('、')}\t${k.owner || '未登记'}\t${fields}\t${k.lifecycle || '-'}\t${k.badge || '-'}`);
        }
        const registeredCount = rows.length - missing.length;
        console.log(`登记覆盖：${registeredCount}/${rows.length}（core/263-effect-instance-catalog.js）${missing.length ? ` · 未登记 ${missing.length} 个` : ''}`);
    }
    if (missing.length) {
        console.error(`⚠ 未登记效果实例 kind ${missing.length} 个：${missing.join('、')}（请补 core/263-effect-instance-catalog.js；${args.includes('--strict') ? 'strict 模式拦截' : '只告警不拦截'}）`);
        if (args.includes('--strict')) process.exitCode = 1;
    }
    if (!EFFECT_CATALOG && args.includes('--strict')) process.exitCode = 1;
    if (!EFFECT_CATALOG) console.error('⚠ 未加载 core/263-effect-instance-catalog.js，已按未登记展示');
    else if (extra.length) console.error(`⚠ 登记表有 ${extra.length} 个 kind 未被源码扫描命中：${extra.join('、')}`);
} else if (args.includes('--state')) {
    const rows = collectStateFields().map(r => {
        const meta = (STATE_FIELD_REGISTRY || {})[r.key] || null;
        return {
            key: r.key,
            reads: r.reads,
            writes: r.writes,
            registered: !!meta,
            owner: meta ? meta.owner : null,
            ownerLabel: meta ? (STATE_OWNER_LABELS[meta.owner] || meta.owner) : null,
            reset: meta ? meta.reset : null,
            resetLabel: meta ? (STATE_RESET_LABELS[meta.reset] || meta.reset) : null,
            writer: meta ? meta.writer : null,
            type: meta ? meta.type : null,
            default: meta ? meta.default : null,
            summary: meta ? meta.summary : null
        };
    });
    const missing = rows.filter(r => !r.registered).map(r => r.key);
    const scannedKeys = new Set(rows.map(r => r.key));
    const extra = Object.keys(STATE_FIELD_REGISTRY || {}).filter(k => !scannedKeys.has(k));
    if (json) console.log(JSON.stringify(rows, null, 2));
    else {
        console.log(`state._ 字段使用清单（${rows.length} 个字段；按总引用降序）`);
        console.log('字段\t写\t读\t归属\t重置周期\t唯一写出口\t登记');
        for (const r of rows) console.log(`${r.key}\t${r.writes}\t${r.reads}\t${r.ownerLabel || '未登记'}\t${r.resetLabel || '-'}\t${r.writer || '-'}\t${r.registered ? '✓' : '✗'}`);
        const registeredCount = rows.length - missing.length;
        console.log(`登记覆盖：${registeredCount}/${rows.length}（core/264-state-field-registry.js）${missing.length ? ` · 未登记 ${missing.length} 个` : ''}`);
    }
    if (missing.length) {
        console.error(`⚠ 未登记 state._ 字段 ${missing.length} 个：${missing.join('、')}（请补 core/264-state-field-registry.js；${args.includes('--strict') ? 'strict 模式拦截' : '只告警不拦截'}）`);
        if (args.includes('--strict')) process.exitCode = 1;
    }
    if (!STATE_FIELD_REGISTRY && args.includes('--strict')) process.exitCode = 1;
    if (!STATE_FIELD_REGISTRY) console.error('⚠ 未加载 core/264-state-field-registry.js，已按未登记展示');
    else if (extra.length) console.error(`⚠ 登记表有 ${extra.length} 个字段当前未被源码扫描命中：${extra.join('、')}`);
} else if (args.includes('--summary')) {
    const handlers = parseHandlers();
    const classified = handlers.filter(h => HANDLER_TARGET[h.type]);
    const cards = parseCards();
    const kinds = collectEffectKinds();
    const stateRows = collectStateFields();
    const catalogCount = EFFECT_CATALOG ? Object.keys(EFFECT_CATALOG).length : 0;
    const catalogCovered = EFFECT_CATALOG ? kinds.filter(k => !!EFFECT_CATALOG[k.kind]).length : 0;
    const stateRegistryCount = STATE_FIELD_REGISTRY ? Object.keys(STATE_FIELD_REGISTRY).length : 0;
    const stateCovered = STATE_FIELD_REGISTRY ? stateRows.filter(r => !!STATE_FIELD_REGISTRY[r.key]).length : 0;
    const summary = {
        characters: names.length,
        abilityCards: cards.length,
        typeHandlers: handlers.length,
        classifiedHandlers: classified.length,
        effectInstanceKinds: kinds.length,
        effectCatalogRegistered: catalogCovered,
        effectCatalogTotal: catalogCount,
        stateFields: stateRows.length,
        stateFieldRegistryRegistered: stateCovered,
        stateFieldRegistryTotal: stateRegistryCount
    };
    if (json) console.log(JSON.stringify(summary, null, 2));
    else console.log(`架构总览：角色 ${summary.characters} · 技能卡 ${summary.abilityCards} · type handler ${summary.typeHandlers}（已分类 ${summary.classifiedHandlers}）· 效果实例 kind ${summary.effectInstanceKinds}（登记 ${summary.effectCatalogRegistered}/${summary.effectCatalogTotal}）· state 字段 ${summary.stateFields}（登记 ${summary.stateFieldRegistryRegistered}/${summary.stateFieldRegistryTotal}）`);
} else {
    const target = args.find(a => !a.startsWith('--'));
    if (target) {
        const d = roleDossier(target);
        if (!d) { console.error(`未找到角色：${target}`); process.exit(1); }
        if (json) console.log(JSON.stringify(d, null, 2)); else printRole(d);
    } else {
        const cards = parseCards();
        console.log(`角色机制档案索引（${names.length} 个角色，技能卡 ${cards.length} 张）`);
        for (const n of names) {
            const d = roleDossier(n);
            const tags = [];
            if (d.mechanics.some(m => m.type)) tags.push('type');
            if (d.mechanics.some(m => m.blocks.length)) tags.push('blocks');
            if (d.cards.length) tags.push('card');
            if (!tags.length && !d.skills.length) tags.push('白板');
            console.log(`${n}\t${tags.join('+') || 'skill参数'}\t${d.files.length} 文件`);
        }
        console.log('用法：node tools/8054-architecture-dossier.mjs <角色名> | --handlers | --state | --effects | --summary [--json]');
    }
}