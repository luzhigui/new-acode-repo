// tests/coverage-ledger.mjs — 体检覆盖总账 V1.14.0
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lexCleanCore } from './_lib/js-lex-core.js';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const REG = path.join(HERE, '_registry');
const RULES_DIR = path.join(HERE, 'health-rules');
const STAT_DECL = path.join(HERE, 'stat-decl-vs-actual-check.mjs');
const ENFORCE = process.argv.includes('--enforce');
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
const stripComments = lexCleanCore;
const MECH_COORD_BASELINE = new Set(['break-def', 'death-effect', 'double-strike', 'horse', 'translate']);
const inRange = (num, seg) => Array.isArray(seg) && num >= seg[0] && num <= seg[1];
const domainOfSlot = (num) => (domains.find((d) =>
  inRange(num, d.slots) || (Array.isArray(d.extraSlots) && d.extraSlots.some((s) => inRange(num, s))) ) || {}).id || null;
const allSegs = (d) => [d.slots, ...(Array.isArray(d.extraSlots) ? d.extraSlots : [])];
const legacyRange = Array.isArray(registryDomains.legacyRange) ? registryDomains.legacyRange : [CLAIM_FROM, CLAIM_FROM - 1];
const domainIds = new Set(domains.map((d) => d.id));
const legacyClaim = new Map();
const legacyLedgerIssues = [];
for (const d of domains) {
  const slots = Array.isArray(d.legacySlots) ? d.legacySlots : [];
  for (const n of slots) {
    if (!Number.isInteger(n) || n < legacyRange[0] || n > legacyRange[1]) {
      legacyLedgerIssues.push(`${d.id} 的 legacySlots 里 ${n} 不在历史窗口 ${legacyRange[0]}–${legacyRange[1]} 内`);
      continue;
    }
    if (legacyClaim.has(n)) legacyLedgerIssues.push(`历史号 ${n} 被 ${legacyClaim.get(n).dom} 与 ${d.id} 同时认领（重复认领）`);
    else legacyClaim.set(n, { dom: d.id });
  }
}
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
  if (!domainIds.has(assigned)) {
    ruleIssues.push(`规则 ${r.base} 的归属 ${assigned} 不在 domains.json 在册域里`);
    continue;
  }
  if (r.num >= CLAIM_FROM) {
    const owner = domainOfSlot(r.num);
    if (!owner) ruleIssues.push(`新规则 ${r.base} 的号段 ${r.num} 不在任何域（${CLAIM_FROM} 起）内`);
    else if (owner !== assigned) ruleIssues.push(`新规则 ${r.base} 号段属 ${owner}，但归属写了 ${assigned}`);
  } else {
    const claim = legacyClaim.get(r.num);
    if (!claim) ruleIssues.push(`历史规则 ${r.base} 的号 ${r.num} 未被任何域 legacySlots 认领（历史号不许凭名字归属）`);
    else if (claim.dom !== assigned) ruleIssues.push(`历史规则 ${r.base} 号 ${r.num} 由 ${claim.dom} 认领，但归属写了 ${assigned}`);
  }
}
for (const [id, files] of idMap) {
  if (files.length > 1) ruleIssues.push(`同号导出 ${id}：${files.join(' / ')}（121 已用别名隔离，可继续；新文件请避开）`);
}
for (const base of Object.keys(ruleDomains)) {
  if (!rules.some((r) => r.base === base)) ruleIssues.push(`rule-domains.json 登记了不存在的文件 ${base}`);
}
const legacyStale = [...legacyClaim.entries()]
  .filter(([n]) => !rules.some((r) => r.num === n))
  .map(([n, v]) => `${v.dom}:${n}`)
  .sort();
