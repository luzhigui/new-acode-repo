#!/usr/bin/env node
export const VER = 'tests/_lib/forced-case-normalize.mjs V1.1.0';
export const FORCE_KEYS = ['forceXiaoZhao', 'forceXieXun', 'forceWei',
    'forceZhang', 'forceHanLiSa', 'forcePang', 'forceWeakElite', 'forceMingUnit', 'forceSectUnit'];
export function normalizeForces(entry) {
    return collect(entry, {});
}
export function forcesOfEntry(entry) {
    return collect(entry, null);
}
export const RESET_VALUE = {
    forceHanLiSa: false,
    forceMingUnit: null,     // string 型 ⇒ 空值是 null，不是 false、也不是 ''（'' 会被当成「强制空名」）
    forcePang: false,
    forceSectUnit: null,
    forceWei: false,
    forceXiaoZhao: false,    // BOOLEAN|STRING 双型 ⇒ 用 false 复位（'sister'/'brother' 才是真值）
    forceXieXun: false,
    forceZhang: false,
    forceWeakElite: null,
};
export function resetForces(GlobalStore) {
    for (const k of FORCE_KEYS) GlobalStore.set(k, RESET_VALUE[k]);
}
function collect(entry, empty) {
    const out = {};
    if (entry && entry.force) out.forceXiaoZhao = entry.force;
    if (entry && entry.forces) {
        for (const [k, v] of Object.entries(entry.forces)) {
            if (!FORCE_KEYS.includes(k)) {
                throw new Error(
                    "定向覆盖场次用了未登记的强制开关 '" + k + "'（白名单：" + FORCE_KEYS.join(', ') + "）"
                );
            }
            out[k] = v;
        }
    }
    return Object.keys(out).length ? out : empty;
}
