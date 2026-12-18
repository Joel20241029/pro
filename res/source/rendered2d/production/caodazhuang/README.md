# 曹大壮 · 2026-12-17

[制作记录](registration.json)的 masters 保存 AIArt 任务、参考图指纹和提示词。cells 记录每个素材的母图、格号、裁切矩形、定位和哈希。按宋磊定稿比较脸宽、脸高及下巴至鞋底的长度，不计发型。左右翻转使用右侧原画。

1. 按 masterRect 取整格。白底取距白色最远通道差值大于 56 的八连通主体并填孔。轮廓外距离小于 2.1 像素的透明度按差值减 12 再除以 100，限于 0 至 1。透明底则按原透明度大于 0.4 取主体，保留距离 2.4 像素内透明度大于 0.06 的原边缘。
2. 裁去全透明边。头像取正面待机上方 68%，全身图保留整人。按 target 后两项用 Lanczos 整帧缩放，再按前两项定位左上角。动作画布 480 × 424，脚点 (240,400)，运行纹理取原尺寸的 1/4。三向各走 6 格、攻击 4 格。拉弦、松手与收势沿用原序号。连发沿用同组姿势。腰子弹体及爆光仍取 kfx.png，金环沿用 cartoon-v1。
3. 在仓库根目录运行 `node res/tools/build-resources.mjs --work "$HOME/Downloads/caodazhuang-rebuild" --sync`。核验[动作预览](../../../../preview/animations/hero_caodazhuang_down_attack.gif)、四向本体与复制体、头像、立绘和[开村合影](../../../prologue/caodazhuang-art.json)。
