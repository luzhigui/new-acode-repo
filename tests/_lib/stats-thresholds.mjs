export const STATS_THRESHOLDS = {
    thinSample: { value: 200, owner: 'tools/8013-elite-eval.js', literal: 'd.runs < 200', label: '单格最少场次' },
    overallLow: { value: 35, owner: 'tools/8011-role-balance.js', literal: 'overall < 35', label: '整体胜率下限(pp)' },
    overallHigh: { value: 65, owner: 'tools/8011-role-balance.js', literal: 'overall > 65', label: '整体胜率上限(pp)' },
    minSample: { value: 300, owner: 'tools/8026-balance-alert.js', literal: 'MIN_SAMPLE: 300', label: '单对象最少场次' },
    pairMin: { value: 150, owner: 'tools/8026-balance-alert.js', literal: 'PAIR_MIN: 150', label: '海克斯组合最少场次' },
    freshDays: { value: 14, owner: 'tools/8026-balance-alert.js', literal: 'FRESH_DAYS: 14', label: '快照过期天数' },
    heroMinGames: { value: 8, owner: 'tools/8043-career-log.js', literal: 'HERO_MIN_GAMES = 8', label: '英雄最少场次' },
    hexMinGames: { value: 8, owner: 'tools/8043-career-log.js', literal: 'HEX_MIN_GAMES = 8', label: '单海克斯最少场次' },
    abBand: { value: 5, owner: 'tools/8015-baseline-compare.js', literal: 'diff >= 5', label: 'A/B 差值着色(pp)' }
};
export const SAMPLE_LINES = {
    eliteCell: STATS_THRESHOLDS.thinSample.value,
    alertObject: STATS_THRESHOLDS.minSample.value,
    alertPair: STATS_THRESHOLDS.pairMin.value,
    careerHero: STATS_THRESHOLDS.heroMinGames.value
};
export function thresholdValue(key) {
    const t = STATS_THRESHOLDS[key];
    if (!t) throw new Error(`未知统计阈值: ${key}`);
    return t.value;
}
