# 铸钟兽

`master.png` 为选定的暖黄铜造型原稿，`walk-strip.png` 为 ImageGen 制作的正面六帧慢步原稿。上排左脚支撑、右脚前摆，下排交换支撑腿。运行 `node res/source/rendered2d/production/bell/render-walk.mjs` 可从整张母图重导 100×100 透明帧。六帧固定缩放并共用 `(48, 82)` 的预制体足点及独立接地影。

沿用 `enemy_armored` 的守夜及存档标识和 `enemy_armored_walk` 动画入口，实际贴图为 `enemy_bell_walk_00` 至 `enemy_bell_walk_05`。与田埂史莱姆、紫钳田蟹一起按实际轮廓调整地图显示大小，配方里的 `stridePixels` 反向补偿显示缩放，保留每轮步行动画所经过的地图距离。

更新原稿后同步两份制作配方所记的母稿和逐帧哈希，再按[资源工具说明](../../../../tools/README.md)刷新制作工程、运行资源和微信包。