const legacyStaleIssues = legacyStale.map((x) => `legacySlots 过期：${x} 无对应规则文件（须删认领）`);
const legacyIssues = [...legacyLedgerIssues, ...legacyStaleIssues];
const statDeclText = read(STAT_DECL);
const contractIds = [...new Set([...statDeclText.matchAll(/id:\s*'([A-Z][A-Z0-9_]+)'/g)].map((m) => m[1]))];
const contractIssues = [];
for (const id of contractIds) if (!contractDomains[id]) contractIssues.push(`契约 ${id} 没有域归属`);
for (const id of Object.keys(contractDomains)) if (!contractIds.includes(id)) contractIssues.push(`contract-domains.json 登记了不存在的契约 ${id}`);
for (const [id, dom] of Object.entries(contractDomains)) if (!domainIds.has(dom)) contractIssues.push(`契约 ${id} 的归属 ${dom} 不在 domains.json 在册域里`);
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
  const commentOnly = {
    rule: ruleHitRaw > 0 && ruleHit === 0,
    contract: contractHitRaw > 0 && contractHit === 0,
  };
  const kwHitRule = kws.filter((kw) => ruleCodeText.includes(kw)).length;
  const kwHitContract = kws.filter((kw) => declCodeText.includes(kw)).length;
  const coordPath = path.join(ROOT, m.module);
  const coordOk = fs.existsSync(coordPath);
  const coordBaseline = MECH_COORD_BASELINE.has(m.id);
  return {
    ...m, kws, ruleHit, contractHit, status, ruleHitRaw, contractHitRaw, statusRaw, commentOnly,
    kwTotal: kws.length, kwHitRule, kwHitContract, coordOk, coordBaseline,
  };
});
const commentOnlyMechs = mechRows.filter((r) => r.commentOnly.rule || r.commentOnly.contract);
const staleCoords = mechRows.filter((r) => !r.coordOk);
const newStaleCoords = staleCoords.filter((r) => !r.coordBaseline);
const shrunkCoords = mechRows.filter((r) => r.coordOk && r.coordBaseline);
const singleKwMechs = mechRows.filter((r) => r.kwTotal > 1 && r.kwHitRule === 1);
const singleKwContract = mechRows.filter((r) => r.kwTotal > 1 && r.kwHitContract === 1);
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
const sharedWordIds = new Map(); // 词 → 共用它的机制 id 列表
for (const g of sharedKwGroups) sharedWordIds.set(g.word, g.ids);
const ruleFiles = rules.map((r) => ({ base: r.base, code: stripComments(read(path.join(ROOT, r.file))) }));
const ownNameRuleHits = (m) => {
  const body = m.name.replace(/·.*$/, '');
  const count = ruleFiles.reduce((n, f) => n + (f.code.split(body).length - 1), 0);
  return count;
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
const VALUE_FIELDS = ['dotPercents', 'duration', 'ratio', 'bonus', 'bonusRatio', 'value', 'stacks', 'maxStacks', 'perStack', 'percent', 'threshold'];
const ESCAPE_RE = /[\^$.*+?()[\]{}|\\]/g;
const escapeIdent = (s) => s.replace(ESCAPE_RE, '\\$&');
const stateKeyRe = (key) => new RegExp(`(?<![A-Za-z0-9_])${escapeIdent(key)}(?![A-Za-z0-9_])`, 'g');
const ASSERT_WORD_RE = /expect|assert|equal|toBe|期望|应|必须|断言/;
function moduleTextOf(m) {
  const p = path.join(ROOT, m.module);
  try {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return stripComments(read(p));
  } catch { /* 读不到按空处理：与 3c 口径一致 */ }
  return '';
}
const surfaceHits = [];
for (const r of mechRows) {
  if (r.status !== 'full' && r.status !== 'partial') continue;
  const code = moduleTextOf(r);
  if (!code) continue;
  const readFields = VALUE_FIELDS.filter((f) => new RegExp(`\\.${f}\\b`).test(code));
  if (!readFields.length) continue;
  const assertLines = code.split('\n').filter((ln) => ASSERT_WORD_RE.test(ln) || /\b(?:EXPECT|GOLDEN|WANT)_[A-Z0-9_]+\b/.test(ln)).join('\n');
  const assertedFields = readFields.filter((f) => new RegExp(`(?<![A-Za-z0-9_$])${f}(?![A-Za-z0-9_$])`).test(assertLines));
  if (assertedFields.length === 0) {
    surfaceHits.push({ id: r.id, name: r.name, module: r.module, readFields });
  }
}
const STATE_KEY_DECL_RE = (k) => new RegExp(`stateKey\\s*:\\s*'${escapeIdent(k)}'`);
const payloadWritesOf = (code) => {
  const out = new Map(); // key -> 行内出现的值字段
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
const CONSUMER_DIRS = ['core', 'modules', 'render', 'ui', 'infra'];
const STATE_DECL_FILES = ['core/218-state-keys.js', 'core/233-state-schema-data.js'];
const STATE_DECL_FILE = 'core/233-state-schema-data.js';
const consumerFiles = [];
for (const d of CONSUMER_DIRS) {
  const dir = path.join(ROOT, d);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
  for (const f of listFiles(dir, '.js')) {
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    if (STATE_DECL_FILES.includes(rel)) continue;
    try { consumerFiles.push({ rel, code: stripComments(read(f)) }); } catch { /* 读不到跳过，与 3c 口径一致 */ }
  }
}
const CONSUMER_EXTRA_DIRS = ['player', 'fx', 'tools'];
const consumerExtraFiles = [];
for (const d of CONSUMER_EXTRA_DIRS) {
  const dir = path.join(ROOT, d);
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
  for (const f of listFiles(dir, '.js')) {
    const rel = path.relative(ROOT, f).split(path.sep).join('/');
    if (STATE_DECL_FILES.includes(rel)) continue;
    try { consumerExtraFiles.push({ rel, code: stripComments(read(f)) }); } catch { /* 读不到跳过 */ }
  }
}
const lineReadsKey = (ln, key) => {
  const esc = escapeIdent(key);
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
      if (Number(m2[1]) === 0 || Number(m2[1]) === 1) continue; // 0/1 太常见，不计数
      values.add(m2[1]);
    }
  }
  const shared = nameish.filter((w) => lines.some((ln) => nameish.some((x) => ln.includes(x)) && [...values].some((v) => new RegExp(`(?<![\\w.])${escapeIdent(v)}(?![\\w.])`).test(ln)) && ln.includes(w)));
  if (shared.length) sameValueItems.push({ id: r.id, name: r.name, words: [...new Set(shared)], values: [...values] });
}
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
const SHARED_TIER_NAME = { S1: '同一实例', S2: '各自实例', S3: '第三方承载', S0: '判不了' };
const writeReceiversOf = (code, key) => {
  const esc = escapeIdent(key);
  const out = [];
  for (const ln of code.split('\n')) {
    const m2 = ln.match(new RegExp(`([A-Za-z_$][A-Za-z0-9_$.]*\\.[A-Za-z_$][A-Za-z0-9_$]*)\\.${esc}\\s*=(?!=)`));
    if (m2) out.push(m2[1].replace(/^this\./, ''));
    const m3 = ln.match(new RegExp(`Object\\.assign\\(\\s*([A-Za-z_$][A-Za-z0-9_$.]*\\.state)[^)]*\\b${esc}\\s*:`, 's'));
    if (m3) out.push(m3[1].replace(/^this\./, ''));
  }
  if (!out.length) {
    const m4 = code.match(new RegExp(`Object\\.assign\\(\\s*([A-Za-z_$][A-Za-z0-9_$.]*\\.state)[\\s\\S]{0,200}?\\b${esc}\\s*:`, 's'));
    if (m4) out.push(m4[1].replace(/^this\./, ''));
  }
  return [...new Set(out)];
};
const SELF_RECEIVERS = new Set(['self.state', 'unit.state', 'u.state', 'me.state', 'this.state']);
const TARGET_RECV_RE = /^(?:target|victim|occ|other|subject|attacker|data\.unit|data\.target|data\.attacker|[a-z]{2,20})\.state$/;
const isRoleModule = (module) => /^modules\/\d{3}-elite-/.test(module);
const roleOfGroup = (key, rows) => {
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
  if (allRecv.every((r) => SELF_RECEIVERS.has(r))) {
    return { tier: 'S2', why: `各写自身（${allRecv.join('/')}）·${writers.length} 个文件` };
  }
  const multiEntry = writers.find((p) => p.recv.length >= 2);
  if (multiEntry) {
    return { tier: 'S1', why: `${multiEntry.module.split('/').pop()} 同键 ${multiEntry.recv.length} 个写入接收者（${multiEntry.recv.join('/')}）` };
  }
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
const writeRhssOf = (code, key) => {
  const esc = escapeIdent(key);
  const out = [];
  const assignRe = new RegExp(`\\.${esc}\\s*=(?!=)`, 'g');
  for (const m2 of code.matchAll(assignRe)) {
    let rhs = rhsAfter(code, m2.index + m2[0].length);
    if (rhs) out.push(rhs);
  }
  const obRe = /Object\.assign\(\s*[A-Za-z_$][A-Za-z0-9_$.]*\.state\s*,\s*\{/g;
  for (const m3 of code.matchAll(obRe)) {
    const bodyStart = m3.index + m3[0].length; // 指向 `{` 之后
    const segs = topLevelSegments(code, bodyStart);
    for (const seg of segs) {
      const mm = seg.match(new RegExp(`^\\s*${esc}\\s*:\\s*([\\s\\S]+)$`));
      if (mm) out.push(mm[1].trim());
    }
  }
  return out;
};
const rhsAfter = (code, from) => {
  let depth = 0;
  let i = from;
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']' || ch === '}') { if (depth === 0) break; depth -= 1; }
    else if (depth === 0 && (ch === ';' || ch === '\n')) break;
    i += 1;
  }
  return code.slice(from, i).trim();
};
const topLevelSegments = (code, from) => {
  const out = [];
  let depth = 0;
  let start = from;
  let i = from;
  const n = code.length;
  while (i < n) {
    const ch = code[i];
    if (ch === '(' || ch === '[' || ch === '{') depth += 1;
    else if (ch === ')' || ch === ']') depth = Math.max(0, depth - 1);
    else if (ch === '}') {
      if (depth === 0) { out.push(code.slice(start, i)); break; }
      depth -= 1;
    } else if (ch === ',' && depth === 0) {
      out.push(code.slice(start, i));
      start = i + 1;
    }
    i += 1;
  }
  return out;
};
const w3LiteralItems = [];
for (const g of wtOf) {
  if (g.wt !== 'W3') continue;
  const rows = g.ids.map((id) => mechRows.find((r) => r.id === id)).filter(Boolean);
  const files = [...new Set(rows.map((r) => r.module))];
  const rhss = [];
  for (const mod of files) {
    const code = moduleTextOf({ module: mod });
    if (code) rhss.push(...writeRhssOf(code, g.key));
  }
  const uniq = [...new Set(rhss)];
  const kind = rhss.length <= 1 ? 'single' : (uniq.length === 1 ? 'multi-same' : 'multi-diff');
  w3LiteralItems.push({ key: g.key, files: files.map((f) => f.split('/').pop().replace(/-elite.*$/, '')), writes: rhss.length, uniq: uniq.length, kind, rhss: uniq });
}
const w3KindCount = (k) => w3LiteralItems.filter((x) => x.kind === k).length;
const W4_READ_KIND_NAME = { 'ext-core': '核心层读', 'ext-module': '组外模块读', 'ext-ui': '界面层读', 'self-read': '仅组内读', 'write-only': '全仓零读' };
const w4ReaderItems = [];
for (const g of wtOf) {
  if (g.wt !== 'W4') continue;
  const rows = g.ids.map((id) => mechRows.find((r) => r.id === id)).filter(Boolean);
  const files = [...new Set(rows.map((r) => r.module))];
  const rhss = [];
  for (const mod of files) {
    const code = moduleTextOf({ module: mod });
    if (code) rhss.push(...writeRhssOf(code, g.key));
  }
  const hits = consumersOfKey(g.key, files[0]);
  const external = [
    ...hits.core.map((h) => ({ scope: 'core', at: h.at, n: h.n })),
    ...hits.module.map((h) => ({ scope: 'module', at: h.at, n: h.n })),
    ...hits.ui.map((h) => ({ scope: 'ui', at: h.at, n: h.n })),
  ];
  const extReads = external.reduce((s, h) => s + h.n, 0);
  const selfReads = hits.self.reduce((s, h) => s + h.n, 0);
  const kind = extReads > 0 ? (hits.core.length ? 'ext-core' : hits.module.length ? 'ext-module' : 'ext-ui')
    : (selfReads > 0 ? 'self-read' : 'write-only');
  w4ReaderItems.push({
    key: g.key, files: files.map((f) => f.split('/').pop().replace(/-elite.*$/, '')),
    writes: rhss.length, uniq: [...new Set(rhss)].length, selfReads, extReads, external, kind,
  });
}
const w4KindCount = (k) => w4ReaderItems.filter((x) => x.kind === k).length;
const w4ExtCount = w4ReaderItems.filter((x) => x.kind === 'ext-core' || x.kind === 'ext-module' || x.kind === 'ext-ui').length;
const extraConsumerHits = [];
if (consumerExtraFiles.length) {
  for (const r of deadStateKeys) for (const o of r.orphan) {
    const hits = [];
    for (const f of consumerExtraFiles) {
      const lines = f.code.split('\n');
      let n = 0; for (const ln of lines) if (lineReadsKey(ln, o.k)) n += 1;
      if (n) hits.push({ rel: f.rel, at: f.rel + ':' + (lines.findIndex((ln) => lineReadsKey(ln, o.k)) + 1), n });
    }
    if (hits.length) extraConsumerHits.push({ key: o.k, where: '无出口键', hits });
  }
  for (const x of w4ReaderItems) {
    const hits = [];
    for (const f of consumerExtraFiles) {
      const lines = f.code.split('\n');
      let n = 0; for (const ln of lines) if (lineReadsKey(ln, x.key)) n += 1;
      if (n) hits.push({ rel: f.rel, at: f.rel + ':' + (lines.findIndex((ln) => lineReadsKey(ln, x.key)) + 1), n });
    }
    if (hits.length) extraConsumerHits.push({ key: x.key, where: 'W4组内零读', hits });
  }
}
const extraOrphanNamed = [];
for (const r of deadStateKeys) for (const o of r.orphan) {
  const hits = [];
  for (const f of consumerExtraFiles) {
    const lines = f.code.split('\n');
    let n = 0; for (const ln of lines) if (ln.includes(o.k)) n += 1;
    if (n) hits.push({ rel: f.rel, n });
  }
  if (hits.length) extraOrphanNamed.push({ key: o.k, where: '无出口键', hits });
}
const extraOrphanNamedKeys = [...new Set(extraOrphanNamed.map((x) => x.key))];
const REGKEYS_READ_TIER_NAME = { A: '有读', B: '仅写', C: '仅字面量', D: '零出现' };
const REGKEY_SCAN_DIRS = [...CONSUMER_DIRS, 'player', 'fx', 'tools'];
const loadRegKeyFiles = (dirs) => {
  const files = [];
  for (const d of dirs) {
    const dir = path.join(ROOT, d);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) continue;
    for (const f of listFiles(dir, '.js')) {
      const rel = path.relative(ROOT, f).split(path.sep).join('/');
      if (STATE_DECL_FILES.includes(rel)) continue;
      try { files.push({ rel, code: stripComments(read(f)) }); } catch { /* 读不到跳过，与 3c 口径一致 */ }
    }
  }
  return files;
};
const regKeyBaseFiles = loadRegKeyFiles(CONSUMER_DIRS); // 369 版五目录旧口径（只用于算增量）
const regKeyScanFiles = loadRegKeyFiles(REGKEY_SCAN_DIRS); // 370 起八目录全口径
const regKeyHitsOf = (files, k) => {
  const esc = escapeIdent(k);
  const dotRe = new RegExp(`\\.${esc}(?![A-Za-z0-9_$])`);
  const dotAssRe = new RegExp(`\\.${esc}\\s*=(?!=)`, 'g');
  const brRe = new RegExp(`\\[\\s*(['"\`])${esc}\\1\\s*\\]`);
  const brAssRe = new RegExp(`\\[\\s*(['"\`])${esc}\\1\\s*\\]\\s*=(?!=)`, 'g');
  const destrRe = new RegExp(`\\{[^{}]*?(?<![A-Za-z0-9_$])${esc}(?![A-Za-z0-9_$])[^{}]*?\\}\\s*=(?!=)`, 'g');
  const inRe = new RegExp(`(['"\`])${esc}\\1\\s+in\\b`);
  const litRe = new RegExp(`(?<![A-Za-z0-9_$])${esc}\\s*:`);
  let dotReads = 0; let dotWrites = 0; let brReads = 0; let brWrites = 0; let destrReads = 0; let inReads = 0; let litHits = 0;
  for (const f of files) {
    for (const ln of f.code.split('\n')) {
      if (dotRe.test(ln)) {
        const rhs = ln.replace(dotAssRe, '.ASSIGNED');
        if (dotRe.test(rhs)) dotReads += 1; else dotWrites += 1;
      }
      if (brRe.test(ln)) {
        const rhs = ln.replace(brAssRe, '.ASSIGNED');
        if (brRe.test(rhs)) brReads += 1; else brWrites += 1;
      }
      if (inRe.test(ln)) inReads += 1;
      if (litRe.test(ln)) litHits += 1;
    }
    destrReads += (f.code.match(destrRe) || []).length;
  }
  const reads = dotReads + brReads + destrReads + inReads;
  const writes = dotWrites + brWrites;
  return { reads, writes, litHits, forms: { dotReads, dotWrites, brReads, brWrites, destrReads, inReads } };
};
const regKeyList = (() => {
  const src = stripComments(read(path.join(ROOT, STATE_DECL_FILE)));
  const out = [];
  let inBlock = false; let depth = 0;
  for (const line of src.split('\n')) {
    if (/export const (?:ROUND|BATTLE)_STATE_SCHEMA\s*=/.test(line)) { inBlock = true; depth = 0; }
    if (inBlock) {
      for (const ch of line) { if (ch === '{') depth += 1; else if (ch === '}') depth -= 1; }
      const m = line.match(/^\s{4}(_[A-Za-z]\w*)\s*:/);
      if (m) out.push(m[1]);
      if (depth <= 0 && /\}\s*\)?\s*;?\s*$/.test(line)) inBlock = false;
    }
  }
  return [...new Set(out)].sort();
})();
const regKeyKindOf = (x) => (x.reads > 0 ? 'A' : (x.writes > 0 ? 'B' : (x.litHits > 0 ? 'C' : 'D')));
const regKeyItems = [];
const regKeyBaseItems = [];
const regScopeDelta = [];
const regKeyFormTotals = { bracket: 0, destr: 0, in: 0 };
for (const k of regKeyList) {
  const all = regKeyHitsOf(regKeyScanFiles, k);
  const base = regKeyHitsOf(regKeyBaseFiles, k);
  const kind = regKeyKindOf(all);
  regKeyItems.push({ key: k, kind, reads: all.reads, writes: all.writes, litHits: all.litHits, forms: all.forms });
  regKeyBaseItems.push({ key: k, kind: regKeyKindOf(base), reads: base.reads, writes: base.writes, litHits: base.litHits });
  regKeyFormTotals.bracket += all.forms.brReads + all.forms.brWrites;
  regKeyFormTotals.destr += all.forms.destrReads;
  regKeyFormTotals.in += all.forms.inReads;
  if (all.reads !== base.reads || all.writes !== base.writes || all.litHits !== base.litHits) {
    regScopeDelta.push({
      key: k, dr: all.reads - base.reads, dw: all.writes - base.writes, dl: all.litHits - base.litHits,
      baseReads: base.reads, baseWrites: base.writes, flip: kind !== regKeyKindOf(base),
    });
  }
}
const regScopeDeltaReads = regScopeDelta.reduce((s, d) => s + d.dr, 0);
const regScopeDeltaWrites = regScopeDelta.reduce((s, d) => s + d.dw, 0);
const regScopeDeltaLit = regScopeDelta.reduce((s, d) => s + d.dl, 0);
const regScopeFlipCount = regScopeDelta.filter((d) => d.flip).length;
const regBWriteChanges = regKeyItems.filter((x) => x.kind === 'B').map((x) => {
  const b = regKeyBaseItems.find((y) => y.key === x.key);
  return b && b.writes !== x.writes ? `${x.key} 写 ${b.writes}→${x.writes}` : null;
}).filter(Boolean);
const regKindCount = (k) => regKeyItems.filter((x) => x.kind === k).length;
const MECH_COORD_KIND_NAME = { stale: '坐标失效', dir: '目录坐标', shared: '共享文件', solo: '专属文件' };
const mechRegCountByModule = new Map();
for (const m of mechanisms) mechRegCountByModule.set(m.module, (mechRegCountByModule.get(m.module) || 0) + 1);
const mechCoordKindOf = (mod) => {
  const p = path.join(ROOT, mod);
  if (!fs.existsSync(p)) return 'stale';
  if (fs.statSync(p).isDirectory()) return 'dir';
  return (mechRegCountByModule.get(mod) || 1) >= 2 ? 'shared' : 'solo';
};
const firstKwLanding = (code, kws) => {
  for (const kw of kws) {
    const i = code.indexOf(kw);
    if (i >= 0) return { kw, line: code.slice(0, i).split('\n').length };
  }
  return null;
};
const ruleLandingsOf = (kws) => {
  const out = [];
  for (const f of ruleFiles) {
    const hit = firstKwLanding(f.code, kws);
    if (hit) out.push({ base: f.base, kw: hit.kw, line: hit.line, at: f.base + ':' + hit.line });
  }
  return out;
};
const hitLandingItems = moduleZeroHit.map((r) => {
  const mr = mechRows.find((x) => x.id === r.id) || { kws: [r.name] };
  const kind = mechCoordKindOf(r.module);
  const ruleLandings = ruleLandingsOf(mr.kws);
  const cHit = firstKwLanding(declCodeText, mr.kws);
  const contractLanding = cHit ? { kw: cHit.kw, line: cHit.line, at: 'stat-decl:' + cHit.line } : null;
  return { id: r.id, name: r.name, module: r.module, kind, ruleLandings, contractLanding };
});
const hitLandingKindCount = (k) => hitLandingItems.filter((x) => x.kind === k).length;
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
const isStructuralTagGroup = (g) => _addModTagGroups.has(g) && !_hpAuditGroups.has(g);
const staleWhitelistEntries = [...GROUP_WHITELIST].filter((g) => !groupNames.has(g)).sort();
const uncoveredGroups = [...groupNames]
  .filter((g) => !statDeclText.includes(`'${g}'`) && !isStructuralTagGroup(g))
  .sort();
