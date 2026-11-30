# terrain

本分类的完整画布散图，由asset_recipe.json生成；实际发布状态查看每项runtime字段。不要把整个分类直接复制进微信包。

春日地图的母稿与配准稿位于 `res/source/rendered2d/production/terrain/spring-village/`。通过 `res/tools/hd2d/fit-village-map.mjs` 将土路配准到当前通行走廊，再按 `map_scene` 的配方同步。城门横路为图集的纵向锚点，村心石板绘制在地图里。
