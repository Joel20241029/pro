/** 英雄和独立召唤形象共用原图九成的高度基准。 */
const ACTOR_DISPLAY_SCALE = .9;
/** 英雄站姿、行走与攻击的可见高度统一提高 10%。该倍率只用于地图人物画面。 */
const HERO_DISPLAY_SCALE = 1.10;

/** 高清预渲染地图表现参数，单位为720逻辑画布。 */
export const WORLD_ART = {
    // 进村阶段的整图，将图集 pivot.y 当作墙脚线，随 GameLayout 映射战场和庭院。
    terrain: "map_scene_straight_road_v1",
    // 直道主图上下单独烘入的地表延展行数。与 bake-straight-road.mjs 的成品配准对应。
    straightEdgeRows: { north: 208, south: 326 },
    // 地表另用月光矩阵。两侧路牌及栏杆按门灯的远近单独着色。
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
    // 塔位空地与已建塔的石基共用足点和铭牌间距，单位为地图逻辑像素。
    buildingGround: {
        // 所有塔位共用一张石沿，草叶另外摆放。172×44 铺石原图收至 160×44，前缘在塔脚下方 6 单位，铜牌再留 5 单位，不参与塔位和射程计算。
        tower: { frame: "ground_tower_soil", paving: "ground_tower_paving",
            front: 6, captionGap: 5 },
    },
    // 正面待机可见高度是城内外共同基准。巡村一秒一轮，每轮两步。
    villageActor: { standingHeight: 96 * ACTOR_DISPLAY_SCALE, displayScale: ACTOR_DISPLAY_SCALE, walkCycleSeconds: 1 },
    heroStandingHeight: 96 * ACTOR_DISPLAY_SCALE * HERO_DISPLAY_SCALE,
    // 沿用原村内中景倍率（0.84 × 1.3），标准站高约 104。村内、守村与无尽的英雄及随身表现共用，独立于场景透视。
    heroMapScale: 1.092,
    // 阴影贴图中心位于192画布约(96,142)，软边保留alpha。地面投影向右下偏移，照明来自左上。
    shadow: { centerX: .5, centerY: .74 },
    // 单张臭雾贴图同时用于翟毅脚下和接触目标。这里只定表现节拍与目标脚边尺寸，伤害与范围读战斗状态。
    zhaiyiStench: { frame: "fx_zhaiyi_stench", driftSeconds: 2.85, spreadSeconds: .92, contactSeconds: 1.9, contactWidth: 53 },
} as const;

/** 沿用智卓审定步幅，普通行走每两步、车轮每轮动画走过的地图距离。仅影响选帧，不改变移速或技能时长。 */
export const HERO_WALK_CYCLE_DISTANCE = 42;
