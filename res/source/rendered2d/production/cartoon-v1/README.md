# 卡通美术重制

村庄建筑和界面的卡通母稿。现役村民形象见[静态立绘](../villagers-repaint/README.md)。

| 位置 | 内容 |
| --- | --- |
| `masters/simple/` | 人口图标、启动图和巡防所需的共享母图。 |
| `masters/` | 村庄建筑、地图装饰、图标的母图（含商品「靓哥的底线」的透明原稿 `liang-briefs.png`），以及上一稿的历史母图 |
| `registration.json` | 上一版逻辑画布内的素材裁框坐标，用于保留显示范围和脚点 |
| `frames/` | 渲染后的正式 PNG 输入，统一由资源配方打入图集 |
| `render-report.json` | 每张正式帧的画布、母版路径与 SHA-256 |

资源工程按正式配方加载。历史绘制工具 `render-cartoon.py` 的 `simple_actors.py` 仅裁取人口图标和启动图共用的两个静态人物。曹大壮的金环沿用原有绘法，单独输出为 `fx_caodazhuang_ring`。

`motion-quality.json` 保存命中特效贴图尺寸。尺寸配置只影响源纹理，播放时长、点击范围和战斗数值由运行时规则决定。

之后运行 `node res/tools/build-resources.mjs --work <Downloads内任务目录> --sync`。图集保留精灵 ID、帧序、画布和九宫格数据。历史制作源留在原目录。
