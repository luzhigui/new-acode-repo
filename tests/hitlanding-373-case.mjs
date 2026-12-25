#!/usr/bin/env node
// tests/hitlanding-373-case.mjs | V1.3.2 | 2026-12-25 快照随 main 重录：359 §3e 无出口键 5→2 项（_baiGuHanDu 已有出口）
// V1.3.0 | 2026-12-16 夜间第 373 轮 · 2026-12-17 第205轮坐标漂移重录（9016 规则首落点 22→29）
// V1.1.0 | 2026-12-16 第195轮（看板 #204）：3 个「专属文件」零命中项已归位——庄铮/张中/回合推进 的 scan 词只写在
//   模块文件**注释**里（去注释后不命中），各自补一个**只在该模块文件代码里出现**的代码级词：
//   庄铮 +DUAN_CHUI（modules/337）、张中 +bengHanDu（modules/339）、回合推进 +prepareRoundStart（core/210）。
//   三词在规则/契约代码里 0 命中 ⇒ full/partial/none 分档一字未变（17/24/1），只有「命中落点」桶从 12 项降到 9 项、
//   专属文件档从 3 降到 0。★ 本件的 12 项读数按新真树重录（9 项 · 专属 0），并新增反向断言：3 项已不在命中落点两行里。
// V1.0.0 | 2026-12-16 夜间第 373 轮：咬什么：373 轮只补一处口径 —— 357 的 12 项「本模块零命中」逐项量坐标性质与关键词真实落点
//   （coverage-ledger V1.13.0，观察桶、不进 --enforce）。
//   由头（357 §6 挂账三）：「其中 6 项的 module 坐标指向聚合型文件（core/209、fx/ 等），
//   本模块零命中可能只是坐标粒度问题，不一定是覆盖来源错。等白天判断该重定坐标还是该换 scan 词。」
//   本轮按两件可复算事实逐项量：① 坐标性质四档（stale 失效 / dir 目录 / shared 共享文件 / solo 专属文件）；
//   ② 关键词在规则代码与 stat-decl 代码里的真实落点（文件数 + 首落点 file:line）。
//   真树（第204轮重录）：9 项 = 坐标失效 5 · 目录 1 · 共享文件 3 · 专属文件 0；357 命中落点旧行仍原样输出。
//
// 牙（每条能独立变红）：
//   K373a 坐标文件不存在 ⇒ stale ★正向
//   K373b 坐标是目录 ⇒ dir ★正向
//   K373c 文件被 ≥2 项机制登记 ⇒ shared ★正向
//   K373d 文件只登记这一项机制 ⇒ solo ★正向
//   K373e 规则落点：多文件命中数与首个落点行号可复算 ★正向
//   K373f 契约落点：命中给行号、零命中给 null ★正反双向
//   K373g 真树端到端：四档 5/1/3/0、9 项、逐项档位与首落点（含 stat-decl:284） ★正向
//   K373h 357 命中落点旧行与 §3e 旧行原文不变 ★反向
//   K373i 新桶不进 --enforce（观察桶不判红）
//   K373j 落地：两处版本一致 ≥ V1.13.0、新读数真接报告、留 373 说明、循环真扫 moduleZeroHit 与登记表计数

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { runLedger } from './lib/coverage-ledger-run.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/hitlanding-373-case.mjs V1.3.2';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
if (_wtg.dirty) warnIfDirty(_wtg, { label: 'hitlanding-373-case', maxShow: 6 });

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 判据复刻（与 coverage-ledger.mjs 第 373 轮 §3k 一字对应） ----------
const coordKindOf = (exists, isDir, regCount) => {
    if (!exists) return 'stale';
    if (isDir) return 'dir';
    return (regCount || 1) >= 2 ? 'shared' : 'solo';
};
const firstKwLanding = (code, kws) => {
    for (const kw of kws) {
        const i = code.indexOf(kw);
        if (i >= 0) return { kw, line: code.slice(0, i).split('\n').length };
    }
    return null;
};
const ruleLandingsOf = (files, kws) => {
    const out = [];
    for (const f of files) {
        const hit = firstKwLanding(f.code, kws);
        if (hit) out.push({ base: f.base, kw: hit.kw, line: hit.line, at: f.base + ':' + hit.line });
    }
    return out;
};

