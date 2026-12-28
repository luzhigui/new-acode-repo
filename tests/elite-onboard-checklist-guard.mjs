#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './_lib/static-truth-slice.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const ELITE_M = new Set(['100', '104', '107', '112', '115']);
const ELITE_NAMES_MANUAL = []; // 允许显式补登的别名对（引擎名 != content 名）
export function eliteNamesFromContent(jsonText) {
    const data = JSON.parse(jsonText);
    const chs = data.characters || {};
    const names = [];
    for (const [name, v] of Object.entries(chs)) {
        if (!v || typeof v !== 'object' || !v.named) continue;
        const m = String(v.m ?? '');
        if (!ELITE_M.has(m)) continue;
        names.push(name);
    }
    return names;
}
export function tauntCoverage(tauntsObj, eliteName) {
    const keys = Object.keys(tauntsObj || {});
    if (keys.includes(eliteName)) return { hit: true, via: 'direct' };
    for (const k of keys) {
        if (k.includes(eliteName) || eliteName.includes(k)) return { hit: true, via: 'alias:' + k };
        const v = tauntsObj[k];
        const text = typeof v === 'string' ? v : JSON.stringify(v);
        if (text && text.includes(eliteName)) return { hit: true, via: 'value:' + k };
    }
    return { hit: false, via: '' };
}
export function registeredElites(sources) {
    const out = new Set();
    const re = /registerElite\(\s*['"]([^'"]+)['"]/g;
    for (const { name, code } of sources) {
        const clean = stripComments(code);
        let m;
        while ((m = re.exec(clean))) out.add(m[1]);
    }
    return out;
}
export function collectMentions(sources) {
    const imports = new Set();
    let text330 = '';
    for (const { name, code } of sources) {
        const clean = stripComments(code);
        const base = path.basename(name);
        const is301 = /^301[-.]/.test(base);
        const is330 = /^330[-.]/.test(base);
        if (is301) {
            const re = /import\s+['"]([^'"]+)['"]/g;
            let m;
            while ((m = re.exec(clean))) imports.add(path.basename(m[1]));
        }
        if (is330) text330 += '\n' + clean;
    }
    return { imports, text330 };
}
export function survey(eliteNames, tauntsObj, sources) {
    const reg = registeredElites(sources);
    const { text330 } = collectMentions(sources);
    const rows = [];
    for (const name of eliteNames) {
        const taunt = tauntCoverage(tauntsObj, name);
        const row = {
            name,
            taunt: taunt.hit, tauntVia: taunt.via,
            registered: reg.has(name),
            in330: text330.includes(name), // 按名字直接包含，避免中文分词把名字吞进更长token导致假阳
        };
        const miss = [];
        if (!row.taunt) miss.push('台词');
        if (!row.registered) miss.push('注册');
        if (!row.in330) miss.push('名单');
        row.missing = miss;
        row.tier = miss.length === 0 ? '全登记' : (miss.length === 1 && miss[0] === '台词') ? '仅缺台词(常见设计态)' : '缺多项(需人工复核)';
        rows.push(row);
    }
    return rows;
}
export function runSelfChecks() {
    const checks = [];
    const ok = (id, cond) => checks.push({ id, pass: !!cond });
    const content = JSON.stringify({
        characters: {
            甲精英: { named: true, m: 100 },
            乙精英: { named: true, m: 107 },
            丙精英: { named: true, m: 104 },
            弟子甲: { named: true, m: 97 },   // 应被排除
            狮子: { named: true },             // 无编号，应被排除
        }
    });
    const names = eliteNamesFromContent(content);
    ok('A 具名精英M100+只取3个', names.length === 3 && names.includes('甲精英') && !names.includes('弟子甲') && !names.includes('狮子'));
    const taunts = { 甲精英: ['a'], 小昭·姊: ['x'] };
    ok('B 台词直接命中', tauntCoverage(taunts, '甲精英').hit === true && tauntCoverage(taunts, '甲精英').via === 'direct');
    ok('C 台词别名命中(小昭·姊含小昭)', tauntCoverage(taunts, '小昭').hit === true);
    ok('D 台词未命中', tauntCoverage(taunts, '丙精英').hit === false);
    const sources = [
        { name: '308-elite.js', code: "registerElite('甲精英', f); registerElite('乙精英', f);" },
        { name: '317-elite.js', code: "// registerElite('丙精英', f);\n/* registerElite('丙精英', f); */" }, // 注释里的注册不算
        { name: '330-battle-init.js', code: "const a = '甲精英'; const b = '乙精英'; const c = '丙精英';" },
    ];
    const reg = registeredElites(sources);
    ok('E registerElite正反', reg.has('甲精英') && reg.has('乙精英') && !reg.has('丙精英'));
    const { text330 } = collectMentions(sources);
    ok('F 330名单命中', text330.includes('甲精英') && text330.includes('乙精英'));
    ok('F2 330按名包含(中文不分词假阳防护)', !text330.includes('丁精英'));
    const winSources = [{ name: 'modules\\330-battle-init.js', code: "const a='甲精英';" }, { name: 'modules/330-battle-init.js', code: "const b='乙精英';" }];
    const winText = collectMentions(winSources).text330;
    ok('F3 路径分隔符两形(反斜杠/斜杠)都能收330', winText.includes('甲精英') && winText.includes('乙精英'));
    const rows = survey(names, taunts, sources);
    ok('G 甲全登记', rows.find(r => r.name === '甲精英').tier === '全登记');
    ok('H 乙仅缺台词(常见设计态)', rows.find(r => r.name === '乙精英').tier === '仅缺台词(常见设计态)');
    ok('I 丙缺多项(需人工复核)', rows.find(r => r.name === '丙精英').tier === '缺多项(需人工复核)');
    const bitten = [
        { name: '308-elite.js', code: "registerElite('乙精英', f);" },
        { name: '317-elite.js', code: "registerElite('丙精英', f);" },
        { name: '330-battle-init.js', code: "const a = '甲精英'; const b = '乙精英'; const c = '丙精英';" },
    ];
    const rowsBitten = survey(names, taunts, bitten);
    ok('J 咬牙:删注册行甲变缺注册', rowsBitten.find(r => r.name === '甲精英').missing.includes('注册'));
    ok('K 咬牙前甲无缺失', rows.find(r => r.name === '甲精英').missing.length === 0);
    return checks;
}
export function surveyRealTree() {
    const contentText = fs.readFileSync(path.join(ROOT, 'content/001-game-data.json'), 'utf8');
    const data = JSON.parse(contentText);
    const names = eliteNamesFromContent(contentText);
    const sources = [];
    for (const dir of ['modules', 'core']) {
        const full = path.join(ROOT, dir);
        if (!fs.existsSync(full)) continue;
        for (const f of fs.readdirSync(full)) {
            if (!f.endsWith('.js')) continue;
            sources.push({ name: path.join(dir, f), code: fs.readFileSync(path.join(full, f), 'utf8') });
        }
    }
    return { rows: survey(names, data.taunts || {}, sources), total: names.length };
}
export const VER = 'tests/elite-onboard-checklist-guard.mjs V1.0.0';
function main() {
    const checks = runSelfChecks();
    const oks = checks.filter(c => c.pass);
    const fails = checks.filter(c => !c.pass);
    console.log(`${VER} | 具名精英登记点普查（只报不判红、不进 --enforce）`);
    try {
        const { rows, total } = surveyRealTree();
        const full = rows.filter(r => r.missing.length === 0).length;
        const onlyTaunt = rows.filter(r => r.tier === '仅缺台词(常见设计态)').length;
        const multi = rows.filter(r => r.tier === '缺多项(需人工复核)').length;
        console.log(`真树普查：具名精英(M100+) ${total} 名 · 全登记 ${full} · 仅缺台词(常见设计态) ${onlyTaunt} · 缺多项(需人工复核) ${multi}`);
        for (const r of rows.filter(r => r.missing.length)) {
            console.log(`  · ${r.name}：缺 ${r.missing.join('/')} → ${r.tier}`);
        }
        console.log('  说明：只列结构事实、不判缺陷。「缺注册」多因引擎按别名注册（小昭→小昭·姊/妹）或技能型精英走 registerLinkPartners');
        console.log('        等非 registerElite 路径；「缺名单」多因该精英属后期关卡专属池、不在开局 M 名单；「缺台词」多因普通兵无专属台词。');
        console.log('        强制出场键/manifest 指纹/基线重录无法机器查，留人工核对，不伪装成判据。');
    } catch (e) {
        console.log('  真树普查跳过：' + e.message);
    }
    console.log(`自证：${oks.length}/${checks.length} PASS` + (fails.length ? ` · FAIL ${fails.length}` : ''));
    if (fails.length) {
        console.log('失败牙：\n  ' + fails.map(c => c.id).join('\n  '));
        process.exit(1);
    }
    process.exit(0); // 观察桶：自证过就退 0，普查只显形不判红
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
