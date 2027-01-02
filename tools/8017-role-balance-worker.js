// V1.32.0 | 2027-01-02 energyAB 加「四臂对照」可选开关 fourArm（只动 tools 评测层，不改战斗逻辑/数值）：
//   原两臂把「能量」同时开/关给双方，分不清收益是己方吃到的还是对面吃到的。fourArm 同种子多跑两臂：
//   开对关（我方有能量、敌方无）/ 关对开（我方无、敌方有），配套已有 开对开(on) / 关对关(off) 共四臂。
//   侧别屏蔽走 worker 内 Unit.clone 包装：被封侧 state._energy 读数恒 0、写入吞掉（RNG 摇号照常发生，配对不乱）；
//   产出 aoWins/oaWins/fourRuns + 翻盘 aoFw/aoFl、oaFw/oaFl（都相对 关对关）。不传 fourArm 行为/耗时不变。
// V1.31.0 | 2027-01-02 同步 modules/373 V2.11.0「击杀回能」：withEnergyGain(false) 关能量臂同时把 killGain 置 0（跑完还原），
//   避免关能量臂仍按击杀回能入队飘字；worker 口径未变，spawn URL ?v= 三处一起抬到 V1_31_0。
// V1.30.0 | 2026-12-30 校旧尺③：新增 kind:'roleMix'「实战四职业人数配比曲线」——明教 6 人阵里目标职业人数
//   allyCount=1..6（其余坑位按 防战→战士→飞行→远程 顺序循环补齐），打固定白板标准阵（防1 战2 飞1 远2），
//   与 balance 同建队/同海克斯/同种子口径，直接回答「某职业堆到几个人开始赚/开始亏」。
// V1.29.0 | 2026-12-30 校旧尺②：energyAB 加「能量三臂对照」可选开关 armGeneric——同种子多跑一臂
//   「强制通用奥义」（临时摘掉专属奥义触发器 core/247，只留 5 条职业通用奥义，跑完原样装回），
//   产出 genWins / genRuns / ownWinOnly（专属赢通用输）/ genWinOnly（专属输通用赢），
//   用来分辨「能量收益」里多少来自专属奥义、多少来自通用奥义。不传 armGeneric 行为/耗时不变。
// V1.28.0 | 2026-12-30 校旧尺①（只动 tools 评测层，不改战斗逻辑/数值）：
//   a) 新增 mixSeed(base,salt) 工具层种子混合（裸 xorshift32 相邻种子首抽强相关，独立随机流一律走它）；
//   b) balance 职业平衡：明教/六派各自独立建队随机流（mixSeed(seed,'ally'/'enemy')），第6人换职业不再牵动整队；
//   c) templateAB：无固定职业候选的随机职业改独立 rng（原共用建队 rng，多抽一次把双方面板整体错位），
//      无固定职业候选取位固定末位（与 8042 compose 对称），战斗 rng 用 mixSeed(seed,'battle')；
//   d) unitAB：每场按替身坑来源分类计数（inPlace 原位 / plainClean 白板坑 / skillVictim 带技能坑 / anyFallback 全具名兜底），
//      8041/8019 主 Δ 只算干净局（inPlace+plainClean），脏局不混进主 Δ；
//   e) withEnergyGain(false)：不再把 hitMin/hitMax 置 0（那会跳过 RNG 摇号让两臂随机流从第一击就错位），
//      改 hitMin=hitMax=1 保持一次 nextInt 消耗 + max=1e9 堵住 grantEnergy 旁路。
//   ⚠️ 本版改了 worker 输出口径，三处 spawn URL ?v= 已同步抬到 V1_28_0（V1.29.0 继续抬到 V1_29_0）。
// V1.24.5 | 2026-12-02 弱精英评测改「评测期整形」零丢弃：该侧固定留一个同档同职无技能普通兵替身位，
//   候选自然在场原位重建；替身 M 跟随候选（M104/100/97），两臂同种子同规则。有效场次从 ~20% 提到 100%。
// V1.24.3 | 2026-11-24 三渡分桶拆成「三渡·正三角 / 三渡·倒三角」（含魔化谢逊=倒三角）；新增 kind:'variant'（明教自然满编 vs 各变体整场胜率，818 variant 模式）
// V1.24.4 | 2026-11-28 替换测试排除三渡：unitAB / weakContrib 遇到任一方含渡厄/渡劫/渡难直接整场丢弃。
//   起因：空闻/班淑娴第6关 Δ 出现 +20~26pp 假信号——替掉的是三渡阵型的坑位，测的是拆阵不是单位强度。
// V1.24.3 | 2026-11-26 修 851 姊妹同数据：templateAB 分支漏解构/漏透传 forceXiaoZhao，
//   姊妹都按默认小昭建队 → 形态技全废、两行强度分完全一致且垫底（老板发现）。
// V1.24.2 | 2026-11-22 第6关常规阵分桶改名「成昆」（原「标准」）：812 表里两行写清「第6关 成昆 / 第6关 三渡」；
//   variantBucket 增加 stage 参数，仅 stage===6 且无三渡时归「成昆」，其余关仍落「标准」。
// V1.24.1 | 2026-11-21 变体分桶扩到第6关：新增「三渡」桶（渡厄/渡劫/渡难），第6关可拆「三渡 / 标准」两行；
//   分桶逻辑抽成 variantBucket()/makeVariantBuckets()，7 处 job 统一共用。
// V1.24.0 | 2026-11-14 新增 kind:'stageAB'（850 关卡精英评分）：固定明教骨架 vs 关卡原生防守，
//   明教精英换进明教骨架同职业位、六大派精英换进该关防守同职业杂兵位；双方阵容只建一次（固定种子），
//   同一候选永远同一批队友，不同候选之间只差换进去的那个人。只产出明教胜率（wins/draws/runs）。
// ⚠️ 本文件改版后必须同步手抬三处 spawn URL 的 ?v=（817:6 / 809:258 / 831:84），与最新 VER 一致——
//   2026-11-19 教训：裸 URL 命中手机缓存的旧 816 → 其 import 的 201（旧 hash，已加载数据）与
//   新 330 import 的 201（新 hash，未加载）在 worker 里成双实例，job 链路读空
//   → 「gameData 未加载：角色池为 characters 推导，不能为空」。
// V1.23.6 | 2026-11-13 专属海克斯（content buff.heroRequirement：寒离飒强化 / 韦一笑强化1）只在
//   「海克斯平衡仪表盘」（runHexStageJob 内联 picker）排除——那张表横向比通用强度，专属绑定角色读不出结论。
//   精英战力评测 / 职业平衡 / unitAB 一律照常抽：那几张表测真实对局战力，专属本来就该生效。
//   （首版误把过滤加在共享 pickHexBuff 上，把精英评测也滤掉了，同日二次修正。）
// V1.23.5 | 2026-11-11 上一条「严格同职业」会把样本筛成 0（素问 role 为空、唐文亮是标枪、
//   普通弟子职业是建队时随机四选一），改为三级降级：同职业 → 同站位类（前排/后排）→ 不限职业，
//   并把「无职业数据的候选」改成沿用被换者职业（纯单位互换）。
// V1.23.4 | 2026-11-11 unitAB 改「同职业替换」：原来取站位最靠前的非具名成员，不分职业，
//   等于把「职业变化」和「单位强度」混在一起测（治疗换坦克会让敌方变弱 → Δ 反而变绿，读不出强度）。
//   现在只在同职业的普通成员里挑替身，该侧没有同职业替身就整场丢弃（不混职业凑数）。
// V1.23.3 | 2026-11-11 同款改名坑清剩余查表点：applyForcedWeakAlly / runUnitABJob 里 MING_M[elite]
//   characters[elite] 改为「先运行时名、查不到退回「·」前主名」双查（当前调用方传主名，不踩坑；防将来传形态名）。
// V1.23.2 | 2026-11-11 unitAB 替身判定修 bug：小昭建队时被改名为「小昭·姊/妹」，原 isNamed 用改名串查 characters
//   查不到 → 被当成「非具名普通成员」换掉（M107 精英换 M104），实测 30% 的配对场 Δ 被系统性拉低约 15 点。
//   现按形态标记 + 「·」前主名判定具名，小昭不再进替身池。
// V1.23.0/1 | 2026-11-11 新增 kind:'unitAB'（839 弱精英测评 V3：同种子直接 A/B，替换 weakElite 配对臂）；
//   V1.23.1 无头复验后修语义：候选自然已在该侧登场的场次两臂同弃，Δ 纯测「普通 M100 → 候选」替换增益，
//   消除常客单位（杨逍自然登场率 41%）「再带一个」重复效应造成的假负值。
// V1.22.1 | 2026-11-10 ablation 分桶收窄：仅第3关拆双桶（第4关也带宋青书旗标，拆了 831 页面侧没格子直接崩）
// V1.27.0 | 2026-12-29 energyAB 奥义单次直接伤害/回血归因：unitStats 新增 ultDmgSum/ultHealSum（每次大招实际打掉/回的血，
//   已按当前血/maxHp 截断不算溢出；远程追击额外一刀并入追击伤害）。只在开能量臂跑批期间临时包装 clone/emit，跑完 finally 恢复，
//   不改战斗数值与 RNG 流；worker URL ?v= 同步抬 V1_27_0。
// V1.26.0 | 2026-12-28 energyAB 能量对照增强（8046 / 8019 energy 共用）：
//   ① 新增奥义归因 unitStats：按 阵营|名字 聚合开能量臂释放次数、放出人次、首次释放回合、奥义名分布，
//      及同种子配对下的场均伤害差（dmgOn-dmgOff）与场均治疗差（healOn-healOff）；纯 onStep 只读战报，不改结算。
//   ② 新增可选 weakUnit（明教侧强制带该 M 值候选单位，自然已在场则原样保留）与 career（四职业第6人模板对局，
//      无海克斯，敌方第6人按防战/战士/飞行/远程轮转且开/关两臂同序列）。worker URL ?v= 同步抬 V1_26_0。
// V1.25.0 | 2026-12-26 新增 kind:'energyAB'（8046 能量对照评测）：同种子同配置跑两臂（开能量 / 关能量），
//   按场配对统计开/关胜率、翻盘场数；关能量仅临时把 config.energyUlt 的 attackGain/hitMin/hitMax 置 0，跑完还原
// V1.24.10 | 2026-12-04 ablation 支持 gates 技能级消融：job.gates → globalThis.SKILL_ABLATION（infra/102 isSkillAblated 读取），跑完清空
// V1.24.9 | 2026-12-03 ablation 支持 patches 参数臂（831 参数消融）：apply→跑→restore；restore 自管快照（822 的 _pristine 在 816 未初始化，不能依赖）
// V1.22.0 | 2026-11-10 新增 kind:'ablation'（tools/831 消融实验室）——固定小昭·姊在场的自然队，按 globalThis.MING_ABLATION 三开关（关姐姐海克斯/关乾坤衍生/关附身）跑消融臂；开关只改「是否应用」，不改种子公式
// V1.21.0/1 | 2026-11-08 统计口径修正（体检转交）：
//   ③ V1.21.1 同款死守卫清出批处理 job：elite / soloElite / boss / noElite / weakElite / weakContrib / AB 配对
//     里残留的 `if (!res.winner) continue` 全删，平局计入场次（各桶补 draws 计数），
//     与 stats / hex / 852 生涯日志同一把尺子：胜 = winner==='明教'，平局只算分母。
//   ① 平局不再丢场：原 `if (res.winner)` 让平局场次整场不 record（死守卫），现平局也记账，
//     并以 agg.__meta 记 { battles, draws, allyWins, enemyWins } 供表头汇总；
//   ② 聚合 key 由「阵营·名字」改为「阵营·名字#uid」：终局单位本身有 uid，旧写法把 6 个蹦蹦、
//     2 只雄狮各拍成一行（实测并成 27 组），分行数据无法核对。
// V1.20.2 | 2026-11-08 hex job 每条战绩带本场 seed（108 长期榜落盘后可逐场复现核对）。
// V1.20.1 | 2026-11-08 stats job 增 unrecDmg / unrecHeal 累计：用 payload 的累计 dmgTaken/healDone 与真实
//   hp 变化对差，识出「自伤 / 附身搬血 / record=false 直改血」这类不进记账的掉血回血，供 813 跳过假红。
// V1.20.0 | 2026-11-08 统计口径修正（对账 56 场查出的 2 条）：
//   ① stats job 的 hp tracker 起点改为「开战前单位自身 hp/maxHp」，不再用首笔 HP_CHANGE 的 p.hp
//     （原写法让每个单位的第一笔扣血/回血恒为 0，733 个单位里 117 个少算）；
//   ② 变体桶与在场判定改用 initBattleTeams 的 teams.enemyTeam / allyTeam 开战快照，
//     不再读 res.enemy / res.ally 终局阵容（终局会被惑人心智换位、召唤、死亡移除干扰）。
// V1.18.0 | 2026-10-31 双海克斯（六大派也带海克斯）：新增 pickEnemyHexBuff（逐字复刻 player/512-battle-flow 的纯逻辑）；
//           11 个 job 全部接 enemyHex —— 原本带海克斯的（hex/elite 系列/balance/random/paired）由工具开关切换，
//           本来不带海克斯的 stats/baseline 另加 hexEnabled 参数（默认关，旧基线不变）。
//           敌方 buff 由 createBuffObject 带 target=ENEMY 创建，core/206-battle-runner V1.3.0 起两侧续存
//           （旧 runner 只捞 ally，敌方 buff 下一回合会被整批丢弃）。
// V1.17.0 | 2026-10-31 worker 自备 002-hex-enhance.json（loadHexEnhanceData）：
//           小昭 hexEnhance 已迁出 001，modules/317 每回合建队就读 002，缺则四种阵容 hex job 全炸。
//           改 initBattleTeams 建完后 applyForcedWeakAlly 确定性替身换名（非锚点/非弱精英/非唯一前排，取 pos 最小）
// 由 109 职业平衡 Worker 扩展为多 kind 分发：'balance' | 'elite' | 'stats' | 'baseline' | 'hex' | 'random'
// hex 任务现为 101/108 共用：支持 preferredBuffs 偏好 + 小昭·妹永久继承，并回报胜负计数
// 每个 job 在 worker 内完成 N 场战斗并回报聚合；独立模块实例，天然隔离 _eliteStates/_eventBuffer
// Worker 环境兼容 shim：
//  - 战斗链 216-skill-mechanisms 白骨爪结算读 window.GlobalStore（运行时访问），globalThis 即 window 等价物
//  - 24（内容18流程）无 localStorage，圣火令/宝箱记账为运行时访问，补内存实现（模拟战斗不需要真持久化）
//
// ⚠️ 整局循环已全部收口到 core/206-battle-runner（runBattle）。
//    本文件不再自写 while 回合循环——历史上这里有 3 份（runWholeBattle / runBalanceJob / runHexStageJob），
//    任何一处改错都不会被别人发现。新增需要"跑一局"的场景，一律调 runBattle，不要再抄循环。
if (typeof window === 'undefined') globalThis.window = globalThis;
if (typeof localStorage === 'undefined') {
    const _ls = new Map();
    globalThis.localStorage = {
        getItem: (k) => (_ls.has(k) ? _ls.get(k) : null),
        setItem: (k, v) => { _ls.set(k, String(v)); },
        removeItem: (k) => { _ls.delete(k); },
        clear: () => { _ls.clear(); }
    };
}
import { CONFIG, loadGameData, loadHexEnhanceData, getGameData } from '../core/201-config-5v5.js';
import { applyPatchOps } from './8023-param-lab-core.js';   // 参数臂补丁（823 同款：worker 兼容已证）
import { Unit, applyHeroFlags } from '../core/202-unit.js';
import { isSummonUnit } from '../core/232-unit-kind.js';
import { NATURAL_ELITES, SOLO_FORCE_KEY, WEAK_UNIT_FLAG, ELITE_UNIT_META } from './8027-tool-registry.js';
import { SeededRNG, flushBattleEvents, onBattleEvents } from '../infra/102-core-utils.js';
import { runBattle } from '../core/206-battle-runner.js';
import { setBattleRng } from '../core/214-battle-shared.js';
import { createBuffObject, buffsOfCamp, filterAvailableBuffs } from '../modules/329-buff-tools.js';
import { addPermanentBuff } from '../modules/302-elite-skills.js';
import { initBattleTeams } from '../modules/330-battle-init.js';
import '../infra/104-global-store.js';
import '../modules/301-reg-mechanics.js';   // 机制装配统一入口（25/26/27/30），V1.3.1 的 dotTick 漏装教训收口于此
import { CAMP_TYPES, ROLE_TYPES, BUFF_TYPES, UNIT_EVENT_TYPES, FACT_TYPES, SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { eventBus } from '../infra/101-event-bus.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { getTriggerSpecs, clearTriggerSpecs, registerTriggerSpec } from '../core/247-ability-context.js';

// V1.29.0 能量三臂对照：临时摘掉专属奥义触发器（core/247 kind='energyUlt'），只留 5 条职业通用奥义
//   （defender / flyer / ranged / sanDuWarrior / warrior，见 modules/373 末尾注册），跑完原样装回。
const GENERIC_ULT_KEYS = new Set(['defender', 'flyer', 'ranged', 'sanDuWarrior', 'warrior']);
function withGenericUlts(fn) {
    const specs = getTriggerSpecs('energyUlt');
    const keep = specs.filter(s => GENERIC_ULT_KEYS.has(s.key));
    if (keep.length === specs.length) return fn();
    clearTriggerSpecs('energyUlt');
    for (const s of keep) registerTriggerSpec('energyUlt', s);
    try { return fn(); }
    finally {
        clearTriggerSpecs('energyUlt');
        for (const s of specs) registerTriggerSpec('energyUlt', s);
    }
}

// 共用：清场
// 每个 job 开始与每场之间调用（与各工具主线程原逻辑一致）
function clearBattleGlobals() {
    eventBus.clearAll();
    GlobalStore.set('forceZhang', null);
    GlobalStore.set('forceWei', null);
    GlobalStore.set('forceXiaoZhao', null);
    // 2026-10-09 V1.7.1 补漏：forceXieXun / forcePang 原先没清——跑完谢逊单英雄后 forceXieXun 常驻 worker，
    // 之后任何 job 都会变成「本 job 精英 + 谢逊」双精英（elite/noElite 两个 job 根本不设 force，同样被污染）。
    // 对照 8023-param-lab-core.js 的完整清单（五项）补齐。
    GlobalStore.set('forceXieXun', null);
    GlobalStore.set('forcePang', null);
    // 2026-10-22 V1.12.2：寒离飒强精英 force（29 V7.6.1 新增）——漏清会让后续 job 全部带寒离飒
    GlobalStore.set('forceHanLiSa', null);
    // 2026-10-16 V1.9.1 补漏：forceWeakElite（弱精英锁定，modules/330-battle-init V7.5.22 新增）——漏清会跨场污染弱精英出场率
    GlobalStore.set('forceWeakElite', null);
    // 2026-10-21 V1.12.0：寒离飒强精英单挑的轮盘抑制标志，漏清会让后续 job 全部少一个随机精英
    GlobalStore.set('forceSoloWeakElite', null);
    GlobalStore.set('currentBattleState', null);
    flushBattleEvents();
    // 状态已并入 unit.state，随对局对象 GC，无需清理（18-elite-state 已废弃）
}

// 共用：跑完整战斗（薄封装，保持调用点签名不变）。
// 循环本体在 core/206-battle-runner；原实现里的 allAllies 手工同步与 buff 双递减一并删除
// （createRoundStepper 内部已自行处理，删掉后 18 场基线的 winner/rounds/factCount 逐条不变）。
function runWholeBattle(initAlly, initEnemy, seed, hexEnabled = false, opts = null) {
    const user = opts || {};
    const userOnStep = user.onStep || null;
    // V1.18.0：长尾参数走 opts.enemyHex（双海克斯＝六大派也带海克斯），默认 false 与原行为一致
    const enemyHex = !!user.enemyHex;
    // V1.16.0：捕获引擎每步的实时敌方（step.enemy），供海克斯候选过滤的惑人心智门槛（敌方存活 >2）读取；
    //   core/206-battle-runner 的 hexPicker 签名只回传明教侧，不改主代码只能走 onStep 读引用。
    let liveEnemy = null;
    const onStep = (step) => {
        if (step && Array.isArray(step.enemy)) liveEnemy = step.enemy;
        if (userOnStep) userOnStep(step);
    };
    return runBattle({
        ally: initAlly,
        enemy: initEnemy,
        seed,
        // V1.15.0：weakContrib 观测通道（onStep 只读日志，不参与结算）；旧调用 opts=null 行为不变
        ...user,
        hexPicker: hexEnabled ? ((ab, al, rng) => pickHexBuff(ab, al, rng, false, liveEnemy || initEnemy)) : null,
        // V1.18.0 双海克斯：明教选完，六大派也选一个（同一 rng 流）
        enemyHexPicker: (hexEnabled && enemyHex) ? ((ab, en, al, rng) => pickEnemyHexBuff(ab, en, al, rng)) : null,
        // 无海克斯、无观测调用时不上 onStep（保持旧路径零开销）
        onStep: (hexEnabled || userOnStep) ? onStep : undefined
    });
}

// 109 职业平衡：模板阵容 + 自动海克斯
const BASE_TEMPLATE = { 1: ROLE_TYPES.DEFENDER, 2: ROLE_TYPES.WARRIOR, 5: ROLE_TYPES.FLYER, 7: ROLE_TYPES.RANGED, 9: ROLE_TYPES.RANGED };

// 工具层种子混合：把 base 与用途盐打散成互不相关的新种子（不改主代码 SeededRNG）。
//   同种子派生「独立随机流」的地方一律用 mixSeed(base,'用途')，别再靠 +1 / 下标步长。
function mixSeed(base, salt) {
    let h = ((Number(base) >>> 0) ^ 0x9e3779b9) >>> 0;
    const s = String(salt == null ? '' : salt);
    for (let i = 0; i < s.length; i++) {
        h = Math.imul(h ^ s.charCodeAt(i), 0x85ebca6b) >>> 0;
        h = (h ^ (h >>> 13)) >>> 0;
    }
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
    h = Math.imul(h, 0x846ca68b) >>> 0;
    h = (h ^ (h >>> 16)) >>> 0;
    return h || 1;
}

function createUnit(role, camp, rng) {
    const campLabel = camp === CAMP_TYPES.ALLY ? '明教' : '六大派';
    const u = new Unit(`${campLabel}·${role}`, 100, role, camp);
    u.init(rng);
    u.applyBonus();
    return u;
}

function buildTeam(extraRole, camp, positions, rng) {
    const team = [];
    for (const [posStr, role] of Object.entries(BASE_TEMPLATE)) {
        const u = createUnit(role, camp, rng);
        u.pos = parseInt(posStr, 10);
        u._originalPos = u.pos;
        team.push(u);
    }
    const pool = positions[extraRole] || [3, 4, 6, 8];
    const extraPos = pool[rng.nextInt(0, pool.length - 1)];
    const extra = createUnit(extraRole, camp, rng);
    extra.pos = extraPos;
    extra._originalPos = extraPos;
    team.push(extra);
    return team;
}

// V1.30.0 四职业人数配比曲线：按「各职业人数」拼一支 6 人白板阵，站位沿用模板 1/2/5/7/9 + 第 6 坑取 positions。
const ROLE_MIX_ROLES = [ROLE_TYPES.DEFENDER, ROLE_TYPES.WARRIOR, ROLE_TYPES.FLYER, ROLE_TYPES.RANGED];
const ROLE_MIX_ENEMY_STD = [ROLE_TYPES.DEFENDER, ROLE_TYPES.WARRIOR, ROLE_TYPES.WARRIOR, ROLE_TYPES.FLYER, ROLE_TYPES.RANGED, ROLE_TYPES.RANGED];
function buildRoleMixTeam(roles, camp, positions, rng) {
    const pool = positions[roles[roles.length - 1]] || [3, 4, 6, 8];
    const slots = [1, 2, 5, 7, 9, pool[rng.nextInt(0, pool.length - 1)]];
    return roles.map((role, i) => {
        const u = createUnit(role, camp, rng);
        u.pos = slots[i];
        u._originalPos = slots[i];
        return u;
    });
}
function runRoleMixJob({ role, allyCount, runs, masterSeed, positions, hexEnabled, enemyHex }) {
    const k = Math.max(1, Math.min(6, Number(allyCount) || 1));
    const others = ROLE_MIX_ROLES.filter(r => r !== role);
    const allyRoles = [];
    for (let i = 0; i < k; i++) allyRoles.push(role);
    for (let i = 0; i < 6 - k; i++) allyRoles.push(others[i % others.length]);
    let wins = 0;
    for (let i = 0; i < runs; i++) {
        const seed = masterSeed + i * 7919;
        const allyTeam = buildRoleMixTeam(allyRoles, CAMP_TYPES.ALLY, positions || {}, new SeededRNG(mixSeed(seed, 'ally')));
        const enemyTeam = buildRoleMixTeam(ROLE_MIX_ENEMY_STD, CAMP_TYPES.ENEMY, positions || {}, new SeededRNG(mixSeed(seed, 'enemy')));
        const r = runBalanceJob(allyTeam, enemyTeam, seed, hexEnabled, !!enemyHex);
        flushBattleEvents();
        if (r.winner === '明教') wins++;
    }
    return { wins, runs, role, allyCount: k };
}

// 专属海克斯（content buff.heroRequirement，如「寒离飒强化」「韦一笑强化1」）只在「海克斯平衡仪表盘」
//   （runHexStageJob）里排除：那张表要横向比较各海克斯的通用强度，专属绑定特定角色在场，混进去读不出结论。
//   精英战力评测 / 职业平衡 / unitAB 一律照常抽取——那些表测的是真实对局的战力，专属海克斯本来就该生效。
const isExclusiveHex = (k) => !!(CONFIG.BUFFS[k] && CONFIG.BUFFS[k].heroRequirement);

function pickHexBuff(activeBuffs, allyTeam, rng, withFortifyRule, enemyTeam = []) {
    // 2026-10-22 V1.12.4：候选池过滤统一由 modules/329-buff-tools filterAvailableBuffs 提供（与主代码同口径）；
    //   withFortifyRule 原样透传给 opts（职业平衡 job 专用：无剩余 buff 时禁选严阵以待）。
    // V1.16.0：enemyTeam 透传（惑人心智门槛要读敌方存活数）；按 ui/711-buff-dialog 同口径先滤 alive
    // 注意：本函数服务的是「模拟真实对局」的 job（职业平衡/精英/unitAB），不做专属过滤。
    const enemyAlive = (enemyTeam || []).filter(u => u && u.alive);
    const available = filterAvailableBuffs(activeBuffs, allyTeam, { withFortifyRule: !!withFortifyRule, enemyTeam: enemyAlive });
    if (available.length === 0) return null;
    const pick = available[rng.nextInt(0, available.length - 1)];
    const duration = CONFIG.BUFFS[pick].duration || CONFIG.BUFF_DURATION || 4;
    const nb = createBuffObject(pick, duration);
    // 2026-10-21 口径统一（老板「我不信胜率那么高」案）：正式服四个入口（ui/702-main-5v5-test/706-main-battle/711-buff-dialog、player/512-battle-flow）选完海克斯
    //   都调 addPermanentBuff 给妹永久继承——此前只有 108 hex job 的内联 picker 有、本共享 picker 漏了，
    //   112 精英评测跑的是「妹无永久海克斯」的平行世界，系统性低估妹（22:28 那张表妹总评 30.1% 即此口径）。
    //   补上后与正式服同规则；无妹阵容天然 no-op（职业平衡/无精英基线不受影响）。
    const brother = allyTeam.find(u => u.alive && u.isXiaoZhaoBrother);
    if (brother) {
        const extra = pick === BUFF_TYPES.HOLY_FLAME ? { cols: nb.cols, rows: nb.rows } : {};
        addPermanentBuff(brother, pick, nb.name, extra);
    }
    return nb;
}

// V1.18.0 双海克斯：六大派自动选一个（逐字复刻 player/512-battle-flow handleEnemyAutoBuffSelection 的纯逻辑部分）。
//   过滤口径同一套 filterAvailableBuffs（人数门槛 / 职业要求 / 惑心门槛，withFortifyRule=true 同主代码）；
//   rng 必须用战斗 RNG（同 seed 同结果）。buff 由 createBuffObject 带 target=ENEMY 创建 ——
//   主游戏正是这么做的，引擎按 b.target 拆进 B._activeBuffs，只有六大派吃到。
function pickEnemyHexBuff(activeBuffs, enemySide, allySide, rng) {
    const enemyTeam = (enemySide || []).filter(u => u && u.alive);
    const allyTeam = (allySide || []).filter(u => u && u.alive);
    const activeEnemyBuffs = buffsOfCamp(activeBuffs, CAMP_TYPES.ENEMY);
    // 不过滤专属：本函数服务真实对局模拟（精英/双海克斯）；六大派侧天然没有明教精英，专属本就抽不到。
    const available = filterAvailableBuffs(activeEnemyBuffs, enemyTeam, { withFortifyRule: true, enemyTeam: allyTeam });
    if (available.length === 0) return null;
    const shuffled = [...available];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = rng.nextInt(0, i);
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const choices = shuffled.slice(0, CONFIG.BUFF_CHOICES || 3);
    const pick = choices[rng.nextInt(0, choices.length - 1)];
    return createBuffObject(pick, null, CAMP_TYPES.ENEMY, enemyTeam);
}

function runBalanceJob(buildAlly, buildEnemy, seed, hexEnabled, enemyHex = false) {
    const rng = new SeededRNG(seed);
    setBattleRng(rng);
    // 开局 buff：原实现是"第 0 回合先补一个"（hexEnabled 时）。runner 用 initialBuffs 承接，
    // 保证同 seed 同序列——开局补一个 + 每 3 回合补一个，与原来节奏一致。
    let initialBuffs = [];
    if (hexEnabled) {
        const first = pickHexBuff(initialBuffs, buildAlly, rng, true, buildEnemy);
        if (first) initialBuffs.push(first);
    }
    // 双海克斯：主游戏开局是「明教选完 → 六大派自动选一次」，这里对称给敌方也补开局 buff
    if (hexEnabled && enemyHex) {
        const firstEnemy = pickEnemyHexBuff(initialBuffs, buildEnemy, buildAlly, rng);
        if (firstEnemy) initialBuffs.push(firstEnemy);
    }
    // V1.16.0：同 runWholeBattle——捕获实时敌方，供惑人心智门槛
    let liveEnemy = null;
    const res = runBattle({
        ally: buildAlly,
        enemy: buildEnemy,
        seed,
        initialBuffs,
        hexPicker: hexEnabled ? ((ab, al, r) => pickHexBuff(ab, al, r, false, liveEnemy || buildEnemy)) : null,
        enemyHexPicker: (hexEnabled && enemyHex) ? ((ab, en, al, r) => pickEnemyHexBuff(ab, en, al, r)) : null,
        onStep: hexEnabled ? ((step) => { if (step && Array.isArray(step.enemy)) liveEnemy = step.enemy; }) : undefined,
        firstSide: CAMP_TYPES.ENEMY
    });
    return { winner: res.winner };
}

// 112 精英评测：跑普通局，按"谁在场"归因
// V1.20.0：在场/分桶一律读开战快照；下面两个小工具只负责「按快照身份取人」与「按 uid 对回终局单位取数值」，
//   避免各 job 里直接对 res.ally / res.enemy 做查找（终局阵容会被惑人心智换位、召唤、死亡移除干扰）。
// 变体分桶（V1.24.2）：第3关 胖远桥/宋青书、第6关 成昆/三渡，其余关落「标准」。
//   分桶只读开战快照；调用方按需取，避免每处重复三段判断。
const SAN_DU_NAMES = ['渡厄', '渡劫', '渡难'];
function makeVariantBuckets(newAgg) {
    return { '胖远桥': newAgg(), '宋青书': newAgg(), '成昆': newAgg(), '三渡·正三角': newAgg(), '三渡·倒三角': newAgg(), '标准': newAgg() };
}
function variantBucket(team, stage) {
    if (team.some(u => u && u.isPangYuanQiao)) return '胖远桥';
    if (team.some(u => u && u.isSongQingshu)) return '宋青书';
    // 第6关三渡两变体分开计（2026-11-24）：含魔化谢逊 = 倒三角枯禅轮回阵，否则 = 正三角炎魔阵
    if (team.some(u => u && SAN_DU_NAMES.includes(u.name))) {
        return team.some(u => u && u.name === '魔化谢逊') ? '三渡·倒三角' : '三渡·正三角';
    }
    if (stage === 6) return '成昆';   // V1.24.2：第6关非三渡 = 成昆常规阵（表里必须写清名字）
    return '标准';
}
function unitBy(list, pred) {
    for (const u of (list || [])) if (pred(u)) return u;
    return null;
}
function finalUnitOf(list, uid) {
    return unitBy(list, u => u.uid === uid);
}
// 不再 force 上场 —— force 会抑制随机抽取（330-battle-init 的 `if (eliteCount > 0 && !forceZhang && !forceWei)`），
// 导致被 force 的精英按"单精英"评、未 force 的按"多精英"评，四列不同尺子不可比。
// 现改为：每关跑 runs 局普通对局（出率/站位/海克斯全走引擎原逻辑），
// 一局结束看谁在场，就把这局的结果记给谁（同场共现是真实环境，不是污染）。
// 2026-10-08 单英雄胜率（112「⚔ 单英雄胜率」按钮）：force 单精英 + 轮盘互锁（29 V7.5.16 起
// 张/韦/谢逊/小昭四路 force 全部抑制随机轮盘）= 每局明教侧只有这一个精英。
// 口径与普通评测一致：海克斯开、种子公式同款；胜 = 明教获胜。小昭姊/妹走 forceXiaoZhao 形态值。
function runSoloEliteJob(stage, seed, runs, elite, startIndex = 0, enemyHex = false) {
    // 2026-10-22 V1.12.3：force 键映射统一由 127 的 SOLO_FORCE_KEY 提供（含寒离飒的 forceHanLiSa）
    const keyMap = SOLO_FORCE_KEY;
    const isXz = elite === '小昭·姊' || elite === '小昭·妹';
    // 变体桶（V1.6.1）：与 runEliteStageJob 同款判定——按"本局敌方是谁"整局分桶，
    // 第3关轮换阵容拆成胖远桥/宋青书两行；其余关落进「标准」桶
    const newAgg = () => ({ runs: 0, wins: 0, sumSurv: 0, sumDmg: 0, sumTaken: 0 });
    const variants = makeVariantBuckets(newAgg);
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals();   // 注意：clear 会清 force，每场都要在 clear 之后重设
        if (isXz) GlobalStore.set('forceXiaoZhao', elite === '小昭·姊' ? 'sister' : 'brother');
        else GlobalStore.set(keyMap[elite], true);
        const battleSeed = seed + (startIndex + i) * 7919;
        const teams = initBattleTeams(stage, new SeededRNG(battleSeed));
        const ally = teams.allyTeam.map(u => u.clone());
        if (!ally.length) continue;
        GlobalStore.set('battleHasZhang', ally.some(u => u.isZhang));
        const res = runWholeBattle(ally, teams.enemyTeam, battleSeed, true, enemyHex ? { enemyHex } : null);
        // V1.21.1 口径统一：平局也入样本（同 runEliteStageJob）
        // V1.20.0：变体桶读开战快照（runBattle 内部 clone，teams.enemyTeam 不被战斗改动）
        const a = variants[variantBucket(teams.enemyTeam, stage)];
        a.runs++;
        if (!res.winner) a.draws++;
        else if (res.winner === '明教') a.wins++;
        // 入样判定也用开战快照，数值仍取终局单位（按 uid 对回）
        const meInit = unitBy(teams.allyTeam, u => u.isZhang || u.isWei || u.isXiaoZhaoSister || u.isXiaoZhaoBrother || u.isXieXun || u.isHanLiSa);
        const me = meInit ? finalUnitOf(res.ally, meInit.uid) : null;
        if (me) { if (me.alive) a.sumSurv++; a.sumDmg += me.dmgDealt || 0; a.sumTaken += me.dmgTaken || 0; }
    }
    // 只回传有数据的桶，空桶不占消息体积
    const out = {};
    for (const [v, a] of Object.entries(variants)) {
        if (a.runs > 0) out[v] = a;
    }
    return { elite, variants: out };
}

