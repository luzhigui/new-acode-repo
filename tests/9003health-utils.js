import { BUFF_TYPES, CAMP_TYPES, ROLE_TYPES, FACT_TYPES } from '../infra/106-battle-enums.js';
import { getUnitCol, getUnitRow } from '../infra/102-core-utils.js';
export const VER = 'tests/9003health-utils.js V6.8.1';
const _barPrev = new Map();      // uid -> 上次观测到的血条高度(%)，区分"动画回落中"与"卡死残留"
let _gamoeverSeenAt = 0;         // GAMEOVER 首次观测时刻，跳过 auto 推进切换途中的瞬时禁用窗口
const _hpSyncPrev = new Map();   // uid -> 上次观测到的血条高度(%)，区分"受击动画途中"与"真·高度错位"
export function getCellElement(unit, doc) {
    if (!unit || unit.pos == null) return null;
    const gridId = unit.camp === CAMP_TYPES.ALLY ? 'allyGrid' : 'enemyGrid';
    const grid = doc.getElementById(gridId);
    if (!grid) return null;
    const order = unit.camp === CAMP_TYPES.ENEMY ? [7,8,9,4,5,6,1,2,3] : [1,2,3,4,5,6,7,8,9];
    const idx = order.indexOf(unit.pos);
    return idx >= 0 ? grid.children[idx] : null;
}
export function getCellByUid(uid, doc) {
    if (uid == null || !doc) return null;
    return doc.querySelector('#allyGrid .cell[data-uid="' + uid + '"]')
        || doc.querySelector('#enemyGrid .cell[data-uid="' + uid + '"]') || null;
}
export function firstActiveRoundOf(log, name) {
    if (!name) return 0;
    let round = 0, sawAction = false;
    for (const e of (log || [])) {
        if (!e) continue;
        if (e.type === 'round-start' && typeof e.text === 'string') {
            const m = e.text.match(/第(\d+)回合开始/);
            round = m ? parseInt(m[1], 10) : round + 1;
            sawAction = false;
            continue;
        }
        if (e.type === 'attack-group') sawAction = true;
        if (typeof e.text === 'string' && e.text.indexOf(name) !== -1) {
            return sawAction ? round + 1 : round;
        }
    }
    return 0;
}
export function checkUnitHpValidity(unit) {
    const issues = [];
    const fv = unit._frozen;
    const hp = (fv && typeof fv.hp === 'number' && !Number.isNaN(fv.hp)) ? fv.hp : unit.hp;
    const maxHp = (fv && typeof fv.maxHp === 'number' && !Number.isNaN(fv.maxHp)) ? fv.maxHp : unit.maxHp;
    if (typeof maxHp !== 'number' || Number.isNaN(maxHp) || maxHp <= 0) {
        issues.push(unit.name + '血上限非法：' + maxHp);
        return issues;
    }
    if (typeof hp !== 'number' || Number.isNaN(hp)) {
        issues.push(unit.name + '血量非数值：' + hp);
        return issues;
    }
    if (hp < 0) issues.push(unit.name + '血量负数：' + Math.floor(hp));
    if (maxHp > 0 && hp > maxHp) {
        issues.push(unit.name + '血量溢出：' + Math.floor(hp) + '/' + Math.floor(maxHp));
    }
    if (!unit.isWei && unit._baseMaxHp && unit._baseMaxHp > 0 && maxHp > unit._baseMaxHp * 2.5) {
        issues.push(unit.name + '血量异常膨胀：maxHp=' + Math.floor(maxHp) +
            '，初始=' + Math.floor(unit._baseMaxHp) + '，膨胀' + Math.floor(maxHp / unit._baseMaxHp * 100) + '%');
    }
    return issues;
}
export function checkHpBarSync(unit, doc) {
    const issues = [];
    if (!unit.alive || !unit.maxHp) return issues;
    const cell = getCellByUid(unit.uid, doc);
    if (!cell) return issues;
    const bar = cell.querySelector('.hp-bar-inner');
    if (!bar) return issues;
    const actualPct = parseFloat(bar.style.height) || 0;
    const expectedPct = Math.floor((unit.hp / unit.maxHp) * 100);
    if (Math.abs(actualPct - expectedPct) > 5) {
        const prev = _hpSyncPrev.get(unit.uid);
        if (prev === undefined) {
            _hpSyncPrev.set(unit.uid, actualPct);            // 首次观测：可能是动画刚开始，记录后再判
        } else if (Math.abs(prev - actualPct) > 0.05) {
            _hpSyncPrev.set(unit.uid, actualPct);            // 高度仍在变化（动画中）：正常，跳过
        } else {
            issues.push(unit.name + '血条高度异常：当前' + actualPct + '%, 预期' + expectedPct + '%');
            _hpSyncPrev.set(unit.uid, actualPct);
        }
    } else {
        _hpSyncPrev.delete(unit.uid);                        // 已对齐：清状态
    }
    return issues;
}
export function checkHpBarColor(unit, win, doc) {
    const issues = [];
    if (!unit.alive || !unit.maxHp) return issues;
    const cell = getCellByUid(unit.uid, doc);
    if (!cell) return issues;
    const bar = cell.querySelector('.hp-bar-inner');
    if (!bar) return issues;
    try {
        const barColor = win.getComputedStyle(bar).backgroundColor;
        const hpPct = unit.hp / unit.maxHp;
        const expColor = hpPct > 0.7 ? 'rgb(76, 175, 80)' : (hpPct > 0.4 ? 'rgb(255, 152, 0)' : 'rgb(244, 67, 54)');
        if (barColor && barColor !== expColor) {
            issues.push(unit.name + '血条颜色异常：当前' + barColor + ', 预期' + expColor);
        }
    } catch (e) {}
    return issues;
}
export function checkFxOrphans(doc) {
    const issues = [];
    const orphans = doc.querySelectorAll('[data-fx="temporary"]');
    if (!orphans.length) return issues;
    let count = 0;
    for (let i = 0; i < orphans.length; i++) {
        const el = orphans[i];
        if (el.classList.contains('party-particle') || el.classList.contains('star-particle')) continue;
        count++;
    }
    if (count > 5) {
        issues.push('战斗结束后' + count + '个特效未清理');
    }
    return issues;
}
export function checkDeathFxRetention(allUnits, doc, opts) {
    const issues = [];
    const now = Date.now();
    const skipHpBar = !!(opts && opts.skipHpBar);
    for (const u of allUnits) {
        const cell = getCellByUid(u.uid, doc);
        const hasDeadFlash = cell && cell.getAttribute('data-flash') === 'dead';
        const hasDeadMark = cell && cell.querySelector('.dead-mark');
        if (u.hp <= 0 && u.alive === false && cell && !hasDeadFlash && !hasDeadMark) {
            if (u._deathTime && (now - u._deathTime) > 1000) {
                issues.push(u.name + ' UI异常：hp=' + Math.floor(u.hp) + ' alive=false，但格子上没有死亡特效');
            }
        }
        if (!u.alive && u._deathTime && (now - u._deathTime > 4000)) {
            if (cell && (hasDeadFlash || hasDeadMark)) {
                issues.push(u.name + ' UI异常：死亡超过4秒但死亡特效未清除');
            }
        }
        if (!skipHpBar && !u.alive && u.hp <= 0 && cell) {
            const bar = cell.querySelector('.hp-bar-inner');
            const barPct = bar ? (parseFloat(bar.style.height) || 0) : 0;
            if (barPct > 0) {
                const prev = _barPrev.get(u.uid);
                if (prev === undefined) {
                    _barPrev.set(u.uid, barPct);            // 首次观测：可能是动画刚开始，记录后再判
                } else if (barPct < prev - 0.05) {
                    _barPrev.set(u.uid, barPct);            // 仍在回落（动画中）：正常，跳过
                } else {
                    issues.push(u.name + ' UI异常：已阵亡但血条残留，高度=' + barPct + '%');
                    _barPrev.set(u.uid, barPct);
                }
            } else {
                _barPrev.delete(u.uid);                     // 已归零：清状态
            }
        } else if (!u.alive && u.hp <= 0 && !cell) {
            _barPrev.delete(u.uid);                        // 死者已离场（格子移除）：清状态，避免复用 uid 串扰
        }
    }
    return issues;
}
export function checkMeleeFxState(ctx, doc, liveAlly, liveEnemy) {
    const issues = [];
    const allyTeam = (liveAlly && liveAlly.length) ? liveAlly : ((ctx.UI && ctx.UI.allyTeam) || []);
    const enemyTeam = (liveEnemy && liveEnemy.length) ? liveEnemy : ((ctx.UI && ctx.UI.enemyTeam) || []);
    const allUnits = allyTeam.concat(enemyTeam);
    for (const u of allUnits) {
        if (!u.alive || u.isHorse) continue;
        if (u.role !== ROLE_TYPES.WARRIOR && u.role !== ROLE_TYPES.DEFENDER && u.role !== ROLE_TYPES.FLYER) continue;
        const cell = getCellByUid(u.uid, doc);
        if (!cell) continue;
        const isFlyMode = u.state._flyMode === 'fly';
        const isGhostMode = u.state._flyMode === 'ghost';
        if (isFlyMode) {
            const opacity = parseFloat(cell.style.opacity);
            if (opacity > 0.1) {
                issues.push(u.name + ' 飞走模式下原格子未清空，opacity=' + opacity);
            }
        } else if (isGhostMode) {
            const opacity = parseFloat(cell.style.opacity);
            const bg = cell.style.background || '';
            if (opacity > 0.6 || opacity < 0.2) {
                issues.push(u.name + ' 虚影模式下透明度异常：' + opacity + '（预期0.3-0.55）');
            }
            if (bg.indexOf('rgba') === -1 && bg.indexOf('blue') === -1 && bg.indexOf('30,100') === -1) {
                issues.push(u.name + ' 虚影模式下原格子缺少蓝色半透明背景');
            }
        }
        if (cell.getAttribute('data-flash') === 'attack' || cell.getAttribute('data-flash') === 'defend') {
            if (cell._flashStartTime && Date.now() - cell._flashStartTime > 3000) {
                issues.push(u.name + ' 攻击/防御闪光持续超过3秒未消失');
            }
        }
    }
    return issues;
}
const ICON_BUFFER_MS = 1000;
const _missingBuffIconSince = {};
export function checkBuffIcons(ctx, doc, liveAlly) {
    const issues = [];
    const allyTeam = (liveAlly && liveAlly.length) ? liveAlly : ((ctx.UI && ctx.UI.allyTeam) || []);
    const activeBuffs = (ctx.activeBuffs || []).filter(b => !b.target || b.target === CAMP_TYPES.ALLY);
    const doubleStrikeUid = ctx.currentDoubleStrikeUid;
    const BUFF_ICONS = {
        'doubleStrike': '⚡',
        'carry': '👑',
        'cloudBody': '💨',
        'horseFormation': '🐴',
        'meteorShower': '☄️',
        'bloodthirst': '🗡️',
        'fortify': '🛡️',
        'windAssault': '🦅',
        'holyFlame': '🔥',
        'hotBlood': '❤️',
        'mindControl': '🌀'
    };
    function isBenefited(unit, buffKey) {
        switch (buffKey) {
            case BUFF_TYPES.CARRY: {
                const cell = getCellByUid(unit.uid, doc);
                const actualPos = cell ? parseInt(cell.dataset.pos) : unit.pos;
                return actualPos === 5 && unit.alive;
            }
            case BUFF_TYPES.METEOR_SHOWER: return unit.role === ROLE_TYPES.RANGED;
            case BUFF_TYPES.BLOODTHIRST: return unit.role === ROLE_TYPES.WARRIOR;
            case BUFF_TYPES.FORTIFY: return unit.role === ROLE_TYPES.DEFENDER;
            case BUFF_TYPES.WIND_ASSAULT: return unit.role === ROLE_TYPES.FLYER;
            case BUFF_TYPES.CLOUD_BODY: return !unit.state?._cloudBodySkip;
        case BUFF_TYPES.HOLY_FLAME: {
            if (!activeBuffs) return false;
            const holyBuffs = activeBuffs.filter(b => b.key === BUFF_TYPES.HOLY_FLAME);
            return holyBuffs.some(b => {
                const cols = b.cols || (b.col != null ? [b.col] : []);
                const rows = b.rows || (b.row != null ? [b.row] : []);
                return cols.includes(getUnitCol(unit.pos)) || rows.includes(getUnitRow(unit.pos));
            });
        }
            case BUFF_TYPES.HOT_BLOOD: return true;
            case BUFF_TYPES.DOUBLE_STRIKE: return unit.uid === doubleStrikeUid;
            case BUFF_TYPES.HORSE_FORMATION: return false;
            case BUFF_TYPES.MIND_CONTROL: {
                const frontUnit = allyTeam.filter(u => u.alive && !u.isHorse).sort((a, b) => a.pos - b.pos)[0];
                return frontUnit && unit.uid === frontUnit.uid;
            }
            default: return false;
        }
    }
    const liveUids = new Set(allyTeam.filter(u => u && u.alive).map(u => String(u.uid)));
    const liveBuffKeys = new Set(activeBuffs.map(b => b.key));
    for (const k of Object.keys(_missingBuffIconSince)) {
        const sep = k.indexOf('|');
        const uidStr = sep >= 0 ? k.substring(0, sep) : k;
        const buffKey = sep >= 0 ? k.substring(sep + 1) : '';
        if (!liveUids.has(uidStr) || !liveBuffKeys.has(buffKey)) delete _missingBuffIconSince[k];
    }
    for (const unit of allyTeam) {
        if (!unit.alive) continue;
        const cell = doc.querySelector('#allyGrid .cell[data-uid="' + unit.uid + '"]');
        if (!cell) continue;
        const nameEl = cell.querySelector('.cell-name');
        if (!nameEl) continue;
        const nameText = nameEl.textContent || '';
        const benefitedIcons = activeBuffs.filter(b => BUFF_ICONS[b.key] && isBenefited(unit, b.key)).map(b => BUFF_ICONS[b.key]);
        const shownLogos = (nameText.match(/\p{Extended_Pictographic}/gu) || []).length;
        const hasCountBadge = /\d+\/\d+/.test(nameText);
        if (benefitedIcons.length > 0 && shownLogos + (hasCountBadge ? 1 : 0) >= 2) continue;
        for (const buff of activeBuffs) {
            const icon = BUFF_ICONS[buff.key];
            if (!icon) continue;
            const missKey = unit.uid + '|' + buff.key;
            if (!isBenefited(unit, buff.key)) { delete _missingBuffIconSince[missKey]; continue; }
            if (nameText.indexOf(icon) === -1) {
                if (!_missingBuffIconSince[missKey]) {
                    _missingBuffIconSince[missKey] = Date.now();
                } else if (Date.now() - _missingBuffIconSince[missKey] > ICON_BUFFER_MS) {
                    issues.push(unit.name + ' 有' + buff.name + 'Buff，但格子上缺少图标 ' + icon +
                        '（持续' + Math.round((Date.now() - _missingBuffIconSince[missKey]) / 1000) + '秒）');
                    delete _missingBuffIconSince[missKey];
                }
            } else {
                delete _missingBuffIconSince[missKey];
            }
        }
    }
    return issues;
}
export function checkVictoryDanmaku(doc, allyTeam, enemyTeam) {
    const issues = [];
    const allyAlive = allyTeam.filter(u => u.alive);
    const enemyAlive = enemyTeam.filter(u => u.alive);
    let winner = null, aliveCount = 0;
    if (allyAlive.length > 0 && enemyAlive.length === 0) { winner = '明教'; aliveCount = allyAlive.length; }
    else if (enemyAlive.length > 0 && allyAlive.length === 0) { winner = '六大派'; aliveCount = enemyAlive.length; }
    else return issues;
    const bubbles = doc.querySelectorAll('.danmaku-bubble');
    if (bubbles.length === 0) {
        issues.push('UI问题：' + winner + '获胜（' + aliveCount + '人存活），但没有任何胜利弹幕');
    } else if (bubbles.length < aliveCount) {
        issues.push('UI问题：' + winner + '获胜，' + aliveCount + '人存活但只有' + bubbles.length + '条弹幕，缺少' + (aliveCount - bubbles.length) + '条');
    }
    return issues;
}
export function checkBottomButtonStates(ctx, doc) {
    const issues = [];
    if (!doc || !ctx) return issues;
    const win = doc.defaultView || null;
    const gs = ctx.gs;
    if (gs !== 'GAMEOVER') _gamoeverSeenAt = 0;
    else if (!_gamoeverSeenAt) _gamoeverSeenAt = Date.now();
    const stableGamoever = (gs === 'GAMEOVER') && (_gamoeverSeenAt > 0) && (Date.now() - _gamoeverSeenAt > 1200);
    const btnMain = doc.getElementById('btnMain');
    const btnNext = doc.getElementById('btnNext');
    const btnSettle = doc.getElementById('btnSettle');
    const btnPause = doc.getElementById('btnPause');
    const txt = (el) => el ? (el.textContent || '').replace(/\s+/g, '') : '';
    const stage = ctx.currentStage || 0;
    const adjustMode = !!ctx.adjustMode;
    const autoMode = !!ctx.autoMode;
    const bulletTime = !!(win && win.GlobalStore && win.GlobalStore.get('bulletTimeActive'));
    function expectDisabled(el, name, want) {
        if (!el) return;
        const isD = !!el.disabled;
        if (isD !== want) issues.push(name + '按钮 disabled 异常：当前' + (isD ? '禁用(灰)' : '启用') + '，预期' + (want ? '禁用(灰)' : '启用'));
    }
    function expectText(el, name, keyword, not) {
        if (!el) return;
        const t = txt(el);
        const has = t.indexOf(keyword) !== -1;
        if (not ? has : !has) issues.push(name + '按钮文本异常：当前"' + t + '"，' + (not ? '不应含"' + keyword + '"' : '应含"' + keyword + '"'));
    }
    if (gs === 'IDLE') {
        expectDisabled(btnMain, '主按钮', false);
        expectText(btnMain, '主按钮', adjustMode ? '开始' : '调整');
        expectDisabled(btnNext, '下一回合', true);
        expectDisabled(btnSettle, '结算', true);
        expectText(btnSettle, '结算', '快进到底');
        expectDisabled(btnPause, '暂停', true);
    } else if (gs === 'RUNNING') {
        expectDisabled(btnMain, '主按钮', true);
        expectDisabled(btnSettle, '结算', false);
        expectText(btnSettle, '结算', '快进到底');
        if (!bulletTime) {
            expectDisabled(btnPause, '暂停', false);
            expectText(btnPause, '暂停', '暂停');
        }
        if (autoMode) expectDisabled(btnNext, '下一回合', true);
    } else if (gs === 'PAUSED') {
        expectDisabled(btnMain, '主按钮', true);
        expectDisabled(btnSettle, '结算', false);
        expectText(btnSettle, '结算', '快进到底');
        expectDisabled(btnPause, '暂停', false);
        expectText(btnPause, '暂停', '继续');
        if (btnPause && !btnPause.classList.contains('active')) issues.push('暂停按钮在PAUSED状态应高亮(active)');
    } else if (gs === 'GAMEOVER') {
        if (stableGamoever) expectDisabled(btnMain, '主按钮', false);
        expectText(btnMain, '主按钮', stage >= 6 ? '重新' : '下一关');
        expectDisabled(btnNext, '下一回合', false);
        expectText(btnNext, '下一回合', '原班再战');
        expectDisabled(btnSettle, '结算', false);
        expectText(btnSettle, '结算', '随机重开');
        const pvp = !!(win && win.GlobalStore && win.GlobalStore.get('pvpMode'));
        const goPaused = !!(win && win.GlobalStore && win.GlobalStore.get('isPaused'));
        if (pvp) {
            expectDisabled(btnPause, '暂停', true);
        } else {
            expectDisabled(btnPause, '暂停', false);
            expectText(btnPause, '暂停', goPaused ? '继续' : '暂停');
            if (btnPause && btnPause.classList.contains('active') !== goPaused) issues.push('暂停按钮在GAMEOVER状态高亮应与暂停态一致');
        }
    }
    return issues;
}
export function checkModeButtonStates(ctx, doc) {
    const issues = [];
    if (!doc || !ctx) return issues;
    const win = doc.defaultView || null;
    const gs = win && win.GlobalStore;
    const dodgeBtn = doc.getElementById('btnDodgeToggle');
    if (dodgeBtn) {
        const wantActive = !!ctx.dodgeEffectEnabled;
        const isActive = dodgeBtn.classList.contains('active');
        const wantText = wantActive ? '华丽' : '简单';
        const t = (dodgeBtn.textContent || '').trim();
        if (isActive !== wantActive) issues.push('华丽/简单按钮状态异常：active=' + isActive + '，预期=' + wantActive);
        if (t !== wantText) issues.push('华丽/简单按钮文本异常：当前"' + t + '"，预期"' + wantText + '"');
    }
    const detailBtn = doc.getElementById('btnDetail');
    if (detailBtn) {
        const wantActive = (ctx.logLevel !== 'brief');
        const isActive = detailBtn.classList.contains('active');
        if (isActive !== wantActive) issues.push('详细按钮状态异常：active=' + isActive + '，预期=' + wantActive + '（logLevel=' + ctx.logLevel + '）');
    }
    const autoBtn = doc.getElementById('btnAuto');
    if (autoBtn) {
        const lvl = ctx.autoLevel;
        const expectMap = { manual: ['手动', false], auto: ['自动', true], 'full-auto': ['全自动', true] };
        const want = expectMap[lvl] || ['自动', true];
        const t = (autoBtn.textContent || '').trim();
        const isActive = autoBtn.classList.contains('active');
        if (isActive !== want[1]) issues.push('自动按钮状态异常：active=' + isActive + '，预期=' + want[1] + '（模式=' + lvl + '）');
        if (t !== want[0]) issues.push('自动按钮文本异常：当前"' + t + '"，预期"' + want[0] + '"（模式=' + lvl + '）');
    }
    const debugBtn = doc.getElementById('debugToggle');
    if (debugBtn && gs) {
        const wantActive = !!gs.get('debugMode');
        const isActive = debugBtn.classList.contains('active');
        if (isActive !== wantActive) issues.push('调试按钮状态异常：active=' + isActive + '，预期=' + wantActive);
    }
    const crashBtn = doc.getElementById('btnCrashMode');
    if (crashBtn && gs) {
        const mode = gs.get('crashMode');
        const wantText = mode === 'fly' ? '🕊️飞走' : '👻虚影';
        const t = (crashBtn.textContent || '').trim();
        if (t !== wantText) issues.push('虚影按钮文本异常：当前"' + t + '"，预期"' + wantText + '"');
    }
    return issues;
}
export function checkSpeedButtonStates(doc) {
    const issues = [];
    if (!doc) return issues;
    const win = doc.defaultView || null;
    const gs = win && win.GlobalStore;
    if (!gs) return issues;
    const speed = gs.get('speed');
    const debugMode = !!gs.get('debugMode');
    const ids = ['btnSpeed2', 'btnSpeed2x', 'btnSpeed8x', 'btnSpeed4x', 'btnSpeed05', 'btnSpeed05x'];
    const btns = [];
    for (const id of ids) { const b = doc.getElementById(id); if (b) btns.push({ id: id, b: b }); }
    const activeNow = btns.filter(x => x.b.classList.contains('active')).map(x => x.id);
    const inlineHidden = (el) => {
        for (let n = el; n && n.style; n = n.parentElement) { if (n.style.display === 'none') return true; }
        return false;
    };
    if (speed === 1000 || speed === 400) {
        if (activeNow.length) issues.push('默认/取消档(' + speed + ')下不应有倍速按钮高亮，实际高亮：' + activeNow.join('/'));
        return issues;
    }
    const wantId = speed === 300 ? (debugMode ? 'btnSpeed2x' : 'btnSpeed2')
        : speed === 50 ? 'btnSpeed8x'
        : speed === 150 ? 'btnSpeed4x'
        : speed === 800 ? (debugMode ? 'btnSpeed05x' : 'btnSpeed05') : null;
    if (!wantId) return issues;   // 未映射档位（加载期 500 / 快进 1），不判
    const want = btns.find(x => x.id === wantId);
    if (!want) return issues;
    if (inlineHidden(want.b)) {
        issues.push('当前倍速' + speed + '对应按钮(' + wantId + ')被隐藏（' + (debugMode ? '调试' : '非调试') + '模式下该按钮组 display:none）→ 界面无可见高亮反映当前倍速');
    } else if (!want.b.classList.contains('active')) {
        issues.push('当前倍速' + speed + '对应按钮(' + wantId + ')未高亮，实际高亮：' + (activeNow.length ? activeNow.join('/') : '无'));
    }
    return issues;
}
export function checkBattleReportOverlay(ctx, doc) {
    const issues = [];
    if (!doc) return issues;
    const overlays = doc.querySelectorAll('#battleReportOverlay');
    if (overlays.length > 1) {
        issues.push('战报弹窗重复创建' + overlays.length + '个（关闭一次仅隐藏一个→黑幕需关两次）');
    }
    const floatBtn = doc.getElementById('battleReportFloat');
    if (floatBtn) {
        for (const ov of overlays) {
            if (ov.style.display !== 'none' && ov.parentNode) {
                issues.push('战报已关闭（浮动按钮存在）但黑幕仍显示（关闭未真正生效）');
                break;
            }
        }
    }
    const gs = ctx ? ctx.gs : '';
    if (gs === 'RUNNING' || gs === 'PAUSED' || gs === 'IDLE') {
        for (const ov of overlays) {
            if (ov.style.display !== 'none' && ov.parentNode) {
                issues.push('战斗已重新开始但战报黑幕残留（重置未清理战报弹窗）');
                break;
            }
        }
    }
    return issues;
}
const FX_POOL_SIZES = {
    danmaku: 8, dmgFloat: 12, dodge: 4,
    healFloat: 4, atkBuffFloat: 4, defBuffFloat: 4, buffBanner: 2
};
const FX_HEAL_FLOAT_CLASS_TOTAL = FX_POOL_SIZES.healFloat + FX_POOL_SIZES.atkBuffFloat + FX_POOL_SIZES.defBuffFloat;
const FX_DOM_TOTAL = FX_POOL_SIZES.danmaku + FX_POOL_SIZES.dmgFloat + FX_POOL_SIZES.dodge
    + FX_HEAL_FLOAT_CLASS_TOTAL;
