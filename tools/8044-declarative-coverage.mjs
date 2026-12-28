// tools/8044-declarative-coverage.mjs — 声明式角色覆盖统计（只读信息工具，不是门禁）
// 预估字节数：约 4.2 KB
// V1.2.0 | 2026-12-28 Q3：分列 纯数据白板 / 效果积木 / 技能卡 owner / 内层效果数组 / type handler / 未覆盖；主指标改为「声明化新机制（blocks ∪ 技能卡）覆盖的非白板角色数」，白板不再计入新机制成绩。
// V1.1.0 | 2026-12-26 主梁 3：① 修正覆盖口径——没有 skills 也没有 mechanics 的普通白板/召唤单位由 tags/role/fixedStats
//   纯数据驱动，计入「数据角色」，不算代码逻辑欠账；② 技能卡 owner 支持解析 `owner: XXX.name` 常量引用（如空见）。
//   覆盖 = mechanics 声明 ∪ 技能卡 owner ∪ 纯数据白板；欠账 = 有 skills 或 mechanics 但仍靠 hardcode 逻辑的角色。
// 用法：node tools/8044-declarative-coverage.mjs [--json]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const gd = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', '001-game-data.json'), 'utf8'));
const chars = gd.characters || {};
const names = Object.keys(chars);

const srcFiles = [];
for (const dir of ['modules', 'core']) {
    for (const f of fs.readdirSync(path.join(ROOT, dir)).filter(x => x.endsWith('.js'))) {
        srcFiles.push({ name: f, src: fs.readFileSync(path.join(ROOT, dir, f), 'utf8') });
    }
}

// 技能卡 owner 名单：直接字符串 + 常量引用（const X = { name: '角色' } ... owner: X.name）
const cardOwners = new Set();
for (const { src } of srcFiles) {
    let idx = 0;
    while ((idx = src.indexOf('registerAbilityCard(', idx)) >= 0) {
        const seg = src.slice(idx, idx + 4000);
        const direct = seg.match(/owner\s*:\s*['"]([^'"]+)['"]/);
        if (direct) {
            cardOwners.add(direct[1]);
        } else {
            const ref = seg.match(/owner\s*:\s*([A-Za-z_$][\w$]*)\s*\.\s*name/);
            if (ref) {
                const constRe = new RegExp(`const\\s+${ref[1]}\\s*=\\s*\\{[\\s\\S]{0,400}?name\\s*:\\s*['"]([^'"]+)['"]`);
                const cm = src.match(constRe);
                if (cm) cardOwners.add(cm[1]);
            }
        }
        idx += 'registerAbilityCard('.length;
    }
}

let withMechanics = 0, withBlocks = 0, withType = 0, withCard = 0, dataOnly = 0, withLegacyInner = 0, withTargetRule = 0;
const uncovered = [];
const blockChars = [];
const legacyInnerChars = [];
for (const name of names) {
    const ch = chars[name] || {};
    const mechs = Array.isArray(ch.mechanics) ? ch.mechanics : [];
    const skills = ch.skills && typeof ch.skills === 'object' ? Object.keys(ch.skills) : [];
    const hasMech = mechs.length > 0;
    const hasBlocks = mechs.some(m => m && Array.isArray(m.blocks) && m.blocks.length > 0);
    const hasType = mechs.some(m => m && typeof m.type === 'string' && m.type);
    const hasLegacyInner = mechs.some(m => m && ['onHitEffects','beforeDamageEffects','attributeMods','dodgeRules'].some(k => Array.isArray(m[k]) && m[k].length > 0));
    const hasTargetRule = mechs.some(m => m && m.targetRule);
    const hasCard = cardOwners.has(name);
    const hasSkills = skills.length > 0;
    if (hasMech) withMechanics++;
    if (hasBlocks) { withBlocks++; blockChars.push(name); }
    if (hasType) withType++;
    if (hasLegacyInner) { withLegacyInner++; legacyInnerChars.push(name); }
    if (hasTargetRule) withTargetRule++;
    if (hasCard) withCard++;
    const isDataOnly = !hasMech && !hasCard && !hasSkills;
    if (isDataOnly) dataOnly++;
    if (!hasMech && !hasCard && !isDataOnly) uncovered.push(name);
}

const total = names.length;
const covered = total - uncovered.length;
const nonWhiteboard = total - dataOnly;
const newMechanismCovered = names.filter(n => {
    const ch = chars[n] || {}; const mechs = Array.isArray(ch.mechanics) ? ch.mechanics : [];
    const skills = ch.skills && typeof ch.skills === 'object' ? Object.keys(ch.skills) : [];
    const isDataOnly = !mechs.length && !cardOwners.has(n) && !skills.length;
    return !isDataOnly && (cardOwners.has(n) || mechs.some(m => m && Array.isArray(m.blocks) && m.blocks.length > 0));
}).length;
const report = {
    total,
    covered,
    nonWhiteboard,
    newMechanismCovered,
    withMechanics,
    withBlocks,
    withType,
    withCard,
    withLegacyInner,
    withTargetRule,
    dataOnly,
    uncovered: uncovered.length,
    blockChars,
    legacyInnerChars,
    uncoveredNames: uncovered
};

if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
} else {
    console.log(`声明化新机制覆盖（blocks ∪ 技能卡，不含白板）：${newMechanismCovered}/${nonWhiteboard}`);
    console.log(`分列：纯数据白板 ${dataOnly} · 效果积木 ${withBlocks} · 技能卡 owner ${withCard} · 内层效果数组 ${withLegacyInner} · type handler ${withType} · 未覆盖 ${uncovered.length}（总角色 ${total}）`);
    console.log(`仍靠代码逻辑的角色：${uncovered.length} 个${uncovered.length ? ' → ' + uncovered.join('、') : ''}`);
    if (blockChars.length) console.log(`已用效果积木的角色（${blockChars.length}）：${blockChars.join('、')}`);
    if (legacyInnerChars.length) console.log(`仍用旧内层效果数组的角色：${legacyInnerChars.join('、')}`);
}
