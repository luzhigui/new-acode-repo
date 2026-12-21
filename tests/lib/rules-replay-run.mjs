#!/usr/bin/env node
// tests/lib/rules-replay-run.mjs | V1.0.1 | 2026-12-19 看板 #242
// V1.0.1 | 2026-12-21：缓存键补 tools/ 与 tests 根层脚本/known-transfers.md（回放规则会读 tools 与 run-all），防漏失效。
// 描述：给 rule-idle-selftest / rule-branch-idle-selftest 共享的 rules-replay 调用器——同一棵树只真跑一次回放，
//   一次真跑同时落盘 RULE_STATS_OUT 与 RULE_MSGS_OUT，其余调用命中磁盘缓存。
//   缓存键 = tests/rules-replay.mjs + 主代码/规则/content/tools/测试支撑件内容哈希；缓存只落 os.tmpdir()，不进仓库。
//   设 GMDT_RULES_REPLAY_CACHE=0 可强制真跑（排查缓存疑云用），不改变任何判据/阈值/基线/退码口径。
// 预估字节数：约 4.2 KB
// 版本：V1.0.1
export const VER = 'tests/lib/rules-replay-run.mjs V1.0.1';

import { spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const REPLAY = path.join(ROOT, 'tests', 'rules-replay.mjs');
const SCAN_DIRS = ['core', 'modules', 'render', 'ui', 'infra', 'player', 'fx', 'content', 'tools', 'tests/health-rules', 'tests/_lib', 'tests/_registry'];
const EXTRA_FILES = ['tests/9003health-utils.js', 'tests/9005rule-recipes.js'];
const SCAN_EXTS = ['.js', '.mjs', '.json'];
const TOP_FILE_EXTS = ['.js', '.mjs', '.json', '.md'];

const walkFiles = (dir, out) => {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(p, out);
    else if (e.isFile() && SCAN_EXTS.some(x => e.name.endsWith(x))) out.push(p);
  }
};

const collectTopFiles = (dir, out) => {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of ents) {
    if (e.isFile() && TOP_FILE_EXTS.some(x => e.name.endsWith(x))) out.push(path.join(dir, e.name));
  }
};

const cacheKey = () => {
  const files = [REPLAY];
  for (const rel of EXTRA_FILES) files.push(path.join(ROOT, rel));
  for (const d of SCAN_DIRS) walkFiles(path.join(ROOT, d), files);
  collectTopFiles(path.join(ROOT, 'tests'), files);
  files.sort();
  const h = createHash('sha256');
  for (const f of files) {
    h.update(path.relative(ROOT, f).split(path.sep).join('/'));
    try { h.update(fs.readFileSync(f)); } catch { h.update('!unreadable'); }
  }
  return h.digest('hex').slice(0, 32);
};

const readRaw = (p) => {
  try { return fs.readFileSync(p, 'utf8'); } catch { return null; }
};

export const runRulesReplay = ({ statsOut = '', msgsOut = '' } = {}) => {
  const disabled = process.env.GMDT_RULES_REPLAY_CACHE === '0';
  const key = disabled ? '' : cacheKey();
  const cacheFile = key ? path.join(os.tmpdir(), 'gmtd-rules-replay', key + '.json') : '';
  let rec = null;
  if (cacheFile) {
    try {
      const j = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
      if (j && typeof j.status === 'number' && (typeof j.statsRaw === 'string' || typeof j.msgsRaw === 'string')) rec = j;
    } catch { /* 无缓存或坏缓存 -> 真跑 */ }
  }
  if (!rec) {
    const tag = process.pid + '-' + randomBytes(4).toString('hex');
    const tmpStats = path.join(os.tmpdir(), 'rules-replay-stats-' + tag + '.json');
    const tmpMsgs = path.join(os.tmpdir(), 'rules-replay-msgs-' + tag + '.json');
    const run = spawnSync(process.execPath, [REPLAY], {
      cwd: ROOT,
      env: { ...process.env, RULE_STATS_OUT: tmpStats, RULE_MSGS_OUT: tmpMsgs },
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024
    });
    rec = {
      status: typeof run.status === 'number' ? run.status : 1,
      stdout: run.stdout || '',
      stderr: run.stderr || '',
      statsRaw: readRaw(tmpStats),
      msgsRaw: readRaw(tmpMsgs)
    };
    try { fs.unlinkSync(tmpStats); } catch { /* 清理失败不影响结论 */ }
    try { fs.unlinkSync(tmpMsgs); } catch { /* 清理失败不影响结论 */ }
    if (cacheFile) {
      try {
        fs.mkdirSync(path.dirname(cacheFile), { recursive: true });
        fs.writeFileSync(cacheFile, JSON.stringify(rec));
      } catch { /* 缓存写失败不影响结论 */ }
    }
  }
  if (statsOut) {
    try {
      if (typeof rec.statsRaw === 'string') fs.writeFileSync(statsOut, rec.statsRaw);
      else fs.unlinkSync(statsOut);
    } catch { /* 与真跑落盘失败同口径：由调用方按缺文件判 */ }
  }
  if (msgsOut) {
    try {
      if (typeof rec.msgsRaw === 'string') fs.writeFileSync(msgsOut, rec.msgsRaw);
      else fs.unlinkSync(msgsOut);
    } catch { /* 与真跑落盘失败同口径：由调用方按缺文件判 */ }
  }
  return { status: rec.status, stdout: rec.stdout || '', stderr: rec.stderr || '' };
};