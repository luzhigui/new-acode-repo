export const VER = 'tests/_lib/read-if-abs.mjs V1.0.0';
import fs from 'node:fs';
export function readIfAbs(p) {
    try { return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; }
}
