/** 鸡头连胜的本村解锁门槛、每次报名的抽取区间和宝箱单波价值。第 10 波后开放，84–144 尔币约为同期一波的收益。 */
export const CHICKEN_STREAK = {
    title: "鸡头连胜", unlockWaves: 10, minimumTarget: 7, maximumTarget: 12, coinsPerWave: 12,
    head: "chicken_streak_head", map: "chicken_streak_map",
    closedChest: "chicken_streak_chest_closed", openChest: "chicken_streak_chest_open"
} as const;
