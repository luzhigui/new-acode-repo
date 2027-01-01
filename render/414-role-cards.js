// render/414-role-cards.js — 角色显示映射表（渲染层）：一张表管「格子图标 / 弹窗标记 / 日志标签 / 技能说明」四处显示
// 预估字节数：约 13.5 KB
// V2.2.0 | 2027-01-01 T-UI-1：角色匹配条件改读 content 角色登记元数据（flag/unitFlags/role）+ 形态 helper/效果目录；去掉散落的角色名与 isXxx 判断
// V2.1.8 | 2026-12-30 第十四批：小昭妹阵亡计数/热血计数/魔化谢逊禁休旗迁入 core/248 效果实例
export const VER = 'render/414-role-cards.js V2.2.0';
// ⚠️ 名字澄清（2026-11-10）：本文件**与「精英图鉴」无关**。图鉴是 ui/702 里那个选人弹层（已下线进 archive/），
import { getSkillDesc, getGameData, isNamedCharacter, hasSkills } from '../core/201-config-5v5.js';
import { baseHeroName, hasHeroFlag } from '../core/202-unit.js';
import { ROLE_TYPES } from '../infra/106-battle-enums.js';
import { isXiaoZhaoBrotherUnit, isLionCubUnit, isHorseUnit } from '../core/232-unit-kind.js';
import { getEffectInstance } from '../core/248-effect-instances.js';
import { getEffectCatalogEntry } from '../core/263-effect-instance-catalog.js';

// 显示名唯一出口（#16，老板 2026-11 定调）：数据名 / 机制键 / 归属判据一律不动，
//   只把展示用的全名换算成短名 —— 金毛狮王谢逊 →「金毛狮王」（格子、幻影、战报/日志同源）。
const SHORT_DISPLAY = {
    '金毛狮王谢逊': '金毛狮王'
};

export function displayNameOf(unitOrName) {
    const raw = (typeof unitOrName === 'string')
        ? unitOrName
        : ((unitOrName && unitOrName.name) || '');
    return SHORT_DISPLAY[raw] || raw;
}

// 战报/日志文本出口：只替换展示文本，结构化字段（doubleStrikeName 等体检判据用的原始名）不动
export function normalizeDisplayText(text) {
    if (typeof text !== 'string') return text;
    let out = text;
    for (const full in SHORT_DISPLAY) {
        if (out.indexOf(full) >= 0) out = out.split(full).join(SHORT_DISPLAY[full]);
    }
    return out;
}

// ── 角色身份登记解析：匹配条件不再写死在每张卡上，统一从 content 角色元数据 / 形态 helper / 效果目录取 ──
function _characterMeta(characterName) {
    const data = getGameData();
    return data && data.characters ? (data.characters[characterName] || null) : null;
}
function _matchCharacterFlag(unit, characterName) {
    const meta = _characterMeta(characterName);
    const flag = meta && meta.flag;
    return !!(flag && hasHeroFlag(unit, flag));
}
function _matchCharacterUnitFlags(unit, characterName) {
    const meta = _characterMeta(characterName);
    const flags = meta && Array.isArray(meta.unitFlags) ? meta.unitFlags : [];
    return flags.some(flag => hasHeroFlag(unit, flag));
}

