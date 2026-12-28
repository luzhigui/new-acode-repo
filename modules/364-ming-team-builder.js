import { setStateBaseAtk, setStateBaseDef, setStateBaseMaxHp, setStateOriginalPos } from '../core/260-state-accessors.js';
// modules/364-ming-team-builder.js — 明教侧阵容生成（概率分层/精英与普通兵抽取/站位），从 modules/330 拆出
// 预估字节数：约 23 KB
// V1.0.1 | 2026-12-24 编号由 362 改为 364，消除与 362-voice-lines.js 同号
export const VER = 'modules/364-ming-team-builder.js V1.0.1';
import { hasHeroFlag, setHeroFlag } from '../core/202-unit.js';
import { isXiaoZhaoBrotherUnit, setUnitKind, UNIT_KINDS } from '../core/232-unit-kind.js';

import { CONFIG, getGameData } from '../core/201-config-5v5.js';
import { Unit, applyHeroFlags, HERO_FLAGS, baseHeroName } from '../core/202-unit.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { CAMP_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { placeMingTeam, resolveAllyRole as resolveAllyRoleBase, resolveEnemyRole as resolveEnemyRoleBase, makeFallbackName as makeFallbackNameBase } from './360-battle-init-helpers.js';

const C = CONFIG;

export function buildMingTeam(_rng) {
    const _rand = (min, max) => _rng.nextInt(min, max);
    const resolveAllyRole = (ch) => resolveAllyRoleBase(ch, _rand, C);
    const resolveEnemyRole = (name) => resolveEnemyRoleBase(name, _rand, _rng, C);
    const makeFallbackName = (used) => makeFallbackNameBase(used, _rand, C);
    let allyTeam = [];
    const eliteRate = C.ELITE_RATE || {};

    // 玩家在图鉴选定的角色 → 提高对应精英出场率（zw/wy 直连；xz/xm → 小昭并偏向姊/妹）
    let pickKey = null;
    try { pickKey = localStorage.getItem('ming_elite_pick_5v5'); } catch {}
    const PICK_TO_ELITE = { zw: '张无忌', wy: '韦一笑', xz: '小昭', xm: '小昭' };
    const rate = { ...eliteRate };
    if (pickKey && PICK_TO_ELITE[pickKey]) {
        // 2026-10-29 老板口径：图鉴加成 = 出场率 ×1.2（如张无忌 20% → 24%）。
        //   原 ×5 占位会把张无忌顶成 100%（0.20×5=1.0，掷点必中）。rate 当前仅 hasBoss 一掷消费。
        rate[PICK_TO_ELITE[pickKey]] = (rate[PICK_TO_ELITE[pickKey]] || 0.3) * 1.2;
    }

    // ── 明教精英分层重写（老板口径：限强度、保趣味）──
    //   Boss：张无忌独一档，按 ELITE_RATE.张无忌（20%，content.roster.eliteRate）独立掷；带人分布见文件头
    //   无 Boss：必出 1 强（100%），其中 35% 再 1 强（双强），其余按下方 M104/M100 档位配人，总数 ≤ 3
    //   强精英池 = 韦一笑 / 小昭 / 金毛狮王谢逊 / 寒离飒（寒离飒由弱升强，与前者同级）
    //   弱精英池 = 杨逍 / 殷天正（由 HERO_FLAGS − eliteConfigs 派生，寒离飒进了精英表即自动排除）
    //   RNG 流纪律（PVP 双端同源）：骰子全部无条件消耗，force 只改「是否应用」，不改消耗序列。
    // 精英配置由 characters 派生（core/201 getHeroPools：camp=明教 && tier∈{boss,strong}）——加精英只改 content，本文件不动
    //   tier='boss'   明教 Boss（独一档，Boss 局最多再配 1 个搭档）
    //   tier='strong' 强精英池（Boss 局可配、无 Boss 局走轮盘）
    //   flag          直接取 characters[name].flag（core/202 HERO_FLAGS 已是该字段的 proxy，无第二份映射可补）
    //   power         已不参与建队（老板口径 2026-11-09：出场只按概率/配比，不按功率目标取人）
    // 无兜底：配置缺失一律抛错，避免静默按老口径算
    const allEliteConfigs = C.ELITE_CONFIGS;
    if (!Array.isArray(allEliteConfigs) || allEliteConfigs.length === 0) {
        throw new Error('缺配置: characters 派生的 eliteConfigs 为空（camp=明教 && tier∈{boss,strong} 至少 1 条）');
    }
    const toEliteConfig = (c) => {
        if (!c || !c.name || !c.m || !c.flag || !c.tier) {
            throw new Error(`缺字段: characters 派生精英项 ${JSON.stringify(c)}（须含 name/m/flag/tier）`);
        }
        // role 缺失/非法不再抛错：统一走 resolveAllyRole（role > tag > 随机四选一）
        return { name: c.name, m: c.m, role: resolveAllyRole(c), [c.flag]: true };
    };
    const bossConfigs = allEliteConfigs.filter(c => c.tier === 'boss').map(toEliteConfig);
    if (bossConfigs.length !== 1) {
        throw new Error(`characters 里 tier='boss' 必须恰好 1 项（当前实现不支持多 Boss），实际 ${bossConfigs.length} 项`);
    }
    const bossConfig = bossConfigs[0];
    const strongEliteConfigs = allEliteConfigs.filter(c => c.tier === 'strong').map(toEliteConfig);
    if (strongEliteConfigs.length === 0) {
        throw new Error(`characters 里 tier='strong' 至少 1 项`);
    }
    // eliteConfigs 保留旧名：下游「弱精英池排除固定精英」按名字过滤，Boss 与强精英一并纳入
    const eliteConfigs = [bossConfig, ...strongEliteConfigs];

    // 派生弱精英池（需提前定义，供概率推演和强制判定使用）
    const fixedEliteNames = new Set(eliteConfigs.map(c => c.name));
    const mingWeakPool = Object.entries(C.MING_M)
        .filter(([n]) => HERO_FLAGS[n] && !fixedEliteNames.has(n))
        .map(([n, m]) => ({ name: n, m }));
    const forceWeakElite = GlobalStore.get('forceWeakElite') || null;
    if (forceWeakElite && !mingWeakPool.some(w => w.name === forceWeakElite) && C.ENEMY_POOL_TIER[forceWeakElite] == null) {
        throw new Error(`forceWeakElite 无效（不在明教弱精英池、也不在 roster.enemyM）: ${forceWeakElite}`);
    }
    const weakAllyForced = !!(forceWeakElite && mingWeakPool.some(w => w.name === forceWeakElite));

    // 明教带技能的普通兵池（M100 档补位用；反伤弟子在数据里是 m=97，建单位一律读 MING_M 实际值，不硬写 100）
    // V7.17.3：名单唯一来源 content encounters.mingSpecialM100（懒读，顺序与成员一字不动 → RNG 抽签零变化）
    const MING_SPECIAL_M100 = CONFIG.MING_SPECIAL_M100;
    // 机制弟子四选一（2026-11-24 老板拍板）：不参与 M100/普通兵随机，每局走独立"弟子槽"固定只出 1 个；
    //   forceDisciple 指定则必出该弟子（摆位阶段 ui/709 四宫格可切 → ui/706 switchDisciple）。
    const DISCIPLE_NAMES = CONFIG.DISCIPLE_NAMES;   // content encounters.discipleNames

    // ⚠️ RNG 序列更新（V7.6.7）：明教抽签次数从原 3 次变更为 7 次，旧冻结基线（固定种子回放/140 场体检）失效，
    //    联机双端需重新校准基线。骰子一律无条件消耗，force 只改「是否应用」。
    //   顺序：1 boss → 2 m107 → 3 m107Second → 4 m104Roll1 → 5 m104Roll2 → 6 m100Roll1 → 7 m100Roll2
    //        → 8 strongPickIdxA → 9 strongPickIdxB → 10 weakPickIdxA → 11 weakPickIdxB
    //        → 12 m100PickIdxA → 13 m100PickIdxB（pick 一律走 _rng.nextInt，与 _rng 同一条流）
    const bossRoll = _rng.next();
    const m107Roll = _rng.next();   // Boss 局搭档判定沿用本值；无 Boss 局已改为必出 107，不再用它判档（RNG 抽签契约不变）
    const m107SecondRoll = _rng.next();
    const m104Roll1 = _rng.next();
    const m104Roll2 = _rng.next();
    const m100Roll1 = _rng.next();
    const m100Roll2 = _rng.next();
    const strongPickIdxA = _rng.nextInt(0, strongEliteConfigs.length - 1);
    const strongPickIdxB = _rng.nextInt(0, strongEliteConfigs.length - 1);
    const weakPickIdxA = _rng.nextInt(0, Math.max(0, mingWeakPool.length - 1));
    const weakPickIdxB = _rng.nextInt(0, Math.max(0, mingWeakPool.length - 1));
    const m100PickIdxA = _rng.nextInt(0, MING_SPECIAL_M100.length - 1);
    const m100PickIdxB = _rng.nextInt(0, MING_SPECIAL_M100.length - 1);

    const hasBoss = bossRoll < (rate['张无忌'] ?? 0.20);

    // 造精英单位（小昭走形态分支；其余 init+applyBonus）
    const pushElite = (c) => {
        const initRole = isXiaoZhaoBrotherUnit(c) ? C.ROLES[_rng.nextInt(0, 3)] : c.role;
        const unit = new Unit(c.name, c.m, initRole, CAMP_TYPES.ALLY);
        if (hasHeroFlag(c, 'isZhang')) setHeroFlag(unit, 'isZhang', true);
        if (hasHeroFlag(c, 'isWei')) setHeroFlag(unit, 'isWei', true);
        if (isXiaoZhaoBrotherUnit(c)) {
            const sisterProb = C.XIAO_ZHAO_SISTER_PROB[pickKey] ?? C.XIAO_ZHAO_SISTER_PROB.default;
            if (_rng.next() < sisterProb) { setHeroFlag(unit, 'isXiaoZhaoSister', true); }
            else { setUnitKind(unit, UNIT_KINDS.XIAO_ZHAO_BROTHER); }
            unit.name = hasHeroFlag(unit, 'isXiaoZhaoSister') ? '小昭·姊' : '小昭·妹';
            applyHeroFlags(unit);
            unit.initXiaoZhao(); unit.applyBonus(true);   // true = 不吃职业加成
            setStateBaseMaxHp(unit, unit.maxHp); setStateBaseAtk(unit, unit.atk); setStateBaseDef(unit, unit.def);
        } else {
            unit.init(_rng); unit.applyBonus();
        }
        unit.pos = null;
        allyTeam.push(unit);
        return unit;
    };

    // 强制精英（dev）：任一 force 命中 = 单精英局，抑制随机轮盘
    const forceZhang = GlobalStore.get('forceZhang');
    const forceWei = GlobalStore.get('forceWei');
    const forceXieXun = GlobalStore.get('forceXieXun');
    // V7.6.1：寒离飒已升强精英，需独立 force 通道（走 forceWeakElite 会撞下方入池校验抛错）
    const forceHanLiSa = GlobalStore.get('forceHanLiSa');
    // M97 机制弟子测试局（dev-index「🧪 机制弟子测试局」按钮）：强制三名带机制弟子同时进明教队
    // V7.10.1：真正一次性——读到这里立即清掉全局标记。原来只清了 localStorage，
    //   GlobalStore.forceMechTest 一直是 true → 之后每一局（含正常开局）都被塞 3 个弟子。
    const forceMechTest = GlobalStore.get('forceMechTest') === true;
    if (forceMechTest) GlobalStore.set('forceMechTest', null);
    const _forceXzEarly = (GlobalStore.get('forceXiaoZhao') === 'sister' || GlobalStore.get('forceXiaoZhao') === 'brother');
    // V7.5.26：forceSoloWeakElite（工具强精英单挑）单独抑制轮盘——只锁寒离飒、不产生第二个精英
    const forceSoloWeak = GlobalStore.get('forceSoloWeakElite') === true;
    const anyForce = forceZhang || forceWei || forceXieXun || forceHanLiSa || _forceXzEarly || forceSoloWeak || forceMechTest;

    if (forceZhang && !allyTeam.some(u => hasHeroFlag(u, 'isZhang'))) pushElite(bossConfig);
    if (forceWei && !allyTeam.some(u => hasHeroFlag(u, 'isWei'))) pushElite(strongEliteConfigs.find(c => hasHeroFlag(c, 'isWei')));
    if (forceXieXun && !allyTeam.some(u => u.isXieXun)) pushElite(strongEliteConfigs.find(c => c.isXieXun));
    if (forceHanLiSa && !allyTeam.some(u => u.isHanLiSa)) pushElite(strongEliteConfigs.find(c => c.isHanLiSa));
    if (forceMechTest) {
        ['木桩弟子', '拼命弟子', '防化弟子'].forEach(n => {
            if (allyTeam.some(u => u.name === n)) return;
            const cfg = getGameData()?.characters?.[n];
            if (!cfg) return;
            const role = cfg.role || cfg.tags.find(t => C.ROLES.includes(t));
            const unit = new Unit(n, cfg.m, role, CAMP_TYPES.ALLY);
            unit.init(_rng);
            unit.applyBonus();
            unit.pos = null;
            if (allyTeam.length >= 5) allyTeam.pop();   // 与随机补位同口径：满 5 人挤掉最后一个
            allyTeam.push(unit);
        });
    }

    // V7.5.16 小昭同款互锁（dev 试玩按钮与张/韦同一排，口径对齐）：指定姊/妹时轮盘不转，
    //   队里=单小昭局。旧版轮盘照抽，「小昭+另一精英」双精英场占 3/4（探针实测单精英命中仅 74/300）。
    const pushWeakElite = (w, slotUnit = null) => {
        const chWeak = getGameData()?.characters?.[w.name];
        // 2026-12-02：职业标签允许删掉改随机——与 pushMingSpecial / resolveEnemyRole 同口径，
        //   缺标签时四选一，不再抛错（胡青牛/庄铮改随机后这里曾炸）。
        const tagRole = resolveAllyRole(chWeak);
        const unit = new Unit(w.name, w.m, tagRole, CAMP_TYPES.ALLY);
        unit.init(_rng); unit.applyBonus();
        unit.pos = null;
        if (slotUnit) {
            // 顶替指定槽位：继承原站位锚点（存档还原后补挂用，站位环节已跑过，不能再靠它补位）
            unit.pos = typeof slotUnit.pos === 'number' ? slotUnit.pos : null;
            setStateOriginalPos(unit, unit.pos != null ? unit.pos : -1);
            allyTeam[allyTeam.indexOf(slotUnit)] = unit;
            return unit;
        }
        allyTeam.push(unit);
        return unit;
    };

    // 明教带技能普通兵（M100 档）：职业按 characters 身份取，取不到才随机四选一
    const pushMingSpecial = (name) => {
        const ch = getGameData()?.characters?.[name];
        const m = C.MING_M[name];
        if (m == null) throw new Error(`缺 MING_M: ${name}`);
        const role = resolveAllyRole(ch);
        const unit = new Unit(name, m, role, CAMP_TYPES.ALLY);
        unit.init(_rng); unit.applyBonus();
        unit.pos = null;
        allyTeam.push(unit);
        return unit;
    };

    // dev 强制普通兵（forceMingUnit）：职业按 characters 身份取（冷谦=防战 / 胡青牛=远程），取不到才随机。
    //   抽离成函数：存档还原后要再补挂一次（见文件末尾「dev 强制补挂」），两条路径共用同一实现。
    const pushForcedMingUnit = (name, slotUnit = null) => {
        if (!name || allyTeam.some(u => u.name === name)) return;
        const ch = getGameData()?.characters?.[name];
        const role = resolveAllyRole(ch);
        // 缺 MING_M 当场抛错：与 pushMingSpecial 同一口径，禁止内置 100 兜底
        const m = C.MING_M[name];
        if (m == null) throw new Error(`缺 MING_M: ${name}`);
        const unit = new Unit(name, m, role, CAMP_TYPES.ALLY);
        unit.init(_rng); unit.applyBonus();
        unit.pos = null;
        if (slotUnit) {
            // 顶替指定槽位：继承原站位锚点（存档还原后补挂用）
            unit.pos = typeof slotUnit.pos === 'number' ? slotUnit.pos : null;
            setStateOriginalPos(unit, unit.pos != null ? unit.pos : -1);
            allyTeam[allyTeam.indexOf(slotUnit)] = unit;
            return;
        }
        if (allyTeam.length >= 5) allyTeam.pop(); // 满 5 人则挤掉最后一个
        allyTeam.push(unit);
    };

    // 分层抽取（2026-11-08 重写，替代旧 noBossRouteRoll 四路分支）：
    //   ① 先定 M107 强精英数（Boss 局 0/1、无 Boss 局 1/2——107 必出）；
    //   ② 再按 M107 档位配 M104（弱精英池）/ M100（带技能普通兵）补位；
    //   ③ 剩余空位交下方 candidatePool 普通兵等概率补齐。
    let m107Count = 0;
    if (weakAllyForced) {
        pushWeakElite(mingWeakPool.find(w => w.name === forceWeakElite));
    } else if (!anyForce) {
        if (hasBoss) {
            pushElite(bossConfig);
            if (m107Roll < 0.55) { pushElite(strongEliteConfigs[strongPickIdxA]); m107Count = 1; }   // V7.11.0 Boss 局搭档 25%→55%
        } else {
            pushElite(strongEliteConfigs[strongPickIdxA]); m107Count = 1;
            if (m107SecondRoll < 0.35) {
                const idxB = (strongPickIdxB === strongPickIdxA) ? (strongPickIdxB + 1) % strongEliteConfigs.length : strongPickIdxB;
                pushElite(strongEliteConfigs[idxB]); m107Count = 2;
            }
        }

        // M104 / M100 档位表（阈值即线上口径，改动必须同步重录基线）
        let m104Count = 0, m100Count = 0;
        if (hasBoss) {
            if (m107Count === 1) {
                if (m104Roll1 < 0.50) m104Count = 1;
                if (m100Roll1 < 0.50) m100Count = 1;
            } else {
                if (m104Roll1 < 0.80) m104Count = 1;
                if (m100Roll1 < 0.80) m100Count++;
                if (m100Roll2 < 0.50) m100Count++;
            }
        } else if (m107Count === 2) {
            if (m104Roll1 < 0.60) m104Count = 1;
            if (m100Roll1 < 0.70) m100Count = 1;
        } else if (m107Count === 1) {
            if (m104Roll1 < 0.80) m104Count = 1;
            if (m100Roll1 < 0.85) m100Count++;
            if (m100Roll2 < 0.60) m100Count++;
        } else {
            // 无 107 兜底（107 必出后正常流程已不可达，保留防呆）：这种局面不得出现普通杂兵，
            //   弱精英池（M104 杨逍/殷天正）拉满，剩余空位全交带技能 M100（周颠/说不得/彭莹玉/张中/反伤弟子）。
            m104Count = mingWeakPool.length;
            m100Count = Math.max(0, 5 - m104Count);
        }

        // 实例化 M104：mingWeakPool（杨逍/殷天正），两个 idx 撞名就顺延一位
        for (let i = 0; i < m104Count && allyTeam.length < 5 && mingWeakPool.length > 0; i++) {
            let idx = i === 0 ? weakPickIdxA : weakPickIdxB;
            for (let tries = 0; tries < mingWeakPool.length && allyTeam.some(u => u.name === mingWeakPool[idx].name); tries++) {
                idx = (idx + 1) % mingWeakPool.length;
            }
            const w = mingWeakPool[idx];
            if (allyTeam.some(u => u.name === w.name)) break;   // 池里已无可用名
            pushWeakElite(w);
        }

        // 实例化 M100：带技能普通兵池，排除已用名后按 idx 取
        for (let i = 0; i < m100Count && allyTeam.length < 5; i++) {
            const used = new Set(allyTeam.map(u => u.name));
            const pool = MING_SPECIAL_M100.filter(n => !used.has(n) && !DISCIPLE_NAMES.includes(n));
            if (pool.length === 0) break;
            const pickIdx = (i === 0 ? m100PickIdxA : m100PickIdxB) % pool.length;
            pushMingSpecial(pool[pickIdx]);
        }
    }

    // 普通兵候选池
    const candidatePool = [];
    for (const [name, tier] of Object.entries(C.MING_POOL_TIER)) {
        // 去名字字面量：用身份标记判断是否精英（与 eliteConfigs 同源）
        if (HERO_FLAGS[name]) continue;
        // 弟子走独立槽位（每局固定 1 个），不参与普通兵随机
        if (DISCIPLE_NAMES.includes(name)) continue;
        // 入池资格读池档 poolTier；数值档 m 只用于建单位
        const m = C.MING_M[name];
        if (tier >= 95 && tier <= 104) candidatePool.push({ name, m });
    }
    // 候选池先用战斗 RNG 洗一次牌（保持抽签次数不变；PVP 双端同源、同种子可复现），
    //   随后逐位从剩余候选里等概率抽人——不再按功率目标/均值挑人（老板口径 2026-11-09）。
    for (let i = candidatePool.length - 1; i > 0; i--) {
        const j = _rng.nextInt(0, i);
        [candidatePool[i], candidatePool[j]] = [candidatePool[j], candidatePool[i]];
    }

    // 已由 M107/M104/M100 分档补进队里的名字不再参与普通兵填充（防同名重复）
    const remainingCandidates = candidatePool.filter(c => !allyTeam.some(u => u.name === c.name));
    let remainingSlots = 5 - allyTeam.length;
    for (let slot = 0; slot < remainingSlots; slot++) {
        if (remainingCandidates.length === 0) break;
        const pick = remainingCandidates.splice(_rng.nextInt(0, remainingCandidates.length - 1), 1)[0];
        const role = C.ROLES[_rand(0, 3)];
        const unit = new Unit(pick.name, pick.m, role, CAMP_TYPES.ALLY);
        unit.init(_rng); unit.applyBonus();
        unit.pos = null;
        allyTeam.push(unit);
    }

    // 强制指定普通兵（如说不得、周颠）出场
    const forceMingUnit = GlobalStore.get('forceMingUnit');
    if (forceMingUnit) pushForcedMingUnit(forceMingUnit);

    // 机制弟子槽（2026-11-24）：每局固定只出 1 个，四选一。
    //   forceDisciple 指定则必出该弟子；未指定走战斗 RNG 随机（PVP 双端同源）。
    //   forceMechTest（dev 🧪 按钮）已在上方强制三名弟子同场，此槽不再插，避免第 4 人。
    if (!forceMechTest) {
        const forceDisciple = GlobalStore.get('forceDisciple');
        const discRoll = _rng.nextInt(0, DISCIPLE_NAMES.length - 1);   // 无条件消耗（force 只改是否应用，同本文件骰子纪律）
        const pickName = DISCIPLE_NAMES.includes(forceDisciple) ? forceDisciple : DISCIPLE_NAMES[discRoll];
        if (!allyTeam.some(u => u.name === pickName)) {
            const chDisciple = getGameData()?.characters?.[pickName];
            if (chDisciple) {
                const discRole = chDisciple.role || chDisciple.tags.find(t => C.ROLES.includes(t)) || C.ROLES[_rng.nextInt(0, 3)];
                const unit = new Unit(pickName, chDisciple.m, discRole, CAMP_TYPES.ALLY);
                unit.init(_rng); unit.applyBonus();
                unit.pos = null;
                if (allyTeam.length >= 5) allyTeam.pop();   // 与随机补位同口径：满 5 人挤掉最后一个
                allyTeam.push(unit);
            }
        }
    }

    // 强制小昭模式：如有小昭则修正标志，如无则添加
    const forceXzMode = GlobalStore.get('forceXiaoZhao');
    if (forceXzMode === 'sister' || forceXzMode === 'brother') {
        const existingXz = allyTeam.find(u => hasHeroFlag(u, 'isXiaoZhaoSister') || isXiaoZhaoBrotherUnit(u));
        if (existingXz) {
            setHeroFlag(existingXz, 'isXiaoZhaoSister', (forceXzMode === 'sister'));
            setUnitKind(existingXz, forceXzMode === 'brother' ? UNIT_KINDS.XIAO_ZHAO_BROTHER : UNIT_KINDS.NORMAL);
            existingXz.name = hasHeroFlag(existingXz, 'isXiaoZhaoSister') ? '小昭·姊' : '小昭·妹';
            applyHeroFlags(existingXz);
        } else {
            const swappable = allyTeam.find(u => !hasHeroFlag(u, 'isZhang') && !hasHeroFlag(u, 'isWei') && !u.isXieXun && !hasHeroFlag(u, 'isYangXiao'));
            if (swappable) {
                allyTeam.splice(allyTeam.indexOf(swappable), 1);
            }
            let xzUnit = new Unit('小昭', 107, C.ROLES[_rand(0, 3)], CAMP_TYPES.ALLY);
            setHeroFlag(xzUnit, 'isXiaoZhaoSister', (forceXzMode === 'sister'));
            setUnitKind(xzUnit, forceXzMode === 'brother' ? UNIT_KINDS.XIAO_ZHAO_BROTHER : UNIT_KINDS.NORMAL);
            xzUnit.name = hasHeroFlag(xzUnit, 'isXiaoZhaoSister') ? '小昭·姊' : '小昭·妹';
            applyHeroFlags(xzUnit);
            xzUnit.initXiaoZhao(); xzUnit.applyBonus(true);   // true = 不吃职业加成
            setStateBaseMaxHp(xzUnit, xzUnit.maxHp); setStateBaseAtk(xzUnit, xzUnit.atk); setStateBaseDef(xzUnit, xzUnit.def);
            xzUnit.pos = swappable ? swappable.pos : null;
            allyTeam.push(xzUnit);
        }
    }

    // （弱精英随机混入逻辑已删除：现由上方概率树统一调度，更精确直观）

    // 保证至少一个前排单位
    if (!allyTeam.some(u => u.role === ROLE_TYPES.DEFENDER || u.role === ROLE_TYPES.WARRIOR)) {
        const nonFixed = allyTeam.filter(u => !hasHeroFlag(u, 'isZhang') && !hasHeroFlag(u, 'isWei') && !hasHeroFlag(u, 'isXiaoZhaoSister') && !isXiaoZhaoBrotherUnit(u) && !hasHeroFlag(u, 'isYangXiao') && !u.isYinTianZheng);
        if (nonFixed.length > 0) {
            nonFixed[0].role = _rand(0, 1) === 0 ? ROLE_TYPES.DEFENDER : ROLE_TYPES.WARRIOR;
            nonFixed[0].init(_rng); nonFixed[0].applyBonus();
        }
    }

    // 站位：固定锚点/随机补位/锁 3 位统一走 modules/360（RNG 消耗顺序不变）
    placeMingTeam(allyTeam, _rng);

    return { allyTeam, weakAllyForced, forceWeakElite, mingWeakPool, pushWeakElite, forceMingUnit, pushForcedMingUnit };
}
