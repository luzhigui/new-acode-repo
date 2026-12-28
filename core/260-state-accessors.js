// core/260-state-accessors.js — 兼容壳（Q6 起实现已并入 core/218-state-keys.js）
// 预估字节数：约 0.7 KB（724 字节）
// V2.0.0 | 2026-12-28 Q6：不再平行维护 accessor，只 re-export 218
export {
    getStateOriginalPos, setStateOriginalPos, getStatePermShield, setStatePermShield,
    getStateShield, setStateShield, getStatePermanentBuffs, setStatePermanentBuffs,
    getStateBaseMaxHp, setStateBaseMaxHp, getStateBaseAtk, setStateBaseAtk,
    getStateBaseDef, setStateBaseDef, isStateLinkAttack, setStateLinkAttack,
    getStateButterflyHost, setStateButterflyHost, getStateHlsCharging, setStateHlsCharging
} from './218-state-keys.js';
export const VER = 'core/260-state-accessors.js V2.0.0';
