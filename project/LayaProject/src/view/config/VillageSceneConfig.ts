import { PADS } from "../../game/GameConfig";
import { STRAIGHT_PADS } from "../../config/StraightRoadConfig";
export interface GroundPoint {
    x: number;
    y: number;
}
export interface Footprint {
    left: number;
    top: number;
    right: number;
    bottom: number;
}
export interface VillageProp extends GroundPoint {
    id: string;
    frame: string;
    size: number;
    footprint: Footprint | null;
    ground?: boolean;
    /** 短屏额外压缩显示尺寸，逻辑足点和占地独立维持。 */
    visualScale?: number;
    /** 村内树冠的小点缀：坐标和尺寸相对树宽，透明度控制视觉强度；随树遮挡，不独立置顶。 */
}
/** 128px塔源画布的实际弓口/投石兜/水晶挂点；仅表现，不移动逻辑塔位或射程。
 * 左侧1/3/6塔向右、右侧2/4/5塔向左。
 */
export const TOWER_VIEW = {
    // 三种塔按反馈统一从108放大到124（约15%），top同步上移15以保留原地面足点；空石圈仍约78宽。
    // 最大占地84×34与放大后的底座一致，三种塔共用可行走边界，实际攻击范围由 DefenseConfig 定义。
    size: 124, top: -95, canvas: 128, emptyScale: .63, footprintWidth: 84, footprintDepth: 34, facing: [1, -1, 1, -1, -1, 1, 1, -1],
    // 六塔以同屏八塔实显为基准放大 12%，短屏仍受实际排距和顶部留空限制。
    sixTowerScale: 1.12,
    // 在六塔当前实显上再放大两成。仅推移画面锚点，末排两行说明与城门之间保留该净空。
    sixTowerDisplayBoost: 1.20, sixTowerGateCaptionGap: 14,
    // 当前六塔直道使用完整的六塔目标比例；常见竖屏约比 .91 档大 6%，短屏仍由三排武器和双行标签净空限制。
    // 中排优先按远段是近段 85% 排布，净空不足时以武器及文字边缘为准。数值仅影响画面塔位和尺寸。
    centeredRows: { lift: [36, 55, 74], scale: 1, farGapRatio: .85, topHudGap: 4 },
    // 放大后的武器最高轮廓与顶栏之间预留空间。
    hudClearance: 176, hudEdgePadding: 8,
    // 塔脚离逻辑路边的余量含美术加宽的土路外沿及底座可见宽度。
    roadClearance: 38, upperLeftRoadClearance: 32, upperRightRoadClearance: 33, compactLowerLeftRoadClearance: 34,
    // 第五塔靠近内侧弯道，保留 25 像素草地余量，避免占地伸到土路。
    lowerRightRoadClearance: 25,
    // 第六座放在下段左弯内肩，逻辑底座仍留在路外。
    lowerLeftSixthClearance: 12,
    // 确认稿将春日第六座塔的显示足点上移 36，给门血留空，战斗索敌仍用原坐标。
    springSixthDisplayY: 662,
    // 同列四塔的显示间距。短屏只显示一行，把空间留给炮口和塔身。
    straightLabels: { compactRowGap: 112, font: 16, normalHeight: 34, compactHeight: 19, topGap: 3, rowGap: 4,
        // 末排靠篱笆时，一行标签侧排在塔外与草边之间。
        wallInset: 12, wallLabelWidth: 92, wallLabelY: -6 },
    // 新直道按最高炮管、旗尖、回弹预留足点之上的实际范围。两行会挤小塔身时收为一行。
    spreadLabelClearance: { maximumRise: 176, footGap: 6, nextTowerGap: 7, scaleForTwoLines: .68 },
    // 定稿炮管静止姿态，由 Weapon 与 Muzzle 相加，围绕足点放大 25%。
    muzzle: { x: 64 + (70.16 + 31.36 - 64) * 1.25, y: 120 + (57.28 - 29.12 - 120) * 1.25 }
} as const;
/** 显示塔位沿用存档塔位编号。战斗索敌使用常规高度基准，短屏绘制按下方各档避让。 */
export const TOWER_DISPLAY_PADS: readonly GroundPoint[] = PADS;
// 第六座沿左岸向北挪 52 个参考像素，足底和驻守说明留在血量读数上方。
// 仅移动画面锚点，塔位编号与战斗索敌坐标仍使用 PADS。
const sixthDisplay = [311, 638] as const;
/** points 为六个塔位的屏幕锚点。rightTowerLift 按第四、第五塔顺序沿路向北偏移。
 * 常规屏采用确认稿的 32、60；短屏依据三种塔的攻击轮廓、驻守标签和路牌位置收紧上移量。
 * 左岸第三塔各档上移 16 个参考像素，最短屏再向左收 9，避免与上移后的第六塔热区相撞。
 * 这些值只影响显示、交互及驻塔站点；改动时须核对道路净距与相邻塔的遮挡。
 */
