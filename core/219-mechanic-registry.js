// core/219-mechanic-registry.js — 机制注册表（type → handler）+ 海克斯执行器注册面（原则2 单一执行器）
// 预估字节数：约 15.5 KB（约 15850 字节）
// V1.11.0 | 2026-12-30 P0 核心去角色化（第二批）：新增回血事实写后钩子 / 回血原因提供器注册面
export const VER = 'core/219-mechanic-registry.js V1.14.0';
// V1.14.0 | 2027-01-02 第十九批：新增空中/飞行形态提供者（flightState）与行动后仍可闪避提供者（alwaysDodge）注册面，core 不再直读 _flyMode/_spiderFlying 或点名 alwaysDodge
// V1.13.1 | 2027-01-02 第十八批：新增附身宿主提供者 / 回合收尾插播窗口钩子注册面（core 不点名 _butterflyHost / _hlsCharging）
// V1.13.0 | 2027-01-01 P0 第四批 + 第十七批：新增免疫护罩消费/装袋捕获/易伤倍率/行动门禁/maxHp 基数锁/回血阶段减疗与原因 钩子注册面
// V1.12.0 | 2027-01-01 P0 第三批：关系施加者/命中修正/双修职业/海克斯豁免/回血乘数/致命归因/被攻击扣层/选敌状态 钩子注册面
// V1.11.0 | 2026-12-30 P0 核心去角色化（第二批）：新增回血事实写后钩子 / 回血原因提供器注册面
// V1.10.0 | 2026-12-30 P0 核心去角色化：新增冻结徽章提供器 / PASS 事实补注 / 首友方回合需求钩子注册面
// V1.9.0 | 2026-12-24 新增 damageAbsorbHook 承伤代挡钩子注册面（九阳援护等由模块注册）

// 机制注册表：type → 处理器（须提供 install）
// 第三方/数据驱动机制在 modules/331 等上层注册，core 只在 15 查表调用 install
const mechanicHandlers = new Map();

export function registerMechanicHandler(type, handler) {
    if (!type || typeof type !== 'string') {
        throw new Error(`[18mechanic-registry] registerMechanicHandler: type 必须是非空字符串`);
    }
    if (!handler || typeof handler.install !== 'function') {
        throw new Error(`[18mechanic-registry] registerMechanicHandler: 机制 "${type}" 的 handler 必须提供 install() 方法`);
    }
    mechanicHandlers.set(type, handler);
}

export function hasMechanicHandler(type) {
    return mechanicHandlers.has(type);
}

// 取 handler 描述符（含可选 fields 字段契约），供 core/216 安装期校验；未注册返回 undefined
export function getMechanicHandler(type) {
    return mechanicHandlers.get(type);
}

// 按 type 安装机制，未注册返回 false。decl = 触发本次安装的声明对象（可选），
// 供 handler 读取自己的参数，避免回 gameData 反查。
// install 内部报错直接向上抛（本函数只在战斗安装期被调用，core/216 安装期校验已先于此处跑过）：
// 机制装坏了必须开局就炸，不允许 console.error 吞掉后机制静默缺失。
export function installMechanicByType(eventBus, type, A, B, log, decl) {
    const handler = mechanicHandlers.get(type);
    if (!handler) return false;
    handler.install({ eventBus, A, B, log, decl });
    return true;
}

// ═══════════════════════════════════════════════════════════════
// 海克斯执行器注册面（架构终态蓝图「原则 2 单一执行器」）
//   两处旧硬编码清单迁到这里，core/210 与 core/204 不再点名具体海克斯：
//   1) 回合团队加成 applier：core/210 applyTeamRoundBuffs 只按 Map 顺序遍历本表逐个执行；
//      新增团队海克斯/阵营加成 → 在模块侧 registerTeamRoundBuffApplier(key, fn)，不改 210。
//      顺序 = 注册顺序（core/204 先加载先生效），既有 5 条顺序与旧硬编码一致：
//      圣火令 → 严阵以待 → carry → 背水一战 → 众志成城。
//   2) buff 效果装配器：core/204 installBuffMechanics 按 content buffs[*].effects 查本表调用 install(eventBus)；
//      新增声明化 buff 效果 → 在模块侧 registerBuffEffectInstaller(effectName, installFn)，不改 204。
//   两个 register* 都是幂等覆盖（同 key 后注册者替换前注册者），调用时机 = 模块求值期（顶层）。
// ═══════════════════════════════════════════════════════════════