// ---------- K373a..K373f：固定输入 ----------
{
    check('K373a 坐标文件不存在 ⇒ stale ★正向', coordKindOf(false, false, 1) === 'stale');
    check('K373b 坐标是目录 ⇒ dir ★正向', coordKindOf(true, true, 1) === 'dir');
    check('K373c 文件被 ≥2 项机制登记 ⇒ shared ★正向', coordKindOf(true, false, 3) === 'shared');
    check('K373d 文件只登记这一项机制 ⇒ solo ★正向', coordKindOf(true, false, 1) === 'solo');

    const files = [
        { base: '135-a.js', code: 'const a = 1;\nconst x = 破防; // 第二行\n' },
        { base: '136-b.js', code: 'const y = 1;\nconst z = 2;\nconst w = BREAK_DEF;\n' },
        { base: '137-c.js', code: 'const no = 1;\n' },
    ];
    const lands = ruleLandingsOf(files, ['破防', 'BREAK_DEF']);
    check('K373e 规则落点：2 个文件命中、首落点 135-a.js:2（首个词优先）、次落点 136-b.js:3',
        lands.length === 2 && lands[0].at === '135-a.js:2' && lands[0].kw === '破防'
        && lands[1].at === '136-b.js:3' && lands[1].kw === 'BREAK_DEF', JSON.stringify(lands));

    const hit = firstKwLanding('a\nb\nconst t = 幼狮;\n', ['幼狮', 'LION']);
    const miss = firstKwLanding('a\nb\n', ['幼狮', 'LION']);
    check('K373f 契约落点：命中给行号 3、零命中给 null ★正反双向',
        hit && hit.line === 3 && hit.kw === '幼狮' && miss === null, JSON.stringify({ hit, miss }));
}

