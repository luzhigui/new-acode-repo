import { setStateBaseAtk, setStateBaseDef, setStateBaseMaxHp } from './260-state-accessors.js';
// core/202-unit.js — 单位实体构造、克隆、身份标记与职业加成
// 预估字节数：约 16.2 KB（16540 字节）
// V6.9.0 | 2026-12-28 线C 版本日志补齐（VER 常量已升至 V6.9.0，此前漏写日志行；本次仅补日志、逻辑零改）
// V6.6.0 | 2026-12-25 阶段 1.3：新增 getUnitFsmState/isUnitInFsmState，收口单位状态机外部直读
// V6.7.0 | 2026-12-26 能量机制后续优化：clone() 显式拷贝 plain 标记 _energyHold（满能待发，modules/373 写 / render/403 读），
//   与 _mods/_audit 同口径，避免普通 _ 前缀临时字段在克隆时被跳过导致 UI 看不到满能待发状态。
// V6.5.0 | 2026-12-25 阶段 2.1：新增 getVoiceCue（语音线索读 content tool.voiceCues，去 core 中文名硬编码）
export const VER = 'core/202-unit.js V6.9.0';
import { isHorseUnit, isXiaoZhaoBrotherUnit } from './232-unit-kind.js';

import { CONFIG, getGameData } from './201-config-5v5.js';

import { StateMachine } from '../infra/102-core-utils.js';

import { copyAllStateFields, createInitialState, assertStateFullyRegistered } from './218-state-keys.js';

import { ROLE_TYPES } from '../infra/106-battle-enums.js';

let _uidCounter = 0;

// 属性掷点的最大重试次数：init() 里「随机重掷 d 直到攻防差满足约束」的循环必须有界——
// 约束与可行域不相交时（如 m=20 召唤物 rem=8），无上限重掷会空转死循环（V6.3.5 修）。
const MAX_STAT_ROLL = 200;

// ========== 角色身份标记：单一事实源 ==========
// 「名字 → 身份标记」收成一张表，单位构造时按名字自动打标，战斗逻辑一律读标记，
// 不再用中文字面量做战斗判断。
//
// 约定：`is<正式名>` 为身份标记字段名；「小昭」的两种形态（姊/妹）保留原有
// isXiaoZhaoSister / isXiaoZhaoBrother 双标记，并额外给统一的 isXiaoZhao。
// 名字带后缀（如 '小昭·姊'）时按基础名打标，避免每次改名都要同步。
// 身份标记单一真源：characters[name].flag（原字面量表已删，2026-11-07）
//   proxy 延迟读取，避免模块加载早于 gameData（loadGameData 是异步的）。
export const HERO_FLAGS = new Proxy({}, {
    get(_, name) {
        if (typeof name !== 'string') return undefined;
        return getGameData()?.characters?.[name]?.flag ?? undefined;
    },
    has(_, name) { return typeof name === 'string' && !!getGameData()?.characters?.[name]?.flag; }
});

/** 取「小昭·姊」→「小昭」这类基础名（去 · 后缀） */
// 角色语音线索：从 content characters[基础名].tool.voiceCues 声明读取，避免 core 按中文名硬编码
//   event 例：dodge / leech / poison；未声明返回 null。
export function getVoiceCue(unit, event) {
    if (!unit || !event) return null;
    const name = baseHeroName(unit.name);
    const list = getGameData()?.characters?.[name]?.tool?.voiceCues;
    if (Array.isArray(list) && list.includes(event)) return { name, event };
    return null;
}

export function baseHeroName(name) {
    if (typeof name !== 'string') return name;
    const i = name.indexOf('·');
    return i >= 0 ? name.slice(0, i) : name;
}

// 单位状态机只读查询：外部文件不得直接摸 unit._fsm 实例
export function getUnitFsmState(unit) {
    return unit && unit._fsm && unit._fsm.current ? unit._fsm.current : null;
}

export function isUnitInFsmState(unit, ...states) {
    const cur = getUnitFsmState(unit);
    return cur !== null && states.includes(cur);
}

// 单位状态机创建唯一入口：相位变化自动同步到 unit.state._fsmPhase（渲染层只读该镜像），
// 业务模块不再各自 new StateMachine 后手写回调；回放/克隆仍经 core/202 clone() 重建实例。
export function createUnitFsm(unit, states, initial, transitions, onPhaseChange) {
    const sync = (s) => {
        if (unit && unit.state) unit.state._fsmPhase = s;
        if (typeof onPhaseChange === 'function') onPhaseChange(s);
    };
    const fsm = new StateMachine(states, initial, transitions, sync);
    if (unit && unit.state) unit.state._fsmPhase = initial;
    return fsm;
}

