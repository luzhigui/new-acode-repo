// modules/336-elite-sixsects-yuanzhen.js — 少林圆真·现原形（六大派精英）
// V1.2.0 | 2026-12-06 老板拍板：现原形 = 变成成昆本人——名字/职业/面板全换（M 值也换成成昆的），
//   完整继承成昆机制（含此前被摘除的坚盾增幅 attributeMods），战报/攻击组/公告一律显示成昆。
// V1.2.1 | 2026-12-14 删机制级 camp 前置：改名瞬间写 state._originName = 原名（供 core/216 withRuntimeCamp 反查本体阵营）
// V1.2.2 | 2026-12-15 受击现形改读命中事实（requires=hit）：去掉 dmg<=0，护罩挡成 0 时照常掷现形
export const VER = 'modules/336-elite-sixsects-yuanzhen.js V1.2.2';

import { registerSettlementHook, EXECUTION_LAYER as L } from '../infra/101-event-bus.js';
import { installDeclaredSkills, buildMechanicDeclarations } from '../core/216-skill-mechanisms.js';
import { getGameData } from '../core/201-config-5v5-test.js';
import { getBattleRng, rebasePanel } from '../core/214-battle-shared.js';
import { Unit } from '../core/202-unit.js';
import { SIGNAL_TYPES, CAMP_TYPES, ROLE_TYPES, SKILL_CUE_KINDS, MECHANIC_TYPES, MECHANIC_META } from '../infra/106-battle-enums.js';
import { pushSkillAnnounce, requireSkillParams } from './305-elite-helpers.js';

// 现原形 = 变回成昆：模板角色名即数据源，改角色时只改这里与 content
const REVEAL_TEMPLATE = '成昆';

// 把成昆的 mechanics 声明完整克隆给圆真（只换 name / camp），core/15 统一安装：
//   继承混元霹雳劲（已损失生命真伤）+ 幻影伪装（变身模仿 + 变身回血 healRatio）+ 坚盾增幅。
//   2026-12-06 老板拍板：现形后「他就是成昆」，旧拍板「坚盾增幅不继承」作废，不再摘除 attributeMods。
//   eventBus 每回合 clearAll，故每回合开始都要重装一次；reveal 当回合也要立刻装。
function installChengkunPackage(eventBus, A, B, log, self) {
    const template = getGameData().characters?.[REVEAL_TEMPLATE];
    if (!template || !Array.isArray(template.mechanics) || template.mechanics.length === 0) {
        throw new Error(`缺机制声明: characters.${REVEAL_TEMPLATE}.mechanics（少林圆真·现原形依赖成昆机制表）`);
    }
    const pkg = { ...template, mechanics: template.mechanics
        .filter(m => m.type || (Array.isArray(m.beforeDamageEffects) && m.beforeDamageEffects.length)
                  || (Array.isArray(m.onHitEffects) && m.onHitEffects.length)
                  || (Array.isArray(m.attributeMods) && m.attributeMods.length)) };
    const declarations = buildMechanicDeclarations({ characters: { [REVEAL_TEMPLATE]: pkg } })
        .map(d => ({ ...d, name: self.name, camp: self.camp }));
    installDeclaredSkills(eventBus, A, B, log, declarations);
}

// 真变身：名字/职业/面板全换成成昆（m / 攻 / 防 / 最大血），血量按现形瞬间的百分比搬到成昆的上限上；
//   已有 addMod / buff / 光环（state._mods）一格不动，只换底数。
//   2026-12-06 老板拍板：现原形 = 他就是成昆——内部 name 也一并改成「成昆」，
//   战报/攻击组/技能公告/审计全部天然显示成昆，不再需要单独的显示名兜底。
//   机制钩子按单位对象闭包挂载、不按 name 查找，改名不会断钩子。
function transformToChengkun(self) {
    const template = getGameData().characters?.[REVEAL_TEMPLATE];
    if (!template || typeof template.m !== 'number') {
        throw new Error(`缺角色面板: characters.${REVEAL_TEMPLATE}（少林圆真·现原形依赖成昆面板）`);
    }
    const oldName = self.name;
    const role = (template.tags || []).find(x => Object.values(ROLE_TYPES).includes(x)) || ROLE_TYPES.DEFENDER;
    const tpl = new Unit(REVEAL_TEMPLATE, template.m, role, self.camp);
    tpl.init(getBattleRng());
    tpl.applyBonus();

    // 先记比例（旧上限 = 现形瞬间的有效最大血），再换底数；换算后 hp = 比例 × 新上限，不取 min(旧血) 截断。
    //   换底（m/_base*/_init* + maxHp + hp 落账 + hp 审计）统一走 core/214 rebasePanel，本文件不再直写面板字段。
    self.name = REVEAL_TEMPLATE;
    // 删机制级 camp 前置（V1.2.1）：改名后 origin 名字留档——core/216 withRuntimeCamp 按 content 声明的
    //   「少林圆真」在 A/B 找不到本体（已是成昆），靠 _originName 反查才能取到运行时阵营。
    if (!self.state._originName) self.state._originName = oldName;
    self.role = role;
    const ratio = self.maxHp > 0 ? self.hp / self.maxHp : 1;
    rebasePanel(self, tpl, ratio, '现原形');
    self.state._displayName = REVEAL_TEMPLATE;
    // 身份也要跟着变：渲染 403/414 的伪装跟随（名字/图标/技能 logo）与成昆名片都按 isChengKun 判定，
    //   只改面板不打标的话，现形后模仿对面 UI 不会跟随（2026-11-21 老板实测反馈）
    self.isChengKun = true;
    return oldName;
}

