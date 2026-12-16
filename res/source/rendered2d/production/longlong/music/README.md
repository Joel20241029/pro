# 全场跟拍与紫金音符

2026-12-16 使用 ImageGen 生成[透明母稿](sheet.png)。标题参照淡紫儿飞速旋转落地字效 `fx_patrol_bang` 的金橙色面、亮边、深红挤出和斜体字形。音符采用单个八分音符、饱满的椭圆符头和粗弯旗尾，左右轮换时保持统一轮廓。

| 素材 ID | 原稿矩形 x,y,w,h | 运行画布 | 锚点 x,y |
| --- | --- | --- | --- |
| fx_longlong_title | 52,38,1450,440 | 268×81 | 134,40.5 |
| fx_longlong_violet | 140,571,472,432 | 96×88 | 27,65 |
| fx_longlong_gold | 927,571,472,432 | 96×88 | 27,65 |

上方的标题以整行居中。下方两枚音符用符头中心对齐掌心与环身位置。编辑入口为 `res/source/asset_recipe.json`，与 `res/source/rendered2d/production_recipe.json` 同步。三帧直接从母稿等比采样，使用 `res/tools/build-resources.mjs --work <Downloads任务目录> --sync` 构建。可在[原稿与游戏散图预览](../../../../../preview/art-sources.html)按素材 ID 核对裁切和图集。

动画由 `project/LayaProject/src/view/LonglongVisuals.ts` 驱动。检查符头与离手帧、左右轮换、移动目标、失效清理和暂停。守夜图集会在换场时释放，重新进入守夜后要重新绑定三张贴图。
