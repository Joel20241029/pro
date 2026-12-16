# 高清二维资源工具

当前入口见 [资源总说明](../README.md)，`--work` 指向 Downloads 内目录。发布图集按七类资源拆分，通过进村和守夜两段加载。

| 工具 | 用途 |
| --- | --- |
| `hd2d/bind-walk-character.py` | 从实测角色参数绑定八帧步态及独立站姿；四类分别配置 |
| `hd2d/verify-character-feet.py` | 检查刚性脚底、落地和足轴；不替代连续回放 |
| `hd2d/render-character-directions.py` | 固定灯光/镜头，完整骨骼转向，输出四向八帧及站姿 |
| `hd2d/prepare-production.mjs` | 显式裁切、统一母画布/足点、保留UI抗锯齿和皮肤专用九宫格 |
| `hd2d/prepare-native-prefabs.mjs` | 仅同步制作贴图和种子；保留现有.meta，原生prefab由Laya菜单保存 |
| `hd2d/extract-road-corridor.mjs` | 从历史独立路图提取通行走廊，生成 RoadGeometry.ts |
| `hd2d/bake-straight-road.mjs` | 由已配准的春日直道母图生成地表和南北延展带 |
| `build-building-layouts.mjs`、`build-enemy-layouts.mjs` | 从实际原生prefab生成运行布局与时间轴引用 |
| `build-resources.mjs` | 原图与裁边一致性校验、图集外扩、阶段白名单和正式工程同步 |
| `resource-bundles.mjs` | 七类资源与两个阶段的分配 |
| `prepare-native-subpackages.mjs` | 校验制作素材与工程同步结果，从源图生成两个微信原生 ASTC 分包 |
| `optimize-png-lossless.py`、`requirements-png.txt` | 历史版本主包 PNG 无损重编码工具 |

怪物的身体位置和地面阴影从 [enemy-layouts.mjs](../source/rendered2d/enemy-layouts.mjs) 同步到种子。使用 `prepare-native-prefabs.mjs --enemies-only` 更新怪物贴图和种子，由 Laya 菜单 `RefineHdEnemyAttachments` 保存原生 prefab，再运行 `build-resources.mjs --work <Downloads任务目录> --sync`。`build-enemy-layouts.mjs` 读取实际 `.lh` 并检查帧序、共同足点与阴影。

散件使用 AnySize 图集：单边上限 1024，页尺寸收紧到实际占位（含防串色外扩）；在不增加页数的候选中比较总像素。清单的 `rect` 是图集上的物理尺寸，`rotated: true` 表示存入时顺时针旋转 90°。Laya 读帧恢复原朝向，源画布、裁边偏移和脚点仍按原朝向记录；九宫格和整图地图不旋转。不透明整图地图通过无损排版和外扩检查后，以质量 94、4:4:4 编码为 JPG。

成年村民和共用的孩童角色发布上、下、左、右四向独立走路和站姿。背向步行使用 4 帧，其余方向使用 6 帧，画布足点、完整步幅和循环周期保持一致。六种成年村民的砍树与耕田共用左右各四帧的挥刀动作，按手部握点、刀尖落点与足底定位。照料者在孩子身边使用对应方向的站姿。

老人发布一张坐摇椅的画面和一张头像。摇椅原稿和可编辑场景位于 `source/rendered2d/characters/v5/elder/rest/`。以 `elder/elder_walk.blend` 为基础，由 `v5/authoring/render-elder-chair.py` 渲染。运行时围绕图集记录的椅脚接地点轻摆。四向行走母片留在制作目录。

两段加载的图集帧表、动画和布局数据使用单后缀 `.bin`，内容是 UTF-8 JSON。制作配方与可编辑源文件保留 JSON。

微信构建使用 Arm `astcenc` 生成 KTX1 图页。通用图页采用 ASTC 8×8，守村底图及活动散件采用 10×10，连胜、宅急送和吃腰子的独立背景采用 12×12。三档均用 `-thorough` 编码。Laya 编辑器读取制作图集。微信由原生分包加载 ASTC 图页，失败可重试。

```bash
node res/tools/build-resources.mjs \
  --work /Users/happyelements/Downloads/daidai-resource-build --sync
DAIDAI_ASTCENC=<astcenc可执行文件> node project/LayaProject/tools/build-wechat-delivery.mjs \
  <版本> <Downloads任务目录> <Laya CLI>
```

Blender自动化调用需加 `--python-exit-code 1`，并检查产物报告，不能只看默认退出码。旧3D、像素图和粒子工具仅保留历史，不是当前发布步骤。
