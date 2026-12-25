// core/240-effect-registry.js — 结算效果/计算修饰器契约与注册表（从 core/217 拆出）
// 预估字节数：约 2.7 KB（2759 字节）
// V1.0.0 | 2026-12-25 从 core/217-effect-handlers.js 拆出注册面与契约校验，实现层在 core/241
import { EFFECT_TYPES } from '../infra/101-event-bus.js';

export const VER = 'core/240-effect-registry.js V1.0.0';

const effectHandlers = new Map();

export function registerEffectHandler(type, handler) {
    const errors = validateEffectHandlerContract(type, handler);
    if (errors.length > 0) {
        throw new Error(`[16effect-handlers] 契约校验失败: ${errors.join('; ')}`);
    }
    effectHandlers.set(type, handler);
}

export function validateEffectHandlerContract(type, handler) {
    const errors = [];
    if (!type || typeof type !== 'string') {
        errors.push('type 必须是非空字符串');
    }
    if (typeof handler !== 'function') {
        errors.push('handler 必须是函数');
    }
    return errors;
}

export const EFFECT_HANDLER_CONTRACTS = Object.freeze({
    [EFFECT_TYPES.BONUS_DMG]: { requiredFields: ['target', 'value'] },
    [EFFECT_TYPES.LEECH]: { requiredFields: ['source', 'value'] },
    [EFFECT_TYPES.HEAL]: { requiredFields: ['source', 'value'] },
    [EFFECT_TYPES.SPLASH]: { requiredFields: ['targets', 'value'] },
    [EFFECT_TYPES.REBOUND]: { requiredFields: ['target', 'value'] },
    [EFFECT_TYPES.STAT_CHANGE]: { requiredFields: ['target', 'field', 'delta'] },
    [EFFECT_TYPES.EXECUTE]: { requiredFields: ['target'] },
    [EFFECT_TYPES.CLAW_CHAIN]: { requiredFields: ['target', 'hits'] },
});

export function validateDeclarationFields(type, decl) {
    const contract = EFFECT_HANDLER_CONTRACTS[type];
    if (!contract) return null;
    return contract.requiredFields.filter(f => decl[f] === undefined || decl[f] === null);
}

export const CALC_MODIFIER_CONTRACTS = Object.freeze({
    [EFFECT_TYPES.BREAK_DEF]: { requiredFields: ['value'] },
    [EFFECT_TYPES.IGNORE_DEF]: { requiredFields: ['value'] },
    [EFFECT_TYPES.BONUS_DMG]: { requiredFields: ['value'] },
    [EFFECT_TYPES.DMG_MULTIPLIER]: { requiredFields: ['value'] },
    [EFFECT_TYPES.DMG_REDUCTION]: { requiredFields: ['value'] },
});

export function validateCalcModifierFields(type, decl) {
    const contract = CALC_MODIFIER_CONTRACTS[type];
    if (!contract) return null;
    return contract.requiredFields.filter(f => decl[f] === undefined || decl[f] === null);
}

export function getEffectHandler(type) {
    if (!effectHandlers.has(type)) {
        console.warn(`[16effect-handlers] 未注册的结算类型: ${type}`);
        return null;
    }
    return effectHandlers.get(type);
}

export function hasEffectHandler(type) {
    return effectHandlers.has(type);
}
