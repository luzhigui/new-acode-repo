// ============================================================
// 预估字节数：约 1.5 KB（1513 字节）
export const VER = 'infra/113-report-scope.js V1.0.1';
import { SIGNAL_TYPES } from './106-battle-enums.js';

// 这些信号属于"非单位出手"段：段内第一条播报独立成段，其余粘住即可
//   死亡/召唤/复活同理：击杀、憋死、召唤、圣火复活都是独立事件，不能粘在上一条攻击组尾巴上
const BREAK_ON = new Set([
    SIGNAL_TYPES.ON_ROUND_START,
    SIGNAL_TYPES.ROUND_SETTLED,
    SIGNAL_TYPES.ON_UNIT_DEATH,
    SIGNAL_TYPES.ON_BEFORE_DEATH,
    SIGNAL_TYPES.BEFORE_STATE_TRANSITION
]);

const stack = [];

/** 进入一次信号派发（支持嵌套 emit，结束后自动恢复上层作用域） */
export function beginSignalScope(signal) {
    stack.push({ signal, breakPending: BREAK_ON.has(signal) });
    return stack.length;
}

/** 退出一次信号派发；token 用于防止异常路径下弹错层 */
export function endSignalScope(token) {
    if (stack.length >= token) stack.length = token - 1;
}

/** 消费"本段需要独立成段"的标记：只有每段第一条播报会拿到 true */
export function consumeBreakFlag() {
    const top = stack[stack.length - 1];
    if (!top || !top.breakPending) return false;
    top.breakPending = false;
    return true;
}

/** 当前信号名（调试/自检用） */
export function currentSignal() {
    const top = stack[stack.length - 1];
    return top ? top.signal : null;
}
