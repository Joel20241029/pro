/** 高清制作输入。这里只定义图片裁切/尺寸/共同足点，不定义玩法数值。
 * generated 为原始生成稿；directions/labor 为可编辑 Blender 源离线渲染。
 * 坚持真实方向，不通过镜像改变持物手或光源。未选中的 candidate 不发布。
 */
/** 2026-11-16批准的新怪物：每张母图是一整套循环，固定画布不逐帧缩放。
 * 六帧小怪/八帧首领，裁格边界采用四舍五入，支持1774×887的偶数行母图。
 */
export const enemySources = Object.fromEntries([
    ['commander',8], ['wolfking',8], ['tuskking',8], ['shaman',8]
].map(([kind,count]) => [kind, Array.from({length:count}, (_,cell) => ({sheet:'rework/'+kind, columns:count/2, rows:2, cell}))]));
/** 四个结构档对应既有1/4/8/12级；中间等级在同一主体上增添结构件。 */
export const buildingSheets = {
    ARROW: 'arrow_bases', STONE: 'stone_bases', SLOW: 'frost_bases',
    // 农田四档共用同一作物分区：后左麦、后右卷心菜、前左番茄、前右胡萝卜；只改变外观。
    HOUSE: 'houses', FARM: 'farms_mixed_crops', LOGGING: 'logging', GATE: 'gates'
};
export const componentCells = [
    'bow_right', 'bow_left', 'sling', 'crystals',
    'rivet', 'banner', 'foundation', 'crest',
    'wheel', 'lantern', 'grain', 'brace'
];
export const iconCells = [
    'food', 'wood', 'population', 'build', null, 'logging', 'family', 'heart',
    'arrow', 'stone', 'slow', null, 'baby', 'view', 'trophy', null
];
/** 战斗杂物原稿为四列三行，按画面顺序切格；右下格留空。 */
export const battleLootIconCells = [
    'boxers', 'chili', 'bra', 'wig', 'stockings', 'heels', 'leather_pants', 'eye_mask', 'chrysanthemum', 'tissue', 'quail_eggs'
];
export const detailCells = [
    'fx_arrow', 'fx_stone', 'fx_ice', 'fx_hearts',
    'emote_happy', 'emote_proud', 'emote_sleepy', 'emote_peaceful',
    'emote_loving', 'emote_curious', 'deco_pear_pair', 'deco_blossom_ivory'
];
/** 明亮田园正式皮肤。实际主体裁框保留2px抗锯齿，排除生成稿远处的透明噪点。
 * 切边单位是高清母图像素；scale仅缩放背景绘制，文字和点击区域保持逻辑尺寸。
 * 按钮保留完整圆角，卡片和木框分别保留各自边宽，不共用一个九宫格值。 */
export const panelCells = [
    ['panel_button_green', [31,147,361,147],128,40,.5],
    ['panel_button_gold', [447,147,359,147],128,40,.5],
    ['panel_button_red', [863,148,360,146],128,40,.5],
    ['panel_button_disabled', [31,557,361,147],128,40,.5],
    ['panel_card', [445,493,365,268],192,32,.5],
    ['panel_card_disabled', [861,493,364,269],192,32,.5],
    ['panel_parchment', [35,866,352,349],256,48,.75],
    ['panel_header', [446,964,362,148],128,40,.5],
    ['panel_anchored_tip', [861,964,362,148],128,40,.5],
    ['panel_portrait_frame', [445,493,365,268],128,24,.5]
].map(([id,crop,height,edge,scale]) => ({id,crop,height,nineSlice:{top:edge,right:edge,bottom:edge,left:edge,repeat:0,scale}}));
export const environmentSources = [
    { id: 'deco_tree_oak', source: 'design/hd2d/environment/tree_oak_layers.png', crop: [140, 60, 956, 824] },
    { id: 'deco_tree_pine', source: 'design/hd2d/environment/tree_pine_layers.png', crop: [280, 53, 614, 850] },
    { id: 'deco_village_sign', source: 'design/hd2d/environment/sign.png', crop: [70, 44, 1627, 808], width: 256, height: 144 },
    { id: 'deco_rocks', source: 'design/hd2d/environment/rock_cluster.png', crop: [142, 178, 920, 923] },
    { id: 'deco_blossom_pink', source: 'design/hd2d/environment/flower.png', crop: [153, 102, 981, 956], width: 96, height: 96 },
    { id: 'deco_apple_pair', source: 'design/hd2d/environment/fruit_apple.png', crop: [96, 58, 320, 383], width: 96, height: 96, alphaCutoff: 0 }
];