/**
 * 按名字给单位打身份标记。可安全重复调用（幂等）。
 * 拒马无身份，直接跳过。
 *
 * 注意：**不**在此处决定小昭的姊/妹形态——形态由 modules/330-battle-init.js 按概率摇出，
 * 这里只打统一的 isXiaoZhao，避免构造期把形态定死。
 */
// 角色身份标记统一读写：业务代码禁止直接点名字段，统一走 hasHeroFlag / setHeroFlag（底层仍写旧布尔字段，快照兼容）
export function hasHeroFlag(unit, flag) {
    return !!(unit && flag && unit[flag]);
}
export function setHeroFlag(unit, flag, on = true) {
    if (unit && flag) unit[flag] = on !== false;
    return unit;
}
export function applyHeroFlags(unit) {
    if (!unit || isHorseUnit(unit)) return unit;
    const name = baseHeroName(unit.name);
    const flag = HERO_FLAGS[name];
    if (flag) unit[flag] = true;
    // 形态/额外标记统一来自 characters[name].unitFlags（小昭 isXiaoZhao、三狮形态、反伤弟子）
    for (const f of (getGameData()?.characters?.[name]?.unitFlags || [])) unit[f] = true;
    // 近战台词数据旗：content 声明 tool.nearTaunt 的英雄自动获得（张无忌），
    //   近战台词判定改读本旗，core/212 不再认 isZhang（2026-12-06 去角色化）
    if (getGameData().characters?.[name]?.tool?.nearTaunt) unit.nearTaunt = true;
    // 鹰眼数据旗：content 声明 tool.hasEagleEye 的英雄（杨逍）自动获得。
    //   tool.hasEagleEye 是数值（0.12 = 减 12 个百分点未命中），不是布尔；
    //   core/203 直接读该数值，不再按角色名查 skills.eagleEye.params。
    const eagleEye = getGameData().characters?.[name]?.tool?.hasEagleEye;
    if (typeof eagleEye === 'number' && eagleEye > 0) unit.hasEagleEye = eagleEye;
    // 不争数据旗：content 声明了 noContend 技能的英雄自动获得；
    //   回合末「敌方仅剩一人且不争 → 对方胜」的判定不再认识具体英雄（core/210 特判收口）
    if (getGameData().characters?.[name]?.skills?.noContend) unit.noContend = true;
    // 生生不息数据旗：content 声明了 endlessBreath 技能的英雄不攻击、
    //   每回合走「生生不息」休息通道（付费触发在组件侧，此处只管行动选择）
    if (getGameData().characters?.[name]?.skills?.endlessBreath) unit.endlessBreath = true;
    return unit;
}

// 职业初始加成：唯一来源 content/001-game-data.json 的 roles.*.bonus
// 标枪是身份职业（不进随机职业池），加成与战士同口径——这里直接映射到战士，
// 不另存一份数值（第二数据源改一处漏一处）。
export function getRoleBonus(role) {
    const key = role === ROLE_TYPES.JAVELIN ? ROLE_TYPES.WARRIOR : role;
    const bonus = getGameData().roles[key]?.bonus;
    if (!bonus) throw new Error(`缺职业加成: ${role}`);
    return bonus;
}

// 防战血量伤害系数（z 值）分档表：按初始血量占比锁档，占比越高档位越高
// 档位表本体在 CONFIG.HP_DMG_RATIO_TIERS / HP_DMG_RATIO_FLOOR（参数体系收敛批 2）
export function getHpDmgRatio(hpPct) {
    for (const tier of CONFIG.HP_DMG_RATIO_TIERS) {
        if (hpPct >= tier.min) return tier.ratio;
    }
    return CONFIG.HP_DMG_RATIO_FLOOR;
}

/**
 * 战斗单位实体（字段由构造函数初始化；state 由 core/218 统一注册管理）。
 * @class
 * @property {*} [_fsm] 可选状态机实例（仅张无忌/小昭双形态挂载，不序列化）
 */
