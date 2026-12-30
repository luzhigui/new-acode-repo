// render/430-grid-cell-labels.js — 九宫格单位展示标签（身份/名字色档/状态图标/海克斯图标/名额裁剪；从 render/403 拆出）
// 预估字节数：约 15.4 KB（15757 字节）
// V1.2.8 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.2.7 | 2026-12-30 第十二批：角色私有账本/旗标迁入 core/248 效果实例
// V1.2.6 | 2026-12-30 第十一批：角色私有账本/旗标迁入 core/248 效果实例
// V1.2.5 | 2026-12-29 ☯ 图标改读 liangyiLink.partnerUid
// V1.2.4 | 2026-12-29 背水图标改读 brotherLastStandUsed 效果实例
// V1.2.3 | 2026-12-29 癫角标与来源计数改读 crazyState 效果实例
// V1.2.2 | 2026-12-29 护罩 🔔 图标改读 kongJianShield 效果实例
// V1.2.1 | 2026-12-29 成昆幻影名字与图标改读 core/248 效果实例 phantomTarget（原 _phantomTarget）
// V1.0.0 | 2026-12-25 结构优化十八：从 render/403-grid-render.js 的 renderGrid 内联段拆出纯计算，不碰 DOM
export const VER = 'render/430-grid-cell-labels.js V1.2.8';
import { hasHeroFlag } from '../core/202-unit.js';

