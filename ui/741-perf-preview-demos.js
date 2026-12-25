// ui/741-perf-preview-demos.js — 性能预览 18 项演示剧本与副标题（从 ui/731 拆出）
// 预估字节数：约 15.6 KB（16034 字节）
// V1.0.0 | 2026-12-25 从 ui/731-perf-preview.js 拆出 PV 演示表与 pvSubtitle
// V1.0.1 | 2026-12-25 补 export PV / pvSubtitle（拆出时漏 export，731 转口 SyntaxError: 不提供 export named 'PV'）
export const VER = 'ui/741-perf-preview-demos.js V1.0.1';
import { pvEl, pvVal, pvField, pvLogbox, pvFloat, pvFly, pvLater, pvRequestFrame } from './740-perf-preview-kit.js';

// ── 18 项演示。run(stage, v, done)：v = 当前 8x 档实际值 ──
export const PV = {

    /* ① 每字时长 */
    charMs(stage, v, done) {
        const box = pvLogbox(stage);
        const txt = '明教 张无忌(攻34 血135) → 六大派 少林弟子(防22 血54)';
        const line = pvEl(box, 'pv-logline');
        const t0 = performance.now(), total = txt.length * v;
        const step = () => {
            const p = Math.min(1, (performance.now() - t0) / total);
            line.textContent = txt.slice(0, Math.ceil(txt.length * p));
            if (p < 1) pvRequestFrame(step);
            else pvLater(done, 260);
        };
        step();
    },

    /* ② 行间隔 */
    lineGap(stage, v, done) {
        const box = pvLogbox(stage);
        const L = [
            ['波动：攻34→38 防22→26 减伤2', 'gray'],
            ['计算：38×(38/(38+26)) = 22.56', 'gray'],
            ['🗡️ 张无忌 破防：少林弟子 防御 -2', 'gray'],
            ['☄️ 流星赶月加深：少林弟子 额外-20', 'orange'],
            ['🎯 目标已眩晕，本回合无法行动', 'gray'],
        ];
        let loop = 0;
        const playOnce = () => {
            box.innerHTML = '';
            let i = 0;
            const tick = () => {
                if (i >= L.length) {
                    loop++;
                    if (loop < 3) {
                        pvLater(playOnce, 600); // 播3遍，遍间停顿600ms
                    } else {
                        pvLater(done, 600);
                    }
                    return;
                }
                const d = pvEl(box, 'pv-logline ' + L[i][1]);
                d.textContent = L[i][0];
                i++;
                pvLater(tick, v);
            };
            tick();
        };
        playOnce();
    },

    /* ②-a 系统行停留 */
    lineGapSys(stage, v, done) {
        const box = pvLogbox(stage);
        const L = [
            ['✨ 获得Buff：圣火令（持续4回合）', 'gold'],
            ['🐾 幼狮 出现在 3 号位（金毛狮王谢逊 召唤）', 'gray'],
            ['☯ 生生不息：张三丰 消耗3点攻击力，回复14点生命', 'gray'],
            ['🔥 圣火令：攻击第1列 +30%，防御第1、3行 +30%', 'gold'],
        ];
        let loop = 0;
        const playOnce = () => {
            box.innerHTML = '';
            let i = 0;
            const tick = () => {
                if (i >= L.length) {
                    loop++;
                    if (loop < 3) {
                        pvLater(playOnce, 600); // 播3遍，遍间停顿600ms
                    } else {
                        pvLater(done, 600);
                    }
                    return;
                }
                const d = pvEl(box, 'pv-logline ' + L[i][1]);
                d.textContent = L[i][0];
                i++;
                pvLater(tick, v);
            };
            tick();
        };
        playOnce();
    },

    /* ③ 效果行停留 */
    lineGapFx(stage, v, done) {
        const f = pvField(stage);
        const box = pvLogbox(stage);
        const L = [
            ['☀️ 九阳神功回复+12，135→147', '💚+12', 'heal'],
            ['⚔️ 乾坤衍生：攻击+2', '⚔+2', 'atk'],
            ['🛡️ 坚盾：防御+1（已叠1/4）', '🛡+1', 'atk'],
        ];
        let loop = 0;
        const playOnce = () => {
            box.innerHTML = '';
            let i = 0;
            const tick = () => {
                if (i >= L.length) {
                    loop++;
                    if (loop < 3) {
                        pvLater(playOnce, 600); // 播3遍，遍间停顿600ms
                    } else {
                        pvLater(done, 600);
                    }
                    return;
                }
                const d = pvEl(box, 'pv-logline green');
                d.textContent = L[i][0];
                pvFloat(stage, f.w - 45, 46, L[i][1], L[i][2], 1200);
                i++;
                pvLater(tick, v);
            };
            tick();
        };
        playOnce();
    },

    /* ④ 飘字存活 */
    floatLife(stage, v, done) {
        const f = pvField(stage);
        ['💥-16', '💥-27', '💥-17'].forEach((t, i) => {
            pvLater(() => pvFloat(stage, f.w - 45 + (i - 1) * 3, 46 - i * 3, t, 'dmg', v), i * 200);
        });
        pvLater(done, 400 + v);
    },

    /* ⑤ 气泡存活 */
    bubbleLife(stage, v, done) {
        pvField(stage);
        const b1 = pvEl(stage, 'pv-bub', 'top:22px', '六大派也不过如此！');
        pvLater(() => { if (b1.parentNode) b1.remove(); }, v);
        const b2 = pvEl(stage, 'pv-bub gray', 'top:62px', '闪避！');
        pvLater(() => { if (b2.parentNode) b2.remove(); }, v);
        pvLater(done, 300 + v);
    },

    /* ⑥ 位移总时长 */
    moveDur(stage, v, done) {
        const f = pvField(stage);
        const s = pvVal('moveStart');
        const flyDur = Math.max(40, v - s);
        pvLater(() => pvFly(stage, 'block', f.x0, f.x1, 62, flyDur, () => pvLater(done, 200)), s);
    },

    /* ⑦ 位移起手 */
    moveStart(stage, v, done) {
        const f = pvField(stage);
        f.L.style.transition = `transform ${Math.max(80, v)}ms cubic-bezier(.3,.9,.4,1)`;
        f.L.style.transform = 'scale(1.1)';
        pvLater(() => { f.L.style.transform = 'scale(1)'; }, v);
        pvLater(() => pvFly(stage, 'block', f.x0, f.x1, 62, 320, () => pvLater(done, 200)), v);
    },

    /* ⑧ 飞撞速度 */
    crashSpeed(stage, v, done) {
        const f = pvField(stage);
        const dist = f.x1 - f.x0;
        pvLater(() => pvFly(stage, 'block', f.x0, f.x1, 62, dist / v, () => pvLater(done, 200)), 120);
    },

    /* ⑨ 飞箭速度 */
    arrowSpeed(stage, v, done) {
        const f = pvField(stage);
        const dist = f.x1 - f.x0;
        pvLater(() => pvFly(stage, 'arrow', f.x0, f.x1, 72, dist / v, () => pvLater(done, 200)), 120);
    },

    /* ⑩ 流星速度 */
    meteorSpeed(stage, v, done) {
        const f = pvField(stage);
        const dist = f.x1 - f.x0;
        pvLater(() => pvFly(stage, 'meteor', f.x0, f.x1, 72, dist / v, () => {
            const r = pvEl(stage, 'pv-ring', `left:${f.w - 12 - 66 + 20}px;top:62px;width:26px;height:26px`);
            const t0 = performance.now();
            const st = () => {
                const p = Math.min(1, (performance.now() - t0) / 520);
                r.style.transform = `scale(${1 + p * 2.4})`;
                r.style.opacity = String(1 - p);
                if (p < 1) pvRequestFrame(st);
                else if (r.parentNode) r.remove();
            };
            st();
            pvLater(done, 520);
        }), 120);
    },

    /* ⑪ 白骨爪速度 */
    clawSpeed(stage, v, done) {
        const f = pvField(stage);
        const dist = f.x1 - f.x0;
        pvLater(() => pvFly(stage, 'claw', f.x0, f.x1, 62, dist / v, () => pvLater(done, 200)), 120);
    },

    /* ⑫ 白骨爪起手 */
    clawStart(stage, v, done) {
        const f = pvField(stage);
        const c = pvEl(stage, 'pv-flyer claw', `left:${f.x0 - 4}px;top:62px;opacity:.15;transform:scale(.35)`);
        const t0 = performance.now();
        const st = () => {
            const p = Math.min(1, (performance.now() - t0) / Math.max(60, v));
            c.style.opacity = String(.15 + .85 * p);
            c.style.transform = `scale(${.35 + .65 * p})`;
            if (p < 1) pvRequestFrame(st);
            else { if (c.parentNode) c.remove(); pvFly(stage, 'claw', f.x0, f.x1, 62, 300, () => pvLater(done, 200)); }
        };
        st();
    },

    /* ⑬ 贴身图标 */
    closeHitDur(stage, v, done) {
        const f = pvField(stage);
        const seg = Math.max(60, Math.round(v / 3));
        const ic = pvEl(stage, 'pv-flyer block', `left:${f.x0 + 6}px;top:62px;opacity:0;transform:scale(.7)`);
        pvLater(() => {
            ic.style.transition = `all ${seg}ms cubic-bezier(.3,.9,.4,1)`;
            ic.style.left = (f.x1 - 10) + 'px';
            ic.style.opacity = '1';
            ic.style.transform = 'scale(1)';
        }, 40);
        pvLater(() => { ic.style.opacity = '0'; ic.style.transition = `opacity ${seg}ms`; }, seg * 2);
        pvLater(done, seg * 3 + 60);
    },

    /* ⑭ 冲刺演出（示意） */
    dashDur(stage, v, done) {
        const f = pvField(stage);
        const bar = pvEl(stage, 'pv-bar', '', '<i></i>');
        const fill = bar.querySelector('i');
        const t0 = performance.now();
        // 残影
        pvLater(() => {
            for (let i = 0; i < 3; i++) {
                const g = pvEl(stage, 'pv-ghost', `left:${f.x0 + i * 10}px;top:62px;opacity:${.5 - i * .14}`);
                pvLater(() => { if (g.parentNode) g.remove(); }, 700);
            }
        }, Math.round(v * .3));
        const st = () => {
            const p = Math.min(1, (performance.now() - t0) / v);
            fill.style.width = (p * 100) + '%';
            if (p < 1) pvRequestFrame(st);
            else pvLater(done, 200);
        };
        st();
        pvLater(() => pvFly(stage, 'block', f.x0, f.x1, 62, Math.round(v * .55), () => {}), Math.round(v * .32));
    },

    /* ⑮ 轰拳爆发（示意） */
    burstDur(stage, v, done) {
        const f = pvField(stage);
        const bar = pvEl(stage, 'pv-bar', '', '<i></i>');
        const fill = bar.querySelector('i');
        const fan = pvEl(stage, 'pv-fan', 'height:2px;width:2px;opacity:0');
        const t0 = performance.now();
        const st = () => {
            const p = Math.min(1, (performance.now() - t0) / v);
            fill.style.width = (p * 100) + '%';
            // 扇形：0~45% 铺开，之后淡出
            if (p < .45) {
                const q = p / .45;
                fan.style.width = (30 + 210 * q) + 'px';
                fan.style.height = (14 + 96 * q) + 'px';
                fan.style.opacity = String(.85 * q);
            } else {
                fan.style.opacity = String(.85 * (1 - (p - .45) / .55));
            }
            if (p < 1) pvRequestFrame(st);
            else { if (fan.parentNode) fan.remove(); pvLater(done, 200); }
        };
        st();
        // 命中格闪红 + 飘字
        pvLater(() => {
            f.R.style.background = 'linear-gradient(180deg,#e8756a,#c0392b)';
            f.R.style.color = '#fff';
            pvFloat(stage, f.w - 45, 46, '−420', 'dmg', 900);
            pvLater(() => { f.R.style.background = ''; f.R.style.color = ''; }, 420);
        }, Math.round(v * .42));
    },

    /* ⑯ 子弹时间（示意） */
    bulletDur(stage, v, done) {
        const f = pvField(stage);
        const bar = pvEl(stage, 'pv-bar', '', '<i></i>');
        const fill = bar.querySelector('i');
        // 舞台压暗
        const mask = pvEl(stage, '', 'position:absolute;inset:0;background:rgba(0,0,0,.55);z-index:2;opacity:0');
        const t0 = performance.now();
        const st = () => {
            const p = Math.min(1, (performance.now() - t0) / v);
            fill.style.width = (p * 100) + '%';
            mask.style.opacity = String(p < .1 ? p * 5 : (p > .88 ? (1 - p) / .12 : 1));
            if (p < 1) pvRequestFrame(st);
            else pvLater(done, 200);
        };
        st();
        // 双方对冲 + 冲击环
        pvLater(() => {
            pvFly(stage, 'block', f.x0, f.w / 2 - 46, 62, Math.round(v * .34), () => {});
            const b = pvEl(stage, 'pv-flyer block',
                `left:${f.x1}px;top:62px;background:linear-gradient(180deg,#ffd76a,#d4a017);border-color:#a07c00`);
            const bx0 = f.x1, bx1 = f.w / 2 + 16;
            const t1 = performance.now();
            const st2 = () => {
                const p = Math.min(1, (performance.now() - t1) / (v * .34));
                b.style.left = (bx0 + (bx1 - bx0) * p) + 'px';
                if (p < 1) pvRequestFrame(st2);
                else {
                    const r = pvEl(stage, 'pv-ring', `left:${f.w / 2 - 24}px;top:60px;width:48px;height:48px`);
                    const t2 = performance.now();
                    const st3 = () => {
                        const q = Math.min(1, (performance.now() - t2) / 420);
                        r.style.transform = `scale(${1 + q * 2})`;
                        r.style.opacity = String(1 - q);
                        if (q < 1) pvRequestFrame(st3);
                        else if (r.parentNode) r.remove();
                    };
                    st3();
                    pvLater(() => { if (b.parentNode) b.remove(); }, 420);
                }
            };
            st2();
        }, Math.round(v * .18));
    },

    /* ⑰ 倒计时每跳 */
    countdownTick(stage, v, done) {
        const nums = ['3', '2', '1'];
        let i = 0;
        const tick = () => {
            if (i >= nums.length) return pvLater(done, 260);
            const d = pvEl(stage, 'pv-cd', '', nums[i]);
            pvLater(() => { if (d.parentNode) d.remove(); }, v);
            i++;
            pvLater(tick, v + Math.round(v * .7));
        };
        tick();
    },

    /* ⑱ 清尸延迟 */
    corpseDelay(stage, v, done) {
        const f = pvField(stage);
        f.R.classList.add('dead');
        f.R.textContent = '✕';
        pvLater(() => {
            f.R.classList.remove('dead');
            f.R.textContent = '六大派';
        }, v);
        pvLater(done, v + 300);
    },
};

