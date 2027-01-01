// core/264-state-field-registry.js — 剩余 state._ 字段冻结登记表（P2 机器可读单一真源）
// 预估字节数：约 16.5 KB
// V1.0.0 | 2027-01-01 P2：冻结当前 76 个 state._ 字段（归属/重置周期/唯一写出口/类型/说明），新字段未登记由 tools/8055 拦截。
export const VER = 'core/264-state-field-registry.js V1.0.0';

export const STATE_FIELD_OWNER_LABELS = Object.freeze({
    engine: '引擎',
    common: '通用',
    role: '角色私有'
});

export const STATE_FIELD_RESET_LABELS = Object.freeze({
    round: '回合级重置',
    battle: '整场保留',
    create: '创建期固定',
    transient: '单次事件内瞬清'
});

/**
 * state._xxx -> 元数据登记。
 *   owner     engine=引擎核心 / common=通用机制 / role=角色私有
 *   reset     round=回合开始重置 / battle=整场保留 / create=创建期固定 / transient=单次事件内即清
 *   writer    唯一写出口（文件为第一责任人）
 *   type/default 与 core/233-state-schema-data.js 对齐
 */
export const STATE_FIELD_REGISTRY = Object.freeze({
    _effects: { owner: 'engine', reset: 'battle', writer: 'core/248-effect-instances.js', type: 'array', default: [], summary: '效果卡实例容器 [_effects]（core/248 每回合重挂驱动，跨回合保留）' },
    _masteredRoles: { owner: 'role', reset: 'battle', writer: 'modules/302-elite-skills.js', type: 'array', default: [], summary: '小昭·妹蛛变已掌握职业列表' },
    _dmgCap: { owner: 'common', reset: 'battle', writer: 'modules/337-elite-mingjiao-zhuangzheng.js', type: 'number', default: 0, summary: '单次受伤上限（0=不限）' },
    _linkReason: { owner: 'engine', reset: 'transient', writer: 'core/234-attack-extra-requests.js', type: 'string', default: null, summary: '被动出手原因（反击/跟随等），出招结束即清' },
    _charmedBy: { owner: 'engine', reset: 'round', writer: 'core/210-battle-round.js', type: 'string', default: null, summary: '魅惑施加者 uid，回合级清空' },
    _initMaxHp: { owner: 'engine', reset: 'create', writer: 'core/202-unit.js', type: 'number', default: 0, summary: '创建期初始最大生命' },
    _deathTime: { owner: 'engine', reset: 'battle', writer: 'core/209-battle-attack.js', type: 'number', default: 0, summary: '阵亡时间戳' },
    _energy: { owner: 'common', reset: 'battle', writer: 'modules/373-energy-ult.js', type: 'number', default: 0, summary: '能量条（满 100 自动放奥义并清零）' },
    _initAtk: { owner: 'engine', reset: 'create', writer: 'core/202-unit.js', type: 'number', default: 0, summary: '创建期初始攻击' },
    _initDef: { owner: 'engine', reset: 'create', writer: 'core/202-unit.js', type: 'number', default: 0, summary: '创建期初始防御' },
    _fsmPhase: { owner: 'engine', reset: 'battle', writer: 'core/202-unit.js', type: 'string', default: null, summary: 'FSM 当前相位镜像（ranged/near/attached/flying）' },
    _originName: { owner: 'common', reset: 'battle', writer: 'modules/336-elite-sixsects-yuanzhen.js', type: 'string', default: null, summary: '现形前原名，用于反查阵营' },
    _neverMiss: { owner: 'role', reset: 'battle', writer: 'modules/321-elite-mingjiao-weiyixiao.js', type: 'boolean', default: false, summary: '必中标记（癫/韦一笑等派生）' },
    _hpDmgRatio: { owner: 'engine', reset: 'create', writer: 'core/202-unit.js', type: 'number', default: 0, summary: '已损生命比例系数' },
    _ignoreDodge: { owner: 'engine', reset: 'transient', writer: 'core/234-attack-extra-requests.js', type: 'boolean', default: false, summary: '本次攻击不可闪避标记' },
    _resting: { owner: 'engine', reset: 'round', writer: 'core/255-round-end.js', type: 'boolean', default: false, summary: '本回合休息（行动权已消耗）' },
    _woodShareFor: { owner: 'common', reset: 'transient', writer: 'core/256-attack-target-prep.js', type: 'string', default: null, summary: '木桩代受目标名，命中消费即清' },
    _cloudBodySkip: { owner: 'common', reset: 'round', writer: 'modules/352-hex-hooks-registry.js', type: 'boolean', default: false, summary: '流云身法本回合未享受闪避加成' },
    _pendingAnnounce: { owner: 'engine', reset: 'transient', writer: 'core/209-battle-attack.js', type: 'object', default: null, summary: '攻击组报幕暂存，组包后清空' },
    _blocked: { owner: 'engine', reset: 'round', writer: 'core/210-battle-round.js', type: 'boolean', default: false, summary: '本回合被遮挡/阻挡' },
    _grantedAbilities: { owner: 'engine', reset: 'round', writer: 'core/247-ability-context.js', type: 'array', default: [], summary: '本回合授予的技能卡列表，每回合清空' },
    _hcTickedThisTurn: { owner: 'role', reset: 'round', writer: 'modules/315-elite-sixsects-tangwenliang.js', type: 'boolean', default: false, summary: '回春术本回合已 tick 防双回血' },
    _flyMode: { owner: 'role', reset: 'battle', writer: 'modules/302-elite-skills.js', type: 'string', default: null, summary: '飞行/蝶形态模式标记' },
    _shieldAbsorbed: { owner: 'engine', reset: 'battle', writer: 'core/249-attack-apply-result.js', type: 'number', default: 0, summary: '累计护盾吸收量' },
    _maxHpLock: { owner: 'role', reset: 'battle', writer: 'modules/337-elite-mingjiao-zhuangzheng.js', type: 'number', default: 0, summary: '庄铮断锤上限锁绝对值' },
    _duanChuiHalveCue: { owner: 'role', reset: 'transient', writer: 'modules/337-elite-mingjiao-zhuangzheng.js', type: 'object', default: null, summary: '断锤减半演出提示，本击消费即清' },
    _immunePoison: { owner: 'common', reset: 'battle', writer: 'core/205-battle-horse.js', type: 'boolean', default: false, summary: '免疫毒素标记' },
    _lurking: { owner: 'role', reset: 'battle', writer: 'modules/345-common-mech-ming-three.js', type: 'boolean', default: false, summary: '范遥潜伏状态' },
    _xingFenExtraAttacking: { owner: 'role', reset: 'transient', writer: 'modules/374-songqingshu-handlers.js', type: 'boolean', default: false, summary: '宋青书追加出手递归保护' },
    _extraDmgRatio: { owner: 'engine', reset: 'transient', writer: 'core/234-attack-extra-requests.js', type: 'number', default: -1, summary: '被动出手伤害系数，单次攻击有效' },
    _spiderFlying: { owner: 'role', reset: 'round', writer: 'modules/302-elite-skills.js', type: 'boolean', default: false, summary: '小昭·妹飞天无敌状态' },
    _isDashStrikeFx: { owner: 'role', reset: 'transient', writer: 'modules/315-elite-sixsects-tangwenliang.js', type: 'boolean', default: false, summary: '唐文亮冲刺跳物理攻击动画标记' },
    _roleCounts: { owner: 'role', reset: 'battle', writer: 'modules/302-elite-skills.js', type: 'object', default: null, summary: '小昭·妹蛛变各职业抽中次数' },
    _tauntFired: { owner: 'role', reset: 'transient', writer: 'modules/312-elite-sixsects-pangyuanqiao.js', type: 'boolean', default: false, summary: '胖远桥本次攻击嘲讽已触发' },
    _pendingZhouPos: { owner: 'role', reset: 'battle', writer: 'modules/313-elite-sixsects-miejueshitai.js', type: 'number', default: -1, summary: '灭绝召唤周芷若待落位位置' },
    _ctrlImmune: { owner: 'common', reset: 'battle', writer: 'modules/319-elite-mingjiao-hanlisa.js', type: 'boolean', default: false, summary: '控制免疫标记' },
    _spiderRemaining: { owner: 'role', reset: 'battle', writer: 'modules/323-elite-mingjiao-xiaozhao-brother.js', type: 'number', default: 3, summary: '小昭·妹飞天剩余触发次数' },
    _ownTargetRule: { owner: 'role', reset: 'battle', writer: 'modules/327-elite-mingjiao-yangxiao.js', type: 'boolean', default: false, summary: '自带选敌规则优先于癫' },
    _displayName: { owner: 'common', reset: 'battle', writer: 'modules/336-elite-sixsects-yuanzhen.js', type: 'string', default: null, summary: '显示名覆盖（现形后）' },
    _tokenTargetUid: { owner: 'role', reset: 'transient', writer: 'player/512-battle-flow.js', type: 'string', default: null, summary: '左使令牌拖拽窗口目标 uid' },
    _huQingNiuField: { owner: 'role', reset: 'battle', writer: 'modules/345-common-mech-ming-three.js', type: 'boolean', default: false, summary: '胡青牛医场生效标记' },
    _missChanceBonus: { owner: 'role', reset: 'battle', writer: 'modules/379-elite-shared-effects.js', type: 'number', default: 0, summary: '飞行猎杀未命中率附加' },
    _tauntedByPang: { owner: 'role', reset: 'round', writer: 'modules/312-elite-sixsects-pangyuanqiao.js', type: 'boolean', default: false, summary: '被胖远桥嘲讽，本回合只能打他' },
    _immuneExecute: { owner: 'common', reset: 'battle', writer: 'modules/319-elite-mingjiao-hanlisa.js', type: 'boolean', default: false, summary: '免疫斩杀标记' },
    _bagWarned: { owner: 'role', reset: 'round', writer: 'modules/325-elite-mingjiao-shuobude.js', type: 'boolean', default: false, summary: '布袋本回合已提示过袋中有人' },
    _xianJiFreePending: { owner: 'role', reset: 'round', writer: 'modules/327-elite-mingjiao-yangxiao.js', type: 'boolean', default: false, summary: '杨逍先机免行动力待消费' },
    _yinCounterPending: { owner: 'role', reset: 'transient', writer: 'modules/328-elite-mingjiao-yintianzheng.js', type: 'object', default: null, summary: '殷天正反击暂存到 AFTER_ATTACK' },
    _duanChuiCountering: { owner: 'role', reset: 'transient', writer: 'modules/337-elite-mingjiao-zhuangzheng.js', type: 'boolean', default: false, summary: '断锤反击出手期间重入锁' },
    _antiPoisonPulse: { owner: 'role', reset: 'transient', writer: 'modules/340-common-mech-disciples.js', type: 'number', default: 0, summary: '防化弟子 1 秒奶量视觉时间戳' },
    _wuChiDisabled: { owner: 'role', reset: 'round', writer: 'modules/341-common-mech-kongzhi.js', type: 'boolean', default: false, summary: '空智武痴本回合失效' },
    _hlsAimChosen: { owner: 'role', reset: 'transient', writer: 'player/512-battle-flow.js', type: 'boolean', default: false, summary: '寒离飒瞄准窗口已选' },
    _hlsAim: { owner: 'role', reset: 'transient', writer: 'player/512-battle-flow.js', type: 'number', default: 0, summary: '寒离飒瞄准数值' },
    _permanentBuffs: { owner: 'common', reset: 'battle', writer: 'core/218-state-keys.js', type: 'array', default: [], summary: '永久海克斯列表（setStatePermanentBuffs）' },
    _fortifyStacks: { owner: 'common', reset: 'battle', writer: 'core/230-battle-role-hooks.js', type: 'number', default: 0, summary: '严阵以待累计层数' },
    _killCredit: { owner: 'engine', reset: 'transient', writer: 'core/237-battle-state-ops.js', type: 'boolean', default: true, summary: '本次致命伤害是否计入击杀' },
    _tokenDropped: { owner: 'engine', reset: 'battle', writer: 'core/249-attack-apply-result.js', type: 'boolean', default: false, summary: '本局已掉令牌' },
    _chestDropped: { owner: 'engine', reset: 'battle', writer: 'core/249-attack-apply-result.js', type: 'boolean', default: false, summary: '本局已掉宝箱' },
    _kuLianActive: { owner: 'role', reset: 'transient', writer: 'modules/374-songqingshu-handlers.js', type: 'boolean', default: false, summary: '苦练出手攻击标记' },
    _qiShangDmg: { owner: 'role', reset: 'transient', writer: 'modules/315-elite-sixsects-tangwenliang.js', type: 'number', default: 0, summary: '七伤本击自损展示量' },
    _qiShangNote: { owner: 'role', reset: 'transient', writer: 'modules/315-elite-sixsects-tangwenliang.js', type: 'string', default: null, summary: '七伤本击报幕文本' },
    _qiShangBanner: { owner: 'role', reset: 'transient', writer: 'modules/315-elite-sixsects-tangwenliang.js', type: 'string', default: null, summary: '七伤满 7 横幅文本' },
    _reflectJinMaiTicked: { owner: 'role', reset: 'round', writer: 'modules/349-generic-mechanics.js', type: 'boolean', default: false, summary: '反伤抑疗本回合已递减防重' },
    _hlsAimHoldMs: { owner: 'role', reset: 'transient', writer: 'player/512-battle-flow.js', type: 'number', default: 0, summary: '寒离飒蓄力时长预留字段' },
    _hlsCharging: { owner: 'role', reset: 'battle', writer: 'modules/319-elite-mingjiao-hanlisa.js', type: 'number', default: 0, summary: '寒离飒蓄力相位 0~3' },
    _fortifyThisRound: { owner: 'common', reset: 'round', writer: 'core/230-battle-role-hooks.js', type: 'number', default: 0, summary: '严阵以待本回合临时层数' },
    _fortifyIncrement: { owner: 'common', reset: 'battle', writer: 'core/216-skill-mechanisms.js', type: 'number', default: 0, summary: '严阵以待每层增量' },
    _fortifyCap: { owner: 'common', reset: 'battle', writer: 'core/216-skill-mechanisms.js', type: 'number', default: 0, summary: '严阵以待层数上限' },
    _stunned: { owner: 'engine', reset: 'round', writer: 'core/218-state-keys.js', type: 'boolean', default: false, summary: '受控中（走 core/218 语义函数）' },
    _spiderTriggeredHit: { owner: 'role', reset: 'battle', writer: 'modules/323-elite-mingjiao-xiaozhao-brother.js', type: 'boolean', default: false, summary: '小昭·妹飞天命中触发标记' },
    _bagged: { owner: 'common', reset: 'battle', writer: 'modules/325-elite-mingjiao-shuobude.js', type: 'boolean', default: false, summary: '布袋装袋中（前排/遮挡忽略）' },
    _isYeHuoProcessing: { owner: 'role', reset: 'transient', writer: 'modules/344-common-mech-poison-monk.js', type: 'boolean', default: false, summary: '空闻业火处理兼容键（已不作重入闸）' },
    _sanDuHotBlood: { owner: 'role', reset: 'battle', writer: 'modules/342-elite-sixsects-san-du.js', type: 'boolean', default: false, summary: '三渡阵位热血奋战旗' },
    _xingFenActive: { owner: 'role', reset: 'transient', writer: 'modules/374-songqingshu-handlers.js', type: 'boolean', default: false, summary: '宋青书性奋激活中' },
    _originalPos: { owner: 'engine', reset: 'create', writer: 'core/218-state-keys.js', type: 'number', default: -1, summary: '创建期原始站位（setStateOriginalPos）' },
    _isLinkAttack: { owner: 'engine', reset: 'transient', writer: 'core/218-state-keys.js', type: 'boolean', default: false, summary: '本次为联动/被动攻击（setStateLinkAttack）' },
    _butterflyHost: { owner: 'role', reset: 'battle', writer: 'core/218-state-keys.js', type: 'string', default: null, summary: '小昭·姊附身宿主 uid（setStateButterflyHost）' }
});

export function getStateFieldEntry(key) {
    if (!key) return null;
    const k = key.startsWith('_') ? key : '_' + key;
    return STATE_FIELD_REGISTRY[k] || null;
}

export function listStateFieldKeys() {
    return Object.keys(STATE_FIELD_REGISTRY);
}

/** 检查给定字段列表的登记覆盖：只报缺口，不抛错 */
export function checkStateFieldRegistry(keys) {
    const list = (Array.isArray(keys) ? keys : []).map(k => k.startsWith('_') ? k : '_' + k);
    const missing = list.filter(k => !STATE_FIELD_REGISTRY[k]);
    const extra = Object.keys(STATE_FIELD_REGISTRY).filter(k => !list.includes(k));
    return { total: list.length, registered: list.length - missing.length, missing, extra };
}
