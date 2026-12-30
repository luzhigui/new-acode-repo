// modules/330-battle-init.js — 双方阵容生成编排（明教 364 / 六大派 363 / 收尾 359）
// 预估字节数：约 4 KB
// V7.20.2 | 2026-12-30 开战时经 fx:ultPreloadPrio 信号传参战名单，奥义片源按参战优先排队（#490）
// V7.20.1 | 2026-12-24 明教建队模块编号 362→364，同步 import 与注释（消除与 362-voice-lines.js 同号）
export const VER = 'modules/330-battle-init.js V7.20.2';

// ── RNG 抽签契约版本（initBattleTeams 内随机数消耗的「次数 + 顺序」指纹）──
// 为什么必须有：V7.6.7 把明教骰子 3→7、六大派骰子 2→6 时没有任何版本标记，
//   冻结种子回放、历史基线、双端联机分布全部失配却无从识别「是哪一版抽出来的」。
// 改动触发条件（任一发生就必须改这里，并同步重录 tests/rng-draw-baseline.json）：
//   ① 增删任何一颗骰子；② 调换抽签顺序；③ 改变 pick / nextInt 的调用次数。
// 当前 rng-contract-v1 的固定前缀（无条件消耗）：
//   明教 7 掷 boss / m107 / m107Second / m104-1 / m104-2 / m100-1 / m100-2
//         + 6 pick strongA / strongB / weakA / weakB / m100A / m100B；
//   六大派 3 掷 m107 / m104 / m100 + 3 pick m107 / m104 / m100；
//   阵容变体 1 pick（仅当该关有 squadVariants）；
//   之后是随分支/人数变化的补齐抽签（候选池洗牌、普通兵填充、站位洗牌、何太冲职业摇）——同属契约。
//   v2：第6关「三渡正三角」变体额外消耗 2 次洗位骰（仅该变体分支，Bubble 排序 3 位 = 2 次）。
//   v3：机制弟子槽新增 1 次四选一骰（无条件消耗；forceDisciple 只改应用，不改消耗）。
//   v5：第三关武当五侠变体按「位置定职业、人每局洗牌」组队：该变体多 3 次洗人骰（4 人洗牌）。
import { RNG_CONTRACT_VERSION } from '../infra/107-fact-contract.js';
import { eventBus } from '../infra/101-event-bus.js';
import { FX_SIGNALS } from '../infra/105-fx-signals.js';
export { RNG_CONTRACT_VERSION };
import { assertTauntPools } from '../core/203-battle-utils.js';
import { buildMingTeam } from './364-ming-team-builder.js';
import { buildSixSectsTeam, getSixSectsWeakElitePools } from './363-six-sects-team-builder.js';
import { finalizeBattleTeams } from './359-battle-init-finalize.js';
export { getSixSectsWeakElitePools };

// 战斗-初始化：生成明教+六大派阵容（纯逻辑，无 DOM）
export function initBattleTeams(currentStage, _rng) {
    assertTauntPools();   // 新职业台词池自检：缺池当场报错，别等打起来才抛「台词池缺失」
    // 明教段（364）：概率分层 / 精英与普通兵抽取 / 站位
    const ming = buildMingTeam(_rng);
    let allyTeam = ming.allyTeam;
    const { weakAllyForced, forceWeakElite, mingWeakPool, pushWeakElite, forceMingUnit, pushForcedMingUnit } = ming;

    // 六大派段（363）：关卡阵容变体 / 额外混入 / 三渡 / 站位
    const six = buildSixSectsTeam({ _rng, currentStage, forceWeakElite });
    let enemyTeam = six.enemyTeam;
    const encounterVariant = six.encounterVariant;

    // 收尾（359）：存档还原 / dev 强制补挂 / fixedStats / 两仪与六大派站位校正（RNG 顺序不变）
    const _finalized = finalizeBattleTeams({
        allyTeam, enemyTeam, currentStage, _rng,
        weakAllyForced, forceWeakElite, mingWeakPool,
        pushWeakElite, forceMingUnit, pushForcedMingUnit
    });
    allyTeam = _finalized.allyTeam;
    enemyTeam = _finalized.enemyTeam;

    // V1.2.0 | 2026-12-30 奥义片源预载优先级（老板点破：开打到出奥义有几分钟缓冲窗口，够下完
    //   一个 1.5MB——把参战名单传给 fx，串行队列参战片源先下，其余片源排尾部慢慢补）
    try {
        eventBus.emit(FX_SIGNALS.ULT_PRELOAD_PRIO, {
            names: [...allyTeam, ...enemyTeam].map(u => u && u.name).filter(Boolean)
        });
    } catch (e) { /* 预载优先级失败不影响开战 */ }

    return { allyTeam, enemyTeam, encounterVariant, rngContractVersion: RNG_CONTRACT_VERSION };
}
