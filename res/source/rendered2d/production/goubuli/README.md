# 狗不理包子

![微信开发者工具动作预览](preview.gif)

预览取自 1.1.0179 第 34 波隔离场景。关闭其他来敌和防塔输出，保留真实战斗计时、包子飞行和城门受击。此 GIF 仅供对照，不进入运行包。

## 原稿与编辑

定稿七部件母图为同目录的 `parts.png`。三种脸、两种笼盖、包子和蒸汽脚共七个裁片。两只脚通过镜像错开三步，两个包子和飞行物共用同一裁片。

1. 在 `recipe.cjs` 调整原稿裁切框、图块大小和来源记录。执行 `node res/source/rendered2d/production/goubuli/recipe.cjs` 同步两份制作配方。
2. 在 `project/LayaProject/src/view/GoubuliVisuals.ts` 编辑走路姿势、双脚落点、盖子两次回弹和包子曲线。守村显示尺寸为 92，飞行包子在前 15% 的弹道内从笼内尺寸过渡到原定稿的 75%，撞门沿用飞行倍率。96 单位画布脚点为 (48, 86)，喷出帧为动作时间零点。敌情和守村共用这套组合方式。场景时钟、路程触发和两次伤害见 `src/config/EnemyConfig.ts` 的 `GOUBULI`。
3. 在项目根目录运行 `node res/tools/build-resources.mjs --work "$HOME/Downloads/daidai-goubuli-sync" --sync`。核对 `res/editor/BuildingWorkshop/assets/enemyAuthoring/textures/` 和 `res/runtime/enemies/` 的七个 `enemy_goubuli_*` 纹理、守村分包的 `frames.bin` 及对应图页。使用实际包更新预览，保留两次出笼、合盖和抵门受击。
