#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/taunt-key-audit.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
export const SPECIAL_KEYS = {
    zhangNear: 'core/203-battle-utils.js getZhangNearTaunt',
    def: 'core/212-battle-attack-chain.js:283',
    hp: 'core/203-battle-utils.js（按 context 读，见体检迭代日志）',
};
export const REQUIRED_ROLES = ['战士', '防战', '远程', '飞行', '标枪', '蝴蝶', '蜘蛛'];
export function baseName(name) {
    if (typeof name !== 'string') return name;
    const i = name.indexOf('·');
    return i >= 0 ? name.slice(0, i) : name;
}
export function classifyKey(key, characters, roles, specialKeys = SPECIAL_KEYS, requiredRoles = REQUIRED_ROLES) {
    const chars = characters || {};
    const roleSet = new Set(roles || []);
    if (Object.prototype.hasOwnProperty.call(chars, key)) {
        return { key, kind: '角色直键', evidence: `content.characters.${key}` };
    }
    const base = baseName(key);
    if (base !== key && Object.prototype.hasOwnProperty.call(chars, base)) {
        return { key, kind: '·别名键', evidence: `baseHeroName(${key})→${base}` };
    }
    if (Object.prototype.hasOwnProperty.call(specialKeys, key)) {
        return { key, kind: '引擎特殊键', evidence: specialKeys[key] };
    }
    if (requiredRoles.includes(key)) {
        return { key, kind: '强制职业池键', evidence: roleSet.has(key) ? `assertTauntPools + content.role=${key}` : 'assertTauntPools（content 未见该 role 单位）' };
    }
    if (roleSet.has(key)) {
        return { key, kind: '职业池键(非强制)', evidence: `content.role=${key}（如炎魔走名字池）` };
    }
    return { key, kind: '未归类·待人工', evidence: '非角色/别名/特殊键/职业池，可能是删角色后的历史孤儿——请人工核' };
}
export function audit(taunts, characters, roles) {
    const rows = Object.keys(taunts || {}).map(k => classifyKey(k, characters, roles));
    const byKind = {};
    for (const r of rows) byKind[r.kind] = (byKind[r.kind] || 0) + 1;
    const tauntKeys = new Set(Object.keys(taunts || {}));
    const baseCovered = new Set([...tauntKeys].map(k => baseName(k)));
    const noTaunt = [];
    for (const name of Object.keys(characters || {})) {
        const c = characters[name];
        if (!c || !c.named) continue;
        if (tauntKeys.has(name) || baseCovered.has(name)) continue;
        noTaunt.push(name);
    }
    return { rows, byKind, noTaunt };
}
function selfCheck() {
    const chars = { 张无忌: { named: true }, 小昭: { named: true }, 反伤弟子: { named: true }, 某角色: { named: false } };
    const roles = ['战士', '远程', '炎魔'];
    const sp = { zhangNear: 'x', def: 'y', hp: 'z' };
    const req = ['战士', '远程'];
    const eq = (a, b, m) => { if (a !== b) throw new Error(`${m}: 得 ${a} 期望 ${b}`); };
    eq(classifyKey('张无忌', chars, roles, sp, req).kind, '角色直键', '①');
    eq(classifyKey('小昭·姊', chars, roles, sp, req).kind, '·别名键', '②');
    eq(classifyKey('zhangNear', chars, roles, sp, req).kind, '引擎特殊键', '③');
    eq(classifyKey('战士', chars, roles, sp, req).kind, '强制职业池键', '④');
    eq(classifyKey('炎魔', chars, roles, sp, req).kind, '职业池键(非强制)', '⑤');
    eq(classifyKey('孤儿甲', chars, roles, sp, req).kind, '未归类·待人工', '⑥');
    eq(classifyKey('某角色', chars, roles, sp, req).kind, '角色直键', '⑦ 非named也算角色直键(有台词键即正当)');
    const r = audit({ 张无忌: {}, 小昭·姊: {}, 战士: {}, 孤儿甲: {} }, chars, roles);
    eq(r.rows.length, 4, '⑧ 四键全列');
    eq(r.byKind['未归类·待人工'], 1, '⑨ 孤儿1键');
    eq(r.noTaunt.includes('反伤弟子'), true, '⑩ 反向：有角色无台词键');
    eq(r.noTaunt.includes('小昭'), false, '⑪ 别名归一后不算无台词');
    eq(classifyKey('def', chars, roles, {}, req).kind, '未归类·待人工', '⑫ 咬牙：删证据即显形');
    console.log(`✅ taunt-key-audit 自证 12/12 PASS（VER ${VER}）`);
}
function main() {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'content', '001-game-data.json'), 'utf8'));
    const taunts = data.taunts || {};
    const characters = data.characters || {};
    const roles = new Set();
    for (const c of Object.values(characters)) if (c && c.role) roles.add(c.role);
    const r = audit(taunts, characters, roles);
    console.log(`=== 顶层台词池键普查 V1.0.0 ===`);
    console.log(`taunts 顶层键 ${r.rows.length} 个；分类：${Object.entries(r.byKind).map(([k, v]) => k + ' ' + v).join(' / ')}`);
    for (const row of r.rows) {
        const flag = row.kind === '未归类·待人工' ? ' ⚠待人工' : '';
        console.log(`  · ${row.key} → ${row.kind}${flag}（${row.evidence}）`);
    }
    console.log(`反向：具名角色里无顶层台词键(含·别名归一) ${r.noTaunt.length} 名（多为设计态，非缺陷；见 elite-onboard 普查）`);
    console.log('本件只报结构事实、不判红、不进 --enforce。孤儿定性请人工核对后按需补登记或清理。');
}
if (process.argv.includes('--selftest')) selfCheck();
else main();
