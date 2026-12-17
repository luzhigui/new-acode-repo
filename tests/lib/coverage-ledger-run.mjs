#!/usr/bin/env node
// tests/lib/coverage-ledger-run.mjs | V1.0.0 | 2026-12-17 第218轮
// 描述：给快照 case 共享的 coverage-ledger 调用器——同一棵树只真跑一次台账，其余 case 命中磁盘缓存。
//   口径零变化：缓存键 = 台账脚本自身 + tests/_registry/* + 八目录 *.js + tests/health-rules/*.js 的内容哈希；
//   真跑恒用 --enforce（其 stdout 与报告模式逐字相同，仅末行「判定」与退出码不同，已实测 diff 80 行仅 1 行差异），
//   报告模式调用把末行换回报告模式文案并恒退 0；--enforce 调用原样返回真退出码。缓存只落 os.tmpdir()，不进仓库。
//   设 GMDT_LEDGER_CACHE=0 可强制真跑（排查缓存疑云用），不改变任何判据/阈值/基线/退码口径。
// 预估字节数：约 3.4 KB
// 版本：V1.0.0
export const VER = 'tests/lib/coverage-ledger-run.mjs V1.0.0';

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const LEDGER = path.join(ROOT, 'tests', 'coverage-ledger.mjs');
const REPORT_LINE = '判定：报告模式，恒退 0（加 --enforce 才按缺口退 1）';
const ENFORCE_FAIL_LINE = '判定：不服从（存在缺口或登记异常）';
const SCAN_DIRS = ['core', 'modules', 'render', 'ui', 'infra', 'player', 'fx', 'tools', 'tests/health-rules', 'tests/_registry'];

const walkFiles = (dir, out) => {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, out);
    else if (e.isFile() && (e.name.endsWith('.js') || e.name.endsWith('.json') || e.name.endsWith('.mjs'))) out.push(p);
  }
};

const cacheKey = () => {
  const files = [LEDGER];
  for (const d of SCAN_DIRS) walkFiles(path.join(ROOT, d), files);
  files.sort();
  const h = createHash('sha256');
  for (const f of files) {
    h.update(path.relative(ROOT, f).split(path.sep).join('/'));
    try { h.update(fs.readFileSync(f)); } catch { h.update('!unreadable'); }
  }
  return h.digest('hex').slice(0, 32);
};

export const runLedger = ({ enforce = false } = {}) => {
  const disabled = process.env.GMDT_LEDGER_CACHE === '0';
  const key = disabled ? '' : cacheKey();
  const cacheFile = key ? path.join(os.tmpdir(), 'gmtd-coverage-ledger', key + '.json') : '';
  let rec = null;
  if (cacheFile) {
    try {
      const j = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (j && typeof j.stdout === 'string' && typeof j.exitEnforce === 'number') rec = j;
    } catch { /* 无缓存或坏缓存 -> 真跑 */ }
  }
  if (!rec) {
    const run = spawnSync(process.execPath, [LEDGER, '--enforce'], { encoding: 'utf8', cwd: ROOT });
    rec = { stdout: run.stdout || '', exitEnforce: typeof run.status === 'number' ? run.status : 1 };
    if (cacheFile) {
      try {
        fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
        fs.writeFileSync(cacheFile, JSON.stringify(rec));
      } catch { /* 缓存写失败不影响结论 */ }
    }
  }
  const stdout = enforce ? rec.stdout : rec.stdout.split(ENFORCE_FAIL_LINE).join(REPORT_LINE);
  return { status: enforce ? rec.exitEnforce : 0, stdout, stderr: '' };
};
