# 村民小院 · 第四版

[矢量原稿](bake.cjs) 保存小院、装饰和领取光效的分层绘制指令。小院草地使用固定种子，人物、文案、计数与图标单独摆放。[面板布局](../../../project/LayaProject/src/view/panels/PeoplePanels.ts) 使用 720 逻辑宽度、668 × 886 面板和 596 × 277 小院。所有人物仅用静态图。

村民标题采用[共用飘带](../../source/rendered2d/production/village-ribbon/README.md)，麦穗用于每日村礼。

## 现役拆件预览

下列图片直接引用运行散图。在[现役原稿对照页](../../preview/art-sources.html)按文件名去掉扩展名检索，可核对母图、导入源、图页和裁框。

| 用途 | 运行拆件 | 素材 ID |
| --- | --- | --- |
| 每日村礼与小院 | <img src="../../runtime/ui/resident-panel/resident_panel_grain.png" width="54"> <img src="../../runtime/ui/resident-panel/resident_panel_lawn.png" width="192"> <img src="../../runtime/ui/resident-panel/resident_panel_tag.png" width="88"> | `resident_panel_grain`、`resident_panel_lawn`、`resident_panel_tag` |
| 静态立绘 | <img src="../../runtime/characters/hd_baby_idle_1.png"> <img src="../../runtime/characters/hd_blue_down_idle.png"> <img src="../../runtime/characters/hd_red_down_idle.png"> <img src="../../runtime/characters/hd_elder_chair.png"> | `hd_baby_idle_1`、`hd_blue_down_idle`、`hd_red_down_idle`、`hd_elder_chair` |
| 人口和金额 | <img src="../../runtime/ui/icons/icon_population.png" width="64"> <img src="../../runtime/ui/icons/icon_coin.png" width="44"> | `icon_population`、`icon_coin` |
| 收支卡与待领、已领 | <img src="../../runtime/ui/resident-panel/resident_panel_leaves.png" width="120"> <img src="../../runtime/ui/resident-panel/resident_panel_pile.png" width="76"> <img src="../../runtime/ui/resident-panel/resident_panel_paid.png" width="76"> | `resident_panel_leaves`、`resident_panel_pile`、`resident_panel_paid` |
| 领取按钮 | <img src="../../runtime/ui/resident-panel/resident_panel_gloss.png" width="120"> <img src="../../runtime/ui/resident-panel/resident_panel_beam.png" width="62"> <img src="../../runtime/ui/resident-panel/resident_panel_star.png" width="32"> <img src="../../runtime/ui/resident-panel/resident_panel_flare.png" width="32"> <img src="../../runtime/ui/resident-panel/resident_panel_dust.png"> | `resident_panel_gloss`、`resident_panel_beam`、`resident_panel_star`、`resident_panel_flare`、`resident_panel_dust` |

[领取动效](../../../project/LayaProject/src/view/panels/LaborGlow.ts) 在 294 × 98 按钮内裁切扫光，星芒和尘点跟随按钮按压。2.4 秒一轮，只在允许领取时推进。小院的住宅、石墙、桃树、溪池与花草复用地图散图，层序、镜像及脚点见面板布局的 `courtyard`。调整共用原稿时一并检查地图和小院。

## 重建和验收

在仓库根目录执行。第一步只需要在制作环境中安装一次。

```sh
work="$HOME/Downloads/daidai-villager-bake"
npm install --prefix "$work" @napi-rs/canvas@1.2.1
NODE_PATH="$work/node_modules" node res/editor/VillagerPanel/bake.cjs
node res/tools/build-resources.mjs --work "$work/runtime" --sync
```

制作脚本输出到 [resident-panel 母图](../../source/rendered2d/production/resident-panel/)。资源构建按同名 ID 生成[运行拆件](../../runtime/ui/resident-panel/)，在 [manifest.json](../../manifest.json) 记录来源和哈希，随村庄 `characters` 图页同步。保留 11 张小图的原始画布和透明边距，渲染时使用 `fitContent=false`。离线画布库不进游戏。

[面板专项测试](../../../project/LayaProject/tests/people-panel.test.cjs) 覆盖新村、第四次守住后的累计未领、领取后停播、余额不足和大容量布局。运行预览时检查关窗保留收益、再次打开、扩建确认返回和切后台暂停。截图与对比文件放在 Downloads 本轮任务目录。
