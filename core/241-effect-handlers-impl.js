// core/241-effect-handlers-impl.js — 内置 Effect Handler 兼容入口（按族已拆 251~254）
// 预估字节数：约 0.7 KB（684 字节）
// V1.1.0 | 2026-12-25 按效果族拆为 core/251 计算修饰器 / 252 吸血回血 / 253 战斗效果 / 254 回合属性；本文件保留同名导出并触发注册
export const VER = 'core/241-effect-handlers-impl.js V1.1.0';
import './251-effect-calc-modifiers.js';
import './252-effect-heal-handlers.js';
import './253-effect-combat-handlers.js';
import './254-effect-round-handlers.js';
export { healModReasons, setAllDamageLeechHook } from './252-effect-heal-handlers.js';
export { resolveRoundStatGrants } from './254-effect-round-handlers.js';
