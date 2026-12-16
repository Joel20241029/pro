import { LAOHU521 } from "./Laohu521Config";
import { CHICKEN_STREAK } from "./ChickenStreakConfig";
import { XUYONG_EXPRESS } from "./XuyongExpressConfig";
import { LIANG_ESSENCE, PAGER, HORN, INCENSE, ENVELOPE } from "./ShopConfig";

/** 按生成顺序，末项为精华，前面的奖励从三件村务消耗品中等概率不重复抽取。
 * 独立的 GIFT 种子只影响新生成的奖励，不改变出题和排波。 */
export const DAILY_TASKS = { limit: 3, pool: [HORN.id, INCENSE.id, ENVELOPE.id], last: LIANG_ESSENCE.id,
    rewardSeed: 0x47494654, winsToUnlock: 6, clockCheckMs: 1000 } as const;
/** 1.1.0165 已发任务按原奖品迁移，已领取的记录和原背包库存保留。 */
export const OLD_TASK_REWARDS = { gate_kit: HORN.id, [PAGER.id]: ENVELOPE.id } as const;
/** 两侧入口的首次胜利门槛。0 表示开村即开放。 */
export const FEATURE_WINS = {
    ranking: 1, tactics: 0, dailyTasks: DAILY_TASKS.winsToUnlock, backpack: 0, shop: 0,
    laohu521: LAOHU521.unlockWaves, chickenStreak: CHICKEN_STREAK.unlockWaves, xuyongExpress: XUYONG_EXPRESS.unlockWaves
} as const;

/** 目标区间是抽取上限，出题按有效防线、可建项目及余额收紧至当前可完成的数值。 */
export const TASK_GOALS = {
    win: [1, 2], kills: [6, 12], gateHealth: [50, 70], gateHits: [2, 4], enemyKind: [2, 4], enemyTypes: [2, 3],
    casts: [1, 2], equipped: [1, 1], towersHit: [2, 3], arrowHits: [4, 8], stoneSplash: [2, 2], frostHits: [3, 6],
    // 当前防线的胜利预演至少出现一次两目标贯穿才进入任务池。
    bambooPierce: [2, 2],
    // 实际触发过连发且能守胜的防线，才可以抽到这项任务。
    peaBurst: [1, 1],
    towerBuild: [1, 1], towerUpgrade: [1, 1], gateUpgrade: [1, 1], repair: [1, 1],
    houseBuild: [1, 1]
} as const;
/** 三倍波次的随军数量类任务。沿用战前预演收紧上限，历史任务继续按原目标入档。 */
export const DENSE_TASK_GOALS = { kills: [18, 36], enemyKind: [6, 12] } as const;
export type TaskKind = keyof typeof TASK_GOALS;
export type DailyTaskReward = typeof DAILY_TASKS.pool[number] | typeof DAILY_TASKS.last | keyof typeof OLD_TASK_REWARDS;
export type SideFeature = keyof typeof FEATURE_WINS;
export function featureUnlocked(bestNight: number, feature: SideFeature) { return bestNight >= FEATURE_WINS[feature]; }
