import { setStateOriginalPos } from '../core/218-state-keys.js';
// modules/363-six-sects-team-builder.js — 六大派侧阵容生成（关卡变体/精英混入/三渡/站位），从 modules/330 拆出
// 预估字节数：约 24.7 KB（25260 字节）
// V1.1.2 | 2026-12-30 校旧尺③ 盘活 M107 混入池：stageAllows 对「有专属固定关的精英」由「一律拒绝」改为「首现关之前拒绝、首现关起放行」
//   （与 9054/9134 两守门口径一致：只禁提前出场、不禁解锁后混入）。原写法把 M107 池 5 人全拒 → 20% 混入骰子永远空转。
// V1.1.1 | 2026-12-25 #419 附带修复：L21 `function export function` 语法残笔改回 export function + 补回传给 377 的 template 计算式（结构优化二十五漏搬致 ReferenceError）
// V1.1.0 | 2026-12-25 结构优化二十五：站位编排段拆至 modules/377-six-sects-position.js（RNG 消耗顺序不变）
// V1.0.0 | 2026-12-23 从 modules/330 initBattleTeams 拆出六大派段（RNG 消耗顺序与原地逐字一致）
export const VER = 'modules/363-six-sects-team-builder.js V1.1.2';

import { CONFIG, getGameData } from '../core/201-config-5v5.js';
import { Unit, baseHeroName } from '../core/202-unit.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { CAMP_TYPES, ROLE_TYPES } from '../infra/106-battle-enums.js';
import { placeSixSectsUnits } from './377-six-sects-position.js';
import { resolveEnemyRole as resolveEnemyRoleBase, makeFallbackName as makeFallbackNameBase } from './360-battle-init-helpers.js';

const C = CONFIG;

export function getSixSectsWeakElitePools() {
    const p = CONFIG.SIX_SECTS_WEAK_ELITE_POOLS;
    return { M107: p.M107, M104: p.M104, M100: p.M100 };
}