const structurallyExemptGroups = [...groupNames]
  .filter((g) => !statDeclText.includes(`'${g}'`) && isStructuralTagGroup(g))
  .sort();
const line = (s = '') => console.log(s);
// 第 361 轮说明：键写在**谁的** state 上，358 没看；补两列（写读角色 / 实例分档）。
line('=== 体检覆盖总账 V1.14.0 ===');
line(`规则 ${rules.length} 条 / 契约 ${contractIds.length} 条 / 机制 ${mechanisms.length} 项 / 引擎记账 group ${groupNames.size} 个`);
const legacyCount = rules.filter((r) => r.num < CLAIM_FROM).length;
const claimed = rules.filter((r) => r.num >= CLAIM_FROM).map((r) => r.num).sort((a, b) => a - b);
const allSlots = domains.flatMap((d) => allSegs(d).flatMap((s) => Array.from({ length: s[1] - s[0] + 1 }, (_, i) => s[0] + i)));
const nextFree = allSlots.find((n) => !claimed.includes(n)) ?? Math.max(CLAIM_FROM - 1, ...claimed) + 1;
line(`  其中 ${legacyRange[0]}–${CLAIM_FROM - 1} 遗留占用 ${legacyCount} 条（认领表 ${legacyClaim.size} 个）；${CLAIM_FROM} 起已认领 ${claimed.length} 条${claimed.length ? '（' + claimed.join(',') + '）' : ''}；下一个空闲号 ${nextFree}`);
line('');
line('【号段表】历史混合区 123–228 冻结（不再插入新文件）；新文件一律从 229 起按域连续分配');
for (const d of domains) {
  const legacy = rules.filter((r) => (legacyClaim.get(r.num) || {}).dom === d.id).map((r) => r.num).sort((a, b) => a - b);
  const segs = allSegs(d);
  const used = rules.filter((r) => ruleDomains[r.base] === d.id && segs.some((s) => r.num >= s[0] && r.num <= s[1])).length;
  const total = segs.reduce((acc, s) => acc + s[1] - s[0] + 1, 0);
  line(`  ${d.id} 历史认领 ${legacy.length} 条${legacy.length ? '：' + legacy.join(',') : ''}`);
  line(`     新段 ${segs.map((s) => `${s[0]}–${s[1]}`).join(' / ')}  已占 ${used}  剩余 ${total - used}`);
}
line('');
line('【机制覆盖缺口】（第 356 轮起按「代码命中」判定，注释里的提及不计）');
const none = mechRows.filter((r) => r.status === 'none');
const partial = mechRows.filter((r) => r.status === 'partial');
const full = mechRows.filter((r) => r.status === 'full');
line(`  口径：full ${full.length} / partial ${partial.length} / none ${none.length}（共 ${mechRows.length} 项）`);
const fullRaw = mechRows.filter((r) => r.statusRaw === 'full');
line(`  同树旧口径对照（含注释）：full ${fullRaw.length} / partial ${mechRows.filter((r) => r.statusRaw === 'partial').length} / none ${mechRows.filter((r) => r.statusRaw === 'none').length}` +
     ` ⇒ 差 ${fullRaw.length - full.length} 项原先是「注释撑起来的覆盖」`);
