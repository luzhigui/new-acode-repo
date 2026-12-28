#!/usr/bin/env node
export const VER = 'tests/_lib/buff-state-query.mjs V1.0.0';
export function permHas(u, key) {
    return !!(u && Array.isArray(u.state && u.state._permanentBuffs)
        && u.state._permanentBuffs.some(b => b.key === key));
}
export function hasActiveBuff(side, key) {
    const arr = side && side._activeBuffs;
    return !!(arr && arr.some(b => b && b.key === key));
}
