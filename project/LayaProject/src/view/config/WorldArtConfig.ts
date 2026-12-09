import { HERO } from "../../config/HeroConfig";
import { NIGHT_PACE } from "../../config/RuleConfig";

/** 村民继续以原图九成作为城内外的角色美术基准。 */
const ACTOR_DISPLAY_SCALE = .9;
/** 英雄站姿、行走与攻击的可见高度统一提高 10%。该倍率只用于地图人物画面。 */
const HERO_DISPLAY_SCALE = 1.10;

/** 高清预渲染地图表现参数，单位为720逻辑画布。 */
export const WORLD_ART = {
    // 进村阶段的整图，将图集 pivot.y 当作墙脚线，随 GameLayout 映射战场和居民区。
    terrain: "map_scene_straight_road_v1",
    // 直道主图上下单独烘入的地表延展行数。与 bake-straight-road.mjs 的成品配准对应。
    straightEdgeRows: { north: 208, south: 326 },
    dayTint: "#ffffff", nightTint: "#9ca9bd",
    // 友谊路牌位于末排右塔和篱笆之间，固定等比显示。留出整块牌面以及上下净空，避免短屏把字压扁。
    friendshipSign: { frame: "deco_friendship_road_sign", width: 135, height: 60, right: 14, fenceGap: 34, captionGap: 8 },
    // 土面沿用场景的建筑占地。留出草土过渡和门阶前的裸土空间，单位为地图逻辑像素。
    buildingGround: {
        tower: { frame: "ground_tower_soil", side: 20, back: 12, front: 20 },
        // 村内树木绘在底图上，收进两侧和后缘，在门阶前留少量草土过渡。
        // 下排两栋贴近大树，外侧再按土面宽度收边，让短屏仍能看到门阶前的土色。
        house: { frame: "ground_house_soil", side: -18, back: -4, front: 10, residenceLeftInset: .52, factoryRightInset: .28 }
    },
    // 正面待机可见高度是城内外共同基准。一秒一轮、每轮两步是英雄共用的视觉节奏。
    villageActor: { standingHeight: 96 * ACTOR_DISPLAY_SCALE, displayScale: ACTOR_DISPLAY_SCALE, walkCycleSeconds: 1 },
    heroStandingHeight: 96 * ACTOR_DISPLAY_SCALE * HERO_DISPLAY_SCALE,
    // 开战前预分配原有存活及退场表现的常用节点，三倍怪群按实际可见数追加。
    enemyPoolReserve: 80,
    // 阴影贴图中心位于192画布约(96,142)，软边保留alpha。地面投影向右下偏移，照明来自左上。
    shadow: { centerX: .5, centerY: .74, actorWidth: .72, buildingWidth: .94, alpha: .36, x: 4, y: 3 },
    // 单张臭雾贴图同时用于翟毅脚下和接触目标。这里只定表现节拍与目标脚边尺寸，伤害与范围读战斗状态。
    zhaiyiStench: { frame: "fx_zhaiyi_stench", driftSeconds: 2.85, spreadSeconds: .92, contactSeconds: 1.9, contactWidth: 53 },
    // 真圆贴图旋转后由父节点投影成固定椭圆，由人物自然遮挡后缘。
    qualityRing: {
        frames: { ELITE: "fx_quality_elite", HERO: "fx_quality_hero", LEGENDARY: "fx_quality_legendary" },
        width: 59, heightRatio: .43, turnSeconds: 5.6, alpha: .88
    },
    // 高清牌面为256×144母画布，下方木桩不参与文字居中。
    // 小牌文字对齐原图木板的视觉中心，字体与窄牌面的可见高度匹配。
    // 原箭矢素材朝右上45度；显示时补偿这一角度，不改变飞行轨迹或逻辑命中。
    arrowAngleOffset: Math.atan2(81 - 20, 85 - 10) * 180 / Math.PI
} as const;

/** 距离选帧也对齐智卓守夜步态。常速位移除以每秒轮数，得到一轮的逻辑路程。 */
export const HERO_NIGHT_WALK_CYCLE_DISTANCE = HERO.steadyMovement.walk * NIGHT_PACE.movementBasis *
    WORLD_ART.villageActor.walkCycleSeconds / NIGHT_PACE.presentationRate;
