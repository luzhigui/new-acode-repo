// V1.0.0 | 2026-12-28 看板 #485：过期证人/恒真下界断言家族普查（只读观察；文件：tests/witness-freshness-audit.mjs）
// 背景：#481 实证 tests/_lib/static-truth-slice.mjs selfCheck 的 DUP_WITNESS 把已收口的 fail 标 expect:true，
//   且下界写死 identical.length < 1 —— 真树收口越成功越假红（过期证人 + 写死真树下界）。本件把同款家族做成
//   可复算清单：① 逐条登记（文件 + 符号锚点 + 判据形态 + 处置结论），每次运行实时解析当前行号并核对锚点是否还在；
//   ② 新面孔扫描（未登记的 *_WITNESS 证人表 / 带「应 ≥ 数字」+失灵文案的下界断言）→ 未登记即 EXIT=1。
// 只读观察：不改任何判据/阈值/基线/退码。
// 用法：node tests/witness-freshness-audit.mjs [--selftest]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const VER = 'tests/witness-freshness-audit.mjs V1.0.0';
const here = path.dirname(fileURLToPath(import.meta.url));
const SELF = 'witness-freshness-audit.mjs';

// ── 家族登记表（唯一裁决处）──────────────────────────────────────────────
//   verdict：合成牙 = 正路径已改内存合成样本，不再靠真树留重复/留命中；
//            保留   = 经复核属合理覆盖面下限/棘轮，不改（写明理由）；
//            待确认 = 属计数/样本窗口快照，改动会碰阈值/基线口径，按协议挂「待确认」。
//   in：当前应存在的锚点正则（在 file 源码里必须命中 ≥1 行；否则报「锚点漂移」待复核）
//   gone：改造前的老写法正则（存在则说明旧病还在 → 报红）
const FAMILY = [
    {
        id: 'F01', file: 'tests/_lib/static-truth-slice.mjs', kind: '过期证人表',
        in: /const DUP_WITNESS = \[/, gone: null,
        form: '真树逐字重复证人表（旧：fail 标 expect:true，真树收口到 0 就假红；且下界写死 identical.length < 1）',
        verdict: '合成牙',
        note: '#481 已治：fail 证人改 expect:false 核销；下界改由 expect:true 证人数量推导；classifyDupGroups 内存合成正/负/排除三牙',
    },
    {
        id: 'F02', file: 'tests/_lib/static-truth-slice.mjs', kind: '写死真树下界',
        in: /\.identical\.length < expectedIdentical/, gone: /identical\.length < 1\b/,
        form: '逐字重复组数下界（旧：写死 ≥1，收口越干净越假红）',
        verdict: '合成牙',
        note: '#481 已治：expectedIdentical = DUP_WITNESS.filter(w => w.expect).length，允许为 0；覆盖面由合成牙保',
    },
    {
        id: 'F03', file: 'tests/_lib/static-truth-slice.mjs', kind: '写死真树下界',
        in: /syn15\.closed\.length !== 1/, gone: /a9\.closed\.length === 0/,
        form: 'auditStripCopies「已收口 ≥1」真树正路径下界（旧：closed.length === 0 即报 import 检测失灵）',
        verdict: '合成牙',
        note: '#485 已治：抽出纯函数 classifyStripRecs，自证改 3 条内存合成样本（已收口/未收口/无定义忽略）；真树只留 open 棘轮与豁免表',
    },
    {
        id: 'F04', file: 'tests/_lib/static-truth-slice.mjs', kind: '过期证人表',
        in: /syn21\.renamed\.length !== 1/, gone: /const LITERAL_WITNESS = \[/,
        form: '改名重复常量真树证人（旧：LITERAL_WITNESS 要求真树必须还留 MAIN_DIRS⇄CORPUS_DIRS 一对）',
        verdict: '合成牙',
        note: '#485 已治：抽出纯函数 classifyLiteralSets，自证改内存合成正/负/部分重叠/族聚四牙；真树只留族数/单族份数/覆盖面下限',
    },
    {
        id: 'F05', file: 'tests/_lib/static-truth-slice.mjs', kind: '写死真树下界',
        in: /d11\.items\.length < 10\b/, gone: null,
        okLines: /扫描覆盖面塌了，第三条线索等于没装/,
        form: '字符串清单扫描条数下限（应 ≥ 10）：覆盖面塌陷守卫',
        verdict: '保留',
        note: '属覆盖面下限不是重复证人：主代码/测试收缩导致清单变少时应复核常量本身，保留不改',
    },
    {
        id: 'F06', file: 'tests/sandbox-fragility-scan.mjs', kind: '写死真树下界',
        in: /unversionedCount < MIN_UNVERSIONED/, gone: null,
        form: '非版本化地基规模下限（枚举面塌了本件会恒绿）',
        verdict: '保留',
        note: '恒绿守卫、非重复证人；MIN_UNVERSIONED=1 只在真的一处地基都不引用时红，保留',
    },
    {
        id: 'F07', file: 'tests/foundation-portability.mjs', kind: '写死真树下界',
        in: /claimedCount === 0/, gone: null,
        form: '可携化面为空守卫（claimedCount === 0 即报依赖绑定塌了）',
        verdict: '保留',
        note: '恒绿守卫、非重复证人；真出现「体检项全不碰非版本化地基」才是异常，保留',
    },
    {
        id: 'F08', file: 'tests/ver-drift-selftest.mjs', kind: '过期登记计数',
        in: /const EXPECT_NO_LOG = \d+;/, gone: null,
        form: '断言⑬「有 VER 无日志文件数 == 登记值」：按 main 实测重校的计数快照（当前登记 247，本轮实测 227 已不一致）',
        verdict: '待确认',
        note: '计数/登记快照属阈值口径红线，按协议不自行改数；待拍板：是否按 main 实测 247→227（与 ver-drift 其余 20 条漂移一并清）',
    },
    {
        id: 'F09', file: 'tests/coverage-semantics-behavior-probe.mjs', kind: '写死样本下界',
        in: /if \(unreached\.length === 0\) gaps\.push/, gone: null,
        form: '回放样本窗口内必须含「未跑到」类规则（否则 gaps 报正证缺失）',
        verdict: '待确认',
        note: '属回放窗口样本依赖（不是自证证人表）；若主代码修完所有未跑到规则会假报缺口，改判据需拍板，先登记待确认',
    },
];

const RE_WITNESS_DECL = /^\s*(?:export\s+)?const\s+([A-Z0-9_]+WITNESS[A-Z0-9_]*)\s*=\s*\[/;
const RE_FLOOR_MSG = /应\s*[≥>=]+\s*\d/;
const RE_BLIND_KW = /失灵|塌陷|塌|没点出|没报出|没识别|没抓到|一条[^'\n]{0,12}都没|一个[^'\n]{0,12}都没|恒绿|覆盖面|已收口/;

export function listFiles(dir, acc = []) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (ent.isDirectory()) {
            if (ent.name === '_archive' || ent.name === 'node_modules' || ent.name === '.mut') continue;
            listFiles(path.join(dir, ent.name), acc);
        } else if (/\.(mjs|js)$/.test(ent.name) && ent.name !== SELF) {
            acc.push(path.join(dir, ent.name));
        }
    }
    return acc;
}

/** 在给定源码文本里找锚点；返回 {line, snippet} 或 null */
export function findAnchor(text, re) {
    const lines = text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
        if (re.test(lines[i])) return { line: i + 1, snippet: lines[i].trim().slice(0, 130) };
    }
    return null;
}

