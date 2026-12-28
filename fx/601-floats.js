// fx/601-floats.js — 飘字族（伤害/回血/闪避/攻防增益/浮动避让表）；从 fx/601 按职责拆出
// 预估字节数：约 11 KB（11000 字节）
export const VER = 'fx/601-floats.js V1.0.0';
import { snapshotUnitCell, snapshotUnitCellRobust } from './611-fx-ref-manager.js';
import { GlobalStore } from '../infra/104-global-store.js';
import { getPerfParam } from '../core/223-perf-params.js';
import { fmtNum } from '../infra/102-core-utils.js';
import { initPool, acquireFromPool } from './622-pool.js';
function createDmgFloatEl() { let d = document.createElement('div'); d.className = 'dmg-float'; return d; }
initPool('dmgFloat', createDmgFloatEl);
// 同单位掉血飘字短时错位（与 healFloat 同方案）：主攻击数字与流星加深等 afterText 数字近窗连飘时分层上移
const _dmgFloatStack = new Map();
const DMG_STACK_WINDOW = 350;   // ms：同单位在此窗口内的第 N 条上移——只错位真正同帧的近窗连飘；
                                // 以前 1200ms 是想覆盖白骨爪 500ms 连击，结果每爪 +30px 越飞越高（老板拍板收回），
                                // 收窄到 < 爪间隔后爪击各自归位，主攻+afterText 连飘（几百 ms 内）仍被覆盖
const DMG_STACK_MAX = 3;        // 最多错 3 层，第 4 条回到原位
const DMG_STACK_STEP = 30;      // 每层上移像素（从 20 加大到 30，强行拉开视觉距离）
export function showDamageFloat(unit, dmg) {
    // 2026-11-04 换 Robust 版：格子重绘瞬间 rect 全 0 → 飘字钉死屏幕左上角 (0,0) 常驻不消失，
    //   且 dmgFloat 池仅 6 个名额被僵尸占坑后正常飘字被抢位挤兑（老板实锤"普攻掉血弹幕有问题"）。
    //   Robust 版对全 0 rect 用 grid 按行列推算，落点正确。
    const rect = snapshotUnitCellRobust(unit);
    if (!rect || !(rect.width > 0)) return;
    const now = Date.now();
    let rec = _dmgFloatStack.get(unit.uid);
    if (!rec || now - rec.lastAt > DMG_STACK_WINDOW) rec = { count: 0, lastAt: now };
    rec.count = (rec.count % DMG_STACK_MAX) + 1;
    rec.lastAt = now;
    _dmgFloatStack.set(unit.uid, rec);
    const stackOffset = (rec.count - 1) * DMG_STACK_STEP;
    // 存活时长读参数表（floatLife），按当前 speed 档位；取不到回落 1400
    const speedKey = GlobalStore.get('speed') || 300;
    const life = getPerfParam('floatLife', speedKey) || 1400;
    acquireFromPool('dmgFloat', (dmgEl) => {
        dmgEl.textContent = '💥-'+fmtNum(dmg);   // 掉血补图标，与 ⚔攻/🛡防/❤回血 凑齐四类
        dmgEl.style.display = '';        // 点亮量宽（登记进 _activeFloats 供 ⚔/🛡️ 避让；💥 自身仍 right 锚定不变）
        markFloatActive(unit.uid, 'dmg', dmgEl.offsetWidth);
        dmgEl.style.right=(window.innerWidth-rect.right+4)+'px';
        dmgEl.style.top=(rect.top-4-stackOffset)+'px';
    }, life);
}

function createDodgeBubbleEl() { let b = document.createElement('div'); b.className = 'dodge-bubble'; return b; }
initPool('dodge', createDodgeBubbleEl);
export function showDodgeBubble(unit, text) {
    const rect = snapshotUnitCell(unit);
    if (!rect) return;
    acquireFromPool('dodge', (bubble) => {
        bubble.textContent=text;
        bubble.style.left=(rect.left+rect.width/2)+'px';
        bubble.style.top=(rect.top-8)+'px';
    }, getPerfParam('bubbleLife', GlobalStore.get('speed') || 300) || 1600);
}

function createHealFloatEl() { let d = document.createElement('div'); d.className = 'heal-float'; return d; }
initPool('healFloat', createHealFloatEl);

