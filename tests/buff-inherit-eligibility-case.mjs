#!/usr/bin/env node
// tests/buff-inherit-eligibility-case.mjs | V1.1.0 | 2026-12-16 第195轮
// V1.1.0 | 2026-12-16：A′ 判据收窄**已落地**（tests/buff-ttl-contract.mjs V1.1.0）——本件的 K7 由
//   「旧判据①红项 = 档B 那 7 个键」改为「收窄已落地」三条：K7a 旧判据逐字消失 / K7b 三条真牙在位 / K7c 现行判据实跑绿。
//   本件保留的职责：两轴分档取证（4/7/16/12）+ 现行判据口径的机器复核 + 三条真牙的可独立变红自证。
// V1.0.0 | 2026-12-16：新建——妹继承资格 × 整局时长轴两轴自证（两轴分档 4/7/16/12 + A′ 预览 + 三牙各自可独立变红）。
// 咬什么：#201「判据①两类 permanent 混为一谈」的**收口取证件**——把两轴语义拆开、把"机器怎么识别"做成可复跑自证，
//   再给一份拍板用的决策表。★ 本轮**不动现行判据**：tests/buff-ttl-contract.mjs 的判定行/退码一字未改，
//   本件只提供"若拍板 A′ 该长什么样"的可执行预览 + 咬牙自证。
//
// 两轴（这是 #201 的病根，#197 的结论对、但取证链第③④步在 main 侧是错的）：
//   轴1 整局时长轴：content buffs[k].permanent = true ⇒ createBuffObject 出 remaining = CONFIG.MAX_ROUND（35，有限递减）
//   轴2 妹继承资格轴：CONFIG.XIAO_ZHAO_PERMANENT_BUFFS（= content hexes.permanentBuffKeys，20 键）
//                     ⇒ 妹挑到该海克斯时 addPermanentBuff 把它写进 _permanentBuffs（remaining = Infinity）
//   ⇒ 「整局生效」≠「该被妹继承」。现行判据①（buff-ttl-contract.mjs:84）用轴1的标记去要求轴2的资格 ⇒ 7 条假阳。
//
// #197 取证链在 main 侧的更正（本件用行为实测钉死，不靠清单比对）：
//   ③「addPermanentBuff 全仓零调用点」→ 错：ui/711×2、ui/706、tools/8017×2 共 5 处调用，白名单是活的闸门。
//   ④「7 个红键是各精英自己 addMod，根本不走闸门」→ 错：7 键全带 heroRequirement，是**专属海克斯**，
//      玩家挑得到（实测在 filterAvailableBuffs 选池里），确实会走到闸门，只是被白名单拦下。
//   真正让它们成为假阳的原因：效果绑定**该英雄自身行为**（攻击时引爆/叠毒/每回合叠攻），妹继承没有语义。
//
// 牙（每条能独立变红，--selftest 逐条咬牙）：
//   K1 白名单每键必须存在于 CONFIG.BUFFS（不存在 = 死条目，妹继承了个不存在的海克斯）★硬
//   K2 白名单每键必须真能写进妹账本（**行为级实测**，不是清单比对）：addPermanentBuff + isXiaoZhaoPermanentActive ★硬
//   K3 白名单每键必须真能进海克斯选池（妹拿不到 = 死条目）：filterAvailableBuffs 实测 ★硬
//   K4 两轴交叉表可复算（4/7/16/12 四档 + 具体键集合）★硬
//   K5 档B 键必须"可选海克斯"或"转换获得型(poolHidden)"——两者都不是才是真缺陷（内部键标了 permanent）★硬
//   K6 档B 键确实不进妹账本（白名单拦下，假阳定性闭环）★硬
//   K7 现行判据① 的红项集合 = 恰好档B 那几个键（口径钉死：这是 A′ 要替换的对象）★硬
//   K8 A′ 收窄预览：红项 0 条，且 K1/K2/K3 三条真牙仍在 ★硬
//
// 铁律：只读配置 + 调导出函数，不改主代码、不改现行判据、不改阈值/基线。

import path from 'node:path';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const VER = 'tests/buff-inherit-eligibility-case.mjs V1.1.0';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');

// ── 真树读数（改配置即漂移，必须同步抬版本） ─────────────────────────────────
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

