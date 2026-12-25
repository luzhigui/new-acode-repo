// modules/366-sixsects-san-du-shared.js — 三渡/炎魔/魔化谢逊共享判据与常量，从 modules/342 拆出
// 预估字节数：约 3.1 KB（3218 字节）
// V1.0.0 | 2026-12-24 共享 findSelf / 严阵以待数值同步 / 三渡名单 / 枯禅与谢逊常量
export const VER = 'modules/366-sixsects-san-du-shared.js V1.0.0';

import { CONFIG, requireBuffField } from '../core/201-config-5v5-test.js';
import { teamOfDecl } from '../core/203-battle-utils.js';

// 本回合在场的自己（decl.camp 指明站在哪一方；三渡/谢逊只会出现在敌方 B 队）
export function findSelf(A, B, decl) {
    const team = teamOfDecl(decl, A, B);
    return (team || []).find(u => u && u.name === decl.name) || null;
}

// 三渡数值唯一来源（老板 2026-11-27 拍板：首当其冲与严阵以待共用同一组数值，不写死两处）
// 严阵以待只有一份定义（content/buffs.fortify，modules/358 落地）：三渡/首当其冲都读它，不另写数值
export let SAN_DU_DEF_BONUS = 0;          // 防御 +20%
export let SAN_DU_HP_BONUS = 0;            // 最大生命 +20%
export let SAN_DU_FORTIFY_REBOUND = 0;
// ⚠️ 不能在模块顶层读 CONFIG.BUFFS：它是 getGameData() 的懒取代理，worker / 无头（以及首屏 import 早于
//   数据加载时）gameData 还是 null → 直接 TypeError。改为 install 时同步一次。
export function syncSanDuFortifyConsts() {
    SAN_DU_DEF_BONUS = requireBuffField('fortify', 'defBonus');
    SAN_DU_HP_BONUS = requireBuffField('fortify', 'hpBonus');
    SAN_DU_FORTIFY_REBOUND = requireBuffField('fortify', 'reboundRatio');
} // 受击反弹 50%
// 流云/连击数值读 content monkLiuYun / monkDoubleAttack 的 params，不在此写死

// ── 枯禅轮回阵（第6关倒三角变体）数值唯一来源 ──
// 三渡本尊名单唯一来源：content encounters.sanDuLayouts.names（懒读+缓存）。
//   缺配置当场抛错，不设内置名单兜底（内置名单=隐性第二真源，改配置却悄悄不生效）。
let _sanDuNameSet = null;
export function sanDuNameSet() {
    if (_sanDuNameSet) return _sanDuNameSet;
    const names = CONFIG.SAN_DU_LAYOUTS && CONFIG.SAN_DU_LAYOUTS.names;
    if (!Array.isArray(names) || names.length === 0) {
        throw new Error('[modules/342] 缺 encounters.sanDuLayouts.names（content/001-game-data.json）：三渡本尊名单唯一真源，禁止内置名单兜底');
    }
    _sanDuNameSet = new Set(names);
    return _sanDuNameSet;
}
export const SAN_DU_KUCHAN_HEAL_RATE = 0.2;   // 8 号位枯禅回血：20% 最大生命（V2.7.10 老板下调：40% 几乎回满，太强）
// 渡厄/渡劫 的追加加成统一走 content roles 的职业加成表（V2.7.12 老板口径），不再本地写死数值
export const DEMON_BURST_DMG = 18;            // 魔化谢逊每发 18 点（打敌方=真伤 / 落自家=回血）；现行值以 content params.burstDmg 为准
export const DEMON_SHOTS_PER_VOLLEY = 1;      // 每次「开轰」一发（V2.5.0 老板：轰两下太夸张，改回一发）
export const DEMON_SHIELD_PCT = 0.06;         // 每释放一次叠 6% 最大生命护盾（现行值以 content params.shieldPct 为准）