// ===== 三次定稿（老板拍板·动态布局）：飘字同单位活跃登记表 =====
// 规则：❤ 钉死格内最左（左缘贴 rect.left+2），💥 钉死最右（right 锚定不动）；
//   ⚔/🛡️ 不占固定坐标——落位时查同单位当前活跃的其他飘字，在「❤右界 ↔ 💥左界」剩余空间动态安放，
//   只保证相对关系「⚔ 恒在 🛡️ 左」。四条实战从不同帧，有限组合：张三丰=❤+⚔、流星=💥+🛡️、振奋=⚔单、胖远桥=🛡️单。
// 落位时把自己的像素宽度一并登记，后落者精确避让（不回挪先落者：⚔先🛡️后→🛡️避⚔，反之亦然，两序都成立）。
const _activeFloats = new Map();   // uid -> { heal:到期ts, healW:px, dmg:ts, dmgW, atk:ts, atkW, def:ts, defW }
const FLOAT_GAP = 4;              // 避让间隙 px
function markFloatActive(uid, kind, w) {
    const now = Date.now();
    let rec = _activeFloats.get(uid);
    if (!rec) { rec = {}; _activeFloats.set(uid, rec); }
    rec[kind] = now + 1400;       // 与池回收时长一致
    rec[kind + 'W'] = w || 0;
    if (_activeFloats.size > 40) {   // 防泄漏：顺带清过期记录
        for (const [k, r] of _activeFloats) {
            if (!(r.heal > now || r.dmg > now || r.atk > now || r.def > now)) _activeFloats.delete(k);
        }
    }
}
// ⚔/🛡️ 动态左缘：kind='atk'（左族）/ 'def'（右族）。
//   对方在场 → ⚔ 取剩余区间 0.28、🛡️ 取 0.72（配对居中）
//   独享     → 区间 0.3 偏移（观感近史前版 0.38/0.62 单独出现的位置）
//   同类已在飘（⚔×2/🛡️×2，如八卦⚔-1+生生不息⚔+N、坚盾🛡️+八卦🛡️）→ 水平右挪一条身位（宽+4px，上限💥左界），
//   不再垂直错层——V6.3.7 的 20px 上错层被老板实测否掉（两条不同战报行的⚔被错开，读起来像「一行加攻飘老高」）；
//   同高并排才符合「一行=一个高度」。⚠️ 调用序：必须先调本函数再 markFloatActive，否则查到的是自己。
function dynamicBuffLeft(uid, rect, kind, w) {
    const now = Date.now();
    const rec = _activeFloats.get(uid) || {};
    const healR = rec.heal > now ? rect.left + 2 + (rec.healW || 30) + FLOAT_GAP : rect.left + 2;   // 可用左界（❤右侧）
    const dmgL = rec.dmg > now ? rect.right + 4 - (rec.dmgW || 30) - FLOAT_GAP : rect.right - 2;   // 可用右界（💥左侧）
    const span = Math.max(0, dmgL - healR - w);
    let left;
    if (kind === 'atk') left = rec.def > now ? healR + span * 0.28 : healR + span * 0.3;
    else { const base = dmgL - w; left = rec.atk > now ? base - span * 0.28 : base - span * 0.3; }
    // 同类避让返回 wrap 标记：窄格放不下两条并排时 left 回独享位、wrap=true 交调用方垂直错层；
    //   宽屏放得下仍水平并排（一行 = 一个高度）。
    if (rec[kind] > now) {
        const shifted = left + (rec[kind + 'W'] || 30) + FLOAT_GAP;
        if (shifted > dmgL - w) return { left, wrap: true };
        left = shifted;
    }
    return { left, wrap: false };
}

// 同单位回血飘字短时错位：九阳+热血同时回血时两条飘字原先完全重叠
const _healFloatStack = new Map();
const HEAL_STACK_WINDOW = 900;   // ms：同单位在此窗口内的第 N 条上移
const HEAL_STACK_MAX = 3;        // 最多错 3 层，第 4 条回到原位
const HEAL_STACK_STEP = 20;      // 每层上移像素

// 统一清场（ui/715 resetBattleRuntime 调用）：三张浮动表按 uid 记账，DOM 删除不会连带失效，
//   跨局必须清空——否则新局沿用上局的避让/叠层记录，首条飘字位置会偏。
export function resetFloatTables() {
    _dmgFloatStack.clear();
    _activeFloats.clear();
    _healFloatStack.clear();
}

export function showHealFloat(unit, heal) {
    const rect = snapshotUnitCell(unit);
    if (!rect) return;
    const now = Date.now();
    let rec = _healFloatStack.get(unit.uid);
    if (!rec || now - rec.lastAt > HEAL_STACK_WINDOW) rec = { count: 0, lastAt: now };
    rec.count = (rec.count % HEAL_STACK_MAX) + 1;
    rec.lastAt = now;
    _healFloatStack.set(unit.uid, rec);
    const stackOffset = (rec.count - 1) * HEAL_STACK_STEP;
    // 存活时长读参数表（floatLife），按当前 speed 档位；取不到回落 1400
    acquireFromPool('healFloat', (healEl) => {
        healEl.textContent = '❤+' + fmtNum(heal);
        healEl.style.display = '';      // 先点亮再量宽（池元素 setup 时仍 display:none，offsetWidth 恒 0）
        // 三次定稿：❤ 钉死格内最左（左缘贴 rect.left+2，不再外伸——二次版被否）。
        //   宽度登记进 _activeFloats 供 ⚔/🛡️ 落位时避让；史前版内联 translate 被 healUp 首帧覆盖的坑见 V6.2.9 注。
        markFloatActive(unit.uid, 'heal', healEl.offsetWidth);
        healEl.style.left = Math.round(rect.left + 2) + 'px';
        healEl.style.right = 'auto';
        healEl.style.top = Math.round(rect.top - 4 - stackOffset) + 'px';
        healEl.style.transform = '';    // 清残留（动画接管 transform）
    }, getPerfParam('floatLife', GlobalStore.get('speed') || 300) || 1400);
}