// ---------- K373g / K373h / K373i：真树端到端 ----------
{
    const run = runLedger();
    const realOut = (run.stdout || '') + (run.stderr || '');
    check('K373g 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    const line373 = (realOut.match(/命中落点面复核（第 373 轮新增.*/) || [''])[0];
    const c357 = (realOut.match(/命中落点（第 357 轮新增.*/) || [''])[0];
    check('K373g 四档读数：坐标失效 5 · 目录 1 · 共享文件 3 · 专属文件 0（第204轮：3 个专属文件项已归位）',
        /坐标失效 5 · 目录 1 · 共享文件 3 · 专属文件 0：/.test(line373), line373.slice(0, 260));
    check('K373g 9 项逐项档位：共享=幼狮/技能说明/永久buff、目录=飘字 fx、坐标失效=破防/死亡/连击/拒马/翻译',
        line373.includes('幼狮/雄狮[共享文件·规则 8 文件@9042-lion-grow.js:19/契约@stat-decl:702]')
        && line373.includes('技能说明与引擎真值一致[共享文件·')
        && line373.includes('永久 buff / 跨局状态[共享文件·')
        && line373.includes('飘字 fx[目录坐标·规则 10 文件@9019-wind-push.js:90/契约 0]')
        && line373.includes('破防与结算通用[坐标失效·规则 4 文件@9016-break-def-pos.js:69/契约@stat-decl:284]')
        && line373.includes('死亡结算与死亡特效[坐标失效·')
        && line373.includes('概率连击[坐标失效·')
        && line373.includes('拒马阵[坐标失效·')
        && line373.includes('翻译层与数字格式[坐标失效·'),
        line373.slice(0, 500));
    check('K373g 行内条目数 = 9（按 项名[ 数）', (line373.match(/\[[^[]*?(?:坐标失效|目录坐标|共享文件|专属文件)·/g) || []).length === 9,
        String((line373.match(/\[[^[]*?(?:坐标失效|目录坐标|共享文件|专属文件)·/g) || []).length));
    // ★ 第204轮新增反向断言：3 个专属文件项已归位（不再出现在命中落点两行里），且登记表的 scan 词补了代码级词
    check('K373g′ 3 项已归位：庄铮/张中/回合推进 不再出现在命中落点两行里',
        !line373.includes('庄铮') && !line373.includes('张中') && !line373.includes('回合推进')
        && !c357.includes('庄铮') && !c357.includes('张中') && !c357.includes('回合推进'),
        '命中落点两行仍含庄铮/张中/回合推进？');
    {
        const reg = read('tests/_registry/mechanisms.json');
        check('K373g″ 登记表 scan 补了代码级词（DUAN_CHUI / bengHanDu / prepareRoundStart）',
            reg.includes('"scan": ["庄铮", "DUAN_CHUI"]')
            && reg.includes('"scan": ["张中", "bengHanDu"]')
            && reg.includes('"scan": ["回合开始", "分隔符", "prepareRoundStart"]'));
    }

    const c3e = (realOut.match(/无出口状态键（第 359 轮新增.*/) || [''])[0];
    check('K373h 357 命中落点旧行仍原样输出（9 项，含破防与结算通用/飘字 fx/永久 buff）',
        /：9 项：/.test(c357) && c357.includes('破防与结算通用(规则·契约)')
        && c357.includes('飘字 fx(规则)') && c357.includes('永久 buff / 跨局状态(规则)'), c357.slice(0, 220));
    // 快照随 main 重录（§6.9，2026-12-25）：§3e 无出口键实测 2 项（鹿杖客/鹤笔翁 _xuanmingPoison），_baiGuHanDu 已有出口不再列。
    check('K373h §3e 旧行 main 实测：2 项（main 树无出口键仅剩鹿杖客/鹤笔翁）',
        /：2 项：/.test(c3e) && c3e.includes('_xuanmingPoison') && !c3e.includes('_baiGuHanDu'), c3e.slice(0, 220));

    const enf = runLedger({ enforce: true });
    check('K373i 新复核行不进 --enforce 判定（观察桶不判红：既有缺口使 enforce 仍退 1）',
        enf.status === 1, 'status=' + enf.status);
}

// ---------- K373j：落地证据 ----------
{
    const cl = read('tests/coverage-ledger.mjs');
    const key = (m) => (Array.isArray(m) && m.length ? Number(m[1]) * 1e6 + Number(m[2]) * 1e3 + Number(m[3]) : -1);
    const hdr = cl.match(/^\/\/ tests\/coverage-ledger\.mjs — 体检覆盖总账 V(\d+)\.(\d+)\.(\d+)/m);
    const out = cl.match(/=== 体检覆盖总账 V(\d+)\.(\d+)\.(\d+) ===/);
    check('K373j 两处版本一致且不低于 V1.13.0（改判据必须抬版本）',
        hdr && out && key(hdr) === key(out) && key(hdr) >= 1013000, `hdr=${hdr ? hdr[0] : '?'} out=${out ? out[0] : '?'}`);
    check('K373j 新读数真接进报告（不是算了不印）',
        /line\(`  命中落点面复核（第 373 轮新增/.test(cl));
    check('K373j 不进 --enforce 判定（观察桶不判红）', !/if \(ENFORCE && \([^)]*hitLandingItems/.test(cl));
    check('K373j 文件里留了第 373 轮说明且四档常量齐',
        cl.includes('第 373 轮') && /MECH_COORD_KIND_NAME = \{ stale: '坐标失效', dir: '目录坐标', shared: '共享文件', solo: '专属文件' \}/.test(cl));
    const block = cl.slice(cl.indexOf('const hitLandingItems = moduleZeroHit.map'), cl.indexOf('const hitLandingKindCount'));
    const kindBlock = cl.slice(cl.indexOf('const mechCoordKindOf ='), cl.indexOf('const firstKwLanding'));
    check('K373j 循环真扫 moduleZeroHit 与登记表计数（不是被替换成空集/写死档位）',
        block.includes('moduleZeroHit.map') && block.includes('mechCoordKindOf(r.module)')
        && block.includes('ruleLandingsOf(mr.kws)') && block.includes('firstKwLanding(declCodeText, mr.kws)')
        && kindBlock.includes('mechRegCountByModule.get(mod)'),
        '§3k 块内未真扫 moduleZeroHit / 登记表计数');
}

// ---------- 输出 ----------
console.log('==== 命中落点面复核自证（第 373 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 命中落点面复核自证 ' + oks.length + '/' + total + '，'
        + fails.length + ' 条不成立：四档判法 / 落点行号 / 旧行 / --enforce 口径没接上');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 命中落点面复核自证 ' + oks.length + '/' + total
        + '（固定输入 6 · 真树 7 · 落地 5）');
}
