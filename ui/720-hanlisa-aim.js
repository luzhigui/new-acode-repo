// ui/720-hanlisa-aim.js — 蓄意轰拳子弹时间（131 demo 舞台整体照搬）
// 差异仅三处（均为接真值，不动画法）：伤害数字用真实数值（N 分档，蓄力等级只管视觉）；阵容取引擎真值、
//   图标/分档色从战场活格现查（从机镜像天然正确）；爆发尾巴加吸血 ❤+N。
// shapeCellsAt（形状全格：预警凸包/深度/张角/蓄力红闪）与 hitCellsAt（实有命中：伤害数字/击退）必须拆开——
//   预警按九位九形画全格（空位也罩住），命中只对有人的格。
// 准星钉在锁定格中心（带四向刻度），不按「锥深位置」——否则会出现「移到 2 号圆圈却在 5 号」。
// V3.5.6 | 2026-11-18 全轰预览按排两档+加攻击力(与319同口径),colDen→rowDen
// V3.5.7 | 2026-11-18 预览基数+攻击额度(与319同口径)
// V3.5.8 | 2026-11-18 预览撤基数加笔(与319同口径,攻击力笔已在桶内)
// V3.5.9 | 2026-11-18 预览全轰半攻(与319同口径)
// V3.5.10 | 2026-11-19 修全屏轰拳 ReferenceError：dmgMapFor 未接 hls 却用 getStat(hls,'atk')
// V3.5.12 | 2026-11-21 预览 N 与引擎对齐：窗口读 recentRounds（原写死 3）、补 _hlsExtraBonus
// V3.5.11 | 2026-11-20 全轰预览的攻击力加成改读 rowAtkRatio（原写死 /2，实战已按 0.3 算 ⇒ 预览高估）；缺参数 throw 不兜底
// V3.5.13 | 2026-11-29 补版本日志行（VER 常量已抬，漏写本行致 ver-drift 判领先）：c46e7a48 全屏轰预览修 alive 筛空（player/512 传的敌人对象不带 alive，原 filter 恒空致每格 −0），改 e.alive !== false。
// V3.5.14 | 2026-12-02 全轰预览跟 content 新口径：rowAtkRatio 拆 {front:0.6, back:0.4}（前排/后排分别取）。
export const VER = 'ui/720-hanlisa-aim.js V3.5.14';

import { GlobalStore } from '../infra/104-global-store.js';
import { getSkillParams } from '../core/201-config-5v5-test.js';
import { getStat } from '../core/214-battle-shared.js';
import { AudioManager } from '../modules/304-audio-manager.js';
import { fmtHpText, fmtNum, fmtAtk } from '../infra/102-core-utils.js';

/* ================= 音效（Web Audio 合成，蓄力轰鸣 → 轰出重低音） =================
   · 经 AudioManager 门控（enabled / sfxVolume），独立惰性 AudioContext（用户手势内创建）
   · 蓄力：锯齿 + 次低音正弦 + 低通白噪，脉动 LFO 随蓄力加速
   · 轰出：破空扫频 → 次低音下砸 + 方波软削波 → 拍击噪声 → 余震
   ⚠️ 音效函数整包 try：ES module 严格模式下任何未声明变量赋值都会抛 ReferenceError，
      把 startCharge 炸死 = 表现「轰不出去」。 */
let _sfxAc = null;
function sfxCtx() { if (!_sfxAc) { try { _sfxAc = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* 无音频环境 */ } } return _sfxAc; }
function sfxVol() { try { return (typeof AudioManager !== 'undefined' && AudioManager && AudioManager.sfxVolume != null ? AudioManager.sfxVolume : 0.3) * 0.9; } catch (e) { return 0.3; } }
function sfxAllowed() { try { return typeof AudioManager !== 'undefined' && AudioManager && AudioManager.enabled !== false; } catch (e) { return false; } }
function noiseBuf(ctx, sec) {
    const len = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return b;
}
let _chargeSfx = null;
function chargeSfxStop() { if (_chargeSfx) { try { _chargeSfx.stop(); } catch (e) { /* noop */ } _chargeSfx = null; } }
function chargeSfxStart() {
    // 音效永不许阻断玩法：整包 try（V3.5.1 修：旧版第 54 行逗号连接产生隐式全局 sg/ng，
    //   ES module 严格模式下赋值未声明变量抛 ReferenceError，把 startCharge 炸死=「轰不出去」的根因）
    try {
        if (!sfxAllowed()) return;
        const ctx = sfxCtx(); if (!ctx) return;
        try { if (ctx.state === 'suspended') ctx.resume(); } catch (e) { /* noop */ }
        chargeSfxStop();
        const v = sfxVol();
        const out = ctx.createGain(); out.gain.value = 0.0001; out.connect(ctx.destination);
        const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 32;   // 轰鸣主体
        const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 26;       // 次低音
        const nb = ctx.createBufferSource(); nb.buffer = noiseBuf(ctx, 1.2); nb.loop = true;
        const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 140; nf.Q.value = 0.8;
        const og = ctx.createGain(); og.gain.value = 0.5;
        const sg = ctx.createGain(); sg.gain.value = 0.7;
        const ng = ctx.createGain(); ng.gain.value = 0.22;
        o1.connect(og); o2.connect(sg); nb.connect(nf); nf.connect(ng);
        const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 5.5;    // 咕噜脉动
        const lfoG = ctx.createGain(); lfoG.gain.value = 0;
        lfo.connect(lfoG); lfoG.connect(out.gain);
        og.connect(out); sg.connect(out); ng.connect(out);
        o1.start(); o2.start(); nb.start(); lfo.start();
        const t = ctx.currentTime;
        out.gain.setValueAtTime(0.0001, t);
        out.gain.exponentialRampToValueAtTime(Math.max(0.02, 0.38 * v), t + 0.28);
        _chargeSfx = { o1, o2, nb, lfo, lfoG, nf, out, ctx,
            setLevel(l) {
                try {
                    const tt = this.ctx.currentTime;
                    this.o1.frequency.setTargetAtTime(32 + 60 * l, tt, 0.08);
                    this.o2.frequency.setTargetAtTime(26 + 12 * l, tt, 0.1);
                    this.nf.frequency.setTargetAtTime(140 + 950 * l * l, tt, 0.08);
                    this.lfo.frequency.setTargetAtTime(5.5 + 10.5 * l, tt, 0.1);
                    this.lfoG.gain.setTargetAtTime(0.20 * l, tt, 0.12);
                } catch (e) { /* noop */ }
            },
            stop() {
                try {
                    const tt = this.ctx.currentTime;
                    this.out.gain.setTargetAtTime(0.0001, tt, 0.03);
                    const s = tt + 0.14;
                    this.o1.stop(s); this.o2.stop(s); this.nb.stop(s); this.lfo.stop(s);
                } catch (e) { /* noop */ }
            } };
    } catch (e) { console.warn('[蓄意轰拳] 蓄力音效异常（不影响玩法）', e); }
}
function boomSfx(level) {
    // 音效永不许阻断玩法：整包 try（V3.5.1）
    try {
    if (!sfxAllowed()) return;
    const ctx = sfxCtx(); if (!ctx) return;
    try { if (ctx.state === 'suspended') ctx.resume(); } catch (e) { /* noop */ }
    const t = ctx.currentTime, lv = level || 0.5, v = sfxVol() * (0.75 + 0.45 * lv);
    // 1) 出手破空：噪声带通 500→2600 扫频 70ms
    const wN = ctx.createBufferSource(); wN.buffer = noiseBuf(ctx, 0.1);
    const wF = ctx.createBiquadFilter(); wF.type = 'bandpass'; wF.Q.value = 1.1;
    wF.frequency.setValueAtTime(500, t); wF.frequency.exponentialRampToValueAtTime(2600, t + 0.07);
    const wG = ctx.createGain(); wG.gain.setValueAtTime(0.5 * v, t); wG.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
    wN.connect(wF); wF.connect(wG); wG.connect(ctx.destination); wN.start(t); wN.stop(t + 0.12);
    // 2) 主锤：次低音 110→26Hz 下砸 + 方波沙砾过软削波
    const sh = ctx.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(2.6 * x); }
    sh.curve = curve;
    const sub = ctx.createOscillator(); sub.type = 'sine';
    sub.frequency.setValueAtTime(110, t + 0.05); sub.frequency.exponentialRampToValueAtTime(26, t + 0.42);
    const grit = ctx.createOscillator(); grit.type = 'square';
    grit.frequency.setValueAtTime(55, t + 0.05); grit.frequency.exponentialRampToValueAtTime(20, t + 0.4);
    const subG = ctx.createGain(); subG.gain.value = 1.0;
    const gritG = ctx.createGain(); gritG.gain.value = 0.32;
    const boomG = ctx.createGain();
    boomG.gain.setValueAtTime(0.0001, t + 0.05);
    boomG.gain.exponentialRampToValueAtTime(Math.max(0.05, 0.95 * v), t + 0.062);
    boomG.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    sub.connect(subG); grit.connect(gritG); subG.connect(sh); gritG.connect(sh); sh.connect(boomG); boomG.connect(ctx.destination);
    sub.start(t + 0.05); grit.start(t + 0.05); sub.stop(t + 0.85); grit.stop(t + 0.85);
    // 3) 拍击噪声：带通 2200→320 衰减 0.22s
    const sN = ctx.createBufferSource(); sN.buffer = noiseBuf(ctx, 0.25);
    const sF = ctx.createBiquadFilter(); sF.type = 'bandpass'; sF.Q.value = 0.9;
    sF.frequency.setValueAtTime(2200, t + 0.05); sF.frequency.exponentialRampToValueAtTime(320, t + 0.27);
    const sG = ctx.createGain(); sG.gain.setValueAtTime(0.55 * v, t + 0.05); sG.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    sN.connect(sF); sF.connect(sG); sG.connect(ctx.destination); sN.start(t + 0.05); sN.stop(t + 0.32);
    // 4) 余震：0.5s 后一记小低音
    const rO = ctx.createOscillator(); rO.type = 'sine';
    rO.frequency.setValueAtTime(42, t + 0.5); rO.frequency.exponentialRampToValueAtTime(24, t + 0.78);
    const rG = ctx.createGain(); rG.gain.setValueAtTime(0.0001, t + 0.5);
    rG.gain.exponentialRampToValueAtTime(Math.max(0.02, 0.35 * v), t + 0.52);
    rG.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
    rO.connect(rG); rG.connect(ctx.destination); rO.start(t + 0.5); rO.stop(t + 1.0);
    } catch (e) { console.warn('[蓄意轰拳] 爆发音效异常（不影响玩法）', e); }
}

