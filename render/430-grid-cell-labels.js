// render/430-grid-cell-labels.js — 九宫格单位展示标签（身份/名字色档/状态图标/海克斯图标/名额裁剪；从 render/403 拆出）
// 预估字节数：约 19 KB
// V1.3.0 | 2027-01-01 T-UI-1：徽章分支改读 core/263 的 EFFECT_CELL_BADGE_RULES 登记元数据，430 只保留通用求值器
// V1.2.8 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
export const VER = 'render/430-grid-cell-labels.js V1.3.1';
// V1.3.1 | 2027-01-02 第十八批：allySisterHost 徽章求值改读登记效果实例，不再直读 state._butterflyHost
import { hasHeroFlag } from '../core/202-unit.js';

import { isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';
import { hasEffectInstance, getEffectInstance, getPoisonPayload } from '../core/248-effect-instances.js';
import { EFFECT_CELL_BADGE_RULES, getEffectCatalogEntry } from '../core/263-effect-instance-catalog.js';
import { getUnitCol, getUnitRow } from '../infra/102-core-utils.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { getSideUnits } from '../infra/104-global-store.js';
import { getView } from '../infra/110-view-sheet.js';
import { CAMP_TYPES, ROLE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { getNameColorTier, getRoleIcon, displayNameOf } from './414-role-cards.js';
import { buildCountBadge, isUnitBenefitedByBuff } from './404-grid-badges.js';

// ── 展示徽章规则求值器（规则数据在 core/263 登记表，430 不按 kind 写分支）──
function _ruleRequiresOk(unit, rule) {
    if (rule.requireAlive && !unit.alive) return false;
    if (rule.requireFlag && !hasHeroFlag(unit, rule.requireFlag)) return false;
    if (rule.requireAnyFlags && !rule.requireAnyFlags.some(f => hasHeroFlag(unit, f))) return false;
    if (rule.requireAliveState && !(unit.alive && unit.state)) return false;
    return true;
}

function _badgeIcon(rule, item) {
    const entry = rule && rule.kind ? getEffectCatalogEntry(rule.kind) : null;
    if (item && item.iconKey) return (entry && entry.badgeParts && entry.badgeParts[item.iconKey]) || (entry && entry.badge) || '';
    return (entry && entry.badge) || (rule && rule.icon) || '';
}

function _whenHolds(unit, rule, when, env) {
    if (!when) return false;
    const inst = rule && rule.kind ? getEffectInstance(unit, rule.kind) : null;
    const frozen = env && env.badgeFrozen;
    switch (when.type) {
        case 'present':
            return !!inst;
        case 'presentLive':
            if (when.frozenKey && frozen) return !!frozen[when.frozenKey];
            return hasEffectInstance(unit, rule.kind, { live: true });
        case 'arrayNonEmpty':
            if (when.frozenKey && frozen) return !!frozen[when.frozenKey];
            return !!(inst && Array.isArray(inst[when.field]) && inst[when.field].length > 0);
        case 'fieldTruthy':
            return !!(inst && inst[when.field]);
        case 'fieldNumberGt':
            return !!(inst && inst[when.field] > when.value);
        case 'stateNumberGt':
            return !!((unit.state && unit.state[when.key] || 0) > when.value);
        case 'viewFlag':
            return !!getView(unit.uid, when.key);
        case 'poisonRemaining': {
            const p = getPoisonPayload(unit, when.stateKey);
            return !!(p && p.remaining > 0);
        }
        case 'nestedRoundsGtZero':
            if (when.frozenKey && frozen) return !!frozen[when.frozenKey];
            return !!(inst && (when.fields || []).some(f => inst[f] && inst[f].rounds > 0));
        case 'flagOrName':
            if (when.requireAlive && !unit.alive) return false;
            return !!(hasHeroFlag(unit, when.flag) || (when.name && unit.name === when.name));
        case 'stateRecentMs':
            return !!(unit.state && unit.state[when.key] && Date.now() - unit.state[when.key] < when.windowMs);
        case 'modGroup': {
            const list = unit._mods && Array.isArray(unit._mods[when.stat]) ? unit._mods[when.stat] : [];
            return list.some(m => m && m.group === when.group);
        }
        case 'partnerAlive': {
            const partnerUid = inst ? inst[when.field] : null;
            if (partnerUid == null) return false;
            const sideKey = unit.camp === CAMP_TYPES.ALLY ? 'allyTeam' : 'enemyTeam';
            return getSideUnits(env.ctx, sideKey).some(u => u && u.alive && u.uid === partnerUid);
        }
        case 'allySisterHost': {
            const allies = env.allyTeam || [];
            const kind = when.hostEffectKind;
            const field = when.hostField || 'hostUid';
            if (!kind) return false;
            return allies.some(a => {
                if (!a || !hasHeroFlag(a, when.sisterFlag) || !a.alive || !a.state) return false;
                const hostInst = getEffectInstance(a, kind);
                return !!(hostInst && hostInst[field] === unit.uid);
            });
        }
        default:
            return false;
    }
}

function _activeRuleIcon(unit, rule, env) {
    if (!_ruleRequiresOk(unit, rule)) return null;
    if (!_whenHolds(unit, rule, rule.when, env)) return null;
    const icon = _badgeIcon(rule);
    if (!icon) return null;
    if (rule.skipIfBuffIcon && env.buffIcons.includes(icon)) return null;
    return icon;
}

function _appendBuffRuleIcons(unit, baseBuffIcons, env) {
    let buffIcons = baseBuffIcons;
    for (const rule of (EFFECT_CELL_BADGE_RULES.buffAppend || [])) {
        if (rule.requireAliveState && !(unit.alive && unit.state)) continue;
        if (!_ruleRequiresOk(unit, rule)) continue;
        const extra = [];
        for (const item of (rule.items || [])) {
            if (!_whenHolds(unit, rule, item.when, env)) continue;
            const icon = _badgeIcon(rule, item);
            if (!icon) continue;
            if (item.skipIfBuffIcon && buffIcons.includes(icon)) continue;
            extra.push(icon);
        }
        if (extra.length) buffIcons = (buffIcons ? buffIcons + ' ' : '') + extra.join(' ');
    }
    return buffIcons;
}

function _resolveEliteIcons(unit, env) {
    const icons = [];
    let first = null;
    for (const rule of (EFFECT_CELL_BADGE_RULES.elitePriority || [])) {
        first = _activeRuleIcon(unit, rule, env);
        if (first) break;
    }
    if (!first) {
        for (const rule of (EFFECT_CELL_BADGE_RULES.eliteFallback || [])) {
            first = _activeRuleIcon(unit, rule, env);
            if (first) break;
        }
    }
    if (first) icons.push(first);
    const seenGroups = new Set();
    for (const rule of (EFFECT_CELL_BADGE_RULES.eliteAppend || [])) {
        if (rule.dedupeGroup && seenGroups.has(rule.dedupeGroup)) continue;
        const icon = _activeRuleIcon(unit, rule, env);
        if (!icon) continue;
        icons.push(icon);
        if (rule.dedupeGroup) seenGroups.add(rule.dedupeGroup);
    }
    return icons;
}

function _resolveRuleIcons(unit, rules, env, log) {
    const icons = [];
    const seenGroups = new Set();
    for (const rule of (rules || [])) {
        if (rule.dedupeGroup && seenGroups.has(rule.dedupeGroup)) continue;
        if (!_ruleRequiresOk(unit, rule) || !_whenHolds(unit, rule, rule.when, env)) continue;
        let icon = '';
        if (rule.buffIconKey) {
            icon = (CONFIG.BUFFS && CONFIG.BUFFS[rule.buffIconKey] && CONFIG.BUFFS[rule.buffIconKey].icon) || rule.fallbackIcon || _badgeIcon(rule);
        } else {
            icon = _badgeIcon(rule) || rule.icon || '';
        }
        if (!icon) continue;
        if (rule.when && rule.when.repeatCountFrom) {
            const inst = getEffectInstance(unit, rule.kind);
            const count = Object.keys((inst && inst[rule.when.repeatCountFrom]) || {}).length;
            if (count > 1) icon = `${icon}×${count}`;
        }
        if (log) log.push({ id: rule.id, icon });
        icons.push(icon);
        if (rule.dedupeGroup) seenGroups.add(rule.dedupeGroup);
    }
    return icons;
}

// 显示身份：图标 / 别名 / 名字色档基准（含成昆幻影伪装、圆真现原形切换）
export function resolveGridCellIdentity(unit, { isStunned = false, isDead = false, pangTaunting = false, ctx = null } = {}) {
    let roleIcon = getRoleIcon(unit, { isStunned, isDead, pangTaunting });
    let displayName = displayNameOf(unit);
    // 格子显示别名收口在 render/414：金毛狮王谢逊 →「金毛狮王」（全名 5 字挤爆格子）；
    //   灭绝师太 →「灭绝」：4 字名 + 出手计数徽章 + logo 挤爆格子宽度被 ellipsis 截断，
    //   缩短后 logo 能完整露出（上限仍是 2 个，本改动只是不再被截掉）。日志/弹窗/战报仍用全名
    if (unit.isMieJueShiTai) displayName = '灭绝';
    let displayTierM = unit.m || 0;
    let phantomGiven = false;   // 幻影伪装是否真的接管了名字（目标找不到时不接管，回落成昆）
    const phantomInst = getEffectInstance(unit, 'phantomTarget');
    if (hasHeroFlag(unit, 'isChengKun') && phantomInst && phantomInst.targetUid) {
        const allUnits = getSideUnits(ctx, 'allyTeam').concat(getSideUnits(ctx, 'enemyTeam'));
        const mimicTarget = allUnits.find(u => u.uid === phantomInst.targetUid);
        if (mimicTarget) {
            displayName = displayNameOf(mimicTarget);
            displayTierM = mimicTarget.m || 0;
            roleIcon = mimicTarget.role===ROLE_TYPES.WARRIOR?'⚔️':(mimicTarget.role===ROLE_TYPES.DEFENDER?'🛡️':(mimicTarget.role===ROLE_TYPES.RANGED?'🏹':(mimicTarget.role===ROLE_TYPES.JAVELIN?'🪠':'🦅')));
            phantomGiven = true;
        }
    }
    // 圆真现原形 → 真变身：实体已是成昆（内部 name 仍「少林圆真」，机制声明按它克隆），显示名单独走这层。
    //   幻影伪装激活时被模仿者名字优先（2026-11-15 老板拍板：格子全跟随对面名字+技能logo，不露成昆本体）。
    //   伪装目标已死/查不到 → 回落成昆（2026-11-18 老板拍板：现原形后就是成昆，不再显示少林圆真）。
    if (unit.state && unit.state._displayName && !phantomGiven) displayName = unit.state._displayName;
    return { roleIcon, displayName, displayTierM, phantomGiven };
}

// 状态/技能/海克斯图标列 + 名字色档 + 计数胶囊名额裁剪，返回最终 nameHtml
export function buildGridCellNameHtml({
    unit, latestUnit, ctx, team, allyTeam, activeBuffs = [], doubleStrikeUid = null, camp,
    displayName, displayTierM
}) {
    let buffIcons = '';
    if (ctx) {
        // 各阵营只显示自己的海克斯图标（buff.target 定归属，历史无 target 的归明教）
        const campBuffs = activeBuffs.filter(b => camp === CAMP_TYPES.ALLY
            ? (b.target === CAMP_TYPES.ALLY || !b.target)
            : b.target === camp);
        if (campBuffs.length) {
            let iconMap = {};
            campBuffs.forEach(b => {
                let info = CONFIG.BUFFS ? CONFIG.BUFFS[b.key] : null;
                if (info && info.icon && isUnitBenefitedByBuff(unit, b.key, team, doubleStrikeUid, campBuffs)) {
                    iconMap[info.icon] = (iconMap[info.icon] || 0) + 1;
                }
            });
            buffIcons = Object.entries(iconMap).map(([icon, count]) => icon + (count > 1 ? 'x' + count : '')).join(' ');
        }
    }
    const badgeFrozen = latestUnit && latestUnit._frozen ? latestUnit._frozen.badge : null;
    const env = { ctx, allyTeam, buffIcons, badgeFrozen };
    // 三渡阵位/个人技 logo：规则登记在 core/263 buffAppend（原 430 按 kind 分支已移除）
    buffIcons = _appendBuffRuleIcons(unit, buffIcons, env);
    // 小昭·妹永久海克斯 logo（老板需求）：有全局激活海克斯优先显示全局（上面 buffIcons 已填）；
    //   全局缺位时补她账本里「最新的」一个受益永久海克斯图标（_permanentBuffs 按获得顺序 push，队尾即最新）。
    //   carry/双击的永久效果直接挂妹自身（modules/323 给 bro addMod / 妹双击），不受 5 号位判定限制，恒显示。
    if (!buffIcons && isXiaoZhaoBrotherUnit(unit) && Array.isArray(unit.state._permanentBuffs)) {
        const perms = unit.state._permanentBuffs;
        for (let bi = perms.length - 1; bi >= 0; bi--) {
            const pk = perms[bi].key;
            const info = CONFIG.BUFFS ? CONFIG.BUFFS[pk] : null;
            let ok;
            if (pk === BUFF_TYPES.CARRY || pk === BUFF_TYPES.DOUBLE_STRIKE) ok = true;
            else if (pk === BUFF_TYPES.HOLY_FLAME) {
                // 永久圣火令改命中制（modules/358），账本里的旧 cols/rows 不作数，读每回合重画的 _xiaoHolyFlame
                const hfDraw = getEffectInstance(unit, 'xiaoHolyFlame');
                ok = !!hfDraw && ((hfDraw.rows || []).includes(getUnitRow(unit.pos))
                    || (hfDraw.cols || []).includes(getUnitCol(unit.pos)));
            } else ok = isUnitBenefitedByBuff(unit, pk, team, unit.uid, perms);
            if (info && info.icon && ok) { buffIcons = info.icon; break; }
        }
    }
    env.buffIcons = buffIcons;
    // 小昭姊/妹的身份已由左侧 roleIcon（🦋/🕷️）承担，名字后不再重复挂。
    //   精英技能图标链（快乐/性奋/张三丰/寒离飒蓄力 → 蝶附兜底 → 成昆幻影/三种寒毒/防化/毒/回春/女装）
    //   全部改读 core/263 的 EFFECT_CELL_BADGE_RULES 登记表，按顺序求值，行为与原分支等价。
    const eliteIcons = _resolveEliteIcons(unit, env);

    let logoList = [];
    // 金刚不坏护罩 / 周颠·癫：规则登记在 core/263 logoPriority
    for (const icon of _resolveRuleIcons(unit, EFFECT_CELL_BADGE_RULES.logoPriority, env)) logoList.push(icon);
    // 技能图标按 emoji 逐个入队（老板 2026-11-27 钉死）：🦋🎭 就是 2 个图标、必须吃满 2 个名额，
    //   不允许"合并成 1 格再额外挂 1 个海克斯"——名字后面最多就是 2 个图标。
    if (eliteIcons.length) eliteIcons.forEach(ic => logoList.push(ic));
    // 背水一战已触发（整局仅一次，含妹永久版）：紧跟在技能图标之后、海克斯图标之前。
    //   ⚠️ 不能追加到末尾：logoBudget 只留前 2 个（带计数胶囊只留 1 个），实战角色普遍有
    //   ≥2 个海克斯图标，追加末尾 100% 被 slice 截掉（V7.1.4 真机不可见的根因）。
    //   技能图标仍排第一；🩸 只挤海克斯/杂项，不反过来挤技能图标。图标读 content 配置防漂移。
    for (const icon of _resolveRuleIcons(unit, EFFECT_CELL_BADGE_RULES.logoMid, env)) logoList.push(icon);
    if (buffIcons) buffIcons.split(/\s+/).forEach(ic => { if (ic) logoList.push(ic); });
    // 何太冲重做 V3：两个「状态标记」压到 logoList 末尾——V6.5.5 的「最多留最新 2 个」按尾部优先，
    //   放末尾才能保证这两个老板点名要看的标记不会被 buff 图标挤掉：
    //   ① 🎯 箭靶标记（heMark.rounds > 0）
    //   ② ☯ 两仪连接（liangyiLink.partnerUid 指向存活同伴）
    //   ③ 🔻 摄魂降攻（atk 词条 group:'soulDrain'，ttl:'round' 每回合重挂）
    //   ④ ❌ 截脉禁疗（jinMai.rounds > 0；点穴眩晕走角色图标，不在此处）
    for (const icon of _resolveRuleIcons(unit, EFFECT_CELL_BADGE_RULES.logoTail, env)) logoList.push(icon);

    // 名字颜色分档收口：
    //   绿档 = 带有技能的 M100 角色（说不得、周颠、武当莲舟、峨眉素问等）
    //   金/紫/蓝 = 对应的精英/弱精英档位
    //   黑 = 无技能普通杂兵
    // 名字色档：唯一判据在 render/414 的 getNameColorTier（格子与冲刺克隆体共用同一套）
    const nameTier = getNameColorTier(displayName, displayTierM);
    let compressName = false;
    let displayLogos = logoList.slice();
    if (displayName.length >= 5) compressName = true;
    // 计数胶囊（灭绝 2/3、唐文亮 1/7、张无忌 1/3）也算一个 logo 名额：
    //   原先它白占宽度不进上限，3 字名 + 胶囊 + 2 个 logo 会把格子撑爆。
    //   注意 slice(-0) 会返回整个数组，必须单独处理 budget<=0。
    // 名额口径（老板 2026-11-27 钉回）：最多 2 个；有计数胶囊时胶囊占 1 格、只留 1 个。
    //   同日 5891867a 曾把 2 改 3（起因「反伤弟子 3 个只显示 2 个」），老板复查后要求恢复 2 个上限。
    const countBadgeHtml = buildCountBadge(latestUnit);
    const logoBudget = 2 - (countBadgeHtml ? 1 : 0);
    if (logoBudget <= 0) displayLogos = [];
    else if (displayLogos.length > logoBudget) {
        // 因为前面已经按优先级（精英 M 值大小 → 海克斯 → 杂项）排好了序，直接保留最前面的 N 个即可。
        displayLogos = displayLogos.slice(0, logoBudget);
    }
    let nameHtml;
    if (compressName) {
        let logoHtml = displayLogos.slice().reverse().join(' ');
        nameHtml = `<span class="cell-name ${nameTier} cell-name-long">${displayName}${countBadgeHtml}${logoHtml ? '<span class="cell-logo">' + logoHtml + '</span>' : ''}</span>`;
    } else if (displayLogos.length < logoList.length) {
        nameHtml = `<span class="cell-name ${nameTier}">${displayName}${countBadgeHtml}${displayLogos.length ? ' ' + displayLogos.join(' ') : ''}</span>`;
    } else {
        // 修 ☯/🎯/🔻 隐形：短名分支原先只拼 eliteSkillIcon+buffIcons，logoList 里的状态标记不消费
        nameHtml = `<span class="cell-name ${nameTier}">${displayName}${countBadgeHtml}${displayLogos.length ? ' ' + displayLogos.join(' ') : ''}</span>`;
    }
    return nameHtml;
}
