// infra/117-presentation-audio.js — 表现层音频端口（render/ui/fx 不直连 modules/304 的解耦入口）
// 预估字节数：约 1.1 KB（约 1100 字节）
// V1.0.0 | 2026-12-25 阶段 4.1：render 通过本端口播音效；modules/304 装配时注入真实实现
export const VER = 'infra/117-presentation-audio.js V1.0.0';

let _playSfxImpl = null;

// 由 modules/304-audio-manager.js 装配时注入；未注入（纯数据/测试环境）时静默跳过
export function setPresentationAudioSink(impl) {
    _playSfxImpl = typeof impl === 'function' ? impl : null;
}

export function playSfx(role, opts) {
    if (_playSfxImpl) _playSfxImpl(role, opts);
}