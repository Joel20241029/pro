import { HUD } from "./HudConfig";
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
    // 在六塔当前实显上再放大两成。仅推移画面锚点，末排铭牌与城门之间保留该净空。
    sixTowerDisplayBoost: 1.20, sixTowerGateCaptionGap: 14,
    // 当前六塔直道使用完整的六塔目标比例；常见竖屏约比 .91 档大 6%，短屏仍由三排武器和铭牌净空限制。
    // 中排优先按远段是近段 85% 排布，净空不足时以武器及文字边缘为准。数值仅影响画面塔位和尺寸。
    // 六塔透视图右岸先出现，左岸按塔的显示倍率下移。基准差约占一排间距的三成，增大会挤占可用于塔身的高度。
    centeredRows: { lift: [36, 55, 74], scale: 1, farGapRatio: .85, topHudGap: 4, stagger: 64 },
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
    // 各排均按单行弹种铭牌的实际高度留空，避免短屏挤压塔身。
    straightLabels: { normalHeight: HUD.tower.plateHeight, topGap: 3, rowGap: 4,
        // 末排靠篱笆时，一行标签侧排在塔外与草边之间。
        wallInset: 12, wallLabelWidth: 92, wallLabelY: -6 },
    // 新直道按最高炮管与回弹预留足点之上的实际范围。
    spreadLabelClearance: { maximumRise: 176, footGap: 6, nextTowerGap: 7 },
    // 定稿炮管静止姿态，由 Weapon 与 Muzzle 相加，围绕足点放大 25%。
    muzzle: { x: 64 + (70.16 + 31.36 - 64) * 1.25, y: 120 + (57.28 - 29.12 - 120) * 1.25 }
} as const;
/** 显示塔位沿用存档塔位编号。战斗索敌使用常规高度基准，短屏绘制按下方各档避让。 */
export const TOWER_DISPLAY_PADS: readonly GroundPoint[] = PADS;
// 第六座沿左岸向北挪 52 个参考像素，足底和弹种铭牌留在血量读数上方。
// 仅移动画面锚点，塔位编号与战斗索敌坐标仍使用 PADS。
const sixthDisplay = [311, 638] as const;
/** points 为六个塔位的屏幕锚点。rightTowerLift 按第四、第五塔顺序沿路向北偏移。
 * 常规屏采用确认稿的 32、60；短屏依据三种塔的攻击轮廓、弹种铭牌和路牌位置收紧上移量。
 * 左岸第三塔各档上移 16 个参考像素，最短屏再向左收 9，避免与上移后的第六塔热区相撞。
 * 这些值只影响显示、交互及塔基占地；改动时须核对道路净距与相邻塔的遮挡。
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
/** 晴天定稿按原稿裁框挂在两侧。inset 从同侧屏边量到裁框，row 为脚点在庭院可见高度内的比例。
 * 高度按原比例缩放，最大宽度给英雄的错身点和车把留空。夜间只在边缘保留低矮的静物。
 */
export const GARDEN = {
    // 花茎和树枝以母图裁区的局部挂点摆动。守村在相同位置静绘，避免再烘两张整图。
    flowers: { frame: "yard_sunflowers", x: 0, y: 0, width: 192, height: 168 },
    branch: { frame: "yard_branch", x: 16, y: 4, width: 456, height: 286 },
    pieces: [
        { frame: "yard_rail", west: true, inset: 0, width: 344, height: 416, row: .55, night: true },
        { frame: "yard_persimmon", west: false, inset: 0, width: 472, height: 472, row: .56, night: true },
        { frame: "yard_cards", west: true, inset: 108, width: 232, height: 194, row: .63, night: false },
        { frame: "yard_grill", west: false, inset: 62, width: 274, height: 180, row: .78, night: false },
        { frame: "yard_harvest", west: true, inset: 0, width: 380, height: 328, row: .985, night: false }
    ],
    // 原画从墙脚到草地底边约 720 像素，窄庭院的树冠需控制在村牌以下。
    sourceHeight: 720, maxScale: .42,
    // 白天载具停在西侧石沿和人行区之间，守夜出发点沿用战斗配置。
    scooter: { x: 205, y: 904 },
    pathLeft: 174, pathRight: 508
} as const;
// 山石门按原村口中心绘制，排序足点稍前于左右栏杆以盖住接缝。
export const VILLAGE_GATE = prop("building:gate", "motion_gate_body", 307, 730.875, 106, 108, 14);
const towerProp = (p: GroundPoint, i: number) => prop(`tower:${i}`, "building_tower_pad", p.x - TOWER_VIEW.size / 2,
    p.y + TOWER_VIEW.top, TOWER_VIEW.size, TOWER_VIEW.footprintWidth, TOWER_VIEW.footprintDepth);
// 两侧沿用原墙脚和排序。无字栏杆仅出一张图，东侧在门柱背后镜像搭接，牌匾单独摆放。
export const VILLAGE_FENCE = { west: "wall:0", east: "wall:1", frame: "building_palisade_stone" } as const;
export const VILLAGE_PROPS: VillageProp[] = [
    { id: VILLAGE_FENCE.west, frame: VILLAGE_FENCE.frame, x: 134, y: 830, size: 268, footprint: null },
    { id: VILLAGE_FENCE.east, frame: VILLAGE_FENCE.frame, x: 586, y: 830, size: 268, footprint: null },
    VILLAGE_GATE,
    ...TOWER_DISPLAY_PADS.map(towerProp)
];
/** 当前地图多出的最后一排，旧图的场景与寻路均只使用原六座。 */
export const STRAIGHT_TOWER_PROPS = STRAIGHT_PADS.slice(PADS.length).map((p, i) => towerProp(p, i + PADS.length));
/** 林带合并为两个固定块。左右栅栏与门楼共同阻挡院内散步路线。 */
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
/** 纯表现参数：逻辑像素/秒与秒；调整只改变行走节奏、驻足时间和离建筑的距离，不参与战斗结算。 */
export const MOTION = {
    clearance: 7, cornerGap: 1,
    // 按头部宽度错开英雄驻足点，减少相互遮挡。
    standingGap: 62,
    // 错身点避开门楼前沿，为门槛和修理入口留出约半个身位的空间。
    yardClearance: 36,
    bounds: { left: 44, top: 275, right: 676, bottom: 1028 }
} as const;
