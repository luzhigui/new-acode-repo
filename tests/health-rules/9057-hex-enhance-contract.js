export const VER = 'tests/health-rules/9057-hex-enhance-contract.js V1.4.0';
const NO_SISTER_EXEMPT = ['hlsPower1', 'weiExclusive', 'zhangDestiny', 'zhangRescue', 'zhangProdigy', 'taijiUnity'];
const OPT_FALLBACK = {
    'lastStand.atkBonus': 'C.BUFFS.lastStand.atkBonus = 0.1'
};
const SISTER_CONSUMER_RE = /sister\s*[.[]\s*['"]?(hlsPower1|weiExclusive|zhangDestiny|zhangRescue|zhangProdigy|taijiUnity)/;
import { getGameData, getHexEnhanceData } from '../../core/201-config-5v5.js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isNum } from '../_lib/health-rule-helpers.mjs';
const SISTER_SCHEMA = {
    bloodthirst: { leechRatio: 'num' },  // 姊版吸血率 1.6（倍率 >1），按 ≥0 数值校验，不用 0~1 概率
    hotBlood: { leechPct: 'prob', critPattern: 'critPattern', extraDuration: 'int' },
    windAssault: { hitProb: 'prob', pushProb: 'prob', extraDuration: 'int' },
    meteorShower: { trueDmgPct: 'prob', atkPerSplash: 'num', duration: 'int' },
    mindControl: { enemySwapProb: 'prob', allySwapProb: 'prob', hpPctSwap: 'prob', stunOnSwap: 'bool' },
    cloudBody: { dodgeBonus: 'prob', reboundRatio: 'prob', noSkip: 'bool' },
    fortify: { healOnRebound: 'bool' },
    horseFormation: { horseAtk: 'num', horseDef: 'num', horseHp: 'num', reboundDmg: 'num', noDestroy: 'bool' },
    carry: { targetPositions: 'posList' },
    holyFlame: { atkCols: 'colRow', defRows: 'colRow', atkBonus: 'prob', defBonus: 'prob' },
    soulDrain: { atkBonus: 'signed', perUnitBonus: 'prob' },
    holyFire: { reviveCount: 'int', firstReviveRatio: 'prob', secondReviveRatio: 'prob' },
    doubleStrike: { chance: 'prob' },
    lastStand: { hpThreshold: 'prob', 'opt:atkBonus': 'prob', leechRatio: 'prob' },
    unity: { recruitM: 'int', recruitTarget: 'int', extraDuration: 'int' }
};
const BROTHER_SCHEMA = {
    cloudBody: { dodgeRatio: 'prob' },
    doubleStrike: { chance: 'prob' },
    mindControl: { hitChance: 'prob' },
    soulDrain: { pointChance: 'prob', pointRounds: 'int' },
    horseFormation: { spawnChance: 'prob' },
    holyFire: { reviveRatio: 'prob' },
    unity: { summonChance: 'prob', recruitM: 'int' },
    carry: { layersBase: 'num', layersPerR1: 'num', layersPerR2: 'num' },
    lastStand: {}
};
function isInt(v, min) { return isNum(v) && Math.round(v) === v && v >= (min == null ? 1 : min); }
function checkValue(kind, v) {
    if (kind === 'bool') return typeof v === 'boolean' ? null : '应为 true/false';
    if (kind === 'prob') return (isNum(v) && v >= 0 && v <= 1) ? null : '概率应为 0~1 的数字';
    if (kind === 'signed') return (isNum(v) && v >= -1 && v <= 1) ? null : '带符号加成应为 -1~1 的数字';
    if (kind === 'num') return (isNum(v) && v >= 0) ? null : '应为 ≥0 的数字';
    if (kind === 'int') return isInt(v, 0) ? null : '应为 ≥0 的整数';
    if (kind === 'colRow') return isInt(v, 1) && v <= 3 ? null : '应为 1~3 的整数（3×3 站位只有 3 列/3 行）';
    if (kind === 'critPattern') {
        if (!Array.isArray(v) || v.length === 0) return '应为非空数组（如 [2,3]）';
        for (var i = 0; i < v.length; i++) {
            if (!isInt(v[i], 1)) return '元素应为 ≥1 的整数';
            if (i > 0 && v[i] <= v[i - 1]) return '必须升序且不重复（末位被当周期长度用）';
        }
        if (v[v.length - 1] > 10) return '末位（周期长度）过大，超过 10 次攻击';
        return null;
    }
    if (kind === 'posList') {
        if (!Array.isArray(v) || v.length === 0) return '应为非空站位数组（如 [4,5,6]）';
        var seen = {};
        for (var j = 0; j < v.length; j++) {
            if (!isInt(v[j], 1) || v[j] > 9) return '元素应为 1~9 的整数';
            if (seen[v[j]]) return '站位号重复';
            seen[v[j]] = true;
        }
        return null;
    }
    return '未知校验类型';
}
let _consumerCache = null;
function scanSisterConsumers() {
    if (_consumerCache) return _consumerCache;
    var hits = [];
    var dirs = ['core', 'modules', 'render', 'fx', 'ui'];
    var root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    function walk(d) {
        var ents = [];
        try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
        for (var i = 0; i < ents.length; i++) {
            var e = ents[i];
            var full = path.join(d, e.name);
            if (e.isDirectory()) { walk(full); continue; }
            if (!/\.(js|mjs)$/.test(e.name)) continue;
            var src = '';
            try { src = fs.readFileSync(full, 'utf8').replace(/\r\n/g, '\n'); } catch (err) { continue; }
            var code = src.split('\n').map(function(l) { return /^\s*(\/\/|\*|\/\*)/.test(l) ? '' : l; }).join('\n');
            var m;
            var re = new RegExp(SISTER_CONSUMER_RE.source, 'g');
            while ((m = re.exec(code)) !== null) { if (hits.indexOf(m[1]) < 0) hits.push(m[1]); }
        }
    }
    for (var j = 0; j < dirs.length; j++) walk(path.join(root, dirs[j]));
    _consumerCache = hits;
    return hits;
}
function sectionProblems(sectionName, section, schema, baseKeys) {
    var problems = [];
    if (!section || typeof section !== 'object') {
        return [sectionName + ' 段缺失 —— 消费方读不到任何强化参数'];
    }
    Object.keys(section).forEach(function(key) {
        if (baseKeys.indexOf(key) < 0) {
            problems.push(sectionName + '.' + key + ' 不是 001 里的海克斯键（拼错键名 ⇒ 永远读不到）');
        }
        var s = schema[key];
        if (!s) {
            problems.push(sectionName + '.' + key + ' 没有约定字段表（新增海克斯需同步本规则）');
            return;
        }
        var fields = Object.keys(section[key] || {});
        if (!fields.length && Object.keys(s).length > 0) problems.push(sectionName + '.' + key + ' 条目为空');
        Object.keys(s).forEach(function(f) {
            var opt = f.indexOf('opt:') === 0;
            var realF = opt ? f.slice(4) : f;
            if (!Object.prototype.hasOwnProperty.call(section[key], realF)) {
                if (opt) {
                    if (!OPT_FALLBACK[key + '.' + realF]) problems.push(sectionName + '.' + key + '.' + realF + ' 缺省且未登记兜底常量（可选字段必须有回落值）');
                    return;
                }
                problems.push(sectionName + '.' + key + '.' + realF + ' 缺失（消费方硬读该字段）');
                return;
            }
            var bad = checkValue(s[f], section[key][realF]);
            if (bad) problems.push(sectionName + '.' + key + '.' + realF + ' = ' + JSON.stringify(section[key][realF]) + ' —— ' + bad);
        });
        fields.forEach(function(f) {
            var realKeys = Object.keys(s).map(function(k) { return k.indexOf('opt:') === 0 ? k.slice(4) : k; });
            if (realKeys.indexOf(f) < 0) {
                problems.push(sectionName + '.' + key + '.' + f + ' 是约定外字段（消费方不读，拼写漂移已静默失效）');
            }
        });
    });
    return problems;
}
export const rule179 = {
    group: '数值回归',
    name: '海克斯强化配置完整性(姊/妹两段)',
    test: function() {
        var hex = null;
        var gd = null;
        try { hex = getHexEnhanceData(); } catch (e) { hex = null; }
        try { gd = getGameData(); } catch (e) { gd = null; }
        if (!hex) return { fail: true, msg: '复发：海克斯强化数据未加载（content/002-hex-enhance.json 没接上 201，姊妹强化全线失效）' };
        if (!gd || !gd.buffs) return { fail: true, msg: '复发：游戏基础数据未加载（001 buffs 取不到，无法对账海克斯键集）' };
        var baseKeys = Object.keys(gd.buffs);
        var problems = [];
        var sisterKeys = (hex.sister && typeof hex.sister === 'object') ? Object.keys(hex.sister) : [];
        var consumerHits = scanSisterConsumers();
        var exempt = NO_SISTER_EXEMPT.filter(function(k) {
            var cfg = gd.buffs[k];
            var exclusive = !!(cfg && (cfg.heroRequirement || cfg.zhangExclusive));
            return exclusive && consumerHits.indexOf(k) < 0;
        });
        baseKeys.forEach(function(k) {
            if (sisterKeys.indexOf(k) >= 0) return;
            if (exempt.indexOf(k) >= 0) return;
            problems.push('sister 缺 ' + k + '（该海克斯没有姊强化数据，消费方会走普通版或抛错）');
        });
        problems = problems.concat(sectionProblems('sister', hex.sister, SISTER_SCHEMA, baseKeys));
        problems = problems.concat(sectionProblems('brother', hex.brother, BROTHER_SCHEMA, baseKeys));
        exempt.forEach(function(k) {
            if (baseKeys.indexOf(k) < 0) problems.push('豁免腐烂：' + k + ' 已不在 001 buffs 里（NO_SISTER_EXEMPT 必须收缩）');
        });
        NO_SISTER_EXEMPT.forEach(function(k) {
            if (baseKeys.indexOf(k) < 0) return;
            var cfg = gd.buffs[k] || {};
            var exclusive = !!(cfg.heroRequirement || cfg.zhangExclusive);
            if (!exclusive) problems.push('豁免失效：' + k + ' 在 001 里已不是专属海克斯（无 heroRequirement/zhangExclusive），必须有姊版数据');
            if (consumerHits.indexOf(k) >= 0) problems.push('豁免失效：' + k + ' 已有消费方读 sister.' + k + '，却不在 002 姊段里（消费方会拿到 undefined）');
        });
        if (problems.length) {
            return { fail: true, msg: '复发：海克斯强化配置异常 ' + problems.length + ' 处：' + problems.slice(0, 4).join(' | ') };
        }
        return { fail: false };
    }
};