import { isXiaoZhaoBrotherUnit } from '../core/232-unit-kind.js';
import { hasEffectInstance, getEffectInstance, getPoisonPayload } from '../core/248-effect-instances.js';
import { getUnitCol, getUnitRow } from '../infra/102-core-utils.js';
import { CONFIG } from '../core/201-config-5v5.js';
import { getSideUnits } from '../infra/104-global-store.js';
import { getView } from '../infra/110-view-sheet.js';
import { CAMP_TYPES, ROLE_TYPES, BUFF_TYPES } from '../infra/106-battle-enums.js';
import { getNameColorTier, getRoleIcon, displayNameOf } from './414-role-cards.js';
import { buildCountBadge, isUnitBenefitedByBuff } from './404-grid-badges.js';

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
    // 三渡阵位/个人技 logo：2 号位严阵以待 🛡️、渡难流云身法 💨
    //   两者都是单位自身 addMod/闪避规则，不在团队 activeBuffs 里，buffIcons 原本永远空着（老板报"没有 logo"）
    if (unit.alive && unit.state) {
        const sanDuIcons = [];
        if ((getEffectInstance(unit, 'sanDuLedger') || {}).fortify && !buffIcons.includes('🛡️')) sanDuIcons.push('🛡️');
        if ((getEffectInstance(unit, 'sanDuLedger') || {}).liuYun && !buffIcons.includes('💨')) sanDuIcons.push('💨');
        // 渡劫·概率连击：不走轮盘抽签，step.doubleStrikeUid 里没有他，2.1.1 起用常驻旗补 ⚡
        if ((getEffectInstance(unit, 'sanDuLedger') || {}).doubleStrike && !buffIcons.includes('⚡')) sanDuIcons.push('⚡');
        if (sanDuIcons.length) buffIcons = (buffIcons ? buffIcons + ' ' : '') + sanDuIcons.join(' ');
    }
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
    // 小昭姊/妹的身份已由左侧 roleIcon（🦋/🕷️）承担，名字后不再重复挂
    // 张三丰：进入严阵以待阶段后挂图标——他的严阵以待是组件自身 addMod（不走团队 buff），
    // activeBuffs 里没有 fortify，格子上原本毫无提示。
    // 去重：团队严阵以待在场时他作为防战已吃到团队版，buffIcons 里必有 🛡️，此处不再重复出。
    let eliteSkillIcon = (unit.isZhouZhiruo && (() => { const kl = getEffectInstance(unit, 'kuaiLe'); return !!(kl && Array.isArray(kl.stacks) && kl.stacks.length > 0); })()) ? ' 💖'
        : (hasHeroFlag(unit, 'isSongQingshu') && getView(unit.uid, '_hasXingFen')) ? ' 💗'
        : (unit.isZhangSanfeng && unit.alive && ((getEffectInstance(unit, 'zhangSanFengLedger') || {}).tenRoundFired) && !buffIcons.includes('🛡️')) ? ' 🛡️'
        // 寒离飒蓄力：格子挂沙漏标记（蓄力中/已起手两态同图标）
        : (unit.isHanLiSa && (unit.state._hlsCharging || 0) > 0) ? ' ⏳'
        : '';
    if (!eliteSkillIcon) {
        const sisterHost = allyTeam.find(a => hasHeroFlag(a, 'isXiaoZhaoSister') && a.alive && a.state._butterflyHost === unit.uid);
        if (sisterHost) eliteSkillIcon = ' 🦋';
    }
    if (hasHeroFlag(unit, 'isChengKun') && getEffectInstance(unit, 'phantomTarget')) eliteSkillIcon += ' 🎭';
    // 寒毒统一图标（2026-11-19 老板拍板）：玄冥毒 / 寒离飒寒冰神掌 / 蹦蹦寒毒三种来源可同时挂，
    //   格子上只出一个 ❄️（旧版每源各拼一个，会看到两三个雪花）
    if ((() => { const p = getPoisonPayload(unit, '_xuanmingPoison'); return p && p.remaining > 0; })()
        || (() => { const p = getPoisonPayload(unit, '_hlsHanDu'); return p && p.remaining > 0; })()
        || (() => { const p = getPoisonPayload(unit, '_bengHanDu'); return p && p.remaining > 0; })()
        || (() => { const p = getPoisonPayload(unit, '_baiGuHanDu'); return p && p.remaining > 0; })()) {
        eliteSkillIcon += ' ❄️';
    }
    // 防化弟子：拦毒补给 aura 单位 → 🧪 常驻徽标；任一单位 1 秒内被奶过 → 闪 🧪（2026-12-01）
    if (unit.name === '防化弟子' && unit.alive) eliteSkillIcon += ' 🧪';
    if (unit.state._antiPoisonPulse && Date.now() - unit.state._antiPoisonPulse < 1000) eliteSkillIcon += ' 🧪';
    // 班淑娴·妒心奇毒（_duJiPoison）：🦠 常驻标记，与防化弟子的 🧪 区分开。
    //   技能图标先于海克斯图标入列（下方 logoList），2 个名额上限时天然排在普通海克斯之前。
    //   毒状态是 { defDown:{layers,rounds}, atkDown:{layers,rounds} } 双层结构、顶层无 rounds；
    //   旧写法读顶层 .rounds 恒 undefined，🦠 从上线起一次没出过（2026-12-14 修）
    // V7.1.25：毒/回春/女装三个图标改读本步真值 _frozen.badge（210 makeStep 冻结），
    //   原先读快照 state，图标同样会晚一步（与护盾同源问题）
    const badgeFrozen = latestUnit._frozen?.badge;
    const duJiInst = getEffectInstance(unit, 'duJiPoison');
    const duJiActive = badgeFrozen ? badgeFrozen.duJiActive
        : !!(duJiInst && ((duJiInst.defDown && duJiInst.defDown.rounds > 0)
            || (duJiInst.atkDown && duJiInst.atkDown.rounds > 0)));
    if (duJiActive) eliteSkillIcon += ' 🦠';
    // 唐文亮·回春术层标记（老板需求）：🌿——不然看不出他攒着回血；层数不再显示（格子放不下），
    //   具体几层看战报行「回春术+N」
    const hasHcStacks = badgeFrozen ? badgeFrozen.hasHcStacks
        : (() => { const hc = getEffectInstance(unit, 'huiChun'); return !!(hc && Array.isArray(hc.stacks) && hc.stacks.length > 0); })();
    if ((unit.isTangWenLiang || unit.isKongtongDisciple) && hasHcStacks) {
        eliteSkillIcon += ' 🌿';
    }
    // 彭莹玉·双面观音：女装期间（_crossdressRounds > 0）技能图标槽挂 👗 状态标记，
    //   名字保持本名不动；褪装（回合归零）图标自动消失
    const crossdressNow = badgeFrozen ? badgeFrozen.crossdress : hasEffectInstance(unit, 'doubleFaceDisguise', { live: true });
    if (crossdressNow) eliteSkillIcon += ' 👗';

    let logoList = [];
    // 金刚不坏护罩优先占位（状态性，可挂在任意单位身上；放最前避免被 buff 图标挤掉）
    if (hasEffectInstance(unit, 'kongJianShield')) logoList.push('🔔');
    // 周颠·癫：强制置顶（只要预算>0就绝对能看到）；多来源共存时带份数（周颠一份 / 偷·空智一份…）
    if (getEffectInstance(unit, 'crazyState')) {
                const crazyCount = Object.keys((getEffectInstance(unit, 'crazyState') || {}).sources || {}).length;
        logoList.push(crazyCount > 1 ? `🤪×${crazyCount}` : '🤪');
    }
    // 技能图标按 emoji 逐个入队（老板 2026-11-27 钉死）：🦋🎭 就是 2 个图标、必须吃满 2 个名额，
    //   不允许"合并成 1 格再额外挂 1 个海克斯"——名字后面最多就是 2 个图标。
    if (eliteSkillIcon) {
        eliteSkillIcon.trim().split(/\s+/).filter(Boolean).forEach(ic => logoList.push(ic));
    }
    // 背水一战已触发（整局仅一次，含妹永久版）：紧跟在技能图标之后、海克斯图标之前。
    //   ⚠️ 不能追加到末尾：logoBudget 只留前 2 个（带计数胶囊只留 1 个），实战角色普遍有
    //   ≥2 个海克斯图标，追加末尾 100% 被 slice 截掉（V7.1.4 真机不可见的根因）。
    //   技能图标仍排第一；🩸 只挤海克斯/杂项，不反过来挤技能图标。图标读 content 配置防漂移。
    if ((getEffectInstance(unit, 'lastStand') || {}).triggered || hasEffectInstance(unit, 'brotherLastStandUsed')) {
        const lsIcon = (CONFIG.BUFFS && CONFIG.BUFFS.lastStand && CONFIG.BUFFS.lastStand.icon) || '🩸';
        logoList.push(lsIcon);
    }
    if (buffIcons) buffIcons.split(/\s+/).forEach(ic => { if (ic) logoList.push(ic); });
    // 何太冲重做 V3：两个「状态标记」压到 logoList 末尾——V6.5.5 的「最多留最新 2 个」按尾部优先，
    //   放末尾才能保证这两个老板点名要看的标记不会被 buff 图标挤掉：
    //   ① 🎯 箭靶标记：带标单位（_heMarkRounds > 0，何太冲命中挂标/刷新，整场存活 3 回合）；
    //   ② ☯ 两仪连接：已结连且搭档仍在场的一方（_liangyiPartnerUid 指向存活同伴）。
    //   ③ 🔻 摄魂降攻：挂有 group:'soulDrain' 的 atk 词条（ttl:'round' 每回合重挂），随降攻生灭。
    { const hm = getEffectInstance(unit, 'heMark'); if (hm && hm.rounds > 0) logoList.push('🎯'); }
    { const lyP = (getEffectInstance(unit, 'liangyiLink') || {}).partnerUid; if (lyP != null && getSideUnits(ctx, unit.camp === CAMP_TYPES.ALLY ? 'allyTeam' : 'enemyTeam').some(u => u.alive && u.uid === lyP)) logoList.push('☯'); }
    if ((unit._mods && unit._mods.atk ? unit._mods.atk : []).some(m => m.group === 'soulDrain')) logoList.push('🔻');
    // 杨逍改版：点穴眩晕走角色图标 😵（getRoleIcon），此处只挂 ❌ 禁疗（截脉中：治疗/吸血回复减半）
    { const jm = getEffectInstance(unit, 'jinMai'); if (jm && jm.rounds > 0) logoList.push('❌'); }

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