// 回归规则：carry「你就是carry」五号位队友属性加成 — 此前完全没有体检项盯这条链路。
// 机制源（core/215-buff-effects.js calcCarryBonus_Normal / _Sister，core/204-buff-system.js L34-42 应用）：
//   - 门控：单位存活、**非小昭·姊/弟**；站位 = 5 号位（有小昭·姊出阵时放宽到 4/5/6）——2026-10-12 起拒马也在此范围内（吃加成）
//   - 公式（对每个「队友」= 同阵营除自己外的单位，逐个累加；2026-10-12 起拒马也计入——core/14 去掉 !u.isHorse）：
//       mult      = 队友存活 ? 1 : CONFIG.BUFFS.carry.deathMultiplier   （配置值 2，即"死亡队友双倍"）
//       atkAbs   += Math.floor(队友atk  × atkBonus × mult)               （配置值 0.06）
//       defAbs   += Math.floor(队友def  × defBonus × mult)               （配置值 0.06）
//       hpAbs    += Math.floor(队友_baseMaxHp × hpBonus × mult)          （配置值 0.08；_baseMaxHp 取不到记 0）
//   - 渲染：render/30 renderCarryApplyFact → 顶层 info
//     「👑 carry：X 获得队友属性加成 攻+N 防+M 血上限+K」（后面紧跟一条无数值的 buff-summary 同名条目）
// 为什么值得盯：
//   1) 加成是「每回合重算 + ttl:'round'」，重复应用一次属性就静默翻倍，战报上看不出来；
//   2) hp 分支依赖 `unit.state._baseMaxHp`（core/14 L59 有 `? ... : 0` 兜底），V6.1.1 做过
//      「属性词条化 + state/双源清理」，这类重构一旦把 _baseMaxHp 改道，血上限加成会**静默归零**，
//      不报错、不改文案，只有把数值对回来才发现 —— 与本仓库已出过的"静默失效"是同一类病灶；
//   3) 门控里的 isXiaoZhaoSister/isXiaoZhaoBrother 排除项若被漏掉，小昭姐妹会白拿一份属性。
// 五条复发信号（刻意不做"精确重算"：战报不带当期队友属性快照，硬凑反推只会造误报。
//   这里只选"用文本自身 + 终局快照量级就能定性"的判据）：
//   1) 同一回合同一单位出现 ≥2 条 carry 应用声明 —— 声明重复。**两个前提（第 34/36 轮两次修正）**：
//      (a) **不可断言"属性翻倍"**：数值后果由 tests/stat-decl-vs-actual-check.mjs 判定，本规则只管"声明"层；
//      (b) **该显示名必须在场唯一**：多个单位可能同名（召唤物「雄狮」实测同时 3 只），
//          战报无 uid → 同名时无法归因，一律跳过本判据（第 36 轮修掉的唯一假阳性即源于此）。
//   2) 加成值非法：出现负数或非整数（公式是 floor 累加，结果必为非负整数）
//   3) 静默归零：队友属性明显够（按"除自己外最弱队友 × 配置比例"floor ≥ 1）却加成为 0
//      —— _baseMaxHp 读不到 / bonus 未接上
//   4) 门控失效：小昭·姊 / 小昭·弟 拿到了 carry（core/04 明确排除这两人）
//   5) 数值膨胀（量级上界）—— **整条退役（2026-10-30 第 144 轮终定），atk/def/hp 均不判**：
//      hp 项第 135 轮先退役（快照 _baseMaxHp 是大面积取不到的保留键，Σ 算小 3.67 倍误报）；
//      本轮 atk/def 以同一病灶退役——上界依赖「终局快照 Σ 队友 stat」，无法复现「carry 应用当回合」真值
//      （召唤物/临时增益在应用回合生效、终局已消失/衰减 ⇒ Σ 系统性算小 ⇒ 误报；雄鹰 stage4/6/7 三连报，
//      溢出仅 1.1~1.4×，远低于重复应用应有的 ≥2×）。主代码 calcCarryBonus_Normal/_Sister（core/14 L75-99）
//      已核实为单遍 forEach、按 uid 剔自己、各队友只累加一次、同一 getStat 真值源，无累加/翻倍。
//      数值后果统一交给权威账本：stat-decl-vs-actual 的 CARRY_APPLY（声明 delta vs 实际属性 delta 严格比对，
//      267 条偏差 0 才算绿），精确到每次应用，远胜快照量级启发式。
//      队友池口径（信号 3 静默归零仍用）：名字唯一时剔自己；**同名时取整池**（引擎只按 uid 剔自己）。
// 误报规避：本场没有带数值的 carry 条目直接 skip；拿不到单位池只跳过 3/5 两条量级判据（不猜）；
//   配置比例读不到时退回版本约定值 0.06/0.06/0.08/2，并在读不到时只跑 1/2/4 三条结构判据。
//   第 82 轮：量级判据（3/5）的队友池在**同名**时取整池不剔名（引擎只按 uid 剔自己）——
//   修 seed=9 stage=7「雄狮×3」假阳性；信号1 重复判据同名仍跳过。
//   第 135 轮（2026-10-29）：信号 5 剔除 hp 项 —— 终局快照 _baseMaxHp 是战斗期保留键、快照上取不到，
//   Σ 被算小 3.67 倍误报「血超界」（10-29 关卡4实录）；hp 后果归 stat-decl CARRY_APPLY 账本契约盯。
// V6.1.30（2026-11-07 第二棒）：给「重复应用」的两条分支各补可区分的静态前缀。
//   病由：uid 路径与「同名唯一」路径两条分支的 msg 首个静态字面量完全相同
//   （都是「复发：carry重复应用：第」），而分支级命中判定是「fired msg 以某分支指纹为前缀」
//   ⇒ 两条分支互相抢匹配，被抢的那条**永久不可判定**（判据分支级空转自检断言⑥点名）。
//   改法：只改「怎么报」，各补一个静态前缀（uid 路径 / 同名唯一路径），判定口径与阈值一字未改。
export const VER = 'tests/health-rules/9029-carry-bonus.js V6.1.30';
import { plain } from '../9003health-utils.js';