export const TOWER_SCREEN_LAYOUTS = [
    { height: 492, rightTowerLift: [32, 22], scale: .80, points: [[214,351], [538,353], [166,651], [439,533], [545,690], sixthDisplay] },
    { height: 523, rightTowerLift: [14, 7], scale: .88, points: [[226,348], [540,356], [175,637], [401,509], [530,671], sixthDisplay] },
    { height: 593, rightTowerLift: [32, 38], scale: .88, points: [[228,362], [543,331], [175,627], [413,531], [530,682], sixthDisplay] },
    { height: 650, rightTowerLift: [32, 60], scale: .88, points: [[236,356], [543,314], [175,608], [401,526], [523,694], sixthDisplay] },
    { height: 700, rightTowerLift: [32, 60], scale: .88, points: [[238,360], [543,302], [175,590], [396,522], [514,698], sixthDisplay] }
] as const;
/** 既有固定地图与高清母画布足底（中心、15/16 高度）。占地仅覆盖底座，屋顶/树冠可以遮住行人。 */
function prop(id: string, frame: string, left: number, top: number, size: number, baseWidth: number, baseDepth: number): VillageProp {
    const x = left + size / 2, y = top + size * 15 / 16;
    return { id, frame, x, y, size, footprint: { left: x - baseWidth / 2, top: y - baseDepth, right: x + baseWidth / 2, bottom: y } };
}
/** 左上草坪保留原屋脚的排版锚点，供花草和旧战斗的步行起点使用，不创建建筑或占地。 */
export const PATROL_YARD = "yard:west";
/** 东侧靠城墙的村委会，与厂房前后分列。 */
export const HERO_COMMITTEE_PROP = "building:hero-committee";
/** 东侧第二排为制衣厂，工位沿厂门前沿摆放。 */
export const FACTORY_PROP = "building:factory";
export const HOUSE_PROP = "building:house-a";
export const FACTORY_FRAME = "motion_factory_body";
export const HERO_COMMITTEE_FRAME = "hero_committee";
/** 原地图三座房屋和左侧草坪的基准高度。短屏按这一高度算屋檐净空。 */
export const VILLAGE_BUILDING_HEIGHTS: Record<string, number> = {
    [PATROL_YARD]: 123, [HERO_COMMITTEE_PROP]: 113,
    [HOUSE_PROP]: 131, [FACTORY_PROP]: 126
};
/** 由定稿局部图的透明边换算到地图逻辑像素，挂点相对房身左上角。 */
export const COMMITTEE_FLAG = { clip: "motion_committee_flag", x: 134.164, y: -7.907, width: 52.8, height: 47.2 } as const;
/** 固定旗杆和旗面共用村委会的排序，旗杆只占一张图。 */
export const COMMITTEE_FLAGPOLE = { frame: "village_committee_flagpole", x: 124.034, y: 3.349, width: 16, height: 111.2 } as const;
/** 工厂入口、入场间隔与在岗标记，用于地图表现。 */
export const FACTORY_YARD = {
    // 厂门中线在门面原画 x≈37/188，换算至 150 宽基础画面，距离房身中心约 45。
    doorX: 500, doorOffsetX: -45, doorClearance: 13, doorwayGap: .8,
    wrenchSize: 23, wrenchGap: 6
} as const;
/** 佟楼门槛在 124 宽画面中心偏右约 3 像素。补位行人的足点放在导航占地边缘之外。 */
export const RESIDENCE_DOOR = { offsetX: 3, clearance: 8 } as const;
/** 房屋放大以脚点为中心。紧凑屏优先为城墙及同侧下排留出净空。 */
export const VILLAGE_HOUSE_SCALE = { normal: 1.2, rowGap: 8, gateGap: 12 } as const;
/** 直道村庄把前后两排建筑沿外侧布置，常规屏在旧 1.2 倍画面基础上加大四分之一。 */
export const STRAIGHT_VILLAGE_BUILDINGS = {
    scaleGrowth: 1.25,
    // 确认稿的前后排剪影。前排放大受原有屋檐净空限制，占地和步行站点仍使用原尺寸。
    depth: { far: .88, near: 1.10 },
    x: { [PATROL_YARD]: 112, [HOUSE_PROP]: 108, [HERO_COMMITTEE_PROP]: 598, [FACTORY_PROP]: 600 },
    // 左排只需留出底栏净空，右排额外要预留工人离开门槛的足点。
    frontGap: { [HOUSE_PROP]: 8, [FACTORY_PROP]: FACTORY_YARD.doorClearance + 1 },
    // 当两座放大屋身无法放进短屏高度时，先收紧装饰留白，保留可见间隙。
    compactGap: 6
} as const;
/** 当前六塔村庄从城门向前交错。depth 以城门到厂门前净空的高度为基准，scale 按地面远近放大各栋原画。
 * x 为 720 宽地图的脚点，给中央踏石和屏幕两侧留空。公用缩放上限保留原有屋身大小量级，短屏再按屋檐净空收紧。
 */
