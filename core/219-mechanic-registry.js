// core/219-mechanic-registry.js — 机制注册表（type → handler）+ 海克斯执行器注册面（原则2 单一执行器）
// 预估字节数：约 14 KB（13877 字节）
// V1.11.0 | 2026-12-30 P0 核心去角色化（第二批）：新增回血事实写后钩子 / 回血原因提供器注册面
export const VER = 'core/219-mechanic-registry.js V1.11.0';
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
        commit() { for (const run of pending.splice(0)) run(); }
    };
}
