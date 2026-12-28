// core/244-hero-pools.js — 角色池推导（明教/六大派池、精英配置、召唤池；从 core/201 拆出）
// 预估字节数：约 6.1 KB（6246 字节）
// V1.1.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V1.1.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V1.0.0 | 2026-12-25 从 core/201-config-5v5.js 拆出 getHeroPools 派生缓存；201 通过 bindHeroPoolsGameData 注入数据源
export const VER = 'core/244-hero-pools.js V1.1.0';
import { ROLE_TYPES } from '../infra/106-battle-enums.js';

// ── 角色池推导：characters 是唯一真源（B 方案，2026-11-07）──
//   规则/字段口径见 tools/8029-verify-pools.mjs 与 05 迁移清单；roster 旧表不再被运行期读取。
export const HERO_ROLE_TAGS = [ROLE_TYPES.WARRIOR, ROLE_TYPES.DEFENDER, ROLE_TYPES.RANGED, ROLE_TYPES.FLYER,
    ROLE_TYPES.JAVELIN, ROLE_TYPES.BUTTERFLY];

// 派生结果缓存：每场战斗要读几百次池表（330 建队 + 204 每回合读 BUFFS），
//   不缓存就是每次重扫一遍 characters 82 条（实测 0.15 ms/次 → 单场 90 ms）。
//   content 运行期不可变；若外部（故障注入 / 参数实验）原地改写 characters 或 buffs，
//   必须调用 invalidateConfigCache()，否则会读到旧结果。
let heroPoolsCache = null;
let _getGameData = null;
export function bindHeroPoolsGameData(fn) { _getGameData = fn; }
export function invalidateHeroPools() { heroPoolsCache = null; }
export function getHeroPools() {
    if (heroPoolsCache) return heroPoolsCache;
    const data = _getGameData ? _getGameData() : null;
    if (!data) throw new Error('gameData 未加载：角色池为 characters 推导，不能为空');
    const H = data.characters;
    const names = Object.keys(H);
    const order = (key) => (a, b) => ((H[a][key] ?? 1e9) - (H[b][key] ?? 1e9));
    const pick = (fn) => names.filter(fn);
    const roleOf = (n) => H[n].tags.find(t => HERO_ROLE_TAGS.includes(t)) || null;
    const mapOf = (list) => Object.fromEntries(list.map(n => [n, H[n].m]));
    // 池档与数值档分离：入池资格只看 poolTier（= 拆字段时冻结的原 m 值），面板数值仍走 m。
    //   everyday 角色缺 poolTier 直接抛错——不做「缺了就用 m」的静默回落，否则等于没拆。
    const poolTierOf = (n) => {
        const t = H[n].poolTier;
        if (typeof t !== 'number') throw new Error(`characters.${n} 缺 poolTier（everyday 入池角色必填，与数值档 m 解耦）`);
        return t;
    };
    const poolTierMap = (list) => Object.fromEntries(list.map(n => [n, poolTierOf(n)]));
    const mingEveryday = pick(n => H[n].tags.includes('明教') && H[n].everyday).sort(order('mingOrder'));
    const enemyEveryday = pick(n => H[n].tags.includes('六大派') && H[n].everyday).sort(order('enemyOrder'));
    const titles = {};
    for (const sect of data.roster.enemySects) {
        // 门派名册 = enemyTitles 原成员（含何太冲这类「在名册里的弱精英」）；靠 titleOrder 标记，不按 tier 猜
        titles[sect] = enemyEveryday.filter(n => H[n].sect === sect && H[n].titleOrder != null).sort(order('titleOrder'));
    }
    titles.default = data.roster.enemySects.map(s => `${s}弟子`);
    // 众志召唤池（2026-11-19 老板拍板）：带技能即入池，不再只看 summon 开关，也不看 M 高低。
    //   判据 = skills 里有真技能（排除白板 basicStrike「基础挥砍」），或有 mechanics（反伤弟子这类被动机制）。
    const hasSkill = (n) => {
        const h = H[n];
        const skills = h.skills || {};
        const realSkill = Object.keys(skills).some(k => {
            const s = skills[k];
            return !!(s && s.name && s.basic !== true);
        });
        return realSkill || (Array.isArray(h.mechanics) && h.mechanics.length > 0);
    };
    // 多形态母条目（小昭）不能整条进池：召唤出来只是空壳（无姊附身、无妹飞天/蛛变）。
    //   展开成具体形态（小昭·姊 / 小昭·妹），带各自 flag，由 204 召唤时落旗、组件正常挂载。
    const recruit = (camp) => {
        const out = [];
        for (const n of pick(n => H[n].tags.includes(camp) && (H[n].summon || hasSkill(n))).sort(order('recruitOrder'))) {
            const h = H[n];
            const forms = h.forms && typeof h.forms === 'object' ? Object.values(h.forms) : null;
            if (forms && forms.length) {
                for (const f of forms) if (f && f.name) out.push({ name: f.name, role: f.role || '战士', flag: f.flag || null });
                continue;
            }
            out.push({ name: n, role: roleOf(n) || '战士', flag: h.flag || null });
        }
        return out;
    };
    // 六大派固定精英池：按 characters.*.enemyEliteStages 派生（与明教 eliteOrder 同思路；
    //   加一个固定精英只需改 characters 自己的字段，不再改 encounters 第二份名单）。
    const enemyElitePool = {};
    for (const n of names) {
        const ch = H[n];
        if (!Array.isArray(ch.tags) || !ch.tags.includes('六大派') || !Array.isArray(ch.enemyEliteStages)) continue;
        for (const st of ch.enemyEliteStages) {
            const k = String(st);
            (enemyElitePool[k] || (enemyElitePool[k] = [])).push({ name: n, role: ch.role || roleOf(n), m: ch.m });
        }
    }
    heroPoolsCache = {
        mingAll: pick(n => H[n].mingAll).sort(order('mingOrder')),
        mingM: mapOf(mingEveryday),
        enemyM: mapOf(enemyEveryday),
        mingPoolTier: poolTierMap(mingEveryday),
        enemyPoolTier: poolTierMap(enemyEveryday),
        enemyElitePool,
        eliteConfigs: pick(n => H[n].tags.includes('明教') && (H[n].tier === 'boss' || H[n].tier === 'strong'))
            .sort(order('eliteOrder'))
            .map(n => ({ name: n, m: H[n].m, role: roleOf(n), flag: H[n].flag ?? H[n].forms?.brother?.flag ?? null, tier: H[n].tier })),
        enemyTitles: titles,
        recruitPool: { ally: recruit('明教'), enemy: recruit('六大派') }
    };
    return heroPoolsCache;
}
