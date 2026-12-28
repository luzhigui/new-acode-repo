export const VER = 'tests/_lib/sample-sufficiency.mjs V1.0.0';
export const THIN_RATIO = 0.5;
export const STATE = { EMPTY: 'EMPTY', THIN: 'THIN', ENOUGH: 'ENOUGH' };
export const VERDICT = { FAIL: 'FAIL', VACUOUS: 'VACUOUS', PASS: 'PASS' };
export function thinFloorOf(floor, mode) {
    const m = mode === 'ceil' ? 'ceil' : 'floor';
    const raw = Math[m](floor * THIN_RATIO);
    return Math.max(1, raw);
}
export function judgeSample(opts) {
    const count = Number(opts && opts.count) || 0;
    const floor = Number(opts && opts.floor) || 0;
    const unit = (opts && opts.unit) || '条';
    const mode = (opts && opts.mode) === 'ceil' ? 'ceil' : 'floor';
    const source = (opts && opts.source) || '取样器';
    const thin = thinFloorOf(floor, mode);
    let state = STATE.ENOUGH;
    if (count <= 0) state = STATE.EMPTY;
    else if (count < thin) state = STATE.THIN;
    const insufficient = state !== STATE.ENOUGH;
    const detail = state === STATE.EMPTY
        ? `取样 0 ${unit}（${source}未产出任何可用行）`
        : (state === STATE.THIN
            ? `取样仅 ${count} ${unit}（低于 ${thin} ${unit} 的薄取样线，历史基线 ${floor}+ ${unit}）`
            : `取样 ${count} ${unit}（薄取样线 ${thin} ${unit}）`);
    return { count, floor, thin, mode, unit, state, insufficient, detail };
}
export function verdict(found, sample) {
    if (found) return VERDICT.FAIL;
    return sample.insufficient ? VERDICT.VACUOUS : VERDICT.PASS;
}
export function verdictNote(found, sample, what) {
    if (found) {
        return sample.insufficient
            ? `取样不足，但**查到了坏消息** ⇒ 照判失败（有罪证据不受取样量影响）：${sample.detail}`
            : sample.detail;
    }
    return sample.insufficient
        ? `${what}不成立 —— ${sample.detail}，没查到 ≠ 没有问题（只查了 ${sample.count} ${sample.unit}，`
            + `推不出全部 ${sample.floor}+ ${sample.unit} 都没问题），不计绿也不计红`
        : `${what}通过 —— ${sample.detail}`;
}
export function checkThreshold(sample) {
    if (!(sample.thin > 0 && sample.thin < sample.floor)) {
        return `薄取样门槛 ${sample.thin} 失位（须满足 0 < 门槛 < ${sample.floor}）`
            + ' —— 门槛为 0 则无罪结论退回「极少量取样也判全绿」的老盲区；'
            + '门槛 ≥ 规模下限则相关判据从此永不判、等于被静默拆掉（先修门槛来源，不是主代码）';
    }
    return null;
}
export function selfCheck() {
    const bad = [];
    const sEmpty = judgeSample({ count: 0, floor: 50, unit: '条' });
    const sThin = judgeSample({ count: 3, floor: 50, unit: '条' });
    const sFull = judgeSample({ count: 56, floor: 50, unit: '条' });
    if (!(sEmpty.state === STATE.EMPTY && sEmpty.insufficient)) bad.push('空档判定失位（取样 0 未判 EMPTY）');
    if (!(sThin.state === STATE.THIN && sThin.insufficient)) bad.push('薄档判定失位（取样 3 < 薄线 25 未判 THIN）');
    if (sFull.state !== STATE.ENOUGH || sFull.insufficient) bad.push('足档判定失位（取样 56 ≥ 薄线 25 未判 ENOUGH）');
    if (!(sThin.thin === 25 && sFull.thin === 25)) bad.push('薄线计算失位（floor(50×0.5) 应为 25）');
    if (verdict(true, sThin) !== VERDICT.FAIL) bad.push('有罪证据被豁免（薄取样下真抓到的坏消息必须照判失败）');
    if (verdict(false, sThin) !== VERDICT.VACUOUS) bad.push('无罪结论在薄取样下未转不成立（会冒充绿）');
    if (verdict(false, sFull) !== VERDICT.PASS) bad.push('取样足时无罪结论未判通过（会恒虚）');
    if (verdict(true, sFull) !== VERDICT.FAIL) bad.push('取样足时有罪证据未判失败（会静默放行）');
    if (!checkThreshold({ thin: 0, floor: 50 })) bad.push('门槛为 0 未被拦下（无罪结论会退回恒绿老盲区）');
    if (!checkThreshold({ thin: 50, floor: 50 })) bad.push('门槛 ≥ 规模下限未被拦下（判据会被静默拆掉）');
    if (checkThreshold({ thin: 25, floor: 50 })) bad.push('合理门槛被误判为失位（自证本身腐烂）');
    return bad;
}