// ── 离线环境（与 tests/buff-ttl-contract.mjs 同款桩） ─────────────────────────
globalThis.fetch = async (url) => {
  const fs = await import('node:fs');
  const p = fileURLToPath(new URL(url));
  return { ok: true, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
};
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.window = globalThis;
globalThis.self = globalThis;

const cfgMod = await import('../core/201-config-5v5-test.js');
await cfgMod.loadGameData();
const { CONFIG } = cfgMod;
const m302 = await import('../modules/302-elite-skills.js');
const m329 = await import('../modules/329-buff-tools.js');

// ── 真实现（可被自证注入假实现替换） ──────────────────────────────────────────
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
    // 职业门槛：直接取 CONFIG.BUFF_ROLE_REQUIREMENTS 用到的真实 role 值配齐
    //   （严阵/嗜血/流星/乘风 各要一个职业在场，缺了就永远不进池 ⇒ 会被误判成"死条目"）
    const reqRoles = Object.values(CONFIG.BUFF_ROLE_REQUIREMENTS || {});
    reqRoles.forEach((r, i) => { units[i % units.length].role = r; });
    // 英雄门槛：专属海克斯要求对应身份标记在场
    if (def && def.heroRequirement) units[0][def.heroRequirement] = true;
    return units;
  },
  enemyTeam: () => [
    { name: '敌1', alive: true }, { name: '敌2', alive: true }, { name: '敌3', alive: true }
  ],
  pool: (def) => m329.filterAvailableBuffs([], realImpl.teamFor(def), { enemyTeam: realImpl.enemyTeam() })
};

/**
 * 核心审计（纯逻辑，可注入假实现 ⇒ --selftest 能逐条咬牙）。
 * @returns {{fails:string[], table:object, axes:object, currentJudgeReds:string[]}}
 */
export function auditEligibility({ buffs, white, impl }) {
  const fails = [];
  const keys = Object.keys(buffs || {});
  const keySet = new Set(keys);
  const whiteArr = Array.isArray(white) ? white : [];

  // K1 白名单 ⊆ CONFIG.BUFFS
  for (const k of whiteArr) {
    if (!keySet.has(k)) fails.push(`K1 白名单键 ${k} 不在 CONFIG.BUFFS（死条目）`);
  }

  // K2 白名单键真能写进妹账本（行为级）
  // K3 白名单键真能进选池（妹拿得到）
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

  // 两轴分档
  const permKeys = keys.filter(k => buffs[k] && buffs[k].permanent);
  const axisA = permKeys.filter(k => whiteArr.includes(k));
  const axisB = permKeys.filter(k => !whiteArr.includes(k));
  const axisC = whiteArr.filter(k => keySet.has(k) && !(buffs[k] && buffs[k].permanent));
  const axisD = keys.filter(k => !permKeys.includes(k) && !whiteArr.includes(k));

  // K5 档B 键必须是"可选海克斯"或"转换获得型(poolHidden)"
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

  // K6 档B 键确实不进妹账本
  for (const k of axisB) {
    const mei = impl.fakeMei();
    try { impl.addPermanentBuff(mei, k, (buffs[k] && buffs[k].name) || k); } catch (e) { /* 判为没写 */ }
    const ledger = (mei.state && mei.state._permanentBuffs) || [];
    if (ledger.some(b => b && b.key === k)) {
      fails.push(`K6 档B 键 ${k} 竟写进了妹账本（被动型不该被继承 ⇒ 现行判据① 不再是假阳）`);
    }
  }

  // K7 现行判据① 红项复刻（buff-ttl-contract.mjs:84 的口径，逐字等价）
  const currentJudgeReds = permKeys.filter(k => whiteArr.indexOf(k) === -1);

  const table = { permKeys, axisA, axisB, axisC, axisD, axisBKind, currentJudgeReds, poolCache };
  return { fails, table, axes: { A: axisA, B: axisB, C: axisC, D: axisD }, currentJudgeReds };
}

