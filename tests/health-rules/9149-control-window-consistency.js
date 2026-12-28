export const VER = 'tests/health-rules/9149-control-window-consistency.js V1.1.1';
import { FACT_TYPES } from '../../infra/106-battle-enums.js';
const CONTROL_WORDS = ['点穴', '布袋', '眩晕', '换位', '寒冰', '定身', '惑心'];
const RELEASE_WORDS = ['布袋放生', '布袋憋死'];
function nameMap(a, e) {
  const m = new Map();
  for (const list of [a, e]) for (const u of list || []) if (u && u.name != null) m.set(u.name, u);
  return m;
}
export const rule302 = {
  group: '控制与意识回归',
  name: '眩晕定身控制窗口一致(回归)',
  test: function (ctx, log, beforeA, beforeE, afterA, afterE, facts) {
    const fs = (facts && facts.length ? facts : (ctx && ctx.facts) || []);
    if (fs.length === 0) return 'pass';
    const roster = nameMap(beforeA, beforeE);
    const dynamicRoster = new Set(roster.keys());
    const finalAll = [...(afterA || []), ...(afterE || [])];
    const finalByName = nameMap(finalAll, []);
    const finalDead = new Set();
    for (const u of finalAll) if (u && u.alive === false) finalDead.add(u.uid);
    let round = 1;
    const maxRound = { v: 1 };
    const sources = new Map();
    const lastSource = new Map();
    const msgs = [];
    const pushStuns = [];
    const dianXue = [];
    const bagPut = [];
    const skips = [];            // {index, round, uid, name, via}
    const attacks = [];          // {index, round, uid, name}
    const releases = [];         // {index, round, uid, name}
    function addSource(uid, name, index, kind) {
      const s = { index, round, kind };
      if (!sources.has(uid)) sources.set(uid, []);
      sources.get(uid).push(s);
      lastSource.set(uid, s);
    }
    fs.forEach((f, index) => {
      const t = f && f.factType;
      if (!t) return;
      const d = f.data || {};
      if (t === FACT_TYPES.ROUND_START) {
        round = d.round || round;
        if (round > maxRound.v) maxRound.v = round;
        return;
      }
      if (t === FACT_TYPES.SUMMON_UNIT) {
        if (d.summonName) dynamicRoster.add(d.summonName);
        return;
      }
      if (t === FACT_TYPES.PUSH_STUN) {
        const tg = d.target || {};
        if (!tg.uid || (!dynamicRoster.has(tg.name) && !finalByName.has(tg.name))) {
          msgs.push(`定身目标不在名册：${tg.name || tg.uid}`);
        }
        if (tg.uid) {
          pushStuns.push({ uid: tg.uid, name: tg.name, index, round });
          addSource(tg.uid, tg.name, index, 'pushStun');
        }
      } else if (t === FACT_TYPES.MIND_CONTROL_SWAP) {
        for (const s of d.swaps || []) {
          if (s && s.uid) addSource(s.uid, s.name, index, 'mindSwap');
        }
      } else if (t === FACT_TYPES.SKILL_ANNOUNCE) {
        const note = d.note || '';
        const uid = d.floatUid != null ? d.floatUid : d.unitUid;
        if (/弹指神通/.test(d.skillName || '') && /点中/.test(note) && /穴道/.test(note) && uid != null) {
          const victim = /点中\s*(.+?)\s*穴道/.exec(note);
          const nm = victim ? victim[1] : null;
          dianXue.push({ uid, name: nm, index, round });
          addSource(uid, nm, index, 'dianXue');
        } else if (/布袋/.test(d.skillName || '') && /装袋|保护/.test(note) && uid != null) {
          const vm = /把\s*(.+?)\s*装进布袋/.exec(note);
          const victim = vm ? vm[1] : (d.floatName || d.unitName);
          const tm = /本回合末放出|下一回合末放出/.exec(note);
          bagPut.push({ uid, index, round, name: victim, caster: d.unitName, timing: tm ? tm[0] : '' });
          addSource(uid, victim, index, 'bagPut');   // 装袋本身就是合法控制源（袋中跳过不该判「来源晚于跳过」）
        } else if (/布袋/.test(d.skillName || '') && RELEASE_WORDS.some(w => note.includes(w)) && uid != null) {
          releases.push({ index, round, uid, name: d.unitName });
        } else if ((/红血/.test(d.skillName || '') || /两仪互换/.test(d.skillName || '')) && uid != null) {
          releases.push({ index, round, uid, name: d.unitName });
          if (d.skillName === '红血' && d.swap && d.swap.aUid != null) releases.push({ index, round, uid: d.swap.aUid, name: null });
        } else if (CONTROL_WORDS.some(w => note.includes(w)) && uid != null) {
          addSource(uid, d.unitName, index, 'announce');
        }
      } else if (t === FACT_TYPES.PASS) {
        const u = d.unit || {};
        if (u.uid && /眩晕/.test(d.reason || '')) {
          skips.push({ index, round, uid: u.uid, name: u.name, via: 'pass' });
        }
      } else if (t === FACT_TYPES.STUN_SKIP) {
        skips.push({ index, round, uid: null, name: d.unitName, via: 'stunSkip' });
        if (!dynamicRoster.has(d.unitName) && !finalByName.has(d.unitName)) {
          msgs.push(`眩晕跳过单位不在名册：${d.unitName || '?'}`);
        }
      } else if (t === FACT_TYPES.ATTACK) {
        const a = d.attacker || {};
        if (a.uid) attacks.push({ index, round, uid: a.uid, name: a.name });
      }
    });
    for (const s of skips) {
      if (!s.uid) continue;
      const src = sources.get(s.uid) || [];
      const hasEarlier = src.some(x => x.index < s.index) || skips.some(x => x.uid === s.uid && x.index < s.index);
      const hasLater = src.some(x => x.index > s.index);
      if (!hasEarlier && hasLater) {
        msgs.push(`控制来源晚于眩晕跳过：${s.name}（第 ${s.round} 回合）`);
      }
    }
    for (const p of pushStuns) {
      if (finalDead.has(p.uid)) continue;
      for (const s of skips) {
        if (s.index <= p.index || s.round <= p.round) continue;
        if (s.uid !== p.uid && !(s.uid == null && s.name === p.name)) continue;
        const newer = (sources.get(p.uid) || []).some(x => x.index > p.index && x.index < s.index);
        if (!newer) {
          msgs.push(`眩晕跨回合残留：${p.name} 第 ${p.round} 回合定身，第 ${s.round} 回合仍被跳过`);
          break;
        }
      }
    }
    for (const p of pushStuns) {
      for (const at of attacks) {
        if (at.index <= p.index || at.uid !== p.uid) continue;
        if (at.round !== p.round) continue;
        const released = releases.some(r => r.index > p.index && r.index < at.index && r.uid === p.uid);
        if (!released) {
          msgs.push(`定身当回合仍出手：${p.name} 第 ${at.round} 回合攻击（定身于同回合）`);
          break;
        }
      }
    }
    for (const dx of dianXue) {
      for (const s of skips) {
        if (s.index <= dx.index) continue;
        if (s.uid !== dx.uid && !(s.uid == null && dx.name && s.name === dx.name)) continue;
        const srcs = sources.get(dx.uid) || [];
        const newer = srcs.some(x => x.index > dx.index && x.index < s.index);
        if (!newer && s.round > dx.round) {
          msgs.push(`点穴宣称「本回合无法行动」但仍跳过：${dx.name || dx.uid} 第 ${dx.round}→${s.round} 回合`);
          break;
        }
      }
    }
    for (const bp of bagPut) {
      const rel = releases.find(r => r.uid === bp.uid && r.index > bp.index);
      if (!rel) {
        msgs.push(`布袋入袋后未见放出公告：${bp.name || bp.uid}（第 ${bp.round} 回合）`);
        continue;
      }
      const roundStartAt = (from) => fs.findIndex((f, i) => i > from && f && f.factType === FACT_TYPES.ROUND_START);
      if (bp.timing !== '下一回合末放出') {
        const nextRoundStart = roundStartAt(bp.index);
        if (nextRoundStart >= 0 && rel.index > nextRoundStart) {
          msgs.push(`布袋放出越过回合末：${bp.name || bp.uid} 第 ${bp.round} 回合入袋，下一回合开始后才放出`);
        }
      } else {
        const first = roundStartAt(bp.index);
        const second = first >= 0 ? roundStartAt(first) : -1;
        if (second >= 0 && rel.index > second) {
          msgs.push(`布袋放出越过声明窗口：${bp.name || bp.uid} 第 ${bp.round} 回合声明下一回合末放出，第二回合开始后才放出`);
        }
      }
      const nextPut = bagPut.find(p => p.uid === bp.uid && p.index > rel.index);
      const until = nextPut ? nextPut.index : fs.length;
      for (const s of skips) {
        if (s.index <= rel.index || s.index >= until) continue;
        if (s.uid === bp.uid || (s.uid == null && s.name === bp.name)) {
          const newer = (sources.get(bp.uid) || []).some(x => x.index > rel.index && x.index < s.index);
          if (!newer) {
            msgs.push(`布袋放出后仍被眩晕跳过：${bp.name || bp.uid} 第 ${s.round} 回合`);
            break;
          }
        }
      }
    }
    if (msgs.length) return { fail: true, msg: msgs.slice(0, 8).join(' | ') };
    return 'pass';
  }
};
