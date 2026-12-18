# 韩达 · AIArt 整帧

[制作记录](registration.json)保留 9 张母图、49 项资源和 6 条动画索引。每格可反查实际提示词、任务号、原始参考摘要、母图格号和取框。解锁显影使用[单独合照原稿](../../../prologue/handa-art.json)。改稿按[英雄 Skill](../../../../../.agents/skills/daidai-hero-animation/SKILL.md)重新组装请求。

正面待机和立绘取 hf3 第 4 格，人形起变用第 5 格。投掷四格，第二格交给独立的 fx_handa_bra。三格变身、各向三格悬浮和一格冲刺由角色渲染器依次读取。分身复用粉色形态。检查眼镜和兜帽橙边、战衣及披风内外层，变身完成后按新形态比色。

## 重建

1. 取 masterRect 整格。白底以 255 减最小 RGB 通道再乘原透明度，差值大于 56 的八连通主体填孔。外缘距离小于 2.1 像素时用差值减 12 再除以 100 作透明度，范围 0 到 1。透明稿取原透明度大于 0.4 的主体，保留距离 2.4 像素内透明度大于 0.06 的边缘。
2. 按 crop 左上右下去边，Lanczos 等比采样到 target 宽高，整格放到 target 左上角。世界动作制作画布 308×280，足点 (154,258)，运行减半。立绘和活动以 asset_recipe.json 的 sourceRect 为画布。原画不带圆影，左右共用右侧整帧。
3. 在仓库根目录执行 `node res/tools/build-resources.mjs --work "$HOME/Downloads/handa-rebuild" --sync`。检查 [六格侧走](../../../../preview/animations/hero_handa_right_walk.gif) 及末首接缝。以 clips 内的 ID 顺序为准，禁止按文件名排序。复核正背转向、镜像、离手、头像、显影、分包与实际播放。

正面走路最后一格取 front-passing。核对从第五格经第六格回到第一格时，鼻尖肤色、鼻梁与镜片的边界连续。