line(`  完全无判据（${none.length}）：` + (none.length ? none.map((r) => `${r.name}(${r.domain})`).join('、') : '无'));
line(`  只有一侧（${partial.length}）：` + (partial.length ? partial.map((r) => `${r.name}(${r.domain}·${r.ruleHit ? '仅规则' : '仅契约'})`).join('、') : '无'));
line(`  仅注释命中（${commentOnlyMechs.length}）：` +
     (commentOnlyMechs.length ? commentOnlyMechs.map((r) => `${r.name}(${r.domain}·${r.commentOnly.rule ? '规则' : ''}${r.commentOnly.rule && r.commentOnly.contract ? '+' : ''}${r.commentOnly.contract ? '契约' : ''})`).join('、') : '无'));
line(`  单关键词孤证（多词机制只命中一个词，不作判红；同义词设计保留）：规则侧 ${singleKwMechs.length} 项 / 契约侧 ${singleKwContract.length} 项` +
     `${singleKwMechs.length ? '〔规则：' + singleKwMechs.map((r) => `${r.name}·${r.kws.filter((w) => ruleCodeText.includes(w)).join('+')}`).join('、') + '〕' : ''}` +
     `${singleKwContract.length ? '〔契约：' + singleKwContract.map((r) => `${r.name}·${r.kws.filter((w) => declCodeText.includes(w)).join('+')}`).join('、') + '〕' : ''}`);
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
line(`  命中落点面复核（第 373 轮新增，观察桶；对 357 的 12 项「本模块零命中」逐项量坐标性质与关键词真实落点，回应 357 §6 挂账三「6 项坐标指向聚合型文件」）：` +
     `坐标失效 ${hitLandingKindCount('stale')} · 目录 ${hitLandingKindCount('dir')} · 共享文件 ${hitLandingKindCount('shared')} · 专属文件 ${hitLandingKindCount('solo')}` +
     (hitLandingItems.length ? '：' + hitLandingItems.map((x) => `${x.name}[${MECH_COORD_KIND_NAME[x.kind]}·规则 ${x.ruleLandings.length} 文件${x.ruleLandings.length ? '@' + x.ruleLandings[0].at : ''}/契约${x.contractLanding ? '@' + x.contractLanding.at : ' 0'}]`).join('、') : ''));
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
line(`  §3f 消费点补充面复核（第 371 轮新增，观察桶；用同一把尺 lineReadsKey 扫 player/fx/tools 三目录，看 360 无出口键与 368 W4 组有没有漏读点）：` +
     `新增命中 ${extraConsumerHits.length} 键` + (extraConsumerHits.length
       ? '：' + extraConsumerHits.map((x) => `${x.key}[${x.where} @${x.hits.map((h) => h.at + '×' + h.n).join('+')}]`).join('、')
       : '（无）'));
