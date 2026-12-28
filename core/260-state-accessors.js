// core/260-state-accessors.js — 高频 state._ 字段的统一语义读写入口（线B-1）
// 预估字节数：约 3 KB
// V1.0.0 | 2026-12-28 线B-1：把 _originalPos/_permShield/_shield/_permanentBuffs/_baseMaxHp/_baseAtk/_baseDef/
//   _isLinkAttack/_butterflyHost/_hlsCharging 收进统一 helper；底层字段名不变，兼容快照/回放/旧模块。
export const VER = 'core/260-state-accessors.js V1.0.0';
const S = u => (u && u.state) || null;
const GET = (key, def) => (u) => { const s = S(u); return s && s[key] !== undefined ? s[key] : def; };
const SET = (key) => (u, v) => { const s = S(u); if (s) s[key] = v; return v; };
export const getStateOriginalPos = GET('_originalPos', undefined);
export const setStateOriginalPos = SET('_originalPos');
export const getStatePermShield = GET('_permShield', 0);
export const setStatePermShield = SET('_permShield');
export const getStateShield = GET('_shield', 0);
export const setStateShield = SET('_shield');
export const getStatePermanentBuffs = GET('_permanentBuffs', undefined);
export const setStatePermanentBuffs = SET('_permanentBuffs');
export const getStateBaseMaxHp = GET('_baseMaxHp', undefined);
export const setStateBaseMaxHp = SET('_baseMaxHp');
export const getStateBaseAtk = GET('_baseAtk', undefined);
export const setStateBaseAtk = SET('_baseAtk');
export const getStateBaseDef = GET('_baseDef', undefined);
export const setStateBaseDef = SET('_baseDef');
export const isStateLinkAttack = (u) => !!GET('_isLinkAttack', false)(u);
export const setStateLinkAttack = SET('_isLinkAttack');
export const getStateButterflyHost = GET('_butterflyHost', null);
export const setStateButterflyHost = SET('_butterflyHost');
export const getStateHlsCharging = GET('_hlsCharging', 0);
export const setStateHlsCharging = SET('_hlsCharging');
