import { setStateOriginalPos } from '../core/218-state-keys.js';
// modules/377-six-sects-position.js — 六大派站位编排（从 modules/363 buildSixSectsTeam 拆出）：
//   三渡锁位 / 张三丰 1 号位 / 模板凑职业与排位 / 唐文亮标枪位 / 周芷若宋青书落位 / 其余精英与随机补位。
// 预估字节数：约 10.0 KB（10240 字节）
// V1.0.1 | 2026-12-25 #419 附带修复：恢复调用方传入 template/currentStage，去掉与形参冲突的重复 let template 声明（结构优化二十五漏搬）
// V1.0.3 | 2026-12-29 随机精英关（第1关）周芷若/宋青书不在固定池也被当普通兵排位：改从 allUnits 提前摘出，统一走专属落位优先表
// V1.0.2 | 2026-12-25 修 zhouPriority 块作用域泄漏（ReferenceError: zhouPriority is not defined）：提到 if 外层
export const VER = 'modules/377-six-sects-position.js V1.0.3';
import { hasHeroFlag } from '../core/202-unit.js';
import { ROLE_TYPES } from '../infra/106-battle-enums.js';
import { baseHeroName } from '../core/202-unit.js';

export function placeSixSectsUnits({ allUnits, template, currentStage, enemyPosSet, sanDuLayout, C, _rng, _rand, getGameData }) {
    const enemyElitePosMap = Object.entries(C.ENEMY_ELITE_POS_FLAGS_MAP);
        // 三渡正三角锁位：2/7/9 号位 + 炎魔狮王 5 号位（先占位，模板排位与随机补齐自动跳过）
        //   枯禅轮回阵（倒三角）：三渡锁 1/3/8，魔化谢逊锁 5 号位（同先占位口径）
        if (sanDuLayout) {
            for (const u of allUnits) {
                const lay = sanDuLayout.get(u.name);
                if (!lay) continue;
                u.pos = lay.pos; setStateOriginalPos(u, lay.pos); enemyPosSet.add(lay.pos);
            }
            const blazeKing = allUnits.find(u => u.name === '炎魔狮王');
            if (blazeKing) { blazeKing.pos = 5; setStateOriginalPos(blazeKing, 5); enemyPosSet.add(5); }
            const demonXiexun = allUnits.find(u => u.name === '魔化谢逊');
            if (demonXiexun) { demonXiexun.pos = 5; setStateOriginalPos(demonXiexun, 5); enemyPosSet.add(5); }
        }
        // template 由调用方 modules/363 算好传入（结构优化二十五漏搬计算式，此处不再重复声明）
        if (template && Object.keys(template).length === 0) template = null;
        let eliteUnits = allUnits.filter(u => C.ELITE_POOL && C.ELITE_POOL[currentStage] && C.ELITE_POOL[currentStage].some(e => e.name === u.name));
        // 第1关随机精英关（encounters.randomEliteStages）：周芷若/宋青书不在本关固定池，仍必须走专属落位优先表，
        //   否则会被当普通兵按模板/随机塞到 1 号位（体检 9135 实证）。先从 normalUnits 摘出，后面统一按身份落位。
        const zhou = allUnits.find(u => u.isZhouZhiruo);
        const song = allUnits.find(u => hasHeroFlag(u, 'isSongQingshu'));
        let normalUnits = allUnits.filter(u => !eliteUnits.includes(u) && u !== zhou && u !== song);
        // 张三丰固定1号位：普通兵排位之前先锁，其他单位不许占
        //   识别范围必须是 allUnits 而非 eliteUnits：eliteUnits 只收「本关固定池」的精英，
        //   张三丰按 M107 混入第 3~7 关时不在池里，旧版就此当普通兵走模板/随机位（实证 seed7 s7 落 9 号位）。
        const zhangSanfeng = allUnits.find(u => u.isZhangSanfeng);
        if (zhangSanfeng && !enemyPosSet.has(1)) {
            zhangSanfeng.pos = 1;
            setStateOriginalPos(zhangSanfeng, 1);
            enemyPosSet.add(1);
        }
        if (template) {
            let roleCounts = { [ROLE_TYPES.WARRIOR]: 0, [ROLE_TYPES.DEFENDER]: 0, [ROLE_TYPES.RANGED]: 0, [ROLE_TYPES.FLYER]: 0 };
            normalUnits.forEach(u => { if (roleCounts[u.role] !== undefined) roleCounts[u.role]++; });
            let templateNeeds = {};
            for (let [role, poses] of Object.entries(template)) { if (role === 'random') continue; templateNeeds[role] = poses.length; }
            // 具名角色（characters 表且有 ROLES tag，如 何太冲=远程）：职业是身份，不参与下面的凑模板改职
            //   补 content `role` 字段（标枪等非 CONFIG.ROLES 职业）同判 isTagFixed
            const isTagFixed = (u) => { const gd = getGameData()?.characters || {}; const ch = gd[u.name] || gd[baseHeroName(u.name)]; return !!(ch && (ch.role || (ch.tags.find(t => C.ROLES.includes(t))))); };
            for (let role of [ROLE_TYPES.DEFENDER, ROLE_TYPES.RANGED, ROLE_TYPES.FLYER, ROLE_TYPES.WARRIOR]) {
                let need = templateNeeds[role] || 0;
                let current = roleCounts[role] || 0;
                let shortage = need - current;
                if (shortage > 0) {
                    // 具名角色不参与凑模板改职（V7.5.17 只守了抽名这步，会把何太冲改成飞行）——缺位留给无名杂兵
                    let others = normalUnits.filter(u => u.role !== role && (templateNeeds[u.role] || 0) < (roleCounts[u.role] || 0) && !isTagFixed(u));
                    for (let i = 0; i < Math.min(shortage, others.length); i++) { roleCounts[others[i].role]--; others[i].role = role; roleCounts[role]++; }
                }
            }
            normalUnits.forEach(u => { u.init(_rng); u.applyBonus(); });
        }
        if (template) {
            for (let [role, poses] of Object.entries(template)) {
                if (role === 'random') continue;
                for (let pos of poses) {
                    let unit = normalUnits.find(u => u.role === role && u.pos == null);
                    if (unit && !enemyPosSet.has(pos)) { unit.pos = pos; setStateOriginalPos(unit, pos); enemyPosSet.add(pos); }
                }
            }
        }
        // 唐文亮（标枪弱精英）：恒定落中后排 4~9——「标枪」不是模板职业，模板排位挑不到他，
        //   故在模板排位之后、周芷若/宋青书等精英之前，按身份优先表抢位（1~3 仅作极端挤占兜底）
        const twJavelin = normalUnits.find(u => u.isTangWenLiang && u.pos == null);
        if (twJavelin) {
            // V7.5.24 老板口径「456789 随机」：旧版恒抢 4 号（优先表第一顺位），把宋青书挤到 3 号挨集火
            //   （评测实证第3关宋青书行唐文亮 Δ+4.2 = 帮明教杀宋青书的假增益）。改每局 4~9 洗牌随机（_rng 种子化，评测可复现），
            //   全占才走原优先表 1~3 兜底
            const twOrder = (C.ENEMY_ELITE_POS_FLAGS_MAP.isTangWenLiang || []).slice(0, 6);
            if (twOrder.length !== 6) throw new Error('[modules/377] 缺 roster.enemyElitePos.isTangWenLiang 前 6 位');
            for (let i = twOrder.length - 1; i > 0; i--) {
                const j = _rng.nextInt(0, i);
                const tmp = twOrder[i]; twOrder[i] = twOrder[j]; twOrder[j] = tmp;
            }
            // 唐文亮的"优先兜底数组"也走 content（content.roster.enemyElitePos.isTangWenLiang）；
            //   他不走 general 循环（不是 eliteUnits），此处显式引用
            // 缺配置当场抛错：内置 1~9=隐性第二真源，改配置却悄悄不生效
            const twPriority = C.ENEMY_ELITE_POS_FLAGS_MAP.isTangWenLiang;
            if (!Array.isArray(twPriority)) throw new Error('[modules/330] 缺 roster.enemyElitePos.isTangWenLiang（content/001-game-data.json）：唐文亮站位优先唯一真源，禁止内置 1~9 兜底');
            for (const p of twOrder.concat(twPriority)) {
                if (!enemyPosSet.has(p)) { twJavelin.pos = p; setStateOriginalPos(twJavelin, p); enemyPosSet.add(p); break; }
            }
        }
        // zhou/song 已在函数开头从 allUnits 取好（含随机精英关）
        // V1.0.2：zhouPriority 提到外层——原先声明在 if(zhou && pos==null) 块内，周芷若已占位/不在场时
        //   宋青书落位段读到未定义变量抛 ReferenceError（xiaozhao 两用例崩在 buildSixSectsTeam）。
        const zhouPriority = C.ENEMY_ELITE_POS_FLAGS_MAP.isZhouZhiruo;
        if (zhou && zhou.pos == null) {
            if (!Array.isArray(zhouPriority)) throw new Error('[modules/377] 缺 roster.enemyElitePos.isZhouZhiruo');
            let placed = false;
            for (const p of zhouPriority) { if (!enemyPosSet.has(p)) { zhou.pos = p; setStateOriginalPos(zhou, p); enemyPosSet.add(p); placed = true; break; } }
            if (!placed) { const fallbackPos = zhouPriority[0]; let displaced = normalUnits.find(u => u.pos === fallbackPos); if (displaced) { displaced.pos = null; setStateOriginalPos(displaced, -1); } zhou.pos = fallbackPos; setStateOriginalPos(zhou, fallbackPos); enemyPosSet.add(fallbackPos); }
        }
        if (song && song.pos == null) {
            // V7.5.25 宋青书落位修复（老板报「唐文亮一上宋青书就被挤前排暴毙」，探针实证：锁定唐文亮臂
            //   宋青书 75% 落 2/3 号、阵亡率 22%，自然臂 80% 落 4 号、阵亡率 12%）：
            //   他是飞行职业（m107），周芷若不在时却按「从 1 号找第一个空位」落前排——唐文亮占掉一个后排位就被顶到 2 号挨集火。
            //   改为无周芷若时从 4 号（中后排）找起，全占才回落 1~3；有周芷若（第4关）保持原「顺延在周芷若之后」不动
            const zhouPos = zhou ? zhou.pos : 0;
            const songPriority = C.ENEMY_ELITE_POS_FLAGS_MAP.isSongQingshu;
            if (!Array.isArray(songPriority)) throw new Error('[modules/377] 缺 roster.enemyElitePos 宋青书站位优先');
            const songOrder = zhouPriority && zhou ? songPriority.filter(p => p > zhouPos).concat(songPriority.filter(p => p <= zhouPos)) : songPriority;
            let placed = false;
            for (const p of songOrder) { if (!enemyPosSet.has(p)) { song.pos = p; setStateOriginalPos(song, p); enemyPosSet.add(p); placed = true; break; } }
            if (!placed) { let backPos = zhouPos + 1; if (backPos <= 9) { let displaced = normalUnits.find(u => u.pos === backPos); if (displaced) { displaced.pos = null; setStateOriginalPos(displaced, -1); } song.pos = backPos; setStateOriginalPos(song, backPos); enemyPosSet.add(backPos); } }
        }
        const otherElites = eliteUnits.filter(u => u !== zhou && u !== song && u !== zhangSanfeng && u.pos == null);
        // 身份优先表见 content.roster.enemyElitePos（未命中回落默认 1→9）
        for (let u of otherElites) {
            let priority;
            const hit = enemyElitePosMap.find(([flag]) => u[flag]);
            priority = hit ? hit[1] : C.ENEMY_ELITE_POS_FALLBACK;
            for (const p of priority) { if (!enemyPosSet.has(p)) { u.pos = p; setStateOriginalPos(u, p); enemyPosSet.add(p); break; } }
            if (u.pos == null) { let p = priority[0]; let displaced = normalUnits.find(u2 => u2.pos === p); if (displaced) { displaced.pos = null; setStateOriginalPos(displaced, -1); } u.pos = p; setStateOriginalPos(u, p); enemyPosSet.add(p); }
        }
        let unplacedNormals = normalUnits.filter(u => u.pos == null);
        let emptyEnemySlots = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(p => !enemyPosSet.has(p));
        for (let u of unplacedNormals) { if (emptyEnemySlots.length > 0) { let idx = _rand(0, emptyEnemySlots.length - 1); u.pos = emptyEnemySlots[idx]; setStateOriginalPos(u, u.pos); enemyPosSet.add(emptyEnemySlots[idx]); emptyEnemySlots.splice(idx, 1); } }
}
