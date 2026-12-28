export const VER = 'tests/_lib/mechanism-probe.mjs V1.0.0';
import { Unit } from '../../core/202-unit.js';
import { MECHANIC_TYPES } from '../../infra/106-battle-enums.js';
import { EFFECT_TYPES } from '../../infra/101-event-bus.js';
import { getMechanicHandler } from '../../core/219-mechanic-registry.js';
import { EFFECT_HANDLER_CONTRACTS, getEffectHandler, hasEffectHandler, registerEffectHandler } from '../../core/217-effect-handlers.js';
const addModCounts = new Map();       // source -> 次数
const mechanicInstalls = new Map();   // mechanic type -> 次数
const effectSettles = new Map();      // effectType -> 次数
let installed = false;
const _instrumentedUnits = new WeakSet();
function wrapModArray(arr) {
    return new Proxy(arr, {
        get(target, prop, receiver) {
            if (prop === 'push') {
                return function (...mods) {
                    for (const m of mods) {
                        const src = (m && m.source != null) ? String(m.source) : '(无source)';
                        addModCounts.set(src, (addModCounts.get(src) || 0) + 1);
                    }
                    return Array.prototype.push.apply(target, mods);
                };
            }
            return Reflect.get(target, prop, receiver);
        }
    });
}
function wrapModsContainer(container) {
    const arrayProxies = new WeakMap();
    return new Proxy(container, {
        get(target, prop, receiver) {
            const v = Reflect.get(target, prop, receiver);
            if (Array.isArray(v)) {
                let p = arrayProxies.get(v);
                if (!p) { p = wrapModArray(v); arrayProxies.set(v, p); }
                return p;
            }
            return v;
        }
    });
}
export function instrumentUnit(unit) {
    if (!unit || typeof unit !== 'object') return unit;
    if (_instrumentedUnits.has(unit)) return unit;
    _instrumentedUnits.add(unit);
    if (unit._mods && typeof unit._mods === 'object') {
        unit._mods = wrapModsContainer(unit._mods);
    }
    return unit;
}
let _origClone = null;
let _origInit = null;
const _pairs = [];   // { obj, key, orig } 统一还原
function patchMethod(obj, key, makeWrapper) {
    const orig = obj[key];
    if (typeof orig !== 'function') return;
    _pairs.push({ obj, key, orig });
    obj[key] = makeWrapper(orig);
}
const _mechanicPatched = [];   // { handler, origInstall }
function patchMechanicHandlers() {
    for (const type of Object.values(MECHANIC_TYPES)) {
        const handler = getMechanicHandler(type);
        if (!handler || typeof handler.install !== 'function') continue;
        const origInstall = handler.install;
        _mechanicPatched.push({ handler, origInstall });
        handler.install = function (ctx) {
            const ret = origInstall.call(this, ctx);
            mechanicInstalls.set(type, (mechanicInstalls.get(type) || 0) + 1);
            return ret;
        };
    }
}
const _effectPatched = [];   // { type, orig }
function patchEffectHandlers() {
    const types = new Set(Object.keys(EFFECT_HANDLER_CONTRACTS));
    if (EFFECT_TYPES.ROUND_STAT_GRANT) types.add(EFFECT_TYPES.ROUND_STAT_GRANT);
    for (const type of types) {
        if (!hasEffectHandler(type)) continue;
        const orig = getEffectHandler(type);
        if (typeof orig !== 'function') continue;
        _effectPatched.push({ type, orig });
        registerEffectHandler(type, function (ctx) {
            const ret = orig.call(this, ctx);
            effectSettles.set(type, (effectSettles.get(type) || 0) + 1);
            return ret;
        });
    }
}
export function install() {
    if (installed) return;
    installed = true;
    patchMethod(Unit.prototype, 'clone', (orig) => function () {
        const c = orig.call(this);
        return instrumentUnit(c);
    });
    patchMethod(Unit.prototype, 'init', (orig) => function (rng) {
        const r = orig.call(this, rng);
        instrumentUnit(this);
        return r;
    });
    patchMechanicHandlers();
    patchEffectHandlers();
}
export function uninstall() {
    if (!installed) return;
    for (let i = _pairs.length - 1; i >= 0; i--) {
        const { obj, key, orig } = _pairs[i];
        obj[key] = orig;
    }
    _pairs.length = 0;
    for (let i = _mechanicPatched.length - 1; i >= 0; i--) {
        const { handler, origInstall } = _mechanicPatched[i];
        handler.install = origInstall;
    }
    _mechanicPatched.length = 0;
    for (let i = _effectPatched.length - 1; i >= 0; i--) {
        const { type, orig } = _effectPatched[i];
        registerEffectHandler(type, orig);
    }
    _effectPatched.length = 0;
    installed = false;
}
export function reset() {
    addModCounts.clear();
    mechanicInstalls.clear();
    effectSettles.clear();
}
export function snapshot() {
    return {
        addModBySource: Object.fromEntries(addModCounts),
        mechanicInstalls: Object.fromEntries(mechanicInstalls),
        effectSettles: Object.fromEntries(effectSettles)
    };
}