/* ================= 一、demo 通用工具（逐字照搬 131） ================= */
const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = t => 1 - Math.pow(1 - t, 3);
const TAU = Math.PI * 2;
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

const hex = (r, g, b) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const hotTop = h => hex(255, 150 + 105 * h, 70 + 185 * h);
const hotMid = h => hex(255, 70 + 130 * h, 20);
const glowHex = h => hex(255, 90 + 120 * h, 30);
const F_DARK = '#601408', STK = '#2d0a02';

const FIST = "M -16.6,-4.5 Q -16.1,-5.7 -14.7,-6.8 Q -13.2,-8.0 -13.1,-11.8 Q -13.1,-15.6 -12.6,-16.4 Q -12.1,-17.2 -11.2,-17.6 Q -10.3,-18.1 -9.1,-18.0 Q -7.9,-17.9 -7.0,-17.2 Q -6.1,-16.5 -5.7,-16.5 Q -5.3,-16.5 -4.3,-17.1 Q -3.3,-17.8 -2.1,-17.8 Q -0.9,-17.8 0.6,-16.6 Q 2.0,-15.4 4.3,-15.4 Q 6.6,-15.4 7.3,-15.1 Q 8.1,-14.7 9.0,-13.6 Q 9.9,-12.6 11.2,-12.6 Q 12.4,-12.6 13.2,-12.2 Q 14.0,-11.9 15.1,-10.4 Q 16.2,-9.0 16.6,-6.7 Q 17.0,-4.3 16.9,-1.9 Q 16.9,0.4 16.5,2.5 Q 16.1,4.5 15.3,6.6 Q 14.5,8.7 13.3,10.6 Q 12.1,12.6 11.8,15.8 Q 11.4,18.9 10.9,19.4 Q 10.4,20.0 0.5,19.9 Q -9.5,19.7 -9.8,19.2 Q -10.0,18.7 -10.2,15.8 Q -10.4,12.8 -13.0,8.3 Q -15.6,3.9 -16.1,2.0 Q -16.7,0.2 -16.9,-1.5 Q -17.0,-3.2 -17.0,-3.3 Q -17.0,-3.4 -16.6,-4.5 Z";
const RIDGE = "M -11,-14.8 Q -8,-16.4 -5.8,-14.0 M -3.5,-15.2 Q 0,-16.0 3.6,-13.0 M 6.5,-12.6 Q 10,-12.0 13.5,-9.8";
const GROOVE = "M -5.7,-15.6 L -6,-11.5 M 7.3,-14.1 L 7.6,-10.3 M 11.5,-11.6 L 11.8,-8.5";
const THUMBCREASE = "M -13.1,-11.6 Q -14.6,-6 -14.8,-1.5";

