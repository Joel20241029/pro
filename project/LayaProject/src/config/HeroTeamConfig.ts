import { ERJIE } from "./ErjieHeroConfig";
import { SIBEIER } from "./SibeierHeroConfig";
import { CAODAZHUANG } from "./CaodazhuangHeroConfig";
import { MAGUOCHENG } from "./MaguochengHeroConfig";
import { HANDA } from "./HandaHeroConfig";
import { MENGZHAOYI } from "./MengzhaoyiHeroConfig";
import { MINGBO } from "./MingboHeroConfig";
import { ZHOUBO } from "./ZhouboHeroConfig";
import { LONGLONG } from "./LonglongHeroConfig";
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
    [LONGLONG.actorId]: LONGLONG.damage,
    [ZHOUBO.actorId]: ZHOUBO.damage,
    [MINGBO.actorId]: MINGBO.damage, [MENGZHAOYI.actorId]: MENGZHAOYI.damage, [HANDA.actorId]: HANDA.damage, [MAGUOCHENG.actorId]: MAGUOCHENG.damage,
    [CAODAZHUANG.actorId]: CAODAZHUANG.damage, [SIBEIER.actorId]: SIBEIER.copyPercent, [ERJIE.actorId]: ERJIE.damage,
} as const;

/** 新英雄和无等级旧档从 1 级起，每级增加 1 级基础攻击的 15%，调整影响之后计算的攻击。 */
export const HERO_TRAINING = { initialLevel: 1, attackPerLevelPercent: 15 } as const;

/** 新版一级单击和每级成长。提高免费英雄的开局贡献，控制高等级多人叠加。 */
const REBALANCED_HERO_DAMAGE: Record<keyof typeof HERO_BASE_DAMAGE, number> = {
    [HERO.actorId]: 22, [DELIVERY_HERO.actorId]: 58, [SONGLEI.actorId]: 53, [ZHAO.actorId]: 180,
    [ERNAN.actorId]: 57, [ZHAIYI.actorId]: 40, [ERBAI.actorId]: 156, [XUCHAO.actorId]: XUCHAO.damage,
    [LONGLONG.actorId]: LONGLONG.damage, [ZHOUBO.actorId]: ZHOUBO.damage, [MINGBO.actorId]: MINGBO.damage, [MENGZHAOYI.actorId]: MENGZHAOYI.damage, [HANDA.actorId]: HANDA.damage, [MAGUOCHENG.actorId]: MAGUOCHENG.damage,
    [CAODAZHUANG.actorId]: CAODAZHUANG.damage, [SIBEIER.actorId]: SIBEIER.copyPercent, [ERJIE.actorId]: ERJIE.damage
};
/** V13 同星级的英雄按补位、控制和群伤实测调整。数值用于新夜与同版本详情。 */
const CARD_HERO_DAMAGE: typeof REBALANCED_HERO_DAMAGE = {
    [HERO.actorId]: 24, [DELIVERY_HERO.actorId]: 51, [SONGLEI.actorId]: 43, [ZHAO.actorId]: 150,
    [ERNAN.actorId]: 61, [ZHAIYI.actorId]: 57, [ERBAI.actorId]: 198, [XUCHAO.actorId]: XUCHAO.damage,
    [LONGLONG.actorId]: LONGLONG.damage, [ZHOUBO.actorId]: ZHOUBO.damage, [MINGBO.actorId]: MINGBO.damage, [MENGZHAOYI.actorId]: MENGZHAOYI.damage, [HANDA.actorId]: HANDA.damage, [MAGUOCHENG.actorId]: MAGUOCHENG.damage,
    [CAODAZHUANG.actorId]: CAODAZHUANG.damage, [SIBEIER.actorId]: SIBEIER.copyPercent, [ERJIE.actorId]: ERJIE.damage
};
export const REBALANCED_HERO_PERCENT = 11;
export const REBALANCED_ERBAI_INTERVAL = .93;
/** V13 二百基础挥棒间隔系数，用于未启用重棒新版的战斗节拍。历史版本照用旧系数。 */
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
        [LONGLONG.actorId]: LONGLONG.tour,
        [MINGBO.actorId]: { fightSeconds: Infinity, restSeconds: 0 },
        [ERJIE.actorId]: { fightSeconds: Infinity, restSeconds: 0 },
        [MAGUOCHENG.actorId]: { fightSeconds: Infinity, restSeconds: 0 },
        [CAODAZHUANG.actorId]: { fightSeconds: Infinity, restSeconds: 0 },
        [SIBEIER.actorId]: { fightSeconds: Infinity, restSeconds: 0 },
    }
} as const;

