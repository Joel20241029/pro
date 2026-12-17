import { BATTLE_BALANCE } from "./BattleBalanceConfig";

/** v26 正式失守可重试并结算英雄年龄，与首版分区存档同时启用。后续单个模块变化只升级对应分区。 */
export const CONFIG_VERSION = 26;
/** 正式波失守后按约定只留 1 点门血。只影响回村与再战，附加关和主动退出仍恢复战前耐久。 */
export const DEFEAT_GATE = 1;
/** 城门容量、历史夜和旧档校验沿用已有成长；下一次建设按战斗经济配置报价。 */
export const GROWTH = {
    powerLinear: .45, powerQuadratic: .05, enemyStartDay: 12, enemyLevelNights: 32,
    costs: BATTLE_BALANCE.economy.costs,
    repairCoinsPerLevel: BATTLE_BALANCE.economy.repair.perLevel, repairFraction: BATTLE_BALANCE.economy.repair.fraction
} as const;
/** 民居只提升居住容量，等级与住房上限同步。 */
export const RESIDENTIAL = {
    initialCapacity: 8, capacityPerLevel: 1,
    // 首次扩建 35，以后每次加 2，控制后期扩建的回本时间。
    coinsBase: 35, coinsPerLevel: 2
} as const;
/** 胜利收益在开战时保存，本表用于尚未开打的下一夜。 */
export const WIN_REWARD = BATTLE_BALANCE.economy.reward;
/** 经确认的守夜胜利评级。按终局城门剩余百分比从高到低匹配，倍率作用于冻结的整笔守夜奖励。 */
export const NIGHT_VICTORY_GRADES = [
    { stars: 3, minGatePercent: 80, multiplier: 1.5 },
    { stars: 2, minGatePercent: 50, multiplier: 1.25 },
    { stars: 1, minGatePercent: 0, multiplier: 1 }
] as const;
/** 村民改版的胜利结算参数。所有人消耗生活费，只有劳动力产出，余款不计入战斗倍率。 */
export const POPULATION = {
    earn: 4, upkeep: 1,
    // 两名劳动力自动配成一对，每胜累积一份。达到阈值 4 后按空床出生，仅余数留到下一夜。
    pairSize: 2, birthThreshold: 4,
    // 沿用六名初始村民各自剩余的劳作期，错峰退休；影响前十二夜的人口更替。
    founderWorkLeft: [4, 6, 8, 10, 12, 12]
} as const;
export const RULE = {
    // 开村资金和门耐久沿用现有难度。
    initialCoins: 90, gateMax: 200, repairCost: BATTLE_BALANCE.economy.repair.first,
    // 幼年、劳作、养老各需守住的夜数。三段长度共同决定存档中的年龄数组布局。
    growNights: 2, adultNights: 12, elderNights: 3,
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
    // 沿用原警钟攻速+50%；战斗与说明共用，再计扰阵减益。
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