// 能量对照评测（8046）：同种子同一场建队/海克斯随机流，只切 config.energyUlt 抓「开能量 vs 关能量」配对结果。
//   两臂都在同一 worker 内重建同一场（clearBattleGlobals + 同 seed initBattleTeams），不依赖跨 job 种子对齐。
function withEnergyGain(enabled, fn) {
    const eu = getGameData() && getGameData().config && getGameData().config.energyUlt;
    if (!eu) return fn();
    const prev = { attackGain: eu.attackGain, hitMin: eu.hitMin, hitMax: eu.hitMax, max: eu.max, killGain: eu.killGain };
    if (!enabled) {
        // 关能量臂不能把 hitMin/hitMax 置 0：addEnergyRoll 会在 nextInt 之前 return → 两臂随机流从第一次受击就错位。
        //   改「照常摇一次号、永远到不了满能」：hitMin=hitMax=1 每次消耗 1 次 nextInt（与 on 臂同位置同次数），
        //   max 抬到极大值 → 连 grantEnergy 旁路（成昆/魔化谢逊）也攒不满、放不出奥义。
        eu.attackGain = 0; eu.hitMin = 1; eu.hitMax = 1; eu.max = 1e9; eu.killGain = 0;
    }
    try { return fn(); }
    finally { eu.attackGain = prev.attackGain; eu.hitMin = prev.hitMin; eu.hitMax = prev.hitMax; eu.max = prev.max; eu.killGain = prev.killGain; }
}

