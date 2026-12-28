export const VER = 'tests/9002health-monitor.js V6.15.9';
import { filterRulesByTags, parseRecipeTags, collectForceFlags } from './9005rule-recipes.js';
import { collectFacts } from './_lib/fact-collect.mjs';
const RULE_MODULES = [
    { local: 'rule70', from: './health-rules/9177-claw-heal-spam.js', export: 'rule70' },
    { local: 'rule71', from: './health-rules/9178-aftermiss.js', export: 'rule71' },
    { local: 'rule72', from: './health-rules/9006-fortify-timing.js', export: 'rule72' },
    { local: 'rule73', from: './health-rules/9007-xuanming-link.js', export: 'rule73' },
    { local: 'rule74', from: './health-rules/9008-butterfly-stack.js', export: 'rule74' },
    { local: 'rule75', from: './health-rules/9009-butterfly-return.js', export: 'rule75' },
    { local: 'rule76', from: './health-rules/9010-spider-fly-count.js', export: 'rule76' },
    { local: 'rule77', from: './health-rules/9011-fortify-overflow.js', export: 'rule77' },
    { local: 'rule78', from: './health-rules/9012-separator-duplicate.js', export: 'rule78' },
    { local: 'rule79', from: './health-rules/9013-claw-damage.js', export: 'rule79' },
    { local: 'rule80', from: './health-rules/9014-death-effect.js', export: 'rule80' },
    { local: 'rule81', from: './health-rules/9015-zhang-switch.js', export: 'rule81' },
    { local: 'rule82', from: './health-rules/9016-break-def-pos.js', export: 'rule82' },
    { local: 'rule83', from: './health-rules/9017-meteor-atk.js', export: 'rule83' },
    { local: 'rule84', from: './health-rules/9018-kulian-prompt.js', export: 'rule84' },
    { local: 'rule85', from: './health-rules/9019-wind-push.js', export: 'rule85' },
    { local: 'rule86', from: './health-rules/9020-spider-butterfly-target.js', export: 'rule86' },
    { local: 'rule87', from: './health-rules/9179-wei-dodge-cloud.js', export: 'rule87' },
    { local: 'rule88', from: './health-rules/9022-zhangsanfeng-fortify-round.js', export: 'rule88' },
    { local: 'rule89', from: './health-rules/9023-zhangsanfeng-endless-roundstart.js', export: 'rule89' },
    { local: 'rule90', from: './health-rules/9024-jiuyang-heal-pct.js', export: 'rule90' },
    { local: 'rule91', from: './health-rules/9025-xinhun-kuaile.js', export: 'rule91' },
    { local: 'rule92', from: './health-rules/9026-fly-miss-aura.js', export: 'rule92' },
    { local: 'rule93', from: './health-rules/9027-double-strike.js', export: 'rule93' },
    { local: 'rule94', from: './health-rules/9028-horse-destroy.js', export: 'rule94' },
    { local: 'rule95', from: './health-rules/9029-carry-bonus.js', export: 'rule95' },
    { local: 'rule96', from: './health-rules/9030-holy-flame-cols-rows.js', export: 'rule96' },
    { local: 'rule97', from: './health-rules/9031-hot-blood-leech.js', export: 'rule97' },
    { local: 'rule98', from: './health-rules/9032-bloodthirst-leech.js', export: 'rule98' },
    { local: 'rule99', from: './health-rules/9033-xingfen-extra-attack.js', export: 'rule99' },
    { local: 'rule100', from: './health-rules/9034-meteor-growth-render.js', export: 'rule100' },
    { local: 'rule101', from: './health-rules/9035-endless-breath-gain.js', export: 'rule101' },
    { local: 'rule102', from: './health-rules/9036-meteor-growth-dup.js', export: 'rule102' },
    { local: 'rule103', from: './health-rules/9037-desc-truth-drift.js', export: 'rule156' }, // 156 实际导出名是 rule156（按文件号），别名对齐
    { local: 'rule104', from: './health-rules/9038-mechanic-install-reconcile.js', export: 'rule104' },
    { local: 'rule114', from: './health-rules/9048-taunts-integrity.js', export: 'rule170' }, // 170 实际导出名是 rule170（按文件号），别名对齐（同 156 先例）
    { local: 'rule171', from: './health-rules/9049-tangwenliang-dash.js', export: 'rule171' }, // 第 114 轮新建：唐文亮冲刺落地验证（export 名按文件号 rule171）
    { local: 'rule172', from: './health-rules/9050-kongjian-jingang.js', export: 'rule172' }, // 第 120 轮新建：空见金刚不坏次数与升级验证（新角色零覆盖盲区）
    { local: 'rule115', from: './health-rules/9057-hex-enhance-contract.js', export: 'rule179' }, // 海克斯锦衣卫：002 姊/妹强化配置完整性（别名对齐旧编号段）
    { local: 'rule190', from: './health-rules/9067-zhou-dian-crazy-chain.js', export: 'rule190' },
    { local: 'rule191', from: './health-rules/9068-tangwenliang-qishang.js', export: 'rule191' },
    { local: 'rule192', from: './health-rules/9069-pengyingyu-doubleface.js', export: 'rule192' },
    { local: 'rule193', from: './health-rules/9070-hebiweng-hornstrike.js', export: 'rule193' },
    { local: 'rule194', from: './health-rules/9071-chengkun-phantom.js', export: 'rule194' },
    { local: 'rule195', from: './health-rules/9072-shuobude-bag.js', export: 'rule195' },
    { local: 'rule196', from: './health-rules/9073-tangwenliang-huichun.js', export: 'rule196' },
    { local: 'rule197', from: './health-rules/9074-tangwenliang-tonggui.js', export: 'rule197' },
    { local: 'rule198', from: './health-rules/9075-zhangwuji-qiankun.js', export: 'rule198' },
    { local: 'rule202', from: './health-rules/9144-xuanming-poison-dot.js', export: 'rule202' },
    { local: 'rule203', from: './health-rules/9145-xiexun-lion-grow.js', export: 'rule203' },
    { local: 'rule204', from: './health-rules/9146-xiexun-lion-inspire.js', export: 'rule204' },
    { local: 'rule205', from: './health-rules/9147-zhuangzheng-duanchui.js', export: 'rule205' },
    { local: 'rule173', from: './health-rules/9051-hp-death-revive.js', export: 'rule173' }, // 血量/判死/复活：圣火不熄复活闭环 + 回血账目自洽
    { local: 'rule185', from: './health-rules/9063-log-group-consistency.js', export: 'rule185' },
    { local: 'rule186', from: './health-rules/9064-display-single-exit.js', export: 'rule186' },
    { local: 'rule187', from: './health-rules/9065-damage-float-same-source.js', export: 'rule187' },
    { local: 'rule199', from: './health-rules/9076-hp-chain-same-source.js', export: 'rule199' },
    { local: 'rule200', from: './health-rules/9077-group-entry-order.js', export: 'rule200' },
    { local: 'rule230', from: './health-rules/9081-cross-group-hp-trajectory.js', export: 'rule230' },
    { local: 'rule181', from: './health-rules/9059-round-sequence.js', export: 'rule181' }, // 回合开始/结束分隔符连续性与配对
    { local: 'rule182', from: './health-rules/9060-target-validity.js', export: 'rule182' }, // 鞭尸 / 自伤 / 误伤同阵营
    { local: 'rule183', from: './health-rules/9061-action-order.js', export: 'rule183' }, // 阵亡者出手 / 重复行动权
    { local: 'deathRights184', from: './health-rules/9062-death-revive-rights.js', export: 'rule184' },
    { local: 'multiAttack188', from: './health-rules/9066-multi-attack-count.js', export: 'rule188' },
    { local: 'rule105', from: './health-rules/9039-fact-anchor-align.js', export: 'rule105' }, // 第 143 轮：吸收夜间 139 重写版（fx 结构判据），取代第 142 轮的退役
    { local: 'rule106', from: './health-rules/9040-wei-bloodsiphon.js', export: 'rule106' },
    { local: 'rule107', from: './health-rules/9041-spider-transform-mastery.js', export: 'rule107' },
    { local: 'rule108', from: './health-rules/9042-lion-grow.js', export: 'rule108' },
    { local: 'rule109', from: './health-rules/9043-stat-change.js', export: 'rule109' },
    { local: 'rule110', from: './health-rules/9044-righteous-face.js', export: 'rule110' },
    { local: 'rule111', from: './health-rules/9045-leech-maxhp.js', export: 'rule111' },
    { local: 'rule112', from: './health-rules/9046-miejue-redesign.js', export: 'rule112' },
    { local: 'rule113', from: './health-rules/9047-mind-control-swap.js', export: 'rule113' },
    { local: 'rule174', from: './health-rules/9052-ally-roster.js', export: 'rule174' },
    { local: 'rule175', from: './health-rules/9053-ally-anchor-pos.js', export: 'rule176' },
    { local: 'rule178', from: './health-rules/9054-enemy-stage-roster.js', export: 'rule177' },
    { local: 'rule184', from: './health-rules/9055-enemy-mix-integrity.js', export: 'rule179' },
    { local: 'rule188', from: './health-rules/9056-stage3-variant.js', export: 'rule181' },
    { local: 'rule180', from: './health-rules/9058-damage-precision.js', export: 'rule180' },
    { local: 'allyRoster175', from: './health-rules/9052-ally-roster.js', export: 'rule175' },
    { local: 'enemyStage178', from: './health-rules/9054-enemy-stage-roster.js', export: 'rule178' },
    { local: 'enemyMix180', from: './health-rules/9055-enemy-mix-integrity.js', export: 'rule180' },
    { local: 'damagePrecision181', from: './health-rules/9058-damage-precision.js', export: 'rule181' },
    { local: 'damagePrecision182', from: './health-rules/9058-damage-precision.js', export: 'rule182' },
    { local: 'damagePrecision183', from: './health-rules/9058-damage-precision.js', export: 'rule183' },
    { local: 'damagePrecision184', from: './health-rules/9058-damage-precision.js', export: 'rule184' },
    { local: 'damagePrecision185', from: './health-rules/9058-damage-precision.js', export: 'rule185' },
    { local: 'damagePrecision186', from: './health-rules/9058-damage-precision.js', export: 'rule186' },
    { local: 'damagePrecision187', from: './health-rules/9058-damage-precision.js', export: 'rule187' },
    { local: 'damagePrecision188', from: './health-rules/9058-damage-precision.js', export: 'rule188' },
    { local: 'damagePrecision189', from: './health-rules/9058-damage-precision.js', export: 'rule189' },
    { local: 'rule227', from: './health-rules/9078-buff-lifecycle.js', export: 'rule227' },
    { local: 'rule228', from: './health-rules/9079-buff-effect-decl.js', export: 'rule228' },
    { local: 'rule229', from: './health-rules/9080-buff-permanent.js', export: 'rule229' },
    { local: 'rule243', from: './health-rules/9094-move-payload-validity.js', export: 'rule243' },
    { local: 'rule244', from: './health-rules/9095-push-payload-selfconsistent.js', export: 'rule244' },
    { local: 'rule245', from: './health-rules/9096-javelin-range-select.js', export: 'rule245' },
    { local: 'rule246', from: './health-rules/9097-empty-target-explicit.js', export: 'rule246' },
    { local: 'rule247', from: './health-rules/9098-target-selectable-state.js', export: 'rule247' },
    { local: 'rule248', from: './health-rules/9099-landing-snapshot-consistency.js', export: 'rule248' },
    { local: 'rule249', from: './health-rules/9100-position-bounds-unique.js', export: 'rule249' },
    { local: 'rule250', from: './health-rules/9101-swap-permutation-closure.js', export: 'rule250' },
    { local: 'rule251', from: './health-rules/9102-post-swap-followup.js', export: 'rule251' },
    { local: 'rule252', from: './health-rules/9103-phantom-fact-completeness.js', export: 'rule252' },
    { local: 'rule231', from: './health-rules/9082-revive-chain.js', export: 'rule231' },
    { local: 'rule232', from: './health-rules/9083-revive-action-quota.js', export: 'rule232' },
    { local: 'rule233', from: './health-rules/9084-battle-end-state.js', export: 'rule233' },
    { local: 'rule234', from: './health-rules/9085-round-settlement-order.js', export: 'rule234' },
    { local: 'rule235', from: './health-rules/9086-final-unit-consistency.js', export: 'rule235' },
    { local: 'rule236', from: './health-rules/9087-round-boundary.js', export: 'rule236' },
    { local: 'rule283', from: './health-rules/9130-post-death-action.js', export: 'rule283' },
    { local: 'rule284', from: './health-rules/9131-battle-end-race.js', export: 'rule284' },
    { local: 'rule285', from: './health-rules/9132-settlement-order.js', export: 'rule285' },
    { local: 'rule237', from: './health-rules/9088-mod-entry-shape.js', export: 'rule237' },
    { local: 'rule238', from: './health-rules/9089-decl-vs-ledger.js', export: 'rule238' },
    { local: 'rule239', from: './health-rules/9090-qiankun-decl-vs-ledger.js', export: 'rule239' },
    { local: 'rule240', from: './health-rules/9091-qiankun-accumulation.js', export: 'rule240' },
    { local: 'rule241', from: './health-rules/9092-round-entry-duplicate.js', export: 'rule241' },
    { local: 'rule242', from: './health-rules/9093-stat-closure.js', export: 'rule242' },
    { local: 'rule267', from: './health-rules/9118-growth-decl-vs-ledger.js', export: 'rule267' },
    { local: 'rule268', from: './health-rules/9119-growth-curve-quantity.js', export: 'rule268' },
    { local: 'rule269', from: './health-rules/9120-panel-stored-vs-ledger.js', export: 'rule269' },
    { local: 'rule270', from: './health-rules/9121-ttl-expiry-closure.js', export: 'rule270' },
    { local: 'rule259', from: './health-rules/9110-summon-uid-trace.js', export: 'rule259' },
    { local: 'rule260', from: './health-rules/9111-summon-death-closure.js', export: 'rule260' },
    { local: 'rule261', from: './health-rules/9112-horse-slot-lifecycle.js', export: 'rule261' },
    { local: 'rule262', from: './health-rules/9113-butterfly-window-pairing.js', export: 'rule262' },
    { local: 'rule263', from: './health-rules/9114-butterfly-window-no-action.js', export: 'rule263' },
    { local: 'rule264', from: './health-rules/9115-lion-grow-timing.js', export: 'rule264' },
    { local: 'rule255', from: './health-rules/9106-rewind-silent-switch.js', export: 'rule255' },
    { local: 'rule256', from: './health-rules/9107-rewind-account-isolation.js', export: 'rule256' },
    { local: 'rule257', from: './health-rules/9108-rewind-play-from-current.js', export: 'rule257' },
    { local: 'rule258', from: './health-rules/9109-rewind-state-cleanup.js', export: 'rule258' },
    { local: 'rule265', from: './health-rules/9116-rewind-settle-same-authority.js', export: 'rule265' },
    { local: 'rule266', from: './health-rules/9117-heal-amount-same-source.js', export: 'rule266' },
    { local: 'rule253', from: './health-rules/9104-rewind-write-surface.js', export: 'rule253' },
    { local: 'rule254', from: './health-rules/9105-rewind-write-dynamic.js', export: 'rule254' },
    { local: 'rule273', from: './health-rules/9124-rewind-progress-boundary.js', export: 'rule273' },
    { local: 'rule274', from: './health-rules/9125-rewind-speed-boundary.js', export: 'rule274' },
    { local: 'rule271', from: './health-rules/9122-absorb-summary-same-source.js', export: 'rule271' },
    { local: 'rule272', from: './health-rules/9123-hidden-renderer-outlets.js', export: 'rule272' },
    { local: 'rule286', from: './health-rules/9133-stage-variant-truth.js', export: 'rule286' },
    { local: 'rule287', from: './health-rules/9134-stage-name-source.js', export: 'rule287' },
    { local: 'rule288', from: './health-rules/9135-enemy-elite-pos.js', export: 'rule288' },
    { local: 'rule299', from: './health-rules/9135-enemy-elite-pos.js', export: 'rule299' },
    { local: 'rule289', from: './health-rules/9136-control-target-trace.js', export: 'rule289' },
    { local: 'rule290', from: './health-rules/9137-control-attacker-identity.js', export: 'rule290' },
    { local: 'rule291', from: './health-rules/9138-control-trace-on-edge.js', export: 'rule291' },
    { local: 'rule292', from: './health-rules/9139-control-stacking-crazy.js', export: 'rule292' },
    { local: 'rule293', from: './health-rules/9140-control-cleanup-on-release.js', export: 'rule293' },
    { local: 'rule301', from: './health-rules/9148-disciple-rebound-account.js', export: 'rule301' },
    { local: 'rule302', from: './health-rules/9149-control-window-consistency.js', export: 'rule302' },
    { local: 'rule307', from: './health-rules/9154-hetaichong-liangyi-pair.js', export: 'rule307' },
    { local: 'rule308', from: './health-rules/9155-hetaichong-mark-lifecycle.js', export: 'rule308' },
    { local: 'rule309', from: './health-rules/9156-hetaichong-red-swap-account.js', export: 'rule309' },
    { local: 'rule303', from: './health-rules/9150-damage-printed-vs-hp.js', export: 'rule303' },
    { local: 'rule304', from: './health-rules/9151-break-def-order-and-zero.js', export: 'rule304' },
    { local: 'rule305', from: './health-rules/9152-true-splash-display-source.js', export: 'rule305' },
    { local: 'rule306', from: './health-rules/9153-damage-rounding-granularity.js', export: 'rule306' },
    { local: 'rule277', from: './health-rules/9126-d9-holy-fire-enhance.js', export: 'rule277' },
    { local: 'rule278', from: './health-rules/9127-d9-fortify-enhance.js', export: 'rule278' },
    { local: 'rule279', from: './health-rules/9128-d9-mind-control-enhance.js', export: 'rule279' },
    { local: 'rule280', from: './health-rules/9129-d9-horse-formation-enhance.js', export: 'rule280' },
    { local: 'rule294', from: './health-rules/9141-double-face-retarget.js', export: 'rule294' },
    { local: 'rule319', from: './health-rules/9162-d10-mod-mul-truth.js', export: 'rule319' },
    { local: 'rule320', from: './health-rules/9163-d10-decl-ledger-mul.js', export: 'rule320' },
    { local: 'rule321', from: './health-rules/9164-d10-mod-lifecycle.js', export: 'rule321' },
    { local: 'rule322', from: './health-rules/9165-d10-brother-laststand-ledger.js', export: 'rule322' },
    { local: 'rule323', from: './health-rules/9166-d10-flyer-kill-growth.js', export: 'rule323' },
    { local: 'rule325', from: './health-rules/9167-d6-butterfly-host-cleanup.js', export: 'rule325' },
    { local: 'rule326', from: './health-rules/9168-d6-butterfly-window-payload.js', export: 'rule326' },
    { local: 'rule327', from: './health-rules/9169-d6-summon-authorship.js', export: 'rule327' },
    { local: 'rule328', from: './health-rules/9170-d6-summon-death-exit.js', export: 'rule328' },
    { local: 'rule329', from: './health-rules/9171-d6-roster-stats-purity.js', export: 'rule329' },
    { local: 'rule333', from: './health-rules/9175-wipe-must-end.js', export: 'rule333' },
    { local: 'rule334', from: './health-rules/9176-death-has-show.js', export: 'rule334' },
    { local: 'rule335', from: './health-rules/9180-drop-ledger-consistency.js', export: 'rule335' },
    { local: 'rule336', from: './health-rules/9181-summon-action-rights.js', export: 'rule336' },
    { local: 'rule337', from: './health-rules/9182-hex-active-damage-heal.js', export: 'rule337' },
    { local: 'rule338', from: './health-rules/9183-same-round-duplicate-pass.js', export: 'rule338' },
    { local: 'rule339', from: './health-rules/9184-heal-settlement-hp-consistency.js', export: 'rule339' },
    { local: 'rule340', from: './health-rules/9185-hp-loss-settlement-consistency.js', export: 'rule340' },
    { local: 'rule311', from: './health-rules/9157-mind-swap-bag-exclusion.js', export: 'rule311' },
    { local: 'rule295', from: './health-rules/9142-selfcheck-red-path.js', export: 'rule295' },
    { local: 'rule296', from: './health-rules/9143-selfcheck-reverse-sample.js', export: 'rule296' },
    { local: 'rule315', from: './health-rules/9158-rewind-gate-park-runtime.js', export: 'rule315' },
    { local: 'rule316', from: './health-rules/9159-rewind-snapshot-restore-runtime.js', export: 'rule316' },
    { local: 'rule317', from: './health-rules/9160-rewind-cue-interrupt-runtime.js', export: 'rule317' },
    { local: 'rule318', from: './health-rules/9161-rewind-fastforward-cancel-runtime.js', export: 'rule318' },
];
const RULE_BINDINGS = Object.create(null);
export const MISSING_RULE_MODULES = [];
const _loadedSettled = { done: false, results: null };
_loadedSettled.results = await Promise.allSettled(RULE_MODULES.map(m => import(m.from)));
_loadedSettled.done = true;
_loadedSettled.results.forEach((r, i) => {
    const m = RULE_MODULES[i];
    if (r.status === 'rejected') {
        MISSING_RULE_MODULES.push({ local: m.local, from: m.from, why: String((r.reason && r.reason.message) || r.reason) });
        return;
    }
    const fn = r.value ? r.value[m.export] : undefined;
    if (!fn || typeof fn !== 'object' || typeof fn.test !== 'function') {
        MISSING_RULE_MODULES.push({ local: m.local, from: m.from, why: '模块已加载但 ' + m.export + ' 不是 {test(){}} 规则对象（导出名改了/被删/形状变了）' });
        return;
    }
    RULE_BINDINGS[m.local] = fn;
});
const B = (name) => {
    const fn = RULE_BINDINGS[name];
    if (!fn && !MISSING_RULE_MODULES.some(x => x.local === name)) {
        MISSING_RULE_MODULES.push({ local: name, from: '(执行数组)', why: 'RULE_MODULES 表缺登记' });
        console.warn('[121] 执行数组名缺登记:', name);
    }
    return fn || null;
};
import {
    getCellByUid, checkUnitHpValidity,
    checkHpBarSync, checkHpBarColor, checkFxOrphans,
    checkDeathFxRetention, checkVictoryDanmaku,
    checkMeleeFxState, checkBuffIcons, locateLogEntry,
    checkBottomButtonStates, checkModeButtonStates, checkSpeedButtonStates,
    checkBattleReportOverlay, checkFxDomAccumulation
} from './9003health-utils.js';
let monitorActive = false, gameLoaded = false, scanTimer = null, isPaused = false;
let detectedIssues = [], issueKeys = new Set(), lastSampledStage = 0;
let lastRuleGen = -1, lastRuleStage = -1;
let battleEnded = false, battleStartTime = 0, battleGen = 0;
const RECIPE_TAGS = parseRecipeTags(window.location.search);
const RECIPE_FORCE = collectForceFlags(RECIPE_TAGS);
let recipeNote = RECIPE_TAGS && RECIPE_TAGS.size > 0 ? ('配方规则 ' + RECIPE_TAGS.size + ' 个场景' + (Object.keys(RECIPE_FORCE).length ? '（强制' + Object.keys(RECIPE_FORCE).map(k => k.replace('force', '')) + '）' : '')) : '';
let rulePassCount = 0, ruleSkipCount = 0;
let ruleSkipNames = new Set();
let rulePassNames = new Set();
let ruleFailNames = new Set();
let lastRuleNames = [];
const factContractWarns = new Map(); // key: "type|field" -> count
const _origConsoleError = console.error.bind(console);
console.error = function (...args) {
    _origConsoleError(...args);
    try {
        const first = args[0];
        if (typeof first === 'string' && first.startsWith('[fact契约] ')) {
            const m = first.match(/^\[fact契约\]\s+(\S+)\s+缺字段:\s+(\S+)/);
            const key = m ? (m[1] + '|' + m[2]) : first.slice(0, 80);
            factContractWarns.set(key, (factContractWarns.get(key) || 0) + 1);
        }
    } catch (e) {}
};
let gameFrame, gameArea, reportArea, statusLine;
const UI_CONFIRM_TIMES = 3;
let pendingIssueCounts = {};
let autoMode = false, autoBudgetMs = 600000, autoStageTarget = 8, autoSpeedVal = 50;
let autoStartStage = 2;
let hexModeResolved = 'dual'; // 双海克斯体检默认开启（2026-11-04 起）；?hexMode=single 退回单海克斯
let autoStartedAt = 0, autoTargetReached = false, autoDone = false, maxStageSeen = 0, autoTargetDoneAt = 0;
try {
    const _p = new URLSearchParams(window.location.search);
    autoMode = _p.get('auto') === '1' || _p.get('auto') === 'true';
    if (autoMode) {
        autoBudgetMs = (parseInt(_p.get('budget'), 10) || 600) * 1000;
        autoStageTarget = parseInt(_p.get('stages'), 10) || 8;
        autoSpeedVal = parseInt(_p.get('speed'), 10) || 50; // 游戏 speed 值（ui/77 V1.1.1 全局×2）：50=8x, 150=4x, 300=原速(2x), 400=取消档
    }
    autoStartStage = Math.min(8, Math.max(1, parseInt(_p.get('start'), 10) || 2));
    const _hm = (_p.get('hexMode') || '').toLowerCase();
    if (_hm === 'single' || _hm === 's') hexModeResolved = 'single';
} catch (e) {}
let runStartedAt = 0;
let stagesRun = new Set();
function getWin() { try { return gameFrame.contentWindow; } catch (e) { return null; } }
function getDoc() { try { return gameFrame.contentDocument || getWin().document; } catch (e) { return null; } }
function getCtx() {
    const w = getWin();
    if (!w) return null;
    if (typeof w._getPlayerContext === 'function') {
        try { const c = w._getPlayerContext(); if (c) return c; } catch (e) {}
    }
    try {
        if (w.GlobalStore && typeof w.GlobalStore.get === 'function') {
            const c = w.GlobalStore.get('playerContext');
            if (c) return c;
        }
    } catch (e) {}
    return null;
}
function detectStage(doc) {
    if (!doc) return 0;
    const l = doc.getElementById('labelEnemy');
    if (!l) return 0;
    const m = (l.textContent || '').match(/第(\d+)关/);
    return m ? parseInt(m[1]) : 0;
}
export async function initMonitor() {
    if (!_loadedSettled.done) throw new Error('121 规则装载未完成就调用了 initMonitor：请把 initMonitor() 改成 await initMonitor()');
    gameArea = document.getElementById('gameArea');
    reportArea = document.getElementById('reportArea');
    gameFrame = document.getElementById('gameFrame');
    const btnStartMonitor = document.getElementById('btnStartMonitor');
    const btnStopMonitor = document.getElementById('btnStopMonitor');
    const btnViewReport = document.getElementById('btnViewReport');
    const btnClearReport = document.getElementById('btnClearReport');
    const freqButtons = document.querySelectorAll('#freqGroup button[data-freq]');
    const manualOverlay = document.getElementById('healthManualOverlay');
    const manualText = document.getElementById('healthManualText');
    const manualOk = document.getElementById('healthManualOk');
    const manualCancel = document.getElementById('healthManualCancel');
    const confirmOverlay = document.getElementById('healthConfirmOverlay');
    const confirmText = document.getElementById('healthConfirmText');
    const confirmOk = document.getElementById('healthConfirmOk');
    const confirmCancel = document.getElementById('healthConfirmCancel');
    const backBtn = document.getElementById('btnBackToGame');
    const modeOverlay = document.getElementById('healthModeOverlay');
    const btnModeLive = document.getElementById('btnModeLive');
    const btnModeCancel = document.getElementById('btnModeCancel');
    statusLine = document.getElementById('statusLine');
    if (MISSING_RULE_MODULES.length > 0) {
        try { window.__healthMissing = MISSING_RULE_MODULES; } catch (e) {}
        const names = MISSING_RULE_MODULES.map(x => x.from.replace('./health-rules/', '')).join('、');
        statusLine.textContent = '⚠ 规则装载缺口 ' + MISSING_RULE_MODULES.length + ' 条：' + names;
        statusLine.style.color = '#ff9800';
        console.warn('[121] 规则装载缺口 ' + MISSING_RULE_MODULES.length + ' 条: ' + JSON.stringify(MISSING_RULE_MODULES.slice(0, 3)));
    }
    let scanInterval = 200;
    const startScanTimer = () => { if (scanTimer) clearInterval(scanTimer); scanTimer = setInterval(periodicScan, scanInterval); };
    const stopScanTimer = () => { if (scanTimer) { clearInterval(scanTimer); scanTimer = null; } };
    function hideModeOverlay() { if (modeOverlay) modeOverlay.style.display = 'none'; }
    if (btnModeLive) btnModeLive.addEventListener('click', () => {
        hideModeOverlay();
        if (monitorActive) {
            gameArea.classList.add('active'); reportArea.classList.remove('active');
        } else {
            btnStartMonitor.click();
        }
    });
    if (btnModeCancel) btnModeCancel.addEventListener('click', () => {
        hideModeOverlay();
        if (!monitorActive && !gameLoaded) {
            reportArea.classList.add('active'); gameArea.classList.remove('active');
            backBtn.style.display = 'inline-block';
            statusLine.textContent = '未选择体检模式（可点「🏥 体检入口」重新选择）';
        }
    });
    function showManualInput() {
        manualOverlay.style.display = 'flex';
        manualText.value = '';
        manualText.focus();
    }
    function hideManualInput() {
        manualOverlay.style.display = 'none';
        freqButtons.forEach(b => b.classList.remove('active'));
        const currentActive = document.querySelector(`#freqGroup button[data-freq="${scanInterval}"]`);
        if (currentActive) currentActive.classList.add('active');
        else {
            const def = document.querySelector('#freqGroup button[data-freq="200"]');
            if (def) def.classList.add('active');
        }
    }
    manualOk.addEventListener('click', () => {
        const text = (manualText.value || '').trim();
        if (text) {
            const ctx = getCtx();
            const stage = detectStage(getDoc()) || (ctx ? ctx.currentStage : 0) || 0;
            detectedIssues.push({ stage, type: '手动', detail: text, source: '手动', timestamp: new Date().toLocaleTimeString() });
            issueKeys.add('manual_' + Date.now());
            updateReport(); updateStatusLine();
        }
        hideManualInput();
    });
    manualCancel.addEventListener('click', hideManualInput);
    let confirmCallback = null;
    function showConfirm(text, onOk) {
        confirmText.textContent = text;
        confirmOverlay.style.display = 'flex';
        confirmCallback = onOk;
    }
    function hideConfirm() {
        confirmOverlay.style.display = 'none';
        confirmCallback = null;
    }
    confirmOk.addEventListener('click', () => {
        if (confirmCallback) confirmCallback();
        hideConfirm();
    });
    confirmCancel.addEventListener('click', hideConfirm);
    backBtn.addEventListener('click', () => {
        reportArea.classList.remove('active');
        gameArea.classList.add('active');
    });
    freqButtons.forEach(btn => btn.addEventListener('click', () => {
        const val = parseInt(btn.dataset.freq);
        if (val === 0) {
            showManualInput();
            return;
        }
        freqButtons.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        scanInterval = val;
        if (monitorActive) { stopScanTimer(); startScanTimer(); }
        updateStatusLine();
    }));
    btnStartMonitor.addEventListener('click', () => {
        if (monitorActive) return;
        gameFrame.src = '../index.html';
        gameArea.classList.add('active'); reportArea.classList.remove('active');
        btnStartMonitor.disabled = true; btnStartMonitor.textContent = '体检中...';
        btnStopMonitor.disabled = false; btnStopMonitor.textContent = '⏸️ 暂停';
        isPaused = false; monitorActive = true; gameLoaded = false;
        detectedIssues = []; issueKeys.clear(); pendingIssueCounts = {}; lastSampledStage = 0;
        rulePassCount = 0; ruleSkipCount = 0; ruleSkipNames.clear(); rulePassNames.clear(); ruleFailNames.clear(); lastRuleNames = [];
        factContractWarns.clear();  // fact 契约红字计数随体检重启归零
        battleEnded = false; battleStartTime = 0;
        runStartedAt = Date.now(); stagesRun = new Set();  // 重置报告元数据（每次启动体检重新计时/记关）
        updateReport(); statusLine.textContent = '正在加载游戏...';
        const waitReady = setInterval(() => {
            const doc = getDoc();
            try {
                const iw = getWin();
                if (iw && !iw.__factContractHooked && iw.console && typeof iw.console.error === 'function') {
                    iw.__factContractHooked = true;
                    const orig = iw.console.error.bind(iw.console);
                    iw.console.error = function (...args) {
                        orig(...args);
                        try {
                            const first = args[0];
                            if (typeof first === 'string' && first.startsWith('[fact契约] ')) {
                                const m = first.match(/^\[fact契约\]\s+(\S+)\s+缺字段:\s+(\S+)/);
                                const key = m ? (m[1] + '|' + m[2]) : first.slice(0, 80);
                                factContractWarns.set(key, (factContractWarns.get(key) || 0) + 1);
                            }
                        } catch (e) {}
                    };
                }
            } catch (e2) {}
            const hexDual = (hexModeResolved === 'dual');
            const _startBtn = hexDual
                ? (doc.getElementById('btnGameEnemyHex') || doc.getElementById('coverStartBtn'))
                : doc.getElementById('coverStartBtn');
            if (_startBtn) _startBtn.click();
            const ctx = getCtx();
            if (ctx && ctx.UI && ctx.UI.allyTeam && ctx.UI.allyTeam.length >= 1) {
                clearInterval(waitReady); gameLoaded = true;
                hookRandomRestartWatch(doc);
                const w = getWin();
                const testApi = w && w.__DSH_TEST_API__;
                if (testApi && typeof testApi.selectStage === 'function') testApi.selectStage(autoStartStage);
                try {
                    if (w && w.GlobalStore && RECIPE_FORCE) {
                        for (const k of Object.keys(RECIPE_FORCE)) w.GlobalStore.set(k, RECIPE_FORCE[k]);
                    }
                } catch (e) {}
                try { if (w && w.GlobalStore) w.GlobalStore.set('autoLevel', 'full-auto'); } catch (e) {}
                try { if (w && w.GlobalStore) w.GlobalStore.set('careerLogSuppress', true); } catch (e) {}
                try { if (testApi && typeof testApi.syncAutoModeButton === 'function') testApi.syncAutoModeButton(); } catch (e) {}
                try {
                    if (w && w.GlobalStore) {
                        if (!w.GlobalStore.get('debugMode')) {
                            const dbgBtn = doc.getElementById('debugToggle');
                            if (dbgBtn) dbgBtn.click();
                        }
                        const spBtn = doc.getElementById(autoSpeedVal <= 50 ? 'btnSpeed8x' : 'btnSpeed4x');
                        if (spBtn && !spBtn.classList.contains('active')) {
                            let oldOpen = null;
                            try {
                                if (autoSpeedVal <= 50 && w.GlobalStore.getUIHandler) {
                                    oldOpen = w.GlobalStore.getUIHandler('openPerfPanel');
                                    w.GlobalStore.setUIHandler('openPerfPanel', () => {});
                                }
                            } catch (e) {}
                            try { spBtn.click(); } catch (e) {}
                            try {
                                if (oldOpen) w.GlobalStore.setUIHandler('openPerfPanel', oldOpen);
                            } catch (e) {}
                            const ov = doc.getElementById('perfPanelOverlay');
                            if (ov) {
                                const closeBtn = Array.from(ov.querySelectorAll('button')).find(b => /关闭/.test(b.textContent));
                                if (closeBtn) closeBtn.click();
                                else {
                                    ov.remove();
                                    try {
                                        w.GlobalStore.set('panelPaused', false);
                                        const fnResume = w.GlobalStore.getUIHandler && w.GlobalStore.getUIHandler('syncPauseState');
                                        if (fnResume) fnResume();
                                    } catch (e) {}
                                }
                            }
                            try {
                                const fnHi = w.GlobalStore.getUIHandler && w.GlobalStore.getUIHandler('updateSpeedButtons');
                                if (fnHi) fnHi();
                            } catch (e) {}
                        }
                    }
                } catch (e) {}
                if (autoMode && w) {
                    try {
                        if (w.GlobalStore) {
                            w.GlobalStore.set('speed', autoSpeedVal);
                            w.GlobalStore.set('fastForwardActive', true);
                            const refreshBtn2 = w.GlobalStore.getUIHandler && w.GlobalStore.getUIHandler('updateSpeedButtons');
                            if (refreshBtn2) refreshBtn2();
                        }
                    } catch (e) {}
                    autoStartedAt = Date.now(); autoDone = false; autoTargetReached = false; maxStageSeen = 0; autoTargetDoneAt = 0;
                }
                const tryStart = setInterval(() => {
                    const c = getCtx();
                    const d = getDoc();
                    if (!c || !d) return;
                    if (c.gs === 'IDLE') {
                        clearInterval(tryStart);
                        const btn = d.getElementById('btnMain');
                        if (btn) btn.click();
                    }
                }, 400);
                setTimeout(() => {
                    clearInterval(tryStart);
                    const c = getCtx();
                    const d = getDoc();
                    const btn = d && d.getElementById('btnMain');
                    if (btn && c && c.gs === 'IDLE') btn.click();
                }, 6000);
                startScanTimer();
                updateStatusLine();
            }
        }, 500);
    });
    btnStopMonitor.addEventListener('click', () => {
        if (!monitorActive) return;
        if (isPaused) {
            isPaused = false; btnStopMonitor.textContent = '⏸️ 暂停';
            startScanTimer(); statusLine.textContent = '监控运行中...';
        } else {
            isPaused = true; btnStopMonitor.textContent = '▶️ 继续';
            stopScanTimer(); statusLine.textContent = '监控已暂停';
        }
    });
    btnViewReport.addEventListener('click', () => {
        gameArea.classList.remove('active');
        reportArea.classList.add('active');
        backBtn.style.display = 'inline-block';
        reportArea.scrollTop = 0;
    });
    btnClearReport.addEventListener('click', () => {
        showConfirm('确定清空所有异常记录吗？', () => {
            detectedIssues = []; issueKeys.clear(); ruleSkipNames.clear(); rulePassNames.clear(); ruleFailNames.clear(); lastRuleNames = []; updateReport(); updateStatusLine();
        });
    });
    btnStartMonitor.disabled = false; btnStopMonitor.disabled = true;
    if (autoMode) {
        statusLine.textContent = '自动模式：正在启动体检...';
        btnStartMonitor.click();
    } else {
        statusLine.textContent = '请选择体检模式：实时跟跑 / 快速静态体检 / 快速跑完';
        if (modeOverlay) modeOverlay.style.display = 'flex';
    }
}
function periodicScan() {
    if (!monitorActive || !gameLoaded || isPaused) return;
    const win = getWin();
    const doc = getDoc();
    const ctx = getCtx();
    if (!ctx || !doc) return;
    hookRuntimeErrors(win);   // 2026-10-18 全局运行时错误捕获：iframe 每次重载自动重挂
    const gsLog = win && win.GlobalStore ? win.GlobalStore.get('battleLog') : null;
    if (Array.isArray(gsLog)) ctx._enhancedBattleLog = gsLog;
    for (const msg of checkModeButtonStates(ctx, doc)) recordIssue(ctx, null, '模式按钮', msg, 'UI');
    for (const msg of checkSpeedButtonStates(doc)) recordIssue(ctx, null, '倍速按钮', msg, 'UI');
    if (ctx.autoLevel !== 'full-auto') {
        for (const msg of checkBottomButtonStates(ctx, doc)) recordIssue(ctx, null, '按钮状态', msg, 'UI');
    }
    for (const msg of checkBattleReportOverlay(ctx, doc)) recordIssue(ctx, null, '战报弹窗', msg, 'UI');
    for (const msg of checkFxDomAccumulation(ctx, doc)) recordIssue(ctx, null, '特效池', msg, 'UI');
    if (ctx.gs === 'RUNNING' || ctx.gs === 'PAUSED') {
        if (ctx.currentStage) stagesRun.add(ctx.currentStage);
        if (battleStartTime === 0 || battleEnded) {
            battleStartTime = Date.now(); battleEnded = false;
            battleGen++; lastSampledStage = 0; lastRuleGen = -1;
        }
        runEngineChecks(ctx);
        runUIChecks(ctx, doc);
    }
    const _gsStage = ctx.currentStage || detectStage(doc) || 0;
    const _reopenSameStage = (battleEnded && _gsStage !== lastRuleStage);
    if (ctx.gs === 'GAMEOVER') console.log('[121-go] ended=' + battleEnded + ' stage=' + _gsStage + ' last=' + lastRuleStage + ' start=' + battleStartTime);
    if (ctx.gs === 'GAMEOVER' && (!battleEnded || _reopenSameStage)) {
        if (_reopenSameStage) { battleGen++; battleStartTime = Date.now(); }
        if (battleStartTime === 0) battleStartTime = Date.now();
        battleEnded = true;
        try { runRuleChecks(ctx, doc); }
        catch (e) { recordIssue(ctx, null, '规则执行中断', 'runRuleChecks 抛错：' + (e.message || e), '系统'); }
        const gen = battleGen;
        setTimeout(() => {
            if (!monitorActive || gen !== battleGen) return;
            const ctx2 = getCtx();
            const doc2 = getDoc();
            if (ctx2 && doc2 && ctx2.gs === 'GAMEOVER') runSettleChecks(ctx2, doc2);
        }, 3000);
    }
    if (autoMode && !autoDone) {
        if (ctx.gs === 'RUNNING' && battleStartTime > 0 && Date.now() - battleStartTime > 15000) {
            const sb = doc.getElementById('btnSettle');
            if (sb && !sb.disabled) sb.click();
        }
        try { if (win && win.GlobalStore && !win.GlobalStore.get('fastForwardActive')) win.GlobalStore.set('fastForwardActive', true); } catch (e) {}
        const stage = ctx.currentStage || detectStage(doc) || 0;
        if (stage > 0) stagesRun.add(stage);
        if (stage > maxStageSeen) maxStageSeen = stage;
        if (stage >= autoStageTarget) autoTargetReached = true;
        const overBudget = autoStartedAt > 0 && (Date.now() - autoStartedAt > autoBudgetMs);
        const targetBattleDone = autoTargetReached && stage >= autoStageTarget && ctx.gs === 'GAMEOVER';
        if (targetBattleDone && !autoTargetDoneAt) autoTargetDoneAt = Date.now();
        const settleDone = autoTargetDoneAt > 0 && (Date.now() - autoTargetDoneAt > 3000); // 留3s让最终检查跑完
        const loopDone = autoTargetReached && stage <= autoStartStage; // 兼容旧逻辑：跑完目标关卡后回到起始关 = 一圈完成
        if (overBudget || loopDone || settleDone) {
            finalizeAutoReport(ctx, doc, overBudget ? 'timeout' : (autoTargetDoneAt ? 'target-reached' : 'loop-complete'));
        } else {
            updateAutoProgress(stage);
        }
    }
}
function hookRandomRestartWatch(doc) {
    if (!doc) return;
    const btn = doc.getElementById('btnSettle');
    if (!btn) return;
    if (btn._healthWatched) return; // 幂等：同一按钮只挂一次（标志挂元素上，随 iframe 重载自然失效）
    btn._healthWatched = true;
    btn.addEventListener('click', () => {
        if (!monitorActive || isPaused) return;
        setTimeout(() => {
            if (!monitorActive) return;
            const c = getCtx();
            if (!c || !c.UI) return;
            if (c.gs !== 'GAMEOVER') return;
            const UI = c.UI;
            const freshBattle = UI.currentResult === null && (!UI.round || UI.round === 0) &&
                Array.isArray(UI.allyTeam) && UI.allyTeam.length > 0 && UI.allyTeam.every(u => u && u.alive);
            if (!freshBattle) return;
            const d = getDoc();
            const btnMain = d && d.getElementById('btnMain');
            const t = btnMain ? (btnMain.textContent || '').replace(/\s+/g, '') : '';
            recordIssue(c, null, '随机重开', '随机重开后状态未复位：新局已生成但gs=GAMEOVER' +
                (t.indexOf('下一关') !== -1 ? '，主按钮显示"下一关"（点击将跳关）' : ''), 'UI', true);
        }, 120);
    });
}
let _storeFallbackWarned = false;
function teamsFromStore(ctx) {
    const uiAlly = (ctx && ctx.UI && ctx.UI.allyTeam) || [];
    const uiEnemy = (ctx && ctx.UI && ctx.UI.enemyTeam) || [];
    try {
        const w = getWin();
        const store = (ctx && ctx.store) || (w && w.GlobalStore ? w.GlobalStore.get('battleStore') : null);
        const st = store && typeof store.getState === 'function' ? store.getState() : null;
        const units = st && Array.isArray(st.units) ? st.units : null;
        if (units && units.length) {
            const ally = [], enemy = [];
            for (const u of units) {
                if (!u) continue;
                if (u.camp === 'enemy') enemy.push(u);
                else if (u.camp === 'ally') ally.push(u);
                else if (uiAlly.some(x => x && x.uid === u.uid)) ally.push(u);
                else enemy.push(u);
            }
            if (ally.length || enemy.length) return { ally: ally, enemy: enemy };
        }
    } catch (e) { /* 取不到就退回 UI 快照 */ }
    if (!_storeFallbackWarned) {
        _storeFallbackWarned = true;
        recordIssue(ctx, null, '真值源降级', 'battleStore 取不到 units，引擎/UI/结算检查退回 ctx.UI 开战副本（结果仅供参，不作数）', '系统');
    }
    return { ally: uiAlly, enemy: uiEnemy };
}
function runEngineChecks(ctx) {
    const teams = teamsFromStore(ctx);
    const allUnits = teams.ally.concat(teams.enemy);
    for (const u of allUnits) {
        for (const msg of checkUnitHpValidity(u)) recordIssue(ctx, u.uid, '血量异常', msg, '引擎');
    }
}
function runUIChecks(ctx, doc) {
    const teams = teamsFromStore(ctx);
    const allUnits = teams.ally.concat(teams.enemy);
    if (ctx.autoLevel !== 'full-auto') {
        for (const unit of allUnits) {
            for (const msg of checkHpBarSync(unit, doc)) recordIssue(ctx, unit.uid, '血条同步', msg, 'UI');
        }
    }
    for (const msg of checkDeathFxRetention(allUnits, doc)) recordIssue(ctx, null, '死亡特效', msg, 'UI');
    for (const msg of checkMeleeFxState(ctx, doc, teams.ally, teams.enemy)) recordIssue(ctx, null, '攻击特效', msg, 'UI');
    for (const msg of checkBuffIcons(ctx, doc, teams.ally)) recordIssue(ctx, null, 'Buff图标', msg, 'UI');
}
function runRuleChecks(ctx, doc) {
    const allyTeam = (ctx.UI && ctx.UI.allyTeam) || [];
    const enemyTeam = (ctx.UI && ctx.UI.enemyTeam) || [];
    const stage = detectStage(doc) || (ctx.currentStage || 0);
    if (stage === lastSampledStage && battleGen === lastRuleGen) {
        for (const r of RULE_MODULES) { try { if (!ruleSkipNames.has(r.local)) { ruleSkipCount++; ruleSkipNames.add(r.local); } } catch (e) {} }
        return;
    }
    lastSampledStage = stage; lastRuleGen = battleGen;
    let battleLog = ctx._enhancedBattleLog || [];
    const wgs = getWin();
    if (battleLog.length === 0) {
        const gsLog2 = wgs && wgs.GlobalStore ? wgs.GlobalStore.get('battleLog') : null;
        if (Array.isArray(gsLog2)) battleLog = gsLog2;
    }
    const gsFacts = wgs && wgs.GlobalStore ? wgs.GlobalStore.get('battleFacts') : null;
    const factSource = Array.isArray(gsFacts) && gsFacts.length ? gsFacts : battleLog;
    const facts = collectFacts(factSource, []);
    const allRules = [
        B('rule70'), B('rule71'), B('rule72'), B('rule73'), B('rule74'), B('rule75'), B('rule76'), B('rule77'), B('rule78'), B('rule79'),
        B('rule80'), B('rule81'), B('rule82'), B('rule83'), B('rule84'), B('rule85'), B('rule86'), B('rule87'), B('rule88'), B('rule89'),
        B('rule90'), B('rule91'), B('rule92'), B('rule93'), B('rule94'), B('rule95'), B('rule96'), B('rule97'), B('rule98'), B('rule99'),
        B('rule100'), B('rule101'), B('rule102'), B('rule103'), B('rule104'), B('rule105'), B('rule106'), B('rule107'), B('rule108'), B('rule109'),
        B('rule110'), B('rule111'), B('rule112'), B('rule113'), B('rule114'), B('rule171'), B('rule172'), B('rule173'), B('rule115'), B('rule190'),
        B('rule191'), B('rule192'), B('rule193'), B('rule194'), B('rule195'), B('rule196'), B('rule197'), B('rule198'), B('rule202'), B('rule203'),
        B('rule204'), B('rule205'), B('rule181'), B('rule182'), B('rule183'), B('rule185'), B('rule186'), B('rule187'), B('rule199'), B('rule200'),
        B('rule230'), B('deathRights184'), B('multiAttack188'), B('rule174'), B('rule175'), B('rule178'), B('rule184'), B('rule188'), B('rule180'), B('rule227'),
        B('allyRoster175'), B('enemyStage178'), B('enemyMix180'), B('damagePrecision181'), B('damagePrecision182'), B('damagePrecision183'), B('damagePrecision184'), B('damagePrecision185'), B('damagePrecision186'), B('damagePrecision187'),
        B('damagePrecision188'), B('damagePrecision189'),
        B('rule228'), B('rule229'), B('rule231'), B('rule232'), B('rule233'), B('rule234'), B('rule235'), B('rule236'), B('rule237'), B('rule238'),
        B('rule239'), B('rule240'), B('rule241'), B('rule242'), B('rule267'), B('rule268'), B('rule269'), B('rule270'), B('rule255'), B('rule256'),
        B('rule257'), B('rule258'), B('rule265'), B('rule266'), B('rule286'), B('rule287'), B('rule288'), B('rule289'), B('rule290'), B('rule291'),
        B('rule292'), B('rule293'), B('rule299'), B('rule301'), B('rule302'), B('rule307'), B('rule308'), B('rule309'), B('rule303'), B('rule304'),
        B('rule305'), B('rule306'), B('rule259'), B('rule260'), B('rule261'), B('rule262'), B('rule263'), B('rule264'), B('rule271'), B('rule272'),
        B('rule253'), B('rule254'), B('rule273'), B('rule274'), B('rule283'), B('rule284'), B('rule285'), B('rule243'), B('rule244'), B('rule245'),
        B('rule246'), B('rule247'), B('rule248'), B('rule249'), B('rule250'), B('rule251'), B('rule252'), B('rule277'), B('rule278'), B('rule279'),
        B('rule280'), B('rule294'), B('rule319'), B('rule320'), B('rule321'), B('rule322'), B('rule323'), B('rule325'), B('rule326'), B('rule327'),
        B('rule328'), B('rule329'), B('rule311'), B('rule295'), B('rule296'), B('rule315'), B('rule316'), B('rule317'), B('rule318'),
        B('rule333'), B('rule334'), B('rule335'), B('rule336'), B('rule337'), B('rule338'), B('rule339'), B('rule340')
    ]
        .filter(fn => fn && typeof fn.test === 'function')  // V6.14.3：规则导出的是 {name,test} 对象，旧版按 typeof==='function' 过滤 ⇒ 169 条全被滤成 0
    const rules = filterRulesByTags(allRules, RECIPE_TAGS);
    lastRuleNames = rules.map(r => r.name || '?');
    console.log('[121-rule] enter all=' + allRules.length + ' rules=' + rules.length + ' modules=' + RULE_MODULES.length);
    if (rules.length === 0) {
        recordIssue(ctx, null, '规则装载', '本次规则执行数组为 0 条（RULE_MODULES ' + RULE_MODULES.length + ' 条）⇒ 规则层没装进来', '系统');
        return;
    }
    console.log('[121-rule] stage=' + stage + ' gen=' + battleGen + ' log=' + battleLog.length + ' facts=' + facts.length + ' factSrc=' + (factSource === battleLog ? 'battleLog(回退)' : 'battleFacts') + ' rules=' + rules.length);
    if (battleLog.length === 0) {
        if (ctx.gs === 'GAMEOVER') recordIssue(ctx, null, '规则数据源', '战报日志为空，' + rules.length + '条规则未执行（空转防假绿红线）', '系统');
        return;
    }
    for (const entry of battleLog) {
        entry._locate = locateLogEntry(battleLog, entry);
    }
    const beforeAllies = allyTeam.map(u => ({ ...u }));
    const beforeEnemies = enemyTeam.map(u => ({ ...u }));
    const storeTeams = teamsFromStore(ctx);
    const finalAllies = storeTeams.ally;
    const finalEnemies = storeTeams.enemy;
    for (const rule of rules) {
        try {
            const result = rule.test(ctx, battleLog, beforeAllies, beforeEnemies, finalAllies, finalEnemies, facts);
            if (result && result.fail) {
                ruleFailNames.add(rule.name);
                const msgs = (result.msg || '').split(' | ');
                for (const m of msgs) if (m.trim()) recordIssue(ctx, null, m.substring(0, 30), m.trim(), '规则');
            } else if (result === 'skip') {
                ruleSkipCount++;
                ruleSkipNames.add(rule.name);
            } else if (result === 'pass') {
                rulePassCount++;
                rulePassNames.add(rule.name);
            } else if (result && typeof result === 'object') {
                rulePassCount++;
                rulePassNames.add(rule.name);
            } else {
                recordIssue(ctx, null, '规则返回形状非法', rule.name + ': 返回 ' + String(result).slice(0, 80)
                    + '（只认 {fail:boolean,msg} 或 "skip"，否则失败会被算成 pass）', '系统');
            }
        } catch (e) {
            recordIssue(ctx, null, '规则异常', rule.name + ': ' + (e.message || '未知错误'), '系统');
        }
    }
}
function runSettleChecks(ctx, doc) {
    const teams = teamsFromStore(ctx);
    const allyTeam = teams.ally;
    const enemyTeam = teams.enemy;
    const allUnits = allyTeam.concat(enemyTeam);
    const win = getWin();
    for (const unit of allUnits) {
        for (const msg of checkHpBarColor(unit, win, doc)) recordIssue(ctx, unit.uid, '血条颜色', msg, 'UI');
    }
    for (const msg of checkFxOrphans(doc)) recordIssue(ctx, null, '特效残留', msg, 'UI');
    setTimeout(() => {
        const ctx2 = getCtx();
        const doc2 = getDoc();
        if (doc2 && ctx2 && ctx2.gs === 'GAMEOVER') {
            for (const msg of checkVictoryDanmaku(doc2, allyTeam, enemyTeam)) recordIssue(ctx, null, '胜利弹幕', msg, 'UI');
        }
    }, 2000);
    checkSwapStability(ctx, doc, allyTeam, enemyTeam);
    for (const msg of checkDeathFxRetention(allUnits, doc, { skipHpBar: true })) recordIssue(ctx, null, '死亡特效', msg, 'UI');
    for (const msg of checkMeleeFxState(ctx, doc, teams.ally, teams.enemy)) recordIssue(ctx, null, '攻击特效', msg, 'UI');
    for (const msg of checkBuffIcons(ctx, doc, teams.ally)) recordIssue(ctx, null, 'Buff图标', msg, 'UI');
}
function checkSwapStability(ctx, doc, allyTeam, enemyTeam) {
    const wS = getWin();
    const battleLog = wS && wS.GlobalStore ? wS.GlobalStore.get('battleLog') : null;
    if (!Array.isArray(battleLog) || battleLog.length === 0) return;
    const allUnits = allyTeam.concat(enemyTeam);
    const swapEvents = battleLog.filter(e => e.type === 'buff-swap' || e.type === 'buff-push');
    for (const swapEvent of swapEvents) {
        const swapIndex = battleLog.indexOf(swapEvent);
        if (swapIndex === -1) continue;
        const unitA = allUnits.find(u => u.name === swapEvent._swapNameA);
        const unitB = allUnits.find(u => u.name === swapEvent._swapNameB);
        if (!unitA || !unitB) continue;
        [unitA, unitB].forEach(u => {
            if (u.alive && !getCellByUid(u.uid, doc)) {
                const loc = swapEvent._locate || '';
                recordIssue(ctx, u.uid, '换位UI丢失', u.name + '换位后格子丢失 ' + loc, 'UI');
            }
        });
        const nextAttacks = battleLog.slice(swapIndex + 1).filter(e => e.type === 'attack-group');
        if (nextAttacks.length > 0) {
            const firstAttack = nextAttacks[0];
            checkPositionAfterSwap(ctx, firstAttack, unitA, swapEvent._swapEnginePosA);
            checkPositionAfterSwap(ctx, firstAttack, unitB, swapEvent._swapEnginePosB);
        }
    }
}
function checkPositionAfterSwap(ctx, attackEntry, unit, expectedPos) {
    if (!unit || expectedPos === undefined) return;
    let actualPos = null;
    if (attackEntry.uidA === unit.uid) actualPos = attackEntry._atkPos;
    if (attackEntry.uidD === unit.uid) actualPos = attackEntry._defPos;
    if (actualPos !== null && actualPos !== undefined && actualPos !== expectedPos) {
        const loc = attackEntry._locate || '';
        recordIssue(ctx, unit.uid, '换位回弹', unit.name + '换位后位置=' + actualPos + '预期=' + expectedPos + ' ' + loc, 'UI');
    }
}
function buildIssueSlice(detail, unitUid, ctx, source) {
    const win = getWin();
    if (!win || typeof win.__BUG_CONTEXT__ !== 'function') return null;
    try {
        const base = win.__BUG_CONTEXT__({ targeted: true, mode: 'manual', hint: detail });
        if (!base) return null;
        let roundNo = base.round;
        if (!roundNo) {
            try {
                const bl = win.GlobalStore && win.GlobalStore.get('battleLog');
                for (let bi = (bl && bl.length || 0) - 1; bi >= 0; bi--) {
                    const e = bl[bi];
                    let t = '';
                    if (typeof e === 'string') t = e;
                    else if (e && Array.isArray(e.entries)) t = e.entries.map(x => (x && x.text) || '').join(' ');
                    else if (e && e.text) t = String(e.text);
                    const m = t.match(/第(\d+)回合/);
                    if (m) { roundNo = parseInt(m[1], 10); break; }
                }
            } catch (e) {}
        }
        if (!roundNo && ctx && ctx.UI && typeof ctx.UI.round === 'number') roundNo = ctx.UI.round;
        let liveUnits = [];
        try {
            const st = win.GlobalStore && win.GlobalStore.get('battleStore');
            liveUnits = (st && typeof st.getState === 'function' && st.getState().units) || [];
        } catch (e) { liveUnits = []; }
        let summons = [];
        try {
            summons = liveUnits
                .filter(u => u && (u.isSummon || u.isHorse || u.isLionCub))
                .slice(-6)
                .map(u => [
                    u.name, u.camp === 'ally' ? '明' : '六', u.hp, u.maxHp, u.pos, u.alive ? 1 : 0,
                    (u.state && u.state._deathTime) ? Math.round((Date.now() - u.state._deathTime) / 100) / 10 : '-'
                ]);
        } catch (e) { summons = []; }
        let uiEv = null;
        if (source === 'UI') {
            try {
                const doc = win.document;
                const cands = liveUnits.filter(u => u && u.name && detail.indexOf(u.name) >= 0);
                const named = liveUnits.find(u => u && u.uid && u.uid === unitUid)
                    || cands.filter(u => !u.alive).slice(-1)[0]
                    || cands.slice(-1)[0];
                if (named) {
                    const cell = getCellByUid(named.uid, doc);
                    const bar = cell && cell.querySelector('.hp-bar-inner');
                    uiEv = {
                        name: named.name, uid: String(named.uid).slice(0, 14),
                        cell: !!cell,
                        bar: bar ? String(bar.style.height || '') : '-',
                        flash: cell ? (cell.getAttribute('data-flash') || '-') : '-',
                        deadMark: !!(cell && cell.querySelector('.dead-mark')),
                        opacity: cell ? String(cell.style.opacity || '-') : '-'
                    };
                }
            } catch (e) { uiEv = null; }
        }
        let focus = [];
        try {
            const f = win.__BUG_CONTEXT__({ targeted: true, mode: 'auto', hint: detail });
            focus = (f && f.units) || [];
        } catch (e) { focus = []; }
        let seed = null;
        try {
            const snap = win.GlobalStore && win.GlobalStore.get('snapshot');
            seed = snap ? (Number.isFinite(snap._initSeed) ? snap._initSeed : snap._rngSeed) : null;
        } catch (e) {}
        const sl = {
            ver: base.ver, cfgVer: base.cfgVer,
            stage: base.stage, round: roundNo, gs: base.gs, seed: seed,
            step: base.playStep, paused: base.paused, speed: base.speed,
            where: base.where,
            unitFields: base.unitFields || ['名字', '阵营', '血', '血上限', '攻', '防', '站位', '存活'],
            units: base.units || [],
            summons: summons,
            uiEv: uiEv,
            focus: focus,
            buffs: (base.buffs || []).slice(-8),
            acts: (base.actions || []).slice(-10),
            log: (base.log || []).slice(-6)
        };
        let txt = formatIssueSlice(sl);
        while (txt.length > 2048 && sl.log.length > 2) { sl.log.shift(); txt = formatIssueSlice(sl); }
        while (txt.length > 2048 && sl.acts.length > 4) { sl.acts.shift(); txt = formatIssueSlice(sl); }
        while (txt.length > 2048 && sl.summons.length > 3) { sl.summons.shift(); txt = formatIssueSlice(sl); }
        while (txt.length > 2048 && sl.focus.length > 1) { sl.focus.pop(); txt = formatIssueSlice(sl); }
        if (txt.length > 2048) { sl.focus = []; txt = formatIssueSlice(sl); }
        if (txt.length > 2048) { sl.log = []; sl.acts = []; txt = formatIssueSlice(sl); }
        if (txt.length > 2048) { sl.units = sl.units.slice(0, 5); txt = formatIssueSlice(sl); }
        return sl;
    } catch (e) { return null; }
}
function formatIssueSlice(s) {
    if (!s) return '';
    const lines = [];
    lines.push('【切片】ver=' + (s.ver || '?') + ' cfg=' + (s.cfgVer || '?') +
        ' 关' + (s.stage != null ? s.stage : '?') + ' 回合' + (s.round != null ? s.round : '?') +
        ' gs=' + (s.gs != null ? s.gs : '?') + ' seed=' + (s.seed != null ? s.seed : '?') +
        ' 步=' + (s.step != null ? s.step : '?') +
        (s.paused ? ' 暂停中' : '') + (s.speed != null ? ' 速' + s.speed : ''));
    if (s.units && s.units.length) {
        lines.push('  十人（' + (s.unitFields || []).join('/') + '）:');
        for (const u of s.units) lines.push('    ' + (Array.isArray(u) ? u.join('/') : JSON.stringify(u)));
    }
    if (s.summons && s.summons.length) {
        lines.push('  召唤物（名/阵营/血/上限/站位/存活/死后秒）:');
        for (const u of s.summons) lines.push('    ' + u.join('/'));
    }
    if (s.uiEv) {
        lines.push('  UI取证: ' + s.uiEv.name + ' cell=' + (s.uiEv.cell ? '有' : '无')
            + ' bar=' + s.uiEv.bar + ' flash=' + s.uiEv.flash
            + ' 死亡标记=' + (s.uiEv.deadMark ? '有' : '无') + ' opacity=' + s.uiEv.opacity);
    }
    if (s.buffs && s.buffs.length) {
        lines.push('  活跃Buff: ' + s.buffs.map(b => (b && b.name ? b.name : (b && b.key))
            + '(' + (b && b.remaining != null ? b.remaining : '?') + ')').join(' '));
    }
    if (s.focus && s.focus.length) {
        lines.push('  点名单位:');
        for (const u of s.focus) lines.push('    ' + JSON.stringify(u));
    }
    if (s.acts && s.acts.length) lines.push('  最近动作: ' + s.acts.join(' → '));
    if (s.log && s.log.length) {
        lines.push('  最近日志:');
        for (const l of s.log) lines.push('    ' + String(l).replace(/\s+/g, ' ').slice(0, 120));
    }
    return lines.join('\n');
}
function recordIssue(ctx, unitUid, type, detail, source, immediate) {
    const key = (unitUid || 'global') + '|' + type + '|' + detail.substring(0, 60);
    if (issueKeys.has(key)) return;
    if (source === 'UI' && !immediate) {
        const n = (pendingIssueCounts[key] || 0) + 1;
        pendingIssueCounts[key] = n;
        if (n < UI_CONFIRM_TIMES) return;
        delete pendingIssueCounts[key];
    }
    issueKeys.add(key);
    const stage = detectStage(getDoc()) || (ctx ? ctx.currentStage : 0) || 0;
    detectedIssues.push({ stage, type, detail, source, timestamp: new Date().toLocaleTimeString(), slice: buildIssueSlice(detail, unitUid, ctx, source) });
    updateReport();
    updateStatusLine();
}
let _errHookedWin = null;
function hookRuntimeErrors(win) {
    if (!win || win === _errHookedWin) return;
    _errHookedWin = win;
    try {
        win.addEventListener('error', (ev) => {
            const msg = ev && (ev.message || (ev.error && ev.error.message));
            if (!msg) return;
            let where = '';
            try {
                if (ev.filename) where = ' @ ' + String(ev.filename).split('/').pop() + (ev.lineno ? ':' + ev.lineno : '');
            } catch (e) {}
            recordIssue(getCtx(), null, '运行时错误', msg + where, '系统');
        });
        win.addEventListener('unhandledrejection', (ev) => {
            const r = ev && ev.reason;
            if (!r) return;
            recordIssue(getCtx(), null, '未处理异步错误', String(r.message || r), '系统');
        });
    } catch (e) {}
}
function updateStatusLine() {
    if (!statusLine) return;
    if (!monitorActive) { statusLine.textContent = '监控已停止'; return; }
    if (isPaused) { statusLine.textContent = '监控已暂停'; return; }
    statusLine.textContent = `监控运行中 | 异常:${detectedIssues.length}项 | 规则:✅${rulePassCount} ⏭️${ruleSkipCount}`;
}
function updateReport() {
    if (!reportArea) return;
    const backBtn = document.getElementById('btnBackToGame');
    if (backBtn) backBtn.remove();
    reportArea.innerHTML = '';
    try {
        const runTime = runStartedAt ? new Date(runStartedAt).toLocaleString('zh-CN') : '—';
        const stages = [...stagesRun].sort((a, b) => a - b).join('、') || '—';
        const metaDiv = document.createElement('div');
        metaDiv.style.cssText = 'color:#9c8cff;font-size:11px;padding:6px 8px;border:1px solid #9c8cff;border-radius:6px;margin-bottom:8px;background:rgba(156,140,255,0.08);';
        const _hexLabel = (hexModeResolved === 'dual') ? '双海克斯' : '单海克斯';
        const _executed = rulePassCount + ruleSkipCount;
        const _skipRate = _executed ? Math.round(ruleSkipCount / _executed * 100) : 100;
        const _coverNote = (_executed < RULE_MODULES.length || _skipRate >= 50)
            ? ' ｜ ⚠ 覆盖不足：在册 ' + RULE_MODULES.length + ' 条，实际执行 ' + _executed
              + ' 条，其中 ' + ruleSkipCount + ' 条未触发（' + _skipRate + '%）⇒ 本次结论不代表没有问题'
            : ' ｜ 覆盖：执行 ' + _executed + ' 条 / 未触发 ' + ruleSkipCount + ' 条（' + _skipRate + '%）';
        metaDiv.textContent = '🕒 体检时间：' + runTime + ' ｜ 模式：' + _hexLabel + ' ｜ 起始关：第' + autoStartStage + '关 ｜ 已跑关卡：第' + stages + '关 ｜ 异常 ' + detectedIssues.length + ' 项' + _coverNote;
        reportArea.appendChild(metaDiv);
    } catch (e) {}
    if (backBtn) backBtn.style.display = 'inline-block';
    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:8px;align-items:center;margin-top:8px;margin-bottom:8px;';
    if (backBtn) btnRow.appendChild(backBtn);
    const copyBtn = document.createElement('button');
    copyBtn.className = 'copy-btn';
    copyBtn.style.cssText = 'padding:8px 16px;background:#3a3a6e;border:1px solid #555;border-radius:6px;color:#ccc;font-size:11px;cursor:pointer;';
    copyBtn.textContent = '📋 复制报告';
    btnRow.appendChild(copyBtn);
    reportArea.appendChild(btnRow);
    const order = { '手动': 0, '规则': 1, '引擎': 2, 'UI': 3 };
    const sorted = [...detectedIssues].sort((a, b) => {
        const oa = order[a.source] ?? 99;
        const ob = order[b.source] ?? 99;
        if (oa !== ob) return oa - ob;
        return (a.timestamp || '').localeCompare(b.timestamp || '');
    });
    const grouped = {};
    for (const iss of sorted) {
        const g = `关卡${iss.stage} - ${iss.source} - ${iss.type}`;
        if (!grouped[g]) grouped[g] = [];
        grouped[g].push(iss);
    }
    for (const [g, items] of Object.entries(grouped)) {
        const groupDiv = document.createElement('div');
        groupDiv.dataset.group = g;
        groupDiv.style.cssText = 'color:#ff9800;font-weight:bold;margin-top:8px;';
        groupDiv.textContent = g + ' (' + items.length + '项)';
        reportArea.appendChild(groupDiv);
        for (const iss of items) {
            const issueDiv = document.createElement('div');
            issueDiv.style.cssText = 'color:#f44336;margin-left:10px;';
            issueDiv.innerHTML = `  ❌ ${iss.detail.replace(/\n/g, '<br>')}`;
            reportArea.appendChild(issueDiv);
            const timeDiv = document.createElement('div');
            timeDiv.style.cssText = 'color:#888;font-size:10px;margin-left:24px;';
            timeDiv.textContent = `     ⮑ ${iss.timestamp}`;
            reportArea.appendChild(timeDiv);
            if (iss.slice) {
                const det = document.createElement('details');
                det.style.cssText = 'margin-left:24px;margin-bottom:4px;';
                const sum = document.createElement('summary');
                sum.style.cssText = 'color:#9c8cff;font-size:10px;cursor:pointer;';
                sum.textContent = '切片（关' + iss.slice.stage + ' 回合' + iss.slice.round + ' seed=' + iss.slice.seed + '）';
                det.appendChild(sum);
                const pre = document.createElement('pre');
                pre.style.cssText = 'color:#bbb;font-size:10px;white-space:pre-wrap;margin:4px 0 0 0;padding:6px;border-left:2px solid #9c8cff;background:rgba(156,140,255,0.05);';
                pre.textContent = formatIssueSlice(iss.slice);
                det.appendChild(pre);
                reportArea.appendChild(det);
            }
        }
    }
    const neverRun = lastRuleNames.filter(n => !rulePassNames.has(n) && !ruleSkipNames.has(n) && !ruleFailNames.has(n));
    if (neverRun.length > 0) {
        const neverDiv = document.createElement('div');
        neverDiv.style.cssText = 'color:#ff5252;font-size:11px;margin-top:8px;padding:6px 8px;border:1px solid #ff5252;border-radius:6px;';
        neverDiv.textContent = '❓ 一次判决都没给出的规则 ' + neverRun.length + ' 条（既没验过也没报跳过，属真空转）：' + neverRun.join('、');
        reportArea.appendChild(neverDiv);
    }
    if (ruleSkipNames.size > 0) {
        const skipDiv = document.createElement('div');
        skipDiv.style.cssText = 'color:#888;font-size:11px;margin-top:8px;padding:6px 8px;border:1px dashed #555;border-radius:6px;';
        skipDiv.textContent = '⏭️ 未覆盖规则' + ruleSkipNames.size + '条（当轮阵容/事件未触发，不代表通过）：' + [...ruleSkipNames].join('、');
        reportArea.appendChild(skipDiv);
    }
    if (recipeNote) {
        const recipeDiv = document.createElement('div');
        recipeDiv.style.cssText = 'color:#4caf50;font-size:11px;margin-top:8px;padding:6px 8px;border:1px dashed #4caf50;border-radius:6px;';
        recipeDiv.textContent = '🎯 ' + recipeNote;
        reportArea.appendChild(recipeDiv);
    }
    copyBtn.onclick = () => {
        let text = '';
        const runTime = runStartedAt ? new Date(runStartedAt).toLocaleString('zh-CN') : '—';
        const stages = [...stagesRun].sort((a, b) => a - b).join('、') || '—';
        const _ex = rulePassCount + ruleSkipCount;
        const _rate = _ex ? Math.round(ruleSkipCount / _ex * 100) : 100;
        const _cover = (_ex < RULE_MODULES.length || _rate >= 50)
            ? ' ｜ ⚠ 覆盖不足：在册 ' + RULE_MODULES.length + ' 条，实际执行 ' + _ex + ' 条，其中 ' + ruleSkipCount + ' 条未触发（' + _rate + '%）⇒ 本次结论不代表没有问题'
            : ' ｜ 覆盖：在册 ' + RULE_MODULES.length + ' 条，执行 ' + _ex + ' 条 / 未触发 ' + ruleSkipCount + ' 条（' + _rate + '%）';
        text += '【体检报告】时间：' + runTime + ' ｜ 起始关：第' + autoStartStage + '关 ｜ 已跑关卡：第' + stages + '关 ｜ 异常 ' + sorted.length + ' 项' + _cover + '\n\n';
        for (const iss of sorted) {
            text += `关卡${iss.stage} - ${iss.source} - ${iss.type}\n  ❌ ${iss.detail.replace(/<br>/g, '\n  ')}\n`;
            if (iss.slice) text += formatIssueSlice(iss.slice) + '\n';
            text += '\n';
        }
        const _neverRun = lastRuleNames.filter(n => !rulePassNames.has(n) && !ruleSkipNames.has(n) && !ruleFailNames.has(n));
        if (_neverRun.length > 0) {
            text += '❓ 一次判决都没给出的规则 ' + _neverRun.length + ' 条（既没验过也没报跳过，属真空转）：' + _neverRun.join('、') + '\n\n';
        }
        if (ruleSkipNames.size > 0) {
            text += '⏭️ 未覆盖规则 ' + ruleSkipNames.size + ' 条（当轮阵容/事件未触发，不代表通过）：' + [...ruleSkipNames].join('、') + '\n\n';
        }
        navigator.clipboard.writeText(text).then(() => {
            copyBtn.textContent = '✅ 已复制';
            setTimeout(() => { copyBtn.textContent = '📋 复制报告'; }, 1500);
        });
    };
    reportArea.scrollTop = reportArea.scrollHeight;
}
function updateAutoProgress(stage) {
    const elapsed = (Date.now() - autoStartedAt) / 1000;
    try {
        const progress = { stage, maxStageSeen, target: autoStageTarget, elapsed: Math.round(elapsed), budget: Math.round(autoBudgetMs / 1000), flag: maxStageSeen >= autoStageTarget ? '✓目标达成' : '→推进中' };
        window.__healthProgress = progress;
        statusLine.textContent = `自动模式 | 关${stage}/${autoStageTarget} | ${Math.round(elapsed)}s`;
    } catch (e) {}
}
function finalizeAutoReport(ctx, doc, reason) {
    if (autoDone) return;
    autoDone = true;
    const elapsed = (Date.now() - autoStartedAt) / 1000;
    try {
        const contractList = [...factContractWarns.entries()].map(([k, n]) => ({ key: k, count: n }));
        if (contractList.length > 0) {
            for (const c of contractList) {
                detectedIssues.push({ stage: '-', type: 'fact契约', detail: `缺字段 ${c.key} ×${c.count}（infra/58 FACT_SPECS）`, source: '系统', timestamp: new Date().toLocaleTimeString() });
            }
        }
        const _executedN = rulePassCount + ruleSkipCount;
        if (_executedN === 0) {
            detectedIssues.push({
                stage: '-', type: '体检有效性',
                detail: '本轮 0 条规则被执行（在册 ' + RULE_MODULES.length + ' 条）⇒ 规则层等于没验，这份报告不能代表「没问题」',
                source: '系统', timestamp: new Date().toLocaleTimeString()
            });
        }
        if (maxStageSeen === 0) {
            detectedIssues.push({
                stage: '-', type: '体检有效性',
                detail: '跑到结束一关都没开（页面未就绪或开战失败）⇒ 本轮无效，不是通过',
                source: '系统', timestamp: new Date().toLocaleTimeString()
            });
        }
        const _neverRun = lastRuleNames.filter(n => !rulePassNames.has(n) && !ruleSkipNames.has(n) && !ruleFailNames.has(n));
        if (_neverRun.length > 0) {
            detectedIssues.push({
                stage: '-', type: '规则真空转',
                detail: '本场 ' + _neverRun.length + ' 条规则一次判决都没给出（pass/skip/fail 全无）：' + _neverRun.join('、'),
                source: '系统', timestamp: new Date().toLocaleTimeString()
            });
        }
        const finalIssues = detectedIssues.map(i => ({
            stage: i.stage, type: i.type, detail: i.detail, source: i.source,
            sliceText: i.slice ? formatIssueSlice(i.slice) : undefined
        }));
        const report = {
            status: 'completed',
            reason: reason,
            elapsed: Math.round(elapsed),
            maxStageSeen: maxStageSeen,
            targetStage: autoStageTarget,
            issues: finalIssues,
            issueCount: finalIssues.length,
            rulePass: rulePassCount,
            ruleSkip: ruleSkipCount,
            rulePassNames: [...rulePassNames],
            ruleSkippedNames: [...ruleSkipNames],
            ruleFailNames: [...ruleFailNames],
            ruleNeverRunNames: _neverRun,
            coverage: {
                registered: RULE_MODULES.length,
                missing: MISSING_RULE_MODULES.length,
                executed: rulePassCount + ruleSkipCount,
                pass: rulePassCount,
                skip: ruleSkipCount,
                skipRate: (rulePassCount + ruleSkipCount) ? Math.round(ruleSkipCount / (rulePassCount + ruleSkipCount) * 100) : 100,
                neverRun: _neverRun.length,
                issues: finalIssues.length,
                verdict: ((rulePassCount + ruleSkipCount) < RULE_MODULES.length
                    || (rulePassCount + ruleSkipCount) === 0
                    || ruleSkipCount / Math.max(1, rulePassCount + ruleSkipCount) >= 0.5)
                    ? 'COVERAGE_GAP' : 'OK'
            },
            factContractWarns: contractList
        };
        window.__healthResult = report;
        const _invalid = (_executedN === 0) || report.coverage.verdict === 'COVERAGE_GAP';
        statusLine.textContent = `自动模式 ${_invalid ? '⚠️未覆盖' : '✅'} | ${Math.round(elapsed)}s | 异常${finalIssues.length}项 | 规则✅${rulePassCount} ⏭️${ruleSkipCount}`;
        console.log('===== [AUTO-HEALTH-DONE] =====');
        console.log(JSON.stringify(report, null, 2));
        console.log('===== [AUTO-HEALTH-END] =====');
        try {
            const rep = document.getElementById('reportArea');
            const gameA = document.getElementById('gameArea');
            if (gameA) gameA.classList.remove('active');
            if (rep) rep.classList.add('active');
            const banner = document.createElement('div');
            banner.style.cssText = _invalid
                ? 'color:#ff9800;font-weight:bold;padding:10px 12px;border:1px solid #ff9800;border-radius:8px;margin-bottom:10px;background:rgba(255,152,0,0.10);'
                : 'color:#4caf50;font-weight:bold;padding:10px 12px;border:1px solid #4caf50;border-radius:8px;margin-bottom:10px;background:rgba(76,175,80,0.08);';
            banner.textContent = _invalid
                ? `⚠️ 自动体检跑完，但结论无效（${reason}）| 耗时 ${Math.round(elapsed)}s | 目标关${autoStageTarget} 到达${maxStageSeen} | 异常 ${finalIssues.length} 项 | 规则 ✅${rulePassCount} ⏭️${ruleSkipCount}（执行 ${_executedN}/在册 ${RULE_MODULES.length}）`
                : `✅ 自动体检完成（${reason}）| 耗时 ${Math.round(elapsed)}s | 目标关${autoStageTarget} 到达${maxStageSeen} | 异常 ${finalIssues.length} 项 | 规则 ✅${rulePassCount} ⏭️${ruleSkipCount}`;
            rep.prepend(banner);
        } catch (e) {}
    } catch (e) {
        window.__healthResult = { status: 'error', reason: 'finalize-fail', error: String(e) };
    }
}