// 回合团队加成 applier 表：key（仅作命名/去重，通常为 BUFF_TYPES.*）→ fn(unit, team, buffs, env)
//   env = { state, log, isAlly, hasSister }；applier 自己判自己对应的 buff 是否在场，不在场直接 return。
const teamRoundBuffAppliers = new Map();

export function registerTeamRoundBuffApplier(key, fn) {
    if (!key || typeof key !== 'string') {
        throw new Error('[219-registry] registerTeamRoundBuffApplier: key 必须是非空字符串');
    }
    if (typeof fn !== 'function') {
        throw new Error(`[219-registry] registerTeamRoundBuffApplier: 团队加成 "${key}" 的 applier 必须是函数`);
    }
    teamRoundBuffAppliers.set(key, fn);
}

// 按注册顺序返回全部 applier（新数组，供 core/210 遍历；遍历期间注册的新 applier 不影响当次快照）
export function getTeamRoundBuffAppliers() {
    return Array.from(teamRoundBuffAppliers.values());
}

export function hasTeamRoundBuffApplier(key) {
    return teamRoundBuffAppliers.has(key);
}

// buff 效果装配器表：effectName（content buffs[*].effects 里的字符串）→ fn(eventBus)
const buffEffectInstallers = new Map();

export function registerBuffEffectInstaller(effectName, installFn) {
    if (!effectName || typeof effectName !== 'string') {
        throw new Error('[219-registry] registerBuffEffectInstaller: effectName 必须是非空字符串');
    }
    if (typeof installFn !== 'function') {
        throw new Error(`[219-registry] registerBuffEffectInstaller: buff 效果 "${effectName}" 的安装器必须是函数`);
    }
    buffEffectInstallers.set(effectName, installFn);
}

export function getBuffEffectInstaller(effectName) {
    return buffEffectInstallers.get(effectName);
}

export function hasBuffEffectInstaller(effectName) {
    return buffEffectInstallers.has(effectName);
}

// ===== 回合生命周期钩子注册面：core/210 只遍历钩子，不点名具体海克斯 =====
function _assertHookNameAndFn(key, fn, api) {
    if (!key || typeof key !== 'string') throw new Error('[219-registry] ' + api + ': key 必须是非空字符串');
    if (typeof fn !== 'function') throw new Error('[219-registry] ' + api + ': 钩子必须是函数');
}

const roundSpawnHooks = new Map();
export function registerRoundSpawnHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerRoundSpawnHook');
    roundSpawnHooks.set(key, fn);
}
export function getRoundSpawnHooks() { return Array.from(roundSpawnHooks.values()); }

const roundInstallHooks = new Map();
export function registerRoundInstallHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerRoundInstallHook');
    roundInstallHooks.set(key, fn);
}
export function getRoundInstallHooks() { return Array.from(roundInstallHooks.values()); }

const roundPrepHooks = new Map();
export function registerRoundPrepHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerRoundPrepHook');
    roundPrepHooks.set(key, fn);
}
export function getRoundPrepHooks() { return Array.from(roundPrepHooks.values()); }

const teamRoundPrepHooks = new Map();
export function registerTeamRoundPrepHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerTeamRoundPrepHook');
    teamRoundPrepHooks.set(key, fn);
}
export function getTeamRoundPrepHooks() { return Array.from(teamRoundPrepHooks.values()); }

const teamRoundUnitDebuffAppliers = new Map();
export function registerTeamRoundUnitDebuffApplier(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerTeamRoundUnitDebuffApplier');
    teamRoundUnitDebuffAppliers.set(key, fn);
}
export function getTeamRoundUnitDebuffAppliers() { return Array.from(teamRoundUnitDebuffAppliers.values()); }

const roundFactDrainHooks = new Map();
export function registerRoundFactDrainHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerRoundFactDrainHook');
    roundFactDrainHooks.set(key, fn);
}
export function getRoundFactDrainHooks() { return Array.from(roundFactDrainHooks.values()); }