// 能量对照四职业模式：与 809 同口径基础 5 人模板 + 第 6 人指定职业；敌方第 6 人按四职业顺序轮转
const ENERGY_CAREER_ROLES = [ROLE_TYPES.DEFENDER, ROLE_TYPES.WARRIOR, ROLE_TYPES.FLYER, ROLE_TYPES.RANGED];
const ENERGY_CAREER_POS = {
    [ROLE_TYPES.DEFENDER]: [3, 4, 6, 8], [ROLE_TYPES.WARRIOR]: [3, 4, 6, 8],
    [ROLE_TYPES.FLYER]: [3, 4, 6, 8], [ROLE_TYPES.RANGED]: [3, 4, 6, 8]
};

// 递归扫 step.log 全部 fact（含 attack-group 的 data.entries 与 phantomFact，口径同 tests/_lib/fact-collect.mjs）
function walkEnergyFacts(list, each, depth = 0) {
    if (!Array.isArray(list) || depth > 8) return;
    for (const node of list) {
        if (!node || typeof node !== 'object') continue;
        if (node.factType) each(node);
        const d = node.data;
        if (!d || typeof d !== 'object') continue;
        if (d.phantomFact) walkEnergyFacts([d.phantomFact], each, depth + 1);
        const inner = Array.isArray(d.entries) ? d.entries : (Array.isArray(node.entries) ? node.entries : null);
        if (inner) walkEnergyFacts(inner, each, depth + 1);
    }
}

// 明教侧强制带候选单位（能量 on/off 两臂同规则调用，自然已在场则原样保留——on/off 对照只比能量开关，无需剔除常客）
function forceEnergyCandidate(ally, unitName, rng) {
    if (ally.some(u => u && u.name === unitName)) return true;
    const m = CONFIG.MING_M[unitName] ?? CONFIG.MING_M[baseNameOf(unitName)];
    if (m == null) return false;
    const chars = getGameData()?.characters || {};
    const ch = chars[unitName] || chars[baseNameOf(unitName)];
    const declaredRole = ch?.role || (ch?.tags || []).find(t => CONFIG.ROLES.includes(t));
    const isAnchor = u => u.isZhang || u.isWei || u.isXiaoZhaoSister || u.isXiaoZhaoBrother || u.isXieXun || u.isHanLiSa;
    const isWeak = u => Object.values(WEAK_UNIT_FLAG).some(f => u[f]);
    const plain = ally.filter(u => !isAnchor(u) && !isWeak(u) && u.name !== unitName);
    const pool = (plain.length ? plain : ally.filter(u => u.name !== unitName)).slice();
    pool.sort((a, b) => {
        const ra = declaredRole && a.role === declaredRole ? 0 : 1;
        const rb = declaredRole && b.role === declaredRole ? 0 : 1;
        return ra - rb || a.pos - b.pos;
    });
    const victim = pool[0];
    if (!victim) return false;
    const unit = new Unit(unitName, m, declaredRole || victim.role, CAMP_TYPES.ALLY);
    unit.pos = victim.pos;
    unit.init(rng); unit.applyBonus();
    ally[ally.indexOf(victim)] = unit;
    return true;
}

function mergeUltSkills(into, src) {
    for (const [k, v] of Object.entries(src || {})) into[k] = (into[k] || 0) + v;
}

function runEnergyCompareJob({ stage, seed, runs, elite = null, weakUnit = null, career = null, startIndex = 0, enemyHex = false, armGeneric = false, fourArm = false }) {
    const isSolo = !!elite;
    const isCareer = !!career;
    const isXz = elite === '小昭·姊' || elite === '小昭·妹';
    const setup = (battleSeed, seqIndex) => {
        clearBattleGlobals();
        if (isCareer) {
            const enemyRole = ENERGY_CAREER_ROLES[seqIndex % ENERGY_CAREER_ROLES.length];
            const rng = new SeededRNG(battleSeed);
            const ally = buildTeam(career, CAMP_TYPES.ALLY, ENERGY_CAREER_POS, rng);
            const enemy = buildTeam(enemyRole, CAMP_TYPES.ENEMY, ENERGY_CAREER_POS, rng);
            return { ally, enemy, hexEnabled: false };   // 职业模板不带海克斯，与 809 默认裸机口径一致
        }
        if (isSolo) {
            if (isXz) GlobalStore.set('forceXiaoZhao', elite === '小昭·姊' ? 'sister' : 'brother');
            else GlobalStore.set(SOLO_FORCE_KEY[elite], true);
        }
        const teams = initBattleTeams(stage, new SeededRNG(battleSeed));
        const ally = teams.allyTeam.map(u => u.clone());
        if (weakUnit && !forceEnergyCandidate(ally, weakUnit, new SeededRNG(battleSeed + 7))) return null;
        GlobalStore.set('battleHasZhang', ally.some(u => u.isZhang));
        return { ally, enemy: teams.enemyTeam, hexEnabled: true };
    };
    // 单臂跑完：只读采集该单位出现的 uid 表、奥义次数/首次回合/技能名/当场直接伤害与回血
    const runArm = (teamsObj, battleSeed, energyOn, ultMode = 'normal', gateSide = null) => {
        const seenUnits = new Map();
        const ultByUid = new Map();
        const factSeen = new WeakSet();
        let curRound = 1;
        // 单次奥义当场结算窗口（仅 energyOn 臂启用，跑完恢复原型与 emit）
        const castStack = [];
        let stepFrames = [];
        const volleyDmgByUid = new Map();
        const maxEnergyOf = () => (getGameData()?.config?.energyUlt?.max) || 100;
        const wrapUnitAccessors = (u) => {
            if (!u || !u.uid || !u.state) return u;
            let hpVal = u.hp;
            Object.defineProperty(u, 'hp', {
                enumerable: true, configurable: true,
                get() { return hpVal; },
                set(v) {
                    const num = Number(v);
                    if (!Number.isFinite(num)) { hpVal = v; return; }
                    const delta = num - hpVal;
                    hpVal = num;
                    if (delta !== 0 && castStack.length) {
                        const top = castStack[castStack.length - 1];
                        if (delta < 0) top.dmg -= delta;
                        else top.heal += delta;
                    }
                }
            });
            let eVal = Number(u.state._energy) || 0;
            Object.defineProperty(u.state, '_energy', {
                enumerable: true, configurable: true,
                get() { return eVal; },
                set(v) {
                    const prevE = eVal;
                    const num = Number(v) || 0;
                    eVal = num;
                    const mx = maxEnergyOf();
                    if (num === 0 && prevE >= mx && mx > 0) {
                        const fr = { uid: u.uid, dmg: 0, heal: 0, claimed: false, failed: false };
                        castStack.push(fr);
                        stepFrames.push(fr);
                    } else if (num >= mx && prevE === 0 && castStack.length) {
                        for (let i = castStack.length - 1; i >= 0; i--) {
                            if (castStack[i].uid === u.uid) { castStack.splice(i, 1)[0].failed = true; break; }
                        }
                    }
                }
            });
            let hVal = u._energyHold;
            Object.defineProperty(u, '_energyHold', {
                enumerable: true, configurable: true,
                get() { return hVal; },
                set(v) {
                    hVal = v;
                    if (v === false && castStack.length) {
                        for (let i = castStack.length - 1; i >= 0; i--) {
                            if (castStack[i].uid === u.uid) { castStack.splice(i, 1); break; }
                        }
                    }
                }
            });
            return u;
        };
        const origClone = Unit.prototype.clone;
        const origEmit = eventBus.emit;
        if (energyOn) {
            Unit.prototype.clone = function () {
                const c = wrapUnitAccessors(origClone.call(this));
                // 四臂「侧别封能」：gateSide='enemy' → 敌方本臂无能量；'ally' → 我方无能量。
                //   被封侧 state._energy 恒 0（写入吞掉）；RNG 摇号照常走，与其它臂同位置同次数。
                if (gateSide && c && c.state) {
                    const gated = gateSide === 'enemy' ? c.camp === CAMP_TYPES.ENEMY : c.camp === CAMP_TYPES.ALLY;
                    if (gated) Object.defineProperty(c.state, '_energy', { enumerable: true, configurable: true, get() { return 0; }, set() {} });
                }
                return c;
            };
            eventBus.emit = function (sig, data) {
                if (sig === SIGNAL_TYPES.HP_LOSS_APPLIED && data && data.source && data.source.state
                    && data.source.state._linkReason === 'energyUltVolley' && data.dmg > 0) {
                    const u = data.source;
                    const uid = u.uid;
                    const byUid = ultByUid.get(uid);
                    if (byUid) byUid.volleyDmg = (byUid.volleyDmg || 0) + Number(data.dmg);
                    else volleyDmgByUid.set(uid, (volleyDmgByUid.get(uid) || 0) + Number(data.dmg));
                }
                return origEmit.call(this, sig, data);
            };
        }
        const onStep = (step) => {
            if (!step) return;
            for (const arr of [step.ally, step.enemy]) {
                if (Array.isArray(arr)) for (const u of arr) if (u && u.uid) seenUnits.set(u.uid, u);
            }
            const framesNow = stepFrames;
            stepFrames = [];
            castStack.length = 0;
            if (!energyOn || !Array.isArray(step.log)) return;
            walkEnergyFacts(step.log, (f) => {
                if (factSeen.has(f)) return;
                factSeen.add(f);
                if (f.factType !== FACT_TYPES.SKILL_ANNOUNCE || !f.data || !f.data.energyUlt) return;
                const uid = f.data.unitUid;
                if (!uid) return;
                let rec = ultByUid.get(uid);
                if (!rec) { rec = { casts: 0, firstRound: 0, skills: {}, dmgSum: 0, healSum: 0, volleyDmg: 0 }; ultByUid.set(uid, rec); }
                rec.casts++;
                if (!rec.firstRound) rec.firstRound = curRound;
                const sn = f.data.skillName || '奥义';
                rec.skills[sn] = (rec.skills[sn] || 0) + 1;
                const fr = framesNow.find(x => !x.claimed && !x.failed && x.uid === uid);
                if (fr) {
                    fr.claimed = true;
                    rec.dmgSum += fr.dmg;
                    rec.healSum += fr.heal;
                }
            });
        };
        const onRoundEnd = ({ round } = {}) => { curRound = (Number(round) || curRound) + 1; };
        let res;
        try {
            const runCore = () => withEnergyGain(energyOn, () =>
                runWholeBattle(teamsObj.ally, teamsObj.enemy, battleSeed, teamsObj.hexEnabled, { enemyHex: !!enemyHex, onStep, onRoundEnd })
            );
            res = (energyOn && ultMode === 'generic') ? withGenericUlts(runCore) : runCore();
        } finally {
            if (energyOn) {
                Unit.prototype.clone = origClone;
                eventBus.emit = origEmit;
            }
        }
        if (energyOn) {
            for (const [uid, vd] of volleyDmgByUid) {
                const rec = ultByUid.get(uid);
                if (rec) rec.dmgSum += vd;
            }
        }
        if (res) {
            for (const arr of [res.ally, res.enemy]) {
                if (Array.isArray(arr)) for (const u of arr) if (u && u.uid) seenUnits.set(u.uid, u);
            }
        }
        return { res, seenUnits, ultByUid };
    };
    const buildSlotMap = (teamsObj) => {
        const m = new Map();
        (teamsObj.ally || []).forEach((u, i) => { if (u && u.uid) m.set(u.uid, `ally:${i}`); });
        (teamsObj.enemy || []).forEach((u, i) => { if (u && u.uid) m.set(u.uid, `enemy:${i}`); });
        return m;
    };
    const agg = {
        stage, elite: elite || null, weakUnit: weakUnit || null, career: career || null, runs: 0,
        onWins: 0, offWins: 0, drawsOn: 0, drawsOff: 0,
        flipWin: 0, flipLose: 0, bothWin: 0, bothLose: 0,
        // 三臂：genWins = 强制通用奥义臂（开能量但摘掉专属奥义）；ownWinOnly/genWinOnly = 同种子下 专属臂赢/通用臂赢 的翻盘场
        armGeneric: !!armGeneric, genWins: 0, genRuns: 0, drawsGen: 0, ownWinOnly: 0, genWinOnly: 0,
        // 四臂：aoWins = 开对关（我方有、敌方无）；oaWins = 关对开（我方无、敌方有）；翻盘都相对 关对关(off)
        fourArm: !!fourArm, fourRuns: 0, aoWins: 0, oaWins: 0, aoFw: 0, aoFl: 0, oaFw: 0, oaFl: 0,
        unitStats: {}, careerExtraStats: {}
    };
    for (let i = 0; i < runs; i++) {
        const seqIndex = startIndex + i;
        const battleSeed = seed + seqIndex * 7919;
        const a1 = setup(battleSeed, seqIndex);
        if (!a1 || !a1.ally.length) continue;
        const slotOn = buildSlotMap(a1);
        const on = runArm(a1, battleSeed, true);
        const a2 = setup(battleSeed, seqIndex);
        if (!a2 || !a2.ally.length) continue;
        const slotOff = buildSlotMap(a2);
        const off = runArm(a2, battleSeed, false);
        let gen = null;
        if (armGeneric) {
            const a3 = setup(battleSeed, seqIndex);
            if (a3 && a3.ally.length) gen = runArm(a3, battleSeed, true, 'generic');
        }
        const offBySlot = new Map();
        for (const [ouid, ou] of off.seenUnits) {
            const sk = slotOff.get(ouid);
            if (sk) offBySlot.set(sk, ou);
        }
        const resOn = on.res, resOff = off.res;
        const wonOn = !!resOn && resOn.winner === '明教';
        const wonOff = !!resOff && resOff.winner === '明教';
        agg.runs++;
        if (wonOn) agg.onWins++;
        if (wonOff) agg.offWins++;
        if (resOn && resOn.winner === '平局') agg.drawsOn++;
        if (resOff && resOff.winner === '平局') agg.drawsOff++;
        if (!wonOff && wonOn) agg.flipWin++;
        else if (wonOff && !wonOn) agg.flipLose++;
        else if (wonOn && wonOff) agg.bothWin++;
        else agg.bothLose++;
        if (gen) {
            agg.genRuns++;
            const resGen = gen.res;
            const wonGen = !!resGen && resGen.winner === '明教';
            if (wonGen) agg.genWins++;
            if (resGen && resGen.winner === '平局') agg.drawsGen++;
            // 同种子、都开能量：只差「用专属奥义 vs 强制职业通用奥义」
            if (wonOn && !wonGen) agg.ownWinOnly++;
            else if (!wonOn && wonGen) agg.genWinOnly++;
        }
        if (fourArm) {
            // 开对关：我方有能量、敌方无能量（gateSide='enemy'）
            const a4 = setup(battleSeed, seqIndex);
            if (a4 && a4.ally.length) {
                const ao = runArm(a4, battleSeed, true, 'normal', 'enemy');
                if (ao && ao.res) {
                    agg.fourRuns++;
                    const wonAo = ao.res.winner === '明教';
                    if (wonAo) agg.aoWins++;
                    if (wonAo && !wonOff) agg.aoFw++;
                    else if (!wonAo && wonOff) agg.aoFl++;
                }
            }
            // 关对开：我方无能量、敌方有能量（gateSide='ally'）
            const a5 = setup(battleSeed, seqIndex);
            if (a5 && a5.ally.length) {
                const oa = runArm(a5, battleSeed, true, 'normal', 'ally');
                if (oa && oa.res) {
                    const wonOa = oa.res.winner === '明教';
                    if (wonOa) agg.oaWins++;
                    if (wonOa && !wonOff) agg.oaFw++;
                    else if (!wonOa && wonOff) agg.oaFl++;
                }
            }
        }

        // 单位级归因：key = 阵营中文名|名字；伤害/治疗差按初始坑位键配对（dmgApps），召唤物只计奥义/人次不硬配对差值
        for (const [uid, u] of on.seenUnits) {
            if (!u || !u.name) continue;
            const campLabel = u.camp === CAMP_TYPES.ALLY ? '明教' : (u.camp === CAMP_TYPES.ENEMY ? '六大派' : (u.camp || ''));
            const key = `${campLabel}|${u.name}`;
            const st = agg.unitStats[key] || (agg.unitStats[key] = {
                name: u.name, camp: campLabel, role: u.role || '',
                summon: false,
                apps: 0, casts: 0, castApps: 0, firstRoundSum: 0,
                ultDmgSum: 0, ultHealSum: 0,
                dmgApps: 0, dmgOn: 0, dmgOff: 0, healOn: 0, healOff: 0, skills: {}
            });
            if (isSummonUnit(u)) st.summon = true;
            if (!st.role && u.role) st.role = u.role;
            st.apps++;
            const uc = on.ultByUid.get(uid);
            const casts = uc ? uc.casts : 0;
            st.casts += casts;
            if (casts > 0) { st.castApps++; st.firstRoundSum += (uc.firstRound || 0); }
            if (uc) { st.ultDmgSum += Number(uc.dmgSum) || 0; st.ultHealSum += Number(uc.healSum) || 0; }
            if (uc) mergeUltSkills(st.skills, uc.skills);
            // career 模板局另记一份「只算第 6 格该职业者」的成绩单（BASE_TEMPLATE 固定占 1/2/5/7/9 坑位，其余 5 个队友不混入）
            if (isCareer && !BASE_TEMPLATE[u.pos] && u.role === career) {
                const cm = String(career);
                const ce = agg.careerExtraStats[cm] || (agg.careerExtraStats[cm] = {
                    role: cm, apps: 0, casts: 0, castApps: 0, firstRoundSum: 0, ultDmgSum: 0, ultHealSum: 0, skills: {}
                });
                ce.apps++;
                ce.casts += casts;
                if (casts > 0) { ce.castApps++; ce.firstRoundSum += (uc.firstRound || 0); }
                if (uc) { ce.ultDmgSum += Number(uc.dmgSum) || 0; ce.ultHealSum += Number(uc.healSum) || 0; mergeUltSkills(ce.skills, uc.skills); }
            }
            const slotKey = slotOn.get(uid);
            const offU = slotKey ? offBySlot.get(slotKey) : null;
            if (offU) {
                st.dmgApps++;
                st.dmgOn += Number(u.dmgDealt) || 0;
                st.dmgOff += Number(offU.dmgDealt) || 0;
                st.healOn += Number(u.healDone) || 0;
                st.healOff += Number(offU.healDone) || 0;
            }
        }
    }
    return agg;
}