line(`  §3e 断链旁证点名补充面复核（第 372 轮新增，观察桶；§3e 的无出口判定只查规则文件与 stat-decl 有没有点名，不扫引擎八目录 —— 本轮用同一把尺查 player/fx/tools 三目录有没有点名这 4 个无出口键）：` +
     `新增点名 ${extraOrphanNamed.length} 键` + (extraOrphanNamed.length
       ? '：' + extraOrphanNamed.map((x) => `${x.key}[${x.where} @${x.hits.map((h) => h.rel + '×' + h.n).join('+')}]`).join('、')
       : '（无）'));
line(`  同源共享状态·写读角色（第 361 轮新增，观察桶；★ 第一列：谁写谁读 —— 单写多读才配「一个状态面撑两项机制」，各写各读只是键名撞车）：` +
     `单写多读 ${wtCount('W1')} · 各写各读 ${wtCount('W2')} · 单写同文件读 ${wtCount('W3')} · 无写点 ${wtCount('W4')}` +
     (wtOf.length ? '：' + wtOf.map((g) => `${g.key}[${g.wt}${WT[g.wt]}·写 ${g.writers.map((p) => p.module.split('/').pop().replace(/-elite.*$/, '')).join('+') || '—'} / 别家只读 ${g.readers.length}]`).join('、') : ''));
