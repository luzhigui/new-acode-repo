#!/usr/bin/env node
// tests/no-outlet-consumer-360-case.mjs | V1.1.0 | 2026-12-13 夜间第 360 轮 · 2026-12-17 第212轮快照重录
// 咬什么：360 只给 359 的「无出口状态键」4 项补一列「谁在读」（coverage-ledger V1.7.0 §3f，观察桶）。
//   由头是 359 §7 下轮优先②：「三条真候选逐条量该不该有 fact 出口」。
//   量的第一件事：359 的「无出口」说的是「没结算成 fact」，不是「没人读」。359 只扫了规则与 stat-decl 两条断言链，
//   没扫引擎；而宋青书/杨逍的 _jinMai 在 core/214-battle-shared.js:212 就是治疗打折的取数点（ratio 直接乘进 applied）。
//   于是按「最高一层读点」分档：L1 真盲区 / L2 引擎旁路 / L3S 跨模块自用 / L3U 模块自用+界面 / L3 仅模块自用。
//
// 为什么必须固定输入：读数吃「树现状」（多一行读就翻档）。固定输入把「判据行为」与「树现状」切开；
//   真树那一路只证明「判据真接上了、名单与档位对得上」。
//
// 牙（每条都能独立变红）：
//   K360a 引擎里读了该键（`st._jinMai.ratio`）⇒ L2 ★正向
//   K360b 只有声明表形态（`_jinMai: { type: ... }`，无点号）⇒ 不算消费 ⇒ L1 ★反向
//   K360c 只有 render/ui 读 ⇒ L3U
//   K360d 只有别的 modules 文件读 ⇒ L3S（跨模块私用，比 L2 低一档）
//   K360e 只有写入模块自读 ⇒ L3
//   K360f 唯一形态是赋值左值（`st._hcStacks = next`）⇒ 不算读 ⇒ L1 ★反向（赋值不是消费）
//   K360g 复制形态（`st._jinMai = { ...st._jinMai }`）⇒ 右值算读 ⇒ 不是 L1 ★反向
//   K360h 真树(main树重录)：5 项、L1 0 / L2 3 / L3 2，名单与档位固定；359 原行逐字仍在（口径不破）
//   K360i 报告行真接上、不进 --enforce
//   K360j 落地：两处版本一致 ≥ V1.7.0、留了 360 说明
//

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkWorktreeClean, warnIfDirty } from './_lib/worktree-guard.mjs';

export const VER = 'tests/no-outlet-consumer-360-case.mjs V1.1.0';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const _wtg = checkWorktreeClean(import.meta.url);
warnIfDirty(_wtg, { label: 'no-outlet-consumer-360-case', maxShow: 6 }); // 主线约定：只警告不 exit（本仓无 exitDirtyByGuard，跨线依赖不搬）

const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const fails = [];
const oks = [];
const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

// ---------- 判据复刻（与 coverage-ledger.mjs §3f 一字对应） ----------
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const lineReadsKey = (ln, key) => {
    const esc = escapeIdent(key);
    const hit = new RegExp(`\\.${esc}(?![A-Za-z0-9_$])`);
    if (!hit.test(ln)) return false;
    const rhs = ln.replace(new RegExp(`\\.${esc}\\s*=(?!=)`, 'g'), '.ASSIGNED');
    return hit.test(rhs);
};
// items: [{ rel, code }]；owner：写入模块的相对路径
const tierOf = (key, owner, items) => {
    const hits = { core: 0, module: 0, ui: 0, self: 0 };
    for (const f of items) {
        if (f.rel === 'core/218-state-keys.js') continue; // 声明表不是消费点
        const n = f.code.split('\n').filter((ln) => lineReadsKey(ln, key)).length;
        if (!n) continue;
        if (f.rel === owner) hits.self += n;
        else if (f.rel.startsWith('core/')) hits.core += n;
        else if (f.rel.startsWith('modules/')) hits.module += n;
        else hits.ui += n;
    }
    if (hits.core) return 'L2';
    if (hits.module) return 'L3S';
    if (hits.ui) return 'L3U';
    if (hits.self) return 'L3';
    return 'L1';
};

