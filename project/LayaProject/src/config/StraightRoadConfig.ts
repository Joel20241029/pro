/** 宽直道随新夜保存。旧夜继续使用各自的路面、塔位和撞击规则。 */
export const STRAIGHT_ROAD_V1 = "STRAIGHT_ROAD_V1";
/** 同一块直道地形。新开夜使用独立的连续随机流，已开打的 V1 夜保留其横位。 */
export const STRAIGHT_ROAD_V2 = "STRAIGHT_ROAD_V2";
/** 新夜锁定拉开后的塔位和相应的战斗参数。V1、V2 继续按原塔列重演。 */
export const STRAIGHT_ROAD_V3 = "STRAIGHT_ROAD_V3";
/** 新夜把八塔各向路沿移 8 单位，仍用 V3 的耐久、驻场和弹药规则。 */
export const STRAIGHT_ROAD_V4 = "STRAIGHT_ROAD_V4";
/** 四排等距和更靠北的真实入口。旧夜继续使用各自的塔座和道路长度。 */
export const STRAIGHT_ROAD_V5 = "STRAIGHT_ROAD_V5";
/** 六塔新布局。村庄与新守夜共用；旧夜继续读取自己的八塔阵位。 */
export const STRAIGHT_ROAD_V6 = "STRAIGHT_ROAD_V6";
/** 六塔向路心内收并往北移，给第 5、6 塔脚下的两行文字留空。阵位编号与 V6 相同。 */
export const STRAIGHT_ROAD_V7 = "STRAIGHT_ROAD_V7";

/** 720 宽地图约 33% 的路面；逻辑路缘略向内，敌人脚部不踏到草边。 */
export const STRAIGHT_ROAD = {
    center: 360, left: 247, right: 473, entryY: 230, wallY: 790,
    // 混合战前世界种子、夜数和入场序号；不推进随机状态，并与外观抽样解耦。
    laneSeed: 0x53545247, seedSpan: 0x100000000,
} as const;

/** 四排面向道路。编号沿用六座旧塔的左右归属，两个新位追加在第四排。 */
export const STRAIGHT_PADS = [
    { x: 168, y: 310 }, { x: 552, y: 310 },
    { x: 168, y: 435 }, { x: 552, y: 435 },
    { x: 552, y: 560 }, { x: 168, y: 560 },
    { x: 168, y: 685 }, { x: 552, y: 685 },
] as const;

/** 同列多留 11 个逻辑单位，末排向篱笆靠拢；左右和存档编号沿用原顺序。 */
export const EXPANDED_PADS = STRAIGHT_PADS.map((pad, i) => ({ x: pad.x, y: [336, 472, 608, 744][Math.floor(i / 2)] }));

/** 实装的路肩塔位，留足塔座到土路的净距，并保留石弹和冰弹的入口盲区。 */
const SHOULDER_SHIFT = 8;
export const SHOULDER_PADS = EXPANDED_PADS.map(pad => ({
    x: pad.x + Math.sign(STRAIGHT_ROAD.center - pad.x) * SHOULDER_SHIFT, y: pad.y,
}));

/** 只替换纵向坐标。首排上移 24、末排下移 18，入口向北延长 32。 */
export const SPREAD_STRAIGHT_ENTRY_Y = 198;
const SPREAD_ROWS = [312, 462, 612, 762] as const;
export const SPREAD_STRAIGHT_PADS = SHOULDER_PADS.map((pad, i) => ({ x: pad.x, y: SPREAD_ROWS[Math.floor(i / 2)] }));

/** 由出怪口向城门分三排。每排先左后右，编号也是存档、索敌和建造顺序。 */
const left = SPREAD_STRAIGHT_PADS[0].x, right = SPREAD_STRAIGHT_PADS[1].x;
export const SIX_TOWER_PADS = [
    { x: left, y: 312 }, { x: right, y: 312 },
    { x: left, y: 528 }, { x: right, y: 528 },
    { x: left, y: 744 }, { x: right, y: 744 },
] as const;

/** 相比 V6 每侧内收 8、三排行坐标上移 24。索敌、塔身和点击区共用这些位置。 */
export const CENTERED_SIX_TOWER_PADS = [
    { x: 184, y: 288 }, { x: 536, y: 288 },
    { x: 184, y: 504 }, { x: 536, y: 504 },
    { x: 184, y: 720 }, { x: 536, y: 720 },
] as const;
