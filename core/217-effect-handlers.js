// core/217-effect-handlers.js — 特效裁定器兼容入口（契约注册表在 core/240，内置实现在 core/241）
// 预估字节数：约 0.8 KB
// V7.0.0 | 2026-12-25 拆为 core/240 契约注册表 + core/241 内置实现；本文件保留全部同名导出并触发内置注册
export const VER = 'core/217-effect-handlers.js V7.0.0';
import './241-effect-handlers-impl.js';
export { registerEffectHandler, validateEffectHandlerContract, EFFECT_HANDLER_CONTRACTS, validateDeclarationFields, CALC_MODIFIER_CONTRACTS, validateCalcModifierFields, getEffectHandler, hasEffectHandler } from './240-effect-registry.js';
export { healModReasons, setAllDamageLeechHook, resolveRoundStatGrants } from './241-effect-handlers-impl.js';
