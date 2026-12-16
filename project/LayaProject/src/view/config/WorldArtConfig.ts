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
    // 夜间暖调只用于灯旁的石阶，地表另用月光矩阵。两侧路牌仍用原色。
    dayTint: "#ffffff", nightTint: "#ffe7c5",
    // 春日地图的夜间月光矩阵。利用土路的红绿差分离暖土和草叶，保留花木的蓝色高光与原透明度。
    moonlight: [
        .65, -.42, .31, 0, -23,
        .04, .91, .25, 0, -77,
        .08, .60, 1.14, 0, -62,
        0, 0, 0, 1, 0,
    ],
    // 两块牌按 1859 宽原画等比放置，牌底落在离墙脚约 56 的柱帽上。只镜像无字栏杆。
    villageSign: { frame: "deco_wenming_village_sign", width: 146, height: 74, fenceGap: 56 },
    // 友谊路牌独立留出末排塔牌的净空，短屏也保持原画的字形比例。
    friendshipSign: { frame: "deco_friendship_road_sign", width: 142, height: 74, right: 58, fenceGap: 56, captionGap: 8 },
    // 原画花丛各在牌面左柱脚。坐标相对各自墙脚，独立摆放以免镜像栏杆时花色和位置一起翻转。
    westFlowers: { frame: "deco_gate_west_flowers", x: -89, y: -24, width: 50, height: 34 },
    eastFlowers: { frame: "deco_gate_east_flowers", x: -73, y: -23, width: 62, height: 34 },
    // 土面沿用场景的建筑占地。留出草土过渡和门阶前的裸土空间，单位为地图逻辑像素。
    buildingGround: {
        // 172×44 铺石前缘在塔脚下方 6 单位，铜牌沿可见边界再留 5 单位，均不参与塔位和射程计算。
        tower: { frame: "ground_tower_soil", paving: ["ground_tower_paving", "ground_tower_paving_sprig", "ground_tower_paving_bloom"],
            front: 6, captionGap: 5 },
        // 村内树木绘在底图上，收进两侧和后缘，在门阶前留少量草土过渡。
        // 下排两栋贴近大树，外侧再按土面宽度收边，让短屏仍能看到门阶前的土色。
        house: { frame: "ground_house_soil", side: -18, back: -4, front: 10, residenceLeftInset: .52, factoryRightInset: .28 }
    },
    // 正面待机可见高度是城内外共同基准。一秒一轮、每轮两步是英雄共用的视觉节奏。
    villageActor: { standingHeight: 96 * ACTOR_DISPLAY_SCALE, displayScale: ACTOR_DISPLAY_SCALE, walkCycleSeconds: 1 },
    heroStandingHeight: 96 * ACTOR_DISPLAY_SCALE * HERO_DISPLAY_SCALE,
    // 二百沿用站姿头顶上方 21 像素的标记基线。双标各移半个间距，给空投圆标和涨跌箭头留出空隙。
    erbaiMarks: { lift: 21, halfGap: 17 },
    // 开战前预分配原有存活及退场表现的常用节点，三倍怪群按实际可见数追加。
    // 阴影贴图中心位于192画布约(96,142)，软边保留alpha。地面投影向右下偏移，照明来自左上。
    shadow: { centerX: .5, centerY: .74 },
    // 单张臭雾贴图同时用于翟毅脚下和接触目标。这里只定表现节拍与目标脚边尺寸，伤害与范围读战斗状态。
    zhaiyiStench: { frame: "fx_zhaiyi_stench", driftSeconds: 2.85, spreadSeconds: .92, contactSeconds: 1.9, contactWidth: 53 },
    // 真圆贴图旋转后由父节点投影成固定椭圆，由人物自然遮挡后缘。
    qualityRing: {
        frames: { ELITE: "fx_quality_elite", HERO: "fx_quality_hero", LEGENDARY: "fx_quality_legendary" },
        width: 59, heightRatio: .43, turnSeconds: 5.6, alpha: .88
    }
} as const;

/** 距离选帧也对齐智卓守夜步态。常速位移除以每秒轮数，得到一轮的逻辑路程。 */
export const HERO_NIGHT_WALK_CYCLE_DISTANCE = HERO.steadyMovement.walk * NIGHT_PACE.movementBasis *
    WORLD_ART.villageActor.walkCycleSeconds / NIGHT_PACE.presentationRate;
