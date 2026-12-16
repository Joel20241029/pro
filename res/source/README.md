# 原始资源与制作依据

从 [原稿对照页](../preview/art-sources.html) 查游戏素材。正式配方 [asset_recipe.json](asset_recipe.json) 记录导入图、裁框、动作和脚点，图集裁边位置见对照页。共享大图、帧条及脚本生成图与成品的尺寸可能不同。旧的生成日志只代表制作时的脚本版本，实际取图以当前配方、原稿哈希及运行清单为准。

- 地图母图位于 [spring-village](rendered2d/production/terrain/spring-village/)，道路由 `tools/hd2d/bake-straight-road.mjs` 导出，接地贴片由 `tools/hd2d/paint-building-ground.mjs` 导出。花草石块共用独立的 `spring-flora-master.png`。
- [村民静态立绘](rendered2d/production/villagers-repaint/README.md)与[村民小院](../editor/VillagerPanel/README.md)随村庄分包加载。溪池、菜畦和秋千见 [春日庭院](../editor/VillageGarden/README.md)。史莱姆见 [动作母片](rendered2d/production/slime/README.md)。
- 修改后按 [重建与迭代](../README.md#重建与迭代) 同步并复查。现役配方之外的预留素材、共享组件和仍参与重建的骨骼参数一并检查。
