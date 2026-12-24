// ui/726-hanlisa-aim-sfx.js — 寒离飒「蓄意轰拳」Web Audio 合成音效（从 ui/720 拆出）
// 预估字节数：约 4.2 KB
// V1.0.0 | 2026-12-24 新建：音效合成整块迁出，导出起音/停音/设蓄力档/爆发音
export const VER = 'ui/726-hanlisa-aim-sfx.js V1.0.0';

import { AudioManager } from '../modules/304-audio-manager.js';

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

export { chargeSfxStart, chargeSfxStop, boomSfx };
export function setChargeSfxLevel(lvl) { if (_chargeSfx) _chargeSfx.setLevel(lvl); }