const afterPassActionHooks = new Map();
export function registerAfterPassActionHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerAfterPassActionHook');
    afterPassActionHooks.set(key, fn);
}
export function getAfterPassActionHooks() { return Array.from(afterPassActionHooks.values()); }

const meleeBlockExemptHooks = new Map();
export function registerMeleeBlockExemptHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerMeleeBlockExemptHook');
    meleeBlockExemptHooks.set(key, fn);
}
export function getMeleeBlockExemptHooks() { return Array.from(meleeBlockExemptHooks.values()); }

const doubleStrikePickers = new Map();
export function registerDoubleStrikePicker(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerDoubleStrikePicker');
    doubleStrikePickers.set(key, fn);
}
export function getDoubleStrikePickers() { return Array.from(doubleStrikePickers.values()); }

const preActionWindowHooks = new Map();
export function registerPreActionWindowHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerPreActionWindowHook');
    preActionWindowHooks.set(key, fn);
}
export function getPreActionWindowHooks() { return Array.from(preActionWindowHooks.values()); }

const postActionWindowHooks = new Map();
export function registerPostActionWindowHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerPostActionWindowHook');
    postActionWindowHooks.set(key, fn);
}
export function getPostActionWindowHooks() { return Array.from(postActionWindowHooks.values()); }

const buffStatHooks = new Map();
export function registerBuffStatHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerBuffStatHook');
    buffStatHooks.set(key, fn);
}
export function getBuffStatHooks() { return Array.from(buffStatHooks.values()); }

const damageAbsorbHooks = new Map();
export function registerDamageAbsorbHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerDamageAbsorbHook');
    damageAbsorbHooks.set(key, fn);
}
export function getDamageAbsorbHooks() { return Array.from(damageAbsorbHooks.values()); }

// 冻结徽章提供器：每步 frozenValues 只向模块取状态徽章，core 不点名具体角色效果
const frozenBadgeProviders = new Map();
export function registerFrozenBadgeProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerFrozenBadgeProvider');
    frozenBadgeProviders.set(key, fn);
}
export function getFrozenBadgeProviders() { return Array.from(frozenBadgeProviders.values()); }

// PASS 动作事实补注钩子：休息/被遮挡等 PASS 行由模块补自己的展示后缀或清理一次性便签
const passFactAugmentHooks = new Map();
export function registerPassFactAugmentHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerPassFactAugmentHook');
    passFactAugmentHooks.set(key, fn);
}
export function getPassFactAugmentHooks() { return Array.from(passFactAugmentHooks.values()); }

// 回血事实写后钩子：HEAL factData 写完后由模块清理自己的 一次性展示便签
const healFactWriteHooks = new Map();
export function registerHealFactWriteHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerHealFactWriteHook');
    healFactWriteHooks.set(key, fn);
}
export function getHealFactWriteHooks() { return Array.from(healFactWriteHooks.values()); }

// 回血原因提供器：healModReasons 只收集模块声明的原因文本，不点名具体效果实例
const healModReasonProviders = new Map();
export function registerHealModReasonProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerHealModReasonProvider');
    healModReasonProviders.set(key, fn);
}
export function getHealModReasonProviders() { return Array.from(healModReasonProviders.values()); }

// 首个友方回合相位需求钩子：角色组件自己声明“本回合还需要再跑一次 onFirstAllyTurn”
const firstAllyTurnNeedHooks = new Map();
export function registerFirstAllyTurnNeedHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerFirstAllyTurnNeedHook');
    firstAllyTurnNeedHooks.set(key, fn);
}
export function getFirstAllyTurnNeedHooks() { return Array.from(firstAllyTurnNeedHooks.values()); }

// ===== P0 第三批：角色机制查询/拦截钩子（core 不点名具体效果实例） =====
// 关系施加者覆盖：被策反/魅惑类机制由模块返回施加者 uid（core 保留 _charmedBy 原语）
const relationOverrideProviders = new Map();
export function registerRelationOverrideProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerRelationOverrideProvider');
    relationOverrideProviders.set(key, fn);
}
export function getRelationOverrideProviders() { return Array.from(relationOverrideProviders.values()); }