// 112「🛡 无精英基线」：明教侧一个精英都不出的胜率（精英价值的对照组）。
// 2026-10-22 V1.12.1：modules/330-battle-init V7.6.0 起「无 Boss 也必出 1 个强精英」，自然局已不存在无精英阵容，
//   旧的纯拒绝采样会 200 次全空、整表静默 0 场。改用 forceSoloWeakElite 抑制随机精英块（该标志下不补任何精英），
//   再拒绝采样排除 30% 的弱精英混入 → 得到真正「一个精英都没有」的 5 普通兵局。按敌方变体分桶，口径与上两表一致。
function runNoEliteJob(stage, seed, runs, startIndex = 0, enemyHex = false) {
    const isElite = u => u.isZhang || u.isWei || u.isXiaoZhaoSister || u.isXiaoZhaoBrother || u.isXieXun
        || u.isHanLiSa || u.isYangXiao || u.isYinTianZheng;
    const newAgg = () => ({ runs: 0, wins: 0, draws: 0, sumSurv: 0 });
    const variants = makeVariantBuckets(newAgg);
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals();   // 先清场（含上一场可能残留的 force 标志），保证本场是纯自然局
        GlobalStore.set('forceSoloWeakElite', true);   // clear 会清掉，每场都要在 clear 之后重设
        let teams = null, ally = null, s = 0;
        for (let k = 0; k < 200; k++) {          // 重掷上限 200 防死循环（弱混入 30% 未命中，期望约 1.4 次）
            s = seed + (startIndex + i) * 7919 + k * 104729;    // 重掷步长与主种子错开
            const t = initBattleTeams(stage, new SeededRNG(s));
            const a = t.allyTeam.map(u => u.clone());
            if (!a.some(isElite)) { teams = t; ally = a; break; }
        }
        if (!ally || !ally.length) continue;
        GlobalStore.set('battleHasZhang', false);
        const res = runWholeBattle(ally, teams.enemyTeam, s, true, enemyHex ? { enemyHex } : null);
        // V1.21.1 口径统一：平局也入样本（同 runEliteStageJob）
        // V1.20.0：变体桶读开战快照（同 runEliteStageJob）
        const a = variants[variantBucket(teams.enemyTeam, stage)];
        a.runs++;
        if (!res.winner) a.draws++;
        else if (res.winner === '明教') a.wins++;
        a.sumSurv += (res.ally || []).filter(u => u.alive).length;   // 无精英局没有"主英雄"，改记全队存活人数
    }
    const out = {};
    for (const [v, a] of Object.entries(variants)) {
        if (a.runs > 0) out[v] = a;
    }
    return { variants: out };
}

// 阵容变体胜率（2026-11-24）：明教自然满编 vs 该关各变体，按变体桶计整场胜率——专门对比
//   第6关 三渡·正三角（炎魔狮王）/ 三渡·倒三角（魔化谢逊）/ 成昆 三套阵容的难度。
function runVariantJob(stage, seed, runs, startIndex = 0, enemyHex = false) {
    const newAgg = () => ({ runs: 0, wins: 0, draws: 0 });
    const variants = makeVariantBuckets(newAgg);
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals();
        const s = seed + (startIndex + i) * 7919;
        const teams = initBattleTeams(stage, new SeededRNG(s));
        const ally = teams.allyTeam.map(u => u.clone());
        if (!ally.length || !teams.enemyTeam.length) continue;
        GlobalStore.set('battleHasZhang', ally.some(u => u.isZhang));
        const res = runWholeBattle(ally, teams.enemyTeam, s, true, enemyHex ? { enemyHex } : null);
        const a = variants[variantBucket(teams.enemyTeam, stage)];
        a.runs++;
        if (!res.winner) a.draws++;
        else if (res.winner === '明教') a.wins++;
    }
    const out = {};
    for (const [v, a] of Object.entries(variants)) {
        if (a.runs > 0) out[v] = a;
    }
    return { variants: out };
}

// 112「🐦 弱精英评测」：单弱精英强制上场 vs 自然配对对照。
//   明教侧弱精英（杨逍/殷天正）：V1.14.0 起改 applyForcedWeakAlly「建队后确定性替身换名」（见下方路C注释）。
//   六大派侧弱精英（何太冲/唐文亮/空见）：forceWeakElite 命中 ENEMY_M 且 M 值对上本关数字空位 → 该空位锁定具名（第3关是固定变体阵容、无 M104 空位，故不生效）。
//   arm:'natural'：不设任何 force，只统计整关明教胜率（自然对照）。
//   配对纪律：同一 (stage,chunk) 下 elite 臂与 natural 臂共用同一 seed 序列（seed+i*7919），战斗 RNG 同源。
//     两侧强制方式都是「只换名、不碰建队流」（六大派 M104 空位锁 / 明教建队后替身换名）= 真配对：
//     除精英本人外阵容逐位全同，Δ 不含站位噪音。
//   归因纪律：只统计"该弱精英真的上场了"的局（明教侧在 res.ally、六大派侧在 res.enemy 找到该单位），未上场不计。
// 2026-10-28 V1.14.0 明教侧弱精英强制臂改「路C：建队后换名」（老板拍板「按 C 先做」）：
//   旧路径（29 forceWeakElite 混入）的病根不在「选替身的抽签」——29 V7.6 的 RNG 纪律本就无条件消耗、
//   两臂对齐——而在换入发生在建队流中段：新单位 init 多耗随机数、前排守卫条件分支只在一臂触发，
//   自然臂 30% 掷失后两臂建队流错位 → 全队站位洗牌全乱，Δ 里混站位噪音（旧 112 注释拿「多场平均掉」
//   当遮羞布，实为可避免的系统噪声）。改法：initBattleTeams 完整跑完（站位/锚点/前排定型）后，把
//   「确定性替身」换成目标精英、站位直接继承——两臂建队消耗逐数一致，唯一差异=精英本人；六大派侧
//   M104 空位锁本就是「只换名」形态，两侧行为从此统一。
//   替身规则：非锚点、非任何弱精英（换成他=Δ 变「精英A vs 精英B」）、非唯一前排（阵容语义不塌），
//   取 pos 最小者——站位每场随机洗，被换身份场间自然轮换、不偏向固定角色。
//   计数配套：目标精英「自然混入已在场」的局强制臂跳过（自然臂 clean[name] 同剔这些局）——同种子
//   同掷点，两臂样本逐场对应，Δ = 精英 vs 被换的普通成员，纯配对。
// 小昭建队时被改名成「小昭·姊 / 小昭·妹」；凡拿运行时名查 characters / MING_M，
//   一律先按运行时名、查不到退回「·」前主名（与 runUnitABJob 的 isNamed 同口径）。
const baseNameOf = n => String(n || '').split('·')[0];

function applyForcedWeakAlly(ally, elite, rng) {
    if (ally.some(u => u.name === elite)) return false;   // 自然混入已带他：不换人，外层跳过该局
    const isAnchor = u => u.isZhang || u.isWei || u.isXiaoZhaoSister || u.isXiaoZhaoBrother || u.isXieXun || u.isHanLiSa;
    const isWeak = u => Object.values(WEAK_UNIT_FLAG).some(f => u[f]);
    const isFront = u => u.role === ROLE_TYPES.DEFENDER || u.role === ROLE_TYPES.WARRIOR;
    const cands = ally.filter(u => !isAnchor(u) && !isWeak(u)
        && !(isFront(u) && !ally.some(v => v !== u && isFront(v))));
    const victim = cands.slice().sort((a, b) => a.pos - b.pos)[0];
    if (!victim) return false;
    const m = CONFIG.MING_M[elite] ?? CONFIG.MING_M[baseNameOf(elite)];
    if (m == null) return false;
    // 职业解析与 29 明教混入块同口径：content role 字段 > tags 命中 CONFIG.ROLES
    const chars = getGameData()?.characters || {};
    const ch = chars[elite] || chars[baseNameOf(elite)];
    const role = ch?.role || (ch?.tags || []).find(t => CONFIG.ROLES.includes(t));
    if (!role) return false;                              // 缺职业解析：当作精英未上场（与 !me continue 同口径）
    const unit = new Unit(elite, m, role, CAMP_TYPES.ALLY);
    unit.pos = victim.pos;                                // 继承替身站位：换人发生在洗牌之后，两臂站位全同
    unit.init(rng); unit.applyBonus();                    // initRng 此后无人再用（战斗用独立种子），多耗无影响
    ally[ally.indexOf(victim)] = unit;
    return true;
}