// ---------- K360a..K360g：固定输入 ----------
{
    const owner = 'modules/310-elite-sixsects-songqingshu.js';
    const write = { rel: owner, code: 'target.state._jinMai = { rounds: 2, ratio: 0.5 };\n' };
    const coreRead = { rel: 'core/214-battle-shared.js', code: 'if (st._jinMai && st._jinMai.rounds > 0) applied = Math.round(applied * st._jinMai.ratio);\n' };
    const declOnly = { rel: 'core/218-state-keys.js', code: '    _jinMai: { type: STATE_FIELD_TYPES.OBJECT, default: null },\n' };
    const uiRead = { rel: 'render/403-grid-render.js', code: "if (unit.state._jinMai && unit.state._jinMai.rounds > 0) logoList.push('❌');\n" };
    const otherModule = { rel: 'modules/326-elite-mingjiao-xiexun.js', code: 'if (target.state._jinMai) { /* 被截脉挡住 */ }\n' };
    const selfRead = { rel: owner, code: write.code + 'if (target.state._jinMai.rounds > 0) { /* 本模块自用 */ }\n' };
    const assignOnly = { rel: owner, code: 'target.state._hcStacks = next;\n' };
    const copySelf = { rel: owner, code: 'unit.state._jinMai = { ...unit.state._jinMai, rounds: unit.state._jinMai.rounds - 1 };\n' };

    check('K360a 引擎读了该键（st._jinMai.ratio 乘进 applied）⇒ L2 引擎旁路 ★正向',
        tierOf('_jinMai', owner, [write, coreRead]) === 'L2', tierOf('_jinMai', owner, [write, coreRead]));
    check('K360b 只有声明表形态（_jinMai: { type: ... }，无点号）⇒ 不算消费 ⇒ L1 ★反向',
        tierOf('_jinMai', owner, [write, declOnly]) === 'L1', tierOf('_jinMai', owner, [write, declOnly]));
    check('K360c 只有 render/ui 读 ⇒ L3U',
        tierOf('_jinMai', owner, [write, uiRead]) === 'L3U', tierOf('_jinMai', owner, [write, uiRead]));
    check('K360d 只有别的 modules 文件读 ⇒ L3S（跨模块私用，比引擎旁路低一档）',
        tierOf('_jinMai', owner, [write, otherModule]) === 'L3S', tierOf('_jinMai', owner, [write, otherModule]));
    check('K360e 只有写入模块自读 ⇒ L3',
        tierOf('_jinMai', owner, [selfRead]) === 'L3', tierOf('_jinMai', owner, [selfRead]));
    check('K360f 唯一形态是赋值左值（state._hcStacks = next）⇒ 不算读 ⇒ L1 ★反向',
        tierOf('_hcStacks', owner, [assignOnly]) === 'L1', tierOf('_hcStacks', owner, [assignOnly]));
    check('K360g 复制形态（= { ...state._jinMai, rounds - 1 }）⇒ 右值算读 ⇒ 不是 L1 ★反向',
        tierOf('_jinMai', owner, [copySelf]) === 'L3', tierOf('_jinMai', owner, [copySelf]));
}

