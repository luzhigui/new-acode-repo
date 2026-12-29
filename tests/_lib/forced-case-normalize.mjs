#!/usr/bin/env node
export const VER = 'tests/_lib/forced-case-normalize.mjs V1.1.1';
// V1.1.1：补收 forceSoloWeakElite（infra/112 已登记 BOOLEAN|nullable，主代码 364-ming-team-builder.js:145 读 === true，
//         8017 会写 true）——此前漏收导致 normalizeForces 抛「未登记强制开关」、resetForces 不复位该键，
//         rules-replay / fact-emission-census 跨场可能带着上一场的「弱精英单挑」跑下一场。
export const FORCE_KEYS = ['forceXiaoZhao', 'forceXieXun', 'forceWei',
    'forceZhang', 'forceHanLiSa', 'forcePang', 'forceWeakElite', 'forceMingUnit', 'forceSectUnit', 'forceSoloWeakElite'];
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
    forceSoloWeakElite: false,   // BOOLEAN|nullable ⇒ 主代码按 === true 判，false 即关闭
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