line(`  同源共享状态·实例分档（第 361 轮新增，观察桶；第二列：写入点接收者是不是同一个实例 —— 「同一实例」与否各说各的）：` +
     `S1 同一实例 ${countByTier(wtOf, 'S1')} · S2 各自实例 ${countByTier(wtOf, 'S2')} · S3 第三方承载 ${countByTier(wtOf, 'S3')} · S0 判不了 ${countByTier(wtOf, 'S0')}` +
     (wtOf.length ? '：' + wtOf.filter((g) => g.tier !== 'S0').map((g) => `${g.key}[${g.tier}${SHARED_TIER_NAME[g.tier]}·${g.why}]`).join('、') +
       (countByTier(wtOf, 'S0') ? `；判不了 ${countByTier(wtOf, 'S0')} 组：` + wtOf.filter((g) => g.tier === 'S0').map((g) => `${g.key}(${g.why})`).join('、') : '') : ''));
line(`  同源同值（第 358 轮新增，观察桶；module 里同字面量既在断言行又挂该项名/词 ⇒ 唯一可算同源同值的形态）：${sameValueItems.length} 项` +
     (sameValueItems.length ? '：' + sameValueItems.map((r) => `${r.name}(${r.words.join('+')}·${r.values.slice(0, 4).join(',')})`).join('、') : ''));
