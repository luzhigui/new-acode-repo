// ui/720-hanlisa-aim.js — 蓄意轰拳子弹时间（弹窗编排入口；音效/舞台/工具/卡面已按职责拆到 ui/726~729）
// 预估字节数：约 24 KB
// V3.6.0 | 2026-12-24 拆出 726 音效 / 727 几何工具 / 728 舞台 / 729 视图；hitShapeOf/dmgMapFor 保留本文件供静态守卫抽取
export const VER = 'ui/720-hanlisa-aim.js V3.6.0';

import { GlobalStore } from '../infra/104-global-store.js';
import { getSkillParams } from '../core/201-config-5v5-test.js';
import { getStat } from '../core/214-battle-shared.js';
import { chargeSfxStart, chargeSfxStop, setChargeSfxLevel, boomSfx } from './726-hanlisa-aim-sfx.js';
import { clamp, TAU } from './727-hanlisa-aim-geom.js';
import { CHARGE_MAX, BURST_MS, VAMP_MS, makeStage } from './728-hanlisa-aim-stage.js';
import { cardHtml, liveLook, liveOrder, tierName } from './729-hanlisa-aim-view.js';

/* 九位九形：唯一数据源 = content 寒离飒.xuLi.hitShapes（引擎 modules/319 也读这张表）；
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
/* ================= 二、伤害真值（与 modules/319 结算同公式） ================= */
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

export function showHanlisaAim(c, hls, payload, resolve) {
    // 79 每次弹出前先清「已演」标记：防上一发残留污染本次判断
    //   （上一发 79 演完后 93 被快进跳过，标记会残留 true；若本次不弹 79 直接演 93，会误读残留）
    try { GlobalStore.set('hlsAimPlayedThisTurn', false); } catch (e) { /* noop */ }
    const enemies = (payload && payload.enemies) || [];
    const allies = (payload && payload.allies) || [];

    // N 与分档参数（与 modules/319 同源）
    // 无兜底：params 取不到/字段缺失一律报错，不静默按旧口径算
    //   （旧版 `|| {}` + dmgMapFor 里的字面量兜底会让 UI 显示与引擎结算脱钩且无声）
    // 但**不能直接抛**：本函数是 player/512 await 的 Promise 制造者，抛出后 resolve 永不调用 → 战斗卡死。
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
/* 跳过：照抄 fx/606 闪避子弹时间格式（右下角、斜放 -30°、半透明白大字） */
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

    // 跳过：fx/606 闪避子弹时间同款（右下角斜放半透明白字）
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

    const stage = makeStage({ bf, world, svg, eg: document.getElementById('hlsAimEg'), ag: document.getElementById('hlsAimAg'), vig, ENEMY, APP, hitShapeOf });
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
            setChargeSfxLevel(lvl);   // 轰鸣随蓄力变急变亮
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
        // 标记：本次 79 完整演出（未跳过）——紧随的 fx/615 读到就降为轻量版。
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
