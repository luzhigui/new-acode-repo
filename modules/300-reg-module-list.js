// modules/300-reg-module-list.js — 机制装载清单单一真源（纯数据，无副作用；301 静态 import 顺序须与之一致，8007 打包清单由此派生）
// 预估字节数：约 1.2 KB
// V1.0.0 | 2026-12-28 Q2：从 modules/301 抽出的唯一清单镜像（不含已迁积木的 335）
export const REGISTER_MODULES = [
    './307-elite-imperial.js',
    './308-elite-sixsects.js',
    './312-elite-sixsects-pangyuanqiao.js',
    './314-elite-sixsects-hetaichong.js',
    './315-elite-sixsects-tangwenliang.js',
    './317-elite-mingjiao.js',
    './331-custom-effects.js',
    './324-elite-mingjiao-brother-laststand.js',
    './333-elite-mingjiao-crazy.js',
    './334-common-absorb.js',
    './337-elite-mingjiao-zhuangzheng.js',
    './338-elite-mingjiao-pengyingyu.js',
    './339-elite-mingjiao-zhangzhong.js',
    './340-common-mech-disciples.js',
    './341-common-mech-kongzhi.js',
    './342-elite-sixsects-san-du.js',
    './344-common-mech-poison-monk.js',
    './345-common-mech-ming-three.js',
    './346-elite-sixsects-kongxing.js',
    './347-elite-sixsects-m97.js',
    './348-elite-sixsects-zongweixia.js',
    './302-elite-skills.js',
    './365-nine-yang-guard.js',
    './373-energy-ult.js',
    './381-effect-blocks.js',
];

export const VER = 'modules/300-reg-module-list.js V1.0.0';
