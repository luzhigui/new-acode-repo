// tools/8044-declarative-coverage.mjs — 声明式角色覆盖统计（只读信息工具，不是门禁）
// 预估字节数：约 2.6 KB
// V1.0.0 | 2026-12-26 主梁 3：统计 91 个角色里有多少已经「只靠 content 声明」驱动（mechanics 条目 / 效果积木 blocks），
//   以及有多少由 core/247 技能卡接管（mechanicType 声明归属），用于跟踪「内容积木化」进度。
// 用法：node tools/8044-declarative-coverage.mjs [--json]
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const gd = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', '001-game-data.json'), 'utf8'));
const chars = gd.characters || {};
const names = Object.keys(chars);

function readDir(dir) {
    return fs.readdirSync(path.join(ROOT, dir)).filter(f => f.endsWith('.js')).map(f => fs.readFileSync(path.join(ROOT, dir, f), 'utf8'));
}
const moduleSrc = [...readDir('modules'), ...readDir('core')].join('\n');

// 技能卡 owner 名单（registerAbilityCard({ ... owner: '角色名' ... })）
const cardOwners = new Set();
for (const mm of moduleSrc.matchAll(/registerAbilityCard\s*\(\s*\{[\s\S]{0,800}?owner\s*:\s*['"]([^'"]+)['"]/g)) {
    cardOwners.add(mm[1]);
}

let withMechanics = 0, withBlocks = 0, withType = 0, withCard = 0;
const bare = [];
const blockChars = [];
for (const name of names) {
    const ch = chars[name] || {};
    const mechs = Array.isArray(ch.mechanics) ? ch.mechanics : [];
    const hasMech = mechs.length > 0;
    const hasBlocks = mechs.some(m => m && Array.isArray(m.blocks) && m.blocks.length > 0);
    const hasType = mechs.some(m => m && typeof m.type === 'string' && m.type);
    const hasCard = cardOwners.has(name);
    if (hasMech) withMechanics++;
    if (hasBlocks) { withBlocks++; blockChars.push(name); }
    if (hasType) withType++;
    if (hasCard) withCard++;
    if (!hasMech && !hasCard) bare.push(name);
}

const total = names.length;
const covered = names.filter(n => {
    const mechs = (chars[n] && chars[n].mechanics) || [];
    return (Array.isArray(mechs) && mechs.length > 0) || cardOwners.has(n);
}).length;

const report = {
    total,
    withMechanics,
    withBlocks,
    withType,
    withCard,
    covered,
    uncovered: bare.length,
    blockChars,
    uncoveredNames: bare
};

if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
} else {
    console.log(`声明式角色覆盖：${covered}/${total}（mechanics 声明 ${withMechanics} · 其中带 type ${withType} · 效果积木 blocks ${withBlocks} · 技能卡 owner ${withCard}）`);
    console.log(`尚未声明且未挂技能卡：${bare.length} 个${bare.length ? ' → ' + bare.slice(0, 12).join('、') + (bare.length > 12 ? ' 等' : '') : ''}`);
    if (blockChars.length) console.log(`已用效果积木的角色：${blockChars.join('、')}`);
}