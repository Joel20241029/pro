# 失守时的智卓

[透明原稿](defeat_zhizhuo.png)为 256 × 280 的独立坐姿。使用 [AIArt 原画](../../rendered2d/production/zhizhuo/masters/loss.png)，以[智卓全身像](../../../runtime/characters/portrait_hero_zhizhuo_full.png)和[正面站姿](../../../runtime/characters/hero_zhizhuo_down_idle.png)为参考。[绘制提示词](prompt.txt)保留了服装、表情与姿势要求。

- 在 [制作配方](../../asset_recipe.json) 下查找 `defeat_zhizhuo`。原图保留上下左右的透明留白，按全画布 256 × 280 导出，再由现有工具裁边和装入村庄 UI 图集。通过[原稿索引](../../../preview/art-sources.html)对照原稿和运行散图。
- [DefeatPanel.ts](../../../../project/LayaProject/src/view/panels/DefeatPanel.ts) 是场景的可编辑排版。画布与备战页共用村口取景，智卓按 225 × 246 全画布摆放。城门裂纹、两只史莱姆、花草、标题、盾牌和战绩均由运行时组合，不需要另做整幅背景或序列帧。
- 重建时在仓库根目录运行 `node res/tools/build-resources.mjs --work /Users/happyelements/Downloads/daidai-defeat-art --sync`。按真实图集检查智卓双脚、盾牌、标题和两个按钮，在短屏另测六行事件提醒。