function runWeakEliteJob(stage, seed, runs, elite, side, arm, startIndex = 0, enemyHex = false) {
    // 2026-10-22 V1.12.3：单位标记统一由 127 的 WEAK_UNIT_FLAG 提供（名字本身唯一，不分 side）
    const flag = WEAK_UNIT_FLAG[elite];
    // V1.22.0（2026-11-11）：精英臂新增 sumRebound——终局引擎权威账本 unit.reboundDone（全反伤路径覆盖），
    //   839 弱精英测评页「反伤/场」列消费；自然臂不采（无 me）。旧消费方（812）不读该字段，向后兼容。
    const newAgg = () => ({ runs: 0, wins: 0, draws: 0, sumSurv: 0, sumDmg: 0, sumTaken: 0, sumRebound: 0, clean: {} });
    const variants = makeVariantBuckets(newAgg);
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals();   // 先清场（含上一场残留的 forceWeakElite），再按 arm 重设
        // V1.14.0 路C：明教侧不再设 forceWeakElite（换人挪到建队后，见 applyForcedWeakAlly）；
        //   六大派侧照旧走 29 的 M104 空位具名锁定（本就是「只换名」形态，流不动）
        if (arm !== 'natural' && side !== 'ally') GlobalStore.set('forceWeakElite', elite);
        const initRng = new SeededRNG(seed + (startIndex + i) * 7919);
        const teams = initBattleTeams(stage, initRng);
        const ally = teams.allyTeam.map(u => u.clone());
        if (!ally.length) continue;
        let swappedIn = false;
        if (arm !== 'natural' && side === 'ally') swappedIn = applyForcedWeakAlly(ally, elite, initRng);
        GlobalStore.set('battleHasZhang', ally.some(u => u.isZhang));
        const res = runWholeBattle(ally, teams.enemyTeam, seed + (startIndex + i) * 7919, true, enemyHex ? { enemyHex } : null);
        // V1.21.1 口径统一：平局也入样本（同 runEliteStageJob）
        // V1.20.0：变体桶读开战快照（明教侧用换人后的 ally，它才是本场真正的开战阵容）
        const a = variants[variantBucket(teams.enemyTeam, stage)];
        if (arm === 'natural') {              // 自然对照臂：整关明教胜率，不认具体精英
            // V1.13.1 干净对照：只剔除「本局自然出现了某个弱精英」的局，按名字各留一套计数（clean[name]）——
            //   该精英在对照臂自然登场时，两臂都带同一机制、Δ 被稀释（第4关空见自然出现 18%，曾把 Δ 从 -5 拉成 +0.5）。
            //   其他弱精英（何太冲/唐文亮等）必须保持自然分布：一起剔会把对照变成「敌方零弱精英」，
            //   比空见臂（恰一个弱精英）凭空强 15pp，Δ 被放大到 -19pp 的假值。
            a.runs++;
            if (!res.winner) a.draws++;
            else if (res.winner === '明教') a.wins++;
            const allyU = ally, enemyU = teams.enemyTeam;
            for (const [name, f] of Object.entries(WEAK_UNIT_FLAG)) {
                if (allyU.some(u => u[f]) || enemyU.some(u => u[f])) continue;
                const c = a.clean[name] || (a.clean[name] = { runs: 0, wins: 0, draws: 0 });
                c.runs++;
                if (!res.winner) c.draws++;
                else if (res.winner === '明教') c.wins++;
            }
            continue;
        }
        const meInit = unitBy(side === 'ally' ? ally : teams.enemyTeam, u => flag ? u[flag] : u.name === elite);
        const me = meInit ? finalUnitOf(side === 'ally' ? res.ally : res.enemy, meInit.uid) : null;
        if (!me) continue;
        // V1.14.0 路C配套：明教侧只计「换人成功」的局——目标精英自然混入已在场的局（swappedIn=false 且 me 命中）
        // 自然臂 clean[name] 同样剔掉，两臂样本逐场对应；换人未成（无合格替身/缺职业）也走这里（me 不命中已拦）
        if (side === 'ally' && !swappedIn) continue;
        a.runs++;
        if (!res.winner) a.draws++;
        else if (res.winner === '明教') a.wins++;
        if (me.alive) a.sumSurv++;
        a.sumDmg += me.dmgDealt || 0;
        a.sumTaken += me.dmgTaken || 0;
        a.sumRebound += me.reboundDone || 0;
    }
    const out = {};
    for (const [v, a] of Object.entries(variants)) {
        if (a.runs > 0) out[v] = a;
    }
    return { elite: arm === 'natural' ? null : elite, side, arm, variants: out };
}

// 839 弱精英测评 V3（2026-11-11 老板拍板换算法）：同种子直接 A/B——
//   自然臂 = initBattleTeams(stage, seed) 原样跑；强制臂 = 同种子重建阵容后把一名普通成员换成候选再跑。
//   与 weakElite 配对臂的差异：① 换人规则两臂通用（不依赖 WEAK_UNIT_FLAG/clean 名单，14 单位全有数）；
//   ② V1.23.1 改：候选自然已在该侧登场时整场剔除（两臂同弃）——无头复验发现常客单位（杨逍自然登场率 41%）
//     照换会测成「再带一个」的重复效应，把强精英 Δ 拉成假负值；剔除后 Δ 纯测「普通 M100 → 候选」的替换增益；
//   ③ 逐场配对（换人失败两场一起弃），顺带产出翻盘数（输→赢/赢→输），方向性噪声显著低于旧法。
//   返回 { runs, natWins, forceWins, flipWin, flipLose, sumDmg, sumTaken, sumSurv, sumRebound }。
function runUnitABJob(stage, seed, runs, elite, side, startIndex = 0, enemyHex = false) {
    const agg = { runs: 0, natWins: 0, forceWins: 0, flipWin: 0, flipLose: 0, sumDmg: 0, sumTaken: 0, sumSurv: 0, sumRebound: 0, kinds: {} };
    const chars = getGameData()?.characters || {};
    // V1.28.0：替身坑分类计数——主 Δ 只认干净局（inPlace 原位配对 / plainClean 白板坑），
    //   skillVictim（被顶替者本身带技能/机制）与 anyFallback（全具名兜底换人）是脏局，单列不混进主 Δ。
    const hasKit = (name) => {
        const c = chars[name] || chars[baseNameOf(name)];
        return !!(c && ((Object.keys(c.skills || {}).length > 0) || (Array.isArray(c.mechanics) && c.mechanics.length > 0)));
    };
    // ⚠️ 小昭在 330 建队时被改名成「小昭·姊 / 小昭·妹」，用改名后的字符串查 characters 查不到，
    //    会被误判成「非具名普通成员」而被换掉（M107 精英换 M104 → Δ 被系统性拉低约 15 点）。
    //    这里先按形态标记排除，再退回「·」前的主名查 named。
    const isNamed = u => {
        if (u.isXiaoZhaoBrother || u.isXiaoZhaoSister) return true;
        const ch = chars[u.name] || chars[baseNameOf(u.name)];
        return !!(ch && ch.named === true);
    };
    // 评测期整形（2026-12-02 老板口径）：该侧固定留一个「同档同职无技能普通兵」替身位，零丢弃。
    //   ① 候选自然在场上 → 原位重建成普通兵（替代原「整场作废」）；
    //   ② 有非具名位 → 挑同职业优先、M 最接近的，重建成普通兵；
    //   ③ 全具名 → 挑 M 最低的重建成普通兵（固定规则，不逐场随机）。
    //   t1 / t2 是同种子建队，规则确定性 → 两臂整形结果一致，Δ 只剩「候选 vs 同档普通兵」。
    const mTable = side === 'ally' ? CONFIG.MING_M : CONFIG.ENEMY_M;
    const ch = chars[elite] || chars[baseNameOf(elite)];
    const declaredRole = ch?.role || (ch?.tags || []).find(t => CONFIG.ROLES.includes(t));
    const mVal = (mTable && (mTable[elite] ?? mTable[baseNameOf(elite)])) || 100;
    const camp = side === 'ally' ? CAMP_TYPES.ALLY : CAMP_TYPES.ENEMY;
    const shapeTeam = (team, s) => {
        let idx = team.findIndex(u => u.name === elite);
        let via = 'inPlace';
        if (idx < 0) {
            const plain = team.map((u, i) => ({ u, i })).filter(x => !isNamed(x.u));
            if (plain.length) {
                via = 'plain';
                plain.sort((a, b) => {
                    const ra = a.u.role === declaredRole ? 0 : 1;
                    const rb = b.u.role === declaredRole ? 0 : 1;
                    if (ra !== rb) return ra - rb;
                    return Math.abs((a.u.m || 0) - mVal) - Math.abs((b.u.m || 0) - mVal);
                });
                idx = plain[0].i;
            } else {
                via = 'any';
                const any = team.map((u, i) => ({ u, i })).sort((a, b) => (a.u.m || 0) - (b.u.m || 0));
                if (!any.length) return null;
                idx = any[0].i;
            }
        }
        const victim = team[idx];
        // 场次干净度：原位配对/顶掉白板=干净；顶掉带技能者或被迫顶具名者=脏局（分类见上）
        const kind = via === 'inPlace' ? 'inPlace'
            : via === 'any' ? 'anyFallback'
            : (hasKit(victim.name) ? 'skillVictim' : 'plainClean');
        const role = declaredRole || victim.role;
        const plain = new Unit('评测替身', mVal, role, camp);
        plain.pos = victim.pos;
        plain.init(new SeededRNG(s + 7));
        plain.applyBonus();
        team[idx] = plain;
        return { idx, pos: victim.pos, role, kind };
    };
    for (let i = 0; i < runs; i++) {
        const s = seed + (startIndex + i) * 7919;
        clearBattleGlobals();
        const t1 = initBattleTeams(stage, new SeededRNG(s));
        if (!t1.allyTeam.length || !t1.enemyTeam.length) continue;
        // V1.24.6：三渡排除只针对「候选换进六大派侧」——那种替换会拆掉三渡阵型，测的是拆阵不是单位强度。
        //   明教侧（side='ally'）换的是自己的普通兵，对完整三渡阵作战，没有拆阵问题，必须放行
        //   （否则第8关明教列全是「—」）。
        if (side !== 'ally' && [...t1.allyTeam, ...t1.enemyTeam].some(u => u && SAN_DU_NAMES.includes(u.name))) continue;
        const shaped1 = shapeTeam(side === 'ally' ? t1.allyTeam : t1.enemyTeam, s);
        if (!shaped1) continue;
        const r1 = runWholeBattle(t1.allyTeam.map(u => u.clone()), t1.enemyTeam, s, true, enemyHex ? { enemyHex } : null);
        clearBattleGlobals();
        const t2 = initBattleTeams(stage, new SeededRNG(s));
        const team = side === 'ally' ? t2.allyTeam : t2.enemyTeam;
        const shaped2 = shapeTeam(team, s);
        if (!shaped2) continue;
        const unit = new Unit(elite, mVal, shaped2.role, camp);
        unit.pos = shaped2.pos;
        unit.init(new SeededRNG(s + 7));             // 独立 rng：不扰动建队流后续
        unit.applyBonus();
        team[shaped2.idx] = unit;
        const r2 = runWholeBattle(t2.allyTeam, t2.enemyTeam, s, true, enemyHex ? { enemyHex } : null);
        const meInit = unitBy(team, u => u.name === elite);
        const me = meInit ? finalUnitOf(side === 'ally' ? r2.ally : r2.enemy, meInit.uid) : null;
        if (!me) continue;
        const w1 = r1.winner === '明教', w2 = r2.winner === '明教';
        agg.runs++;
        if (w1) agg.natWins++;
        if (w2) agg.forceWins++;
        if (!w1 && w2) agg.flipWin++;
        if (w1 && !w2) agg.flipLose++;
        const ka = agg.kinds[shaped1.kind] || (agg.kinds[shaped1.kind] = { runs: 0, natWins: 0, forceWins: 0, flipWin: 0, flipLose: 0 });
        ka.runs++;
        if (w1) ka.natWins++;
        if (w2) ka.forceWins++;
        if (!w1 && w2) ka.flipWin++;
        if (w1 && !w2) ka.flipLose++;
        if (me.alive) agg.sumSurv++;
        agg.sumDmg += me.dmgDealt || 0;
        agg.sumTaken += me.dmgTaken || 0;
        agg.sumRebound += me.reboundDone || 0;
    }
    return { elite, side, ...agg };
}

// 138 弱精英机制贡献：与 runWeakEliteJob 同款配对臂/归因纪律（同种子、同剔「自然已在场」），
//   差异只在观测：精英臂用 onStep 逐条扫日志，聚合——
//     skills      该精英作为施法者发出的 SKILL_ANNOUNCE，按 skillName 计数（技能真触发次数）
//     factsSelf   fact 里 unitName === 该精英的条目，按 factType 计数（如 TW_DASH_APPLY / HEAL）
//     factsTarget fact 里 target.name === 该精英的条目（被打/被免疫/被治疗……）
//     probes      在 note/reason/skillName/label 文本中命中 job 传入关键字的次数
//   只读观测、不参与结算；自然臂不扫日志（保持对照臂开销与 weakElite 一致）。
function runWeakContribJob(stage, seed, runs, elite, side, arm, probes, startIndex = 0, enemyHex = false) {
    const flag = WEAK_UNIT_FLAG[elite];
    const newAgg = () => ({
        runs: 0, wins: 0, draws: 0, sumSurv: 0, sumDmg: 0, sumTaken: 0, sumHeal: 0,
        skills: {}, factsSelf: {}, factsTarget: {}, probes: {}
    });
    const variants = makeVariantBuckets(newAgg);
    const bump = (obj, key) => { if (key) obj[key] = (obj[key] || 0) + 1; };
    const merge = (dst, src) => { for (const [k, v] of Object.entries(src)) dst[k] = (dst[k] || 0) + v; };
    const probeList = Array.isArray(probes) ? probes.filter(Boolean) : [];
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals();
        if (arm !== 'natural' && side !== 'ally') GlobalStore.set('forceWeakElite', elite);
        const battleSeed = seed + (startIndex + i) * 7919;
        const initRng = new SeededRNG(battleSeed);
        const teams = initBattleTeams(stage, initRng);
        // V1.24.6 同 unitAB：三渡排除只对「换进六大派侧」生效，明教侧换自己的兵要放行
        if (side !== 'ally' && [...teams.allyTeam, ...teams.enemyTeam].some(u => u && SAN_DU_NAMES.includes(u.name))) continue;
        const ally = teams.allyTeam.map(u => u.clone());
        if (!ally.length) continue;
        let swappedIn = false;
        if (arm !== 'natural' && side === 'ally') swappedIn = applyForcedWeakAlly(ally, elite, initRng);
        GlobalStore.set('battleHasZhang', ally.some(u => u.isZhang));
        const tally = { skills: {}, factsSelf: {}, factsTarget: {}, probes: {} };
        const onStep = arm === 'natural' ? null : (step) => {
            const log = step && step.log;
            if (!Array.isArray(log)) return;
            for (const e of log) {
                if (!e || !e.factType) continue;
                const d = e.data || {};
                const isSelf = d.unitName === elite || (d.unit && d.unit.name === elite) || (d.attacker && d.attacker.name === elite);
                const isTarget = (d.target && d.target.name === elite) || (d.targetName === elite);
                if (isSelf) bump(tally.factsSelf, e.factType);
                if (isTarget) bump(tally.factsTarget, e.factType);
                if (e.factType === FACT_TYPES.SKILL_ANNOUNCE && d.unitName === elite) bump(tally.skills, d.skillName);
                if (probeList.length) {
                    const text = `${d.note || ''}|${d.reason || ''}|${d.skillName || ''}|${d.label || ''}`;
                    for (const p of probeList) if (text.includes(p)) bump(tally.probes, p);
                }
            }
        };
        const res = runWholeBattle(ally, teams.enemyTeam, battleSeed, true, onStep ? { onStep, enemyHex } : { enemyHex });
        // V1.21.1 口径统一：平局也入样本（同 runEliteStageJob）
        // V1.20.0：变体桶读开战快照（明教侧用换人后的 ally，它才是本场真正的开战阵容）
        const a = variants[variantBucket(teams.enemyTeam, stage)];
        if (arm === 'natural') {
            // 干净对照（与 runWeakEliteJob / 112 V3.0.3 同口径）：只剔「目标精英本人自然登场」的局，
            //   其他弱精英保持自然分布（一起剔 = 对照凭空变强，Δ 被放大成假值）
            const allyU = ally, enemyU = teams.enemyTeam;
            const seen = flag
                ? (allyU.some(u => u[flag]) || enemyU.some(u => u[flag]))
                : (allyU.some(u => u.name === elite) || enemyU.some(u => u.name === elite));
            if (seen) continue;
            a.runs++;
            if (!res.winner) a.draws++;
            else if (res.winner === '明教') a.wins++;
            continue;
        }
        const meInit = unitBy(side === 'ally' ? ally : teams.enemyTeam, u => flag ? u[flag] : u.name === elite);
        const me = meInit ? finalUnitOf(side === 'ally' ? res.ally : res.enemy, meInit.uid) : null;
        if (!me) continue;
        if (side === 'ally' && !swappedIn) continue;
        a.runs++;
        if (!res.winner) a.draws++;
        else if (res.winner === '明教') a.wins++;
        if (me.alive) a.sumSurv++;
        a.sumDmg += me.dmgDealt || 0;
        a.sumTaken += me.dmgTaken || 0;
        a.sumHeal += me.healDone || 0;
        merge(a.skills, tally.skills);
        merge(a.factsSelf, tally.factsSelf);
        merge(a.factsTarget, tally.factsTarget);
        merge(a.probes, tally.probes);
    }
    const out = {};
    for (const [v, a] of Object.entries(variants)) {
        if (a.runs > 0) out[v] = a;
    }
    return { elite: arm === 'natural' ? null : elite, side, arm, variants: out };
}

