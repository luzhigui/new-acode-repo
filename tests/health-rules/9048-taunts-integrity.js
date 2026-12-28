export const VER = 'tests/health-rules/9048-taunts-integrity.js V1.1.0';
import { getGameData, loadGameData } from '../../core/201-config-5v5.js';
import { ROLE_TYPES } from '../../infra/106-battle-enums.js';
loadGameData().catch(() => { });
export const rule170 = {
    group: '内容数据对账',
    name: '台词池双向一致性(taunts)',
    test: function (ctx, log) {
        var data;
        try {
            data = getGameData();
        } catch (e) {
            return 'skip';
        }
        var chars = data.characters || {};
        var taunts = data.taunts || {};
        var issues = [];
        for (var name in chars) {
            if (!Object.prototype.hasOwnProperty.call(chars, name)) continue;
            var c = chars[name];
            if (!c || typeof c !== 'object') continue;
            var charTaunts = c.taunts;
            if (!charTaunts || !Array.isArray(charTaunts.attack) || charTaunts.attack.length === 0) continue;
            var topEntry = taunts[name];
            if (!topEntry || !Array.isArray(topEntry.attack) || topEntry.attack.length === 0) {
                issues.push(name + '：taunts 配在 characters 里但顶层 taunts 无对应 attack 池'
                    + '（引擎只读顶层，按名查→回退职业池；自定义职业或职业池缺失即运行时 throw）');
            }
        }
        for (var tName in taunts) {
            if (!Object.prototype.hasOwnProperty.call(taunts, tName)) continue;
            var t = taunts[tName];
            if (!t || typeof t !== 'object') continue;
            if (tName === 'zhangNear' || tName === 'def' || tName === 'hp') continue; // 特殊结构键，非角色/职业池
            if (!Array.isArray(t.attack) || t.attack.length === 0) {
                issues.push(tName + '：顶层 taunts 池存在但 attack 为空数组（getRandomTaunt 取到空池仍抛「台词池缺失」）');
            }
        }
        var roleNames = [];
        try {
            for (var rk in ROLE_TYPES) {
                if (!Object.prototype.hasOwnProperty.call(ROLE_TYPES, rk)) continue;
                if (ROLE_TYPES[rk] && roleNames.indexOf(ROLE_TYPES[rk]) < 0) roleNames.push(ROLE_TYPES[rk]);
            }
        } catch (e) { /* ROLE_TYPES 取不到由自证断言接管 */ }
        var rolesData = data.roles || {};
        for (var rname in rolesData) {
            if (!Object.prototype.hasOwnProperty.call(rolesData, rname)) continue;
            if (roleNames.indexOf(rname) < 0) roleNames.push(rname);
        }
        if (roleNames.length < 5) {
            issues.push('（自证）职业清单只解析到 ' + roleNames.length + ' 种（下限 5）'
                + ' —— 判据③抽取器已腐烂，新加职业无台词池将查不出');
        }
        for (var ri = 0; ri < roleNames.length; ri++) {
            var rn = roleNames[ri];
            var rp = taunts[rn];
            if (!rp) {
                issues.push(rn + '：职业「' + rn + '」在顶层 taunts 无池'
                    + '（单位 role 为该职业且无同名专用池 ⇒ getRandomTaunt/getKillTaunt 直接 throw「台词池缺失」崩进程）');
                continue;
            }
            if (!Array.isArray(rp.attack) || rp.attack.length === 0) {
                issues.push(rn + '：职业「' + rn + '」顶层 taunts 的 attack 为空（getRandomTaunt 取到空池仍抛）');
            }
            if (!Array.isArray(rp.kill) || rp.kill.length === 0) {
                issues.push(rn + '：职业「' + rn + '」顶层 taunts 的 kill 为空（getKillTaunt 取到空池仍抛）');
            }
        }
        if (issues.length > 0) {
            return { fail: true, msg: '台词池不可达 ' + issues.length + ' 项：' + issues.join('；') };
        }
        return { fail: false, msg: '台词池双向一致（characters 配了台词的 ' + Object.keys(chars).filter(function (n) {
            var ct = chars[n] && chars[n].taunts;
            return ct && Array.isArray(ct.attack) && ct.attack.length > 0;
        }).length + ' 个角色顶层全部可达）' };
    }
};
