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
    // 新直道按最高炮管与回弹预留足点之上的实际范围。两行会挤小塔身时收为一行。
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
/** 佟楼和村委会仍用于建设、名册等界面，村中只摆放电子厂。 */
export const HERO_COMMITTEE_PROP = "building:hero-committee";
export const FACTORY_PROP = "building:factory";
export const HOUSE_PROP = "building:house-a";
export const FACTORY_FRAME = "motion_factory_body";
export const HERO_COMMITTEE_FRAME = "hero_committee";
/** 原画局部以中心脚点定位。厂门中线 1134、画布中心 1186，前沿净空须大于行人避让半径。 */
export const FACTORY_YARD = {
    doorOffsetX: -52, doorClearance: 13, doorwayGap: .8, wrenchSize: 23, wrenchGap: 6,
    // VillageGarden/bake.cjs 两种屋顶共用门窗尺寸；短屏只把上方 200 像素压至 164。
    width: 540, height: 452, lowHeight: 416, lowFrame: "yard_factory_low",
    // 720 设计宽度下，右侧保留 12；门前留足点击和行走区，左侧让开中场人物。
    right: 708, maxWidth: 252, shortWidth: 218, shortHeight: 250, frontGap: 28
} as const;
/** 桃树溪池和菜圃的原画裁区，庭院跟随村内可见高度缩放，人物只在两者之间停留。 */
export const GARDEN = {
    peach: { frame: "yard_peach", width: 340, height: 686, maxWidth: 164 },
    patch: { frame: "yard_patch", width: 276, height: 162 },
    // 白天载具停在溪岸和人行区之间，守夜出发点沿用战斗配置。
    scooter: { x: 205, y: 904 },
    pathLeft: 210, pathRight: 406
} as const;
/** 村民大小为纯表现倍率，与同一布局中复用 personScale 的淡紫儿和战技独立。 */
export const RESIDENT_ART_SCALE = 1.2;
/** 村民从城门到村内底边的表现倍率。常用站位的可见高度差约 27%，脚点、步幅和年龄体型基准沿用原规则。 */
export const RESIDENT_ART_DEPTH = { far: .84, near: 1.15 } as const;
// 山石门按原村口中心绘制，排序足点稍前于左右栏杆以盖住接缝。
export const VILLAGE_GATE = prop("building:gate", "motion_gate_body", 307, 730.875, 106, 108, 14);
const towerProp = (p: GroundPoint, i: number) => prop(`tower:${i}`, "building_tower_pad", p.x - TOWER_VIEW.size / 2,
    p.y + TOWER_VIEW.top, TOWER_VIEW.size, TOWER_VIEW.footprintWidth, TOWER_VIEW.footprintDepth);
// 两侧沿用原墙脚和排序。无字栏杆仅出一张图，东侧在门柱背后镜像搭接，牌匾单独摆放。
export const VILLAGE_FENCE = { west: "wall:0", east: "wall:1", frame: "building_palisade_stone" } as const;
export const VILLAGE_PROPS: VillageProp[] = [
    { id: VILLAGE_FENCE.west, frame: VILLAGE_FENCE.frame, x: 134, y: 830, size: 268, footprint: null },
    { id: VILLAGE_FENCE.east, frame: VILLAGE_FENCE.frame, x: 586, y: 830, size: 268, footprint: null },
    // 参考高度下的投影。实际显示和门槛随当前视口重新布局。
    { id: FACTORY_PROP, frame: FACTORY_FRAME, x: 599, y: 1010, size: FACTORY_YARD.width,
        footprint: { left: 498, right: 700, top: 980, bottom: 1010 } },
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
    // 以近景成年人的可见宽度分开闲逛终点，减少并排驻足时遮脸。
    standingGap: 62,
    // 闲逛到站后短暂停留，纯表现秒，不改变村民岗位、产出或守夜规则。
    waitingRest: { minimum: 1.8, spread: 2.7 },
    // 白天演出错峰放行，同类每次只派一人。间隔取穿过村庄和半段塔路的大致耗时，单位为表现秒。
    outings: { heroGap: 10, firstHero: 1, firstWorker: 4, workerGap: 9, firstResident: 6, residentGap: 12 },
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
    // 最右的席位在厂房背后，移至左侧，避免入夜时从屋内穿出。
    leftFrontNightSeat, ...CAMP_STOPS.slice(8, -1), { x: 204, y: 972 }
];
/** 成家后的纯视觉庆祝：两人到齐才显示 2.4 秒红心；不延迟成家存档，也不阻塞守夜。 */
export const WEDDING = {
    // 高清人物头顶距足底约38~43px；红心下缘放在48px处，最多上浮3px，不挡脸。
    // 保留52px红心，位置与精英/屏幕人物缩放同步，不改变成家时序与持续时间。
    heartSeconds: 2.4, heartSize: 52, headOffset: 48, rise: 3, fadeIn: .2, fadeOut: .5,
    pulse: .08, pulseSeconds: .8
} as const;
/** 中央草坪使用固定顺序。换屏后继续沿用目标下标，交接位置随佟楼移除改在村门内。 */
export const VILLAGE_STOPS = {
    outings: [{ x: 330, y: 520 }, { x: 400, y: 690 }, { x: 380, y: 580 }],
    residenceDoor: [{ x: VILLAGE_GATE.x, y: VILLAGE_GATE.y }],
    homes: [896, 936, 976, 1014, 855].reduce<GroundPoint[]>((stops, y) =>
        stops.concat([214, 258, 362, 402].map(x => ({ x, y }))), []),
    factoryDoor: [{ x: 599 + FACTORY_YARD.doorOffsetX * FACTORY_YARD.shortWidth / FACTORY_YARD.width,
        y: 1010 + FACTORY_YARD.doorClearance }],
    rest: CAMP_STOPS, nightRest: NIGHT_CAMP_STOPS,
    // 前五个为户外成人首选站位，前后三人和两人错排，其余供闲逛和多人家庭错位。
    waiting: [
        { x: 309, y: 1018 }, { x: 226, y: 1002 }, { x: 400, y: 1015 },
        { x: 275, y: 931 }, { x: 377, y: 910 },
        ...[978, 938, 898, 858].reduce<GroundPoint[]>((stops, y) =>
            stops.concat([GARDEN.pathLeft, 249, 288, 327, 366, GARDEN.pathRight].map(x => ({ x, y }))), [])
    ],
    wedding: [{ x: 330, y: 990 }, { x: 370, y: 990 }],
    towers: TOWER_DISPLAY_PADS.map(p => ({ x: p.x, y: p.y + 54 }))
};
