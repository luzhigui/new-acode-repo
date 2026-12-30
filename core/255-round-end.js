// core/255-round-end.js — 回合末端胜负判定与收尾结算（从 core/210 拆出）
// 预估字节数：约 4.9 KB（4870 字节）
// V1.0.1 | 2026-12-29 收尾死亡统一走 resolveDeaths，去掉 finalizeDeaths 静默杀漏死亡事实
// V1.0.0 | 2026-12-25 从 core/210-battle-round.js 拆出 judgeWinner / finalizeRoundEnd，保持原调用顺序
import { setDeadFlag } from './218-state-keys.js';
export const VER = 'core/255-round-end.js V1.0.1';

import { CONFIG } from './201-config-5v5.js';
import { eventBus } from '../infra/101-event-bus.js';
import { emitEvent, killUnit, getStat } from './214-battle-shared.js';
import { resolveDeaths } from './213-battle-attack-edge.js';
import { FACT_TYPES, UNIT_EVENT_TYPES, SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { flushBattleEvents, pushFact } from '../infra/102-core-utils.js';
import { destroyHorse } from './205-battle-horse.js';
import { teamAliveOrPending } from './227-battle-round-prep.js';

const C = CONFIG;

// 胜负判定唯一出口：团灭 / 不争 / 平局。
// 两个开关是为了让两个调用点的行为逐字不变（不是兜底，是两处语义本来就不同）：
//   checkNoContend：步末 true（不争 = 明教胜）；回合末 false（不争只在步末判，回合末不重复判）
//   checkMaxRound ：步末 false（平局只在整回合走完后判）；回合末 true
export function judgeWinner(A, B, round, { checkNoContend = true, checkMaxRound = false } = {}) {
    const aAlive = teamAliveOrPending(A);
    const bAlive = teamAliveOrPending(B);
    if (!aAlive) return { winner: '六大派', done: true, noContendNames: null };
    if (!bAlive) return { winner: '明教', done: true, noContendNames: null };
    if (checkNoContend) {
        const bAliveUnits = B.filter(u => u.alive);
        if (bAliveUnits.length > 0 && bAliveUnits.every(u => u.noContend)) {
            // 名字去重，防止日志里出现「张三丰、张三丰」的滑稽画面
            const names = [...new Set(bAliveUnits.map(u => u.name))].join('、');
            return { winner: '明教', done: true, noContendNames: names };
        }
    }
    if (checkMaxRound && round >= C.MAX_ROUND) return { winner: '平局', done: true, noContendNames: null };
    return { winner: null, done: false, noContendNames: null };
}

export function finalizeRoundEnd(A, B, ctx) {
    [A, B].forEach(team => {
        for (let i = team.length - 1; i >= 0; i--) {
            const u = team[i];
            u.state._resting = false;
        }
    });

    destroyHorse(A, ctx.log); destroyHorse(B, ctx.log);

    // 胜负判定唯一出口（团灭 / 平局）；不争只在步末判，回合末不重复判
    // 回合最后一手阵亡时 pending 复活者不算团灭，让流程进入下一回合由 flushHolyFireRoundStart 兜底复活后再定胜负
    const verdict = judgeWinner(A, B, ctx.round, { checkNoContend: false, checkMaxRound: true });
    const winner = verdict.winner;
    const done = verdict.done;

    eventBus.emit(SIGNAL_TYPES.ON_ROUND_END, { A, B, log: ctx.log, forced: true });

    if (winner) {
        // 平局不清场：原写法 `winner === '明教' ? B : A` 把「平局」归进了 else 分支，
        //   平局时整队明教被 killUnit 标死 → 格子上挂出一片死亡特效（老板 2026-11-23 报）。
        //   平局双方都没输，谁都不该演死亡。
        const losers = winner === '明教' ? B : (winner === '六大派' ? A : []);
        losers.forEach(u => {
            // 终局清场也要留死亡事实（字段与 resolveDeaths 完全一致：uid/name/camp/reason/hpBefore/hpAfter）。
            //   只对清场时仍活着的单位记账：已阵亡者早在 resolveDeaths 落过 UNIT_DEATH，重复记会多出死亡。
            const wasAlive = u.alive;
            const hpBefore = u.hp;
            // 死亡收口统一走 killUnit（内部 ignoreCap=true：这是状态收口而非受伤，不能被 _dmgCap 截断，否则死者 hp>0）
            killUnit(u, null, '战斗结束');
            u.alive = false;
            setDeadFlag(u, true);
            emitEvent(u, UNIT_EVENT_TYPES.HP_CHANGE, { hp: 0, maxHp: u.maxHp, alive: false, atk: getStat(u, 'atk'), def: getStat(u, 'def'), _isDead: true });
            if (wasAlive) {
                pushFact(ctx.log, FACT_TYPES.UNIT_DEATH, {
                    uid: u.uid, name: u.name, camp: u.camp,
                    reason: '终局清场', hpBefore, hpAfter: u.hp
                });
            }
        });
    }

    pushFact(ctx.log, FACT_TYPES.ROUND_END, { round: ctx.round });

    const endEvents = flushBattleEvents();

    resolveDeaths(A, B, ctx.log);
    return { winner, done, endEvents };
}
