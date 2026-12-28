import { isSilentRelocate } from '../tests/9003health-utils.js';
const CASES = [
    ['③正·冲刺本人落到期望位', { text: '⚡ 唐文亮冲刺·七伤齐发：唐文亮 5→2；张松溪 4→1。双方各受当前生命 45% 真伤（目标 -12 / 自身 -9），转近战战士' }, { uid: 5, name: '唐文亮', pos: 2 }, true],
    ['③反·同句他人的落位不算本人', { text: '⚡ 唐文亮冲刺·七伤齐发：唐文亮 5→2；张松溪 4→1。双方各受当前生命 45% 真伤' }, { uid: 5, name: '唐文亮', pos: 1 }, false],
    ['③反·无已登记机制的箭头不认', { text: '寒离飒 5→2' }, { uid: 5, name: '寒离飒', pos: 2 }, false],
    ['④正·PUSH_STUN.pos 落点', { data: { label: '蓄意轰拳', target: { uid: 7, name: '何太冲' }, pos: 2 } }, { uid: 7, name: '何太冲', pos: 2 }, true],
    ['④正·WIND_ASSAULT_PUSH.behindPos', { data: { label: '蓄意轰拳·崩飞', target: { uid: 3, name: '静照' }, behindUnit: null, oldPos: 5, behindPos: 4 } }, { uid: 3, name: '静照', pos: 4 }, true],
    ['④反·非位移 fact 的 pos 不认（寒毒也带 pos）', { data: { label: '寒毒', target: { uid: 7, name: '何太冲' }, pos: 2 } }, { uid: 7, name: '何太冲', pos: 2 }, false],
    ['④反·落点说的是别的单位', { data: { label: '蓄意轰拳', target: { uid: 9, name: '静照' }, pos: 2 } }, { uid: 7, name: '何太冲', pos: 2 }, false],
    ['④反·落点与期望位不符', { data: { label: '蓄意轰拳', target: { uid: 7, name: '何太冲' }, pos: 6 } }, { uid: 7, name: '何太冲', pos: 2 }, false],
    ['①正·号位文本（红血撤退）', { text: '🩸 何太冲 红血：撤退至 5 号位、转远程' }, { uid: 7, name: '何太冲', pos: 5 }, true],
    ['②正·具名互换（两仪互换）', { text: '☯ 两仪互换：昆仑弟子 ⇄ 何太冲（互换职业与位置）' }, { uid: 7, name: '何太冲', pos: 2 }, true],
    ['①反·号位与期望位不符', { text: '🩸 何太冲 红血：撤退至 5 号位、转远程' }, { uid: 7, name: '何太冲', pos: 3 }, false],
    ['通反·空条目', null, { uid: 7, name: '何太冲', pos: 2 }, false],
    ['通反·无期望位', { text: '🩸 何太冲 红血：撤退至 5 号位、转远程' }, { uid: 7, name: '何太冲' }, false]
];
let bad = [];
for (const [name, mid, exp, want] of CASES) {
    let got;
    try { got = isSilentRelocate(mid, exp); }
    catch (e) { bad.push(name + ' 抛异常：' + e.message); continue; }
    if (got !== want) bad.push(name + ' 得到 ' + got + '，期望 ' + want);
}
if (bad.length) {
    console.log('❌ 静默位移判据自检失败 ' + bad.length + '/' + CASES.length + ' 条：');
    for (const b of bad) console.log('   - ' + b);
    process.exit(1);
}
console.log('✅ 静默位移判据自检通过（' + CASES.length + '/' + CASES.length + ' 条断言：判据①②③④ 正例命中、反例不放行）');
