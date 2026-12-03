# terrain

本分类的完整画布散图，由asset_recipe.json生成；实际发布状态查看每项runtime字段。不要把整个分类直接复制进微信包。

春日地图的母稿与配准稿位于 `res/source/rendered2d/production/terrain/spring-village/`。通过 `res/tools/hd2d/fit-village-map.mjs` 将土路配准到当前通行走廊，再按 `map_scene` 的配方同步。城门横路为图集的纵向锚点，村心石板绘制在地图里。

改线路线使用同一春日地图母画布的 `spring-road-v2.png`，在资源配方中单独登记为 `map_scene_spring_road_v2`。白天和新开的守夜使用改线路线。已开始的旧夜继续使用原地图页 `map_scene`，两张图的城门横路共享定位锚点。

两版配准图各有带「友谊路」木牌的合成稿。草肩木牌与落影都属于地表图页，左段木栅的村名牌属于栅栏素材。

宽直道用 `straight-road-shoulders.png` 作为无文字母图。调整路沿或右侧木牌后，先运行 `node res/tools/hd2d/bake-straight-road.mjs`，再用资源构建同步 `map_scene_straight_road_v1`。主画布为 1072×1467，墙脚在主图第 949 行。生成后上、下分别加 208 和 326 行无立体物件的延展地表，墙脚在整张贴图第 1157 行。
