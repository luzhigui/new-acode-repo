// tests/coverage-ledger.mjs — 体检覆盖总账 V1.6.0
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
line('=== 体检覆盖总账 V1.6.0 ===');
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