export function buildSixSectsTeam({ _rng, currentStage, forceWeakElite }) {
    const ENEMY_M = CONFIG.ENEMY_M;
    const ENEMY_POOL_TIER = CONFIG.ENEMY_POOL_TIER;
    const _rand = (min, max) => _rng.nextInt(min, max);
    const resolveEnemyRole = (name) => resolveEnemyRoleBase(name, _rand, _rng, C);
    const makeFallbackName = (used) => makeFallbackNameBase(used, _rand, C);
    let enemyTeam = [];
    // 六大派阵容生成
    let enemySquad = C.ENEMY_SQUADS && C.ENEMY_SQUADS[currentStage] ? C.ENEMY_SQUADS[currentStage] : null;
    // 关卡阵容轮换：encounters.squadVariants[stage] 存在时随机抽一组（第3关 宋青书/胖远桥，第6关 常规/三渡）
    //   走 _rng，PVP 双端同源
    // 变体升级为 { squad, posTemplate? }：阵容与站位成套下发；posTemplate 缺省才回落关卡级 ENEMY_POS_TEMPLATES
    const squadVariants = C.ENCOUNTER_VARIANTS[currentStage];
    let variantPosTemplate = null;
    // 抽中的变体 id（v1/v2…）落成返回值，跑批/体检直接读，不再按阵容反推；无变体的关卡为 null
    let encounterVariant = null;
    if (squadVariants && squadVariants.length > 0) {
        // 先抽再判：forcePang 时即使覆盖结果也照抽一次，保证 RNG 流与不强制时一致（PVP 双端同源）
        // 加权抽取：变体可带 weight（缺省 1）。第 6 关 成昆:正三角:倒三角 = 2:1:1 → 50%/25%/25%
        const weights = squadVariants.map(v => (v && v.weight > 0) ? v.weight : 1);
        const totalWeight = weights.reduce((a, b) => a + b, 0);
        const rollValue = _rng.nextInt(1, totalWeight);
        let acc = 0, pickIdx = 0;
        for (let i = 0; i < weights.length; i++) { acc += weights[i]; if (rollValue <= acc) { pickIdx = i; break; } }
        const forcePang = GlobalStore.get('forcePang');
        let variant = squadVariants[pickIdx];
        if (forcePang) {
            const target = squadVariants.find(v => v.squad.some(it => it && it.name === '胖远桥'));
            if (!target) throw new Error('forcePang 生效，但当前关卡没有含「胖远桥」的阵容变体');
            variant = target;
        }
        // 第 6 关三渡阵（dev-index 🐲 按钮）：在正三角（炎魔狮王）/倒三角（魔化谢逊）里随机
        if (GlobalStore.get('forceSanDu')) {
            const tri = squadVariants.filter(v => v.squad.some(it => it && (it.name === '炎魔狮王' || it.name === '魔化谢逊')));
            if (tri.length > 0) variant = tri[_rng.nextInt(0, tri.length - 1)];
        }
        enemySquad = variant.squad;
        variantPosTemplate = variant.posTemplate || null;
        encounterVariant = `v${squadVariants.indexOf(variant) + 1}`;
    }
    // 武当五侠变体（2026-12-04 老板口径）：阵型与位置职业不变，人每局换位——
    //   胖远桥恒 2 号位（战士）；其余四人洗牌后落 1(防战)/3(战士)/7(远程)/8(远程)，
    //   站到哪个位置就按该位置的职业建单位（职业加成跟着位置走，不跟人走）。
    let wuDangSlotByName = null;
    if (variantPosTemplate && Array.isArray(enemySquad)
        && enemySquad.some(it => it && it.name === '胖远桥') && enemySquad.some(it => it && it.name === '殷梨亭')) {
        const others = enemySquad.filter(it => it && it.name && it.name !== '胖远桥').map(it => it.name);
        for (let i = others.length - 1; i > 0; i--) {
            const j = _rng.nextInt(0, i);
            const t = others[i]; others[i] = others[j]; others[j] = t;
        }
        const slots = [[1, ROLE_TYPES.DEFENDER], [3, ROLE_TYPES.WARRIOR], [7, ROLE_TYPES.RANGED], [8, ROLE_TYPES.RANGED]];
        wuDangSlotByName = new Map([['胖远桥', [2, ROLE_TYPES.WARRIOR]]]);
        others.forEach((n, i) => { if (slots[i]) wuDangSlotByName.set(n, slots[i]); });
    }
    let enemyUnits = [];
    const usedEnemyNames = [];

    // 随机精英关（2026-11-13 老板拍板：第一关主打一个欢乐）：
    //   从所有六大派具名精英里随机抽 N 人组队——M100~M115 全开放（俞莲舟/素问/少林圆真 到 灭绝师太），
    //   能出啥全看运气。squadSize 沿用该关原阵容人数（第一关 5 人）。
    //   走 _rng（PVP 双端同源、同种子可复现）；resolveEnemyRole 内部会消耗 RNG（每抽 1 人固定 1 次 + 何太冲额外 1 次）。
    //   抽完直接覆盖 enemySquad，下面的 if (enemySquad) 原构建逻辑完全不动。
    const randomEliteStages = C.RANDOM_ELITE_STAGES;
    if (randomEliteStages.includes(currentStage)) {
        const allChars = getGameData().characters || {};
        const elitePool = Object.keys(allChars)
            .filter(n => {
                const ch = allChars[n];
                return ch && ch.tags.includes('六大派') && ch.named === true
                    && ch.m != null && ch.tier !== 'summon';
            })
            .map(n => ({ name: n, m: allChars[n].m }));
        const squadSize = Array.isArray(C.ENEMY_SQUADS[currentStage]) ? C.ENEMY_SQUADS[currentStage].length : 5;

        // 配对精英（2026-11-13 老板拍板：玄冥二老看作一个单位）：
        //   整组作为【一个候选签】参与抽奖，且只占 1 个坑（多成员同时出场）；
        //   不是「特殊待遇掷骰决定出不出」——跟灭绝/周芷若/张三丰完全平级，都是池子里一个条目。
        //   2026-11-19 老板再拍板：占坑按 1 算——第一关抽中玄冥，六大派实到 6 人（4 单人 + 鹿鹤两人）。
        //   未来加新组合只加 PAIRED_GROUPS 一行，逻辑不动。
        const PAIRED_GROUPS = [['鹿杖客', '鹤笔翁']];
        const pairedNames = new Set(PAIRED_GROUPS.flat());
        const soloPool = elitePool.filter(e => !pairedNames.has(e.name));

        // 候选池：单人候选占 1 坑；配对组也占 1 坑（两人算一个单位，抽中即两人同场出场）
        const candidates = soloPool.map(e => ({
            members: [{ name: e.name, m: e.m }],
            slots: 1
        }));
        for (const group of PAIRED_GROUPS) {
            if (group.every(n => allChars[n])) {
                candidates.push({
                    members: group.map(n => ({ name: n, m: allChars[n].m })),
                    slots: 1
                });
            }
        }

        // 无放回随机抽：按「坑位」计数（不按出场人数），抽中即移除；
        //   配对组只占 1 坑但出 2 人 → 抽中时本关六大派实到 squadSize+1 人
        const pickedSquad = [];
        const remaining = candidates.slice();
        let pickedSlots = 0;
        while (pickedSlots < squadSize && remaining.length > 0) {
            const idx = _rng.nextInt(0, remaining.length - 1);
            const cand = remaining[idx];
            remaining.splice(idx, 1);
            for (const m of cand.members) {
                const role = resolveEnemyRole(m.name);
                pickedSquad.push({ name: m.name, role, m: m.m });
            }
            pickedSlots += cand.slots;
        }

        enemySquad = pickedSquad;
    }

    // —— 六大派额外精英/特殊兵混入池（保留原 WEAK_ELITE_MIX_RATE 混入率，另加 M107 / M100 两档独立判定）——
    //   命中后只替换「非具名、且不属于本关固定精英池」的杂兵位；找不到杂兵位就放弃，绝不顶掉关卡固定精英
    const fixedEnemyEliteNames = new Set(Object.values(C.ELITE_POOL).flat().map(e => e && e.name));
    const { M107: SIX_M107, M104: SIX_M104, M100: SIX_M100 } = getSixSectsWeakElitePools();
    // 关卡解锁范围：名字若出现在任一关的固定精英池，只允许从它首次出现的关卡起被额外混入。
    //   例：灭绝师太只在第7关固定池 → 第1~6关不得靠额外混入提前出场；周芷若首次第4关 → 第3关不出。
    //   不在任何固定池的名字（何太冲/唐文亮/空见/俞莲舟/素问/少林圆真）不受关卡限制。
    const eliteFirstStage = new Map();
    for (const [stageStr, list] of Object.entries(C.ELITE_POOL)) {
        const stage = Number(stageStr);
        for (const e of (list || [])) {
            const n = e && e.name;
            if (!n) continue;
            const prev = eliteFirstStage.get(n);
            if (prev == null || stage < prev) eliteFirstStage.set(n, stage);
        }
    }
    // 该关变体池：squadVariants 里出现过的所有人名。
    //   变体是「二选一」关系（第三关：宋青书 vs 胖远桥），额外混入不能跨变体塞人，
    //   否则会出现「胖远桥 + 宋青书同场」（老板 2026-11-11 报）。
    const variantPoolNames = new Set();
    for (const v of (C.ENCOUNTER_VARIANTS[currentStage] || [])) {
        for (const it of (v.squad || [])) {
            if (it && it.name) variantPoolNames.add(it.name);
        }
    };
    const stageAllows = (name) => {
        const from = eliteFirstStage.get(name);
        // V1.1.2：有专属固定关的精英只禁「首现关之前提前出场」（关卡解锁闸，9054/9134 同口径）；
        //   首现关起允许额外混入——原写死一律 false，导致 M107 池（张三丰/宋青书/周芷若/胖远桥/灭绝师太）
        //   全部有专属关、20% 混入骰子永远空转。专属关本身仍由 ENEMY_SQUADS/ENCOUNTER_VARIANTS 固定保底。
        if (from != null && currentStage < from) return false;
        // 名字属于该关变体池 → 额外混入一律拒绝。
        //   当前变体里已有的名字会被 usedEnemyNames 去重拦掉，走到这的必是「另一个变体的人」。
        if (variantPoolNames.has(name)) return false;
        return true;
    };
    // ⚠️ RNG 序列更新（V7.6.7）：三颗骰子 + 三个 pick 一律无条件消耗，命中与否只改「是否应用」
    const enemyM107Roll = _rng.next();
    const enemyM104Roll = _rng.next();
    const enemyM100Roll = _rng.next();
    const enemyM107PickIdx = _rand(0, SIX_M107.length - 1);
    const enemyM104PickIdx = _rand(0, SIX_M104.length - 1);
    const enemyM100PickIdx = _rand(0, SIX_M100.length - 1);
    const extraEnemyElites = [];
    if (forceWeakElite && C.ENEMY_POOL_TIER[forceWeakElite] != null) {
        extraEnemyElites.push(forceWeakElite);                 // dev 强制优先（不受关卡过滤）
    } else if (enemyM104Roll < C.WEAK_ELITE_MIX_RATE && stageAllows(SIX_M104[enemyM104PickIdx])) {
        extraEnemyElites.push(SIX_M104[enemyM104PickIdx]);
    }
    if (enemyM107Roll < 0.20 && stageAllows(SIX_M107[enemyM107PickIdx])) extraEnemyElites.push(SIX_M107[enemyM107PickIdx]);
    if (enemyM100Roll < 0.30 && stageAllows(SIX_M100[enemyM100PickIdx])) extraEnemyElites.push(SIX_M100[enemyM100PickIdx]);

    // 第6关·少林三渡「正三角·金刚伏魔阵」变体：
    //   渡厄/渡劫/渡难 随机分到 2/7/9 号位，职业随站位改写（2=防战 / 7=战士 / 9=飞行）；
    //   技能固定（渡厄防御 / 渡劫双击 / 渡难闪避），玩家每局都要重新判断该先打谁。
    //   走 _rng 洗位，PVP 双端同源。
    //   枯禅轮回阵（倒三角，V2.2.0 老板任务书）：阵容含魔化谢逊时改锁 1/3/8，谢逊固定 5 号位；
    //   职业绑人、与站位无关（V2.2.1 老板 2026-11-24 纠正）——倒三角会中途轮转，职业必须跟着人走：
    //   渡厄恒防战 / 渡劫恒战士 / 渡难恒飞行。轮转与 8 号位回血由 modules/342 内驱动。
    // V7.17.2：名单/站位/职业映射/触发关卡/倒三角触发人全部改读 content encounters.sanDuLayouts（唯一数据源），
    //   本函数只剩「洗位 + 落表」；洗位骰数随 slots 长度（3 位 = 2 次），与旧实现逐字等价，RNG 契约不变。
    const SAN_DU = C.SAN_DU_LAYOUTS || null;
    let sanDuLayout = null;
    if (SAN_DU && Array.isArray(enemySquad) && (SAN_DU.stages || []).includes(currentStage)) {
        const sanDuNames = SAN_DU.names || [];
        const hitNames = enemySquad.filter(it => it && it.name && sanDuNames.includes(it.name)).length;
        if (sanDuNames.length > 0 && hitNames === sanDuNames.length) {
            const kuchan = enemySquad.some(it => it && it.name === SAN_DU.kuchanTrigger);
            const layoutCfg = (kuchan ? SAN_DU.kuchan : SAN_DU.normal) || {};
            const slots = (layoutCfg.slots || []).slice();
            for (let i = slots.length - 1; i > 0; i--) {
                const j = _rng.nextInt(0, i);
                [slots[i], slots[j]] = [slots[j], slots[i]];
            }
            sanDuLayout = new Map();
            sanDuNames.forEach((n, i) => {
                const role = kuchan ? (layoutCfg.roleByName || {})[n] : (layoutCfg.roleByPos || {})[String(slots[i])];
                sanDuLayout.set(n, { pos: slots[i], role });
            });
        }
    }

    if (enemySquad) {
        let enemyPosSet = new Set();
        for (let item of enemySquad) {
            if (typeof item === 'object' && item.name) {
                const sanDuRole = sanDuLayout ? (sanDuLayout.get(item.name) || {}).role : null;
                const wuDangSlot = wuDangSlotByName && wuDangSlotByName.get(item.name);
                const itemRole = wuDangSlot ? wuDangSlot[1] : (sanDuRole || item.role || resolveEnemyRole(item.name));
                let unit = new Unit(item.name, item.m, itemRole, CAMP_TYPES.ENEMY);
                unit.pos = null; unit.init(_rng); unit.applyBonus();
                if (wuDangSlot) {
                    unit.pos = wuDangSlot[0]; setStateOriginalPos(unit, wuDangSlot[0]); enemyPosSet.add(wuDangSlot[0]);
                }
                enemyUnits.push(unit);
                usedEnemyNames.push(item.name);
            } else {
                let mVal = item;
                // 2026-12-01 老板拍板：数字槽统一改「R」＝每槽均匀随机 97/100/104（关间爬坡取消，
                //   强度微调走「额外混入」三档概率旋钮）。固定梯子模板已随 content 一起退役。
                if (mVal === 'R') mVal = [97, 100, 104][_rand(0, 2)];
                // 筛池按池档 poolTier（入池资格），不再拿数值档 m 当条件；取出的 m 仍用于建单位
                let pool = Object.entries(ENEMY_M).filter(([n]) => ENEMY_POOL_TIER[n] === mVal);
                let name = null;
                const squadDefs = Object.values(C.ENEMY_SQUADS).flat();
                for (let def of squadDefs) { if (typeof def === 'object' && def.m === mVal && !usedEnemyNames.includes(def.name)) { name = def.name; break; } }
                if (!name && pool.length > 0) {
                    let attempts = 0;
                    while ((!name || usedEnemyNames.includes(name)) && attempts < 50) { let pick = pool[_rand(0, pool.length - 1)]; name = pick[0]; attempts++; }
                }
                if (!name) {
                    name = makeFallbackName(usedEnemyNames);
                }
                // 具名角色填数值空位时用「自身职业」，不再四选一乱抽——
                //   老板实测何太冲（昆仑·远程）偶尔顶着"防战"出场：该路径职业原本与身份无关。
                //   无名杂兵（空闻/班淑娴等，不在 characters 表）保持随机，当作阵容变数。
                const role = resolveEnemyRole(name);
                let unit = new Unit(name, mVal, role, CAMP_TYPES.ENEMY);
                unit.pos = null; unit.init(_rng); unit.applyBonus();
                enemyUnits.push(unit);
                usedEnemyNames.push(name);
            }
        }
        // 关卡补员规则（原则1 数据化，表在 CONFIG.STAGE_EXTRA_RECRUITS）：本段不再写死关卡号/人名，
        //   如第 5 关玄冥二老齐出补 1 名 M104 兵 = 表里一条 { stage:5, requireNames:['鹿杖客','鹤笔翁'], extraM:104 }。
        for (const rule of C.STAGE_EXTRA_RECRUITS || []) {
            if (rule.stage !== currentStage) continue;
            if (!(rule.requireNames || []).every(n => enemyUnits.some(u => u.name === n))) continue;
            let extraM = rule.extraM;
            let pool = Object.entries(ENEMY_M).filter(([n]) => ENEMY_POOL_TIER[n] === extraM);
            let usedNames = enemyUnits.map(u => u.name);
            let name = null;
            while ((!name || usedNames.includes(name)) && pool.length > 0) {
                let pick = pool[_rand(0, pool.length - 1)];
                name = pick[0];
                if (usedNames.includes(name)) { name = null; pool.splice(pool.indexOf(pick), 1); }
            }
            if (!name) {
                name = makeFallbackName(usedEnemyNames);
            }
            // 职业解析与具名兵同口径：content `role` 字段 > tags 命中 CONFIG.ROLES 或标枪
            //   （此前这里只掷 C.ROLES 随机四选一，M104 池抽到唐文亮会给错职业）
            const role = resolveEnemyRole(name);
            let extraUnit = new Unit(name, extraM, role, CAMP_TYPES.ENEMY);
            extraUnit.init(_rng); extraUnit.applyBonus();
            enemyUnits.push(extraUnit);
            // V7.6.7：补位单位必须登记进 usedEnemyNames，否则下方「额外混入」去重守卫看不到它，
            //   会再混入同名 M104（第5关玄冥局曾刷出「唐文亮×2 / 何太冲×2」）
            usedEnemyNames.push(name);
        }
        // 应用额外混入：生产随机只替换无名普通杂兵，找不到空位则放弃本轮，绝不顶替关卡固定精英。
        //   dev 强制（en === forceWeakElite，点了六大派具名按钮）走四级降级，保证三关都能出场：
        //     ① 无名杂兵（与生产同口径）→ ② 非写死、非固定精英的具名弱精英
        //     → ③ 人数 < 5 直接追加（第 8 关三渡 4 人局）→ ④ 满员且全写死时顶最后一个非固定精英位（第 3 关）
        //   为什么：第 1 关 5 人全 named、第 3 关 5 人全在 enemySquad、第 8 关只有 4 人，
        //     原逻辑一律 targetIdx<0 → continue，点了按钮不出人也不报错（2026-12-12 老板报「空闻按钮进去没空闻」）。
        //   生产随机混入仍是「只顶无名」，2026-12-03「第三关俞岱岩被顶替」的修复不受影响。
        const isFixedElite = (u) => fixedEnemyEliteNames.has(u.name);
        const isSquadLocked = (u) => enemySquad.some(it => it && it.name === u.name);   // 变体写死的名字（武当五侠等）：它们 named 仍是 false，会被当无名杂兵换掉（2026-12-03 老板报第三关俞岱岩变空闻、站位全乱）
        const isNamedUnit = (u) => (getGameData()?.characters?.[u.name] || getGameData()?.characters?.[baseHeroName(u.name)])?.named === true;
        for (const en of extraEnemyElites) {
            if (usedEnemyNames.includes(en)) continue;
            const ch = getGameData()?.characters?.[en];
            const m = ch?.m;
            if (m == null) throw new Error(`六大派额外混入缺 characters.${en}.m`);
            const devForced = en === forceWeakElite;
            let targetIdx = enemyUnits.findIndex(u => !isFixedElite(u) && !isSquadLocked(u) && !isNamedUnit(u));   // ①
            if (targetIdx < 0 && devForced) targetIdx = enemyUnits.findIndex(u => !isFixedElite(u) && !isSquadLocked(u));   // ②
            let append = false;
            if (targetIdx < 0 && devForced && enemyUnits.length < 5) { targetIdx = enemyUnits.length; append = true; }   // ③
            if (targetIdx < 0 && devForced) {   // ④
                for (let i = enemyUnits.length - 1; i >= 0; i--) { if (!isFixedElite(enemyUnits[i])) { targetIdx = i; break; } }
            }
            if (targetIdx < 0) {
                if (devForced) console.warn(`[dev] 第 ${currentStage} 关无可替换位（全为固定精英），强制 ${en} 未生效`);
                continue;                                          // 全被固定精英/具名填满 → 放弃，不 append
            }
            const role = ch?.role || (ch?.tags?.find(t => C.ROLES.includes(t))) || C.ROLES[0];
            const newUnit = new Unit(en, m, role, CAMP_TYPES.ENEMY);
            newUnit.pos = null;
            newUnit.init(_rng);
            newUnit.applyBonus();
            if (!append) {
                const oldName = enemyUnits[targetIdx].name;
                const oldIdx = usedEnemyNames.indexOf(oldName);
                if (oldIdx >= 0) usedEnemyNames.splice(oldIdx, 1);
            }
            if (append) enemyUnits.push(newUnit); else enemyUnits[targetIdx] = newUnit;
            usedEnemyNames.push(en);
        }
        // 强制指定六大派带技能角色出场（dev-index 🧪 按钮，2026-11-10）：同 _forceMingUnit 口径，
        //   M/职业读 content characters 单一真源；先顶无名杂兵，顶不掉满员换最后一个（阵容人数不变，保站位模板）
        const forceSectUnit = GlobalStore.get('forceSectUnit');
        if (forceSectUnit) {
            if (!enemyUnits.some(u => u.name === forceSectUnit)) {
                const chDef = getGameData() && getGameData().characters && getGameData().characters[forceSectUnit];
                if (!chDef || chDef.m == null) throw new Error(`forceSectUnit 无效（characters 表缺 ${forceSectUnit} 或缺 m）`);
                const role = resolveEnemyRole(forceSectUnit);
                let unit = new Unit(forceSectUnit, chDef.m, role, CAMP_TYPES.ENEMY);
                unit.pos = null; unit.init(_rng); unit.applyBonus();
                const plainIdx = enemyUnits.findIndex(u => !usedEnemyNames.includes(u.name));
                if (plainIdx >= 0) {
                    const oldName = enemyUnits[plainIdx].name;
                    const oldIdx = usedEnemyNames.indexOf(oldName);
                    if (oldIdx >= 0) usedEnemyNames.splice(oldIdx, 1);
                    enemyUnits[plainIdx] = unit;
                } else if (enemyUnits.length >= 5) {
                    const oldName = enemyUnits[enemyUnits.length - 1].name;
                    const oldIdx = usedEnemyNames.indexOf(oldName);
                    if (oldIdx >= 0) usedEnemyNames.splice(oldIdx, 1);
                    enemyUnits[enemyUnits.length - 1] = unit;
                } else {
                    enemyUnits.push(unit);
                }
                usedEnemyNames.push(forceSectUnit);
            }
        }
        let allUnits = [...enemyUnits];
        // 站位模板：变体自带优先，否则回落关卡级模板（结构优化二十五拆出 377 时漏留此计算式）
        const template = variantPosTemplate || (C.ENEMY_POS_TEMPLATES && C.ENEMY_POS_TEMPLATES[currentStage] ? C.ENEMY_POS_TEMPLATES[currentStage] : null);
        placeSixSectsUnits({ allUnits, template, currentStage, enemyPosSet, sanDuLayout, C, _rng, _rand, getGameData });
        enemyTeam = allUnits;
    }

    return { enemyTeam, encounterVariant };
}
