# 晴天小院摆件

[晴天定稿](../../source/rendered2d/production/sunny-yard/master.png) 是 1536 × 1024 的 ImageGen 构图参考。只从中裁取两侧摆件，保留原有地形、分叉石径、门楼和人物。摄像机、塔位、草地与路面不由本工程生成。摆件无点击或寻路占地。

## 制作和重建

在仓库根目录执行。先用 [bake.cjs](bake.cjs) 从定稿裁出小部件，再同步 Laya 资源。母图裁框、遮罩、羽化和来源指纹由该脚本维护。面板原片仍由同一脚本按旧母图裁区输出。

```sh
work="$HOME/Downloads/daidai-village-garden"
mkdir -p "$work"
npm install --prefix "$work" @napi-rs/canvas@1.2.1
NODE_PATH="$work/node_modules" node res/editor/VillageGarden/bake.cjs
node res/tools/build-resources.mjs --work "$work/runtime" --sync
```

[原稿对照页](../../preview/art-sources.html) 可按下表素材编号反查图集位置、原稿和运行图。动态挂点以定稿裁框左上角为原点，运行贴图按裁区的一半导出，根节点在底边居中。昼夜共用花和枝杈，守村时只让篱笆、树和这两件静态部件向边缘退让。

| 位置 | 现役裁片 | 动作 |
| --- | --- | --- |
| 西侧石沿 | <img src="../../runtime/decorations/yard_rail.png" width="76"> <img src="../../runtime/decorations/yard_sunflowers.png" width="54"> <img src="../../runtime/decorations/yard_sparrow.png" width="36"> <img src="../../runtime/decorations/yard_wing.png" width="22"> | 花茎绕根摆动，麻雀在末根竹桩起跳、振翅和落地 |
| 方木凳 | <img src="../../runtime/decorations/yard_cards.png" width="78"> <img src="../../runtime/decorations/yard_card.png" width="21"> | 红桃牌底边固定，阵风掀角 |
| 西南角 | <img src="../../runtime/decorations/yard_harvest.png" width="94"> <img src="../../runtime/decorations/yard_wheat.png" width="51"> | 麦穗在捆绳处弯动，竹筛不动 |
| 东侧 | <img src="../../runtime/decorations/yard_persimmon.png" width="110"> <img src="../../runtime/decorations/yard_branch.png" width="104"> <img src="../../runtime/decorations/yard_autumn_leaf.png" width="26"> | 果篮和树根不动，树枝轻摆，单片柿叶下落 |
| 东南角 | <img src="../../runtime/decorations/yard_grill.png" width="85"> | 低矮烤炉，炭火和烟使用固定绘制节点 |

[VillageSceneConfig](../../../project/LayaProject/src/view/config/VillageSceneConfig.ts) 定义脚点、活动区和树枝裁区。[VillageScene](../../../project/LayaProject/src/view/VillageScene.ts) 用院内净高等比缩放。[BuildingAmbient](../../../project/LayaProject/src/view/BuildingAmbient.ts) 负责挂点、风、振翅和炉烟，[VillageWorld](../../../project/LayaProject/src/view/VillageWorld.ts) 负责入场、重排和昼夜切换。长短屏均需检查村牌、16 人同屏、载具、底部按钮与回拉区。

## 共用图与塔位

- [原桃树与菜畦母图](../../source/rendered2d/production/spring-yard/master.png) 供村民面板的静态桃树和菜畦使用。花瓣和闪光共用于面板和特殊守村。地图不再播放秋千、溪流或锦鲤。
- 塔脚石沿仅输出 <img src="../../runtime/decorations/ground_tower_paving.png" width="98"> 一张。原始母稿保留在 [tower-paving-master.png](../../source/rendered2d/production/terrain/building-ground/tower-paving-master.png)，[paint-building-ground.mjs](../../tools/hd2d/paint-building-ground.mjs) 只裁首行。空位、已建和路侧垫石共用同一张贴图，前草复用 yard_sprig。
- 空塔位的土面和石圈分别使用 [ground_tower_soil](../../runtime/decorations/ground_tower_soil.png) 与 [building_tower_pad](../../runtime/decorations/building_tower_pad.png)。塔基、门侧栏杆和花丛的尺寸与光影见 [VillageGround](../../../project/LayaProject/src/view/VillageGround.ts) 和 [WorldArtConfig](../../../project/LayaProject/src/view/config/WorldArtConfig.ts)。