/* 副标题（按值动态算） */
export function pvSubtitle(k, v, stage) {
    const fmt = n => Math.round(n);
    const w = (stage && stage.clientWidth) || 330;
    switch (k) {
        case 'charMs':        return `每字 ${v}ms ｜ 28 字整行约 ${fmt(28 * v)}ms`;
        case 'lineGap':       return `每行停 ${v}ms ｜ 5 行共约 ${fmt(5 * v)}ms`;
        case 'lineGapSys':    return `系统提示行停 ${v}ms ｜ 播 3 遍演示`;
        case 'lineGapFx':     return `效果行停 ${v}ms ｜ 每行带飘字，播 3 遍演示`;
        case 'floatLife':     return `飘字停留 ${v}ms ｜ 每 200ms 连出 3 个`;
        case 'bubbleLife':    return `气泡停留 ${v}ms ｜ 每 300ms 连出 2 个`;
        case 'moveDur':       return `总 ${v}ms = 起手 ${pvVal('moveStart')}ms + 飞行 ${fmt(Math.max(40, v - pvVal('moveStart')))}ms`;
        case 'moveStart':     return `起手停顿 ${v}ms 后才飞 ｜ 半压缩：高倍速下不会压成 0`;
        case 'crashSpeed':    return `速度 ${v}px/ms ｜ 飞满整条轨道约 ${fmt((w - 152) / v)}ms`;
        case 'arrowSpeed':    return `速度 ${v}px/ms ｜ 飞满整条轨道约 ${fmt((w - 152) / v)}ms`;
        case 'meteorSpeed':   return `速度 ${v}px/ms ｜ 落点有冲击环，约 ${fmt((w - 152) / v)}ms 命中`;
        case 'clawSpeed':     return `速度 ${v}px/ms ｜ 飞满整条轨道约 ${fmt((w - 152) / v)}ms`;
        case 'clawStart':     return `凝结 ${v}ms 后飞出`;
        case 'closeHitDur':   return `共 ${v}ms ｜ 飞 ${fmt(v / 3)} → 停 ${fmt(v / 3)} → 淡出 ${fmt(v / 3)}`;
        case 'dashDur':       return `完整冲刺约 ${v}ms（示意，真演出含残影/超冲/震屏）`;
        case 'burstDur':      return `完整爆发约 ${v}ms（示意，真演出含扇形/碎冰/吸血）`;
        case 'bulletDur':     return `整段约 ${v}ms（示意，真演出含黑幕/克隆对峙/冲撞）`;
        case 'countdownTick': return `3-2-1 每跳 ${v}ms ｜ 共约 ${fmt(v * 3.6)}ms`;
        case 'corpseDelay':   return `死亡后保持 ${v}ms 才清空`;
        default: return '';
    }
}