// ── 真跑 ────────────────────────────────────────────────────────────────────
function runReal() {
  const buffs = CONFIG.BUFFS || {};
  const white = CONFIG.XIAO_ZHAO_PERMANENT_BUFFS || [];
  const { fails, table } = auditEligibility({ buffs, white, impl: realImpl });

  const oks = [];
  const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

  // K4 两轴交叉表可复算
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

  // K5 档B 全部是"可选海克斯"或"转换获得型"
  check('K5 档B 7 键全部可选或转换获得（无内部键冒用 permanent）',
    Object.values(table.axisBKind).every(v => v !== '内部键（既不可选也不转换）'),
    JSON.stringify(table.axisBKind));

  // K7 判据① 已按 A′ 收窄落地（#201）：源级三条 + 实跑绿
  const ctlSrc = readFileSync(path.join(ROOT, 'tests/buff-ttl-contract.mjs'), 'utf8');
  check('K7a 旧判据逐字消失（不再拿 permanent 键要求白名单）',
    !/permanent\s*&&\s*white\.indexOf\(key\)\s*===\s*-1/.test(ctlSrc));
  check('K7b 三条真牙在位（①a 在册 / ①b 进妹账本 / ①c 进选池）',
    ctlSrc.includes('①a 白名单键') && ctlSrc.includes('①b 白名单键') && ctlSrc.includes('①c 白名单键')
    && ctlSrc.includes('addPermanentBuff') && ctlSrc.includes('filterAvailableBuffs'));
  const ctlRun = spawnSync(process.execPath, [path.join(ROOT, 'tests/buff-ttl-contract.mjs')], { encoding: 'utf8', cwd: ROOT });
  check('K7c 现行判据脚本实跑 EXIT=0（7 条假阳已消、三条真牙没松）', ctlRun.status === 0,
    'status=' + ctlRun.status + ' / ' + String(ctlRun.stdout || '').split('\n').filter(l => l.includes('✗')).slice(0, 2).join(' | '));
  // 旧判据红项（已被 A′ 取代，仅作历史口径留档）：必须恰好是档B 那 7 个键
  check('K7d 旧判据红项集合留档 = 恰好档B 那 7 个键',
    table.currentJudgeReds.length === 7 && table.currentJudgeReds.every(k => table.axisB.includes(k))
    && table.axisB.every(k => table.currentJudgeReds.includes(k)),
    '实读 ' + table.currentJudgeReds.join(','));

  // K8 A′ 收窄预览：红 0 条且三条真牙在
  const apReds = fails.filter(f => /^(K1|K2|K3)/.test(f));
  check('K8 A′ 收窄后红项 0 条（现行 7 条假阳全部落档B）', apReds.length === 0, apReds.slice(0, 3).join(' | '));
  // 三条真牙的"可独立变红"由 --selftest S1/S2/S3 逐条证明（真实跑只报读数，不在这里重复注入）。

  // 打印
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

// ── --selftest：逐条咬牙（注入假实现 / 假数据，判据必须当场变红） ────────────
function runSelftest() {
  const buffs = CONFIG.BUFFS || {};
  const white = CONFIG.XIAO_ZHAO_PERMANENT_BUFFS || [];
  const fails = [];
  const oks = [];
  const check = (name, cond, detail = '') => (cond ? oks.push(name) : fails.push(name + (detail ? ' —— ' + detail : '')));

  // S0 真跑本身必须全绿
  const base = auditEligibility({ buffs, white, impl: realImpl });
  check('S0 真跑无硬红（K1/K2/K3 全过）', base.fails.length === 0, base.fails.slice(0, 2).join(' | '));

  // S1 注入不存在的白名单键 ⇒ K1 必须红
  {
    const ghost = 'zzzNoSuchBuffKey';
    const r = auditEligibility({ buffs, white: [...white, ghost], impl: realImpl });
    check('S1 咬牙：白名单塞入不存在的键 ⇒ K1 报红', r.fails.some(f => f.startsWith('K1') && f.includes(ghost)),
      r.fails.filter(f => f.startsWith('K1')).join(' | '));
  }

  // S2 注入"实现不写账本" ⇒ K2 必须红
  {
    const broken = { ...realImpl, addPermanentBuff: () => {} };
    const r = auditEligibility({ buffs, white, impl: broken });
    check('S2 咬牙：实现不写妹账本 ⇒ K2 报红', r.fails.some(f => f.startsWith('K2')),
      r.fails.filter(f => f.startsWith('K2')).slice(0, 2).join(' | '));
  }

  // S3 注入"选池永不返回该键" ⇒ K3 必须红
  {
    const broken = { ...realImpl, pool: () => [] };
    const r = auditEligibility({ buffs, white, impl: broken });
    check('S3 咬牙：选池抽不到 ⇒ K3 报红', r.fails.some(f => f.startsWith('K3')),
      r.fails.filter(f => f.startsWith('K3')).slice(0, 2).join(' | '));
  }

  // S4 分类逻辑不是空转：档B 必须能分出"可选海克斯"与"转换获得型"两类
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