export class Unit {
    constructor(name,m,role,camp){
        this.name=name;this.m=m;this.role=role;this.camp=camp;this.pos=null;this.alive=true;
        this.atk=0;this.def=0;this.maxHp=0;this.hp=0;this.uid='u'+(++_uidCounter);
        this.isZhang=false;this.isWei=false;this.isHorse=false;
        this.rangedForm=true;this.nearAtkCount=0;this.ronghui=false;
        this.dmgDealt=0;this.dmgTaken=0;this.healDone=0;this.reboundDone=0;
        this.leechDone=0;this.dodgeCount=0;this.critCount=0;
        this.survivedRounds=0;
        this.fixed=false;
        this._mods = { atk: [], def: [], maxHp: [] };
        this._audit = { hp: [] };
        this.state = createInitialState();
        this.isXiaoZhaoSister = false; // 🦋 小昭·姊
        this.isXiaoZhaoBrother = false; // 🕷️ 小昭·妹
        // 身份标记（isChengKun / isSongQingshu / …）按名字自动打标，见 HERO_FLAGS
        applyHeroFlags(this);
    }
    toJSON(){
        // 序列化出口：_fsm 是 StateMachine 实例（states 里是函数），且已无读者——
        //   渲染层改读 state._fsmPhase，故整段剔除，
        //   省掉每 step 载荷里的 FSM 骨架（战报体积随之下降）
        const o = /** @type {any} */ ({ ...this });
        delete o._fsm;
        return o;
    }
    clone(){
        let c=new Unit(this.name,this.m,this.role,this.camp);
        // 永久字段和整场字段已全部迁入 state，由 copyAllStateFields 统一处理；
        // 此处只拷贝战斗必需顶层字段（atk/def/hp/pos/alive 等），跳过 state、fsm 及所有下划线临时字段
        for (const key of Object.keys(this)) {
            if (key === 'state' || key === '_fsm') continue;
            if (key.startsWith('_') && key !== '_mods') continue;
            c[key] = this[key];
        }
        // 词条容器深拷贝：数组独立，避免共享引用
        c._mods = {
            atk: [...(this._mods?.atk || [])],
            def: [...(this._mods?.def || [])],
            maxHp: [...(this._mods?.maxHp || [])]
        };
        // 满能待发标记（modules/373 写 / render/403 读）：`_` 前缀普通字段会被上面的循环跳过，显式保留
        if (typeof this._energyHold === 'boolean') c._energyHold = this._energyHold;
        // 审计账本浅拷：数组独立、元素引用共享（体检对照器的逐步按引用差集依赖共享）。
        //   注意 clone 的通用循环会跳过所有 _ 前缀字段（_mods 是唯一例外），_audit 必须在此显式处理。
        c._audit = { hp: [...(this._audit?.hp || [])] };
        // A1 护栏：state 里有未注册字段 → 当场炸（clone 会静默丢这些字段，不许无声无息）
        assertStateFullyRegistered(this.state, this.name);
        // state：全量字段统一拷贝（17-state-keys 驱动），数组深拷贝、对象浅拷贝
        c.state = {};
        copyAllStateFields(this.state, c.state);
        // FSM：重建新实例，深拷贝 transitions 避免共享引用
        // 定案：FSM 不做骨架声明化。有 FSM 的角色仅 3 个（张无忌/小昭·姊/小昭·妹），
        //   声明化只能挪骨架、动作仍须写 JS，收益不抵成本。若后续状态收口把 elite-state 并入
        //   Unit.state，transitions 随 state 统一 clone/reset，此处 JSON 深拷贝的脆弱点顺带解决，
        //   不再单独做声明化。此决定不再反复讨论。
        const self = /** @type {any} */ (this);
        if (self._fsm) {
            const tr = self._fsm.transitions ? JSON.parse(JSON.stringify(self._fsm.transitions)) : null;
            /** @type {any} */ (c)._fsm = new StateMachine(self._fsm.states, self._fsm.current, tr);
        }
        return c;
    }
    init(rng){
        if (!rng) throw new Error('Unit.init() requires a SeededRNG instance');
        const [hpMinPct, hpMaxPct] = CONFIG.HP_ROLL_RANGE;
        let hp=rng.nextInt(Math.ceil(this.m*hpMinPct),Math.floor(this.m*hpMaxPct)),rem=this.m-hp,a,d;
        // 攻防差约束：防战要求 d-a≤20、非防战要求 a-d∈[3,13]，把两类角色的攻防差锁定在合理区间，避免出现极端攻防失衡
        if(this.role===ROLE_TYPES.DEFENDER){
            const [dPctMin, dPctMax] = CONFIG.DEFENDER_DEF_ROLL;
            const dMin=Math.ceil(rem*dPctMin);
            let dMax=Math.min(Math.floor(rem*dPctMax), rem-1);
            if (dMax < dMin) dMax = dMin;   // 极小 rem 保护：别掷空区间（dMin>dMax 时 nextInt 无意义）
            const dMinTenth=dMin*10, dMaxTenth=dMax*10;
            d=rng.nextInt(dMinTenth,dMaxTenth)/10;a=rem-d;
            // 有界重掷（V6.3.5）：约束与可行域不相交时不再空转，超限即收口（见文件头）
            let tries=0;
            while(d-a>CONFIG.DEFENDER_ATK_DEF_MAXGAP && ++tries<MAX_STAT_ROLL){d=rng.nextInt(dMinTenth,dMaxTenth)/10;a=rem-d;}
            if (d-a>CONFIG.DEFENDER_ATK_DEF_MAXGAP) { d=dMin; a=rem-d; }
            // 按初始血量占比分档：占比越高（越接近满血）档位越高、血量系数越大，对应单次伤害越多
            const hpPct = hp / this.m;
            this.state._hpDmgRatio = getHpDmgRatio(hpPct);
        } else {
            const [dPctMin, dPctMax] = CONFIG.DPS_DEF_ROLL;
            const [gapMin, gapMax] = CONFIG.DPS_ATK_DEF_GAP;
            const dMin=Math.ceil(rem*dPctMin);
            let dMax=Math.floor(rem*dPctMax);
            if (dMax < dMin) dMax = dMin;
            const dMinTenth=dMin*10, dMaxTenth=dMax*10;
            d=rng.nextInt(dMinTenth,dMaxTenth)/10;a=rem-d;
            // 有界重掷（V6.3.5）：rem 过小时 [gapMin,gapMax] 与 d∈[dMin,dMax] 可行域可能不相交
            //   （m=20 召唤物掷满血 rem=8 → a-d=rem-2d 只能落 [0,2]，进不了 [3,13]），原先无上限重掷即死循环。
            //   超限后放弃硬约束，d 取离目标区间中点最近的一档（再夹回可行域），保证必然收敛。
            let tries=0;
            while((a-d<gapMin||a-d>gapMax) && ++tries<MAX_STAT_ROLL){d=rng.nextInt(dMinTenth,dMaxTenth)/10;a=rem-d;}
            if (a-d<gapMin||a-d>gapMax) {
                const mid=(gapMin+gapMax)/2;
                d=Math.round(Math.min(Math.max((rem-mid)/2, dMin), dMax)*10)/10;a=rem-d;
            }
        }
        this.atk=a;this.def=d;this.maxHp=hp*CONFIG.HP_TO_MAXHP_MUL;this.hp=this.maxHp;
    }
    // skipRoleBonus：小昭姊/妹专用。她们的血/攻/防已由 initXiaoZhao 从 m 分配完
    //（50% 血 + 剩余攻防对半），再吃职业加成会多一层。职业本身仍保留——
    // 妹妹蛛变要靠它排除上回合职业，buff 门槛（流星=远程等）也靠它筛选。
    applyBonus(skipRoleBonus = false){
        const bonus = skipRoleBonus ? null : getRoleBonus(this.role);
        if (bonus) { this.atk += bonus.atk; this.def += bonus.def; this.maxHp += bonus.maxHp; }
        this.hp=this.maxHp;
        setStateBaseMaxHp(this, this.maxHp);
        setStateBaseAtk(this, this.atk);
        setStateBaseDef(this, this.def);
        this.state._initAtk = this.atk;
        this.state._initDef = this.def;
        this.state._initMaxHp = this.maxHp;
    }
    initXiaoZhao(){
        // 姊：身份职业改蝴蝶（只改身份，不改打人方式）——避免把她算进「远程」而把流星赶月拉进海克斯候选池。
        //   本函数在 modules/330:113 被调用，晚于 29:103 的随机职业赋值，故覆盖生效；妹不动。
        if (this.isXiaoZhaoSister) this.role = ROLE_TYPES.BUTTERFLY;
        // 妹：初始身份固定蜘蛛（属性仍按「50% 血 + 剩余攻防对半」分配、不吃职业加成），
        //   回合开始蛛变才换成战士/防战/远程/飞行并叠对应加成（2026-11-29 老板拍板）。
        else if (isXiaoZhaoBrotherUnit(this)) this.role = ROLE_TYPES.SPIDER;
        const hpPct = CONFIG.XIAO_ZHAO_HP_ROLL;
        let hpBase = Math.floor(this.m * hpPct);
        let rem = this.m - hpBase;
        let atk = Math.floor(rem / 2);
        let def = rem - atk;
        this.atk = atk;
        this.def = def;
        this.maxHp = hpBase * CONFIG.HP_TO_MAXHP_MUL;
        this.hp = this.maxHp;
        // 血量占比固定 50%，按分档表锁 z 值（蛛变防战时消费）
        this.state._hpDmgRatio = getHpDmgRatio(hpPct);
    }
}