function hull(pts) {
    if (pts.length < 3) return pts.slice();
    pts = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    for (let i = pts.length - 1; i >= 0; i--) { const p = pts[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    lo.pop(); up.pop();
    return lo.concat(up);
}
function polyPath(pts) {
    if (!pts.length) return '';
    return 'M ' + pts.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' L ') + ' Z';
}
function scalePoly(pts, apex, s) {
    return pts.map(p => ({ x: apex.x + (p.x - apex.x) * s, y: apex.y + (p.y - apex.y) * s }));
}

/* 九位九形：唯一数据源 = content 寒离飒.xuLi.hitShapes（引擎 modules/27 也读这张表）；
   本地不再抄一份——两份数据要同步维护，改一处另一处不跟会错位。
   0 / 未指定 = 全屏兜底（content 表里没有 "0"，全屏是 UI 侧兜底逻辑）。 */
function hitShapeOf(aim) {
    if (aim === 0 || aim == null) return [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const xl = getSkillParams('寒离飒', 'xuLi');
    return (xl && xl.hitShapes && xl.hitShapes[String(aim)]) || [];
}

/* 卡面（demo cardHtml 逐字） */
function hpCls(p) { return p > 0.5 ? 'hp-text-green' : (p > 0.2 ? 'hp-text-orange' : 'hp-text-red'); }
function hpBar(p) { return p > 0.5 ? '#2e7d32' : (p > 0.2 ? '#daa520' : '#c0392b'); }
function cardHtml(u) {
    const p = u.hp / u.max;
    // 2026-11-07 修手机窄屏挤爆，两处：
    //   ① 原先直接印原始浮点（132.40000000000003），改用显示层统一取整入口 fmtNum/fmtHp
    //      （只影响显示，不回写任何战斗数值）；
    //   ② 原先「攻/23/防/43/血/xxx」拆成多个 span = 多个 flex 子项，最小宽度按整排相加，
    //      把 grid 的 1fr 列顶宽、整块棋盘溢出手机屏。改成与主页面同款的整句写法，
    //      最小宽度只算最长的一个词，窄屏下自然换行。
    return '<div class="cu"><span class="cell-icon">' + u.icon + '</span><div class="cell-info">' +
        '<span class="cell-name ' + (u.tier || '') + '">' + u.name + '</span>' +
        '<span class="cell-stats">攻' + fmtNum(fmtAtk(u.atk)) + ' 防' + fmtNum(u.def) + ' <span class="' + hpCls(p) + '">血' + fmtHpText(u.hp) + '</span></span></div>' +
        '<div class="hp-bar-wrap"><div class="hp-bar-inner" style="height:' + Math.round(p * 100) + '%;background:' + hpBar(p) + ';"></div></div></div>';
}

/* ================= 二、伤害真值（与 modules/27 结算同公式） ================= */
function tierOf(aim, p) {
    const r1 = Math.ceil(aim / 3), c1 = aim - (r1 - 1) * 3;
    const r2 = Math.ceil(p / 3), c2 = p - (r2 - 1) * 3;
    const d = Math.abs(r1 - r2) + Math.abs(c1 - c2);
    return d <= 0 ? 'direct' : (d === 1 ? 'near' : 'far');
}
function dmgMapFor(aim, N, xl, enemies, hls) {
    const map = {};
    if (aim >= 1 && aim <= 9) {
        // 无兜底：参数缺失一律抛错（旧版兜底成 direct:2/eightDen:3 会静默算出与引擎不一致的伤害）
        if (!xl.tierDen) throw new Error('缺技能参数: 寒离飒.xuLi.tierDen');
        if (xl.eightDen == null) throw new Error('缺技能参数: 寒离飒.xuLi.eightDen');
        const den = xl.tierDen;
        const eightDen = xl.eightDen;
        for (const p of hitShapeOf(aim)) {
            map[p] = {
                dmg: Math.floor(N / ((aim === 8 && p !== 8) ? eightDen : (den[tierOf(aim, p)] ?? 6))),
                tier: (aim === 8 && p !== 8) ? 'eight' : tierOf(aim, p)
            };
        }
    } else {
        // V2.4.0 按列穿深（老板 2026-11-17 拍板）：与 modules/319 引擎同口径——每列最前排 N/3、列内第二人 N/4、其余敌人 N/5
        // 2026-11-18 老板拍板：按排两档，与 modules/319 引擎同口径——第一排 N/4+攻、第二排及以后 N/5+攻
        if (!xl.rowDen) throw new Error('缺技能参数: 寒离飒.xuLi.rowDen');
        if (!xl.rowAtkRatio || xl.rowAtkRatio.front == null || xl.rowAtkRatio.back == null) throw new Error('缺技能参数: 寒离飒.xuLi.rowAtkRatio.front / .back');
        const rd = xl.rowDen;
        const hlsAtk = Math.floor(getStat(hls, 'atk'));
        // player/512 传入的敌人对象不带 alive（只带 pos/hp/maxHp/name/atk/def）——
        //   原 `filter(e => e.alive)` 永远筛空 → 全屏伤害表为空，每格都显示 −0（老板 2026-11-27 报）
        const aliveEnemies = enemies.filter(e => e && e.alive !== false);
        const frontRow = Math.min(...aliveEnemies.map(e => Math.floor((e.pos - 1) / 3)));
        aliveEnemies.forEach(e => {
            const isFront = Math.floor((e.pos - 1) / 3) === frontRow;
            map[e.pos] = { dmg: Math.floor(N / (isFront ? rd.front : rd.back)) + Math.floor(hlsAtk * (isFront ? xl.rowAtkRatio.front : xl.rowAtkRatio.back)), tier: isFront ? 'rowFront' : 'rowBack' };
        });
    }
    return map;
}
const TIER_F = { direct: 1.0, eight: 1.0, colFront: 1.0, rowFront: 1.0, near: 0.85, colSecond: 0.85, far: 0.72, colRest: 0.72, rowBack: 0.72 };

/* ================= 三、战场活格现查（图标/分档色/视觉序） ================= */
function liveLook(gridId, pos) {
    const el = document.querySelector('#' + gridId + ' [data-pos="' + pos + '"]');
    if (!el) return { icon: '⚔️', tier: '' };
    const iconEl = el.querySelector('.cell-icon');
    const nameEl = el.querySelector('.cell-name');
    let tier = '';
    if (nameEl && nameEl.className) {
        for (const c of String(nameEl.className).split(/\s+/)) if (c.indexOf('name-') === 0 && c !== 'name-') tier = c;
    }
    return { icon: (iconEl && iconEl.textContent && iconEl.textContent.trim()) || '⚔️', tier };
}
function liveOrder(gridId, fallback) {
    const g = document.getElementById(gridId);
    if (!g || !g.children.length) return fallback;
    const order = [];
    for (const c of g.children) { const p = Number(c.dataset.pos); if (p >= 1 && p <= 9) order.push(p); }
    return order.length === 9 ? order : fallback;
}

/* ================= 四、舞台（makeStage 'New','new' 逐字照搬，仅换 id 引用） ================= */
const CHARGE_MAX = 2000;   // 蓄满所需时长（1x）
const BURST_MS = 2400;     // 爆发段总长
const VAMP_MS = 800;       // 吸血尾巴

function makeStage(D) {
    const { bf, world, svg, eg, ag, vig, ENEMY, APP } = D;
    const cell = {};
    for (let p = 1; p <= 9; p++) {
        const e = eg.querySelector('[data-pos="' + p + '"]');
        const a = ag.querySelector('[data-pos="' + p + '"]');
        if (e) cell['e' + p] = e; if (a) cell['a' + p] = a;
    }
    const S = { geo: null, hits: [], coneCracks: [], debris: [], level: 0, aim: -Math.PI / 2 };
    const U = 'H';   // defs id 后缀（overlay 单实例）

    function ctr(el) {
        const r = el.getBoundingClientRect(), b = bf.getBoundingClientRect();
        return { x: r.left - b.left + r.width / 2, y: r.top - b.top + r.height / 2, w: r.width, h: r.height };
    }

    /* ---------- 几何测量 ---------- */
    function measure() {
        const ap = ctr(cell.a2);
        const cs = {};
        for (let p = 1; p <= 9; p++) {
            if (!cell['e' + p]) continue;
            cs['e' + p] = ctr(cell['e' + p]);
            cs['e' + p].pos = p;
            cs['e' + p].unit = !!ENEMY[p];
        }
        let R0 = 1;
        for (const k in cs) {
            const d = Math.hypot(cs[k].x - ap.x, cs[k].y - ap.y);
            if (d > R0) R0 = d;
        }
        const up = -Math.PI / 2;
        let fullHalf = 0.25;
        for (const k in cs) {
            const a = Math.atan2(cs[k].y - ap.y, cs[k].x - ap.x);
            let d = a - up; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
            fullHalf = Math.max(fullHalf, Math.abs(d));
        }
        const c7 = cs['e7'], c9 = cs['e9'];
        const uL = { x: c7.x - ap.x, y: c7.y - ap.y }, uR = { x: c9.x - ap.x, y: c9.y - ap.y };
        const dL = Math.hypot(uL.x, uL.y) || 1, dR = Math.hypot(uR.x, uR.y) || 1;
        uL.x /= dL; uL.y /= dL; uR.x /= dR; uR.y /= dR;
        let um = { x: uL.x + uR.x, y: uL.y + uR.y }; const dm = Math.hypot(um.x, um.y) || 1;
        um.x /= dm; um.y /= dm;
        let gL = 1e9, gR = -1e9, gT = 1e9;
        for (const k in cs) {
            gL = Math.min(gL, cs[k].x - cs[k].w / 2); gR = Math.max(gR, cs[k].x + cs[k].w / 2);
            gT = Math.min(gT, cs[k].y - cs[k].h / 2);
        }
        const farMid = { x: (gL + gR) / 2, y: gT };
        S.geo = {
            apex: ap, cells: cs, R0: R0, fullHalf: fullHalf, uL: uL, uR: uR, um: um,
            mid: { x: (c7.x + c9.x) / 2, y: (c7.y + c9.y) / 2 }, farMid: farMid,
            cracks: genRadialCracks(ap, R0, 20261017),
            streaks: genStreaks(R0, 777, fullHalf)
        };
    }

    function visR(aim, cellIndex) {
        const g = S.geo;
        const cs = shapeCellsAt(cellIndex === undefined ? (APP.aimCellIndex || 0) : cellIndex);
        if (cs.length) {
            let m = 0;
            for (const c of cs) {
                const p = (c.x - g.apex.x) * Math.cos(aim) + (c.y - g.apex.y) * Math.sin(aim);
                if (p > m) m = p;
            }
            return Math.max(70, m * 0.80 + 26);
        }
        const dx = g.farMid.x - g.apex.x, dy = g.farMid.y - g.apex.y;
        return Math.max(70, dx * Math.cos(aim) + dy * Math.sin(aim));
    }

    /* 蓄力期地面径向裂纹（稳定生成，不随帧抖动） */
    function genRadialCracks(apex, R0, seed) {
        const rnd = mulberry32(seed), out = [];
        for (let i = 0; i < 12; i++) {
            let ang = (i / 12) * TAU + rnd() * 0.25;
            let r = 8 + rnd() * 14;
            const pts = [];
            for (let s = 0; s < 5; s++) {
                pts.push([apex.x + Math.cos(ang) * r, apex.y + Math.sin(ang) * r]);
                ang += (rnd() * 2 - 1) * 0.26;
                r += R0 * 0.12 * (0.5 + rnd() * 0.75);
            }
            out.push({ pts: pts, w: 0.7 + rnd() * 1.5 });
        }
        return out;
    }
    /* 能量旋涡条 */
    function genStreaks(R0, seed, fullHalf) {
        const rnd = mulberry32(seed), out = [];
        for (let i = 0; i < 18; i++) {
            out.push({
                aOff: (rnd() * 2 - 1) * fullHalf * 0.92,
                r0: 30 + rnd() * R0 * 0.55,
                dur: 620 + rnd() * 520,
                off: rnd() * 1000,
                turns: 1.0 + rnd() * 1.4,
                w: 1.1 + rnd() * 2.1
            });
        }
        return out;
    }
    /* 释放瞬间沿锥碎地裂纹 */
    function genConeCracks(apex, aim, ha, R0, seed) {
        const rnd = mulberry32(seed), out = [];
        const n = 6;
        for (let i = 0; i < n; i++) {
            const t = n === 1 ? 0.5 : i / (n - 1);
            const baseAng = aim - ha * 0.72 + 2 * ha * 0.72 * t;
            let ang = baseAng + (rnd() * 2 - 1) * ha * 0.08;
            let r = R0 * (0.16 + rnd() * 0.34);
            const pts = [];
            for (let s = 0; s < 4; s++) {
                pts.push([apex.x + Math.cos(ang) * r, apex.y + Math.sin(ang) * r]);
                ang += (rnd() * 2 - 1) * 0.52;
                r += R0 * 0.055 * (0.4 + rnd() * 0.9);
            }
            out.push({ pts: pts, w: 0.6 + rnd() * 0.9 });
        }
        return out;
    }
    /* 碎石 */
    function genDebris(apex, aim, ha, R0, seed) {
        const rnd = mulberry32(seed), out = [];
        for (let i = 0; i < 36; i++) {
            const a = aim + (rnd() * 2 - 1) * ha;
            const r = 16 + rnd() * R0 * 0.55;
            const sp = 110 + rnd() * 330;
            out.push({
                x: apex.x + Math.cos(a) * r, y: apex.y + Math.sin(a) * r,
                vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 70,
                rot: rnd() * 360, spin: (rnd() * 2 - 1) * 760,
                c: rnd() < 0.55 ? '#8a5a2b' : '#dcc79c',
                dly: rnd() * 190
            });
        }
        return out;
    }

    /* ---------- 通用：清格 ---------- */
    function resetCells() {
        for (const k in cell) {
            const el = cell[k]; if (!el) continue;
            el.style.boxShadow = ''; el.style.backgroundColor = ''; el.style.transform = '';
            const cu = el.querySelector('.cu'); if (cu) cu.style.transform = '';
        }
    }

    /* 拳头图形（v25：FIST path + 火焰渐变 + halo + 描边 + 满蓄电弧） */
    function fistMarkup(x, y, ang, s, heat, alpha) {
        const deg = (ang + Math.PI / 2) * 180 / Math.PI;
        const u = U;
        const top = hotTop(heat);
        const mid = hotMid(heat);
        const gh = glowHex(heat);
        const stroke = heat < 0.5
            ? 'rgba(45,10,2,' + (0.85 * alpha).toFixed(3) + ')'
            : 'rgba(255,210,170,' + (0.85 * alpha).toFixed(3) + ')';
        const ridgeOp = (0.25 + 0.55 * heat).toFixed(2);
        const crack = heat > 0.30
            ? '<path d="M -8 -16 L -7 -10 L -5 -15 M 1 -17 L 2 -11 L 4 -16 M 9 -13 L 10 -8 L 11 -13" stroke="rgba(255,233,176,' + (0.35 + 0.4 * (heat - 0.30) / 0.70).toFixed(2) + ')" stroke-width="1.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
            : '';
        return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') rotate(' + deg.toFixed(1) + ') scale(' + s.toFixed(3) + ')" opacity="' + alpha.toFixed(3) + '">' +
            '<defs>' +
            '<linearGradient id="fG' + u + '" gradientUnits="userSpaceOnUse" x1="0" y1="-18" x2="0" y2="20">' +
            '<stop offset="0%" stop-color="' + top + '"/>' +
            '<stop offset="55%" stop-color="' + mid + '" stop-opacity="0.96"/>' +
            '<stop offset="100%" stop-color="' + F_DARK + '" stop-opacity="0.95"/>' +
            '</linearGradient>' +
            '<filter id="fB' + u + '" x="-60%" y="-60%" width="220%" height="220%">' +
            '<feGaussianBlur stdDeviation="' + (2 + 9 * heat).toFixed(1) + '"/>' +
            '</filter>' +
            '</defs>' +
            '<path d="' + FIST + '" fill="' + gh + '" fill-opacity="0.55" filter="url(#fB' + u + ')" transform="scale(1.12) translate(0,1)"/>' +
            '<path d="' + FIST + '" fill="url(#fG' + u + ')" stroke="' + stroke + '" stroke-width="1.8"/>' +
            '<path d="' + RIDGE + '" stroke="rgba(255,255,235,' + ridgeOp + ')" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
            '<path d="' + GROOVE + '" stroke="rgba(35,8,2,0.55)" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
            '<path d="' + THUMBCREASE + '" stroke="rgba(35,8,2,0.4)" stroke-width="1.2" fill="none" stroke-linecap="round"/>' +
            crack +
            '</g>';
    }
    function fistGhost(x, y, s, alpha) {
        const deg = (S.aim + Math.PI / 2) * 180 / Math.PI;
        return '<g transform="translate(' + x.toFixed(1) + ',' + y.toFixed(1) + ') rotate(' + deg.toFixed(1) + ') scale(' + s.toFixed(3) + ')" opacity="' + alpha.toFixed(3) + '">' +
            '<path d="' + FIST + '" fill="rgba(255,170,90,0.55)" stroke="rgba(255,220,170,0.5)" stroke-width="1.6" style="filter: blur(2px);"/>' +
            '</g>';
    }

    /* ---------- 蓄力段（drawChargeNew 逐字照搬 131） ---------- */
    function drawChargeNew(el, level) {
        const g = S.geo, ap = g.apex, ax = ap.x, ay = ap.y;
        const ha = halfAng(level), aim = S.aim;
        let h = '';

        /* 预警范围 = 实际命中格的凸包（虚线橙边 + 极淡填充，v21 改 HIT_MAP） */
        const Rv = visR(aim);
        const tele = telegraphPoly(APP.aimCellIndex || 0, 5);
        h += '<defs><radialGradient id="aimG' + U + '" gradientUnits="userSpaceOnUse" cx="' + ax + '" cy="' + ay + '" r="' + Rv.toFixed(1) + '">' +
            '<stop offset="0%" stop-color="rgba(255,150,60,' + (0.04 + 0.12 * level).toFixed(3) + ')"/>' +
            '<stop offset="100%" stop-color="rgba(255,60,20,' + (0.02 + 0.10 * level).toFixed(3) + ')"/>' +
            '</radialGradient></defs>';
        h += '<path d="' + polyPath(tele) + '" fill="url(#aimG' + U + ')" stroke="rgba(255,120,50,' + (0.30 + 0.5 * level).toFixed(3) + ')" stroke-width="' + (1.2 + 1.6 * level).toFixed(2) + '" stroke-dasharray="8 6" stroke-dashoffset="' + (-el / 14).toFixed(1) + '" stroke-linejoin="round"/>';

        /* 蓄力环（套在拳头外围） */
        const rcx = ax + Math.cos(aim) * 13, rcy = ay + Math.sin(aim) * 13;
        const rr = 25 + 9 * level, C = TAU * rr;
        const rc = level < 0.5 ? 'rgba(255,206,110,' : (level < 0.85 ? 'rgba(255,140,50,' : 'rgba(255,70,30,');
        h += '<circle cx="' + rcx.toFixed(1) + '" cy="' + rcy.toFixed(1) + '" r="' + rr.toFixed(1) + '" fill="none" stroke="rgba(0,0,0,0.42)" stroke-width="5.5"/>';
        h += '<circle cx="' + rcx.toFixed(1) + '" cy="' + rcy.toFixed(1) + '" r="' + rr.toFixed(1) + '" fill="none" stroke="' + rc + (0.75 + 0.25 * level).toFixed(2) + ')" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="' + (C * level).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 ' + rcx.toFixed(1) + ' ' + rcy.toFixed(1) + ')"/>';
        for (let i = 0; i < 16; i++) {
            const a = -Math.PI / 2 + i / 16 * TAU, r1 = rr + 5, r2 = rr + (i % 4 === 0 ? 12 : 8);
            h += '<line x1="' + (rcx + Math.cos(a) * r1).toFixed(1) + '" y1="' + (rcy + Math.sin(a) * r1).toFixed(1) + '" x2="' + (rcx + Math.cos(a) * r2).toFixed(1) + '" y2="' + (rcy + Math.sin(a) * r2).toFixed(1) + '" stroke="rgba(60,30,12,0.45)" stroke-width="' + (i % 4 === 0 ? 1.8 : 1) + '"/>';
        }

        /* 地面径向裂纹预兆 */
        for (const cr of g.cracks) {
            const pts = cr.pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
            h += '<polyline points="' + pts + '" fill="none" stroke="rgba(255,' + Math.round(90 - 50 * level) + ',26,' + (0.10 + 0.55 * level).toFixed(3) + ')" stroke-width="' + cr.w.toFixed(2) + '" stroke-linecap="round"/>';
        }

        /* 能量旋涡：被吸进拳心（起点锚在瞄准方向上的目标区；螺旋采样多点画弧段） */
        for (const s of g.streaks) {
            const p = ((el + s.off) % s.dur) / s.dur;
            const p2 = Math.min(1, p + 0.15);
            const pts = [];
            for (let k = 0; k <= 5; k++) {
                const pk = p + (p2 - p) * (k / 5);
                const rk = lerp(s.r0, 9, pk * pk);
                const ak = aim + s.aOff + s.turns * TAU * pk;
                pts.push((ax + Math.cos(ak) * rk).toFixed(1) + ',' + (ay + Math.sin(ak) * rk).toFixed(1));
            }
            h += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="rgba(255,' + Math.round(105 + 125 * level) + ',' + Math.round(25 + 110 * level) + ',' + (0.92 * (1 - p * 0.35)).toFixed(3) + ')" stroke-width="' + (s.w * (1 - p * 0.3)).toFixed(2) + '" stroke-linecap="round"/>';
        }

        /* 拳（略微前移，别把施术者本人整个盖住） */
        const fs = 0.46 + 0.60 * level;
        const fx = ax + Math.cos(aim) * 13, fy = ay + Math.sin(aim) * 13;
        h += fistMarkup(fx, fy, aim, fs, level, 1);

        /* 瞄准线 + 准星（V3.4 老板口径「移到 2 号圆圈却在 5 号」：旧版按锥深放在形状最深处——
           demo 自由角度的遗产；游戏里瞄准=锁格，圆圈钉在锁定格中心。未瞄准=全屏兜底时不画（凸包已罩全场）） */
        const aimCell = (APP.aimCellIndex || 0) >= 1 ? g.cells['e' + APP.aimCellIndex] : null;
        if (aimCell) {
            h += '<line x1="' + (ax + Math.cos(aim) * 40).toFixed(1) + '" y1="' + (ay + Math.sin(aim) * 40).toFixed(1) + '" x2="' + aimCell.x.toFixed(1) + '" y2="' + aimCell.y.toFixed(1) + '" stroke="rgba(255,220,170,' + (0.16 + 0.32 * level).toFixed(3) + ')" stroke-width="1.2" stroke-dasharray="4 8"/>';
            const rr2 = Math.min(aimCell.w, aimCell.h) * (0.58 + 0.10 * level);
            h += '<circle cx="' + aimCell.x.toFixed(1) + '" cy="' + aimCell.y.toFixed(1) + '" r="' + rr2.toFixed(1) + '" fill="none" stroke="rgba(255,120,50,' + (0.55 + 0.45 * level).toFixed(3) + ')" stroke-width="' + (1.6 + 0.8 * level).toFixed(1) + '"/>';
            /* 四向刻度：准星感 */
            const t1 = rr2 * 0.62, t2 = rr2 * 1.24;
            [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(v => {
                h += '<line x1="' + (aimCell.x + v[0] * t1).toFixed(1) + '" y1="' + (aimCell.y + v[1] * t1).toFixed(1) + '" x2="' + (aimCell.x + v[0] * t2).toFixed(1) + '" y2="' + (aimCell.y + v[1] * t2).toFixed(1) + '" stroke="rgba(255,120,50,' + (0.55 + 0.45 * level).toFixed(3) + ')" stroke-width="1.4" stroke-linecap="round"/>';
            });
        }

        svg.innerHTML = h;
    }

    /* ---------- 爆发段（drawBurstNew 逐字；伤害数字已换真值） ---------- */
    function drawBurstNew(tb) {
        const g = S.geo, ap = g.apex, ax = ap.x, ay = ap.y, aim = S.aim;
        const ha0 = hitHalfAngle(APP.aimCellIndex || 0, aim);
        const level = S.level;
        let h = '';

        if (tb < 480) {
            const p = Math.min(1, tb / 210), e = easeOut(p);
            const dist = visR(aim) * 0.50 * e;
            const fs = (0.46 + 0.60 * level) * (1 + 0.80 * e);
            for (let i = 3; i >= 1; i--) {
                const d2 = dist - i * 18; if (d2 < -24) continue;
                h += fistGhost(ax + Math.cos(aim) * d2, ay + Math.sin(aim) * d2, fs * (1 - 0.10 * i), 0.20 - 0.05 * i);
            }
            const fade = tb < 300 ? 1 : Math.max(0, 1 - (tb - 300) / 160);
            h += fistMarkup(ax + Math.cos(aim) * dist, ay + Math.sin(aim) * dist, aim, fs, 1, fade);
        }

        const Rv = visR(aim);
        const teleFull = telegraphPoly(APP.aimCellIndex || 0, 5);
        if (tb > 240 && tb < 2200) {
            const op = clamp(1 - (tb - 240) / 1960, 0, 1) * 0.30;
            h += '<path d="' + polyPath(scalePoly(teleFull, ap, 0.97)) + '" fill="rgba(86,32,12,' + op.toFixed(3) + ')"/>';
        }

        if (tb < 1250) {
            const p = Math.min(1, Math.max(0, (tb - 70)) / 260);
            const e = easeOut(p);
            const sc = 0.22 + 0.86 * e;
            const poly = scalePoly(teleFull, ap, sc);
            const op = clamp(1 - tb / 1250, 0, 1);
            const reach = Rv * sc;
            h += '<defs><radialGradient id="scG' + U + '" gradientUnits="userSpaceOnUse" cx="' + ax + '" cy="' + ay + '" r="' + reach.toFixed(1) + '">' +
                '<stop offset="0%" stop-color="rgba(255,255,255,' + (0.95 * op).toFixed(3) + ')"/>' +
                '<stop offset="26%" stop-color="rgba(255,' + Math.round(200 + 45 * level) + ',90,' + (0.82 * op).toFixed(3) + ')"/>' +
                '<stop offset="68%" stop-color="rgba(255,130,35,' + (0.58 * op).toFixed(3) + ')"/>' +
                '<stop offset="100%" stop-color="rgba(255,80,10,0)"/>' +
                '</radialGradient></defs>';
            h += '<path d="' + polyPath(poly) + '" fill="url(#scG' + U + ')"/>';
            const arcT = clamp(1 - tb / 900, 0, 1);
            if (arcT > 0) {
                h += '<path d="' + polyPath(poly) + '" fill="none" stroke="rgba(255,255,255,' + (0.92 * arcT).toFixed(3) + ')" stroke-width="' + (2.5 + 3.2 * level).toFixed(1) + '" stroke-linejoin="round"/>';
            }
        }

        if (tb < 2000 && S.coneCracks.length) {
            const op = clamp(1 - (tb - 1300) / 700, 0, 1);
            for (const cr of S.coneCracks) {
                const pts = cr.pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
                h += '<polyline points="' + pts + '" fill="none" stroke="rgba(52,18,4,' + (0.5 * op).toFixed(3) + ')" stroke-width="' + (cr.w * 1.2).toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round"/>';
                h += '<polyline points="' + pts + '" fill="none" stroke="rgba(255,196,120,' + (0.8 * op).toFixed(3) + ')" stroke-width="' + (cr.w * 0.35).toFixed(2) + '" stroke-linecap="round" stroke-linejoin="round"/>';
            }
        }

        if (tb < 1000) {
            for (const p of S.debris) {
                const lt = tb - p.dly; if (lt < 0 || lt > 900) continue;
                const t = lt / 1000, q = lt / 900;
                const x = p.x + p.vx * t;
                const y = p.y + p.vy * t + 0.5 * 900 * t * t;
                h += '<rect x="' + (x - 2.2).toFixed(1) + '" y="' + (y - 2.2).toFixed(1) + '" width="4.4" height="4.4" fill="' + p.c + '" opacity="' + (1 - q).toFixed(2) + '" transform="rotate(' + (p.rot + p.spin * t).toFixed(0) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')"/>';
            }
        }

        if (tb < 260) {
            const op = clamp(1 - tb / 260, 0, 1);
            for (let i = 0; i < 16; i++) {
                const a = aim + (i / 15 * 2 - 1) * ha0 * 1.05 + (i % 2 ? 0.025 : -0.025);
                const r1 = 18, r2 = 42 + (i % 5) * 26 + 70 * op;
                h += '<line x1="' + (ax + Math.cos(a) * r1).toFixed(1) + '" y1="' + (ay + Math.sin(a) * r1).toFixed(1) + '" x2="' + (ax + Math.cos(a) * r2).toFixed(1) + '" y2="' + (ay + Math.sin(a) * r2).toFixed(1) + '" stroke="rgba(255,255,255,' + (0.5 * op).toFixed(3) + ')" stroke-width="1.6" stroke-linecap="round"/>';
            }
        }

        if (tb > 130 && tb < 2000) {
            for (let i = 0; i < 18; i++) {
                const p = ((tb - 130) + i * 95) / 1870; if (p < 0 || p >= 1) continue;
                const a = aim + ((((i * 37) % 100) / 100) * 2 - 1) * ha0;
                const r = Rv * (0.22 + ((i * 53) % 100) / 100 * 0.72);
                const x = ax + Math.cos(a) * r + Math.sin(p * 7 + i) * 7;
                const y = ay + Math.sin(a) * r - p * 52;
                h += '<circle cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="' + (2.8 * (1 - p)).toFixed(2) + '" fill="rgba(255,' + Math.round(180 - 110 * p) + ',70,' + (0.8 * (1 - p)).toFixed(3) + ')"/>';
            }
        }

        if (tb < 1300) {
            const q = Math.min(1, tb / 1300);
            let op, sc, sk;
            if (q < 0.14) { const u = q / 0.14; op = u; sc = 0.5 + 0.8 * u; sk = -8 * u; }
            else if (q < 0.55) { const u = (q - 0.14) / 0.41; op = 1; sc = 1.3; sk = -8 - 4 * u; }
            else { const u = (q - 0.55) / 0.45; op = 1 - u * 0.95; sc = 1.3 - 0.12 * u; sk = -12; }
            const wx = ax + Math.cos(aim) * (Rv * 0.34), wy = ay + Math.sin(aim) * (Rv * 0.34) - 6;
            h += '<text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-size="' + (32 + 14 * level).toFixed(0) + '" font-weight="900" fill="#fff6dd" stroke="#8f1c04" stroke-width="2.6" paint-order="stroke" style="opacity:' + op.toFixed(3) + '" transform="translate(' + wx.toFixed(1) + ',' + wy.toFixed(1) + ') rotate(' + sk.toFixed(1) + ') scale(' + sc.toFixed(3) + ')">轰</text>';
            h += '<text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-size="' + (32 + 14 * level).toFixed(0) + '" font-weight="900" fill="none" stroke="rgba(255,140,40,' + (op * 0.5).toFixed(3) + ')" stroke-width="1.6" style="opacity:' + (op * 0.7).toFixed(3) + '" transform="translate(' + (wx + 4).toFixed(1) + ',' + (wy + 3).toFixed(1) + ') rotate(' + sk.toFixed(1) + ') scale(' + (sc * 1.08).toFixed(3) + ')">轰</text>';
        }

        /* 8) 伤害数字（真值：dmg 由 release() 按引擎公式算好挂进 S.hits） */
        for (const hit of S.hits) {
            const lt = tb - hit.dly; if (lt < 0) continue;
            const q = Math.min(1, lt / 900);
            const dy = -40 * easeOut(q);
            h += '<text x="' + hit.c.x.toFixed(1) + '" y="' + (hit.c.y + dy).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="' + (14 + 5 * hit.f).toFixed(0) + '" font-weight="900" fill="' + (hit.f > 0.7 ? '#fff2cf' : '#ffcda0') + '" stroke="rgba(110,18,0,.92)" stroke-width="2.6" paint-order="stroke" style="opacity:' + (1 - q * q).toFixed(3) + '">' + hit.dmg + '</text>';
        }

        svg.innerHTML = h;
    }

    /* ---------- 格子级反馈（逐字） ---------- */
    function halfAng(level) { return lerp(0.40 * S.geo.fullHalf, S.geo.fullHalf, level); }

    // 形状全格（老板 2026-10-19 口径：预警范围按九位九形画全，不能因为格子里没人就不覆盖）
    function shapeCellsAt(cellIndex) {
        if (cellIndex === undefined || !S.geo) return [];
        const out = [];
        for (const pos of hitShapeOf(cellIndex)) {
            const c = S.geo.cells['e' + pos];
            if (c) out.push(c);
        }
        return out;
    }
    // 实际命中（伤害数字/击退只对有人的格；demo v26 的「预警==命中」旧口径在 V3.3 拆开）
    function hitCellsAt(cellIndex) {
        return shapeCellsAt(cellIndex).filter(c => c.unit);
    }
    function hitHalfAngle(cellIndex, aim) {
        const g = S.geo, cs = shapeCellsAt(cellIndex);
        if (!cs.length) return 0.30;
        let m = 0.10;
        for (const c of cs) {
            let d = Math.atan2(c.y - g.apex.y, c.x - g.apex.x) - aim;
            while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
            if (Math.abs(d) > m) m = Math.abs(d);
        }
        return m * 1.10;
    }
    function telegraphPoly(cellIndex, pad) {
        const g = S.geo, pts = [{ x: g.apex.x, y: g.apex.y }];
        for (const c of shapeCellsAt(cellIndex)) {
            const hw = c.w / 2 + pad, hh = c.h / 2 + pad;
            pts.push({ x: c.x - hw, y: c.y - hh }, { x: c.x + hw, y: c.y - hh }, { x: c.x + hw, y: c.y + hh }, { x: c.x - hw, y: c.y + hh });
        }
        return hull(pts);
    }

    function chargeCellFx(level) {
        const g = S.geo; if (!g) return;
        const cu = cell.a2.querySelector('.cu');
        if (cu) {
            const back = 7 * level;
            const jit = level >= 0.90 ? (Math.random() - 0.5) * 2.0 * ((level - 0.90) / 0.10) : 0;
            const ax2 = Math.cos(S.aim), ay2 = Math.sin(S.aim);
            cu.style.transform = 'translate(' + (-ax2 * back + jit).toFixed(2) + 'px,' + (-ay2 * back + jit * 0.5).toFixed(2) + 'px) scale(' + (1 - 0.05 * level).toFixed(3) + ')';
        }
        cell.a2.style.boxShadow = 'inset 0 0 ' + (10 + 18 * level).toFixed(0) + 'px ' + (2 + 5 * level).toFixed(0) + 'px rgba(255,' + Math.round(120 + 100 * level) + ',40,' + (0.25 + 0.5 * level).toFixed(3) + ')';
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 110);
        for (const c of shapeCellsAt(APP.aimCellIndex || 0)) {
            const el = cell['e' + c.pos]; if (!el) continue;
            el.style.boxShadow = 'inset 0 0 13px 2px rgba(255,70,30,' + (0.36 + 0.52 * level * (0.6 + 0.4 * pulse)).toFixed(3) + ')';
            el.style.backgroundColor = 'rgba(255,90,40,' + (0.05 + 0.15 * level).toFixed(3) + ')';
        }
    }

    function burstCellFx(tb) {
        for (const hit of S.hits) {
            const el = cell['e' + hit.pos]; if (!el) continue;
            const cu = el.querySelector('.cu');
            const lt = tb - hit.dly; if (lt < 0) continue;
            if (lt < 150) {
                el.style.boxShadow = 'inset 0 0 20px 7px rgba(255,255,255,' + (0.95 * (1 - lt / 150)).toFixed(3) + ')';
            } else if (lt < 560) {
                el.style.boxShadow = 'inset 0 0 13px 4px rgba(255,110,40,' + (0.72 * (1 - (lt - 150) / 410)).toFixed(3) + ')';
            }
            if (cu) {
                const kb = (10 + 34 * S.level) * hit.f;
                let back;
                if (lt < 190) back = kb * easeOut(lt / 190);
                else if (lt < 320) back = kb;
                else back = kb * (1 - Math.min(1, (lt - 320) / 440));
                const sh = lt < 620 ? (Math.random() - 0.5) * 2 * 5.0 * (1 - lt / 620) : 0;
                cu.style.transform = 'translate(' + (hit.ux * back + sh).toFixed(2) + 'px,' + (hit.uy * back + sh * 0.6).toFixed(2) + 'px) rotate(' + (hit.spin * back * 0.06).toFixed(2) + 'deg)';
            }
        }
    }

    function shake(ms, amp) {
        if (ms > 0) {
            const m = amp * (1 - ms / 520);
            bf.style.transform = 'translate(' + ((Math.random() - 0.5) * 2 * m).toFixed(2) + 'px,' + ((Math.random() - 0.5) * 2 * m).toFixed(2) + 'px)';
        } else bf.style.transform = '';
    }

    /* ---------- 阶段驱动（逐字，new 分支） ---------- */
    function frameCharge(el, level) {
        resetCells();
        drawChargeNew(el, level);
        chargeCellFx(level);
        world.style.filter = 'saturate(' + (1 - 0.5 * level).toFixed(3) + ') brightness(' + (1 - 0.12 * level).toFixed(3) + ')';
        vig.style.opacity = (0.25 + 0.6 * level).toFixed(3);
    }
    function frameBurst(tb) {
        resetCells();
        drawBurstNew(tb);
        burstCellFx(tb);
        world.style.filter = 'none';
        vig.style.opacity = Math.max(0, 0.85 - tb / 620).toFixed(3);
        shake(tb < 700 ? tb : 0, 5 + 11 * S.level);
    }
    function frameVamp(tb) {
        /* 吸血尾巴（demo 之外的游戏信息，轻量：施术者格绿光 + ❤+N 上浮） */
        resetCells();
        cell.a2.style.boxShadow = 'inset 0 0 16px 4px rgba(80,220,130,' + (0.55 * (1 - tb / VAMP_MS)).toFixed(3) + ')';
        const g = S.geo;
        const p = Math.min(1, tb / VAMP_MS);
        svg.innerHTML = '<text x="' + g.apex.x.toFixed(1) + '" y="' + (g.apex.y - 18 - 34 * easeOut(p)).toFixed(1) + '" text-anchor="middle" dominant-baseline="central" font-size="22" font-weight="900" fill="#9ff0b0" stroke="rgba(6,40,16,.92)" stroke-width="2.4" paint-order="stroke" style="opacity:' + (1 - p * p).toFixed(3) + '">🩸+' + S.vamp + '</text>';
    }
    function reset() {
        resetCells();
        svg.innerHTML = '';
        bf.style.transform = '';
        world.style.filter = 'none';
        vig.style.opacity = 0;
        S.hits = []; S.coneCracks = []; S.debris = [];
    }

    /* 释放（v29.1：0=全屏以敌阵有人格中心为基准；伤害真值按引擎公式） */
    function release(level, cellIndex, dmgInfo) {
        const g = S.geo; if (!g) return;
        cellIndex = cellIndex || 0;
        let aimCell = g.cells['e' + cellIndex];
        if (!aimCell) {
            let sx = 0, sy = 0, n = 0;
            for (let p = 1; p <= 9; p++) { const c = g.cells['e' + p]; if (c && c.unit) { sx += c.x; sy += c.y; n++; } }
            if (!n) return;
            aimCell = { x: sx / n, y: sy / n };
        }
        S.aim = Math.atan2(aimCell.y - g.apex.y, aimCell.x - g.apex.x);
        const hits = [];
        for (const c of hitCellsAt(cellIndex)) {
            if (!c.unit) continue;
            const vx = c.x - g.apex.x, vy = c.y - g.apex.y;
            const dist = Math.hypot(vx, vy) || 1;
            const info = (dmgInfo && dmgInfo[c.pos]) || { dmg: 0, tier: 'far' };
            hits.push({
                pos: c.pos, c: c, ux: vx / dist, uy: vy / dist,
                spin: (Math.random() * 2 - 1) * 30,
                f: TIER_F[info.tier] ?? 0.72,
                dmg: info.dmg,
                dly: dist * 0.10
            });
        }
        S.hits = hits;
        const ha = hitHalfAngle(cellIndex, S.aim);
        const reach = Math.max(80, visR(S.aim, cellIndex));
        S.coneCracks = genConeCracks(g.apex, S.aim, ha, reach, 4242);
        S.debris = genDebris(g.apex, S.aim, ha, reach, 9911);
    }

    return { S: S, measure: measure, frameCharge: frameCharge, frameBurst: frameBurst, frameVamp: frameVamp, reset: reset, release: release, bf: bf };
}

/* ================= 五、入口 ================= */
function tierName(l) {
    if (l < 0.30) return '蓄 势';
    if (l < 0.62) return '聚 力';
    if (l < 0.92) return '蓄 猛';
    return '极 限';
}

export function showHanlisaAim(c, hls, payload, resolve) {
    // 79 每次弹出前先清「已演」标记：防上一发残留污染本次判断
    //   （上一发 79 演完后 93 被快进跳过，标记会残留 true；若本次不弹 79 直接演 93，会误读残留）
    try { GlobalStore.set('hlsAimPlayedThisTurn', false); } catch (e) { /* noop */ }
    const enemies = (payload && payload.enemies) || [];
    const allies = (payload && payload.allies) || [];

    // N 与分档参数（与 modules/27 同源）
    // 无兜底：params 取不到/字段缺失一律报错，不静默按旧口径算
    //   （旧版 `|| {}` + dmgMapFor 里的字面量兜底会让 UI 显示与引擎结算脱钩且无声）
    // 但**不能直接抛**：本函数是 player/49 await 的 Promise 制造者，抛出后 resolve 永不调用 → 战斗卡死。
    // 故：显式 console.error 报出缺失字段 + 立刻 resolve「未瞄准」，由引擎侧按列穿深结算（modules/319 有真值路径）。
    // 2026-11-17 老板拍板：预检键同步 colDen/vampPct（fullDen/vampDiv 已废）
    const xl = getSkillParams('寒离飒', 'xuLi');
    if (!xl || !xl.tierDen || xl.eightDen == null || !xl.rowDen || xl.vampPct == null || xl.shieldPct == null || !xl.hitShapes) {
        console.error('[蓄意轰拳] 缺技能参数: 寒离飒.xuLi（tierDen/eightDen/rowDen/vampPct/shieldPct/hitShapes）——瞄准窗口中止，走引擎兜底',
            { got: xl ? Object.keys(xl) : null });
        resolve({ aim: 0, holdMs: 0 });
        return;
    }
    if (xl.recentRounds == null) throw new Error('缺技能参数: 寒离飒.xuLi.recentRounds');
    // 与 modules/319 结算同口径：窗口取 recentRounds（不是固定 3）、且必含蓄力期额外基数 _hlsExtraBonus
    const buckets = Array.isArray(hls.state._hlsTaken) ? hls.state._hlsTaken.slice(-xl.recentRounds) : [];
    const N = Math.floor(buckets.reduce((s, v) => s + (v || 0), 0) + (hls.state._hlsExtraBonus || 0));

    // 阵容（图标/分档色从战场活格现查）
    const ENEMY = {}, ALLY = {};
    enemies.forEach(u => { const look = liveLook('enemyGrid', u.pos); ENEMY[u.pos] = { icon: look.icon, name: u.name, tier: look.tier, atk: u.atk, def: u.def, hp: u.hp, max: u.maxHp }; });
    allies.forEach(u => { const look = liveLook('allyGrid', u.pos); ALLY[u.pos] = { icon: look.icon, name: u.name, tier: look.tier, atk: u.atk, def: u.def, hp: u.hp, max: u.maxHp }; });
    // 施术者恒在 ally 2 号位（demo 的 apex 依赖 cell.a2）
    if (!ALLY[2]) {
        const look = liveLook('allyGrid', 2);
        ALLY[2] = { icon: look.icon !== '⚔️' ? look.icon : '👊', name: hls.name, tier: look.tier, atk: Math.round(hls.atk || 0), def: Math.round(hls.def || 0), hp: hls.hp, max: hls.maxHp };
    }
    const enemyOrder = liveOrder('enemyGrid', [7, 8, 9, 4, 5, 6, 1, 2, 3]);
    const allyOrder = liveOrder('allyGrid', [1, 2, 3, 4, 5, 6, 7, 8, 9]);

    // —— overlay DOM：demo 舞台样式逐条照搬（选择器加 #hlsAimOv 前缀防外溢）——
    const overlay = document.createElement('div');
    overlay.id = 'hlsAimOv';
    overlay.setAttribute('data-fx', 'temporary');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:10020;font-family:\'Segoe UI\', monospace;color:#333;user-select:none;-webkit-user-select:none;opacity:0;transition:opacity .22s;';
    const style = document.createElement('style');
    style.textContent = `
#hlsAimOv{ --c-brown:#5c4033; --c-brown-border:#8b7355; --c-tan:#b8a88a; --c-parchment:#f5f0e0; --c-panel:#fdf5e6;
  --c-ming-blue:#1e6bb8; --c-sect-orange:#d2691e; --c-danger:#c0392b; --c-green:#2e7d32; --c-dark:#1a1a2e;
  display:flex; flex-direction:column; justify-content:center; align-items:center;
  background:radial-gradient(ellipse 120% 90% at 50% 42%, #2b1d0e 0%, #17100a 55%, #0b0705 100%); }
#hlsAimOv * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; -webkit-touch-callout: none; }
#hlsAimOv .hlsAimTitle { font-size:17px; font-weight:900; color:#ffd27a; text-align:center; margin:0 0 8px;
  letter-spacing:6px; text-shadow:0 0 14px rgba(255,150,40,.75), 0 2px 3px #000; }
/* 舞台卡：黑幕中央的米色战场卡（老板口径「战场外面太空→做成黑幕」） */
#hlsAimOv .battlefield { flex: 0 0 42.5vh; flex: 0 0 42.5dvh; display: flex; flex-direction: column; justify-content: flex-start; gap: 2px; padding: 6px 8px 8px; position: relative; touch-action: none; width: 100%; max-width: 520px;
  background: var(--c-parchment); border: 3px solid var(--c-brown-border); border-radius: 14px;
  box-shadow: 0 0 46px rgba(255,170,70,.28), 0 18px 50px rgba(0,0,0,.85), inset 0 0 22px rgba(92,64,51,.18); }
#hlsAimOv .world { flex: 1; display: flex; flex-direction: column; justify-content: flex-start; gap: 2px; min-height: 0; will-change: filter; }
#hlsAimOv .team-row { display: flex; align-items: center; gap: 4px; flex: 1; max-width: 500px; margin: 0 auto; width: 100%; min-width: 0; }
#hlsAimOv .team-label { writing-mode: vertical-lr; font-weight: bold; font-size: 13px; width: 18px; text-align: center; }
#hlsAimOv .camp-side { display: flex; flex-direction: column; align-items: center; gap: 3px; width: 18px; flex-shrink: 0; }
/* 手机窄屏（360~430px）：1fr 列的自动最小宽度=内容最小宽度，任一格内容偏宽就会顶开整列。
   min-width:0 让三列严格等分并允许内容收缩，绝不再把第三列挤出卡面。 */
#hlsAimOv .grid { display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(3, 6.2vh); grid-template-rows: repeat(3, 6.2dvh); gap: 2px; flex: 1; min-width: 0; background: #d9d0b5; padding: 3px; border-radius: 6px; }
#hlsAimOv .cell { background: #e8e6e0; border: 2px solid #bbb; border-radius: 5px; padding: 2px 4px; display: flex; align-items: center; overflow: visible; position: relative; min-width: 0; }
#hlsAimOv .cell-icon { font-size: 13px; width: 14px; text-align: center; flex-shrink: 0; }
#hlsAimOv .cell-info { flex: 1; display: flex; flex-direction: column; justify-content: center; overflow: hidden; min-width: 0; }
#hlsAimOv .cell-name { font-weight: bold; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 9px; }
#hlsAimOv .cell-stats { font-size: 7px; color: #555; display: flex; flex-wrap: wrap; gap: 2px; min-width: 0; overflow: hidden; }
#hlsAimOv .hp-bar-wrap { width: 8px; height: 100%; background: #ccc; border-radius: 3px; flex-shrink: 0; align-self: stretch; position: relative; }
#hlsAimOv .hp-bar-inner { position: absolute; bottom: 0; width: 100%; border-radius: 3px; }
#hlsAimOv .cell-name.name-blue { color: #2e6fb7; } #hlsAimOv .cell-name.name-purple { color: #8e44ad; } #hlsAimOv .cell-name.name-gold { color: #b8860b; } #hlsAimOv .cell-name.name-red { color: #ff3b30; }
#hlsAimOv .hp-text-green { color: #2e7d32; } #hlsAimOv .hp-text-orange { color: #d2691e; } #hlsAimOv .hp-text-red { color: #c0392b; }
#hlsAimOv .cu { display: flex; align-items: center; gap: 4px; width: 100%; min-width: 0; will-change: transform; }
#hlsAimOv .fxLayer { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; z-index: 5; }
#hlsAimOv .vig { position: absolute; inset: 0; pointer-events: none; z-index: 4; opacity: 0;
  background: radial-gradient(ellipse 58% 52% at 50% 74%, rgba(0,0,0,0) 0%, rgba(0,0,0,0) 34%, rgba(14,5,2,0.5) 76%, rgba(8,2,0,0.9) 100%); }
#hlsAimOv .flash { position: fixed; inset: 0; pointer-events: none; z-index: 9999; opacity: 0; background: #fff; }
/* HUD：demo 同款（橙色发光档位名 + 130px 渐变条），类名沿用本文件的 hudTier/hudPct/hudBarWrap/hudBar */
#hlsAimOv .hud { position: absolute; left: 0; right: 0; top: 4px; z-index: 6; text-align: center; pointer-events: none; opacity: 0; transition: opacity .1s; }
#hlsAimOv .hudTier { display: block; font-size: 12px; font-weight: 900; letter-spacing: 3px; color: #ff8a3d; text-shadow: 0 0 9px rgba(255,90,20,.95), 0 1px 2px #000; }
#hlsAimOv .hudPct { display: block; font-size: 9px; color: #ffd9b0; text-shadow: 0 1px 2px #000; margin-top: 1px; }
#hlsAimOv .hudBarWrap { width: 130px; height: 4px; margin: 3px auto 0; background: rgba(0,0,0,.5); border-radius: 3px; overflow: hidden; }
#hlsAimOv .hudBar { display: block; height: 100%; width: 0%; background: linear-gradient(90deg, #ffd36e, #ff6a1e, #ff2d0d); }
/* 解说（老板口径：挪出战场、字大、上色——黑幕上金橙发光字） */
#hlsAimOv .hint { width:100%; max-width:520px; text-align:center; font-size:14.5px; font-weight:700; color:#ffcf8a; margin-top:10px;
  letter-spacing:1px; text-shadow:0 0 10px rgba(255,140,40,.55), 0 2px 3px #000; }
/* 跳过：照抄 fx/85 闪避子弹时间格式（右下角、斜放 -30°、半透明白大字） */
#hlsAimOv .hlsAimSkip { position:absolute; bottom:12%; right:8%; z-index:8; color:rgba(255,255,255,0.7);
  font-size:18px; font-weight:bold; cursor:pointer; line-height:1; letter-spacing:2px;
  transform:rotate(-30deg); background:none; border:none; padding:8px; font-family:inherit; }
/* 进场引导：施术者格上的金色拳头（老板口径「进去先给个拳头 logo 才知道点哪」） */
#hlsAimOv .fistGuide { position:absolute; z-index:7; pointer-events:none; display:flex; flex-direction:column; align-items:center; transform:translate(-50%,-50%); }
#hlsAimOv .fistGuide .fgIcon { font-size:40px; line-height:1; filter:drop-shadow(0 0 10px rgba(255,190,70,.95)) drop-shadow(0 2px 3px rgba(0,0,0,.6));
  animation: hlsFistFloat 1.15s ease-in-out infinite; }
#hlsAimOv .fistGuide .fgRing { position:absolute; top:50%; left:50%; width:74px; height:74px; margin:-37px 0 0 -37px; border-radius:50%;
  border:3px solid rgba(255,196,80,.85); box-shadow:0 0 18px rgba(255,160,50,.7), inset 0 0 12px rgba(255,160,50,.4);
  animation: hlsFistRing 1.15s ease-out infinite; }
#hlsAimOv .fistGuide .fgText { margin-top:6px; font-size:12px; font-weight:900; color:#fff3d6; white-space:nowrap;
  padding:2px 7px; border-radius:9px; background:rgba(24,12,2,.78); border:1px solid rgba(255,196,80,.55);
  text-shadow:0 0 8px rgba(255,140,40,.8), 0 1px 2px #000; animation: hlsFistFloat 1.15s ease-in-out infinite; }
@keyframes hlsFistFloat { 0%,100% { transform:translateY(0); } 50% { transform:translateY(-7px); } }
@keyframes hlsFistRing { 0% { transform:scale(.72); opacity:.95; } 100% { transform:scale(1.32); opacity:0; } }
#hlsAimOv .team-label.orange { color: var(--c-sect-orange); } #hlsAimOv .team-label.blue { color: var(--c-ming-blue); }
`;
    overlay.appendChild(style);

    const title = document.createElement('div');
    title.className = 'hlsAimTitle';
    title.textContent = '👊 蓄意轰拳';
    overlay.appendChild(title);

    const bf = document.createElement('div');
    bf.className = 'battlefield';
    const world = document.createElement('div');
    world.className = 'world';
    const mkRow = (label, cls, gridId, order, map) => {
        const row = document.createElement('div');
        row.className = 'team-row';
        const side = document.createElement('div');
        side.className = 'camp-side';
        const lab = document.createElement('span');
        lab.className = 'team-label ' + cls;
        lab.textContent = label;
        side.appendChild(lab);
        row.appendChild(side);
        const grid = document.createElement('div');
        grid.className = 'grid';
        grid.id = gridId;
        order.forEach(pos => {
            const d = document.createElement('div');
            const u = map[pos];
            d.className = u ? 'cell occupied' : 'cell';
            d.dataset.pos = pos;
            if (u) d.innerHTML = cardHtml(u);
            grid.appendChild(d);
        });
        row.appendChild(grid);
        return row;
    };
    world.appendChild(mkRow('六大派', 'orange', 'hlsAimEg', enemyOrder, ENEMY));
    world.appendChild(mkRow('明 教', 'blue', 'hlsAimAg', allyOrder, ALLY));
    bf.appendChild(world);
    const vig = document.createElement('div');
    vig.className = 'vig';
    bf.appendChild(vig);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'fxLayer');
    bf.appendChild(svg);
    const hud = document.createElement('div');
    hud.className = 'hud';
    hud.innerHTML = '<span class="hudTier">蓄 势</span><span class="hudPct">0%</span><div class="hudBarWrap"><div class="hudBar"></div></div>';
    bf.appendChild(hud);
    // 进场引导：施术者格上的金色拳头（老板口径「进去先给个拳头 logo，不然不知道点哪」；startCharge 即隐）
    const fistGuide = document.createElement('div');
    fistGuide.className = 'fistGuide';
    fistGuide.innerHTML = '<div class="fgRing"></div><div class="fgIcon">👊</div><div class="fgText">按住这里蓄力</div>';
    bf.appendChild(fistGuide);
    overlay.appendChild(bf);

    // 解说：战场卡下方（老板口径「挡到战场了，往下挪、字大点、上色」）
    const hint = document.createElement('div');
    hint.className = 'hint';
    hint.textContent = '按住拳头蓄力 · 拖到敌格瞄准 · 松手轰出';
    overlay.appendChild(hint);

    // 白闪层（demo #flash：爆发瞬间 0.88 全屏白，~190ms 衰减——震撼感的大头，V3.1 补上）
    const flashEl = document.createElement('div');
    flashEl.className = 'flash';
    overlay.appendChild(flashEl);

    // 跳过：fx/85 闪避子弹时间同款（右下角斜放半透明白字）
    const skipBtn = document.createElement('button');
    skipBtn.className = 'hlsAimSkip';
    skipBtn.textContent = '跳过';
    overlay.appendChild(skipBtn);

    document.body.appendChild(overlay);

    const hudTier = hud.querySelector('.hudTier'), hudPct = hud.querySelector('.hudPct'), hudBar = hud.querySelector('.hudBar');
    function updateHud(l) {
        hud.style.opacity = l > 0.02 ? 1 : 0;
        hudTier.textContent = tierName(l);
        hudPct.textContent = Math.round(l * 100) + '%';
        hudBar.style.width = (l * 100).toFixed(0) + '%';
    }

    /* —— 驱动状态（demo APP 的 overlay 版；先建再传给 makeStage——hitCellsAt 等运行期读它）—— */
    const APP = { state: 'idle', t0: 0, level: 0, aim: -Math.PI / 2, burstStart: 0, releaseLevel: 0, aimCellIndex: 0 };
    let raf = 0, holding = false, done = false, holdStart = 0, timeoutId = 0;

    const stage = makeStage({ bf, world, svg, eg: document.getElementById('hlsAimEg'), ag: document.getElementById('hlsAimAg'), vig, ENEMY, APP });
    stage.measure();

    // 引导拳头定位：施术者（ally 2 号格）中心（fx 层规矩：现查 rect，不缓存引用）
    function positionGuide() {
        const a2 = bf.querySelector('#hlsAimAg [data-pos="2"]');
        if (!a2) { fistGuide.style.display = 'none'; return; }
        const r = a2.getBoundingClientRect(), b = bf.getBoundingClientRect();
        fistGuide.style.left = (r.left - b.left + r.width / 2) + 'px';
        fistGuide.style.top = (r.top - b.top + r.height / 2 - 8) + 'px';
    }
    positionGuide();

    function tick() {
        const now = performance.now();
        if (APP.state === 'charge') {
            const el = now - APP.t0;
            const lvl = Math.min(1, el / CHARGE_MAX);
            APP.level = lvl;
            stage.S.level = lvl; stage.S.aim = APP.aim;
            stage.frameCharge(el, lvl);
            updateHud(lvl);
            if (_chargeSfx) _chargeSfx.setLevel(lvl);   // 轰鸣随蓄力变急变亮
        } else if (APP.state === 'burst') {
            const tb = now - APP.burstStart;
            if (tb > BURST_MS) {
                APP.state = 'vamp'; APP.burstStart = now;
                raf = requestAnimationFrame(tick);
                return;
            }
            stage.frameBurst(tb);
            flashEl.style.opacity = tb < 55 ? 0.88 : Math.max(0, 0.88 * (1 - (tb - 55) / 135)).toFixed(3);   // demo renderBurst 原行
        } else if (APP.state === 'vamp') {
            const tb = now - APP.burstStart;
            if (tb > VAMP_MS) { finish(); return; }
            stage.frameVamp(tb);
        }
        raf = requestAnimationFrame(tick);
    }

    function startCharge() {
        stage.reset();
        stage.measure();
        fistGuide.style.display = 'none';   // 引导拳头功成身退
        chargeSfxStart();                    // 蓄力轰鸣起音（V3.5）
        APP.state = 'charge';
        APP.t0 = performance.now();
        APP.level = 0;
        APP.aim = -Math.PI / 2;
        stage.S.aim = APP.aim;
        flashEl.style.opacity = 0;
        updateHud(0);
        hint.textContent = '蓄力中… 拖动瞄准，松手轰出';
        if (!raf) raf = requestAnimationFrame(tick);
    }

    function doRelease() {
        APP.state = 'burst';
        APP.burstStart = performance.now();
        chargeSfxStop();
        boomSfx(APP.level);                 // 轰出重低音（V3.5）
        APP.releaseLevel = APP.level;
        stage.S.level = APP.level;
        stage.S.aim = APP.aim;
        stage.release(APP.level, APP.aimCellIndex, dmgMapFor(APP.aimCellIndex || 0, N, xl, enemies, hls));
        // 吸血真值（与 modules/319 同公式：总伤 10% 封顶缺失生命；真实吸血不走抑疗打折，预览同口径）
        const total = stage.S.hits.reduce((s, h) => s + (h.dmg || 0), 0);
        const vampPct = xl.vampPct;
        if (vampPct == null) throw new Error('缺技能参数: 寒离飒.xuLi.vampPct');
        stage.S.vamp = (total > 0 && vampPct > 0) ? Math.min(Math.floor(total * vampPct), Math.max(0, hls.maxHp - hls.hp)) : 0;
        updateHud(APP.level);
    }

    /* —— 瞄准判定（demo aimFromPointer v29 逐字）—— */
    function aimFromPointer(ev) {
        const b = bf.getBoundingClientRect();
        const px = ev.clientX - b.left, py = ev.clientY - b.top;
        const ap = stage.S.geo ? stage.S.geo.apex : { x: b.width / 2, y: b.height * 0.8 };
        const dx = px - ap.x, dy = py - ap.y;
        const setNoAim = () => {
            APP.aimCellIndex = 0;
            hint.textContent = '未瞄准 → 全屏 9 格（松手轰全场）';
        };
        if (Math.hypot(dx, dy) < 26) { setNoAim(); return; }
        if (dy > -8) { setNoAim(); return; }
        const a = Math.atan2(dy, dx);
        const up = -Math.PI / 2;
        let d = a - up; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU;
        d = clamp(d, -1.31, 1.31);
        APP.aim = up + d;
        const g = stage.S.geo;
        if (g) {
            const px2 = g.apex.x + dx, py2 = g.apex.y + dy;
            let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
            for (const k in g.cells) { const cc = g.cells[k]; x0 = Math.min(x0, cc.x); x1 = Math.max(x1, cc.x); y0 = Math.min(y0, cc.y); y1 = Math.max(y1, cc.y); }
            if (px2 < x0 - 44 || px2 > x1 + 44 || py2 < y0 - 30 || py2 > y1 + 44) { setNoAim(); return; }
            let best = 0, bd = 1e9;
            for (const k in g.cells) {
                const cc = g.cells[k]; if (!cc.unit) continue;
                const d2 = Math.hypot(cc.x - px2, cc.y - py2);
                if (d2 < bd) { bd = d2; best = cc.pos; }
            }
            if (best) {
                APP.aimCellIndex = best;
                hint.textContent = '瞄准 ' + best + ' 号位 → 命中 ' + hitShapeOf(best).length + ' 格';
            } else setNoAim();
        }
    }

    /* —— 交互 —— */
    bf.addEventListener('pointerdown', (ev) => {
        if (done) return;
        ev.preventDefault();
        try { bf.setPointerCapture(ev.pointerId); } catch (e) { /* noop */ }
        holding = true;
        holdStart = performance.now();
        if (APP.state === 'idle') startCharge();
        aimFromPointer(ev);
    });
    bf.addEventListener('pointermove', (ev) => {
        if (!holding || done) return;
        aimFromPointer(ev);
    });
    const onUp = () => {
        if (!holding || done) return;
        holding = false;
        if (APP.state === 'charge') doRelease();
    };
    bf.addEventListener('pointerup', onUp);
    bf.addEventListener('pointercancel', onUp);
    window.addEventListener('pointerup', onUp);
    const onKeyDown = (ev) => { if (ev.code === 'Space' && !done) { ev.preventDefault(); if (APP.state === 'idle') { holdStart = performance.now(); startCharge(); } } };
    const onKeyUp = (ev) => { if (ev.code === 'Space' && !done) { ev.preventDefault(); if (APP.state === 'charge') doRelease(); } };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    /* —— 收尾 —— */
    async function finish(skipped) {
        if (done) return;
        done = true;
        cancelAnimationFrame(raf); raf = 0;
        clearTimeout(timeoutId);
        chargeSfxStop();                    // 任何退出路径都掐断蓄力音（防跳过/超时嗡嗡挂死）
        try { GlobalStore.set('bulletTimeActive', false); } catch (e) { /* noop */ }
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        const holdMs = holdStart ? Math.max(0, (performance.now() - holdStart) | 0) : 0;
        // 标记：本次 79 完整演出（未跳过）——紧随的 fx/93 读到就降为轻量版。
        //   用一次性布尔而非时间戳：时间戳有 3.5s 窗口，玩家在战报里多看一会儿字就会漂出窗口、
        //   93 误演全套。布尔 + 93 消费即清，窗口问题彻底消失。
        //   跳过不设（战场照常完整播）。
        if (!skipped && APP.state !== 'idle') {
            try { GlobalStore.set('hlsAimPlayedThisTurn', true); } catch (e) { /* noop */ }
        }
        overlay.style.opacity = '0';
        setTimeout(() => { if (overlay.parentNode) overlay.remove(); }, 260);
        resolve({ aim: APP.aimCellIndex | 0, holdMs });
    }
    timeoutId = setTimeout(() => { if (!done) { console.warn('[蓄意轰拳] 瞄准超时，强制结束'); finish(true); } }, 60000);
    skipBtn.addEventListener('click', (ev) => { ev.stopPropagation(); if (!done) finish(true); });

    try { GlobalStore.set('bulletTimeActive', true); } catch (e) { /* noop */ }
    requestAnimationFrame(() => { overlay.style.opacity = '1'; });
}

GlobalStore.setUIHandler('showHanlisaAim', showHanlisaAim);
