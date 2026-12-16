# 春日庭院制作

定稿原画在 [spring-yard/master.png](../../source/rendered2d/production/spring-yard/master.png)，尺寸 1473 × 1068。用同目录的 `bake.cjs` 编辑剪影、秋千绳索和坐板、天窗铰链、台灯、转子、鱼尾与落水轨迹。画面中的门楼、两块路牌和地面不随原画导入，游戏继续使用原有村门动画和场景。

从仓库根目录运行以下命令。依赖装在下载目录，脚本只重写本组原画拆件和正式配方中属于庭院的记录。

```sh
work="$HOME/Downloads/daidai-village-garden"
mkdir -p "$work"
npm install --prefix "$work" @napi-rs/canvas@1.2.1
NODE_PATH="$work/node_modules" node res/editor/VillageGarden/bake.cjs
node res/tools/build-resources.mjs --work "$work/runtime" --sync
```

- 电子厂在原画的裁区从 (916, 500) 起，宽 540、高 452。门中线位于局部 x=218。短屏只缩上方 200 像素至 164，门、台灯和台阶与底边同锚。常规主体也用于面板缩略。
- 屋顶 16 帧、台灯 13 帧。风扇单独绕轴旋转。秋千只存 21 帧半摆程，溪流 16 帧，锦鲤各用同一套 6 帧摆尾。裁区帧数或挂点变化时同步调整 `BuildingAmbient.ts`。
- 布局、门槛和导航在 `VillageScene.ts` 及 `config/VillageSceneConfig.ts`。调整后检查短屏的屋顶、厂门和工人脚点，再检查长屏、停工、读档、底部功能入口及守夜隐藏。
