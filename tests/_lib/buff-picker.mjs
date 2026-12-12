#!/usr/bin/env node
// tests/_lib/buff-picker.mjs | V1.2.0 | 2026-12-08
// V1.2.0 | 2026-12-08 过滤逻辑删平行副本，改转口 modules/329 filterAvailableBuffs（唯一真源）。
//   旧副本只有「已持有 / carry / 职业 / heroRequirement」四道，缺 poolHidden、
//   heroRequirementAll、excludeRequirement、requires、四个人数阈值 ⇒ 体检候选池与游戏内不一致。
//   保留真源没有的 hasCarryTarget（防给无妹阵容选 carry）；enemyTeam 传入存活敌方以对齐
//   mindControl 门槛。此改动会改变 14 个 harness 的候选池（结论更接近真游戏，基线需按需重录）。
// V1.1.1 | 2026-11-08 ① 小昭·姊在场时，热血奋战/乘风突袭/众志成城 的 remaining 补上
//   sister.extraDuration（对齐 modules/329 createBuffObject 的姊强化分支）。此前回放时长恒 4，
//   227 的「初值 = base 或 base+1」永远只命中 base，姊强化时长分支从未被真跑过。
//   其余 buff（含 permanent/流星）时长一律不动，避免顺手挪动整批战报轨迹。
//  ② 新增可选第 8 参 forcePick：定向场次强制明教侧选中某个 key（仅当它在候选池里），
//   用于给三个姊强化 buff 补定向样本；默认 null 时行为与旧版逐字一致。
// V1.0.0 | 2026-10-25 第 123 轮（日间线）
//
// 回放器「团队海克斯 Buff 轮转挑选」逻辑的**唯一来源**（single source of truth）。
//
// 为什么抽它：本函数在 tests/ 下曾有 **8 份拷贝**（rules-replay / structural-dead-branch-scan /
//   xinhun-death-targeted-case / 140-baseline / fact-dead-field-scan / fuzz-invariants /
//   stat-decl-vs-actual-check / translate-golden），且已实证分化三档：
//     · 权威版（rules-replay V6.7.2）：HOLY_FLAME cols/rows 块 + 妹永久海克斯继承 + carry 门
//     · 中间版（140-baseline / stat-decl / translate-golden）：有 cols/rows、无永久继承
//     · 陈旧版（xinhun / 死字段扫描 / fuzz）：两样都没有
//   xinhun 那份的注释还写着「复刻自 rules-replay L113-143」——拷贝时点之后权威版加了
//   cols/rows（V6.1.12）与永久继承（V6.7.2），拷贝没跟 ⇒ 同一函数在不同 harness 里
//   挑出不同的 Buff、建出不同的副本，而**各处都跑绿**，属于第 122 轮通规
//   （静默位移白名单收口为唯一来源）的同款埋雷。按第 133 轮 _lib/rule-branch-extract.mjs
//   的先例收口为唯一来源。
//
// 行为口径（与 rules-replay V6.7.2 逐字一致，纯搬迁，零行为变化）：
//   · seed/round 确定性轮转，不消耗战斗 RNG ⇒ 可复现（否则改随机序列破坏回放确定性）
//   · 每回合 remaining-1 淘汰过期；每 3 回合（round%3===0）为双方各补选一个
//   · 过滤：已有 key / carry 需有 carry 目标（hasCarryTarget）/ BUFF_ROLE_REQUIREMENTS 职业门槛
//   · HOLY_FLAME（圣火令）需 cols/rows；核心引擎只给明教重算，敌方快照得自带
//   · 妹永久海克斯继承（V6.7.2，2026-10-24 第 122 轮）：明教侧新 Buff 给存活妹塞一份
//     remaining=Infinity 永久副本（带查重）——对齐 player/512-battle-flow.js L49-57 真路径。
//     团队 Buff 4 回合过期后妹仍持有 ⇒ isXiaoZhaoPermanentActive 各分支可达
//     （此前回放不建模 ⇒ 妹永久分支全不可达，isBrother=true 零发射实锤）
//
// 注意：tools/8023-param-lab-core.js 另有一份**有意不合并**的变体（参数实验室自有口径：
//   无 carry 门、自带永久处理）——tools/ 是独立域，不随本模块；若两域口径需对齐再单开轮次。

import { CONFIG, getSisterHexEnhance } from '../../core/201-config-5v5-test.js';
import { CAMP_TYPES, BUFF_TYPES } from '../../infra/106-battle-enums.js';
import { hasCarryTarget, filterAvailableBuffs } from '../../modules/329-buff-tools.js';

// 002-hex-enhance.json 里带 sister.extraDuration 的三个 buff（其余 key 不受姊影响）
const SISTER_BONUS_KEYS = [BUFF_TYPES.HOT_BLOOD, BUFF_TYPES.WIND_ASSAULT, BUFF_TYPES.UNITY];

