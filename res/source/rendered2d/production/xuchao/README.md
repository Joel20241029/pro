# 徐超 · 推掌发波

[整帧定位与母图记录](registration.json)保留 6 份 AI Art 母图、34 张独立原画、6 条动作和每格实际采用的来源位置。[解锁合影](../../../prologue/xuchao-art.json)单独登记。召唤同伴沿用独立的 telang 配方。

## 重建与复验

1. 用 masterRect 取母图对应整格。白底按 RGB 最低通道与白色差值大于 56 识别八连通主体并填孔。外缘不足 2.1 像素处按差值减 12 再除以 100 取透明度，限制在 0 到 1。按 crop 左、上、右、下裁切，以 Lanczos 整格等比采样并按 target 左、上、宽、高定位。立绘用 unified 第一格的清晰原画。
2. 正、右、背共享 288 × 244 的母画布，脚点 (144,215)。正面待机同时作抽卡头像。运行缩采样为 144 × 122，脚点 (72,107.5)。左向镜像右向，四辈儿复制体复用同一套帧。脚底不烘焙圆影。
3. [行走](../../../../preview/animations/hero_xuchao_right_walk.gif)每向六格，两次过脚为第 3 和第 6 格。[施法](../../../../preview/animations/hero_xuchao_right_attack.gif)四格，第三格推出光球。母稿中掌心相对脚点偏移为正面 (-36,-67)、右侧 (72,-72)、背面 (68,-107)。运行时按半尺寸换算，背向光球前段仍由人物遮挡。
4. 在仓库根目录通过 node res/source/prologue/compose.cjs 更新合影，运行 node res/tools/build-resources.mjs --work "$HOME/Downloads/xuchao-rebuild" --sync 同步图集和预览。按原图与输出哈希复查，另在村庄、守夜检查左右方向、起停、走攻、离手、落地与合照显影。

正面和右面推掌第三格分别取 front-release、side-release。对照蓄力和回收格检查嘴形、耳根和掌心，左面沿用右面镜像。
