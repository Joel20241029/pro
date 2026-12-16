# Laya可编辑源工程

使用 `BuildingWorkshop/BuildingWorkshop.laya`（LayaAir 3.4.2）。当前为高清预渲染二维，详细制作入口见 [资源总说明](../README.md)。

- `assets/buildingAuthoring/` 保存建筑预制体、分级布局、挂点、占地与原生时间轴。入口见 [建筑制作记录](../source/buildings/editor-manifest.json)。
- `assets/enemyAuthoring/` 保存怪物身体与配件挂点。编辑器纹理使用当前构建后的完整散图，按 [现役原稿对照页](../preview/art-sources.html) 定位。
- `assets/editor/Hd2dProduction*.ts`：在真实Laya编辑器实例化、保存并验证上述源工程。
- `Hd2dProductionBuildings.ls`、`Hd2dProductionEnemies.ls`：制作预览场景，不作为一个总prefab发布。

村民静态形象的原稿在 [villagers-repaint](../source/rendered2d/production/villagers-repaint/README.md)，小院、装饰和领取粒子由 [VillagerPanel](VillagerPanel/README.md) 生成。旧 world3d、particleAuthoring 及独立 HD 试样保留为编辑器工程，不进入当前包。

村内晴天摆件、塔脚共用石沿和村民面板共用图的可编辑原稿及动效配方见 [VillageGarden](VillageGarden/README.md)。城门、围栏和牌匾沿用原制作入口。

## 制作工程与现役图

`tools/hd2d/sync-workshop-texture.mjs` 使用最终运行散图更新建筑和怪物贴图。已登记的怪物特效依靠原有 PNG 的 .meta 识别，同步保留 UUID。制作预留件单独核对，不进入游戏白名单。

农田定位与导入共同使用 [作物裁框](../source/rendered2d/farm-pockets.json)。四档各四块使用对应的第 0 帧定位。编辑器整套布局按种子中实际引用的节点加载，保留农田、伐木场等只供编辑器使用的底图与原生布局配件。
