# 屎来运转

2026-12-17 确认的无虫预演。ball.png 和 burst.png 为原创生成图中独立的球体、爆裂原画，仅保留这两格。修改后在本目录运行 node render.mjs 生成四张球面旋转稿，再由 res/tools/build-resources.mjs --sync 统一采样。配方见 source/asset_recipe.json。

fx_dung_roll_0 兼作战技图标，放村庄分包。其余三帧与 fx_dung_burst 放守夜分包。球心为位置锚点，距离决定转角，爆裂只用一张图。扬尘复用 spin-mud，玉米粒和泥点由 LaotanerVisuals 按落点生成。
