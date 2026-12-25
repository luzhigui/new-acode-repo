// ui/738-perf-preview-style.js — 性能预览层 .pv-* 注入样式（从 ui/731 拆出）
// 预估字节数：约 7.3 KB（7440 字节）
// V1.0.0 | 2026-12-25 从 ui/731-perf-preview.js 拆出预览样式文本，731 专注预览引擎与演示剧本
export const VER = 'ui/738-perf-preview-style.js V1.0.0';

export const PV_PREVIEW_CSS = `
.pv-ov{
  --paper:#fdf5e6; --line:#e8d5b0; --brown:#5c4033; --gold:#b8860b;
  --blue:#1e6bb8; --red:#c0392b; --green:#2e7d32; --purple:#8e44ad;
  --txt:#3a3226; --mute:#8b7355;
  position:fixed; inset:0; z-index:100060; padding:16px;
  display:none; align-items:center; justify-content:center;
  background:rgba(18,13,9,.68);
  -webkit-backdrop-filter:blur(3px); backdrop-filter:blur(3px);
  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif;
  color:var(--txt);
}
.pv-ov,.pv-ov *{box-sizing:border-box}
.pv-ov.show{display:flex}

.pv-box{
  width:100%;max-width:360px;
  background:var(--paper);
  border-radius:14px;overflow:hidden;
  box-shadow:
    0 0 0 1px rgba(139,115,85,.5),
    0 0 0 4px rgba(253,245,230,.1),
    0 20px 60px rgba(0,0,0,.65);
  animation:pvBoxIn .22s cubic-bezier(.2,.9,.3,1);
}
@keyframes pvBoxIn{from{opacity:0;transform:scale(.94) translateY(8px)}to{opacity:1;transform:none}}

.pv-bhead{
  padding:12px 16px 10px;text-align:center;
  background:linear-gradient(180deg,#fffaf0,var(--paper));
  border-bottom:1px solid var(--line);
}
.pv-bt{font-size:13.5px;font-weight:700;color:var(--brown);letter-spacing:.3px}
.pv-bt em{font-style:normal;color:var(--gold);font-variant-numeric:tabular-nums}
.pv-bs{font-size:10.5px;color:var(--mute);margin-top:4px;line-height:1.6}

.pv-stage{
  position:relative;height:158px;margin:11px;
  border-radius:10px;overflow:hidden;
  border:1.5px solid #c9b998;
  background:
    linear-gradient(rgba(139,115,85,.055) 1px,transparent 1px) 0 0/100% 27px,
    linear-gradient(90deg,rgba(139,115,85,.055) 1px,transparent 1px) 0 0/27px 100%,
    radial-gradient(ellipse at 50% 22%,#f2ead8,#dfd2b7);
  box-shadow:inset 0 2px 9px rgba(120,90,50,.16);
}
.pv-bfoot{
  padding:0 16px 13px;font-size:10px;color:#a0906f;text-align:center;
  letter-spacing:.2px;
}

.pv-unit{
  position:absolute;width:66px;height:40px;border-radius:6px;
  display:flex;align-items:center;justify-content:center;
  font-size:9.5px;font-weight:600;color:#6b5b45;
  background:linear-gradient(180deg,#fffdf6,#efe9da);
  border:1.5px solid #c2b191;
  box-shadow:0 2px 5px rgba(90,70,40,.16),inset 0 1px 0 #fff;
  transition:background .2s,border-color .2s;
}
.pv-unit.enemy{color:#8a5c3a}
.pv-unit.dead{
  background:linear-gradient(180deg,#e8756a,#c0392b) !important;
  border-color:#8f2a1f !important;color:#fff !important;
}

.pv-logbox{
  position:absolute;inset:0;padding:10px 13px;
  font-size:10px;line-height:1.85;color:#4a4033;
  overflow:hidden;
}
.pv-logline{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pv-logline.dim{color:#9a8f7d}
.pv-logline.green{color:var(--green)}
.pv-logline.orange{color:#c06a10}
.pv-logline.gray{color:#8e8878}
.pv-logline .hl{color:#1a1610;font-weight:600}

.pv-flyer{
  position:absolute;z-index:5;pointer-events:none;
  will-change:transform,left,top;
}
.pv-flyer.block{
  width:32px;height:26px;border-radius:5px;
  background:linear-gradient(180deg,#4a90d9,var(--blue));
  border:2px solid #0d4f8b;
  box-shadow:0 2px 6px rgba(20,60,110,.35);
}
.pv-flyer.arrow{width:26px;height:0}
.pv-flyer.arrow i{
  position:absolute;left:0;top:-1.5px;width:26px;height:3px;
  background:linear-gradient(90deg,rgba(139,69,19,.25),#8B4513);
  border-radius:2px;
}
.pv-flyer.arrow i::after{
  content:"";position:absolute;right:-7px;top:-4px;
  border-left:9px solid #6b3a12;
  border-top:5.5px solid transparent;
  border-bottom:5.5px solid transparent;
}
.pv-flyer.meteor i{background:linear-gradient(90deg,rgba(255,200,60,0),#FFD700)}
.pv-flyer.meteor i::after{border-left-color:#e0a800}
.pv-flyer.meteor{filter:drop-shadow(0 0 6px rgba(255,190,40,.9))}
.pv-flyer.claw{
  width:30px;height:30px;border-radius:50%;
  background:radial-gradient(circle at 36% 32%,#c48ee0,var(--purple));
  border:2px solid #5e2a7a;
  box-shadow:0 0 10px rgba(142,68,173,.55);
}

.pv-pop{
  position:absolute;z-index:6;font-size:13px;font-weight:800;
  white-space:nowrap;pointer-events:none;
  transform:translate(-50%,0);
  animation:pvPopUp cubic-bezier(.2,.8,.3,1) forwards;
  text-shadow:0 1px 2px rgba(255,255,255,.6);
}
.pv-pop.dmg{color:var(--red)}
.pv-pop.heal{color:var(--green)}
.pv-pop.atk{color:#c06a10}
@keyframes pvPopUp{
  0%{opacity:0;transform:translate(-50%,2px) scale(.65)}
  16%{opacity:1;transform:translate(-50%,-9px) scale(1.15)}
  70%{opacity:1;transform:translate(-50%,-17px) scale(1)}
  100%{opacity:0;transform:translate(-50%,-32px) scale(.92)}
}

.pv-bub{
  position:absolute;left:14px;z-index:6;
  font-size:11px;font-weight:700;color:#fff;
  padding:5px 11px;border-radius:7px;
  white-space:nowrap;pointer-events:none;
  background:linear-gradient(180deg,#3f8fd8,#1e6bb8);
  box-shadow:0 3px 10px rgba(20,60,110,.3);
  opacity:0;
  animation:pvBubIn .18s cubic-bezier(.2,.9,.3,1) forwards;
}
.pv-bub.gray{background:linear-gradient(180deg,#9a9a9a,#7a7a7a)}
@keyframes pvBubIn{
  from{opacity:0;transform:translate(5px,0) scale(.75)}
  to{opacity:1;transform:translate(0,0) scale(1)}
}

.pv-cd{
  position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);
  font-size:56px;font-weight:800;color:var(--gold);
  text-shadow:0 0 24px rgba(255,215,0,.55),0 2px 6px rgba(0,0,0,.2);
  pointer-events:none;
  animation:pvCdPop .3s cubic-bezier(.2,.9,.3,1) forwards;
}
@keyframes pvCdPop{from{opacity:0;transform:translate(-50%,-50%) scale(1.6)}to{opacity:1;transform:translate(-50%,-50%) scale(1)}}

.pv-fan{
  position:absolute;left:16px;top:79px;height:0;width:0;
  border-radius:0 50% 50% 0;transform-origin:0 50%;
  background:radial-gradient(ellipse at 0% 50%,rgba(255,215,0,.95),rgba(255,150,60,.4) 42%,rgba(255,120,30,0) 76%);
  pointer-events:none;z-index:4;
}

.pv-ring{
  position:absolute;border-radius:50%;
  border:2px solid rgba(255,255,255,.9);
  box-shadow:0 0 14px rgba(255,255,255,.7);
  pointer-events:none;z-index:5;
}

.pv-ghost{
  position:absolute;width:32px;height:26px;border-radius:5px;
  background:rgba(30,107,184,.28);
  border:1.5px solid rgba(30,107,184,.4);
  pointer-events:none;z-index:3;
}

.pv-bar{
  position:absolute;left:16px;right:16px;bottom:16px;height:7px;
  border-radius:4px;background:rgba(139,115,85,.18);overflow:hidden;
}
.pv-bar i{
  display:block;height:100%;width:0;border-radius:4px;
  background:linear-gradient(90deg,#ffd76a,#e0a800);
}

/* 面板行标签（在 .pv-ov 作用域外，颜色写死不用变量） */
.pv-lbl{
  cursor:pointer;position:relative;
  border-bottom:1px dashed rgba(30,107,184,.45);
  padding-bottom:1px;transition:color .15s;
}
.pv-lbl:active{color:#1e6bb8}
.pv-lbl::after{
  content:"▸";font-size:8px;color:#1e6bb8;
  position:absolute;right:-2px;top:2px;opacity:.55;
}

/* 预览层豁免暂停：面板打开时 body 有 paused-animations，会把预览的入场动画冻在
   opacity:0，表现为「只看到背景变暗、窗口不存在」。这里只对预览子树恢复播放。 */
body.paused-animations .pv-ov,
body.paused-animations .pv-ov *,
body.paused-animations .pv-ov *::before,
body.paused-animations .pv-ov *::after {
    animation-play-state: running !important;
}
`;