export const STAGGERED_VILLAGE_BUILDINGS = {
    maxScale: 1.36,
    sites: [
        { id: PATROL_YARD, x: 117, depth: .40, scale: .86 },
        { id: HERO_COMMITTEE_PROP, x: 586, depth: .50, scale: .96 },
        { id: HOUSE_PROP, x: 115, depth: .85, scale: 1.06 },
        { id: FACTORY_PROP, x: 602, depth: 1, scale: 1.15 }
    ]
} as const;
/** 春日底图拆出的屋脚点缀。坐标和宽度按所属屋身的原画显示比例换算，正 y 在屋前。
 * 前景点缀贴墙放置，叶冠搭过墙基。横向留出门阶、制衣工人出门线和中央踏石。
 */
export const VILLAGE_YARD_DECOR = [
    { frame: "yard_daisies", house: PATROL_YARD, x: -56, y: -48, width: 58 },
    { frame: "yard_gold_blooms", house: PATROL_YARD, x: -22, y: -43, width: 53 },
    { frame: "yard_sprig", house: PATROL_YARD, x: 12, y: -38, width: 19 },
    { frame: "yard_factory_pink", house: PATROL_YARD, x: -76, y: -37, width: 35 },
    { frame: "yard_sprig", house: PATROL_YARD, x: 51, y: 6, width: 22 },
    { frame: "yard_gold_blooms", house: HOUSE_PROP, x: 38, y: 3, width: 48 },
    { frame: "yard_gold_blooms", house: HERO_COMMITTEE_PROP, x: 16, y: 3, width: 38 },
    { frame: "yard_daisies", house: FACTORY_PROP, x: -5, y: 5, width: 36 },
    // 把右侧粉花从与墙身相交的底图移到墙脚前。宽度以长屏右边不裁花瓣为准。
    { frame: "yard_factory_pink", house: FACTORY_PROP, x: 56, y: 4, width: 24 },
    { frame: "yard_sprig", house: FACTORY_PROP, x: -64, y: -5, width: 22 }
] as const;
/** 村民大小为纯表现倍率，与同一布局中复用 personScale 的淡紫儿和战技独立。 */
export const RESIDENT_ART_SCALE = 1.2;
/** 村民从城门到村内底边的表现倍率。常用站位的可见高度差约 27%，脚点、步幅和年龄体型基准沿用原规则。 */
export const RESIDENT_ART_DEPTH = { far: .84, near: 1.15 } as const;
// 山石门按原村口中心绘制，排序足点稍前于左右栏杆以盖住接缝。
export const VILLAGE_GATE = prop("building:gate", "motion_gate_body", 307, 730.875, 106, 108, 14);
const towerProp = (p: GroundPoint, i: number) => prop(`tower:${i}`, "building_tower_pad", p.x - TOWER_VIEW.size / 2,
    p.y + TOWER_VIEW.top, TOWER_VIEW.size, TOWER_VIEW.footprintWidth, TOWER_VIEW.footprintDepth);
