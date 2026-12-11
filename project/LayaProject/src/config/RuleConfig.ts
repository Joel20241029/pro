import { BATTLE_BALANCE } from "./BattleBalanceConfig";

/** v23 启用尔币和制衣厂。v22 交易经过校验后在读档入口转换。 */
export const CONFIG_VERSION = 23;
/** 城门容量、历史夜和旧档校验沿用已有成长；下一次建设按战斗经济配置报价。 */
export const GROWTH = {
    powerLinear: .45, powerQuadratic: .05, enemyStartDay: 12, enemyLevelNights: 32,
    costs: BATTLE_BALANCE.economy.costs,
    repairCoinsPerLevel: BATTLE_BALANCE.economy.repair.perLevel, repairFraction: BATTLE_BALANCE.economy.repair.fraction
} as const;
/** 民居只提升居住容量，等级与住房上限同步。 */
export const RESIDENTIAL = {
    lastBedLevel: 100, initialCapacity: 8, capacityPerLevel: 1,
    coinsBase: 35, coinsPerLevel: 10, coinsQuadratic: .5
} as const;
/** 电子厂的正式名称，建设、引导和管理面板共用。 */
export const FACTORY_NAME = "曙光里电子厂";
/** 电子厂按胜利结算。旧前台批次、时长和额度仅供 v23 兼容校验。 */
export const SEWING = {
    batchMs: 30_000, maxBatches: 3, baseSlots: 6, slotsPerUpgrade: 2,
    nightUpgradeLevels: 2, craftyBonus: 1,
    dayReference: 42, dayReferenceStep: 3, dayCapBaseRatio: .5,
    dayCapMaxRatio: .65, dayCapPerUpgrade: 3
} as const;
/** 胜利收益在开战时保存，本表用于尚未开打的下一夜。 */
export const WIN_REWARD = BATTLE_BALANCE.economy.reward;
/** 经确认的守夜胜利评级。按终局城门剩余百分比从高到低匹配，倍率作用于冻结的整笔守夜奖励。 */
export const NIGHT_VICTORY_GRADES = [
    { stars: 3, minGatePercent: 80, multiplier: 1.5 },
    { stars: 2, minGatePercent: 50, multiplier: 1.25 },
    { stars: 1, minGatePercent: 0, multiplier: 1 }
] as const;
/** 已确认的柔性人口平衡：出生最多偏置25个百分点、旅人35个百分点；不使用固定交替性别。
 * 旅人保留第5天起每4夜的来访时点，成年性别断档可提前；所有来访至少间隔3次成功守夜。
 * 两种人口都为空时为50%，计数排除老人。调整会影响后续出生/旅人，不重抽已经生成的人。
 */
export const POPULATION = { birthBias: .25, travelerBias: .35, firstTravelerDay: 5, travelerPeriod: 4, travelerMinNights: 3 } as const;
export const RULE = {
    // 真实人口安全上界由住宅最终容量推导；地图绘制人数另由表现配置控制。
    populationCap: RESIDENTIAL.initialCapacity + (RESIDENTIAL.lastBedLevel - 1) * RESIDENTIAL.capacityPerLevel,
    // 开局够建第三座塔并升一次塔身，迎接孩子沿用原冷却与成长周期。
    initialCoins: 90, gateMax: 200, repairCost: BATTLE_BALANCE.economy.repair.first,
    birthCost: 18, birthCooldown: 4, growNights: 2, adultNights: 12,
    elderNights: 3, retirementNoticeNights: 2,
    // 开局沿用固定最高档，敌人强度按连续守夜波数增长。
    maxTier: 3,
    // 旧夜在前台每秒推进 3 个逻辑秒。历史排怪、效果和设备记录仍以它为基准。
    battleSpeed: 3,
    // 旧界面 ×1 档曾将实际倍率 2 写入存档和设备设置。仅供读取校验。
    legacySlowSpeed: 2,
    // 15步覆盖0.25秒×固定倍率3，不追赶后台时间，不改变固定模拟步长。
    step: .05, frameCap: .25, maxSteps: 15,
    // 只给已生成的历史波次回放使用，原版最多同时存活40只。
    legacyEnemyCap: 40,
    // 旧版已排定的波次校验上限，新规则按当夜预算校验。
    planCap: 288,
    // 攻速和增伤战技持续 18 个战斗秒（360 步×0.05 秒）。每夜施放与冷却规则见 TacticConfig。
    bellTicks: 360,
    // 沿用原警钟攻速+50%；战斗与说明共用，乘在驻塔天赋加成之后，再计扰阵减益（旧夜重演另保留缺粮）。
    bellSpeedMultiplier: 1.5,
    slowTicks: 30, hungerSpeed: .7, disruptSpeed: .8,
    spawnTicks: 480, summonTicks: [120, 240], effectCap: 32
} as const;

/** 1.0.231 新开的守夜采用较缓的节拍。旧夜的存档快照没有该标记。 */
export const NIGHT_PACE = {
    rules: "NIGHT_PACE_V1",
    normal: 2.4,
    // 英雄配置的移动数值按这个基准换算为每现实秒位移，与战斗播放倍率独立。
    movementBasis: 2.4,
    // 位移和原本按现实时间播放的守夜动作收慢两成，白天沿用村庄节奏。
    presentationRate: .8
} as const;

/** 保留 1.0.247 已开夜的吞噬扣血规则。 */
export const PERCENT_COMBAT_RULES_V1 = "PERCENT_COMBAT_V1" as const;
/** 新夜保留提速、百分比战技和单体麻痹，同时恢复特浪·普的直接吞噬。 */
export const PERCENT_COMBAT_RULES = "PERCENT_COMBAT_V2" as const;
export type PercentCombatRules = typeof PERCENT_COMBAT_RULES_V1 | typeof PERCENT_COMBAT_RULES;
export function isPercentCombatRules(rule: unknown): rule is PercentCombatRules {
    return rule === PERCENT_COMBAT_RULES_V1 || rule === PERCENT_COMBAT_RULES;
}
/** 白天说明预览下一夜，守夜中以已保存的战斗规则为准。 */
export function usesPercentCombat(night: { combatRules?: PercentCombatRules } | null) {
    return !night || isPercentCombatRules(night.combatRules);
}

/** 白天展示将新开的守夜。已经开始的守夜按快照解析。 */
export function nightPace(night: { paceRules?: typeof NIGHT_PACE.rules } | null) {
    return night && night.paceRules !== NIGHT_PACE.rules ? RULE.battleSpeed : NIGHT_PACE.normal;
}

/** 详情和说明显示指定常速下实际经过的秒数，保留至多两位小数。 */
export function secondsAtBattlePace(simulationSeconds: number, pace: number = NIGHT_PACE.normal) {
    return Math.round(simulationSeconds / pace * 100) / 100;
}
