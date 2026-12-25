// core/239-battle-runtime-context.js — 战斗/表现 RNG 与查询注册表，从 core/214 拆出
// 预估字节数：约 1.0 KB（1054 字节）
// V1.0.0 | 2026-12-24 从 core/214-battle-shared.js 拆出；set/get 同名导出保持兼容
export const VER = 'core/239-battle-runtime-context.js V1.0.0';

let _battleRng = null;
export function setBattleRng(rng) { _battleRng = rng; }
export function getBattleRng() { return _battleRng; }

// 表现 RNG：只服务台词/击杀台词这类纯表演，与战斗 RNG 独立序列。
// 由 createRoundStepper 用同一 seed 派生注入，改台词池大小不再污染战斗随机流。
// 未注入时回退到战斗 RNG，保证老调用路径不崩。
let _presentationRng = null;
export function setPresentationRng(rng) { _presentationRng = rng; }
export function getPresentationRng() { return _presentationRng || _battleRng; }

const _queries = {};
export function registerQuery(name, fn) { _queries[name] = fn; }
export function query(name, ...args) { return _queries[name] ? _queries[name](...args) : undefined; }