function runEliteStageJob(stage, seed, runs, startIndex = 0, enemyHex = false) {
    // 2026-09-24 定稿：胖远桥/宋青书是"行"不是"列"——第3关阵容在两人间轮换，
    // 按"本局敌方是谁"把整局分进对应变体桶（胖远桥/宋青书/标准），112 端每个桶渲染一行。
    // 列仍是明教六名精英：谁在场记给谁，胜 = 明教获胜（同场共现是真实环境，不是污染）。
    const newAgg = () => {
        const a = {};
        for (const n of NATURAL_ELITES) {
            a[n] = { runs: 0, wins: 0, draws: 0, sumDmg: 0, sumTaken: 0, sumSurv: 0 };
        }
        return a;
    };
    const variants = makeVariantBuckets(newAgg);
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals(); // 每场清理防 OOM（同时清掉 force 标志，保证本场是纯普通局）
        const initRng = new SeededRNG(seed + (startIndex + i) * 7919);
        const teams = initBattleTeams(stage, initRng);
        const ally = teams.allyTeam.map(u => u.clone());
        if (!ally.length) continue;
        GlobalStore.set('battleHasZhang', ally.some(u => u.isZhang));
        const res = runWholeBattle(ally, teams.enemyTeam, seed + (startIndex + i) * 7919, true, enemyHex ? { enemyHex } : null); // 带海克斯，对齐正式游戏节奏
        // V1.21.1 口径统一：平局也入样本（813 承伤对账 / 852 生涯日志都记平局，此前这里整场丢掉 ⇒ 场次不一致）
        // V1.20.0：变体桶与"谁在场"都读开战快照（终局阵容会被惑人心智换位/召唤/死亡移除干扰）
        const agg = variants[variantBucket(teams.enemyTeam, stage)];
        for (const init of teams.allyTeam) {
            let name = null;
            if (init.isZhang) name = '张无忌';
            else if (init.isWei) name = '韦一笑';
            else if (init.isXiaoZhaoSister) name = '小昭·姊';
            else if (init.isXiaoZhaoBrother) name = '小昭·妹';
            else if (init.isXieXun) name = '金毛狮王谢逊';
            else if (init.isHanLiSa) name = '寒离飒';
            if (!name) continue;
            const u = finalUnitOf(res.ally, init.uid) || init;   // 数值仍取终局单位
            const a = agg[name];
            a.runs++;
            if (!res.winner) a.draws++;
            else if (res.winner === '明教') a.wins++;
            a.sumDmg += u.dmgDealt || 0;
            a.sumTaken += u.dmgTaken || 0;
            if (u.alive) a.sumSurv++;
        }
    }
    // 只回传有数据的桶，空桶不占消息体积
    const out = {};
    for (const [v, a] of Object.entries(variants)) {
        if (Object.values(a).some(d => d.runs > 0)) out[v] = a;
    }
    return out;
}

// 108 海克斯仪表盘 / 101 自动批量战斗：整局自动战斗（含第3/6/9回合自动补海克斯）。
// 口径对齐正式游戏：支持海克斯偏好 preferredBuffs；所选 Buff 由小昭·妹永久继承（addPermanentBuff）。
// 搬进 worker 是因为主线程一口气跑几百场会把页面占死（移动端弹「网页暂无响应」）。
// seed 公式与 101 主线程版一致（Date.now() + i*7919），差异只在于是否并行，统计口径不受影响。
function runHexStageJob(stage, baseSeed, runs, preferredBuffs = [], startIndex = 0, lineupMode = 'normal', enemyHex = false) {
    const hexLog = []; // [{ stage, buffs: [key], winner }]
    const wins = { ally: 0, enemy: 0, draw: 0 };
    const C = CONFIG;
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals();
        // 2026-10-14 V1.9.0 阵容模式（108 仪表盘选择器透传）统一走「拒绝采样重掷自然阵容」，一律不设 forceXiaoZhao：
        //   force 会触发 modules/330-battle-init V7.5.16 的轮盘互锁——队里只剩小昭这一个精英（张/韦/谢逊/杨逍全不出现），
        //   且 20% 本该无精英的局也会被强塞一个小昭；得到的是「单小昭局」，与「其他精英照常轮盘」的自然局不可横向比。
        //   四个模式要能放在同一张表里比，必须同一把尺子，所以这里只筛选、不强制：
        //   none = 阵容里无小昭；sister = 阵容里含小昭·姊；brother = 阵容里含小昭·妹；normal = 自然（不筛选）。
        const seed = baseSeed + (startIndex + i) * 7919;
        // startIndex = 该片在整关序列里的起点，保证「细粒度分片」与「整关一片」产生完全相同的 seed 序列
        let teams;
        if (lineupMode === 'normal') {
            teams = initBattleTeams(stage, new SeededRNG(seed));
        } else {
            teams = null;
            for (let k = 0; k < 200; k++) {              // 重掷上限 200 防死循环（小昭在场约 31%、形态对半，期望 3～8 次即中）
                const t = initBattleTeams(stage, new SeededRNG(seed + k * 104729));   // 重掷步长与主种子错开
                const xz = t.allyTeam.find(u => u.isXiaoZhaoSister || u.isXiaoZhaoBrother);
                const hit = lineupMode === 'none' ? !xz
                    : lineupMode === 'sister' ? !!(xz && xz.isXiaoZhaoSister)
                    : !!(xz && xz.isXiaoZhaoBrother);
                if (hit) { teams = t; break; }
            }
            if (!teams) continue;
        }
        const buffsPicked = [];
        let liveEnemy = null;   // V1.16.0：本场实时敌方快照（onStep 维护），供惑人心智门槛
        // 海克斯抽取回调：与 runBalanceJob 同口径（角色需求过滤 + 圣火令抽行列），
        // 这里额外支持偏好优先与「小昭·妹永久继承」，并把本局所选取进 buffsPicked。
        const hexPicker = (activeBuffs, allySide, rng) => {
            // 2026-10-22 V1.12.4：候选池过滤统一由 modules/329-buff-tools filterAvailableBuffs 提供；
            //   hex job 不开 withFortifyRule（与原行为一致）。
            // V1.16.0：实时敌方透传（惑人心智门槛）
            // V1.23.6：滤掉专属海克斯（heroRequirement），专属不进通用平衡评估。
            const available = filterAvailableBuffs(activeBuffs, allySide,
                { enemyTeam: (liveEnemy || teams.enemyTeam).filter(u => u && u.alive) })
                .filter(k => !isExclusiveHex(k));
            if (available.length === 0) return null;
            // 偏好海克斯出现时优先选（与 101 主线程版一致；无偏好则全池随机）
            const preferred = available.filter(k => preferredBuffs.includes(k));
            const pool = preferred.length > 0 ? preferred : available;
            const pick = pool[rng.nextInt(0, pool.length - 1)];
            const duration = C.BUFFS[pick].duration || C.BUFF_DURATION || 4;
            // 2026-10-14 口径收口：原在此手工造 buff——圣火令只抽 1列1行（正式 modules/329-buff-tools 抽 2列2行）、
            //   permanent 整局映射不生效（圣火不熄被当 4 回合 buff 测），两者胜率系统性低估。
            //   现直接调 createBuffObject，抽签数值与时长口径永远跟随正式服（pickHexBuff 同先例）。
            const nb = createBuffObject(pick, duration);
            // 对齐正式游戏：选完即由小昭·妹永久继承。
            // 必须从 allySide（战斗内的活体单位）取，不能取 teams.allyTeam——
            // runBattle 内部会 clone 一份上场，写到克隆体外等于没生效。
            const brother = allySide.find(u => u.isXiaoZhaoBrother);
            if (brother) {
                const extra = pick === BUFF_TYPES.HOLY_FLAME ? { cols: nb.cols, rows: nb.rows } : {};
                addPermanentBuff(brother, pick, nb.name, extra);
            }
            buffsPicked.push(nb);
            return nb;
        };
        const res = runBattle({
            ally: teams.allyTeam,
            enemy: teams.enemyTeam,
            seed,
            hexPicker,
            // V1.18.0 双海克斯：明教选完，六大派也选一个（与主游戏 enemyAutoHex 同时机）
            enemyHexPicker: enemyHex ? ((ab, en, al, r) => pickEnemyHexBuff(ab, en, al, r)) : null,
            // V1.16.0：捕获实时敌方（每场独立重置），供惑人心智门槛
            onStep: (step) => { if (step && Array.isArray(step.enemy)) liveEnemy = step.enemy; }
        });
        const w = res.winner || '平局';
        // V1.20.2：每条战绩带本场 seed（可复现单场），108 长期榜落下后可按 seed 重跑核对
        hexLog.push({ stage, seed, buffs: buffsPicked.map(b => b.key), winner: w });
        if (w === '明教') wins.ally++;
        else if (w === '六大派') wins.enemy++;
        else wins.draw++;
    }
    return { hexLog, ally: wins.ally, enemy: wins.enemy, draw: wins.draw };
}

// 110 职业平衡（全随机站位）：随机组队 + 整局战斗全在 worker 内（原先唯一的主线程串行工具）。
// 口径逐场不变：seed = baseSeed + (startIndex + i)*7919，敌队用 seed+1 组队；无海克斯、固定六大派先手、maxRounds 35。
// 分片只影响「哪台机器跑哪几场」，不改变任何一场的 seed，与整段串行跑出的统计同值。
const RANDOM_ROLES = [ROLE_TYPES.DEFENDER, ROLE_TYPES.WARRIOR, ROLE_TYPES.FLYER, ROLE_TYPES.RANGED];

function buildRandomTeam(size, camp, rng, force) {
    const team = [];
    const positions = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = positions.length - 1; i > 0; i--) {
        const j = rng.nextInt(0, i);
        [positions[i], positions[j]] = [positions[j], positions[i]];
    }
    for (let i = 0; i < size; i++) {
        // force（成对置换对照用）：第 force.slot 个单位强制为 force.role。
        // 骰子照掷不省——rng 消耗流与基线完全一致，保证对照队与基线队除该槽职业外逐位同构。
        const rolled = RANDOM_ROLES[rng.nextInt(0, 3)];
        const role = (force && i === force.slot) ? force.role : rolled;
        const u = createUnit(role, camp, rng);
        u.pos = positions[i];
        u._originalPos = positions[i];
        team.push(u);
    }
    return team;
}

// 847 模板战力：A 靶子 vs B 骨架（可替换被测单位），双方具名模板，双海克斯
function buildFromTemplate(specs, camp, rng) {
    return specs.map(s => {
        // 2026-11-19 小昭姐妹形态（851 精英评级用）：与 330 pushElite 同款初始化——
        //   先按 content 里的「小昭」构造，再改名 + initXiaoZhao + applyBonus(true)（不吃职业加成）。
        //   姐姐沿用 content 职业；妹妹职业随机四选一（同 330 的 initRole 分支）。
        const baseName = String(s.name).split('·')[0];
        const isXz = baseName === '小昭';
        const fz = isXz ? GlobalStore.get('forceXiaoZhao') : null;
        const ch = getGameData().characters[baseName];
        if (!ch) throw new Error('未知角色: ' + s.name);
        let role = s.role;
        // 无职业具名精英（素问/说不得等）：主游戏每场随机四选一，851 传 randomRole 让 worker 逐场掷
        if (s.randomRole) role = CONFIG.ROLES[rng.nextInt(0, 3)];
        if (isXz && fz === 'brother') role = CONFIG.ROLES[rng.nextInt(0, 3)];
        const u = new Unit(baseName, ch.m, role, camp);
        applyHeroFlags(u);
        if (isXz && (fz === 'sister' || fz === 'brother')) {
            u.isXiaoZhaoSister = fz === 'sister';
            u.isXiaoZhaoBrother = fz === 'brother';
            u.name = fz === 'sister' ? '小昭·姊' : '小昭·妹';
            applyHeroFlags(u);
            u.initXiaoZhao();
            u.applyBonus(true);
            u.state._baseMaxHp = u.maxHp; u.state._baseAtk = u.atk; u.state._baseDef = u.def;
        } else {
            u.init(rng);
            u.applyBonus();
        }
        u.pos = s.pos;
        return u;
    });
}

function runTemplateABJob(job) {
    const { aUnits, bUnits, cand, runs, startIndex = 0, forceXiaoZhao = null } = job;
    let wins = 0, draws = 0;
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals();
        // clear 会清 force，每场都要在 clear 之后重设（同 runSoloEliteJob 口径）
        if (forceXiaoZhao) GlobalStore.set('forceXiaoZhao', forceXiaoZhao);
        const seed = 3000001 + (startIndex + i) * 7919;
        const rng = new SeededRNG(seed);
        const bSpecs = bUnits.map(s => ({ ...s }));
        if (cand) {
            // 无职业单位（role 为空）：每场随机四选一，换入位随掷出的职业走
            //   V1.28.0：随机职业走独立随机流（原共用建队 rng，无职业候选每场多抽一次 → 双方面板整体错位，没法跟固定职业候选比）
            const candRole = cand.role || CONFIG.ROLES[new SeededRNG(mixSeed(seed, 'candRole')).nextInt(0, 3)];
            let k = cand.pos ? bSpecs.findIndex(s => s.pos === cand.pos) : -1;
            if (k < 0 && cand.role) k = bSpecs.findIndex(s => s.role === candRole);
            if (k < 0 && cand.role) {
                const front = r => r === '防战' || r === '战士';
                k = bSpecs.findIndex(s => front(s.role) === front(candRole));
            }
            // 无固定职业候选：站位固定末位（与 8042 compose 的 randomRole 规则对称）
            if (k < 0) k = bSpecs.length - 1;
            bSpecs[k] = { name: cand.name, role: candRole, pos: bSpecs[k].pos };
        }
        const ally = buildFromTemplate(bSpecs, CAMP_TYPES.ALLY, rng);
        const enemy = buildFromTemplate(aUnits, CAMP_TYPES.ENEMY, rng);
        setBattleRng(new SeededRNG(mixSeed(seed, 'battle')));
        const res = runBattle({
            ally, enemy, seed, maxRounds: 35, firstSide: CAMP_TYPES.ENEMY,
            hexPicker: (ab, al, r) => pickHexBuff(ab, al, r, false, enemy),
            enemyHexPicker: (ab, en, al, r) => pickEnemyHexBuff(ab, en, al, r)
        });
        const w = res.winner || '平局';
        if (w === '明教') wins++; else if (w === '平局') draws++;
    }
    return { wins, runs, draws };
}

// 850 关卡精英评分：固定明教阵容 vs 关卡原生防守（只换被测精英，队友永远同一批）。
//   口径（2026-11-14 老板定）：
//     ① mode='ally'：固定明教骨架（allyUnits，全是普通兵）按同职业换入明教精英，打该关原生防守；
//     ② mode='enemy'：明教骨架不变，把该关原生防守里的一名普通杂兵按同职业换入六大派精英；
//     ③ 双方阵容都只建一次（固定种子），每场只让战斗内随机变化 —— 同一被测单位永远同一群队友，
//        不同候选之间也只差「换进去的那一个人」；
//     ④ 返回 { wins, draws, runs, skipped? }；skipped：该关原生防守本来就带这名单位 / 没有可换的杂兵位。
const isNamedUnit = (u) => {
    if (u.isXiaoZhaoBrother || u.isXiaoZhaoSister) return true;
    const ch = getGameData()?.characters?.[u.name] || getGameData()?.characters?.[baseNameOf(u.name)];
    return !!(ch && ch.named === true);
};
const roleOfName = (n) => {
    const ch = getGameData()?.characters?.[baseNameOf(n)];
    if (!ch) return null;
    return ch.role || (ch.tags || []).find(t => CONFIG.ROLES.includes(t)) || null;
};
const isFrontRole = r => r === ROLE_TYPES.DEFENDER || r === ROLE_TYPES.WARRIOR;

