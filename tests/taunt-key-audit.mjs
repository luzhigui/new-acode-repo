#!/usr/bin/env node
// tests/taunt-key-audit.mjs | V1.0.0 | 2026-12-15（看板 #190）
// 咬什么：顶层 content.taunts 有 45 个键，其中 16 个不是具名精英名（小昭·姊/各弟子/职业池/
//   zhangNear/def/hp）。此前没有一条"反向对账"守门说清每个键为什么存在——哪个是引擎真按
//   别名/职业查池的正当键、哪个可能是删角色后留下的历史孤儿。只登记结构事实、不判红。
//
// ★ 为什么不判红：正当键来源多样（baseHeroName 的 · 别名 / assertTauntPools 强制职业池 /
//   core 直接读的 zhangNear/def/hp），一刀切把"非具名精英键"判红会假阳成片（SKILL §7 判据抓宽自伤）。
//   本件只做逐键分类 + 标"未归类=待人工"，孤儿定性留人，不伪装成判据。
//
// 分类口径（全部可从源码/配置机器确证）：
//   ① 角色直键 —— key 在 content.characters（含 M97 弟子、召唤物）
//   ② ·别名键 —— key 不在 characters，但 baseHeroName(key) 在 characters（如 小昭·姊→小昭）
//   ③ 职业池键 —— key ∈ content 里实际出现的 role 值，且 core/203 assertTauntPools 的 7 强制职业之一
//   ④ 引擎特殊键 —— zhangNear / def / hp（core/203:265、core/212:283 直接 taunts.X 读）
//   ⑤ 未归类 —— 以上都不是 ⇒ 输出标"待人工：可能是历史孤儿"，不判红。
// 自证：离线夹具验五类分档正反路径 + 别名归一；咬牙把正当职业键从引擎读点证据里删掉 ⇒ 该项由"正当"变"未归类"显形。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VER = 'tests/taunt-key-audit.mjs V1.0.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// 引擎直接读的 taunts 特殊键（带证据文件:行；改这里必须同步证据）
export const SPECIAL_KEYS = {
    zhangNear: 'core/203-battle-utils.js getZhangNearTaunt',
    def: 'core/212-battle-attack-chain.js:283',
    hp: 'core/203-battle-utils.js（按 context 读，见体检迭代日志）',
};
// assertTauntPools 强制的 7 个职业（core/203:230-241；炎魔被显式排除，走名字池）
export const REQUIRED_ROLES = ['战士', '防战', '远程', '飞行', '标枪', '蝴蝶', '蜘蛛'];

export function baseName(name) {
    if (typeof name !== 'string') return name;
    const i = name.indexOf('·');
    return i >= 0 ? name.slice(0, i) : name;
}

// 纯分类函数（离线可自证）：characters / roles 传入，不读文件。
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
    // 反向：characters 里有名字、但 taunts 无对应键（含 · 别名归一）
    const tauntKeys = new Set(Object.keys(taunts || {}));
    // 角色名 name 算"有台词"：直键命中，或存在某个 ·别名键 K 使 baseName(K)===name（如 小昭·姊→小昭）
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
    // 咬牙：把 def 从特殊键证据删掉 ⇒ 从"引擎特殊键"掉到"未归类"显形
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