// 命中率修正：返回 { label, value } 或数组（value 为百分点，正=更易未命中，负=更易命中）
const missChanceModifierProviders = new Map();
export function registerMissChanceModifierProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerMissChanceModifierProvider');
    missChanceModifierProviders.set(key, fn);
}
export function getMissChanceModifierProviders() { return Array.from(missChanceModifierProviders.values()); }

// 额外职业能力：返回角色职业数组（两仪双修等）
const combatSchoolProviders = new Map();
export function registerCombatSchoolProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerCombatSchoolProvider');
    combatSchoolProviders.set(key, fn);
}
export function getCombatSchoolProviders() { return Array.from(combatSchoolProviders.values()); }

// 团队海克斯豁免：返回 true 表示该单位不吃团队海克斯
const teamHexExcludedProviders = new Map();
export function registerTeamHexExcludedProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerTeamHexExcludedProvider');
    teamHexExcludedProviders.set(key, fn);
}
export function getTeamHexExcludedProviders() { return Array.from(teamHexExcludedProviders.values()); }

// 回血独立乘数（截脉/反伤抑疗等各自打折）：返回乘数或乘数数组
const healMultiplierProviders = new Map();
export function registerHealMultiplierProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerHealMultiplierProvider');
    healMultiplierProviders.set(key, fn);
}
export function getHealMultiplierProviders() { return Array.from(healMultiplierProviders.values()); }

// 回血统一减疗旗（拼命弟子禁疗走 CONFIG.HEAL_REDUCE_MULT，与寒毒共用同一次系数）：返回布尔
const healReduceFlagProviders = new Map();
export function registerHealReduceFlagProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerHealReduceFlagProvider');
    healReduceFlagProviders.set(key, fn);
}
export function getHealReduceFlagProviders() { return Array.from(healReduceFlagProviders.values()); }

// 致命一击归因钩子：血从 >0 被打到 ≤0 且有 source 时回调 (target, { source, oldVal, damageType })
const lethalBlowHooks = new Map();
export function registerLethalBlowHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerLethalBlowHook');
    lethalBlowHooks.set(key, fn);
}
export function getLethalBlowHooks() { return Array.from(lethalBlowHooks.values()); }

// 被攻击扣层钩子：每次敌方攻击入口先 peek(target) 判层，未命中判定后再 consume(target)
const attackAttemptHooks = new Map();
export function registerAttackAttemptHook(key, hooks) {
    if (!key || typeof key !== 'string') throw new Error('[219-registry] registerAttackAttemptHook: key 必须是非空字符串');
    if (!hooks || typeof hooks.peek !== 'function' || typeof hooks.consume !== 'function') {
        throw new Error(`[219-registry] registerAttackAttemptHook: "${key}" 必须提供 peek/consume`);
    }
    attackAttemptHooks.set(key, hooks);
}
export function getAttackAttemptHooks() { return Array.from(attackAttemptHooks.values()); }

// 选敌规则状态探针：模块返回 { pointLockOnCd, healReduced } 等布尔状态，core/207 不点名具体效果实例
const targetRuleStateProviders = new Map();
export function registerTargetRuleStateProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerTargetRuleStateProvider');
    targetRuleStateProviders.set(key, fn);
}
export function getTargetRuleStateProviders() { return Array.from(targetRuleStateProviders.values()); }

// 免疫护罩消费钩子：攻击保底 / 溅射遇到护罩时由模块接管；返回 null 表示不适用
const immuneShieldConsumeHooks = new Map();
export function registerImmuneShieldConsumeHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerImmuneShieldConsumeHook');
    immuneShieldConsumeHooks.set(key, fn);
}
export function getImmuneShieldConsumeHooks() { return Array.from(immuneShieldConsumeHooks.values()); }

// 袋中捕获判据提供者：模块返回 true 表示 unit 被关押中（core/245 isInBag 不点名具体效果实例）
const capturedUnitProviders = new Map();
export function registerCapturedUnitProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerCapturedUnitProvider');
    capturedUnitProviders.set(key, fn);
}
export function getCapturedUnitProviders() { return Array.from(capturedUnitProviders.values()); }