// 按蓝图造人（rng 固定 = 同一蓝图属性恒定）；小昭·姊/·妹走 modules/330 pushElite 同款分支
function buildStageUnit(spec, camp, rng) {
    const base = baseNameOf(spec.name);
    const ch = getGameData()?.characters?.[base];
    if (!ch) throw new Error('未知角色: ' + spec.name);
    const role = spec.role || ch.role || (ch.tags || []).find(t => CONFIG.ROLES.includes(t));
    if (!role) throw new Error('缺职业: ' + spec.name);
    const u = new Unit(spec.name, ch.m, role, camp);
    if (base === '小昭') {
        u.isXiaoZhaoSister = spec.name === '小昭·姊';
        u.isXiaoZhaoBrother = !u.isXiaoZhaoSister;
        applyHeroFlags(u);
        u.initXiaoZhao(); u.applyBonus(true);
        u.state._baseMaxHp = u.maxHp; u.state._baseAtk = u.atk; u.state._baseDef = u.def;
    } else {
        applyHeroFlags(u);
        u.init(rng); u.applyBonus();
    }
    u.pos = spec.pos;
    u._originalPos = spec.pos;
    return u;
}

// 同职业 → 同排（前/后）→ 末位，返回被替换的下标（与 847 模板替换同口径）
function replacementIndex(specs, role) {
    let k = role ? specs.findIndex(s => s.role === role) : -1;
    if (k < 0 && role) k = specs.findIndex(s => isFrontRole(s.role) === isFrontRole(role));
    if (k < 0) k = specs.length - 1;
    return k;
}

function runStageABJob(job) {
    const { stage, mode, allyUnits, cand, runs, startIndex = 0, enemyHex = false } = job;
    // 原生防守固定：该关用固定种子建一次，所有候选共用同一套敌人
    clearBattleGlobals();
    const native = initBattleTeams(stage, new SeededRNG(9100000 + stage * 7919));
    if (!native.enemyTeam.length) throw new Error(`第 ${stage} 关没有原生防守阵容`);

    // 明教骨架（被测明教精英换进同职业位）
    const allySpecs = (allyUnits || []).map(s => ({ ...s }));
    if (!allySpecs.length) throw new Error('缺少 allyUnits 固定阵容');
    if (mode === 'ally' && cand) {
        const role = cand.role || roleOfName(cand.name);
        const k = replacementIndex(allySpecs, role);
        allySpecs[k] = { name: cand.name, role: role || allySpecs[k].role, pos: allySpecs[k].pos };
    }

    // 六大派防守（被测精英换进同职业杂兵位）
    const enemySnapshot = native.enemyTeam.map(u => u.clone());
    if (mode === 'enemy' && cand) {
        if (enemySnapshot.some(u => u.name === cand.name || baseNameOf(u.name) === baseNameOf(cand.name))) {
            return { wins: 0, draws: 0, runs: 0, skipped: 'native' };
        }
        const role = cand.role || roleOfName(cand.name);
        const frontCount = enemySnapshot.filter(u => isFrontRole(u.role) && !isNamedUnit(u)).length;
        const wantFront = !!role && isFrontRole(role);
        const base = enemySnapshot.filter(u => !isNamedUnit(u) && (wantFront || !(isFrontRole(u.role) && frontCount <= 1)));
        if (!base.length) return { wins: 0, draws: 0, runs: 0, skipped: 'no-slot' };
        const byPos = list => list.slice().sort((a, b) => a.pos - b.pos);
        let pool = role ? base.filter(u => u.role === role) : [];
        if (!pool.length && role) pool = base.filter(u => isFrontRole(u.role) === wantFront);
        if (!pool.length) pool = base;
        const victim = byPos(pool)[0];
        const unit = buildStageUnit(
            { name: cand.name, role: role || victim.role, pos: victim.pos },
            CAMP_TYPES.ENEMY, new SeededRNG(7100000 + stage * 31)
        );
        enemySnapshot[enemySnapshot.indexOf(victim)] = unit;
    }

    // 明教骨架只建一次（每场 clone），属性在候选之间完全一致
    const allyBase = allySpecs.map(s => buildStageUnit(s, CAMP_TYPES.ALLY, new SeededRNG(6500000 + stage * 131 + s.pos * 17)));

    let wins = 0, draws = 0, used = 0;
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals();
        const seed = 2100000 + stage * 10000 + (startIndex + i) * 7919;
        const res = runWholeBattle(
            allyBase.map(u => u.clone()),
            enemySnapshot.map(u => u.clone()),
            seed, true, enemyHex ? { enemyHex } : null
        );
        used++;
        const w = res.winner || '平局';
        if (w === '明教') wins++; else if (w === '平局') draws++;
    }
    return { wins, draws, runs: used };
}

function runRandomJob(size, baseSeed, startIndex, runs, hexEnabled = false, enemyHex = false) {
    const stats = { allyCounts: {}, enemyCounts: {} };
    for (const role of RANDOM_ROLES) { stats.allyCounts[role] = {}; stats.enemyCounts[role] = {}; }
    const countRoles = (team) => { const c = {}; for (const u of team) c[u.role] = (c[u.role] || 0) + 1; return c; };
    const record = (bucket, count, isAllyWin) => {
        const b = bucket[count] || (bucket[count] = { total: 0, wins: 0 });
        b.total++;
        if (isAllyWin) b.wins++;
    };
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals(); // 每场清理防 OOM（对胜负无影响）
        const seed = baseSeed + (startIndex + i) * 7919;
        const allyTeam = buildRandomTeam(size, CAMP_TYPES.ALLY, new SeededRNG(seed));
        const enemyTeam = buildRandomTeam(size, CAMP_TYPES.ENEMY, new SeededRNG(seed + 1));
        // V1.18.0：可选海克斯（默认关，保持原「纯职业对拍」口径）；开启时用独立 RNG 流保证同 seed 同结果
        if (hexEnabled) setBattleRng(new SeededRNG(seed + 2));
        const res = runBattle({
            ally: allyTeam,
            enemy: enemyTeam,
            seed,
            maxRounds: 35,
            firstSide: CAMP_TYPES.ENEMY,
            hexPicker: hexEnabled ? ((ab, al, r) => pickHexBuff(ab, al, r, false, enemyTeam)) : null,
            enemyHexPicker: (hexEnabled && enemyHex) ? ((ab, en, al, r) => pickEnemyHexBuff(ab, en, al, r)) : null
        });
        const isAllyWin = (res.winner || '平局') === '明教';
        const ac = countRoles(allyTeam);
        const ec = countRoles(enemyTeam);
        for (const role of RANDOM_ROLES) {
            record(stats.allyCounts[role], ac[role] || 0, isAllyWin);
            record(stats.enemyCounts[role], ec[role] || 0, isAllyWin);
        }
    }
    return stats;
}

// 110 成对置换对照（V1.4.0）：每对 = 基线局 + 对照局，同一随机构成仅把 ally 第 slot 槽职业强制为 role，
//   role/slot 按 i 轮转。配对差 diff = 对照胜(0/1) − 基线胜(0/1)，按 role 累积 n/Σ/Σ²，
//   主线程据 Δ=Σ/n、SE=√((Σ²−n·Δ²)/(n−1))/√n 出 95% CI——单职业因果净效应，噪声远小于独立采样。
//   对照局敌队按同 seed+1 重建（不复用对象），站位/其余职业随机流与基线逐位一致。
function runPairedJob(size, baseSeed, startIndex, runs, hexEnabled = false, enemyHex = false) {
    const buckets = {};
    for (const role of RANDOM_ROLES) buckets[role] = { n: 0, sum: 0, sumSq: 0, baseWins: 0, pairWins: 0 };
    for (let i = 0; i < runs; i++) {
        const seed = baseSeed + (startIndex + i) * 7919;
        const role = RANDOM_ROLES[i % RANDOM_ROLES.length];
        const slot = i % size;
        clearBattleGlobals();
        const allyBase = buildRandomTeam(size, CAMP_TYPES.ALLY, new SeededRNG(seed));
        const enemyBase = buildRandomTeam(size, CAMP_TYPES.ENEMY, new SeededRNG(seed + 1));
        if (hexEnabled) setBattleRng(new SeededRNG(seed + 2));
        const resBase = runBattle({
            ally: allyBase, enemy: enemyBase, seed, maxRounds: 35, firstSide: CAMP_TYPES.ENEMY,
            hexPicker: hexEnabled ? ((ab, al, r) => pickHexBuff(ab, al, r, false, enemyBase)) : null,
            enemyHexPicker: (hexEnabled && enemyHex) ? ((ab, en, al, r) => pickEnemyHexBuff(ab, en, al, r)) : null
        });
        const baseWin = (resBase.winner || '平局') === '明教' ? 1 : 0;
        clearBattleGlobals();
        const allyPair = buildRandomTeam(size, CAMP_TYPES.ALLY, new SeededRNG(seed), { slot, role });
        const enemyPair = buildRandomTeam(size, CAMP_TYPES.ENEMY, new SeededRNG(seed + 1));
        if (hexEnabled) setBattleRng(new SeededRNG(seed + 2));
        const resPair = runBattle({
            ally: allyPair, enemy: enemyPair, seed, maxRounds: 35, firstSide: CAMP_TYPES.ENEMY,
            hexPicker: hexEnabled ? ((ab, al, r) => pickHexBuff(ab, al, r, false, enemyPair)) : null,
            enemyHexPicker: (hexEnabled && enemyHex) ? ((ab, en, al, r) => pickEnemyHexBuff(ab, en, al, r)) : null
        });
        const pairWin = (resPair.winner || '平局') === '明教' ? 1 : 0;
        const b = buckets[role];
        const diff = pairWin - baseWin;
        b.n++; b.sum += diff; b.sumSq += diff * diff; b.baseWins += baseWin; b.pairWins += pairWin;
    }
    return buckets;
}

// 113 统计体检
// 原主线程逻辑：initBattleTeams → hp-tracker 订阅 → runWholeBattle → record 进 agg（主线程聚合）
function runStatsStageJob(stage, seed, runs, hexEnabled = false, enemyHex = false) {
    const agg = {}; // worker 内自聚合，返回给主线程直接并入全局 agg
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals();
        // 订阅 hp-change 事件流：以 maxHp 是否变化区分「战斗扣血」与「重分配扣血」
        const tracker = {};
        // 2026-11-08 V1.20.0 修 S2：首笔 HP_CHANGE 的 payload 是「变化后」血量，拿它当起点会让
        //   每个单位的第一笔扣血/回血恒为 0（733 单位里 117 个少算）。起点改为开战前单位自身的 hp/maxHp。
        let initHp = null;
        const off = onBattleEvents(events => {
            for (const ev of events) {
                if (ev.eventType !== UNIT_EVENT_TYPES.HP_CHANGE) continue;
                const uid = ev.unitUid;
                const p = ev.payload || {};
                if (p.hp === undefined || p.maxHp === undefined) continue;
                const base = initHp && initHp.get(uid);
                const st = tracker[uid] || (tracker[uid] = {
                    hp: base ? base.hp : p.hp,
                    maxHp: base ? base.maxHp : p.maxHp,
                    battleDmg: 0, battleHeal: 0, reallocDmg: 0, reallocHeal: 0,
                    // V1.20.1：不可校核血量（自伤 / 附身搬血 / record=false 直改血）——用 payload 里的
                    //   累计 dmgTaken/healDone 与真实 hp 变化对差即可识别，不依赖引擎加字段。
                    taken: base ? 0 : (p.dmgTaken || 0),
                    heal: base ? 0 : (p.healDone || 0),
                    unrecDmg: 0, unrecHeal: 0
                });
                const dHp = p.hp - st.hp;
                if (dHp !== 0) {
                    const maxHpChanged = p.maxHp !== st.maxHp;
                    if (dHp < 0) {
                        if (maxHpChanged) st.reallocDmg += -dHp; else st.battleDmg += -dHp;
                    } else {
                        if (maxHpChanged) st.reallocHeal += dHp; else st.battleHeal += dHp;
                    }
                }
                // 记账增量 vs 真实 hp 变化：对不上且不属于重分配 = 这一笔没进 dmgTaken/healDone
                const dTaken = p.dmgTaken !== undefined ? (p.dmgTaken || 0) - st.taken : null;
                const dHeal = p.healDone !== undefined ? (p.healDone || 0) - st.heal : null;
                const maxHpChanged = p.maxHp !== st.maxHp;
                if (dHp < 0 && dTaken !== null && !maxHpChanged) {
                    const gap = (-dHp) - Math.max(0, dTaken);
                    if (gap > 0.5) st.unrecDmg += gap;
                }
                if (dHp > 0 && dHeal !== null && !maxHpChanged) {
                    const gap = dHp - Math.max(0, dHeal);
                    if (gap > 0.5) st.unrecHeal += gap;
                }
                if (dTaken !== null) st.taken = p.dmgTaken || 0;
                if (dHeal !== null) st.heal = p.healDone || 0;
                st.hp = p.hp;
                st.maxHp = p.maxHp;
            }
        });

        const initRng = new SeededRNG(seed + i * 7919);
        const { allyTeam, enemyTeam } = initBattleTeams(stage, initRng);
        const ally = allyTeam.map(u => u.clone());
        // 开战快照：事件 uid 与建队 uid 同源（clone 保 uid），据此给 tracker 定初值
        initHp = new Map();
        for (const u of [...ally, ...enemyTeam]) initHp.set(u.uid, { hp: u.hp, maxHp: u.maxHp });
        GlobalStore.set('battleHasZhang', ally.some(u => u.isZhang));

        const res = runWholeBattle(ally, enemyTeam, seed + i * 7919, hexEnabled, enemyHex ? { enemyHex } : null);
        off();
        // 平局也记账：原 `if (res.winner)` 是死守卫，平局场次整场消失（meta 也在这里累计）
        const meta = agg.__meta || (agg.__meta = { battles: 0, draws: 0, allyWins: 0, enemyWins: 0 });
        meta.battles++;
        if (!res.winner) meta.draws++;
        else if (res.winner === '明教') meta.allyWins++;
        else meta.enemyWins++;
        for (const u of (res.ally || [])) record(agg, u, tracker[u.uid]);
        for (const u of (res.enemy || [])) record(agg, u, tracker[u.uid]);
    }
    return agg;
}

function record(agg, u, t) {
    if (!u) return;
    const camp = u.camp === CAMP_TYPES.ALLY ? '明教' : '六大派';
    // key 带 uid：同名杂兵（6 个蹦蹦 / 2 只雄狮）不能再被拍平成一行
    const key = `${camp}·${u.name}#${u.uid}`;
    const d = agg[key] || (agg[key] = { name: u.name, camp, uid: u.uid, battles: 0, dmgTaken: 0, battleDmg: 0, reallocDmg: 0, healDone: 0, battleHeal: 0, reallocHeal: 0, dmgDealt: 0, unrecDmg: 0, unrecHeal: 0 });
    d.battles++;
    d.dmgTaken += u.dmgTaken || 0;
    d.healDone += u.healDone || 0;
    d.dmgDealt += u.dmgDealt || 0;
    if (t) {
        d.battleDmg += t.battleDmg || 0;
        d.reallocDmg += t.reallocDmg || 0;
        d.battleHeal += t.battleHeal || 0;
        d.reallocHeal += t.reallocHeal || 0;
        d.unrecDmg += t.unrecDmg || 0;
        d.unrecHeal += t.unrecHeal || 0;
    }
}

// 114 基线对比
// 原主线程逻辑：同一阵容克隆两份套 A/B 配置（applyConfig），各跑一场对比
const ALL_ELITE_FLAGS = Object.values(ELITE_UNIT_META).map(m => m.flag);
const ALL_WEAK_FLAGS = Object.values(WEAK_UNIT_FLAG);

