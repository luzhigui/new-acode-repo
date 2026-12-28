import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments, selfCheck as truthSelfCheck } from './_lib/static-truth-slice.mjs';
export const VER = 'tests/xiaozhao-naming-guard.mjs V1.0.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const F_ELITE = path.join(here, '..', 'modules', '317-elite-mingjiao.js');
const F_INIT = path.join(here, '..', 'modules', '330-battle-init.js');
const F_CENSUS = path.join(here, 'fact-emission-census.mjs');
const ENTRY_RATCHET = 4;
const RE_MECH = [
    /isXiaoZhao(Brother|Sister)/,
    /forceXiaoZhao\s*=?\s*'?(brother|sister)'?/,
    /modules\/[A-Za-z0-9_\-.]+\.js\s*L\d+/
];
const RE_ORAL = /[妹兄]/;
function extractEliteMap(src) {
    const re = /registerElite\('小昭·([^']+)'\s*,\s*createXiaoZhao(Brother|Sister)Component\)/g;
    const out = [];
    let m;
    while ((m = re.exec(src)) !== null) out.push({ name: m[1], side: m[2] });
    return out;
}
function extractDisplayMap(src) {
    const re = /isXiaoZhaoSister\s*\?\s*'小昭·([^']+)'\s*:\s*'小昭·([^']+)'/g;
    const out = [];
    let m;
    while ((m = re.exec(src)) !== null) out.push({ sister: m[1], brother: m[2] });
    return out;
}
function crossCheck(elite, disp) {
    const reasons = [];
    if (elite.length !== 2) reasons.push('精英注册侧小昭映射条目 ' + elite.length + ' 条 ≠ 2 条');
    if (disp.length === 0) reasons.push('显示名侧未抽到 isXiaoZhaoSister 三元式');
    const bySide = new Map(elite.map(e => [e.side, e.name]));
    if (!bySide.has('Brother')) reasons.push('精英注册侧缺 Brother 分支');
    if (!bySide.has('Sister')) reasons.push('精英注册侧缺 Sister 分支');
    if (reasons.length) return reasons;
    for (const d of disp) {
        if (d.sister !== bySide.get('Sister')) {
            reasons.push('显示名侧 sister 名「小昭·' + d.sister + '」与注册侧 Sister 的「小昭·' + bySide.get('Sister') + '」不一致');
        }
        if (d.brother !== bySide.get('Brother')) {
            reasons.push('显示名侧 brother 名「小昭·' + d.brother + '」与注册侧 Brother 的「小昭·' + bySide.get('Brother') + '」不一致');
        }
    }
    return reasons;
}
const KINSHIP = '妹姊弟兄姐哥';
const STD_NAMES = '妹姊';
function aliasMatches(txt) {
    const re = /小昭·([一-龥])([一-龥])?/g;
    const out = new Map();
    let m;
    while ((m = re.exec(txt)) !== null) {
        const k = m[1];
        if (STD_NAMES.includes(k)) continue;          // 标准名不算别名
        if (KINSHIP.includes(k)) {                    // 亲属字：一律算别名（后面常紧跟汉字）
            out.set(k, (out.get(k) || 0) + 1);
            continue;
        }
        if (!m[2]) out.set(k, (out.get(k) || 0) + 1);
    }
    return out;
}
function scanAliases() {
    const dirs = ['core', 'modules', 'render', 'fx', 'infra', 'tests'];
    const found = new Map();   // 别名 -> [{rel, n}]
    for (const d of dirs) {
        const abs = path.join(here, '..', d);
        let files = [];
        try { files = fs.readdirSync(abs); } catch { continue; }
        for (const f of files) {
            if (!(f.endsWith('.js') || f.endsWith('.mjs'))) continue;
            const rel = d + '/' + f;
            if (rel === 'tests/xiaozhao-naming-guard.mjs') continue;  // 不扫自己（自证样本自指）
            let txt = '';
            try { txt = fs.readFileSync(path.join(abs, f), 'utf8'); } catch { continue; }
            const local = aliasMatches(txt);
            for (const [k, n] of local) {
                if (!found.has(k)) found.set(k, []);
                found.get(k).push({ rel, n });
            }
        }
    }
    return found;
}
function scanAliasesText(txt) {
    return aliasMatches(txt);
}
function extractEntries(src, varName) {
    const head = src.indexOf('const ' + varName + ' = new Map([');
    if (head < 0) return null;
    const from = src.indexOf('[', head);
    const end = src.indexOf(']);', from);
    if (from < 0 || end < 0) return null;
    const block = src.slice(from, end);
    const parts = block.split(/\n\s*\[/).slice(1);
    const out = [];
    for (const p of parts) {
        const key = (p.match(/^'([A-Za-z_][A-Za-z0-9_]*)'/)) ? p.match(/^'([A-Za-z_][A-Za-z0-9_]*)'/)[1] : null;
        if (!key) continue;
        out.push({ key, body: p });
    }
    return out;
}
function auditEntries(entries) {
    const oral = [];
    const noMech = [];
    for (const e of entries) {
        if (!RE_MECH.some(re => re.test(e.body))) noMech.push(e.key);
        if (RE_ORAL.test(e.body)) oral.push(e.key);
    }
    return { oral, noMech };
}
function teeth() {
    const res = [];
    const ELITE_OK = "registerElite('小昭·姊', createXiaoZhaoSisterComponent);\n"
        + "registerElite('小昭·妹', createXiaoZhaoBrotherComponent);";
    const INIT_OK = "u.name = u.isXiaoZhaoSister ? '小昭·姊' : '小昭·妹';";
    const t = (id, ok, desc) => res.push({ id, ok, desc });
    const a = extractEliteMap("registerElite('小昭·姊', createXiaoZhaoSisterComponent);\n"
        + "registerElite('小昭·妹', createXiaoZhaoSisterComponent);");
    t('牙A', crossCheck(a, [{ sister: '姊', brother: '妹' }]).length > 0,
        '注册侧把 小昭·妹 指给 Sister ⇒ 交叉对账须报矛盾');
    const b = extractDisplayMap("u.name = u.isXiaoZhaoSister ? '小昭·姊' : '小昭·姊';");
    t('牙B', crossCheck(extractEliteMap(ELITE_OK), b).length > 0,
        '显示名侧 brother 项写成 姊 ⇒ 交叉对账须报矛盾');
    t('牙C', crossCheck(extractEliteMap('// 小昭两条注册都被删了'), [{ sister: '姊', brother: '妹' }]).length > 0,
        '注册侧小昭条目被删空 ⇒ 须报条目不足，不许按「抽不到就跳过」放行');
    const dSrc = "// registerElite('小昭·妹', createXiaoZhaoSisterComponent);\n"
        + "// registerElite('小昭·姊', createXiaoZhaoBrotherComponent);";
    const dRaw = extractEliteMap(dSrc);
    const dStripped = extractEliteMap(stripComments(dSrc));
    t('牙D', dRaw.length === 2 && dStripped.length === 0,
        '注释里的错误映射：剥注释前读到 2 条（若不剥就是假绿），剥注释后须归 0 并报缺失');
    const eCensus = "const NON_SAMPLE_SPECS = new Map([\n"
        + "    ['xiaoZhaoHorse', '妹永久巨马阵才召，需变异树']\n"
        + "]);";
    const eEnt = extractEntries(eCensus, 'NON_SAMPLE_SPECS');
    const eAud = eEnt ? auditEntries(eEnt) : { oral: [], noMech: [] };
    t('牙E', eEnt !== null && eEnt.length === 1 && eAud.noMech.length === 1 && eAud.oral.length === 1,
        '登记文案只写口语指称「妹永久巨马阵」⇒ 段二须同时点名「缺机械指称」与「含口语指称」');
    const fEnt = extractEntries("const NON_SAMPLE_SPECS = new Map([\n]);", 'NON_SAMPLE_SPECS');
    t('牙F', fEnt !== null && fEnt.length === 0,
        '登记块被清成空表 ⇒ 须报条目数 0 < 棘轮，不许恒绿');
    t('牙G', extractEntries('// NON_SAMPLE_SPECS 整个没了', 'NON_SAMPLE_SPECS') === null,
        '登记结构整个消失 ⇒ 须报解析失败，不许当成「0 条 = 没问题」');
    t('牙H', scanAliasesText('const a = 1; // 小昭·弟精通\nconst b = 2; // 小昭·弟永久海克斯\n').get('弟') === 2,
        '同一实体出现第三种叫法「弟」⇒ 别名普查须点名（小结：妹/弟/brother 是同一单位的三个名字）');
    t('牙J', scanAliasesText('开局 小昭·蝶血 与 小昭·飞天 都是技能名\n').size === 0,
        '「小昭·蝶血」「小昭·飞天」须判为技能名而非别名，别名普查只认亲属称谓字');
    t('牙I', scanAliasesText("registerElite('小昭·妹', a);\nregisterElite('小昭·姊', b);\n").size === 0,
        '只有妹/姊两个标准名 ⇒ 别名普查须零报，不得把标准名当别名报出来');
    const okElite = extractEliteMap(ELITE_OK);
    const okDisp = extractDisplayMap(INIT_OK);
    t('牙零', crossCheck(okElite, okDisp).length === 0,
        '正常态（妹↔Brother、姊↔Sister 两侧一致）必须零报，自证不得把判据写成恒红');
    return res;
}
function main() {
    const fails = [];
    const notes = [];
    console.log('--- 段一 小昭命名映射（游戏名 ↔ 代码标志位）+ 别名普查，从主代码机械抽取 ---');
    let elite = [], disp = [];
    if (!fs.existsSync(F_ELITE)) {
        fails.push('段一 缺主代码文件 modules/317-elite-mingjiao.js —— 映射无从抽取，不许沿用旧结论');
    } else {
        elite = extractEliteMap(stripComments(fs.readFileSync(F_ELITE, 'utf8')));
    }
    if (!fs.existsSync(F_INIT)) {
        fails.push('段一 缺主代码文件 modules/330-battle-init.js —— 映射无从抽取，不许沿用旧结论');
    } else {
        disp = extractDisplayMap(stripComments(fs.readFileSync(F_INIT, 'utf8')));
    }
    const cross = (elite.length && disp.length) ? crossCheck(elite, disp) : [];
    for (const e of elite) {
        console.log('  注册侧 小昭·' + e.name + ' ⇔ createXiaoZhao' + e.side + 'Component');
    }
    for (const d of disp) {
        console.log('  显示名侧 isXiaoZhaoSister ? 小昭·' + d.sister + ' : 小昭·' + d.brother
            + '  ⇒ Brother 的显示名是「小昭·' + d.brother + '」');
    }
    const bs = new Map(elite.map(e => [e.side, e.name]));
    if (elite.length === 2 && disp.length) {
        notes.push('★ 双轨命名当前仍成立：游戏名「小昭·' + bs.get('Brother') + '」就是代码侧的 Brother'
            + '（游戏名「小昭·' + bs.get('Sister') + '」就是 Sister）'
            + ' ⇒ 读登记文案时「妹/兄」指的是同一个单位，别再当成两个角色');
    }
    for (const c of cross) fails.push('段一 ' + c);
    const findings = [];
    const aliases = scanAliases();
    for (const [k, list] of aliases) {
        const total = list.reduce((n, x) => n + x.n, 0);
        console.log('  别名「小昭·' + k + '」' + total + ' 处：' + list.map(x => x.rel + '(' + x.n + ')').join('、'));
        findings.push('★ 别名「小昭·' + k + '」共 ' + total + ' 处 —— 它指的正是游戏名「小昭·'
            + (bs.get('Brother') || '?') + '」/ 代码标志位 isXiaoZhaoBrother 那个单位：'
            + '**一个实体在这个仓里有三个名字**（游戏名妹 / 代码 brother / 体检内部 ' + k + '）。'
            + '读文档的人极易当成两个角色 ⇒ 建议统一成机械指称，改前须拍板');
    }
    if (aliases.size === 0) console.log('  别名普查：未见第三种叫法');
    console.log('--- 段二 ⑤b 登记文案的指称口径（必须带机械指称） ---');
    if (!fs.existsSync(F_CENSUS)) {
        fails.push('段二 缺 tests/fact-emission-census.mjs —— 登记无从抽取');
    } else {
        const csrc = stripComments(fs.readFileSync(F_CENSUS, 'utf8'));
        const e2 = extractEntries(csrc, 'NON_SAMPLE_SPECS');
        const e3 = extractEntries(csrc, 'DIRECTED_COVERED_SPECS');
        if (e2 === null) fails.push('段二 NON_SAMPLE_SPECS 解析失败（结构被删或被改名）');
        if (e3 === null) fails.push('段二 DIRECTED_COVERED_SPECS 解析失败（结构被删或被改名）');
        const all = [].concat(e2 || [], e3 || []);
        const total = all.length;
        const bucket = [].concat(
            (e2 || []).map(x => '⑤b-2/' + x.key),
            (e3 || []).map(x => '⑤b-3/' + x.key)
        );
        const aud = auditEntries(all);
        for (const b of bucket) console.log('  · ' + b);
        console.log('  登记条目合计 ' + total + ' 条（棘轮下限 ' + ENTRY_RATCHET + '）');
        if (total < ENTRY_RATCHET) {
            fails.push('段二 登记条目 ' + total + ' 条 < 棘轮 ' + ENTRY_RATCHET
                + ' ⇒ 名单被悄悄删空会让本段恒绿，摘条目须显式下调棘轮');
        }
        for (const k of aud.noMech) {
            fails.push('段二 登记「' + k + '」无机械指称（须给 isXiaoZhaoBrother|Sister / '
                + "forceXiaoZhao='brother'|'sister' / modules 路径+L行号 之一）");
        }
        for (const k of aud.oral) {
            fails.push('段二 登记「' + k + '」仍用「妹/兄」口语指称，须改机械指称');
        }
        if (aud.noMech.length === 0 && aud.oral.length === 0) {
            notes.push('⑤b 登记 ' + total + ' 条全部带机械指称、无「妹/兄」口语指称');
        }
    }
    console.log('--- 段三 自证（十牙 + 牙零）---');
    const ts = teeth();
    for (const r of ts) {
        console.log('  ' + (r.ok ? '✅' : '❌') + ' ' + r.id + ' ' + r.desc);
        if (!r.ok) fails.push('自证 ' + r.id + ' 未咬住：' + r.desc);
    }
    const tsc = truthSelfCheck();
    if (!tsc || tsc.ok === false) fails.push('公共件 static-truth-slice 自证未通过（剥注释口径不可信）');
    console.log('--- 结论 ---');
    if (fails.length === 0) {
        console.log('  ✅ 小昭命名指称守门通过：' + elite.length + ' 条注册映射与 '
            + disp.length + ' 处显示名一致、⑤b 登记指称口径合规、自证 ' + ts.length + ' 条全咬住');
        for (const n of notes) console.log('  ' + n);
    } else {
        console.log('  ❌ ' + fails.length + ' 条未过：');
        for (const f of fails) console.log('     · ' + f);
    }
    if (findings.length) {
        console.log('  FINDINGS（只点名、不开红 —— 统一命名要动多处文案，属口径变更须拍板）：');
        for (const f of findings) console.log('     ' + f);
    }
    if (fails.length) process.exitCode = 1;
}
main();