export const VILLAGE_PROPS: VillageProp[] = [
    // 左右石基栏杆在门柱背后搭接，仍以 y=830 为墙脚。村名牌属于左段素材。
    { id: "wall:0", frame: "building_palisade_west", x: 158.5, y: 830, size: 327, footprint: null },
    { id: "wall:1", frame: "building_palisade_east", x: 561.5, y: 830, size: 327, footprint: null },
    // 左下佟楼画布从 107 到 124；维持参考脚点 (170, 1017)，同步扩大底座占地。
    prop(HOUSE_PROP, "motion_house_body", 108, 900.75, 124, 112, 34),
    prop(FACTORY_PROP, FACTORY_FRAME, 477, 877.375, 150, 130, 25),
    prop(HERO_COMMITTEE_PROP, HERO_COMMITTEE_FRAME, 465.5, 806.8125, 125, 91, 24),
    VILLAGE_GATE,
    ...TOWER_DISPLAY_PADS.map(towerProp)
];
/** 当前地图多出的最后一排，旧图的场景与寻路均只使用原六座。 */
export const STRAIGHT_TOWER_PROPS = STRAIGHT_PADS.slice(PADS.length).map((p, i) => towerProp(p, i + PADS.length));
/** 林带合并为两个固定块。左右栅栏一直阻挡到门柱内侧，中央双扇门洞供村民通行。 */
export const LANDSCAPE_FOOTPRINTS: Footprint[] = [
    { left: 0, top: 260, right: 154, bottom: 764 }, { left: 566, top: 260, right: 720, bottom: 764 },
    { left: -7, top: 817, right: 319, bottom: 830 }, { left: 401, top: 817, right: 727, bottom: 830 },

];
/** 树冠随底图绘制，旧弯道仍按原五处树根绕行。 */
export const BAKED_TREE_FOOTPRINTS: readonly Footprint[] = [
    { left: 68, top: 1011, right: 90, bottom: 1026 },
    { left: 27, top: 821, right: 49, bottom: 836 },
    { left: 673, top: 1008, right: 695, bottom: 1023 },
    { left: 19, top: 923, right: 41, bottom: 938 },
    { left: 686, top: 886, right: 708, bottom: 901 }
];
/** 纯表现参数：逻辑像素/秒与秒；调整只改变行走节奏、驻足时间和离建筑的距离，不参与生产/战斗结算。 */
export const MOTION = {
    adultSpeed: 40, clearance: 7, cornerGap: 1,
    // 放大后的待命村民与固定歇脚点保留此足底间距，避免站定时相叠。
    waitingClearance: 24,
    // 闲逛到站后短暂停留，纯表现秒，不改变村民岗位、产出或守夜规则。
    waitingRest: { minimum: 1.8, spread: 2.7 },
    // 门前接近区略宽于门洞，纵向预留开门所需的步行距离。只驱动门扇表现。
    gateApproachWidth: 62, gateApproachDepth: 36,
    bounds: { left: 44, top: 275, right: 676, bottom: 1028 }
} as const;
/** 村中央的20个足底站点，避开建筑和厂房；新生儿从出生起使用其中的育儿位置。
 * 只作表现，不增加人口容量。按存活人物保留分配，不能以永久人口编号取模复用占位。
 */
