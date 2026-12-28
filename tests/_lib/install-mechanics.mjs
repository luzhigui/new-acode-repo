import '../../modules/301-reg-mechanics.js';
export async function loadMechanic(id) {
    const key = String(id || '').replace(/\.js$/, '');
    if (!/^[\w-]+$/.test(key)) throw new Error('loadMechanic: 非法模块 id ' + JSON.stringify(id));
    return import('../' + '../modules/' + key + '.js');
}
export const VER = 'tests/_lib/install-mechanics.mjs V1.1.0';
