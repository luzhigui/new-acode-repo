// fx/621-bagua-unity.js — 张三丰「太极归一·众生平等」全屏演出
//   分镜：黑幕压下 → 巨大八卦自底部升起并自转 → 定住爆金光 → 黑幕与八卦淡出。
//   只表现不改结算；快进由订阅侧 fx/610 拦（isFxSkipped），本文件不额外判断。
//   方向：fx ← infra（只依赖时钟，不 import render/core）。
export const VER = 'fx/621-bagua-unity.js V1.0.0';

import { clock } from '../infra/103-clock.js';

// 生成一枚八卦盘：外环 + 内环 + 近似的阴阳鱼 + 八道卦爻刻线
function makeBagua() {
    const el = document.createElement('div');
    el.dataset.fx = 'temporary';
    el.style.cssText = 'position:fixed;left:50%;top:50%;z-index:6001;pointer-events:none;'
        + 'width:min(78vmin,560px);height:min(78vmin,560px);border-radius:50%;'
        + 'transform:translate(-50%,-50%) translateY(125%) scale(0.55) rotate(0deg);opacity:0;'
        + 'background:radial-gradient(circle, rgba(255,226,150,0.20) 0%, rgba(255,196,80,0.10) 42%, rgba(0,0,0,0) 70%);'
        + 'border:3px solid rgba(255,214,120,0.85);'
        + 'box-shadow:0 0 60px rgba(255,200,90,0.55), inset 0 0 80px rgba(255,200,90,0.35);';

    const inner = document.createElement('div');
    inner.style.cssText = 'position:absolute;inset:10%;border:2px solid rgba(255,214,120,0.55);border-radius:50%;'
        + 'box-shadow:inset 0 0 40px rgba(255,200,90,0.25);';
    el.appendChild(inner);

    // 阴阳鱼近似：左右半圆分色
    const yin = document.createElement('div');
    yin.style.cssText = 'position:absolute;inset:30%;border-radius:50%;'
        + 'background:linear-gradient(90deg, rgba(255,236,190,0.5) 0 50%, rgba(40,30,10,0.55) 50% 100%);';
    el.appendChild(yin);
    const dot1 = document.createElement('div');
    dot1.style.cssText = 'position:absolute;left:50%;top:30%;width:6%;height:6%;border-radius:50%;'
        + 'transform:translate(-50%,-50%);background:rgba(40,30,10,0.7);';
    const dot2 = document.createElement('div');
    dot2.style.cssText = 'position:absolute;left:50%;top:70%;width:6%;height:6%;border-radius:50%;'
        + 'transform:translate(-50%,-50%);background:rgba(255,236,190,0.75);';
    el.appendChild(dot1);
    el.appendChild(dot2);

    // 八道卦爻刻线
    for (let i = 0; i < 8; i++) {
        const tick = document.createElement('div');
        const a = (i / 8) * Math.PI * 2;
        const r = 46;   // 百分比半径
        tick.style.cssText = 'position:absolute;left:' + (50 + Math.sin(a) * r) + '%;top:' + (50 - Math.cos(a) * r) + '%;'
            + 'width:' + (i % 2 === 0 ? 10 : 6) + '%;height:2px;background:rgba(255,214,120,0.8);'
            + 'transform:translate(-50%,-50%) rotate(' + (i * 45) + 'deg);';
        el.appendChild(tick);
    }
    return el;
}

// 全屏演出：一次太极归一·众生平等
export async function showBaguaUnity() {
    const veil = document.createElement('div');
    veil.dataset.fx = 'temporary';
    veil.style.cssText = 'position:fixed;inset:0;z-index:6000;pointer-events:none;background:#000;opacity:0;';
    document.body.appendChild(veil);

    const bagua = makeBagua();
    document.body.appendChild(bagua);

    // ① 黑幕压下
    await clock.animateReal(260, (p) => { veil.style.opacity = String(0.65 * p); });

    // ② 八卦自底部升起 + 自转放大
    await clock.animateReal(900, (p) => {
        const e = 1 - Math.pow(1 - p, 3);    // easeOutCubic
        const y = 125 - 133 * e;             // 125% → -8%
        const scale = 0.55 + 0.55 * e;       // 0.55 → 1.10
        bagua.style.opacity = String(Math.min(1, 0.2 + p * 1.2));
        bagua.style.transform = 'translate(-50%,-50%) translateY(' + y + '%) scale(' + scale + ') rotate(' + (360 * e) + 'deg)';
    });

    // ③ 定住爆金光
    await clock.animateReal(220, (p) => {
        bagua.style.filter = 'brightness(' + (1 + 0.8 * Math.sin(Math.PI * p)) + ')';
    });
    bagua.style.filter = '';

    // ④ 黑幕淡出 + 八卦淡出
    await Promise.all([
        clock.animateReal(420, (p) => { veil.style.opacity = String(0.65 * (1 - p)); }),
        clock.animateReal(420, (p) => {
            bagua.style.opacity = String(1 - p);
            bagua.style.transform = 'translate(-50%,-50%) translateY(-8%) scale(1.1) rotate(360deg)';
        })
    ]);

    veil.remove();
    bagua.remove();
}
