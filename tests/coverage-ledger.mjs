// tests/coverage-ledger.mjs — 体检覆盖总账 V1.8.0
// 第 361 轮：给 358 的「同源共享状态」27 组补两列可复算事实 ——「谁写谁读」与「写点是不是同一个实例」。
//   ★ 认账（358 §7 下轮优先② 的旧账）：358 的措辞是「两项机制的 module 文件写同一个 state 键 ⇒ 一个状态面撑两项机制」。
//     前半句可复算，后半句是推出来的 —— 键写在**谁的** state 上，358 没看。实测 27 组里：
//       单写多读（别家只读）0 组 · 各写各读 9 组 · 单写同文件读 15 组 · 无写点 3 组。
//     即「一个状态面撑两项」的字面形态在本仓**一组都没有**；_jinMai 是最典型反例：310 写宋青书自己的 target.state、
//     327 写杨逍自己的 target.state，两人施于**各自对手**，只是变量名撞车 —— 不是共享数据。
//   ★ 收口两次（都记在 §2）：① 第一版把「接收者表达式字符串相同」当成同一个对象 ⇒ _jinMai 被印成「同一实例」；
//     ② 第一版按机制行统计读点，漏掉同一文件里未登记的辅助函数 ⇒ 别家只读恒为 0。两处都由自证 K361 咬住。
//   只加两列，27 组键名账一字未动（作为反证），不进 --enforce。
// 第 360 轮：给 359 的「无出口状态键」4 项补一列「谁在读」（消费点分档，观察桶、不进 --enforce）。
//   ★ 先纠一处口径：359 的「无出口」只说了「没结算成 fact」，没说过「没人读」；但读起来容易读成后者。
//     实仓反证：宋青书/杨逍的 _jinMai 在 core/214-battle-shared.js:212 就是治疗打折的取数点（`st._jinMai.ratio` 直接乘进
//     applied），core/217:222 还拿它算面板描述 —— 数值在战斗里生效，只是规则与契约都读不到这个比例。
//     359 只扫了 tests/health-rules 与 stat-decl（两条断言链），没扫引擎（core/render/ui/modules），所以「无出口」成立、但「无消费」不成立。
//   分档（四档都是「谁在读」这个可复算事实，不猜意图）：
//     L1 真盲区：除写入外全仓零读点 ⇒ 纯私货，才真该问「是不是漏了」
//     L2 引擎旁路：core/ 有读点，数值在结算里生效，但没有 fact ⇒ 规则/契约看不见这个数（这才是「该不该补出口」的候选）
//     L3S 跨模块模块：别的 modules 文件读它，core 不读
//     L3  模块自用+界面：只有写入模块自读（+ render/ui 展示）
//   ★ 声明表 core/218-state-keys.js 不算消费点：它登记 type/default、不读值。不排除会把 4 项全推成 L2 —— 自证 K360f 专门咬这条。
//   ★ 只出分档、不判红：L2 该不该补 fact 出口要白天拍板（动主代码），夜间只把名单分好。
// 第360轮主线融合（观察桶）：从夜间第357/358/359轮整段搬入四个「只显形、不判红」的语义块——
//   共享识别词/本名占比/命中落点（357）、表面命中/同源共享状态/同源同值（358）、无出口状态键（359）。
//   ★ 判定行/候选口径/退码逐字未动：夜间355历史号认领（legacyIssues）与356坐标校验
//     （newStaleCoords/shrunkCoords）都往 --enforce 判定行加了退码项，属改判据，按跨线纪律只登记不搬。
//   这四桶全部不进 --enforce，故可安全融合；抬版本只为落地痕迹（各 case 要求 ≥V1.6.0），非改判据。
//   359 口径纠错原话（case K359h 落地证据）：358 的「表面命中」在 module 里找「断言行」——module 是引擎，
//     逐节点扫过读过 value 字段的 module，测试语句一条都没有；那个读数的真实含义是「本模块内没人直接断言」。
//     本仓断言链只有两条（规则按 fact 记账 / stat-decl 按契约核），入口都是「状态 → fact」，故 359 改量「状态键有无出口」。
// 第356轮主线融合：从夜间第354轮整段搬入「结构豁免+登记册棘轮」语义块；判定行/候选口径/退码逐字未动。
// 第 354 轮：GROUP_WHITELIST 由「裸名字豁免」收为「结构豁免 + 登记册棘轮」（见 §4 注释）。判据口径未动，
//   只把豁免条件从「名字在册」改成「该 group 只在 addMod/addBuff 标签位出现且不走 recordHpAudit 通道」。
// 作用：把「机制清单 ↔ 规则 ↔ 数值契约 ↔ 账本 group」合成一张缺口表；只读，不改任何文件。
// 数据源：tests/_registry/*.json（域边界/归属/机制清单）+ 磁盘上的规则文件 + stat-decl 契约表。
// 用法：node tests/coverage-ledger.mjs           报告模式（恒退 0）
//       node tests/coverage-ledger.mjs --enforce 缺口服从模式（有机制零覆盖或 group 无契约则退 1）
// 说明：本工具属公共层，只有框架会话可改；机制域会话只读输出、按域认领自己的段落。

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const REG = path.join(HERE, '_registry');
const RULES_DIR = path.join(HERE, 'health-rules');
const STAT_DECL = path.join(HERE, 'stat-decl-vs-actual-check.mjs');
const ENFORCE = process.argv.includes('--enforce');

// 结构性排除项登记册：引擎有记账、但按设计不设单条契约（见体检规范「静态对账」）。
//   ★ 第 354 轮起本表不再凭名字豁免 —— 豁免由 §4 的结构条件判定（只作 addMod/addBuff 标签、不走 recordHpAudit），
//     本表只承担「登记理由」与「腐烂检测」两个职责（名字已不在实测名单里 ⇒ 报告里点名要求删登记）。
const GROUP_WHITELIST = new Set(['roundStatGrant', 'xiaoZhaoCarry']);

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(REG, name), 'utf8'));
const registryDomains = readJson('domains.json');
const domains = registryDomains.domains;
const CLAIM_FROM = registryDomains.claimFrom || 229;
const ruleDomains = readJson('rule-domains.json').files;
const contractDomains = readJson('contract-domains.json').contracts;
const mechanisms = readJson('mechanisms.json').mechanisms;

const listFiles = (dir, ext) => fs.readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => path.join(dir, f));
const read = (f) => fs.readFileSync(f, 'utf8');

