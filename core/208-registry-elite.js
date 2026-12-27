// 回合钩子注册面四件套（core/210 英雄特判收口，老板批）：
// 预估字节数：约 4.0 KB（4127 字节）
export const VER = 'core/208-registry-elite.js V7.9.0';
import { STATE_TRANSITION_TYPES } from '../infra/106-battle-enums.js';

const eliteRegistry = new Map();

// 注册精英组件工厂：name=角色名，factory 返回 { register }
export function registerElite(name, factory) {
    eliteRegistry.set(name, factory);
}

export function getEliteFactories() {
    return eliteRegistry;
}

// —— ① 回合组件标记：factoryName → camp ——
// 标记为回合组件的工厂：prepareRoundStart 的工厂循环对「该 camp 的同名存活单位」
// 每轮实例化一次、每个同名单位都 register、实例保留供主循环相位调度（不收 declarations）。
// 原小昭·姊/妹特判分支的泛化。
const roundComponentNames = new Map();
export function registerRoundComponent(factoryName, camp, factory) {
    roundComponentNames.set(factoryName, camp);
    if (typeof factory === 'function') eliteRegistry.set(factoryName, factory);   // 2026-12-27：回合组件工厂随标记一并登记，不再另走 registerElite
}
export function getRoundComponentNames() { return roundComponentNames; }

// —— ② 回合开始 buff 变换器：buffKey → (buff, rng, A, B) => buff ——
// prepareRoundStart 对 activeBuffs 逐个过变换器（同位置同条件画 rng，序与旧内联版一致）。
// 原小昭 hexEnhance 圣火令重画覆盖行列的泛化。
const buffRoundTransformers = new Map();
export function registerBuffRoundTransformer(buffKey, fn) { buffRoundTransformers.set(buffKey, fn); }
export function getBuffRoundTransformers() { return buffRoundTransformers; }

// —— ③ 搭档连线：[nameA, nameB] 对 ——
// 回合开始时双方在场则互写 _linkedPartnerUid。原宋青书×周芷若、鹿杖客×鹤笔翁
// 内连线的泛化（原版仅扫敌方 B，消费方保持）。
const linkPartnerPairs = [];
export function registerLinkPartners(nameA, nameB) { linkPartnerPairs.push([nameA, nameB]); }
export function getLinkPartnerPairs() { return linkPartnerPairs; }

// —— ⑤ 圣火令增强判定：modules 侧注册「圣火令何时算被增强」（(A) => boolean）——
//   原小昭姊在场判定的泛化：数值加成（applyHolyFlameBonus 的第三参）与行列重画（buff 变换器）
//   两处消费同一语义，注册面只有一份。
const holyFlameEnhancers = [];
export function registerHolyFlameEnhancer(fn) { holyFlameEnhancers.push(fn); }
export function isHolyFlameEnhanced(A) { return holyFlameEnhancers.some(fn => fn(A)); }

// —— ④ 状态迁移声明分发：declType → { deferred, dispatch(comps, decl, A, B, log) } ——
// 主循环消费 _pendingStateTransitions 时的通用路由：deferred 的攒到下回合/回合末，
// 即时的当场执行。dispatch 闭包住在对应英雄的模块里（组件方法签名各异，闭包负责适配）。
// 原 butterflyAttach/Return、spiderFly/Descend 的 sisterComp/brotherComp if-else 链泛化。
const stateTransitionSpecs = new Map();
const VALID_STATE_TRANSITIONS = new Set(Object.values(STATE_TRANSITION_TYPES));
export function registerStateTransition(declType, spec) {
    if (!VALID_STATE_TRANSITIONS.has(declType)) throw new Error(`[core/208] 未登记的状态迁移类型 "${declType}"（须在 infra/114 STATE_TRANSITION_TYPES 声明）`);
    stateTransitionSpecs.set(declType, spec);
}
export function getStateTransitionSpec(declType) { return stateTransitionSpecs.get(declType) || null; }

// —— ⑥ 每回合重挂钩子：模块顶层注册 fn，core/210 每回合 eventBus.clearAll() 后逐个调用一次 ——
//   模块里挂全局 eventBus/结算钩子（如飞行·猎杀成长）必须走这里：顶层直接挂会在第一回合 clearAll 后失效。
const roundHooks = [];
export function registerRoundHook(fn) { roundHooks.push(fn); }
export function getRoundHooks() { return roundHooks; }

// —— ⑦ 行动门禁跳过钩子：gateCode → fn(unit, ctx) ——
// core/209 等核心流程遇到门禁跳过时调用，角色成长/播报规则由 modules 侧注册，避免 core 点名角色。
const actionSkipHooks = new Map();
export function registerActionSkipHook(code, fn) {
    if (!code || typeof fn !== 'function') return;
    if (!actionSkipHooks.has(code)) actionSkipHooks.set(code, []);
    actionSkipHooks.get(code).push(fn);
}
export function getActionSkipHooks(code) { return actionSkipHooks.get(code) || []; }

// —— ⑧ 闪避附加效果钩子：effectType → fn(decl, ctx) ——
// core/231 resolveDodgeEffects 处理通用 REBOUND/STUN 后，把其余声明类型交回 modules 注册的实现；
// 角色专属闪避收益（如韦一笑 WEI_HEAL）住在各自模块，core 不再点名角色或数值字段。
const dodgeEffectHandlers = new Map();
export function registerDodgeEffectHandler(type, fn) {
    if (!type || typeof fn !== 'function') return;
    dodgeEffectHandlers.set(type, fn);
}
export function getDodgeEffectHandler(type) { return dodgeEffectHandlers.get(type) || null; }

// —— ⑨ 击杀圣火令掉落修饰钩子：fn({ unit, target, stage, baseRate, A, B }) → { multiplier?, guaranteed?, firstKillKey? } ——
// core/212 只负责 RNG 与掉落实落；角色专属掉落参数（如 holyTokenLuck/武学奇才必掉）由 modules 注册，避免 core 点名 buff/角色。
const tokenDropModifiers = [];
export function registerTokenDropModifier(fn) { if (typeof fn === 'function') tokenDropModifiers.push(fn); }
export function getTokenDropModifiers() { return tokenDropModifiers; }