function applyConfig(team, cfg, seed) {
    let eu = team.find(u => u[cfg.flag]);
    if (!eu) {
        const candidates = team.filter(u =>
            !ALL_ELITE_FLAGS.some(f => u[f]) && !ALL_WEAK_FLAGS.some(f => u[f])
        );
        if (!candidates.length) return null;
        eu = candidates.find(u => u.pos === cfg.stdPos) || candidates[0];
    }
    eu.name = cfg.name;
    eu.role = cfg.role;
    eu.m = cfg.m;
    for (const f of ALL_ELITE_FLAGS) eu[f] = false;
    eu[cfg.flag] = true;
    if (cfg.flag === 'isXiaoZhaoSister' || cfg.flag === 'isXiaoZhaoBrother') {
        eu.initXiaoZhao();
    } else {
        eu.init(new SeededRNG(seed));
    }
    eu.applyBonus();
    eu._baseMaxHp = eu.maxHp;
    eu._baseAtk = eu.atk;
    eu._baseDef = eu.def;
    eu.pos = cfg.stdPos;
    return eu;
}

function runBaselineStageJob(stage, seed, runs, cfgA, cfgB, hexEnabled = false, enemyHex = false) {
    let vA = 0, wA = 0, dA = 0, tkA = 0, sA = 0;
    let vB = 0, wB = 0, dB = 0, tkB = 0, sB = 0;
    for (let i = 0; i < runs; i++) {
        clearBattleGlobals(); // 与原主线程一致，每场清理防 OOM
        const seedBase = seed + i * 7919;
        const initRng = new SeededRNG(seedBase);
        const { allyTeam, enemyTeam } = initBattleTeams(stage, initRng);
        // 2026-10-22 V1.13.0：A/B 两支都先从同一底阵容里剔掉两个目标精英再各自套配置——
        // 否则守方若已随机出目标，会出现「目标精英 + 另一个自己」，A/B 差也混进阵容随机差
        const baseTeam = allyTeam.filter(u => !u[cfgA.flag] && !u[cfgB.flag]);
        const teamA = baseTeam.map(u => u.clone());
        const teamB = baseTeam.map(u => u.clone());
        const euA = applyConfig(teamA, cfgA, seedBase + 31);
        const euB = applyConfig(teamB, cfgB, seedBase + 31);
        if (!euA || !euB) continue;
        GlobalStore.set('battleHasZhang', teamA.some(u => u.isZhang));
        const resA = runWholeBattle(teamA, enemyTeam, seedBase, hexEnabled, enemyHex ? { enemyHex } : null);
        GlobalStore.set('battleHasZhang', teamB.some(u => u.isZhang));
        const resB = runWholeBattle(teamB, enemyTeam, seedBase, hexEnabled, enemyHex ? { enemyHex } : null);
        // V1.21.1：平局也入样本（两臂同口径），胜只看 winner==='明教'
        vA++; if (resA.winner && resA.winner === '明教') wA++;
        {
            const e = (resA.ally || []).find(u => u[cfgA.flag]);
            if (e) { dA += e.dmgDealt || 0; tkA += e.dmgTaken || 0; if (e.alive) sA++; }
        }
        vB++; if (resB.winner && resB.winner === '明教') wB++;
        {
            const e = (resB.ally || []).find(u => u[cfgB.flag]);
            if (e) { dB += e.dmgDealt || 0; tkB += e.dmgTaken || 0; if (e.alive) sB++; }
        }
    }
    return { vA, wA, dA, tkA, sA, vB, wB, dB, tkB, sB };
}

// 入口
// 模块顶层一次性加载游戏数据（幂等，worker 独立全局需自备）
// V1.17.0：002-hex-enhance.json 也必须加载——小昭 hexEnhance 已从 001 迁到 002，
//   modules/317 在每次 prepareRoundSpawns 就读它（与是否带海克斯无关），
//   只加载 001 时四模式 hex job 全部炸「002-hex-enhance.json 缺 sister 段」。
try {
    await Promise.all([loadGameData(), loadHexEnhanceData()]);
    self.postMessage({ kind: 'worker-ready', ok: true });
} catch (err) {
    self.postMessage({ kind: 'worker-ready', ok: false, error: String(err && err.message || err) });
}

// 831 消融实验室：固定「小昭·姊在场」的自然队跑一个消融臂。flags 三开关由主线程编排（互斥臂各自下单），
//   战斗谓词实时读 globalThis.MING_ABLATION —— 开关只改「是否应用」，不改种子公式（runSoloEliteJob 同款）。
//   同 (stage, startIndex+i) 种子跨臂复用 = 同起点配对；机制分叉后各自演化（机制消融固有性质）。
// 参数臂补丁（2026-12-03 消融实验室参数化）：gameData 与 CONFIG 双轨，照 823-param-lab-worker 分流。
//   换臂纪律 = 先还原再打补丁（822 restoreGameData 建立的 pristine 是 worker 数据加载后的原始态，
//   816 其余 job 不打补丁，pristine 恒干净）；跑完 finally 再还原，防补丁串进下一个 job。
const _cfgOrig = new Map();
function restoreConfig() {
    for (const [k, v] of _cfgOrig) CONFIG[k] = structuredClone(v);
    _cfgOrig.clear();
}
function applyAblationOps(ops) {
    const root = getGameData();
    const gameOps = [], cfgOps = [];
    for (const op of ops) {
        const head = op.path.split('.')[0];
        if (root && head in root) gameOps.push(op);
        else if (head in CONFIG) cfgOps.push(op);
        else throw new Error(`参数臂补丁路径不存在：${op.path}`);
    }
    if (gameOps.length) applyPatchOps(root, gameOps);
    for (const op of cfgOps) {
        const parts = op.path.split('.');
        if (!(parts[0] in CONFIG)) throw new Error(`参数臂补丁路径不存在：${op.path}`);
        if (!_cfgOrig.has(parts[0])) _cfgOrig.set(parts[0], structuredClone(CONFIG[parts[0]]));
        let cur = CONFIG;
        for (let i = 0; i < parts.length - 1; i++) {
            if (cur == null || !(parts[i] in cur)) throw new Error(`参数臂补丁路径不存在：${op.path}`);
            cur = cur[parts[i]];
        }
        if (!(parts[parts.length - 1] in cur)) throw new Error(`参数臂补丁路径不存在：${op.path}`);
        cur[parts[parts.length - 1]] = op.value;
    }
}
let _gdPristine = null;   // 参数臂原始快照：首次打补丁前建立（816 worker 其余 job 不打补丁，恒干净态）
function restoreAblationData() {
    const gd = getGameData();
    if (!_gdPristine) _gdPristine = structuredClone(gd);
    for (const k of Object.keys(gd)) if (!(k in _gdPristine)) delete gd[k];
    Object.assign(gd, structuredClone(_gdPristine));
    restoreConfig();
}
function runAblationJob(stage, seed, runs, flags, startIndex = 0, enemyHex = false, patches = null, gates = null) {
    globalThis.MING_ABLATION = { ...flags };
    globalThis.SKILL_ABLATION = gates || null;   // 技能级消融门（组件式技能读 infra/102 isSkillAblated）
    const patched = Array.isArray(patches) && patches.length > 0;
    if (patched) {
        const gd = getGameData();
        if (!_gdPristine) _gdPristine = structuredClone(gd);   // 打补丁前快照干净态
        applyAblationOps(patches);
    }
    const newAgg = () => ({ runs: 0, wins: 0, draws: 0, sumSurv: 0 });
    const variants = makeVariantBuckets(newAgg);
    try {
        for (let i = 0; i < runs; i++) {
            clearBattleGlobals();
            GlobalStore.set('forceXiaoZhao', flags.forceXiaoZhao === 'none' ? null : (flags.forceXiaoZhao || 'sister'));
            //   缺省仍 'sister'（831 现行口径不变）；flags.forceXiaoZhao='brother'/'none' 供双强制/无忌单人口径（2026-11-16 老板拍板扩展）
            if (flags.forceZhang) GlobalStore.set('forceZhang', true);   // 「姊+无忌双强制」口径：flags 透传，不污染 MING_ABLATION 开关语义
            const battleSeed = seed + (startIndex + i) * 7919;
            const teams = initBattleTeams(stage, new SeededRNG(battleSeed));
            const ally = teams.allyTeam.map(u => u.clone());
            if (!ally.length) continue;
            GlobalStore.set('battleHasZhang', ally.some(u => u.isZhang));
            const res = runWholeBattle(ally, teams.enemyTeam, battleSeed, true, enemyHex ? { enemyHex } : null);
            // V1.22.1：只有第3/6关拆变体桶——第4关等也带宋青书旗标，拆了页面侧没有对应格子（831 崩批根因）
            // 2026-11-21：第6关加入三渡/常规分桶
            const a = (stage === 3 || stage === 8) ? variants[variantBucket(teams.enemyTeam, stage)] : variants['标准'];
            a.runs++;
            if (!res.winner) a.draws++;
            else if (res.winner === '明教') a.wins++;
            const meInit = unitBy(teams.allyTeam, u => u.isXiaoZhaoSister);
            const me = meInit ? finalUnitOf(res.ally, meInit.uid) : null;
            if (me && me.alive) a.sumSurv++;
        }
    } finally {
        globalThis.MING_ABLATION = null;   // 臂间隔离，不泄漏进其他 job
        globalThis.SKILL_ABLATION = null;
        if (patched) restoreAblationData();   // 参数臂还原，防串进下一个 job
    }
    const out = {};
    for (const [v, a] of Object.entries(variants)) if (a.runs > 0) out[v] = a;
    return { stage, variants: out };
}

self.onmessage = (e) => {
    const { jobId, kind } = e.data;
    eventBus.resetErrorTracker(); // 每 job 独立统计 hook 运行时错误（无 DOM 环境唯一可见通道）
    try {
        let result;
        if (kind === 'balance') {
            const { ai, ei, allyRole, enemyRole, rounds, positions, hexEnabled, masterSeed, enemyHex, pairedSeed } = e.data;
            let wins = 0;
            for (let i = 0; i < rounds; i++) {
                // 2026-11-01：pairedSeed=true 时去掉 ai 分量 —— 同一 (ei,i) 下四个职业共用同一批基底种子，
                //   只换第 6 弹性格的职业，Δ 更干净（109 职业平衡用）。不传则维持原来按 ai 分流。
                const seed = masterSeed + (pairedSeed ? 0 : ai * 100000) + ei * 10000 + i * 7919;
                // V1.28.0：明教/六派各自独立随机流建队——原来两条 buildTeam 共用同一 rng，
                //   明教第6人换职业 → 抽数不同 → 六派整队面板跟着变，职业平衡测成了「两队一起变」。
                const allyTeam = buildTeam(allyRole, CAMP_TYPES.ALLY, positions, new SeededRNG(mixSeed(seed, 'ally')));
                const enemyTeam = buildTeam(enemyRole, CAMP_TYPES.ENEMY, positions, new SeededRNG(mixSeed(seed, 'enemy')));
                const r = runBalanceJob(allyTeam, enemyTeam, seed, hexEnabled, !!enemyHex);
                flushBattleEvents();
                // 状态已并入 unit.state，随对局对象 GC，无需清理（18-elite-state 已废弃）
                if (r.winner === '明教') wins++;
            }
            result = { wins };
        } else if (kind === 'roleMix') {
            const { role, allyCount, runs, masterSeed, positions, hexEnabled, enemyHex } = e.data;
            result = runRoleMixJob({ role, allyCount, runs, masterSeed, positions, hexEnabled: !!hexEnabled, enemyHex: !!enemyHex });
        } else if (kind === 'elite') {
            const { stage, seed, runs, startIndex, enemyHex } = e.data;
            result = runEliteStageJob(stage, seed, runs, startIndex || 0, !!enemyHex);
        } else if (kind === 'soloElite') {
            const { stage, seed, runs, elite, startIndex, enemyHex } = e.data;
            result = runSoloEliteJob(stage, seed, runs, elite, startIndex || 0, !!enemyHex);
        } else if (kind === 'energyAB') {
            const { stage, seed, runs, elite, weakUnit, career, startIndex, enemyHex, armGeneric, fourArm } = e.data;
            result = runEnergyCompareJob({
                stage, seed, runs, elite: elite || null,
                weakUnit: weakUnit || null, career: career || null,
                startIndex: startIndex || 0, enemyHex: !!enemyHex, armGeneric: !!armGeneric, fourArm: !!fourArm
            });
        } else if (kind === 'noElite') {
            const { stage, seed, runs, startIndex, enemyHex } = e.data;
            result = runNoEliteJob(stage, seed, runs, startIndex || 0, !!enemyHex);
        } else if (kind === 'variant') {
            const { stage, seed, runs, startIndex, enemyHex } = e.data;
            result = runVariantJob(stage, seed, runs, startIndex || 0, !!enemyHex);
        } else if (kind === 'weakElite') {
            const { stage, seed, runs, elite, side, arm, startIndex, enemyHex } = e.data;
            result = runWeakEliteJob(stage, seed, runs, elite, side, arm, startIndex || 0, !!enemyHex);
        } else if (kind === 'unitAB') {
            const { stage, seed, runs, elite, side, startIndex, enemyHex } = e.data;
            result = runUnitABJob(stage, seed, runs, elite, side, startIndex || 0, !!enemyHex);
        } else if (kind === 'weakContrib') {
            const { stage, seed, runs, elite, side, arm, probes, startIndex, enemyHex } = e.data;
            result = runWeakContribJob(stage, seed, runs, elite, side, arm, probes, startIndex || 0, !!enemyHex);
        } else if (kind === 'templateAB') {
            // V1.24.3 修：851 传的 forceXiaoZhao 在这里被丢掉 → 姊妹都退化成默认「小昭」，
            //   形态技（蛛变/飞天/永久海克斯/乾坤）全不生效，两行数据一模一样且双双垫底。
            const { aUnits, bUnits, cand, runs, startIndex, forceXiaoZhao } = e.data;
            result = runTemplateABJob({ aUnits, bUnits, cand, runs, startIndex: startIndex || 0, forceXiaoZhao: forceXiaoZhao || null });
        } else if (kind === 'stageAB') {
            const { stage, mode, allyUnits, cand, runs, startIndex, enemyHex } = e.data;
            result = runStageABJob({
                stage, mode, allyUnits, cand, runs,
                startIndex: startIndex || 0, enemyHex: !!enemyHex
            });
        } else if (kind === 'stats') {
            const { stage, seed, runs, hexEnabled, enemyHex } = e.data;
            result = runStatsStageJob(stage, seed, runs, !!hexEnabled, !!enemyHex);
        } else if (kind === 'hex') {
            const { stage, seed, runs, preferredBuffs, startIndex, lineupMode, enemyHex } = e.data;
            result = runHexStageJob(stage, seed, runs, preferredBuffs, startIndex || 0, lineupMode || 'normal', !!enemyHex);
        } else if (kind === 'random') {
            const { size, seed, startIndex, runs, hexEnabled, enemyHex } = e.data;
            result = runRandomJob(size, seed, startIndex || 0, runs, !!hexEnabled, !!enemyHex);
        } else if (kind === 'paired') {
            const { size, seed, startIndex, runs, hexEnabled, enemyHex } = e.data;
            result = runPairedJob(size, seed, startIndex || 0, runs, !!hexEnabled, !!enemyHex);
        } else if (kind === 'ablation') {
            const { stage, seed, runs, flags, startIndex, enemyHex, patches } = e.data;
            result = runAblationJob(stage, seed, runs, flags || {}, startIndex || 0, !!enemyHex, patches || null, e.data.gates || null);
        } else if (kind === 'baseline') {
            const { stage, seed, runs, cfgA, cfgB, hexEnabled, enemyHex } = e.data;
            result = runBaselineStageJob(stage, seed, runs, cfgA, cfgB, !!hexEnabled, !!enemyHex);
        } else {
            throw new Error(`未知 worker kind: ${kind}`);
        }
        const hookErrors = eventBus.getErrorCount();
        self.postMessage({
            jobId, ok: true, result,
            hookErrors,
            hookErrorSamples: hookErrors ? eventBus.getRecentErrors().slice(-5) : []
        });
    } catch (err) {
        self.postMessage({ jobId, ok: false, error: String(err && err.stack || err) });
    }
};