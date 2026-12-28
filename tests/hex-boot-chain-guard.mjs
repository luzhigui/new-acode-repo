export const VER = 'tests/hex-boot-chain-guard.mjs V1.0.1';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const MIN_SISTER_KEYS = 12;
const MIN_BROTHER_KEYS = 9;
const NEED_MARKERS = ['getSkillParams', 'getSisterHexEnhance', 'getBrokerHexEnhance', 'getBrotherHexEnhance', 'initBattleTeams', 'createRoundStepper'];
const problems = [];
const notes = [];
function walk(dir, out) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (ent.name === 'node_modules' || ent.name === '.mut' || ent.name === '.git') continue;
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(p, out);
        else if (/\.(mjs|js|html)$/.test(ent.name)) out.push(p);
    }
    return out;
}
const P201 = path.join(root, 'content/002-hex-enhance.json');
const P200 = path.join(root, 'content/001-game-data.json');
let hex = null;
if (!fs.existsSync(P201)) {
    problems.push('⓪ content/002-hex-enhance.json 不存在 —— 小昭.hexEnhance 已迁出 200，这份文件是唯一真值，丢了游戏起不来');
} else {
    try {
        hex = JSON.parse(fs.readFileSync(P201, 'utf8'));
    } catch (e) {
        problems.push(`⓪ content/002-hex-enhance.json 解析失败: ${e.message}`);
    }
}
if (hex) {
    const sisterKeys = Object.keys(hex.sister || {});
    const brotherKeys = Object.keys(hex.brother || {});
    if (!sisterKeys.length) problems.push('⓪ 201 缺 sister 段（或为空）—— getSkillParams(小昭,hexEnhance) 会直接抛错');
    if (!brotherKeys.length) problems.push('⓪ 201 缺 brother 段（或为空）—— 妹永久海克斯全线回落普通版');
    if (sisterKeys.length && sisterKeys.length < MIN_SISTER_KEYS) problems.push(`⓪ sister 段键数 ${sisterKeys.length} < 棘轮下限 ${MIN_SISTER_KEYS}（只许升不许降）`);
    if (brotherKeys.length && brotherKeys.length < MIN_BROTHER_KEYS) problems.push(`⓪ brother 段键数 ${brotherKeys.length} < 棘轮下限 ${MIN_BROTHER_KEYS}（只许升不许降）`);
    notes.push(`⓪ 201 段键数：sister ${sisterKeys.length} / brother ${brotherKeys.length}（下限 ${MIN_SISTER_KEYS} / ${MIN_BROTHER_KEYS}）`);
}
try {
    const g200 = JSON.parse(fs.readFileSync(P200, 'utf8'));
    if (Object.prototype.hasOwnProperty.call(g200, 'hexEnhance')) {
        problems.push('⓪ content/001-game-data.json 仍留着 hexEnhance 副本 —— 迁移必须净，两份真值必然漂移');
    } else {
        notes.push('⓪ 200 已无 hexEnhance 副本（迁移干净，201 是唯一真值）');
    }
} catch (e) {
    problems.push(`⓪ content/001-game-data.json 解析失败: ${e.message}`);
}
const scanDirs = [path.join(root, 'tests'), path.join(root, 'ui'), path.join(root, 'tools')];
const NEED_MARKER_RE = new RegExp('(?:' + NEED_MARKERS.map(m => m + '\\s*\\(').join('|') + ')');
const gaps = [];
let scanned = 0;
for (const d of scanDirs) {
    if (!fs.existsSync(d)) continue;
    for (const f of walk(d, [])) {
        const src = fs.readFileSync(f, 'utf8');
        if (!/loadGameData\s*\(/.test(src)) continue;
        const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
        if (!NEED_MARKER_RE.test(code)) continue; // 只读 getGameData 的（157/170 那类）不消费 hex，豁免
        scanned += 1;
        if (!/loadHexEnhanceData/.test(src)) gaps.push(path.relative(root, f));
    }
}
if (gaps.length) {
    problems.push(`① 启动链缺口 ${gaps.length} 处（有 loadGameData 且消费 hexEnhance/战局，却没有 loadHexEnhanceData）: ${gaps.join(' / ')}`);
} else {
    notes.push(`① 启动链成对，扫描 ${scanned} 个消费方，缺口 0`);
}
globalThis.fetch = async (url) => {
    const p = fileURLToPath(new URL(url));
    return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
};
const cfg = await import('../core/201-config-5v5.js');
await cfg.loadGameData();
await cfg.loadHexEnhanceData();
try {
    const sister = cfg.getSkillParams('小昭', 'hexEnhance');
    if (!sister || typeof sister !== 'object' || !Object.keys(sister).length) problems.push('② getSkillParams(小昭,hexEnhance) 返回空 —— 201 没真正接上');
    else notes.push(`② 运行期实证：sister 段 ${Object.keys(sister).length} 键可取`);
} catch (e) {
    problems.push(`② getSkillParams(小昭,hexEnhance) 抛错（启动链没跟上迁移）: ${e.message}`);
}
if (!cfg.getSisterHexEnhance('cloudBody')) problems.push('② getSisterHexEnhance(cloudBody) 取不到 —— 姊强化云体参数空');
if (!cfg.getBrotherHexEnhance('cloudBody')) problems.push('② getBrotherHexEnhance(cloudBody) 取不到 —— 妹永久云体参数空');
for (const n of notes) console.log('  · ' + n);
if (problems.length) {
    console.log(`\n❌ 海克斯分库启动链守门失败：${problems.length} 条`);
    for (const p of problems) console.log('  ❌ ' + p);
    process.exit(1);
}
console.log('\n✅ 海克斯分库启动链守门通过：数据面净、启动链成对、运行期可取');
