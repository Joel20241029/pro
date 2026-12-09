# 田埂史莱姆

`master.png` 是已审核蠕动预览的透明底母图。运行 `node res/source/rendered2d/production/slime/render-crawl.mjs` 可重新生成六张 100×100 透明帧，依次对应起步、压低、前探、伸展、收拢和回弹。母片共用 `(50, 87.5)` 接地点。游戏使用预制体的独立地影。

逻辑敌人 `enemy_raider`、资源动作入口 `enemy_raider_walk` 和原有行走距离保持兼容，战斗预告和玩法说明显示「田埂史莱姆」。六帧的资源 ID 为 `enemy_slime_walk_00` 至 `enemy_slime_walk_05`。

重生成母片后，更新两份配方中的源哈希和帧哈希，再按[资源工具说明](../../../../tools/README.md)更新制作工程、运行资源和微信包。