import { CONFIG } from '../../core/201-config-5v5-test.js';
import { getStat } from '../../core/214-battle-shared.js';

// 配置现读（CONFIG.BUFFS 是 getter，游戏数据未就绪时会抛，故必须包一层 —— 与 147 同款处理）
function carryCfg() {
    var c = null;
    try {
        c = (CONFIG.BUFFS && CONFIG.BUFFS.carry) || null;
    } catch (e) { c = null; }
    return {
        atkBonus: (c && typeof c.atkBonus === 'number') ? c.atkBonus : 0.06,
        defBonus: (c && typeof c.defBonus === 'number') ? c.defBonus : 0.06,
        hpBonus: (c && typeof c.hpBonus === 'number') ? c.hpBonus : 0.08,
        deathMultiplier: (c && typeof c.deathMultiplier === 'number') ? c.deathMultiplier : 2,
        ok: !!c
    };
}



// 单位属性取值：**必须走引擎同一真值源 getStat（base + 词条现算）**。
// 根因（2026-09-25 回放复现 seed=18 stage=6 第13回合）：旧版直接读 u.state.atk / u.atk，而词条系统下
//   这两个字段是「基值」——atk/def 由 getStat 现算、从不回写顶层（只有 maxHp 会被 refreshMaxHp 同步）。
//   于是队友身上累积的 add 词条（如狮群召唤物 baseAtk=0 却经团队 buff 叠到 atk 60+）全被漏掉，
//   上界被算小 → 真值 攻+43 被误判超界。引擎 calcCarryBonus_Normal 用的就是 getStat，规则必须同源。
//   hp 分支另按引擎取 state._baseMaxHp（core/14 L59 就是用它，不是 getStat('maxHp')）。
function statOf(u, key) {
    if (!u) return null;
    if (key === 'maxHp') {
        var b = (u.state && typeof u.state._baseMaxHp === 'number') ? u.state._baseMaxHp : null;
        if (b != null) return b;
    }
    var v = getStat(u, key);
    return (typeof v === 'number' && isFinite(v)) ? v : null;
}