// ctx 说明（由调用方 render/403 传入，都是「渲染时的临时状态」，不是身份）：
//   isStunned / isDead —— 眩晕、死亡；pangTaunting —— 胖远桥本回合已锁敌
// 角色卡登记表：matchSpec 是纯数据描述，由 _buildMatcher 统一转成匹配函数。
const ROLE_CARD_DEFS = [
    // 眩晕不属于身份，但图标优先级最高（盖过一切），故单独占首位
    // 炎魔狮王 / 魔化谢逊是被金刚伏魔圈「锁死」的常驻状态（引擎借 _stunned 跳过出手），不是被打晕，保持身份图标
    //   （2026-11-25 老板报「魔化谢逊职业 logo 还是不对」：谢逊每回合也压 _stunned，只排除炎魔时它显示 😵）
    { id: 'stunned', name: '眩晕', matchSpec: { type: 'stunned' }, icon: () => '😵' },
    {
        id: 'zhang', name: '张无忌', matchSpec: { type: 'characterFlag', character: '张无忌' },
        // 远程形态不挂剑，交回职业图标（🏹）
        icon: u => (u.rangedForm ? null : '⚔️'),
        popupMark: '[无忌]', logTag: '[无忌]'
    },
    { id: 'wei', name: '韦一笑', matchSpec: { type: 'characterFlag', character: '韦一笑' }, popupMark: '[韦一笑]', logTag: '[韦一笑]' },
    { id: 'yangXiao', name: '杨逍', matchSpec: { type: 'characterFlag', character: '杨逍' }, popupMark: '[杨逍]', logTag: '[杨逍]' },
    { id: 'yinTianZheng', name: '殷天正', matchSpec: { type: 'characterFlag', character: '殷天正' }, popupMark: '[殷天正]', logTag: '[殷天正]' },
    { id: 'hanLiSa', name: '寒离飒', matchSpec: { type: 'characterFlag', character: '寒离飒' }, popupMark: '[寒离飒]', logTag: '[寒离飒]' },
    { id: 'tangWenLiang', name: '唐文亮', matchSpec: { type: 'characterFlag', character: '唐文亮' }, popupMark: '[唐文亮]', logTag: '[唐文亮]' },
    { id: 'songQingshu', name: '宋青书', matchSpec: { type: 'characterFlag', character: '宋青书' } },
    { id: 'zhouZhiruo', name: '周芷若', matchSpec: { type: 'characterFlag', character: '周芷若' } },
    { id: 'chengKun', name: '成昆', matchSpec: { type: 'characterFlag', character: '成昆' } },
    { id: 'luZhangKe', name: '鹿杖客', matchSpec: { type: 'characterFlag', character: '鹿杖客' } },
    { id: 'heBiWeng', name: '鹤笔翁', matchSpec: { type: 'characterFlag', character: '鹤笔翁' } },
    { id: 'xiaoZhaoSister', name: '小昭·姊', matchSpec: { type: 'runtimeFlag', flag: 'isXiaoZhaoSister' }, icon: () => '🦋' },
    { id: 'xiaoZhaoBrother', name: '小昭·妹', matchSpec: { type: 'unitKind', kind: 'xiaoZhaoBrother' } },
    { id: 'kongJian', name: '空见', matchSpec: { type: 'characterFlag', character: '空见' }, popupMark: '[空见]', logTag: '[空见]' },
    { id: 'heTaichong', name: '何太冲', matchSpec: { type: 'characterFlag', character: '何太冲' } },
    { id: 'banShuXian', name: '班淑娴', matchSpec: { type: 'characterFlag', character: '班淑娴' }, icon: () => '🐍' },
    { id: 'zhangSanfeng', name: '张三丰', matchSpec: { type: 'characterFlag', character: '张三丰' } },
    { id: 'xieXun', name: '金毛狮王谢逊', matchSpec: { type: 'characterFlag', character: '金毛狮王谢逊' } },
    { id: 'lionCub', name: '幼狮', matchSpec: { type: 'characterUnitFlags', character: '幼狮' }, icon: () => '🐱' },
    { id: 'lionMale', name: '雄狮', matchSpec: { type: 'characterUnitFlags', character: '雄狮' } },
    { id: 'lioness', name: '母狮', matchSpec: { type: 'characterUnitFlags', character: '母狮' } },
    { id: 'pangYuanQiao', name: '胖远桥', matchSpec: { type: 'characterFlag', character: '胖远桥' }, icon: (u, ctx) => (ctx && ctx.pangTaunting ? '🐷' : null) },
    { id: 'mieJueShiTai', name: '灭绝师太', matchSpec: { type: 'characterFlag', character: '灭绝师太' } },
    { id: 'horse', name: '拒马', matchSpec: { type: 'unitKind', kind: 'horse' }, icon: () => '🐴', popupMark: '🐴', logTag: '[拒马]' },
    {
        id: 'spiderEgg', name: '蜘蛛卵',
        matchSpec: { type: 'spiderEgg' },
        icon: () => (getEffectCatalogEntry('spiderEggState') || {}).badge || '🥚'
    }
];

function _buildMatcher(spec) {
    switch (spec && spec.type) {
        case 'stunned':
            return (u, ctx) => !!(u && ctx && ctx.isStunned && !ctx.isDead
                && u.role !== ROLE_TYPES.BLAZE_LORD && !getEffectInstance(u, 'noRestMark'));
        case 'characterFlag':
            return u => _matchCharacterFlag(u, spec.character);
        case 'characterUnitFlags':
            return u => _matchCharacterUnitFlags(u, spec.character);
        case 'runtimeFlag':
            return u => !!hasHeroFlag(u, spec.flag);
        case 'unitKind':
            return u => (spec.kind === 'xiaoZhaoBrother' ? isXiaoZhaoBrotherUnit(u)
                : (spec.kind === 'lionCub' ? isLionCubUnit(u)
                    : (spec.kind === 'horse' ? isHorseUnit(u) : false)));
        case 'spiderEgg':
            return u => !!(isXiaoZhaoBrotherUnit(u) && u.state
                && (getEffectInstance(u, 'spiderEggState') || {}).inEgg);
        default:
            return () => false;
    }
}