function reveal(eventBus, A, B, log, self) {
    if (self.state._yuanzhenRevealed) return;
    self.state._yuanzhenRevealed = true;
    const oldName = transformToChengkun(self);
    // 演出：原地碎裂环 + 换脸白闪 + 名字牌翻一下（少林圆真 → 成昆），只走 fx/619，不改面板
    const cue = self.pos != null
        ? { kind: SKILL_CUE_KINDS.REVEAL, unit: { uid: self.uid, camp: self.camp, pos: self.pos }, fromName: oldName, toName: REVEAL_TEMPLATE }
        : null;
    pushSkillAnnounce(log, self, '现原形', `${oldName} 撕下人皮面具——原来是成昆！`, { cue });
    installChengkunPackage(eventBus, A, B, log, self);
}

export const yuanzhenRevealHandler = {
    fields: {},
    install({ eventBus, A, B, decl }) {
        const selfTeam = decl.camp === CAMP_TYPES.ALLY ? A : B;
        // 2026-12-06：现形后内部 name 已改成「成昆」，按原名会找不到（每回合 phase4 重装就断了），
        //   故先按原名找，找不到再按「已现原形」标记找。
        const self = selfTeam.find(u => u.alive && u.name === decl.name)
                  || selfTeam.find(u => u.alive && u.state._yuanzhenRevealed && u.isChengKun);
        if (!self) return;

        // 已现形：本回合机制声明必须在「攻击开始前」装好（阶段4 clearAll 之后）。
        //   原先只靠下面 ON_ROUND_START 钩子重装，一旦钩子没轮到/被 clearAll 清掉，
        //   混元霹雳劲与幻影伪装就整局静默失效（实测现形后日志既无混元也无回血）。
        //   这里直装一次做保底：phase4 早于攻击循环，装了就能用；钩子里再装是幂等的。
        if (self.state._yuanzhenRevealed) {
            try {
                installChengkunPackage(eventBus, A, B, null, self);
            } catch (e) {
                console.error('[336] 成昆包安装失败：', e && e.message ? e.message : e);
            }
        }

        const params = requireSkillParams(decl.stolenFrom || decl.name, 'yuanzhenReveal');
        const openChance = params.openChance;
        const hitChance = params.hitChance;

        // 开局那一次的概率只掷一回；已现形的角色每回合开始重装成昆三件套（eventBus 上一轮已清空）
        const meta = MECHANIC_META[MECHANIC_TYPES.YUANZHEN_REVEAL];
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[0]],
            priority: meta.priority[0],
            handler: (data) => {
                if (!self.alive) return;
                if (self.state._yuanzhenRevealed) return;   // 每回合重装已上移到 install()，这里再装会重复挂混元（伤害翻倍）
                if (!self.state._yuanzhenOpenRolled) {
                    self.state._yuanzhenOpenRolled = true;
                    if (getBattleRng().next() < openChance) reveal(eventBus, data.A, data.B, data.log, self);
                }
            }
        });

        // 受击概率现形：命中后（本击伤害落地）再掷，避免中途改变伤害结算
        registerSettlementHook({
            when: SIGNAL_TYPES[meta.signalKeys[1]],
            priority: meta.priority[1],
            handler: (data) => {
                if (!self.alive || self.state._yuanzhenRevealed) return;
                if (data.target !== self) return;
                // requires='hit'（§5 规则二）：命中即掷现形，不看伤害值——护罩挡成 0 时命中仍成立。
                //   2026-12-15：原 `!data.dmg || data.dmg <= 0` 是用伤害值反推命中，属真不一致，已改。
                if (getBattleRng().next() >= hitChance) return;
                reveal(eventBus, data.A, data.B, data.log, self);
            }
        });
    }
};