export function tickAndPickBuffs(activeBuffs, ally, enemy, round, seed, pickNew, withEnemy = true, forcePick = null) {
    var next = (activeBuffs || []).map(function (b) { return { ...b, remaining: b.remaining - 1 }; })
        .filter(function (b) { return b.remaining > 0; });
    if (!pickNew) return next;
    var turn = Math.floor(round / 3); // 第几次补选（round=1 预注入时为 0，其后 3/6/9… 递增）
    // withEnemy=false 只给明教补选（单海克斯对照口径，实测差异用；默认 true = 双档，与真游戏 enemyAutoHex 对齐）
    var sides = withEnemy
        ? [{ camp: CAMP_TYPES.ALLY, team: ally, off: 0 }, { camp: CAMP_TYPES.ENEMY, team: enemy, off: 1 }]
        : [{ camp: CAMP_TYPES.ALLY, team: ally, off: 0 }];
    for (var i = 0; i < sides.length; i++) {
        var s = sides[i];
        var mine = next.filter(function (b) { return (b.target || CAMP_TYPES.ALLY) === s.camp; });
        var existing = mine.map(function (b) { return b.key; });
        var alive = (s.team || []).filter(function (u) { return u && u.alive; });
        // V1.2.0（2026-12-08）：过滤改为转口 modules/329 filterAvailableBuffs（唯一真源）。
        //   旧版此处有一份平行副本，只实现「已持有 / carry / 职业 / heroRequirement」四道，
        //   缺 poolHidden、heroRequirementAll、excludeRequirement、requires、四个人数阈值 ⇒
        //   体检候选池与游戏内候选池不是同一个东西。实测差异 16 处（见 16 海克斯门槛规则.md）。
        //   保留一道真源没有的门：carry 必须有载体（hasCarryTarget），否则回放会给空阵容选 carry。
        var avail = filterAvailableBuffs(
            mine,
            s.team,
            { usedKeys: existing, enemyTeam: (enemy || []).filter(function (u) { return u && u.alive; }) }
        ).filter(function (k) {
            return k !== BUFF_TYPES.CARRY || hasCarryTarget(s.team);
        }).sort();
        if (!avail.length) continue;
        // 定向场次：只对明教侧强制；目标 key 不在候选池（已有/职业门槛/已被选过）时退回轮转，不造假样本
        var pick = (forcePick && s.camp === CAMP_TYPES.ALLY && avail.indexOf(forcePick) !== -1)
            ? forcePick
            : avail[(seed + turn + s.off) % avail.length];
        var def = CONFIG.BUFFS[pick] || {};
        // V1.1.1：只补「姊在场 → 这三键 +extraDuration」；其余时长保持旧口径，
        //   避免顺手改掉 permanent/流星时长把整批战报轨迹一起挪动（本轮目标只补零样本分支）。
        var sisterAlive = (s.team || []).some(function (u) { return u && u.alive && u.isXiaoZhaoSister; });
        var duration = def.duration || CONFIG.BUFF_DURATION || 4;
        if (sisterAlive && SISTER_BONUS_KEYS.indexOf(pick) !== -1) {
            var enhKey = pick === BUFF_TYPES.HOT_BLOOD ? 'hotBlood'
                : (pick === BUFF_TYPES.WIND_ASSAULT ? 'windAssault' : 'unity');
            var sisterEnh = getSisterHexEnhance(enhKey);
            if (!sisterEnh || sisterEnh.extraDuration == null) {
                throw new Error(`002-hex-enhance.json 缺 sister.${enhKey}.extraDuration`);
            }
            duration += sisterEnh.extraDuration;
        }
        var nb = { key: pick, target: s.camp, remaining: duration, name: def.name || pick };
        if (def.permanent) nb.permanent = true;
        if (pick === BUFF_TYPES.HOLY_FLAME) {
            // 圣火令需要 cols/rows；核心引擎只给明教重算，敌方快照得自带，否则面板取不到值
            // ★ 修正：真游戏里敌方 buff 由 modules/329 创建（单列+2 行已去重排序）、必要时再过
            //   modules/317 变换器（排序去重），口径恒为「列/行均去重 + 升序」。此前本夹具的
            //   兜底分支漏了排序（c1===c2 时出 [3,1]）和去重（rows 两值相等时出 [2,2]），
            //   造成规则 149「圣火令行列选取」24/150 假红（夹具与真引擎口径脱钩，非主代码缺陷）。
            var c1 = ((seed + round + s.off) % 3) + 1, c2 = ((seed + round * 3 + s.off) % 3) + 1;
            nb.cols = (c1 === c2 ? [c1, (c1 % 3) + 1] : [c1, c2]).sort(function (a, b) { return a - b; });
            var r1 = ((seed * 2 + round + s.off) % 3) + 1, r2 = ((seed * 3 + round + s.off) % 3) + 1;
            nb.rows = (r1 === r2 ? [r1, (r1 % 3) + 1] : [r1, r2]).sort(function (a, b) { return a - b; });
        }
        next.push(nb);
        // V6.7.2 永久继承（2026-10-24 第 122 轮，口径见文件头）：明教侧新 Buff 给存活妹塞永久副本。
        //   仅明教侧（真路径 player/49 L49 同理；六大派侧选 Buff 不继承）。
        if (s.camp === CAMP_TYPES.ALLY) {
            var xzBrother = alive.find(function (u) { return u.isXiaoZhaoBrother; });
            if (xzBrother) {
                if (!xzBrother.state._permanentBuffs) Object.assign(xzBrother.state, { _permanentBuffs: [] });
                if (!xzBrother.state._permanentBuffs.some(function (b) { return b.key === nb.key; })) {
                    xzBrother.state._permanentBuffs.push({ ...nb, remaining: Infinity });
                }
            }
        }
    }
    return next;
}