// 按名字在明教/六大派两个终局快照里定位该单位所属阵营池（重名时退回合并池，仅影响量级判据松紧）
function poolOf(name, afterA, afterE) {
    var inA = (afterA || []).filter(function (u) { return u && u.name === name; }).length > 0;
    var inE = (afterE || []).filter(function (u) { return u && u.name === name; }).length > 0;
    if (inA && !inE) return afterA || [];
    if (inE && !inA) return afterE || [];
    return (afterA || []).concat(afterE || []);
}

export const rule95 = {
    group: '数值回归',
    name: 'carry五号位队友加成量(回归)',
    test: function(ctx, log, beforeA, beforeE, afterA, afterE) {
        var n = log ? log.length : 0;
        if (n === 0) return 'skip';

        var cfg = carryCfg();
        var curRound = 0;
        var seenThisRound = {};  // 复发信号1：同一回合已应用过 carry 的单位
        var checked = 0;
        var ambiguousNames = 0; // 第 36 轮：同名（召唤物如「雄狮」×3）导致无法归因、跳过重复判据的条数

        for (var i = 0; i < n; i++) {
            var e = log[i];
            if (!e) continue;
            if (e.type === 'round-start') {
                var rm = plain(e.text).match(/第(\d+)回合/);
                if (rm) { curRound = parseInt(rm[1], 10); seenThisRound = {}; }
                continue;
            }
            // 数组条目（如某些 fact 的多件套）也摊平看一眼，避免与 134/143 同款空转
            var list = Array.isArray(e) ? e : [e];
            for (var k = 0; k < list.length; k++) {
                var it = list[k];
                if (!it || typeof it.text !== 'string') continue;
                var t = plain(it.text);
                // 只认带数值的应用条目；紧跟其后的 buff-summary「👑 你就是carry：X 获得队友属性加成」无数值，天然不匹配
                var m = t.match(/carry：(.+?)\s*获得队友属性加成\s*攻\+(-?\d+(?:\.\d+)?)\s*防\+(-?\d+(?:\.\d+)?)\s*血上限\+(-?\d+(?:\.\d+)?)/);
                if (!m) continue;

                var who = String(m[1]).trim();
                var atk = parseFloat(m[2]), def = parseFloat(m[3]), hp = parseFloat(m[4]);
                checked++;

                // 复发信号2：floor 累加的结果必为非负整数
                var vals = [atk, def, hp];
                for (var v = 0; v < vals.length; v++) {
                    if (!isFinite(vals[v]) || vals[v] < 0 || Math.floor(vals[v]) !== vals[v]) {
                        return { fail: true, msg: '复发：carry加成非整数：第' + curRound + '回合 ' + who + ' 的 carry 加成为 攻+' + atk
                            + ' 防+' + def + ' 血上限+' + hp + '（公式按 floor 逐项累加，结果必须是非负整数）' };
                    }
                }
                // 复发信号4：门控失效 —— 小昭姊妹不该拿到 carry（core/04 明确 isXiaoZhaoSister/isXiaoZhaoBrother 排除）
                if (who.indexOf('小昭') !== -1) {
                    return { fail: true, msg: '复发：carry门控失效：第' + curRound + '回合 ' + who + ' 拿到了 carry 加成（小昭·姊/弟被门控排除，不该受益）' };
                }
                // 复发信号1：同一回合同一单位出现 ≥2 条应用声明（每单位每回合应至多 1 条）
                //   ⚠ 第 36 轮修正（关键）：**多个单位可能同名** —— 召唤物「雄狮」在 seed=18 stage=3 场上
                //   同时有 **3 只**（modules/27 每回合可 spawnUnit 再召唤，幼狮成长后都叫雄狮，实测 r12 即 ×3）。
                //   战报只带显示名、**不带 uid**，故同名时无法把两条声明归因到同一只：
                //   3 只雄狮里 2 只各拿一次 carry 是**完全正常**的，却被本判据判成"同一单位被应用两次" ——
                //   第 34/35 轮那条**唯一开放红就是这么来的（假阳性）**。
                //   → 同名一律**跳过**本判据（宁漏勿误）；只有该名在场唯一时才判重复。
                //   另：第 34 轮"实测实际属性增量为 0、故属性翻倍不成立"的结论，同样源于同名 artifact
                //   （逐步真值对照器按名字匹配，取到了不同的雄狮个体），**已作废**，勿再引用。
                //   ★ 第 185 轮（第 36 轮判据的补强，仍是判据误报修正）：CARRY_APPLY 现在带 unitUid
                //   （core/204:113 + render/412:32 透传），优先**按 uid 归因**：
                //   关卡3 第7回合「雄鹰」同回合 2 条声明即属此列——同名单位可以同时存在（两侧阵营各 1 只雄鹰；
                //   死掉那只在终局结算快照里可能已不计入 ⇒ 旧「终局快照同名数==1」判成"在场唯一"而误报）。
                //   引擎 applyCarryBonus 是 per-unit 单遍、每单位每回合至多 1 条：uid 相同才算真·重复。
                //   无 uid 的旧战报退回原「同名一律跳过、唯一才判重」口径（宁漏勿误）。
                var uid = (it.unitUid != null) ? String(it.unitUid) : null;
                var nameCount = 0;
                var namePool = poolOf(who, afterA, afterE);
                for (var np = 0; np < namePool.length; np++) {
                    if (namePool[np] && namePool[np].name === who) nameCount++;
                }
                if (uid != null) {
                    if (seenThisRound['u:' + uid]) {
                        return { fail: true, msg: '复发：carry重复应用(uid 路径)：第' + curRound + '回合 ' + who + ' 同回合出现 2 条 carry 应用声明（uid=' + uid + ' 同回合被应用两次；重复执行本身是缺陷）' };
                    }
                    seenThisRound['u:' + uid] = true;
                } else {
                    if (nameCount > 1) {
                        ambiguousNames++; // 同名，无法归因到个体，跳过
                    } else if (seenThisRound[who]) {
                        return { fail: true, msg: '复发：carry重复应用(同名唯一路径)：第' + curRound + '回合 ' + who + ' 同回合出现 2 条 carry 应用声明（该名在场唯一，判为同一单位被重复应用；重复执行本身是缺陷）' };
                    }
                    seenThisRound[who] = true;
                }

                var pool = poolOf(who, afterA, afterE);
                // 队友池 = 同池单位（终局快照；只用于"量级"定性，不做精确重算）。
                // 第 82 轮修（seed=9 stage=7 R9 实证假阳性）：**同名时不能按名字剔"自己"**——
                //   引擎 calcCarryBonus 只按 uid 剔 beneficiary 自己（core/14 `u.uid !== unit.uid`），
                //   其余同名个体（召唤雄狮实测终局 3 只 u76/u211/u276）照常计入队友池；旧口径把
                //   全部同名剔出 mates ⇒ 池子算小 ⇒ 上界算小 ⇒ 真值 防+6 被判超界（cap 5.52）。
                //   修正：名字唯一时才剔自己；同名（无法按显示名定位 self）时 mates 取整池
                //   （含同名个体、含 beneficiary 自己）——对上界判据只会更松（估计×2 余量下
                //   恒 actual ≤ cap/2），对信号3 的 min 取整池也只会更保守；宁漏勿误。
                //   信号1（同回合重复声明）同名仍整体跳过，不变。
                var mates = [];
                for (var p = 0; p < pool.length; p++) {
                    var u = pool[p];
                    if (!u) continue;
                    if (nameCount <= 1 && u.name === who) continue;
                    mates.push(u); // 2026-10-12 起拒马也计入队友池（core/14 已去掉 !u.isHorse）——与引擎同源
                }

                // 复发信号3：静默归零 —— 最弱队友按比例 floor 后 ≥1，合计就不该是 0
                if (mates.length > 0) {
                    var minAtk = null, minDef = null, minHp = null;
                    for (var q = 0; q < mates.length; q++) {
                        var a = statOf(mates[q], 'atk'), d = statOf(mates[q], 'def'), h = statOf(mates[q], 'maxHp');
                        if (a != null && (minAtk == null || a < minAtk)) minAtk = a;
                        if (d != null && (minDef == null || d < minDef)) minDef = d;
                        if (h != null && (minHp == null || h < minHp)) minHp = h;
                    }
                    var zeroBits = [];
                    if (minAtk != null && Math.floor(minAtk * cfg.atkBonus) >= 1 && atk === 0) zeroBits.push('攻');
                    if (minDef != null && Math.floor(minDef * cfg.defBonus) >= 1 && def === 0) zeroBits.push('防');
                    if (minHp != null && Math.floor(minHp * cfg.hpBonus) >= 1 && hp === 0) zeroBits.push('血上限');
                    if (zeroBits.length > 0) {
                        return { fail: true, msg: '复发：carry加成静默归零：第' + curRound + '回合 ' + who + ' 的 carry 加成 ' + zeroBits.join('/')
                            + ' 为 0，但最弱队友按配置比例（攻' + cfg.atkBonus + ' 防' + cfg.defBonus + ' 血' + cfg.hpBonus
                            + '）至少应 +1（加成未接上，或血上限分支的 _baseMaxHp 读不到导致静默归零）' };
                    }
                }

                // 复发信号5（atk/def 量级上界）—— **已退役（2026-10-30 第 144 轮终定）**：
                //   与 hp 项（第 135 轮退役）同一病灶：上界依赖「终局快照 Σ 队友 stat」，而快照无法复现
                //   「carry 应用当回合」的队友真值——召唤物（幼狮/狮群，高 atk）在快照时段可能已消失，
                //   临时 atk 增益（ttl/团队 Buff）在应用回合生效、到终局已衰减/换人 ⇒ Σ 被系统性算小 ⇒ 误报。
                //   本轮实证：雄鹰 stage4/6/7 三连报（攻+25 cap≤22、攻+17 cap≤12、攻+25 cap≤25），
                //   溢出仅 1.1~1.4×（远低于「重复应用」应有的 ≥2×），且主代码 calcCarryBonus_Normal/_Sister
                //   （core/14 L75-99）为**单遍 forEach、按 uid 剔自己、各队友只累加一次**，无累加/翻倍；
                //   同一 getStat 真值源；故三连报全为快照噪声，非主代码缺陷。
                //   数值后果改由权威账本契约裁定：tests/stat-decl-vs-actual-check.mjs 的 CARRY_APPLY
                //   （严格比对「声明 atk/def/maxHp delta vs 单位实际属性 delta」，267 条偏差 0 才算绿），
                //   精确到每次应用，远胜快照量级启发式。信号 1/2/3/4 仍保留管结构层（重复声明/非整数/静默归零/门控）。
                //   刻意不做：不再用快照 Σ 造「量级上界」——它会把合法值当膨胀误杀，是伪判据（与 hp 同理）。
            }
        }
        if (checked === 0) return 'skip'; // 本场没选到「你就是carry」团队 Buff
        return { fail: false };
    }
};