// 受到伤害倍率提供者：返回 { label, value } 或数组；value > 1 时生效
const damageTakenMultiplierProviders = new Map();
export function registerDamageTakenMultiplierProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerDamageTakenMultiplierProvider');
    damageTakenMultiplierProviders.set(key, fn);
}
export function getDamageTakenMultiplierProviders() { return Array.from(damageTakenMultiplierProviders.values()); }

// 行动门禁提供者：返回 { code, label } 或 null（如潜伏）
const actionGateProviders = new Map();
export function registerActionGateProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerActionGateProvider');
    actionGateProviders.set(key, fn);
}
export function getActionGateProviders() { return Array.from(actionGateProviders.values()); }

// maxHp 基数锁提供者：返回锁值（number）或 null；core/236 不点名具体效果实例
const maxHpBaseLockProviders = new Map();
export function registerMaxHpBaseLockProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerMaxHpBaseLockProvider');
    maxHpBaseLockProviders.set(key, fn);
}
export function getMaxHpBaseLockProviders() { return Array.from(maxHpBaseLockProviders.values()); }

// 回血阶段减疗提供者（独立于寒毒/统一减疗旗，保持旧顺序）：返回布尔
const healFieldReduceProviders = new Map();
export function registerHealFieldReduceProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerHealFieldReduceProvider');
    healFieldReduceProviders.set(key, fn);
}
export function getHealFieldReduceProviders() { return Array.from(healFieldReduceProviders.values()); }

// 回血原因补充（在寒毒原因之后追加）：返回字符串/数组/null
const healFieldReasonProviders = new Map();
export function registerHealFieldReasonProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerHealFieldReasonProvider');
    healFieldReasonProviders.set(key, fn);
}
export function getHealFieldReasonProviders() { return Array.from(healFieldReasonProviders.values()); }

// 附身/共生宿主提供者：返回宿主 uid 或 null（core 不点名具体效果实例；小昭·姊蝶附身走此口）
const attachmentHostProviders = new Map();
export function registerAttachmentHostProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerAttachmentHostProvider');
    attachmentHostProviders.set(key, fn);
}
export function getAttachmentHostUid(unit) {
    if (!unit) return null;
    for (const fn of attachmentHostProviders.values()) {
        let hostUid = null;
        try { hostUid = fn(unit); } catch (e) { continue; }
        if (hostUid != null && hostUid !== '') return hostUid;
    }
    return null;
}

// 空中/飞行形态提供者：返回 { mode, spiderFlying }（core 不点名具体效果实例；flightState 由 305 注册）
const airborneStateProviders = new Map();
export function registerAirborneStateProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerAirborneStateProvider');
    airborneStateProviders.set(key, fn);
}
export function getAirborneState(unit) {
    const out = { mode: null, spiderFlying: false };
    if (!unit) return out;
    for (const fn of airborneStateProviders.values()) {
        let st = null;
        try { st = fn(unit); } catch (e) { continue; }
        if (!st || typeof st !== 'object') continue;
        if (!out.mode && st.mode) out.mode = st.mode;
        if (st.spiderFlying === true) out.spiderFlying = true;
    }
    return out;
}

// 行动后仍可闪避提供者：返回布尔（core 不点名具体效果实例；韦一笑 alwaysDodge 由 321 注册）
const alwaysDodgeProviders = new Map();
export function registerAlwaysDodgeProvider(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerAlwaysDodgeProvider');
    alwaysDodgeProviders.set(key, fn);
}
export function hasAlwaysDodgeProvider(unit) {
    if (!unit) return false;
    for (const fn of alwaysDodgeProviders.values()) {
        let hit = false;
        try { hit = !!fn(unit); } catch (e) { continue; }
        if (hit) return true;
    }
    return false;
}

// 回合收尾插播窗口钩子：fn(units, ctx) 返回 step 载荷对象或 null（如寒离飒蓄力瞄准窗口）
const roundInterludeWindowHooks = new Map();
export function registerRoundInterludeWindowHook(key, fn) {
    _assertHookNameAndFn(key, fn, 'registerRoundInterludeWindowHook');
    roundInterludeWindowHooks.set(key, fn);
}
export function getRoundInterludeWindowHooks() { return Array.from(roundInterludeWindowHooks.values()); }

