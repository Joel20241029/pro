# 公用命中核心图

0194 保留第三格的母版形状。这里的 80 像素源由 tools/hd2d/render-night-feedback.py 生成。现役图由 production/cartoon-v1 的登记和 render-cartoon.py 提供 320 像素原稿，交付时由 runtime-texture-sizes.mjs 采样到 192。核桃和秋葵的独立第三格保留在 production/tower-ammo。三组均使用 ImpactBurst.ts 绘制外层粒子，时长由 FeedbackConfig.ts 控制，见 doc/tech/72_轻量命中与分包索引.md。
