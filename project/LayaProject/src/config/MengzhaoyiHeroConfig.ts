import { LONGLONG } from "./LonglongHeroConfig";

/** 同档远程辅助沿用龙龙的招募门槛、基础单发和索敌尺度。 */
export const MENGZHAOYI = {
    actorId: "Hero:mengzhaoyi",
    name: "鸡头·孟昭易",
    givenName: "孟昭易",
    portrait: "hero_mengzhaoyi_down_idle",
    spritePrefix: "hero_mengzhaoyi",
    attackName: "飞蛋投掷",
    lore: "文明里村出了名的养鸡大户，常给村里送鸡蛋。守村时，他拎着自家鸡蛋上阵，还会在路边插下会动的公鸡图腾。",
    recruitment: LONGLONG.recruitment,
    damage: LONGLONG.damage,
    // 攻击间隔、飞行容差和飞行时长沿用同档远程辅助。离手由已确认的投掷原画定标。
    shot: { ...LONGLONG.note, windup: .44, pose: .78 },
} as const;

/** 图腾实秒按守夜常速换算。每步读取场内唯一图腾，后续调参须保留本规则的旧夜重演。 */
export const MENGZHAOYI_TOTEM = {
    rule: "MENGZHAOYI_TOTEM_V1",
    sidePlacementRule: "MENGZHAOYI_TOTEM_V2",
    // 新夜还为同阵容徐超的召唤演出预留站点。V2 按其原有落点预测重演。
    placementRule: "MENGZHAOYI_TOTEM_V3",
    name: "公鸡图腾",
    chance: 25,
    seconds: 10,
    kinds: ["buff", "wave", "slow"],
    radius: 130,
    buff: { movement: 1.20, attackSpeed: 1.18, damage: 1.15 },
    wave: { range: 145, firstPulse: .6, interval: 1.4, targets: 2, damage: .50 },
    slow: { ordinary: .60, boss: .30 },
    randomDomain: 0x4d5a5954,
} as const;
export type MengzhaoyiTotemKind = typeof MENGZHAOYI_TOTEM.kinds[number];
export type MengzhaoyiTotemRule = typeof MENGZHAOYI_TOTEM.rule | typeof MENGZHAOYI_TOTEM.sidePlacementRule |
    typeof MENGZHAOYI_TOTEM.placementRule;
export function validMengzhaoyiTotemRule(rule: unknown): rule is MengzhaoyiTotemRule {
    return rule === MENGZHAOYI_TOTEM.rule || rule === MENGZHAOYI_TOTEM.sidePlacementRule || rule === MENGZHAOYI_TOTEM.placementRule;
}

/** 固定场景尺度的占地，兼顾短屏透视。候选均在施法者的图腾作用距离内。 */
export const MENGZHAOYI_SITE = {
    side: 82, wideSide: 104, edgeSide: 120, slantX: 66, slantY: 78,
    sideRise: 28, front: 116, back: 126,
    // 逻辑地图脚点之间的出生净距。较大剪影单独用更宽的横向余量。
    clearance: { lateral: 80, largeLateral: 108, ahead: 124, behind: 104, largeAhead: 156 },
    ground: { halfWidth: 61, halfDepth: 45, orbit: 1.16, sides: 8 },
    margin: 24,
} as const;