// 海克斯生命周期统一登记器（3.4 收口）：业务模块只创建一个登记器并按标准生命周期登记，
// commit() 时统一写入 219 各表；底层 register* 仍保留给旧调用方与测试，顺序 = 登记顺序。
export function createLifecycleRegistrar() {
    const pending = [];
    const add = (fn, key, handler) => { pending.push(() => fn(key, handler)); };
    return {
        teamRoundBuff: (key, fn) => add(registerTeamRoundBuffApplier, key, fn),
        buffEffect: (key, fn) => add(registerBuffEffectInstaller, key, fn),
        spawn: (key, fn) => add(registerRoundSpawnHook, key, fn),
        install: (key, fn) => add(registerRoundInstallHook, key, fn),
        prep: (key, fn) => add(registerRoundPrepHook, key, fn),
        teamPrep: (key, fn) => add(registerTeamRoundPrepHook, key, fn),
        teamDebuff: (key, fn) => add(registerTeamRoundUnitDebuffApplier, key, fn),
        factDrain: (key, fn) => add(registerRoundFactDrainHook, key, fn),
        afterPass: (key, fn) => add(registerAfterPassActionHook, key, fn),
        meleeBlock: (key, fn) => add(registerMeleeBlockExemptHook, key, fn),
        buffStat: (key, fn) => add(registerBuffStatHook, key, fn),
        doubleStrike: (key, fn) => add(registerDoubleStrikePicker, key, fn),
        preAction: (key, fn) => add(registerPreActionWindowHook, key, fn),
        postAction: (key, fn) => add(registerPostActionWindowHook, key, fn),
        damageAbsorb: (key, fn) => add(registerDamageAbsorbHook, key, fn),
        frozenBadge: (key, fn) => add(registerFrozenBadgeProvider, key, fn),
        passFact: (key, fn) => add(registerPassFactAugmentHook, key, fn),
        firstAllyTurnNeed: (key, fn) => add(registerFirstAllyTurnNeedHook, key, fn),
        healFactWrite: (key, fn) => add(registerHealFactWriteHook, key, fn),
        healModReason: (key, fn) => add(registerHealModReasonProvider, key, fn),
        relationOverride: (key, fn) => add(registerRelationOverrideProvider, key, fn),
        missChanceModifier: (key, fn) => add(registerMissChanceModifierProvider, key, fn),
        combatSchool: (key, fn) => add(registerCombatSchoolProvider, key, fn),
        teamHexExcluded: (key, fn) => add(registerTeamHexExcludedProvider, key, fn),
        healMultiplier: (key, fn) => add(registerHealMultiplierProvider, key, fn),
        healReduceFlag: (key, fn) => add(registerHealReduceFlagProvider, key, fn),
        lethalBlow: (key, fn) => add(registerLethalBlowHook, key, fn),
        targetRuleState: (key, fn) => add(registerTargetRuleStateProvider, key, fn),
        immuneShieldConsume: (key, fn) => add(registerImmuneShieldConsumeHook, key, fn),
        capturedUnit: (key, fn) => add(registerCapturedUnitProvider, key, fn),
        damageTakenMultiplier: (key, fn) => add(registerDamageTakenMultiplierProvider, key, fn),
        actionGate: (key, fn) => add(registerActionGateProvider, key, fn),
        maxHpBaseLock: (key, fn) => add(registerMaxHpBaseLockProvider, key, fn),
        healFieldReduce: (key, fn) => add(registerHealFieldReduceProvider, key, fn),
        healFieldReason: (key, fn) => add(registerHealFieldReasonProvider, key, fn),
        attachmentHost: (key, fn) => add(registerAttachmentHostProvider, key, fn),
        roundInterlude: (key, fn) => add(registerRoundInterludeWindowHook, key, fn),
        airborneState: (key, fn) => add(registerAirborneStateProvider, key, fn),
        alwaysDodge: (key, fn) => add(registerAlwaysDodgeProvider, key, fn),
        commit() { for (const run of pending.splice(0)) run(); }
    };
}