// ---------- K360h：真树端到端 ----------
let realOut = '';
{
    const run = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs')], { encoding: 'utf8', cwd: ROOT });
    realOut = (run.stdout || '') + (run.stderr || '');
    check('K360h 真件跑通（退码 0）', run.status === 0, 'exit=' + run.status);
    check('K360h 口径逐字未动（只加读数的反证）：full 17 / partial 24 / none 1',
        /口径：full 17 \/ partial 24 \/ none 1（共 42 项）/.test(realOut),
        (realOut.match(/口径：full.*/) || ['(无)'])[0].slice(0, 60));
    check('K360h 359 原行仍在、仍是 5 项（main树重录；旧口径不破）',
        /无出口状态键（第 359 轮新增[^\n]*：5 项/.test(realOut),
        (realOut.match(/无出口状态键（第 359[^\n]*/) || ['(无)'])[0].slice(0, 100));
    const line360 = (realOut.match(/无出口键消费点分档.*/) || [''])[0];
    // 快照随 main 树重录（§6.9）：杨逍·_jinMai 与彭莹玉·_crossdressRounds 经状态查询收编转 L2 引擎旁路 ⇒ L2 3→4、L3 2→1，判据口径不动。
    check('K360h 真树 5 项且 L1 0 / L2 4 / L3 1（main树重录）',
        /：5 项/.test(line360) && /L1 真盲区 0/.test(line360) && /L2 引擎旁路 4/.test(line360) && /L3 模块侧 1/.test(line360),
        line360.slice(0, 160));
    check('K360h 鹿杖客/鹤笔翁 _xuanmingPoison 落 L2 @core/214，杨逍 _jinMai 落 L2 @core/207（main树重录）',
        /鹿杖客·_xuanmingPoison\[L2引擎旁路 @core\/214-battle-shared\.js:\d+\]/.test(line360)
        && /鹤笔翁·_xuanmingPoison\[L2引擎旁路 @core\/214-battle-shared\.js:\d+\]/.test(line360)
        && /杨逍·_jinMai\[L2引擎旁路 @core\/207-target-strategies\.js:\d+\]/.test(line360),
        line360.slice(0, 220));
    // 快照随 main 树重录（§6.9）：_crossdressRounds 由 L3U 界面展示转 L2 引擎旁路（@core/210-battle-round.js:485），宋青书 _baiGuHanDu 仍 L3U；判据口径不动。
    check('K360h 宋青书 _baiGuHanDu 落 L3U / 彭莹玉 _crossdressRounds 转 L2 引擎旁路（main树重录）',
        /宋青书·_baiGuHanDu\[L3U模块自用\+界面 @render\/403-grid-render\.js:\d+\]/.test(line360)
        && /_crossdressRounds\[L2引擎旁路 @core\/210-battle-round\.js:\d+\]/.test(line360),
        line360.slice(0, 260));
    check('K360h 真树里声明表没有被当成消费点（core/218-state-keys.js 不出现在取数点里）',
        !/@core\/218-state-keys\.js/.test(line360));
    const enf = spawnSync(process.execPath, [path.join(ROOT, 'tests/coverage-ledger.mjs'), '--enforce'], { encoding: 'utf8', cwd: ROOT });
    check('K360i 新分档不进 --enforce 判定（观察桶不判红：既有缺口使 enforce 仍退 1，但与本桶无关）',
        enf.status === 1 && /判定：不服从/.test(enf.stdout || ''));
}

// ---------- K360j：落地证据 ----------
{
    const cl = read('tests/coverage-ledger.mjs');
    const key = (m) => (Array.isArray(m) && m.length ? Number(m[1]) * 1e6 + Number(m[2]) * 1e3 + Number(m[3]) : -1);
    const hdr = cl.match(/^\/\/ tests\/coverage-ledger\.mjs — 体检覆盖总账 V(\d+)\.(\d+)\.(\d+)/m);
    const out = cl.match(/=== 体检覆盖总账 V(\d+)\.(\d+)\.(\d+) ===/);
    check('K360j 两处版本一致且不低于 V1.7.0（改判据必须抬版本）',
        hdr && out && key(hdr) === key(out) && key(hdr) >= 1007000, `hdr=${hdr ? hdr[0] : '?'} out=${out ? out[0] : '?'}`);
    check('K360j 新读数真接进报告（不是算了不印）', /line\(`  无出口键消费点分档/.test(cl));
    check('K360j 分档不进 --enforce 判定（观察桶不判红）', !/if \(ENFORCE && \([^)]*consumerTiers/.test(cl));
    check('K360j 文件里留了第 360 轮说明（含「无出口 ≠ 没人读」那一段）',
        cl.includes('第 360 轮') && cl.includes('「无出口」只说了「没结算成 fact」'));
}

// ---------- 输出 ----------
console.log('==== 无出口键消费点分档自证（第 360 轮）====');
for (const o of oks) console.log('  ✅ ' + o);
for (const f of fails) console.log('  ❌ ' + f);
const total = oks.length + fails.length;
if (fails.length) {
    console.log('❌ RESULT: FAIL —— 无出口键消费点分档自证 ' + oks.length + '/' + total + '，'
        + fails.length + ' 条不成立：判据被写松 / 写反 / 或渗进 --enforce 判红');
    process.exitCode = 1;
} else {
    console.log('✅ RESULT: PASS —— 无出口键消费点分档自证 ' + oks.length + '/' + total
        + '（分档 7 · 真树 7 · 落地 4）');
}
