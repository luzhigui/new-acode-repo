export const VER = 'tests/_lib/fact-collect.mjs V1.0.0';
export function collectFacts(log, out, each) {
    if (!Array.isArray(log)) return out;
    for (const node of log) {
        walk(node, out, each, 0);
    }
    return out;
}
function walk(n, out, each, depth) {
    if (!n || typeof n !== 'object') return;
    if (n.factType) {
        if (each) each(n);
        out.push(n);
    }
    if (depth > 8) return;                       // 防御：极端畸形数据不打爆栈
    const d = n.data;
    if (!d) return;
    if (d.phantomFact) walk(d.phantomFact, out, each, depth + 1);
    const inner = Array.isArray(d.entries) ? d.entries : (Array.isArray(n.entries) ? n.entries : null);
    if (inner) for (const e of inner) walk(e, out, each, depth + 1);
}
