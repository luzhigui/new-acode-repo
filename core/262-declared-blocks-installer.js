// core/262-declared-blocks-installer.js — content mechanics[].blocks 参数化效果积木统一安装器（从 core/216 拆出，逻辑零改动）
// 预估字节数：约 3.5 KB
export const VER = 'core/262-declared-blocks-installer.js V1.0.0';

import { registerSettlementHook } from '../infra/101-event-bus.js';
import { SIGNAL_TYPES } from '../infra/106-battle-enums.js';
import { withLegacyAbilityScope } from './247-ability-context.js';
import { runEffectBlocks } from './248-effect-instances.js';
import { resolveBlockSignal } from './261-mechanic-decl-schema.js';

// ═══════════════════════════════════════════════════════════
// 参数化效果积木（主梁 3）：content mechanics[].blocks 声明式安装
//   blocks: [{ key, params?, when?, priority? }]
//   · 不写 when：安装期立即按顺序执行（如开局给词条/护盾）；
//   · 写 when：挂到对应信号（SIGNAL_TYPES 的键名或信号字符串），触发时执行；
//     此时积木 ctx.unit/source=持有者角色，ctx.target=信号 data.target（没有则回落到持有者）。
//   积木列表由 modules/381-effect-blocks.js 注册到 core/248；未注册 key / 缺参数在安装期直接抛错。
// ═══════════════════════════════════════════════════════════
export function installDeclaredBlocks(eventBus, A, B, log, declarations) {
    for (const decl of declarations) {
        if (!Array.isArray(decl.blocks) || decl.blocks.length === 0) continue;
        const all = [...(A || []), ...(B || [])];
        const holder = all.find(u => u && u.alive && (u.name === decl.name || (u.state && u.state._originName === decl.name)))
            || all.find(u => u && (u.name === decl.name || (u.state && u.state._originName === decl.name)));
        if (!holder) continue;
        const installOne = () => {
            for (const block of decl.blocks) {
                const where = `角色 ${decl.name} 的 blocks.${block.key}`;
                if (block.when !== undefined) {
                    const when = resolveBlockSignal(block.when);
                    const priority = typeof block.priority === 'number' ? block.priority : 0;
                    registerSettlementHook({
                        when,
                        priority,
                        handler: (data) => {
                            const d = data || {};
                            const target = d.target || holder;
                            return runEffectBlocks([block], {
                                A: d.A || A, B: d.B || B, log: d.log || log,
                                unit: holder, source: holder, target, decl, data: d
                            }, where);
                        }
                    });
                } else {
                    runEffectBlocks([block], { A, B, log, unit: holder, source: holder, target: holder, decl }, where);
                }
            }
        };
        withLegacyAbilityScope({ owner: decl.name, type: 'blocks', label: 'blocks', holder, A, B, log }, installOne);
    }
}