export const CAMP_STOPS: GroundPoint[] = [
    { x: 286, y: 872 }, { x: 334, y: 872 }, { x: 382, y: 872 }, { x: 430, y: 872 },
    { x: 286, y: 912 }, { x: 334, y: 912 }, { x: 382, y: 912 }, { x: 430, y: 912 },
    { x: 286, y: 952 }, { x: 430, y: 952 }, { x: 286, y: 988 }, { x: 430, y: 988 },
    { x: 286, y: 1024 }, { x: 334, y: 1024 }, { x: 382, y: 1024 }, { x: 430, y: 1024 },
    { x: 334, y: 988 }, { x: 382, y: 988 }, { x: 244, y: 984 }, { x: 472, y: 972 }
];
const leftFrontNightSeat = { x: 111, y: 979 };
/** 夜间把城门内的八个休息席位挪到两侧，给淡紫儿集合与后拉留出空间。 */
export const NIGHT_CAMP_STOPS = [
    ...[[72, 852], [116, 852], [178, 860], [222, 858],
        [68, 950], [112, 950], [156, 960]].map(([x, y]) => ({ x, y })),
    leftFrontNightSeat, ...CAMP_STOPS.slice(8)
];
/** 成家后的纯视觉庆祝：两人到齐才显示 2.4 秒红心；不延迟成家存档，也不阻塞守夜。 */
export const WEDDING = {
    // 高清人物头顶距足底约38~43px；红心下缘放在48px处，最多上浮3px，不挡脸。
    // 保留52px红心，位置与精英/屏幕人物缩放同步，不改变成家时序与持续时间。
    heartSeconds: 2.4, heartSize: 52, headOffset: 48, rise: 3, fadeIn: .2, fadeOut: .5,
    pulse: .08, pulseSeconds: .8
} as const;
/** 地图表现站点均在建筑占地之外。 */
const residence = VILLAGE_PROPS.find(p => p.id === HOUSE_PROP)!;
export const VILLAGE_STOPS = {
    residenceDoor: [{ x: residence.x + RESIDENCE_DOOR.offsetX, y: residence.y + RESIDENCE_DOOR.clearance }],
    // 家门与中央休息点跨集合留出间距，避免一个回家、另一个休息时仍站在一起。
    homes: [
        // 左侧站位沿佟楼与巡防建筑前缘排布，右侧避开厂房底座。
        ...[[58, 950], [107, 950], [151, 950], [193, 958], [245, 968], [97, 989],
            [50, 1022], [182, 1027], [239, 1022], [459, 996], [620, 949], [641, 1024], [644, 970], [674, 932], [630, 850]].map(([x, y]) => ({ x, y })),
        // 左侧两个家门点避开花树，保留至少24像素的停留间距。
        ...[58, 98, 140, 182, 224].map(x => ({ x, y: x <= 98 ? 878 : 852 }))
    ],
    factoryDoor: [{ x: FACTORY_YARD.doorX as number, y: 1027 }],
    // 有意包含屋后与屋前的休息点，行人绕过墙基后会自然发生遮挡切换。
    rest: CAMP_STOPS,
    nightRest: NIGHT_CAMP_STOPS,
    // 南侧和中央草地留足满员的待命席。每排优先靠中间，座位离开两排房屋底座。
    waiting: [[53,1026],[101,1026],[185,1026],[240,1026],[275,1026],[318,1026],[362,1026],[405,1026],[448,1026],[648,1026],
        [64,985],[100,977],[254,990],[296,990],[337,990],[376,990],[417,990],[454,990],[650,979],
        [76,941],[113,946],[251,949],[295,949],[341,949],[390,949],[439,949],[484,949],[535,949],[580,949],[625,949],
        [264,899],[310,899],[358,899],[406,899],[453,899]]
        .map(([x, y]) => ({ x, y })).sort((a, b) => b.y - a.y || Math.abs(a.x - 360) - Math.abs(b.x - 360)),
    // 村中空地的双人会合点，与所有家门/工作点共用导航和足底遮挡；不新增建筑或家庭归属。
    wedding: [{ x: 330, y: 990 }, { x: 370, y: 990 }],
    towers: TOWER_DISPLAY_PADS.map(p => ({ x: p.x, y: p.y + 54 }))
};

/** 直道村中央的镜头站位。乡邻留在建筑内缘之间，工厂门口另由房身计算。 */
export const STRAIGHT_VILLAGE_STOPS = {
    homes: [[214,896],[258,896],[454,896],[484,896],[214,936],[258,936],[454,936],[484,936],
        [214,976],[258,976],[450,976],[484,976],[214,1014],[258,1014],[446,1014],[484,1014],
        [219,855],[263,855],[446,855],[484,855]].map(([x, y]) => ({ x, y })),
    waiting: [1018, 978, 938, 898, 858].reduce<GroundPoint[]>((stops, y) =>
        stops.concat([220, 256, 292, 328, 364, 400, 436, 472].map(x => ({ x, y }))), [])
        .sort((a, b) => b.y - a.y || Math.abs(a.x - 360) - Math.abs(b.x - 360)),
    // 当前六塔地图的佟楼盖住原左前夜间站位，沿同一地面高度移到屋侧空地。
    nightRest: NIGHT_CAMP_STOPS.map(stop => stop === leftFrontNightSeat ? { ...stop, x: 218 } : stop)
};
