#!/usr/bin/env node
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
export const VER = 'tests/buff-inherit-eligibility-case.mjs V1.1.0';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const TRUTH = {
  buffCount: 39,
  whiteCount: 20,
  permCount: 11,
  axisA: ['holyFire', 'lastStand', 'zhangDestiny', 'zhangRescue'],
  axisB: [
    'kongJianSalvation', 'luZhangKePoisonBurst', 'heBiWengFeedPoison',
    'zhouZhiRuoPuppet', 'songQingShuTrain', 'songLicker', 'pangSteal'
  ],
  axisCCount: 16,
  axisDCount: 12
};
globalThis.fetch = async (url) => {
  const fs = await import('node:fs');
  const p = fileURLToPath(new URL(url));
  return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;
const cfgMod = await import('../core/201-config-5v5.js');
await cfgMod.loadGameData();
const { CONFIG } = cfgMod;
const m302 = await import('../modules/302-elite-skills.js');
const m329 = await import('../modules/329-buff-tools.js');
const realImpl = {
  fakeMei: () => ({ name: '小昭·妹', isXiaoZhaoBrother: true, alive: true, state: {} }),
  addPermanentBuff: (mei, key, name) => m302.addPermanentBuff(mei, key, name, {}),
  isActive: (mei, key) => m302.isXiaoZhaoPermanentActive(mei, [], key),
  teamFor: (def) => {
    const units = [
      { name: '甲', alive: true, role: null },
      { name: '乙', alive: true, role: null },
      { name: '丙', alive: true, role: null },
      { name: '丁', alive: true, role: null },
      { name: '戊', alive: true, role: null }
    ];
    const reqRoles = Object.values(CONFIG.BUFF_ROLE_REQUIREMENTS || {});
    reqRoles.forEach((r, i) => { units[i % units.length].role = r; });
    if (def && def.heroRequirement) units[0][def.heroRequirement] = true;
    return units;
  },
  enemyTeam: () => [
    { name: '敌1', alive: true }, { name: '敌2', alive: true }, { name: '敌3', alive: true }
  ],
  pool: (def) => m329.filterAvailableBuffs([], realImpl.teamFor(def), { enemyTeam: realImpl.enemyTeam() })
};
export function auditEligibility({ buffs, white, impl }) {
  const fails = [];
  const keys = Object.keys(buffs || {});
  const keySet = new Set(keys);
  const whiteArr = Array.isArray(white) ? white : [];
  for (const k of whiteArr) {
    if (!keySet.has(k)) fails.push(`K1 白名单键 ${k} 不在 CONFIG.BUFFS（死条目）`);
  }
  const poolCache = new Map();
  const poolOf = (key) => {
    if (!poolCache.has(key)) {
      const def = buffs[key] || {};
      let pool = [];
      try { pool = impl.pool(def) || []; } catch (e) { pool = []; }
      poolCache.set(key, pool);
    }
    return poolCache.get(key);
  };
  for (const k of whiteArr) {
    if (!keySet.has(k)) continue;
    const mei = impl.fakeMei();
    try { impl.addPermanentBuff(mei, k, (buffs[k] && buffs[k].name) || k); } catch (e) { /* 下面按没写账本判 */ }
    const ledger = (mei.state && mei.state._permanentBuffs) || [];
    const inLedger = ledger.some(b => b && b.key === k);
    if (!inLedger) {
      fails.push(`K2 白名单键 ${k} 经 addPermanentBuff 没写进妹账本（白名单与实现脱节）`);
    } else {
      let active = false;
      try { active = !!impl.isActive(mei, k); } catch (e) { active = false; }
      if (!active) fails.push(`K2 白名单键 ${k} 已进账本但 isXiaoZhaoPermanentActive=false（读口与写口脱节）`);
    }
    if (!poolOf(k).includes(k)) {
      fails.push(`K3 白名单键 ${k} 在选池里永远抽不到（妹拿不到 = 死条目）`);
    }
  }
  const permKeys = keys.filter(k => buffs[k] && buffs[k].permanent);
  const axisA = permKeys.filter(k => whiteArr.includes(k));
  const axisB = permKeys.filter(k => !whiteArr.includes(k));
  const axisC = whiteArr.filter(k => keySet.has(k) && !(buffs[k] && buffs[k].permanent));
  const axisD = keys.filter(k => !permKeys.includes(k) && !whiteArr.includes(k));
  const axisBKind = {};
  for (const k of axisB) {
    const def = buffs[k] || {};
    const inPool = poolOf(k).includes(k);
    const hidden = !!def.poolHidden;
    axisBKind[k] = inPool ? '专属海克斯·可选' : (hidden ? '转换获得型·不进选池' : '内部键（既不可选也不转换）');
    if (!inPool && !hidden) {
      fails.push(`K5 档B 键 ${k} 标了 permanent:true，却既不在选池也不在转换获得型（内部键不该标 permanent）`);
    }
  }
  for (const k of axisB) {
    const mei = impl.fakeMei();
    try { impl.addPermanentBuff(mei, k, (buffs[k] && buffs[k].name) || k); } catch (e) { /* 判为没写 */ }
    const ledger = (mei.state && mei.state._permanentBuffs) || [];
    if (ledger.some(b => b && b.key === k)) {
      fails.push(`K6 档B 键 ${k} 竟写进了妹账本（被动型不该被继承 ⇒ 现行判据① 不再是假阳）`);
    }
  }
  const currentJudgeReds = permKeys.filter(k => whiteArr.indexOf(k) === -1);
  const table = { permKeys, axisA, axisB, axisC, axisD, axisBKind, currentJudgeReds, poolCache };
  return { fails, table, axes: { A: axisA, B: axisB, C: axisC, D: axisD }, currentJudgeReds };
}
function runReal() {
  const buffs = CONFIG.BUFFS || {};
  const white = CONFIG.XIAO_ZHAO_PERMANENT_BUFFS || [];
  const { fails, table } = auditEligibility({ buffs, white, impl: realImpl });
  const oks = [];
  const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));
  const keys = Object.keys(buffs);
  check('K4 配置面：39 键 / 白名单 20 / permanent 11', keys.length === TRUTH.buffCount
    && white.length === TRUTH.whiteCount && table.permKeys.length === TRUTH.permCount,
    `实读 ${keys.length}/${white.length}/${table.permKeys.length}`);
  check('K4 档A（整局 ∩ 继承资格）= 4 键且键集合一致', table.axisA.length === 4
    && TRUTH.axisA.every(k => table.axisA.includes(k)) && table.axisA.every(k => TRUTH.axisA.includes(k)),
    '实读 ' + table.axisA.join(','));
  check('K4 档B（整局 ∖ 继承资格）= 7 键且键集合一致', table.axisB.length === 7
    && TRUTH.axisB.every(k => table.axisB.includes(k)) && table.axisB.every(k => TRUTH.axisB.includes(k)),
    '实读 ' + table.axisB.join(','));
  check('K4 档C（继承资格 ∖ 整局）= 16 / 档D 其余 = 12', table.axisC.length === TRUTH.axisCCount
    && table.axisD.length === TRUTH.axisDCount, `实读 ${table.axisC.length}/${table.axisD.length}`);
  check('K4 四档不重不漏（合计 = 39）', table.axisA.length + table.axisB.length + table.axisC.length + table.axisD.length === keys.length);
  check('K5 档B 7 键全部可选或转换获得（无内部键冒用 permanent）',
    Object.values(table.axisBKind).every(v => v !== '内部键（既不可选也不转换）'),
    JSON.stringify(table.axisBKind));
  const ctlSrc = readFileSync(path.join(ROOT, 'tests/buff-ttl-contract.mjs'), 'utf8');
  check('K7a 旧判据逐字消失（不再拿 permanent 键要求白名单）',
    !/permanent\s*&&\s*white\.indexOf\(key\)\s*===\s*-1/.test(ctlSrc));
  check('K7b 三条真牙在位（①a 在册 / ①b 进妹账本 / ①c 进选池）',
    ctlSrc.includes('①a 白名单键') && ctlSrc.includes('①b 白名单键') && ctlSrc.includes('①c 白名单键')
    && ctlSrc.includes('addPermanentBuff') && ctlSrc.includes('filterAvailableBuffs'));
  const ctlRun = spawnSync(process.execPath, [path.join(ROOT, 'tests/buff-ttl-contract.mjs')], { encoding: 'utf8', cwd: ROOT });
  check('K7c 现行判据脚本实跑 EXIT=0（7 条假阳已消、三条真牙没松）', ctlRun.status === 0,
    'status=' + ctlRun.status + ' / ' + String(ctlRun.stdout || '').split('\n').filter(l => l.includes('✗')).slice(0, 2).join(' | '));
  check('K7d 旧判据红项集合留档 = 恰好档B 那 7 个键',
    table.currentJudgeReds.length === 7 && table.currentJudgeReds.every(k => table.axisB.includes(k))
    && table.axisB.every(k => table.currentJudgeReds.includes(k)),
    '实读 ' + table.currentJudgeReds.join(','));
  const apReds = fails.filter(f => /^(K1|K2|K3)/.test(f));
  check('K8 A′ 收窄后红项 0 条（现行 7 条假阳全部落档B）', apReds.length === 0, apReds.slice(0, 3).join(' | '));
  console.log('==== 妹继承资格 × 整局时长轴 自证（第 195 轮 · #201 收口取证件）====');
  for (const o of oks) console.log('  ✅ ' + o);
  for (const f of fails) console.log('  ❌ ' + f);
  console.log('\n── 两轴分档（真树读数）──');
  console.log(`  档A 整局时长轴 ∩ 妹继承资格轴：${table.axisA.length} 键 —— ${table.axisA.join(', ')}`);
  console.log(`  档B 整局时长轴 ∖ 妹继承资格轴：${table.axisB.length} 键 —— ${table.axisB.join(', ')}`);
  console.log('      ↑ 这 7 键实测都是"带 heroRequirement 的专属海克斯"：玩家挑得到 ⇒ 会走到 addPermanentBuff 闸门，');
  console.log('        只是被白名单拦下（效果绑定该英雄自身行为，妹继承无语义）⇒ 现行判据① 报它们 = 假阳。');
  for (const k of table.axisB) {
    console.log(`        · ${k}（${(buffs[k] && buffs[k].name) || ''}）— ${table.axisBKind[k]}，英雄门槛 ${(buffs[k] && buffs[k].heroRequirement) || '（无）'}`);
  }
  console.log(`  档C 妹继承资格轴 ∖ 整局时长轴：${table.axisC.length} 键`);
  console.log(`  档D 其余（专属海克斯·非整局）：${table.axisD.length} 键`);
  console.log('\n── 旧判据① 复刻（已被 A′ 取代，留档用）──');
  console.log(`  红项 ${table.currentJudgeReds.length} 条：`);
  for (const k of table.currentJudgeReds) console.log(`    ① permanent 键 ${k} 不在 XIAO_ZHAO_PERMANENT_BUFFS（妹账本漏键）`);
  console.log('\n── A′ 收窄（已落地：tests/buff-ttl-contract.mjs V1.1.0）──');
  console.log('  旧判据：红 7 条（全部落在档B ⇒ 假阳）→ 已收窄为观察分档');
  console.log(`  新判据：红 ${apReds.length} 条；三条真牙 = K1 白名单⊆CONFIG.BUFFS / K2 白名单键真能写进妹账本 / K3 白名单键真能进选池`);
  console.log('  代价：失去「某个整局型海克斯漏登记白名单」这层自动牙——该牙本就建立在两轴混用的错语义上。');
  const total = oks.length + fails.length;
  if (fails.length) {
    console.log(`\n❌ RESULT: FAIL —— 妹继承资格自证 ${oks.length}/${total}，${fails.length} 条不成立`);
    process.exitCode = 1;
  } else {
    console.log(`\n✅ RESULT: PASS —— 妹继承资格自证 ${oks.length}/${total}（两轴 4/7/16/12 · 现行红 7 全落档B · A′ 红 0）`);
  }
}
function runSelftest() {
  const buffs = CONFIG.BUFFS || {};
  const white = CONFIG.XIAO_ZHAO_PERMANENT_BUFFS || [];
  const fails = [];
  const oks = [];
  const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));
  const base = auditEligibility({ buffs, white, impl: realImpl });
  check('S0 真跑无硬红（K1/K2/K3 全过）', base.fails.length === 0, base.fails.slice(0, 2).join(' | '));
  {
    const ghost = 'zzzNoSuchBuffKey';
    const r = auditEligibility({ buffs, white: [...white, ghost], impl: realImpl });
    check('S1 咬牙：白名单塞入不存在的键 ⇒ K1 报红', r.fails.some(f => f.startsWith('K1') && f.includes(ghost)),
      r.fails.filter(f => f.startsWith('K1')).join(' | '));
  }
  {
    const broken = { ...realImpl, addPermanentBuff: () => {} };
    const r = auditEligibility({ buffs, white, impl: broken });
    check('S2 咬牙：实现不写妹账本 ⇒ K2 报红', r.fails.some(f => f.startsWith('K2')),
      r.fails.filter(f => f.startsWith('K2')).slice(0, 2).join(' | '));
  }
  {
    const broken = { ...realImpl, pool: () => [] };
    const r = auditEligibility({ buffs, white, impl: broken });
    check('S3 咬牙：选池抽不到 ⇒ K3 报红', r.fails.some(f => f.startsWith('K3')),
      r.fails.filter(f => f.startsWith('K3')).slice(0, 2).join(' | '));
  }
  {
    const r = auditEligibility({ buffs, white, impl: realImpl });
    const kinds = new Set(Object.values(r.table.axisBKind));
    check('S4 咬牙：档B 分类非空且分得出「转换获得型」',
      kinds.size >= 2 && kinds.has('转换获得型·不进选池') && kinds.has('专属海克斯·可选'),
      [...kinds].join(' / '));
    check('S4b 咬牙：旧判据红项留档 = 档B（改一个键即漂移）',
      r.currentJudgeReds.length === r.axes.B.length);
  }
  console.log('==== 妹继承资格 · 判据自证（第 195 轮）====');
  for (const o of oks) console.log('  ✅ ' + o);
  for (const f of fails) console.log('  ❌ ' + f);
  const total = oks.length + fails.length;
  if (fails.length) {
    console.log(`\n❌ RESULT: FAIL —— 自证 ${oks.length}/${total}，${fails.length} 条不成立`);
    process.exitCode = 1;
  } else {
    console.log(`\n✅ RESULT: PASS —— 自证 ${oks.length}/${total}（K1/K2/K3 三牙各能独立变红 · 分类非空转）`);
  }
}
if (process.argv.includes('--selftest')) runSelftest();
else runReal();