line(`  写点字面量清单（第 367 轮新增，观察桶；W3 单写同文件读 15 组逐组拆：同键写点数 / 写点右侧文本去重 —— 回应 358 §7③「同文件同键两条写入字面量相同」的候选）：` +
     `单写 ${w3KindCount('single')} · 多写同字面量 ${w3KindCount('multi-same')} · 多写异字面量 ${w3KindCount('multi-diff')}` +
     (w3LiteralItems.length ? '：' + w3LiteralItems.map((x) => `${x.key}[${x.kind}·写 ${x.writes} / 各异 ${x.uniq}${x.rhss.length ? ' ' + x.rhss.slice(0, 3).join('|').replace(/\s+/g, ' ').slice(0, 60) : ''}]`).join('、') : ''));
line(`  W4 组内零读 3 组逐组拆（第 368 轮新增，观察桶；★ 361 旧称「无写点」实为「单写但组内零读」，3 组都有写点；用 §3f 同一把尺找组外读点）：` +
     `全仓零读 ${w4KindCount('write-only')} · 组外有读 ${w4ExtCount}（核心 ${w4KindCount('ext-core')} / 组外模块 ${w4KindCount('ext-module')} / 界面 ${w4KindCount('ext-ui')}）` +
     (w4ReaderItems.length ? '：' + w4ReaderItems.map((x) => `${x.key}[${x.kind}${W4_READ_KIND_NAME[x.kind]}·写 ${x.writes} / 组内读 ${x.selfReads} / 组外读 ${x.extReads}${x.external.length ? ' @' + x.external.map((e) => e.at).join('+') : ''}]`).join('、') : ''));
