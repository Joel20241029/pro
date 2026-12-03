import { XUCHAO } from "./XuchaoHeroConfig";
import { ZHAIYI } from "./ZhaiyiHeroConfig";
import { ERBAI } from "./ErbaiHeroConfig";
import { DELIVERY_HERO } from "./DeliveryHeroConfig";
import { HERO, SONGLEI } from "./HeroConfig";
import { ZHAO } from "./ZhaoHeroConfig";
import { ERNAN } from "./ErnanHeroConfig";
import { WAVE_RHYTHM, type WaveRhythm } from "./DefenseConfig";

/** V8 新夜的常驻单击伤害。参考旧版出场和代表夜的伤害，用同阵容配对测试校准。
 * 村委会和战斗共用这组基础值，夜数增长只影响敌方曲线，技能乘区独立结算。
 */
export const HERO_BASE_DAMAGE = {
    [HERO.actorId]: 18,
    [DELIVERY_HERO.actorId]: 55,
    [SONGLEI.actorId]: 52,
    [ZHAO.actorId]: 190,
    [ERNAN.actorId]: 54,
    [ZHAIYI.actorId]: 38,
    [ERBAI.actorId]: 150,
    [XUCHAO.actorId]: XUCHAO.damage,
} as const;

/** 新英雄和无等级旧档从 1 级起，每级增加 1 级基础攻击的 15%，调整影响之后计算的攻击。 */
export const HERO_TRAINING = { initialLevel: 1, attackPerLevelPercent: 15 } as const;

/** 新版一级单击和每级成长。提高免费英雄的开局贡献，控制高等级多人叠加。 */
const REBALANCED_HERO_DAMAGE: Record<keyof typeof HERO_BASE_DAMAGE, number> = {
    [HERO.actorId]: 22, [DELIVERY_HERO.actorId]: 58, [SONGLEI.actorId]: 53, [ZHAO.actorId]: 180,
    [ERNAN.actorId]: 57, [ZHAIYI.actorId]: 40, [ERBAI.actorId]: 156, [XUCHAO.actorId]: XUCHAO.damage
};
/** V13 同星级的英雄按补位、控制和群伤实测调整。数值用于新夜与同版本详情。 */
const CARD_HERO_DAMAGE: typeof REBALANCED_HERO_DAMAGE = {
    [HERO.actorId]: 24, [DELIVERY_HERO.actorId]: 51, [SONGLEI.actorId]: 43, [ZHAO.actorId]: 150,
    [ERNAN.actorId]: 61, [ZHAIYI.actorId]: 57, [ERBAI.actorId]: 198, [XUCHAO.actorId]: XUCHAO.damage
};
export const REBALANCED_HERO_PERCENT = 11;
export const REBALANCED_ERBAI_INTERVAL = .93;
/** V13 二百基础挥棒间隔系数，用同名单性别差异对照后缩短。历史版本照用旧系数。 */
export const CARD_ERBAI_INTERVAL = .73;
export function heroBaseDamage(id: keyof typeof HERO_BASE_DAMAGE, rhythm?: WaveRhythm) {
    if (rhythm === WAVE_RHYTHM.cardTuned) return CARD_HERO_DAMAGE[id];
    return rhythm === WAVE_RHYTHM.rebalanced ? REBALANCED_HERO_DAMAGE[id] : HERO_BASE_DAMAGE[id];
}

/** 多人战前名单按槽位先后派出。时间为战斗秒，暂停和瞄准减速与其他战斗时序一致。 */
export const HERO_TEAM = {
    rules: "STAGGERED_TEAM",
    limit: 3,
    /** 首次离村拉开距离，后续按各英雄的出战和休息时间独立轮换。 */
    entrySeconds: 2.4,
    /** 同类进退动作最小间隔，只延后发生冲突的动作，避免整队同帧进退。 */
    separationSeconds: 1.35,
    // 较短的组队轮换限制多人整夜叠加输出。控制型缩短在外时间，二楠仍整夜在场。
    profiles: {
        [HERO.actorId]: { fightSeconds: 18, restSeconds: 10 },
        [DELIVERY_HERO.actorId]: { fightSeconds: 16, restSeconds: 12 },
        [SONGLEI.actorId]: { fightSeconds: 15, restSeconds: 11 },
        [ZHAO.actorId]: { fightSeconds: 13, restSeconds: 13 },
        [ZHAIYI.actorId]: ZHAIYI.tour,
        [ERBAI.actorId]: ERBAI.tour,
        [XUCHAO.actorId]: XUCHAO.tour,
    }
} as const;

/** 新夜独立调度标记，后排在撞门线与栅栏之间，三席留开正门。时长以战斗秒计算。 */
export const HERO_FIELD = {
    rules: "FIELD_SCHEDULER_V1",
    stableRules: "FIELD_SCHEDULER_V2",
    // 从 V8 新开战起整夜留场。已开打的快照继续通过 V1/V2 执行原轮换。
    continuousRules: "FIELD_SCHEDULER_V3",
    ernanFight: 54, ernanRest: 6,
    rearOffsets: [-105, 105, -275], rearDepth: 26,
    // 三席落在撞门线后方的实际土路。移动承诺 0.6 战斗秒，短时突发威胁可提前打断。
    roadRearOffsets: [-86, 86, 0], roadRearDepth: 14, moveCommitSeconds: .6, nearWaypoint: 2, urgentWindow: .8,
    watchOffsets: [-58, 58, 0], watchDepth: 92,
    // 限制每次评估的主目标数，优先近墙威胁。普通追击保留中后段，紧急时允许协攻。
    candidates: 10, engagementDepth: .68, lookAhead: 4, supportDeadline: 3.2, handoffWindow: 2,
    meleeLead: .46, rangedLead: .40, sideLead: .38,
    // 权重分别表示撞墙风险、有效直伤、覆盖收益、行动用时、换目标及职业适配。
    priority: { urgency: 12, damage: 2, cover: .56, travel: 1.35, claim: 2.8, stick: .9, boss: .75, control: 2, spice: .42 },
} as const;