export const ROLE_CARDS = ROLE_CARD_DEFS.map(def => {
    const card = { id: def.id, name: def.name, match: _buildMatcher(def.matchSpec) };
    if (def.icon) card.icon = def.icon;
    if (def.popupMark != null) card.popupMark = def.popupMark;
    if (def.logTag != null) card.logTag = def.logTag;
    return card;
});

// 图标判定顺序（只列「有图标规则」的卡，其余身份一律回落职业图标）
const ICON_ORDER = ['stunned', 'spiderEgg', 'zhang', 'horse', 'xiaoZhaoSister', 'lionCub', 'pangYuanQiao'];

const CARD_BY_ID = new Map(ROLE_CARDS.map(c => [c.id, c]));

function firstCard(u, ctx) {
    for (const c of ROLE_CARDS) {
        try { if (c.match(u, ctx)) return c; } catch (e) { /* 单卡判定异常不应拖垮整格渲染 */ }
    }
    return null;
}

// 格子图标：命中卡的 icon 优先，否则按职业回落
export function getRoleIcon(u, ctx) {
    // 魔化谢逊专属：按 content 职业元数据（魔王）识别，不再按中文名判断
    if (u && u.role === ROLE_TYPES.DEMON_LORD) return '👹';
    for (const id of ICON_ORDER) {
        const c = CARD_BY_ID.get(id);
        if (!c) continue;
        let hit = false;
        try { hit = c.match(u, ctx); } catch (e) { hit = false; }
        if (!hit) continue;
        const ic = c.icon ? c.icon(u, ctx) : null;
        if (ic) return ic;
    }
    return u.role === ROLE_TYPES.WARRIOR ? '⚔️'
        : (u.role === ROLE_TYPES.DEFENDER ? '🛡️'
            : (u.role === ROLE_TYPES.RANGED ? '🏹'
                : (u.role === ROLE_TYPES.JAVELIN ? '🪠'
                    : (u.role === ROLE_TYPES.BLAZE_LORD ? '🐲'
                        : (u.role === ROLE_TYPES.DEMON_LORD ? '👹' : '🦅')))));
}

// 战斗日志标签（如 [拒马] / [无忌] / [韦一笑]）
export function getRoleLogTag(u) {
    const c = firstCard(u, null);
    return (c && c.logTag) || '';
}

// ========== 技能图标与特殊排版配置（集中管理） ==========
// 所有带 desc 的技能默认自动展示，只需在这里配个图标（没配就用默认 🔹）
const SKILL_ICONS = {
    nineYang: '☀️', qianKun: '✨', nearSwitch: '⚔️',
    bloodSiphon: '🦇', bloodDodge: '🦅',
    dianXueShenTong: '👆', dianXueJieMai: '❌', eagleEye: '🦅', xianJi: '👟',
    yingZhuaGong: '🦅', yingWangWeiYa: '⬇️', laoDangYiZhuang: '💪',
    jiuYangQuan: '☀️', hanBingShenZhang: '❄️', xuLi: '🌀',
    qiShangQuan: '💢', chongCi: '⚡', huiChunShu: '🌿', tongGuiYuJin: '💥',
    rebelStrike: '💥', kuLian: '💪', xinHun: '💒', xingFen: '💗',
    nineYinClaw: '🐾',
    phantomThunder: '💥', phantomDisguise: '🌀',
    xuanmingPalm: '❄️',
    hornStrike: '🦌',
    butterflyAttach: '🦋', qianKunDerived: '🦋', qianKunUpgraded: '🛡️', permanentHex: '♾️',
    spiderTransform: '🕷️', spiderFly: '🕷️', mastery: '🏆',
    jinGangBuHuai: '🔔', douNiWan: '🎭',
    liangyiLink: '☯', targetMark: '🎯', redBlood: '🩸',
    endlessBreath: '☯', baguaArray: '🔮', noContend: '🚫', tenRoundFortify: '🛡️',
    summonLion: '🦁', lionInspire: '⚔️', lionFollow: '🏹',
    rageOnHit: '💢', righteousFace: '🐷', youngBlood: '🔥',
    blazeBurst: '🚀',
    normalAttack: '✋', counterAttack: '⚔️', thirdStrike: '🗡️', summonZhou: '👭',
    bagTrap: '🧳', damageReflect: '⚡',
    monkDefense: '🛡️', monkDoubleAttack: '⚡', monkLiuYun: '💨', jinGangFuMo: '🧘',
    // 2026-12-08 补齐新角色技能图标（原来一律回落 🔹）。同键多名角色可用「角色名.技能键」单独覆盖（优先于键名）。
    chaseAttack: '🏹', demonBurst: '👹', yuanzhenReveal: '🎭', duanChui: '🔨',
    doubleFace: '👗', summonBengBeng: '🐸', absorb: '🌀', healAlly: '🌿',
    zhangAura: '🧿', poZhang: '💥', butterflyReturn: '🦋', spiderStrike: '🕷️',
    '反伤弟子.basicStrike': '🪞', '木桩弟子.basicStrike': '🪵', '拼命弟子.basicStrike': '💢', '防化弟子.basicStrike': '🧪',
    crazy: '🤪', huiRongQianFu: '🩹', lengMianHanTie: '🧊', jianSiBuJiu: '💊',
    yeHuo: '🔥', wuChi: '🧠', stealSkill: '📖', kongXingClaw: '🤝', duJi: '🦠', steal: '🧲',
    yiJinJing: '📜', sectBond: '🏯', taijiPush: '☯', swordIntent: '🗡️', qiShang: '💢',
    qiShi: '🏔️'
};