// 攻击力增加飘字
function createAtkBuffFloatEl() { let d = document.createElement('div'); d.className = 'heal-float'; d.style.color = '#ff8c00'; return d; }
initPool('atkBuffFloat', createAtkBuffFloatEl);

// 弹幕图标版（用户定调）：加攻⚔ / 加防🛡️ 前缀图标
//   图标一律取游戏职业 logo 本体（战士⚔️ / 防战🛡️），不另造字形；数值颜色沿用既有色规：
//   攻=橙 .orange #d2691e、防=蓝 .blue #1e6bb8、血=绿 .green #2e7d32、掉血=红 .red #c0392b
function createDefBuffFloatEl() { let d = document.createElement('div'); d.className = 'heal-float'; d.style.textShadow = '0 1px 3px rgba(0,0,0,0.85)'; return d; }
initPool('defBuffFloat', createDefBuffFloatEl);

export function showDefBuffFloat(unit, def) {
    const rect = snapshotUnitCell(unit);
    if (!rect) return;
    acquireFromPool('defBuffFloat', (el) => {
        el.textContent = '🛡️' + (def > 0 ? '+' : '') + fmtNum(def);   // 🛡️ 带 U+FE0F = 防战职业 logo 本体（彩色）
        el.style.color = '#1e6bb8';                            // 复用游戏既有防御色，不自造
        el.style.display = '';      // 先点亮再量宽（池元素 setup 时仍 display:none，offsetWidth 恒 0）
        const w = el.offsetWidth;
        // V6.3.8：先算 left 再登记（查的是之前在飘的同类）；V6.3.9 返回值带 wrap：
        //   水平放不下（窄格两条🛡️，如流星减防+坚盾同格）→ 垂直一上一下（老板 10-08 拍板），首条标准位、次条**上错 20px**
        const { left, wrap } = dynamicBuffLeft(unit.uid, rect, 'def', w);
        el.style.left = Math.round(left) + 'px';
        markFloatActive(unit.uid, 'def', w);
        el.style.right = 'auto';
        el.style.top = Math.round(rect.top - 4 - (wrap ? 20 : 0)) + 'px';   // 放得下=一行一个高度；放不下=一上一下
    }, getPerfParam('floatLife', GlobalStore.get('speed') || 300) || 1400);
}

// 攻/防飘字落点**统一**（用户定案）：初始高度与掉血/回血**同一高度**（rect.top - 4，顶边距格顶 4px），
//   再由 healUp 动画往上飘；水平按类型错开——⚔ 居中偏左 0.38、🛡️ 居中偏右 0.62。
//   此前 ⚔/🛡️ 试过「格子内垂直居中」「格子上方（底距格顶 4px）」两版，均非用户要的落点（已废弃）。
//   通用注意：不能用 translate 做居中（healUp 动画全程接管 transform），一律「先清 display → 量宽 → 算 left」。
export function showAtkBuffFloat(unit, atk) {
    const rect = snapshotUnitCell(unit);
    if (!rect) return;
    acquireFromPool('atkBuffFloat', (el) => {
        el.textContent = '⚔' + (atk > 0 ? '+' : '') + fmtNum(atk);   // 负数（八卦减攻）不带 '+'，避免 '⚔+-1'
        el.style.display = '';      // 先点亮再量宽（池元素 setup 时 display:none，offsetWidth 恒 0）
        el.style.transform = '';    // 清掉旧 translate，见上注
        const w = el.offsetWidth;
        // V6.3.8：先算 left 再登记；V6.3.9 同款 wrap——⚔×2 同格水平放不下（胖远桥被溅射+攻+八卦-攻同格等）
        //   垂直上错，与 🛡️ 同规矩（次条往上）
        const { left, wrap } = dynamicBuffLeft(unit.uid, rect, 'atk', w);
        el.style.left = Math.round(left) + 'px';
        markFloatActive(unit.uid, 'atk', w);
        el.style.right = 'auto';
        el.style.top = Math.round(rect.top - 4 - (wrap ? 20 : 0)) + 'px';   // 初始高度与掉血/回血一致；放不下=一上一下
        el.style.zIndex = '10004';
    }, getPerfParam('floatLife', GlobalStore.get('speed') || 300) || 1400);
}