// ---------- 去注释（第358轮主线融合自夜间356轮，供机制覆盖计数用） ----------
// 只认「代码里的命中」：// 行注释与 /* */ 块注释一律剥掉；字符串里的 // 不当注释（否则 URL 之类会吃掉后续代码）。
// 不做 AST 级解析 —— 本文件只需要「注释不计数」这一个性质，保守剥离足以支撑，且不引入新依赖。
//   ★ 已知边界：正则字面量里的 /* 会被误剥（本仓规则文件与 stat-decl 均未出现）。属可接受近似，已在报告里如实标注口径。
const stripComments = (src) => {
  let out = '';
  let i = 0;
  let st = 0; // 0=代码 1=行注释 2=块注释
  let quote = null;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (st === 0) {
      if (quote) {
        out += c;
        if (c === '\\') { out += n === undefined ? '' : n; i += 2; continue; }
        if (c === quote) quote = null;
        i += 1; continue;
      }
      if (c === '"' || c === "'" || c === '`') { quote = c; out += c; i += 1; continue; }
      if (c === '/' && n === '/') { st = 1; i += 2; continue; }
      if (c === '/' && n === '*') { st = 2; i += 2; continue; }
      out += c; i += 1; continue;
    }
    if (st === 1) { if (c === '\n') { st = 0; out += c; } i += 1; continue; }
    if (c === '*' && n === '/') { st = 0; i += 2; continue; }
    i += 1;
  }
  return out;
};

// 域归属：主段 slots + 补盲段 extraSlots 都要读（V1.0.1 修 301-309 误报「不属于任何域」）
const inRange = (num, seg) => Array.isArray(seg) && num >= seg[0] && num <= seg[1];
const domainOfSlot = (num) => (domains.find((d) =>
  inRange(num, d.slots) || (Array.isArray(d.extraSlots) && d.extraSlots.some((s) => inRange(num, s))) ) || {}).id || null;
const allSegs = (d) => [d.slots, ...(Array.isArray(d.extraSlots) ? d.extraSlots : [])];

// ---------- 1. 规则盘点 ----------
const rules = listFiles(RULES_DIR, '.js').map((file) => {
  const src = read(file);
  const base = path.basename(file);
  const num = Number((base.match(/^(\d+)-/) || [])[1] || 0);
  return {
    base,
    file: 'tests/health-rules/' + base,
    num,
    ruleId: (src.match(/export const (rule\d+)/) || [])[1] || '(未找到 ruleId)',
    name: (src.match(/name:\s*'([^']+)'/) || [])[1] || '(未找到 name)',
  };
});

const ruleIssues = [];
const idMap = new Map();
for (const r of rules) {
  idMap.set(r.ruleId, (idMap.get(r.ruleId) || []).concat(r.base));
  const assigned = ruleDomains[r.base];
  if (!assigned) {
    ruleIssues.push(`规则 ${r.base} 没有域归属，请在 rule-domains.json 补登`);
    continue;
  }
  if (r.num >= CLAIM_FROM) {
    const owner = domainOfSlot(r.num);
    if (!owner) ruleIssues.push(`新规则 ${r.base} 的号段 ${r.num} 不在任何域（${CLAIM_FROM} 起）内`);
    else if (owner !== assigned) ruleIssues.push(`新规则 ${r.base} 号段属 ${owner}，但归属写了 ${assigned}`);
  }
}
for (const [id, files] of idMap) {
  if (files.length > 1) ruleIssues.push(`同号导出 ${id}：${files.join(' / ')}（121 已用别名隔离，可继续；新文件请避开）`);
}
for (const base of Object.keys(ruleDomains)) {
  if (!rules.some((r) => r.base === base)) ruleIssues.push(`rule-domains.json 登记了不存在的文件 ${base}`);
}

// ---------- 2. 数值契约盘点 ----------
const statDeclText = read(STAT_DECL);
const contractIds = [...new Set([...statDeclText.matchAll(/id:\s*'([A-Z][A-Z0-9_]+)'/g)].map((m) => m[1]))];
const contractIssues = [];
for (const id of contractIds) if (!contractDomains[id]) contractIssues.push(`契约 ${id} 没有域归属`);
for (const id of Object.keys(contractDomains)) if (!contractIds.includes(id)) contractIssues.push(`contract-domains.json 登记了不存在的契约 ${id}`);

// ---------- 3. 机制覆盖 ----------
// 第358轮主线融合自夜间356轮：计数文本改为「去注释后的代码」。旧写法对整段文本（含注释）计数，
//   任一词命中一次即算有判据 —— 实测多条机制的「覆盖」只在 stat-decl / 规则头部历史叙述注释里出现，
//   代码口径下命中为 0，属注释撑起来的假绿。本轮保留 raw（含注释）计数，只用于报告「仅注释命中」这一观察桶，
//   不再参与 status 判定。判定口径、候选生成、group 契约口径一字未动。
const ruleRawText = rules.map((r) => read(path.join(ROOT, r.file))).join('\n');
const ruleCodeText = rules.map((r) => stripComments(read(path.join(ROOT, r.file)))).join('\n');
const declRawText = statDeclText;
const declCodeText = stripComments(statDeclText);
const countKw = (text, kws) => kws.reduce((n, kw) => n + (text.split(kw).length - 1), 0);
const mechRows = mechanisms.map((m) => {
  const kws = (m.scan && m.scan.length ? m.scan : [m.name]);
  const ruleHit = countKw(ruleCodeText, kws);
  const contractHit = countKw(declCodeText, kws);
  const ruleHitRaw = countKw(ruleRawText, kws);
  const contractHitRaw = countKw(declRawText, kws);
  const status = ruleHit > 0 && contractHit > 0 ? 'full' : ruleHit > 0 || contractHit > 0 ? 'partial' : 'none';
  const statusRaw = ruleHitRaw > 0 && contractHitRaw > 0 ? 'full' : ruleHitRaw > 0 || contractHitRaw > 0 ? 'partial' : 'none';
  // 仅注释命中：旧口径算命中、代码口径为 0 —— 旧口径的「覆盖」实际只有注释撑腰（观察桶，不判红）
  const commentOnly = {
    rule: ruleHitRaw > 0 && ruleHit === 0,
    contract: contractHitRaw > 0 && contractHit === 0,
  };
  // 第360轮观察桶依赖：kws（识别词表）+ 多词命中数。只暴露既有局部变量，不改 status 判定口径。
  const kwHitRule = kws.filter((kw) => ruleCodeText.includes(kw)).length;
  const kwHitContract = kws.filter((kw) => declCodeText.includes(kw)).length;
  return { ...m, kws, ruleHit, contractHit, status, ruleHitRaw, contractHitRaw, statusRaw, commentOnly,
    kwTotal: kws.length, kwHitRule, kwHitContract };
});
const commentOnlyMechs = mechRows.filter((r) => r.commentOnly.rule || r.commentOnly.contract);

