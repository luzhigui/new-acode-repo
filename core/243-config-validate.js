// core/243-config-validate.js — content/001 必填字段加载期校验（从 core/201 拆出）
// 预估字节数：约 3.6 KB（3685 字节）
// V1.0.0 | 2026-12-25 从 core/201-config-5v5.js 拆出 validateGameData（纯数据校验，无外部依赖）
// V1.1.0 | 2026-12-26 主梁 3：characters.*.mechanics[] 支持 blocks 效果积木声明（结构与参数形状加载期校验；积木 key 是否已注册由 core/216 安装期校验）。
export const VER = 'core/243-config-validate.js V1.1.0';

export function validateGameData(gd) {
    const fail = (p, why) => { throw new Error(`[core/201] content/001-game-data.json 必填字段缺失/非法：${p}（${why}）`); };
    const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!isObj(gd) || !isObj(gd.characters)) fail('characters', '应为对象');
    for (const [name, ch] of Object.entries(gd.characters)) {
        if (!isObj(ch) || !Array.isArray(ch.tags)) fail(`characters.${name}.tags`, '应为数组（全角色必填，缺了会给假默认）');        if (ch.mechanics !== undefined && !Array.isArray(ch.mechanics)) fail(`characters.${name}.mechanics`, '应为数组');
        if (Array.isArray(ch.mechanics)) {
            ch.mechanics.forEach((m, i) => {
                if (!isObj(m)) fail(`characters.${name}.mechanics[${i}]`, '应为对象');
                if (m.blocks === undefined) return;
                if (!Array.isArray(m.blocks)) fail(`characters.${name}.mechanics[${i}].blocks`, '应为数组（效果积木声明列表）');
                m.blocks.forEach((b, j) => {
                    const at = `characters.${name}.mechanics[${i}].blocks[${j}]`;
                    if (!isObj(b) || typeof b.key !== 'string' || !b.key) fail(at + '.key', '应为非空字符串（积木 key，实现由 modules 注册到 core/248）');
                    if (b.params !== undefined && !isObj(b.params)) fail(at + '.params', '应为对象');
                    if (b.when !== undefined && (typeof b.when !== 'string' || !b.when)) fail(at + '.when', '应为非空字符串（SIGNAL_TYPES 键名或信号值）');
                    if (b.priority !== undefined && typeof b.priority !== 'number') fail(at + '.priority', '应为数字');
                });
            });
        }

    }
    if (!isObj(gd.hexes) || !Array.isArray(gd.hexes.permanentBuffKeys)) fail('hexes.permanentBuffKeys', '应为数组');
    const cfg = gd.config;
    if (!isObj(cfg)) fail('config', '应为对象（角色/关卡专属调参真源）');
    for (const k of ['xiaoZhaoHpRoll', 'xuanmingExtraM', 'zhangNearAtkLimit', 'zhangRonghuiRatio', 'masteryFullBonusLayers']) {
        if (typeof cfg[k] !== 'number') fail(`config.${k}`, '应为数字');
    }
    if (!isObj(cfg.xiaoZhaoSisterProb)) fail('config.xiaoZhaoSisterProb', '应为对象');
    if (!isObj(cfg.pangClumsyFormula)) fail('config.pangClumsyFormula', '应为对象');
    for (const k of ['base', 'atkRef', 'atkDiv', 'cap']) {
        if (typeof cfg.pangClumsyFormula[k] !== 'number') fail(`config.pangClumsyFormula.${k}`, '应为数字');
    }
    if (!Array.isArray(cfg.stageExtraRecruits)) fail('config.stageExtraRecruits', '应为数组');
    if (!isObj(gd.roster) || !isObj(gd.roster.enemyElitePos)) fail('roster.enemyElitePos', '应为对象');
    const enc = gd.encounters;
    if (!isObj(enc)) fail('encounters', '应为对象');
    if (!Array.isArray(enc.randomEliteStages)) fail('encounters.randomEliteStages', '应为数组');
    if (!isObj(enc.squadVariants)) fail('encounters.squadVariants', '应为对象');
    if (!isObj(enc.weakElitePools)) fail('encounters.weakElitePools', '应为对象');
    for (const k of ['M107', 'M104', 'M100']) {
        if (!Array.isArray(enc.weakElitePools[k])) fail(`encounters.weakElitePools.${k}`, '应为数组');
    }
    if (!Array.isArray(enc.mingSpecialM100)) fail('encounters.mingSpecialM100', '应为数组');
    if (!Array.isArray(enc.discipleNames)) fail('encounters.discipleNames', '应为数组');
    // 六大派固定精英关已数据化到 characters.*.enemyEliteStages（唯一真源，ELITE_POOL 由它派生）；
    //   旧 encounters.elitePool 严禁双源并存，出现即报错。
    if (enc.elitePool !== undefined) fail('encounters.elitePool', '已退役：固定精英关改由 characters.*.enemyEliteStages 派生（禁止双源）');
    let enemyEliteDeclared = 0;
    for (const [name, ch] of Object.entries(gd.characters)) {
        if (ch.enemyEliteStages === undefined) continue;
        if (!Array.isArray(ch.tags) || !ch.tags.includes('六大派')) fail(`characters.${name}.enemyEliteStages`, '仅六大派角色可声明');
        const stages = ch.enemyEliteStages;
        if (!Array.isArray(stages) || stages.length === 0 || stages.some(s => !Number.isInteger(s) || s < 1)) {
            fail(`characters.${name}.enemyEliteStages`, '应为非空正整数数组（固定精英出场关卡）');
        }
        enemyEliteDeclared++;
    }
    if (enemyEliteDeclared === 0) fail('characters.*.enemyEliteStages', '至少需一个六大派固定精英声明出场关');
}
