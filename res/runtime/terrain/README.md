# terrain

本分类的完整画布散图由 `asset_recipe.json` 生成，发布状态查对应的 `runtime` 字段。微信使用资源构建生成的原生分包。

春日地图的原稿、配准稿和地表成品位于 `res/source/rendered2d/production/terrain/spring-village/`。`res/tools/hd2d/bake-straight-road.mjs` 从 `spring-terraces-master.png` 生成二者，并维护 `map_scene_straight_road_v1` 的来源记录。

主画布为 1072×1467，墙脚在主图第 949 行。南北各从原画采相邻区域共用接缝，整张贴图的墙脚在第 1157 行。石板、草坡和树林随地表绘制，建筑、大门、护墙和友谊路牌使用各自的精灵。