// ---------- 3b. 共享识别词 / 本名占比 / 借来的覆盖（第360轮融合自夜间357轮，观察桶、不判红） ----------
// 由头：鹿杖客与鹤笔翁靠同一个「玄冥」拿契约命中。量到底：那一处命中是 stat-decl 里的 XUAN_MING_DOT
//   —— 玄冥二老共用的中毒 DoT 契约，不是两人的招式。一个证据同时被算成两项机制的覆盖，计数上不可见。
//   只显形、不判红：同门共用词可能是设计，判红会逼人删同义词，属反向激励。
const sharedKwGroups = (() => {
  const byWord = new Map();
  for (const r of mechRows) for (const w of r.kws) byWord.set(w, (byWord.get(w) || []).concat(r.id));
  const out = [];
  for (const [w, ids] of byWord) {
    const uniq = [...new Set(ids)];
    if (uniq.length < 2) continue;
    const rows = uniq.map((id) => mechRows.find((r) => r.id === id));
    out.push({ word: w, ids: uniq, names: rows.map((r) => r.name), rows });
  }
  return out.sort((a, b) => a.word.localeCompare(b.word));
})();
const sharedWordIds = new Map();
for (const g of sharedKwGroups) sharedWordIds.set(g.word, g.ids);
const ruleFiles = rules.map((r) => ({ base: r.base, code: stripComments(read(path.join(ROOT, r.file))) }));
const ownNameRuleHits = (m) => {
  const body = m.name.replace(/·.*$/, '');
  return ruleFiles.reduce((n, f) => n + (f.code.split(body).length - 1), 0);
};
const mechKwReport = mechRows.map((r) => {
  const exclusive = r.kws.filter((w) => !sharedWordIds.has(w));
  const shared = r.kws.filter((w) => sharedWordIds.has(w));
  const ownRuleHit = ownNameRuleHits(r);
  const ownShare = r.ruleHit > 0 ? ownRuleHit / r.ruleHit : null;
  const borrowed = r.status === 'full' && shared.length > 0 && ownRuleHit === 0;
  return { id: r.id, name: r.name, domain: r.domain, exclusive, shared, ruleHit: r.ruleHit, ownRuleHit, ownShare, borrowed, status: r.status };
});
const borrowedCoverage = mechKwReport.filter((r) => r.borrowed);
const thinOwnShare = mechKwReport.filter((r) => r.status === 'full' && r.shared.length > 0 && r.ownRuleHit > 0 && r.ownShare != null && r.ownShare < 0.25);

// ---------- 3c. 命中落点（第360轮融合自夜间357轮，观察桶、不判红） ----------
// 坐标有效但关键词在本模块零命中 ⇒ 这份覆盖的来源不在被登记的源文件里。只算读数，不判红。
const moduleHitRows = mechRows.map((r) => {
  const p = path.join(ROOT, r.module);
  let inModule = 0;
  try {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      const code = stripComments(read(p));
      inModule = r.kws.reduce((n, kw) => n + (code.split(kw).length - 1), 0);
    }
  } catch { inModule = 0; }
  return { id: r.id, name: r.name, module: r.module, inModule, ruleHit: r.ruleHit, contractHit: r.contractHit };
});
const moduleZeroHit = moduleHitRows.filter((r) => r.inModule === 0 && (r.ruleHit > 0 || r.contractHit > 0));

// ---------- 3d. 表面命中 / 同源共享状态 / 同源同值（第360轮融合自夜间358轮，观察桶、不判红） ----------
// 只认「读没读 value 字段」这个可复算事实，不猜「像不像判据」（猜意图=按名字判形态的老病）。
const VALUE_FIELDS = ['dotPercents', 'duration', 'ratio', 'bonus', 'bonusRatio', 'value', 'stacks', 'maxStacks', 'perStack', 'percent', 'threshold'];
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const ASSERT_WORD_RE = /expect|assert|equal|toBe|期望|应|必须|断言/;
function moduleTextOf(m) {
  const p = path.join(ROOT, m.module);
  try {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return stripComments(read(p));
  } catch { /* 读不到按空处理：与 3c 口径一致 */ }
  return '';
}
// 表面命中：本模块读了该项的 value 字段，但这些字段一次都没出现在断言语境里
const surfaceHits = [];
for (const r of mechRows) {
  if (r.status !== 'full' && r.status !== 'partial') continue;
  const code = moduleTextOf(r);
  if (!code) continue;
  const readFields = VALUE_FIELDS.filter((f) => new RegExp(`\\.${f}\\b`).test(code));
  if (!readFields.length) continue;
  const assertLines = code.split('\n').filter((ln) => ASSERT_WORD_RE.test(ln) || /\b(?:EXPECT|GOLDEN|WANT)_[A-Z0-9_]+\b/.test(ln)).join('\n');
  const assertedFields = readFields.filter((f) => new RegExp(`(?<![A-Za-z0-9_$])${f}(?![A-Za-z0-9_$])`).test(assertLines));
  if (assertedFields.length === 0) surfaceHits.push({ id: r.id, name: r.name, module: r.module, readFields });
}
// 同值项：module 里同一数值字面量既出现在断言行、又出现在该机制 name/scan 的同一行
const sameValueItems = [];
for (const r of mechRows) {
  const code = moduleTextOf(r);
  if (!code) continue;
  const nameish = [r.name, ...(r.kws || [])].filter((w) => w && w.length >= 2);
  const lines = code.split('\n');
  const values = new Set();
  for (const ln of lines) {
    if (!ASSERT_WORD_RE.test(ln) && !/\b(?:EXPECT|GOLDEN|WANT)_[A-Z0-9_]+\b/.test(ln)) continue;
    for (const m2 of ln.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)(?![\w.])/g)) {
      if (Number(m2[1]) === 0 || Number(m2[1]) === 1) continue;
      values.add(m2[1]);
    }
  }
  const shared = nameish.filter((w) => lines.some((ln) => nameish.some((x) => ln.includes(x)) && [...values].some((v) => new RegExp(`(?<![\\w.])${escapeIdent(v)}(?![\\w.])`).test(ln)) && ln.includes(w)));
  if (shared.length) sameValueItems.push({ id: r.id, name: r.name, words: [...new Set(shared)], values: [...values] });
}
// 同源共享状态：只认被写的 state 键（至少要有一处赋值），两项及以上机制的 module 共享同一个被写的键 ⇒ 成组
const WRITE_RE = (k) => new RegExp(`(?:\\bstate\\.${escapeIdent(k)}\\s*=(?!=)|Object\\.assign\\(\\s*[A-Za-z0-9_.]+\\.state\\s*,\\s*\\{[^}]*?\\b${escapeIdent(k)}\\s*:)`, 's');
const stateKeysOfFile = new Map();
for (const r of mechRows) {
  if (stateKeysOfFile.has(r.module)) continue;
  const code = moduleTextOf(r);
  const written = new Set();
  if (code) {
    const seen = new Set([...code.matchAll(/\bstate\.(_[A-Za-z][A-Za-z0-9_]*)/g)].map((m2) => m2[1]));
    for (const k of seen) if (WRITE_RE(k).test(code)) written.add(k);
  }
  stateKeysOfFile.set(r.module, written);
}
const sharedStateGroups = (() => {
  const byKey = new Map();
  for (const r of mechRows) {
    for (const k of stateKeysOfFile.get(r.module) || []) byKey.set(k, (byKey.get(k) || []).concat(r.id));
  }
  const out = [];
  for (const [k, ids] of byKey) {
    const uniq = [...new Set(ids)];
    if (uniq.length < 2) continue;
    out.push({ key: k, ids: uniq, names: uniq.map((id) => (mechRows.find((r) => r.id === id) || {}).name || id) });
  }
  return out.sort((a, b) => a.key.localeCompare(b.key));
})();