/** 新夜独立调度标记，后排在撞门线与栅栏之间，三席留开正门。时长以战斗秒计算。 */
export const HERO_FIELD = {
    rules: "FIELD_SCHEDULER_V1",
    stableRules: "FIELD_SCHEDULER_V2",
    // 从 V8 新开战起整夜留场。已开打的快照继续通过 V1/V2 执行原轮换。
    continuousRules: "FIELD_SCHEDULER_V3",
    // 新开夜使用队伍协同与独立召唤物。V1–V3 快照沿用各自的调度，不能改写旧夜重演。
    tacticalRules: "FIELD_SCHEDULER_V4",
    // 技能选位和按时预约只用于此后开始的夜战，旧快照继续走 V4 调度。
    skillTacticsRules: "FIELD_SCHEDULER_V5",
    // 新夜还需冻结远程移动规则。既有 V5 夜战继续使用起战时的站位选择。
    repositionRules: "FIELD_REPOSITION_V1",
    // 1.1.0133 已写入第一版协同决策，续战时保留其落点与连击预判。无此标记的夜晚仍走原调度。
    initialDecisionRules: "FIELD_TEAM_DECISIONS_V1",
    // V2 已启用特殊场投掷预判、双拳预约和影球收尾评分。旧夜重演时保留原接敌纵深和待命行为。
    forecastDecisionRules: "FIELD_TEAM_DECISIONS_V2",
    // 新开守夜在 V2 队伍协同上启用全场追击。预约只影响分工，不让可行动的输出英雄提前回防待命。
    decisionRules: "FIELD_TEAM_DECISIONS_V3",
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

/** 远程连续站位换位。时长为守夜常速实秒，距离为逻辑地图单位。 */
export const HERO_REPOSITION = {
    stationarySeconds: 4,
    anchorDistance: 14,
    sideStep: 32,
    diagonalDepth: 16,
    extraShotSeconds: .36,
    arrivalSlackSeconds: .25,
    allyGap: 34,
} as const;

/** V4 战术调度。救援预警按常速实秒定义，选位、承诺和动画沿用战斗步。 */
export const HERO_TACTICS = {
    gateWarningSeconds: 1.2, // 临门风险预警。调大时英雄会更早回防。
    rescueLimit: 2, // 战前最多三席。常规救援保留第三席处理原战线。
    planSeconds: .3, // 常规站位评估间隔，急怪变化、目标失效或有人可出手时可立即重估。
    routeLookSeconds: .45, // 比较预计脚点的短时段，避开同行锁步和路径交叉。
    regroupSeconds: 2.4, // 接敌间隙先守原地，当前常速约 1 秒，避免每次击杀后立即折返回守望点。
    companionGap: XUCHAO.summon.fieldArrival.sideGap, // 复用已验证的 78 像素错位间距，窄处和紧急接触可缩短。
    // 额外空降席停在中央与右席之间，沿用路宽比例，避免改变正式三席站位。
    reinforcementOffset: .19,
    formationOffsets: [-.38, .38, 0], // 以路宽百分比安排三个独立守望席，换屏时不变。
    watchDepth: { rear: .65, front: 1.15, companion: 1.55 }, // 乘以旧守望纵深。远程靠后，召唤物在另一侧靠前。
    // 确定致死优先于只打一点伤害，座位和朝向权重只用于可行候选之间的选择。
    scores: { spacing: 3, flank: 1.8, band: .8, towerArea: .55, controlOpportunity: 1.2, reverse: 2, lethalRescue: 4 },
} as const;

/** V5 附加候选与收益权重。保留临门候选，限制普通群攻查找量；调整只影响 AI 策略。 */
export const HERO_SKILL_TACTICS = {
    sideCandidates: 2, // 每侧额外候选，防止同侧近门怪占满普通追击列表。
    crowdCandidates: 4, // 独立保留群中心候选，增加会扩大密集波规划成本。
    crowdBin: ZHAIYI.aura.radius, // 用光环基础尺度划分群中心，保持单位为逻辑地图坐标。
    pulseSamples: 3, // 估算持续技能近期收益的固定窗口，真实伤害仍逐步结算。
    usefulCoverage: 1.1, // 附带伤害、有效停留、减速和控制相对于直击的收益权重。
    rescueCoverage: .45, // 临门优先确定救援，附带收益仅用于可行方案之间比较。
    earlyLethal: 1.5, // 可按时清掉临近怪的方案优先，即使晚到的群攻还会扫到它。
    earlyShotSlack: 1, // 就地出手损失低于约一个有效额外目标时，省下最后一小段移动。
    usefulTowerHits: 3, // 贪心估算加辣时最多计入的近期塔击，防止塔区吸走全部走位。
} as const;

export type HeroDecisionRules = typeof HERO_FIELD.decisionRules | typeof HERO_FIELD.forecastDecisionRules | typeof HERO_FIELD.initialDecisionRules;

/** 开战、读档和规划器共用同一组具备 V2 命中预判的快照版本。 */
export function usesTeamForecasts(rule: unknown) {
    return rule === HERO_FIELD.forecastDecisionRules || rule === HERO_FIELD.decisionRules;
}

/** 新夜决策的相对收益。沿用 V5 的伤害与路程单位，调整只影响选敌和站位。 */
export const TEAM_DECISIONS = {
    // 每席最多带三个不同的临门方案比较两人组合，覆盖双路和补伤，限制密集波最坏耗时。
    rescueOptions: 3,
    // 安全时的额外收益上限约为一次有效侧击。导游提供群体护甲，优先级高于同距离的小怪。
    guide: 1.5, champion: .6, bag: .8,
    // 换位损失最多半个有效副目标，且不应耽误原本可以立即完成的击杀。
    shiftCost: .5,
    // 短距离预判以第一轮接战为准。给近战多一个在前方等待敌人进入攻击范围的选择。
    interceptSeconds: .65,
} as const;

export function continuousHeroField(rule: unknown) {
    return rule === HERO_FIELD.continuousRules || tacticalHeroField(rule);
}

export function tacticalHeroField(rule: unknown) {
    return rule === HERO_FIELD.tacticalRules || rule === HERO_FIELD.skillTacticsRules;
}