line(`  登记表 ${regKeyItems.length} 键读/写分档（第 369 轮新增，第 370 轮补扫描面与访问形态，观察桶；core/233 两个 schema 全部登记键逐键量 读点 / 写点 / 字面量出现，读点含点式/方括号/解构/in 四形态，回应 368 §6「_spiderTriggeredThisRound 零读候选」）：` +
     `A 有读 ${regKindCount('A')} · B 仅写 ${regKindCount('B')} · C 仅字面量 ${regKindCount('C')} · D 零出现 ${regKindCount('D')}` +
     (regKeyItems.length ? '：' + regKeyItems.filter((x) => x.kind !== 'A').map((x) => `${x.key}[${x.kind}${REGKEYS_READ_TIER_NAME[x.kind]}·读 ${x.reads} / 写 ${x.writes} / 字面量 ${x.litHits}]`).join('、') : ''));
line(`  登记表扫描面与访问形态复核（第 370 轮新增，观察桶；369 版 §3j 标称「全仓」实只扫 core/modules/render/ui/infra 五目录，本轮补 player/fx/tools 三目录并把访问形态由仅点式补到 点式/方括号/解构/in）：` +
     `新增命中 ${regScopeDelta.length} 键（读 +${regScopeDeltaReads} / 写 +${regScopeDeltaWrites} / 字面量 +${regScopeDeltaLit}）` +
     ` · 档位变化 ${regScopeFlipCount} 键 · 四档 A 有读 ${regKindCount('A')} · B 仅写 ${regKindCount('B')} · C 仅字面量 ${regKindCount('C')} · D 零出现 ${regKindCount('D')}` +
     ` · 新形态命中 方括号 ${regKeyFormTotals.bracket} / 解构 ${regKeyFormTotals.destr} / in ${regKeyFormTotals.in}` +
     ` · B 档写数变化：${regBWriteChanges.length ? regBWriteChanges.join('、') : '无'}`);
line('');
line('【机制坐标】');
line(`  坐标失效（module 指向磁盘上不存在的文件/目录，第 356 轮新增校验）：${staleCoords.length} 条` +
     `${staleCoords.length ? '：' + staleCoords.map((r) => `${r.id}→${r.module}`).join('、') : ''}`);
line(`  其中存量基线 ${staleCoords.filter((r) => r.coordBaseline).length} 条（只报告、等白天重定坐标）· 基线外新增 ${newStaleCoords.length} 条` +
     `${newStaleCoords.length ? '：' + newStaleCoords.map((r) => `${r.id}→${r.module}`).join('、') : ''}`);
line(`  基线可收缩（已修好但仍挂在基线里，须删登记）：${shrunkCoords.length ? shrunkCoords.map((r) => r.id).join('、') : '无'}`);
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
line(`  历史号认领表：认领 ${legacyClaim.size} 个（窗口 ${legacyRange[0]}–${legacyRange[1]}）· 过期 ${legacyStale.length} 个 · 认领表异常 ${legacyLedgerIssues.length} 条` +
     `${legacyIssues.length ? '：' + legacyIssues.join('；') : ''}`);
line('');
if (ENFORCE && (none.length || uncoveredGroups.length || ruleIssues.length || contractIssues.length)) {
  line('判定：不服从（存在缺口或登记异常）');
  process.exit(1);
}
line('判定：报告模式，恒退 0（加 --enforce 才按缺口退 1）');
