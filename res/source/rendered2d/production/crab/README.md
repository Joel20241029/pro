# 紫钳田蟹

`master.png` 是定稿正面紫色母图。运行 `node res/source/rendered2d/production/crab/render-run.mjs` 会按已审核的单轮步态生成六张 100×100 透明帧，两侧腿交替前后迈动。六帧共享预制体接地点 `(48, 82)`，运行时绘制独立接地阴影。

`enemy_runner` 继续作为原快速小怪的战斗和存档标识，`enemy_runner_walk` 继续作为动画入口，六张贴图 ID 为 `enemy_crab_walk_00` 至 `enemy_crab_walk_05`。原距离驱动步幅由两份制作配方共同记录。

母图更新后需同步两份配方的源哈希和帧哈希，再按[资源工具说明](../../../../tools/README.md)刷新制作工程、运行资源和微信包。
