# 村民静态立绘

[村民面板](../../../../editor/VillagerPanel/README.md) 直接使用以下四张透明图，无动画序列。立绘沿用确认稿的定格形象。以可见像素为裁框，长边控制在 96 像素以内。

| 素材 | 运行尺寸 | 预览 |
| --- | --- | --- |
| `hd_blue_down_idle` | 64 × 96 | ![蓝衣](../../../../runtime/characters/hd_blue_down_idle.png) |
| `hd_red_down_idle` | 85 × 96 | ![红衣](../../../../runtime/characters/hd_red_down_idle.png) |
| `hd_baby_idle_1` | 69 × 83 | ![孩子](../../../../runtime/characters/hd_baby_idle_1.png) |
| `hd_elder_chair` | 72 × 96 | ![老人](../../../../runtime/characters/hd_elder_chair.png) |

另外三张独立背影保留 144 × 144 原有取景和脚点，供老坛儿冲锋和淡紫儿旋转技能使用。它们保持 `hd_blue_up_idle`、`hd_red_up_idle`、`hd_elite_male_up_idle` 这三个 ID，均无配套村民动作。

[定格对照表](review-frames.json) 的 `master` 和 `rectangle` 记录在 `masters/` 七张整稿中的原始选区。`cels/` 是可单独编辑的透明定格片。调整定格时一并更新[正式配方](../../../asset_recipe.json)中的选区、可见像素裁框、尺寸、脚点及源 SHA-256。按[资源说明](../../../../README.md#重建与迭代)构建后，通过[原稿对照页](../../../../preview/art-sources.html)检查运行图与图集位置。