// 某些角色需要额外追加的固定排版（比如联动机制不是技能，是常驻被动）
const SKILL_EXTRA = {
    '鹿杖客': ['🔗 联动鹤笔翁：攻击后鹤笔翁立刻攻击同一目标'],
    '鹤笔翁': ['🔗 联动鹿杖客：攻击后鹿杖客立刻攻击同一目标']
};

// 不想在名片里显示的技能（比如气运被动、隐藏机制）
const SKILL_HIDDEN = new Set(['holyTokenLuck']);

// ── 名字色档唯一判据 ─────────────────────────────────────
// 格子（render/403）与冲刺克隆体（fx/616）都必须用本函数取色档。
//   以前两处各自内联一份逐字相同的判据，注释都写“同一套”，靠人手同步——
//   加新档位（如 m≥120 橙金）时改一处漏一处，格子和克隆体就会不同色。
// 色档规则（老板拍板 黑蓝紫金红）：
//   红 = m≥120（炎魔狮王等传说档）· 金 = m≥112（boss 档）· 紫 = m≥107（精英档）· 蓝 = m≥104 且具名（弱精英档）· 其余黑（不返回 class）
// 参数说明：name 传「展示名」（成昆幻影要传被模仿者的名字，让克隆体和格子都跟随模仿者档位）；
//          m 传「判断档位的 m 值」（同样跟随成昆幻影而被覆盖的场景）。
export function getNameColorTier(name, m) {
    const raw = (typeof name === 'string') ? name : '';
    const base = baseHeroName(raw);
    const mm = (typeof m === 'number') ? m : 0;
    if (mm === 100 && hasSkills(base)) return 'name-green';
    if (mm >= 120) return 'name-red';
    if (mm >= 112) return 'gold';
    if (mm >= 107) return 'name-purple';
    if (mm >= 104 && isNamedCharacter(base)) return 'name-blue';
    return '';
}

// 弹窗技能说明：直接读 content 数据统一生成，杜绝手动维护漏配
export function getRoleSkills(u) {
    const charName = baseHeroName(u.name);
    const data = getGameData();
    const ch = data?.characters?.[charName];
    const list = [];

    if (ch && ch.skills) {
        for (const key in ch.skills) {
            if (SKILL_HIDDEN.has(key)) continue;
            const skill = ch.skills[key];
            if (!skill || !skill.desc) continue;

            // 周芷若的特例：同时展示普通 / 嫉妒1（无忌在场）/ 嫉妒2（小昭姐妹在场）三档
            if (_matchCharacterFlag(u, '周芷若') && key === 'nineYinClaw') {
                const descNormal = getSkillDesc(charName, key, false);
                const descJealous = getSkillDesc(charName, key, 1);
                const descJealous2 = getSkillDesc(charName, key, 2);
                list.push(`🐾 ${descNormal}（无忌在场：${descJealous}）（小昭姐妹在场：${descJealous2}），可连锁`);
                continue;
            }

            const icon = SKILL_ICONS[`${charName}.${key}`] || SKILL_ICONS[key] || '🔹';
            list.push(`${icon} ${getSkillDesc(charName, key)}`);
        }
    }

    if (SKILL_EXTRA[charName]) {
        list.push(...SKILL_EXTRA[charName]);
    }

    return list;
}
