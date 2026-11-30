/** 高清预渲染地图表现参数，单位为720逻辑画布。 */
export const WORLD_ART = {
    // 进村阶段的整图，将图集 pivot.y 当作墙脚线，随 GameLayout 映射战场和居民区。
    terrain: "map_scene",
    dayTint: "#ffffff", nightTint: "#9ca9bd",
    // 以成年村民正面站姿约 96 逻辑像素为基准；村内六帧步态每秒走完一轮，移动速度另由路线决定。
    villageActor: { standingHeight: 96, walkCycleSeconds: 1 },
    // 三位英雄的地图角色、接地影和出手挂点统一放大 20%，碰撞、步频和射程沿用原值。
    heroScale: 1.2,
    // 开战前预分配原有存活及退场表现的常用节点，三倍怪群按实际可见数追加。
    enemyPoolReserve: 80,
    // 阴影贴图中心位于192画布约(96,142)，软边保留alpha。地面投影向右下偏移，照明来自左上。
    shadow: { centerX: .5, centerY: .74, actorWidth: .72, buildingWidth: .94, treeWidth: .88, alpha: .36, x: 4, y: 3 },
    // 真圆贴图旋转后由父节点投影成固定椭圆，由人物自然遮挡后缘。
    qualityRing: {
        frames: { ELITE: "fx_quality_elite", HERO: "fx_quality_hero", LEGENDARY: "fx_quality_legendary" },
        width: 59, heightRatio: .43, turnSeconds: 5.6, alpha: .88
    },
    // 高清牌面为256×144母画布，下方木桩不参与文字居中。
    sign: { x: .08, y: .18, width: .84, height: .22, font: 22 },
    // 小牌文字对齐原图木板的视觉中心，字体与窄牌面的可见高度匹配。
    friendshipSign: { x: .13, y: .135, width: .74, height: .235, font: 22 },
    // 原箭矢素材朝右上45度；显示时补偿这一角度，不改变飞行轨迹或逻辑命中。
    arrowAngleOffset: Math.atan2(81 - 20, 85 - 10) * 180 / Math.PI
} as const;
