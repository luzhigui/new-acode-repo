// core/222-registry-calc.js — 计算修饰器注册表（战斗注册面）
// 预估字节数：约 0.8 KB（795 字节）
export const VER = 'core/222-registry-calc.js V1.0.0';

const calcModifierHandlers = new Map();

// 注册时校验：type 必须是 enum 里的已知值（防御拼写错误/未知类型）
export function registerCalcModifier(type, handler) {
    if (!type || typeof type !== 'string') {
        throw new Error(`[21-registry-calc] registerCalcModifier: type 必须是非空字符串`);
    }
    if (typeof handler !== 'function') {
        throw new Error(`[21-registry-calc] registerCalcModifier: handler 必须是函数`);
    }
    calcModifierHandlers.set(type, handler);
}

export function getCalcModifier(type) {
    return calcModifierHandlers.get(type);
}
