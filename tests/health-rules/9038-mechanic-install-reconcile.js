export const VER = 'tests/health-rules/9038-mechanic-install-reconcile.js V1.2.0';
import { getGameData, loadGameData } from '../../core/201-config-5v5.js';
import { buildMechanicDeclarations, validateMechanicDeclarations } from '../../core/216-skill-mechanisms.js';
import './_mech-handler-bundle.mjs';
loadGameData().catch(() => {});
export function checkMechanicInstall() {
    const gd = getGameData();
    if (!gd || !gd.characters) return []; // 数据尚未加载完成，本场不判（同 156 口径）
    const problems = [];
    try {
        validateMechanicDeclarations(buildMechanicDeclarations(gd));
    } catch (e) {
        problems.push(e.message);
    }
    return problems;
}
export const rule104 = {
    group: '数值回归',
    name: 'mechanics安装对账(类型↔注册表↔字段)',
    test: function () {
        const problems = checkMechanicInstall();
        if (problems.length === 0) return { fail: false };
        return { fail: true, msg: '复发：mechanics安装对账失败：' + problems[0] };
    }
};