export function checkFxDomAccumulation(ctx, doc) {
    const issues = [];
    if (!doc) return issues;
    const danmaku = doc.querySelectorAll('.danmaku-bubble').length;
    const dmgFloat = doc.querySelectorAll('.dmg-float').length;
    const dodgeBubble = doc.querySelectorAll('.dodge-bubble').length;
    const healFloat = doc.querySelectorAll('.heal-float').length;
    if (danmaku > FX_POOL_SIZES.danmaku) issues.push('弹幕元素' + danmaku + '个超池容量' + FX_POOL_SIZES.danmaku + '（对象池泄漏，多局后卡顿）');
    if (dmgFloat > FX_POOL_SIZES.dmgFloat) issues.push('伤害飘字' + dmgFloat + '个超池容量' + FX_POOL_SIZES.dmgFloat + '（对象池泄漏）');
    if (dodgeBubble > FX_POOL_SIZES.dodge) issues.push('闪避气泡' + dodgeBubble + '个超池容量' + FX_POOL_SIZES.dodge + '（对象池泄漏）');
    if (healFloat > FX_HEAL_FLOAT_CLASS_TOTAL) issues.push('治疗/加攻飘字' + healFloat + '个超池容量' + FX_HEAL_FLOAT_CLASS_TOTAL + '（对象池泄漏）');
    const total = danmaku + dmgFloat + dodgeBubble + healFloat;
    if (total > FX_DOM_TOTAL) issues.push('特效DOM总量' + total + '个异常累积（容量' + FX_DOM_TOTAL + '，弹幕卡顿来源）');
    if (ctx && ctx.gs === 'RUNNING' && danmaku === 0) {
        issues.push('战斗进行中弹幕DOM为0（重置摧毁弹幕池：DOM被移除但对象池仍持有游离引用，弹幕已失效）');
    }
    return issues;
}
export function locateLogEntry(log, entry) {
    const idx = log.indexOf(entry);
    if (idx === -1) return '';
    let round = '?';
    for (let i = idx; i >= 0; i--) {
        const e = log[i];
        if (e.type === 'round-start') {
            const m = (e.text || '').match(/第(\d+)回合/);
            if (m) { round = m[1]; break; }
        }
    }
    let who = '';
    if (entry._atkName && entry._defName) {
        who = entry._atkName + '→' + entry._defName;
    } else if (entry._atkName) {
        who = entry._atkName + '攻击';
    } else if (entry.horseUid) {
        who = '拒马(' + entry.horsePos + '号位)';
    }
    return '(第' + round + '回合, 第' + (idx + 1) + '条日志' + (who ? ', ' + who : '') + ')';
}
export function collectNodes(log) {
    var out = [];
    function walk(node, depth) {
        if (!node) return;
        if (Array.isArray(node)) { for (var i = 0; i < node.length; i++) walk(node[i], depth); return; }
        out.push(node);
        if (depth === 0 && Array.isArray(node.entries)) {
            for (var k = 0; k < node.entries.length; k++) walk(node.entries[k], depth + 1);
        }
    }
    for (var j = 0; j < (log || []).length; j++) walk(log[j], 0);
    return out;
}
export function plain(s) {
    return String(s || '').replace(/<[^>]+>/g, '');
}
export function entryTexts(e) {
    var out = [];
    if (!e) return out;
    if (typeof e.text === 'string' && e.text) out.push(e.text);
    if (Array.isArray(e.entries)) {
        for (var i = 0; i < e.entries.length; i++) {
            var sub = e.entries[i];
            if (sub && typeof sub.text === 'string' && sub.text) out.push(sub.text);
        }
    }
    return out;
}
export function entryTextsDeep(e) {
    var out = [];
    if (!e) return out;
    if (Array.isArray(e)) {
        for (var a = 0; a < e.length; a++) {
            var got = entryTextsDeep(e[a]);
            for (var g = 0; g < got.length; g++) out.push(got[g]);
        }
        return out;
    }
    if (typeof e.text === 'string' && e.text) out.push(e.text);
    if (Array.isArray(e.entries)) {
        for (var i = 0; i < e.entries.length; i++) {
            var sub = e.entries[i];
            if (sub && typeof sub.text === 'string' && sub.text) out.push(sub.text);
        }
    }
    return out;
}
export function maxHpOf(name, afterA, afterE) {
    var lists = [afterA, afterE];
    for (var i = 0; i < lists.length; i++) {
        var arr = lists[i] || [];
        for (var k = 0; k < arr.length; k++) {
            var u = arr[k];
            if (u && u.name === name && typeof u.maxHp === 'number') return u.maxHp;
        }
    }
    return null;
}
export function collectNodesGrouped(log) {
    var out = [];
    function walk(node, depth, gi) {
        if (!node) return;
        if (Array.isArray(node)) { for (var i = 0; i < node.length; i++) walk(node[i], depth, gi); return; }
        out.push({ e: node, gi: gi, i: out.length });
        if (depth === 0 && Array.isArray(node.entries)) {
            for (var k = 0; k < node.entries.length; k++) walk(node.entries[k], depth + 1, gi);
        }
    }
    for (var j = 0; j < (log || []).length; j++) walk(log[j], 0, j);
    return out;
}
export function checkActionRights(roundFacts, units) {
    const actedNormal = new Set();
    for (const f of roundFacts || []) {
        if (!f || !f.factType) continue;
        const d = f.data || {};
        const a = d.attacker;
        if (a && a.uid != null && !(a.state && a.state._isLinkAttack)) actedNormal.add(a.uid);
        if (f.factType === FACT_TYPES.PASS && d.unit && d.unit.uid != null) actedNormal.add(d.unit.uid);
        if ((f.factType === FACT_TYPES.BUTTERFLY_ATTACH || f.factType === FACT_TYPES.BUTTERFLY_RETURN ||
             f.factType === FACT_TYPES.SPIDER_FLY || f.factType === FACT_TYPES.SPIDER_RETURN) &&
            (d.sisterUid != null || d.spiderUid != null)) {
            actedNormal.add(d.sisterUid != null ? d.sisterUid : d.spiderUid);
        }
        if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && d.skillName === '突进' && d.unitUid != null &&
            PRESS_FORWARD_RE.test(String(d.note || ''))) {
            actedNormal.add(d.unitUid);
        }
        if (f.factType === FACT_TYPES.SKILL_ANNOUNCE && d.skillName === '冲刺·七伤齐发' && d.unitUid != null) {
            actedNormal.add(d.unitUid);
        }
        if (f.factType === FACT_TYPES.TW_DASH_APPLY && d.unitUid != null) {
            actedNormal.add(d.unitUid);
        }
    }
    const issues = [];
    for (const u of units || []) {
        if (!u || u.alive !== true) continue;
        const acted = u.state ? u.state._acted : u._acted;
        if (acted === true && !actedNormal.has(u.uid)) {
            issues.push((u.name || u.uid) + ' _acted=true 但本回合无正常位行动记录（行动权疑似被额外攻击吞掉）');
        }
    }
    return issues;
}
const LANDING_POS_RE = /(?:至|落在|落至|压至|推至|拽至|飞至|退至)\s*(\d+)\s*号位/;
const SWAP_ANNOUNCE_RE = /两仪互换/;
const PRESS_FORWARD_RE = /射程不及/;
const RELOCATE_MECHANISMS = ['冲刺·七伤齐发', '红血', '蓄意轰拳', '两仪互换', '标枪'];
const LANDING_FIELDS = ['behindPos', 'land', 'to', 'newPos'];
const PUSH_LABEL_RE = /崩飞|轰飞|轰拳|击退|PUSH|STUN|推/;
function hasMechanism(t) {
    for (var i = 0; i < RELOCATE_MECHANISMS.length; i++) {
        if (t.indexOf(RELOCATE_MECHANISMS[i]) !== -1) return true;
    }
    return false;
}
function payloadLanding(mid, exp) {
    if (!mid || exp == null || exp.pos == null) return false;
    var d = mid.data;
    if (!d || typeof d !== 'object') return false;
    var dd = (d.data && typeof d.data === 'object') ? d.data : null;
    var tgt = d.target || (dd && dd.target) || null;
    var tName = (tgt && tgt.name) || d.name || (dd && dd.name) || null;
    var tUid = (tgt && tgt.uid) || d.uid || d.targetUid || (dd && dd.uid) || null;
    var same = (exp.uid != null && tUid != null && tUid === exp.uid)
            || (!exp.uid || !tUid) && (exp.name && tName && tName === exp.name);
    if (!same) return false;
    for (var k = 0; k < LANDING_FIELDS.length; k++) {
        var v = d[LANDING_FIELDS[k]];
        if (v == null && dd) v = dd[LANDING_FIELDS[k]];
        if (v == null) continue;
        var n = parseInt(v, 10);
        if (!isNaN(n) && n >= 1 && n <= 9 && n === exp.pos) return true;
    }
    var pv = d.pos != null ? d.pos : (dd ? dd.pos : null);
    if (pv != null) {
        var n2 = parseInt(pv, 10);
        var lbl = String(d.label || (dd && dd.label) || mid.type || '');
        if (!isNaN(n2) && n2 >= 1 && n2 <= 9 && n2 === exp.pos && PUSH_LABEL_RE.test(lbl)) return true;
    }
    return false;
}
export function isSilentRelocate(mid, exp) {
    if (!mid || !exp) return false;
    var t = typeof mid.text === 'string' ? mid.text : '';
    if (t && SWAP_ANNOUNCE_RE.test(t) && exp.name && t.indexOf(exp.name) !== -1) return true;
    if (t && exp.pos != null) {
        var dm = t.match(LANDING_POS_RE);
        if (dm && parseInt(dm[1], 10) === exp.pos) return true;
    }
    if (t && exp.pos != null && exp.name && hasMechanism(t)) {
        var am = t.match(new RegExp(exp.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*(\\d+)\\s*→\\s*(\\d+)'));
        if (am && (parseInt(am[2], 10) === exp.pos || parseInt(am[1], 10) === exp.pos)) return true;
    }
    if (payloadLanding(mid, exp)) return true;
    if (t && exp.name && t.indexOf(exp.name) !== -1 && PRESS_FORWARD_RE.test(t) && LANDING_POS_RE.test(t)) return true;
    var d6 = mid.data;
    if (d6) {
        var d6in = (d6.data && typeof d6.data === 'object') ? d6.data : d6;
        var hfSkill = d6.skillName || d6in.skillName || '';
        var hfName = d6.unitName || d6in.unitName || '';
        if ((hfSkill === '圣火不熄' || (t && t.indexOf('圣火不熄') !== -1)) &&
            (hfName === exp.name || (t && exp.name && t.indexOf(exp.name) !== -1))) return true;
    }
    return false;
}
export function swapMovedUids(entry) {
    if (!entry || typeof entry !== 'object') return [];
    if (entry.type === 'buff-swap' && Array.isArray(entry.swaps)) {
        var out = [];
        for (var i = 0; i < entry.swaps.length; i++) {
            var s = entry.swaps[i];
            if (s && s.uid != null) out.push(s.uid);
        }
        return out;
    }
    if (entry.type === 'buff-swap') {
        var o2 = [];
        if (entry.uidA != null) o2.push(entry.uidA);
        if (entry.uidB != null) o2.push(entry.uidB);
        return o2;
    }
    return [];
}