// ---------- 3e. 无出口状态键（第360轮融合自夜间359轮，观察桶、不判红） ----------
// 带数值载荷的 state._键，既无以它为 group 的 recordHpAudit、无 stateKey 声明、规则/契约里也没点名它
//   ⇒ 规则通道与契约通道都读不到它。收窄：只认带数值载荷的写入（布尔标记不是问题而是设计）。
const STATE_KEY_DECL_RE = (k) => new RegExp(`stateKey\\s*:\\s*'${escapeIdent(k)}'`);
const payloadWritesOf = (code) => {
  const out = new Map();
  for (const ln of code.split('\n')) {
    const m2 = ln.match(/\bstate\.(_[A-Za-z][A-Za-z0-9_]*)\s*=(?!=)([^;]*)/);
    if (!m2) continue;
    const rhs = m2[2];
    const fields = VALUE_FIELDS.filter((f) => new RegExp(`\\b${f}\\b`).test(rhs));
    if (!fields.length) continue;
    out.set(m2[1], fields);
  }
  return out;
};
const deadStateKeys = [];
for (const r of mechRows) {
  const code = moduleTextOf(r);
  if (!code) continue;
  const writes = payloadWritesOf(code);
  if (!writes.size) continue;
  const auditGroups = [...code.matchAll(/recordHpAudit\([^,]+,\s*'([^']+)'/g)].map((m2) => m2[1]);
  const stemOf = (k) => k.replace(/^_+/, '');
  const orphan = [...writes.entries()]
    .filter(([k]) => {
      const stem = stemOf(k);
      const hasAudit = auditGroups.some((g) => g.toLowerCase().includes(stem.toLowerCase()));
      const namedInJudges = ruleFiles.some((f) => f.code.includes(k)) || declCodeText.includes(k);
      return !hasAudit && !namedInJudges && !STATE_KEY_DECL_RE(k).test(code);
    })
    .map(([k, f]) => ({ k, f }));
  if (orphan.length) deadStateKeys.push({ id: r.id, name: r.name, module: r.module, orphan, total: writes.size });
}

// ---------- 3f. 无出口键的消费点分档（第 360 轮新增，观察桶、不判红） ----------
// 由头（359 §7 下轮优先②）：「三条真候选逐条量该不该有 fact 出口」。
//   量的第一件事：「无出口」说的是「没结算成 fact」，不等于「没人读」。359 只扫了两条断言链（规则 + stat-decl），
//   没扫引擎目录；而 _jinMai 的取数点就在 core/214 的治疗打折里。先把「谁在读」量出来，才谈得上「该不该补出口」。
const CONSUMER_DIRS = ['core', 'modules', 'render', 'ui', 'infra'];
// ★ 声明表不是消费点：core/218-state-keys.js 只登记 type/default（`_jinMai: { type: OBJECT, default: null }`），
//   它出现在那里只证明「字段登记过」，不证明有人读值。不排除会把 4 项全推成 L2 —— 这就是「按名字认形态」。
const STATE_DECL_FILE = 'core/218-state-keys.js';
const consumerFiles = [];
for (const d of CONSUMER_DIRS) {
  const dir = path.join(ROOT, d);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
  for (const f of listFiles(dir, '.js')) {
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    if (rel === STATE_DECL_FILE) continue;
    try { consumerFiles.push({ rel, code: stripComments(read(f)) }); } catch { /* 读不到跳过，与 3c 口径一致 */ }
  }
}
// 一行算不算「读该键」：先抹掉赋值左值（`.键 =` 但不是 ==/=>），再看剩下还有没有 `.键`。
//   `st._jinMai = { ...st._jinMai }` 抹左值后右侧仍在 ⇒ 算读（复制也是读）；`unit.state._hcStacks = next` 全抹 ⇒ 不算读。
const lineReadsKey = (ln, key) => {
  const esc = escapeIdent(key);
  //   ★ 只对键尾加边界：点号本身就是左边界，把 `(?<![A-Za-z0-9_$])` 也套在 `\.` 前面会永远匹配不到
  //     （`st._jinMai` 里点前面正是 `t`）—— 第一版就是这样把 4 项全印成 L1 的，自证 K360a 当场咬住。
  const hit = new RegExp(`\\.${esc}(?![A-Za-z0-9_$])`);
  if (!hit.test(ln)) return false;
  const rhs = ln.replace(new RegExp(`\\.${esc}\\s*=(?!=)`, 'g'), '.ASSIGNED');
  return hit.test(rhs);
};
const consumersOfKey = (key, ownerModule) => {
  const hits = { core: [], module: [], ui: [], self: [] };
  for (const f of consumerFiles) {
    let n = 0;
    const lines = f.code.split('\n');
    for (let i = 0; i < lines.length; i += 1) if (lineReadsKey(lines[i], key)) n += 1;
    if (!n) continue;
    const at = `${f.rel}:${lines.findIndex((ln) => lineReadsKey(ln, key)) + 1}`;
    if (f.rel === ownerModule) hits.self.push({ at, n });
    else if (f.rel.startsWith('core/')) hits.core.push({ at, n });
    else if (f.rel.startsWith('modules/')) hits.module.push({ at, n });
    else hits.ui.push({ at, n });
  }
  return hits;
};
// 分档只看优先级最高的那一层，避免「有位 UI 标记」就把引擎旁路降格。
const tierOfHits = (h) => (h.core.length ? 'L2'
  : h.module.length ? 'L3S'
    : h.ui.length ? 'L3U'
      : h.self.length ? 'L3'
        : 'L1');
const consumerTiers = [];
for (const r of deadStateKeys) {
  for (const o of r.orphan) {
    const hits = consumersOfKey(o.k, r.module);
    const tier = tierOfHits(hits);
    const spot = (hits.core[0] || hits.module[0] || hits.ui[0] || hits.self[0] || { at: '—' }).at;
    consumerTiers.push({ id: r.id, name: r.name, module: r.module, key: o.k, fields: o.f, tier, spot, hits });
  }
}
const tierName = { L1: '真盲区', L2: '引擎旁路', L3S: '跨模块自用', L3U: '模块自用+界面', L3: '仅模块自用' };

// ---------- 3g. 同源共享状态的「共享性质」分档（第 361 轮新增，观察桶、不判红） ----------
// 由头（358 §7 下轮优先② 的旧账，360 §7 下轮优先② 再次点名）：「同源共享状态挑 2 至 3 组量读数互相污染」。
//   量之前先认账：358 这一桶的措辞是「两项及以上机制的 module 文件写同一个 state 键 ⇒ 一个状态面撑两项机制」。
//   前半句可复算（两个 module 都写了 `state._键 =`），后半句「一个状态面」是**推出来的**，不是量出来的 ——
//   键写在谁的 state 上，358 没看。这正是本仓反复清的那款「按名字认形态」：两个玩家用同一个键名，不等于共用一份数据。
// 本轮只加一列「共享的性质」，27 组的分组与计数一字不动（作为反证）。判定只认一个可复算事实：
//   写入点的接收者是不是**同一个实例**。分四档：
//     S1 同一实例：写入态是 `X.state._键 =`，两文件写的是同一个表达式（如 `target.state`），或一方写、另一方读同一表达式
//        ⇒ 才配称「一个状态面撑两项」。
//     S2 各自实例：全部写入都是 `self.state._键 =` / `unit.state._键 =` 这类「写到自己身上」，
//        且两文件写的接收者表达式不同 ⇒ 同一个**键名**，各自的数据面；只是同名，不是共享。
//     S3 第三方承载：写入点接收者是 `target.state` / `victim.state` 这类对他者施加（抑疗、点穴），
//        两机制对**不同角色**各挂一份 ⇒ 也不是共享，是「同一条机制被两人各打一份」。
//     S0 判不了：无写入点解析成上述任一同构形态（含 Object.assign 形态、无 state. 前缀的动态写入）⇒ 如实印「判不了」，不硬猜。
//   ★ 只分档、不判红、不改 27 组：分组是「键名账」，分档是「实例账」，两本账分开记就不互相污染。
const SHARED_TIER_NAME = { S1: '同一实例', S2: '各自实例', S3: '第三方承载', S0: '判不了' };
// 解析一行写入的接收者表达式：`X.state._键 =` ⇒ 'X.state'（取到 state 为止，去掉属性链尾）
const writeReceiversOf = (code, key) => {
  const esc = escapeIdent(key);
  const out = [];
  for (const ln of code.split('\n')) {
    const m2 = ln.match(new RegExp(`([A-Za-z_$][A-Za-z0-9_$.]*\\.[A-Za-z_$][A-Za-z0-9_$]*)\\.${esc}\\s*=(?!=)`));
    if (m2) out.push(m2[1].replace(/^this\./, ''));
    // Object.assign(X.state, { 键: ...}) / 多行形态：把接收者也解析出来，否则整批落进「判不了」是假盲区
    const m3 = ln.match(new RegExp(`Object\\.assign\\(\\s*([A-Za-z_$][A-Za-z0-9_$.]*\\.state)[^)]*\\b${esc}\\s*:`, 's'));
    if (m3) out.push(m3[1].replace(/^this\./, ''));
  }
  // 多行 Object.assign：键在新行、接收者在上几行 —— 只在行内没解析到时补一次全文匹配
  if (!out.length) {
    const m4 = code.match(new RegExp(`Object\\.assign\\(\\s*([A-Za-z_$][A-Za-z0-9_$.]*\\.state)[\\s\\S]{0,200}?\\b${esc}\\s*:`, 's'));
    if (m4) out.push(m4[1].replace(/^this\./, ''));
  }
  return [...new Set(out)];
};
// 「写到自己身上」的接收者：self / unit / u / me / 本文件里 state 的裸别名 —— 用固定小表，不做语义推断
const SELF_RECEIVERS = new Set(['self.state', 'unit.state', 'u.state', 'me.state', 'this.state']);
// 他者承载：对他者施加（target/victim/occ/subject/角色名.state）的固定形态
const TARGET_RECV_RE = /^(?:target|victim|occ|other|subject|attacker|data\.unit|data\.target|data\.attacker|[a-z]{2,20})\.state$/;
// ★ 关键一条（第一读踩出来的）：「接收者表达式相同」不等于「同一个对象」。
//   `target.state` 在 310 里是宋青书施加的对象、在 327 里是杨逍施加的对象 —— **不同战斗的不同单位**，只是变量名撞了。
//   所以 S1 不能只看字符串相等，还要看「写入方是不是本机制的角色主体」（角色专属 module 写 `.state` 多半是写自己）。
//   本仓的判定口径（只认可复算形态）：同一 module 文件里，同键的写入必须有**两条以上不同的接收者表达式**，
//   或「一方写 A.state、另一方读同一 A.state」——才说明一份数据被两处代码共享。
//   更严的正向证据：写入态是 `本文件内某个角色对象的 state`，而同文件另一处（或另一机制文件）对**同一表达式**读值。
const isRoleModule = (module) => /^modules\/\d{3}-elite-/.test(module);
// ★ 第二读踩出来的（比第一读更要紧）：358 的组只看「两个 module 都出现了这个键」，可其中一半是**一个写、另一个只读**。
//   `_butterflyHost` 只有 322 写、其余全是读；`_linkTriggered` 只有 307 写（且写在 partner 身上）、另两处只读。
//   一个写多个读，正是「一个状态面撑多项机制」的字面意思 —— 358 对这几组**说对了**，但对 `_jinMai`（两个各写各的）
//   说错了。所以真正该印的第一列不是分档，是**写/读角色**：谁提供数据、谁消费数据。
const roleOfGroup = (key, rows) => {
  // ★ 按**文件**统计，不按机制行统计：一个 module 文件可能只登记了一项机制，却整文件读同一个键
  //   （322 的 _butterflyHost 16 处，多半读在未登记的辅助函数里）。按机制行统计会漏掉「只读方」，
  //   第一读就印出「只读 0」—— 与 358 的「按名字认形态」同型：只看了被登记的那一行。
  const files = [...new Set(rows.map((r) => r.module))];
  const per = files.map((mod) => {
    const code = moduleTextOf({ module: mod });
    const esc = escapeIdent(key);
    const lineHit = new RegExp(`\\.${esc}(?![A-Za-z0-9_$])`);
    const lineAssign = new RegExp(`\\.${esc}\\s*=(?!=)`);
    let reads = 0;
    for (const ln of code.split('\n')) {
      if (!lineHit.test(ln)) continue;
      if (!lineAssign.test(ln)) reads += 1;
    }
    return { module: mod, writes: writeReceiversOf(code, key).length, reads };
  });
  const w = per.filter((p) => p.writes > 0);
  const rOnly = per.filter((p) => p.writes === 0 && p.reads > 0);
  const selfRead = w.filter((p) => p.reads > 0);
  return { per, writers: w, readers: rOnly, selfReaders: selfRead };
};
const sharedTierOf = (key, rows) => {
  const perFile = rows.map((r) => ({ id: r.id, module: r.module, recv: writeReceiversOf(moduleTextOf(r), key) }));
  const writers = perFile.filter((p) => p.recv.length);
  if (!writers.length) return { tier: 'S0', why: '无 state. 形态写入' };
  const allRecv = [...new Set(writers.flatMap((p) => p.recv))];
  // S2：全部写入都是写自己（self/unit/u/me）—— 同一个键名，各自的数据面
  if (allRecv.every((r) => SELF_RECEIVERS.has(r))) {
    return { tier: 'S2', why: `各写自身（${allRecv.join('/')}）·${writers.length} 个文件` };
  }
  // S1：同一个状态对象被两处代码共享的**正面证据** —— 同一文件里同键出现两条不同接收者的写入（一份数据两个入口）
  const multiEntry = writers.find((p) => p.recv.length >= 2);
  if (multiEntry) {
    return { tier: 'S1', why: `${multiEntry.module.split('/').pop()} 同键 ${multiEntry.recv.length} 个写入接收者（${multiEntry.recv.join('/')}）` };
  }
  // 角色专属 module 之间「接收者字符串相同」不算同一对象：各自施于各自的对手
  const allRoleModules = writers.every((p) => isRoleModule(p.module));
  const allRecvNamed = allRecv.length > 0;
  if (allRecvNamed && allRoleModules) {
    const toOthers = allRecv.every((r) => /^(?:target|victim|occ|other|subject|attacker|data\.[a-z]+)\.state$/.test(r));
    return {
      tier: 'S3',
      why: toOthers
        ? `施加于对手（${allRecv.join('/')}），${writers.length} 个角色模块各挂一份 · 不是共享`
        : `绑定本模块角色（${allRecv.join('/')}），${writers.length} 个文件同写该对象 · 同文件读写该对象`,
    };
  }
  return { tier: 'S0', why: `接收者不同构（${allRecv.join('/')}）` };
};
const sharedTiered = sharedStateGroups.map((g) => {
  const rows = g.ids.map((id) => mechRows.find((r) => r.id === id)).filter(Boolean);
  return { ...g, ...(sharedTierOf(g.key, rows)), ...(roleOfGroup(g.key, rows)) };
});
// 按「写/读角色」再归一档（这一档才是文档 §2 要的分层）：
//   W1 单写多读：一个文件写、其余只读 ⇒ 一份数据被多项机制消费，358 的措辞对这几组成立
//   W2 多写多读：两个及以上文件各写各的 ⇒ 同名不同源，只是键名撞车（_jinMai 就是这类）
//   W3 单写单读：只有一个写、没有别家读 ⇒ 这一组本来就不该成组（同文件的两项机制用同一个键）
const writeTierOf = (g) => {
  if (g.writers.length >= 2) return 'W2';
  if (g.writers.length === 1) {
    if (g.readers.length) return 'W1';
    return g.selfReaders.length ? 'W3' : 'W4';
  }
  return 'W4';
};
const WT = { W1: '单写多读', W2: '各写各读', W3: '单写同文件读', W4: '无写点' };
const wtOf = sharedTiered.map((g) => ({ ...g, wt: writeTierOf(g) }));
const wtCount = (t) => wtOf.filter((g) => g.wt === t).length;
const countByTier = (arr, t) => arr.filter((g) => g.tier === t).length;

// ---------- 4. 账本 group 静态对账 ----------
const engineDirs = ['core', 'modules', 'infra'].map((d) => path.join(ROOT, d));
const groupNames = new Set();
for (const dir of engineDirs) {
  if (!fs.existsSync(dir)) continue;
  for (const f of listFiles(dir, '.js')) {
    const src = read(f);
    for (const m of src.matchAll(/recordHpAudit\s*\(\s*[^,]+,\s*'([A-Za-z0-9_]+)'/g)) groupNames.add(m[1]);
    for (const m of src.matchAll(/group:\s*'([A-Za-z0-9_]+)'/g)) groupNames.add(m[1]);
  }
}
// 第 354 轮 · 第 353 轮挂账「先去量 GROUP_WHITELIST 是不是按名字豁免的老病」的实测答案：
//   ★ 是。本名单自称「结构性排除项：引擎有记账、但按设计不设单条契约」，但它是一张**裸名字表** ——
//     既不校验该 group 是否真的「按设计不设契约」（没有理由字段，也没有任何结构条件），
//     也不校验名单里的条目是否还有效。实测 15 个无契约 group，白名单只收 2 个、剩下 13 个照旧报；
//     而那 13 个里 12 个是同一写法（addMod 施加永久/回合属性修正，数值由 stat-decl 的 ATK/DEF/maxHp
//     键间接覆盖），与白名单里 2 个（同属 addMod 施加类）**结构上并无分别** —— 这正是「按名字挑」：
//     挑中的不报、挑不中的报，报告让读者以为后 13 条是真缺口，前 2 条不是，实际两类一模一样。
//   ★ 本轮改法（只补形态，不动判据口径）：把「裸名字豁免」换成「结构豁免 + 名字必须仍在实测名单里」。
//     · 结构豁免只认一种、且写死成一条可验的条件：该 group 在引擎里**只**以 addMod/addBuff 的 options.group
//       形式出现（即「属性修正的记账标签」），且**不**被 recordHpAudit 的 group 通道使用（那条通道是
//       血量/死亡审计，属数值契约的正面对象，不许豁免）。
//     · 名字表降级为「豁免理由登记册」：登记归登记，但不再凭名字豁免；名字已不在实测名单里 ⇒ 报「腐烂条目」
//       （棘轮：登记册只许收缩，不许留着骗人）。
//     · 净效果是**收紧**：随 addMod 标签出现的 group 不再因「有人登记过」而被静默放过，而是被要求说明
//       它是 addMod 标签（可判），或补契约；原先 2 个被豁免、13 个被报的分裂口径，收成同一把尺子。
const _addModTagGroups = new Set();
const _hpAuditGroups = new Set();
for (const dir of engineDirs) {
  if (!fs.existsSync(dir)) continue;
  for (const f of listFiles(dir, '.js')) {
    const src = read(f);
    for (const m of src.matchAll(/recordHpAudit\s*\(\s*[^,]+,\s*'([A-Za-z0-9_]+)'/g)) _hpAuditGroups.add(m[1]);
    for (const m of src.matchAll(/(?:addMod|addBuff)\s*\(\s*[^,]+,\s*[^,]+,\s*\{[^}]*?\bgroup:\s*'([A-Za-z0-9_]+)'/gs)) {
      _addModTagGroups.add(m[1]);
    }
  }
}
// 结构豁免：只作 addMod/addBuff 标签用、且不走 recordHpAudit 通道 —— 两者同时成立才豁免
const isStructuralTagGroup = (g) => _addModTagGroups.has(g) && !_hpAuditGroups.has(g);
const staleWhitelistEntries = [...GROUP_WHITELIST].filter((g) => !groupNames.has(g)).sort();
const uncoveredGroups = [...groupNames]
  .filter((g) => !statDeclText.includes(`'${g}'`) && !isStructuralTagGroup(g))
  .sort();
const structurallyExemptGroups = [...groupNames]
  .filter((g) => !statDeclText.includes(`'${g}'`) && isStructuralTagGroup(g))
  .sort();

// ---------- 5. 输出 ----------
const line = (s = '') => console.log(s);
line('=== 体检覆盖总账 V1.8.0 ===');
line(`规则 ${rules.length} 条 / 契约 ${contractIds.length} 条 / 机制 ${mechanisms.length} 项 / 引擎记账 group ${groupNames.size} 个`);
const legacyCount = rules.filter((r) => r.num < CLAIM_FROM).length;
const claimed = rules.filter((r) => r.num >= CLAIM_FROM).map((r) => r.num).sort((a, b) => a - b);
const allSlots = domains.flatMap((d) => allSegs(d).flatMap((s) => Array.from({ length: s[1] - s[0] + 1 }, (_, i) => s[0] + i)));
const nextFree = allSlots.find((n) => !claimed.includes(n)) ?? Math.max(CLAIM_FROM - 1, ...claimed) + 1;
line(`  其中 173–${CLAIM_FROM - 1} 遗留占用 ${legacyCount} 条；${CLAIM_FROM} 起已认领 ${claimed.length} 条${claimed.length ? '（' + claimed.join(',') + '）' : ''}；下一个空闲号 ${nextFree}`);
line('');
line('【号段表】历史混合区 123–228 冻结（不再插入新文件）；新文件一律从 229 起按域连续分配');
for (const d of domains) {
  const legacy = rules.filter((r) => ruleDomains[r.base] === d.id && r.num < CLAIM_FROM).map((r) => r.num).sort((a, b) => a - b);
  const segs = allSegs(d);
  const used = rules.filter((r) => ruleDomains[r.base] === d.id && segs.some((s) => r.num >= s[0] && r.num <= s[1])).length;
  const total = segs.reduce((acc, s) => acc + s[1] - s[0] + 1, 0);
  line(`  ${d.id} 历史占用 ${legacy.length} 条${legacy.length ? '：' + legacy.join(',') : ''}`);
  line(`     新段 ${segs.map((s) => `${s[0]}–${s[1]}`).join(' / ')}  已占 ${used}  剩余 ${total - used}`);
}
line('');
line('【机制覆盖缺口】（第358轮起按「代码命中」判定，注释里的提及不计）');
const none = mechRows.filter((r) => r.status === 'none');
const partial = mechRows.filter((r) => r.status === 'partial');
const full = mechRows.filter((r) => r.status === 'full');
line(`  口径：full ${full.length} / partial ${partial.length} / none ${none.length}（共 ${mechRows.length} 项）`);
const fullRaw = mechRows.filter((r) => r.statusRaw === 'full');
line(`  同树旧口径对照（含注释）：full ${fullRaw.length} / partial ${mechRows.filter((r) => r.statusRaw === 'partial').length} / none ${mechRows.filter((r) => r.statusRaw === 'none').length}` +
     ` ⇒ 差 ${fullRaw.length - full.length} 项原先是「注释撑起来的覆盖」`);
line(`  完全无判据（${none.length}）：` + (none.length ? none.map((r) => `${r.name}(${r.domain})`).join('、') : '无'));
line(`  只有一侧（${partial.length}）：` + (partial.length ? partial.map((r) => `${r.name}(${r.domain}·${r.ruleHit ? '仅规则' : '仅契约'})`).join('、') : '无'));
line(`  仅注释命中（${commentOnlyMechs.length}，观察不判红）：` +
     (commentOnlyMechs.length ? commentOnlyMechs.map((r) => `${r.name}(${r.domain}·${r.commentOnly.rule ? '规则' : ''}${r.commentOnly.rule && r.commentOnly.contract ? '+' : ''}${r.commentOnly.contract ? '契约' : ''})`).join('、') : '无'));
line(`  共享识别词（第 357 轮新增，观察桶；一个证据同时撑多项机制）：${sharedKwGroups.length} 组` +
     (sharedKwGroups.length ? sharedKwGroups.map((g) => `${g.word}→${g.names.join('/')}`).join('、') : ''));
line(`  其中「借来的覆盖」（本名在规则文件里 0 命中 + 有共用词 + 该项为 full ⇒ 规则侧全靠共用词撑）：` +
     (borrowedCoverage.length ? borrowedCoverage.map((r) => `${r.name}(${r.domain}·共用 ${r.shared.join('+')})`).join('、') : '无'));
line(`  本名占比偏低（有共用词、本名 > 0 但不足规则侧命中的 1/4，观察项、不判红）：` +
     (thinOwnShare.length ? thinOwnShare.map((r) => `${r.name}(${r.ownRuleHit}/${r.ruleHit}=${r.ownShare.toFixed(2)}·共用 ${r.shared.join('+')})`).join('、') : '无'));
line(`  无独家识别词（本机制词表全被别的机制共用，观察项）：` +
     (mechKwReport.filter((r) => r.shared.length > 0 && r.exclusive.length === 0).map((r) => r.name).join('、') || '无'));
line(`  命中落点（第 357 轮新增，观察桶；坐标有效但本模块代码零命中 = 覆盖不来自登记源文件）：${moduleZeroHit.length} 项` +
     (moduleZeroHit.length ? '：' + moduleZeroHit.map((r) => `${r.name}(${r.ruleHit ? '规则' : ''}${r.contractHit ? (r.ruleHit ? '·契约' : '契约') : ''})`).join('、') : ''));
line(`  同源共享状态（第 358 轮新增，观察桶；两项及以上机制的 module 文件写同一个 state 键 ⇒ 一个状态面撑两项）：${sharedStateGroups.length} 组` +
     (sharedStateGroups.length ? '：' + sharedStateGroups.slice(0, 12).map((g) => `${g.key}→${g.names.join('/')}`).join('、') +
       (sharedStateGroups.length > 12 ? ` 等 ${sharedStateGroups.length} 组` : '') : ''));
line(`  表面命中（第 358 轮新增，观察桶；本模块只读了 value 字段、断言语境里一次没出现 ⇒ 覆盖率是「提到了值」，不是「判到了值」）：${surfaceHits.length} 项` +
     (surfaceHits.length ? '：' + surfaceHits.map((r) => `${r.name}(${r.module}·读 ${r.readFields.join('/')})`).join('、') : ''));
line(`  无出口状态键（第 359 轮新增，观察桶；带数值载荷的 state._键，既无以它为 group 的 recordHpAudit、无 stateKey 声明、规则/契约里也没点名它 ⇒ 两条断言链都读不到）：${deadStateKeys.length} 项` +
     (deadStateKeys.length ? '：' + deadStateKeys.map((r) => `${r.name}(${r.module.split('/').pop()}·${r.orphan.map((o) => o.k + '[' + o.f.join('/') + ']').join('/')} · ${r.orphan.length}/${r.total})`).join('、') : ''));
line(`  无出口键消费点分档（第 360 轮新增，观察桶；「无出口」= 没结算成 fact，不等于没人读 —— 按最高一层读点分档）：${consumerTiers.length} 项` +
     ` · L1 真盲区 ${consumerTiers.filter((x) => x.tier === 'L1').length} · L2 引擎旁路 ${consumerTiers.filter((x) => x.tier === 'L2').length}` +
     ` · L3 模块侧 ${consumerTiers.filter((x) => x.tier === 'L3' || x.tier === 'L3S' || x.tier === 'L3U').length}` +
     (consumerTiers.length ? '：' + consumerTiers.map((x) => `${x.name}·${x.key}[${x.tier}${tierName[x.tier]} @${x.spot}]`).join('、') : ''));
line(`  同源共享状态·写读角色（第 361 轮新增，观察桶；★ 第一列：谁写谁读 —— 单写多读才配「一个状态面撑两项机制」，各写各读只是键名撞车）：` +
     `单写多读 ${wtCount('W1')} · 各写各读 ${wtCount('W2')} · 单写同文件读 ${wtCount('W3')} · 无写点 ${wtCount('W4')}` +
     (wtOf.length ? '：' + wtOf.map((g) => `${g.key}[${g.wt}${WT[g.wt]}·写 ${g.writers.map((p) => p.module.split('/').pop().replace(/-elite.*$/, '')).join('+') || '—'} / 别家只读 ${g.readers.length}]`).join('、') : ''));
line(`  同源共享状态·实例分档（第 361 轮新增，观察桶；第二列：写入点接收者是不是同一个实例 —— 「同一实例」与否各说各的）：` +
     `S1 同一实例 ${countByTier(wtOf, 'S1')} · S2 各自实例 ${countByTier(wtOf, 'S2')} · S3 第三方承载 ${countByTier(wtOf, 'S3')} · S0 判不了 ${countByTier(wtOf, 'S0')}` +
     (wtOf.length ? '：' + wtOf.filter((g) => g.tier !== 'S0').map((g) => `${g.key}[${g.tier}${SHARED_TIER_NAME[g.tier]}·${g.why}]`).join('、') +
       (countByTier(wtOf, 'S0') ? `；判不了 ${countByTier(wtOf, 'S0')} 组：` + wtOf.filter((g) => g.tier === 'S0').map((g) => `${g.key}(${g.why})`).join('、') : '') : ''));
line(`  同源同值（第 358 轮新增，观察桶；module 里同字面量既在断言行又挂该项名/词 ⇒ 唯一可算同源同值的形态）：${sameValueItems.length} 项` +
     (sameValueItems.length ? '：' + sameValueItems.map((r) => `${r.name}(${r.words.join('+')}·${r.values.slice(0, 4).join(',')})`).join('、') : ''));
line('');
line('【账本 group 无契约】');
line(`  无契约 group 共 ${groupNames.size} 个，其中结构性豁免 ${structurallyExemptGroups.length} 个` +
     `（只作 addMod/addBuff 标签且不走 recordHpAudit 通道）`);
line(`  豁免：${structurallyExemptGroups.length ? structurallyExemptGroups.join('、') : '无'}`);
line(`  仍缺契约：${uncoveredGroups.length ? uncoveredGroups.join('、') : '无'}`);
line(`  登记册已过期（名字在 GROUP_WHITELIST 里但引擎已无此 group，须删登记）：` +
     `${staleWhitelistEntries.length ? staleWhitelistEntries.join('、') : '无'}`);
line('');
line('【登记异常】');
line(`  规则：${ruleIssues.length ? ruleIssues.join('；') : '无'}`);
line(`  契约：${contractIssues.length ? contractIssues.join('；') : '无'}`);
line('');

if (ENFORCE && (none.length || uncoveredGroups.length || ruleIssues.length || contractIssues.length)) {
  line('判定：不服从（存在缺口或登记异常）');
  process.exit(1);
}
line('判定：报告模式，恒退 0（加 --enforce 才按缺口退 1）');
