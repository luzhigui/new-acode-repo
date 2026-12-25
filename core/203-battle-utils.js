// core/203-battle-utils.js — 战斗通用工具聚合入口（选敌/行动门禁/关系/未命中；实现已拆 245/246）
// 预估字节数：约 1.2 KB（1189 字节）
// V7.0.0 | 2026-12-25 拆为 core/245-battle-targeting.js（站位/门禁/标签/选敌/受益池）+ core/246-battle-relations.js（关系/未命中/台词/增益），本文件只做兼容转口
export const VER = 'core/203-battle-utils.js V7.0.0';
export { calcDamage, makeFXSnapshot, getUnitRow, getUnitCol, getAdjacentPositions, countEnemyEmptyCols, getBloodAuraBonus, getAuraBonuses } from '../infra/102-core-utils.js';
export { getFangLevel, isMelee, isAirborne, isInBag, getFrontsPure, getFronts, isBlocked, isEffectivelyAlive, ACTION_GATE_CODES, getActionBlock, UNIT_STATE_TAGS, getUnitStateTags, canStackWith, canBeTargeted, getMeleeLegalTargetSet, isMeleeLegalTarget, getBenefitTargets } from './245-battle-targeting.js';
export { resolveTargetRelation, teamOf, enemyTeamOf, teamOfDecl, enemyTeamOfDecl, getMissBreakdown, assertTauntPools, getRandomTaunt, getKillTaunt, getZhangNearTaunt, hasBuff, hasBrotherPermanent, isBrotherHerselfWithPermanent, hasCombatSchool, isTeamHexExcluded } from './246-battle-relations.js';