/** 新面孔扫描：未登记的 *_WITNESS 表 + 「应 ≥ 数字」带失灵文案的下界断言 */
export function scanNewFaces(sources, family = FAMILY) {
    const hits = [];
    for (const { file, text } of sources) {
        const lines = text.split(/\r?\n/);
        const hasSelf = /selfCheck|selfTest|runSelfChecks|--selftest|--selfcheck|自证/.test(text);
        for (let i = 0; i < lines.length; i++) {
            const ln = lines[i];
            const m = RE_WITNESS_DECL.exec(ln);
            if (m) {
                const known = family.some(f => f.file === file && f.in.source.includes(m[1]));
                if (!known) hits.push({ file, line: i + 1, kind: '新证人表', snippet: ln.trim().slice(0, 130) });
            }
            if (hasSelf && RE_FLOOR_MSG.test(ln) && RE_BLIND_KW.test(ln)) {
                const known = family.some(f => f.file === file && (f.in.test(ln) || (f.okLines && f.okLines.test(ln))));
                if (!known) hits.push({ file, line: i + 1, kind: '新写死下界', snippet: ln.trim().slice(0, 130) });
            }
        }
    }
    return hits;
}

function selfCheck() {
    const fails = [];
    const synFam = [{ id: 'T1', file: 'syn.mjs', kind: '过期证人表', in: /const OLD_WITNESS = \[/, gone: null, form: '合成样本', verdict: '合成牙', note: '自证' }];
    const synSrc = [{ file: 'syn.mjs', text: "const OLD_WITNESS = [\n];\n\nfunction selfCheck() {\n  if (x.length === 0) fails.push('检测失灵：应 ≥ 1');\n}\n" }];
    const nf = scanNewFaces(synSrc, synFam);
    if (!nf.some(h => h.kind === '新写死下界')) fails.push('自证：未登记的新写死下界没被扫出来');
    if (nf.some(h => h.kind === '新证人表')) fails.push('自证：已登记证人表被误报为新面孔');
    const a = findAnchor(synSrc[0].text, synFam[0].in);
    if (!a || a.line !== 1) fails.push('自证：锚点行号解析错（应为第 1 行）');
    if (findAnchor(synSrc[0].text, /NOT_THERE/)) fails.push('自证：不存在的锚点竟命中');
    // 反例：无失灵关键词的普通「应 ≥」文案不算新面孔
    const plain = scanNewFaces([{ file: 'p.mjs', text: "function selfCheck(){\n  rows.push('应 ≥ 5 条样本');\n}\n" }], synFam);
    if (plain.length) fails.push('自证：无检测失灵语义的普通断言被误报');
    if (fails.length) {
        console.error('❌ witness-freshness-audit --selftest：\n  - ' + fails.join('\n  - '));
        process.exitCode = 1;
        return;
    }
    console.log('✅ witness-freshness-audit --selftest：5/5 PASS（' + VER + '）');
}

if (process.argv.includes('--selftest')) {
    selfCheck();
} else {
    const root = path.dirname(here);
    const files = listFiles(here).map(f => ({ file: path.relative(root, f).replace(/\\/g, '/'), abs: f }));
    const textOf = new Map(files.map(f => [f.file, fs.readFileSync(f.abs, 'utf8')]));
    console.log('== 过期证人/恒真下界断言家族普查（' + VER + '）==');
    const tally = {};
    let bad = 0;
    for (const f of FAMILY) {
        const text = textOf.get(f.file);
        const hit = text ? findAnchor(text, f.in) : null;
        const goneHit = f.gone && text ? findAnchor(text, f.gone) : null;
        tally[f.verdict] = (tally[f.verdict] || 0) + 1;
        console.log('[' + f.verdict + '] ' + f.id + ' · ' + f.file + ':' + (hit ? hit.line : '?') + ' · ' + f.kind);
        console.log('    判据形态：' + f.form);
        console.log('    当前锚点：' + (hit ? hit.snippet : '⚠ 锚点漂移（源码里找不到登记锚点，请复核本行）'));
        if (f.gone && goneHit) console.log('    ⚠ 旧病写法仍命中：' + f.file + ':' + goneHit.line + ' — ' + goneHit.snippet);
        console.log('    处置：' + f.note);
        if (!hit || goneHit) bad++;
    }
    const newFaces = scanNewFaces(files.map(f => ({ file: f.file, text: textOf.get(f.file) })));
    for (const h of newFaces) {
        bad++;
        console.log('[未登记] ' + h.file + ':' + h.line + ' · ' + h.kind + '\n    ' + h.snippet);
    }
    console.log('统计：家族登记 ' + FAMILY.length + ' 条（' + Object.entries(tally).map(([k, n]) => k + ' ' + n).join(' / ') + '）· 新面孔 ' + newFaces.length + ' 条');
    if (bad) {
        console.log('RESULT: FAIL —— ' + bad + ' 处待复核（锚点漂移 / 旧病仍在 / 未登记新面孔）');
        process.exitCode = 1;
    } else {
        console.log('RESULT: PASS —— 家族 ' + FAMILY.length + ' 条锚点全部在位、旧病写法全已消除、无未登记新面孔');
    }
}