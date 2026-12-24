// core/232-unit-kind.js — 单位形态标记统一访问层（拒马/幼狮/小昭·妹），兼容旧序列化字段
// 预估字节数：约 1.4 KB（1395 字节）
// V1.0.0 | 2026-12-24 形态判定收口到 helper；isHorse/isLionCub/isXiaoZhaoBrother 旧字段保持可枚举写入，golden 快照不变
export const VER = 'core/232-unit-kind.js V1.0.0';

export const UNIT_KINDS = Object.freeze({
    NORMAL: 'normal',
    HORSE: 'horse',
    LION_CUB: 'lionCub',
    XIAO_ZHAO_BROTHER: 'xiaoZhaoBrother'
});

// 快照兼容：读取与写入都落回旧布尔字段，不新增 state key，不改变翻译层输出
export function getUnitKind(unit) {
    if (!unit) return UNIT_KINDS.NORMAL;
    if (unit.isHorse) return UNIT_KINDS.HORSE;
    if (unit.isLionCub) return UNIT_KINDS.LION_CUB;
    if (unit.isXiaoZhaoBrother) return UNIT_KINDS.XIAO_ZHAO_BROTHER;
    return UNIT_KINDS.NORMAL;
}
export function isHorseUnit(unit) { return !!(unit && unit.isHorse); }
export function isLionCubUnit(unit) { return !!(unit && unit.isLionCub); }
export function isXiaoZhaoBrotherUnit(unit) { return !!(unit && unit.isXiaoZhaoBrother); }
export function setUnitKind(unit, kind) {
    if (!unit) return unit;
    unit.isHorse = kind === UNIT_KINDS.HORSE;
    unit.isLionCub = kind === UNIT_KINDS.LION_CUB;
    unit.isXiaoZhaoBrother = kind === UNIT_KINDS.XIAO_ZHAO_BROTHER;
    return unit;
}
