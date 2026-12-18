# 外卖旭勇 · AIArt 整帧

[制作记录](registration.json)保留 8 张母图、53 项资源和 8 条动画索引。每格可反查实际提示词、任务号、原始参考摘要、母图格号和取框。解锁显影使用[单独合照原稿](../../../prologue/delivery-art.json)。改稿按[英雄 Skill](../../../../../.agents/skills/daidai-hero-animation/SKILL.md)重新组装请求。

正面待机取 xf2 第 1 格，立绘和人物图从原格独立采样。正背面各六格投掷、右面八格，按 contactFrame 交给纸袋。前后骑姿分别按 1、2、1、3 交替。宅急送单独使用三张正面骑行和 handoff 交餐图。空车和纸袋仍用 expressive-cast 中的独立道具，送达字样保留 prop-text 母图。侧面行走重点看卷发、耳位、眉眼、袖带、鞋和袋柄。

## 重建

1. 取 masterRect 整格。白底以 255 减最小 RGB 通道再乘原透明度，差值大于 56 的八连通主体填孔。外缘距离小于 2.1 像素时用差值减 12 再除以 100 作透明度，范围 0 到 1。透明稿取原透明度大于 0.4 的主体，保留距离 2.4 像素内透明度大于 0.06 的边缘。
2. 按 crop 左上右下去边，Lanczos 等比采样到 target 宽高，整格放到 target 左上角。世界动作制作画布 308×280，足点 (154,258)，运行减半。立绘和活动以 asset_recipe.json 的 sourceRect 为画布。原画不带圆影，左右共用右侧整帧。
3. 在仓库根目录执行 `node res/tools/build-resources.mjs --work "$HOME/Downloads/delivery-rebuild" --sync`。检查 [六格侧走](../../../../preview/animations/hero_delivery_right_walk.gif) 及末首接缝。以 clips 内的 ID 顺序为准，禁止按文件名排序。复核正背转向、镜像、离手、头像、显影、分包与实际播放。
