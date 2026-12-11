import { MENGZHAOYI } from "./MengzhaoyiHeroConfig";

/** 鸡头连胜的本村解锁门槛、每次报名的抽取区间和宝箱单波价值。第 10 波后开放，84–144 尔币约为同期一波的收益。 */
export const CHICKEN_STREAK = {
    title: "鸡头连胜", unlockWaves: 10, minimumTarget: 7, maximumTarget: 12, coinsPerWave: 12,
    /** 终点开箱时独立判定，长短路线共用概率，每次掉卡只发一张。 */
    bonus: { hero: MENGZHAOYI.actorId, chance: 50, count: 1 },
    head: "chicken_streak_head", map: "chicken_streak_map",
    closedChest: "chicken_streak_chest_closed", openChest: "chicken_streak_chest_open"
} as const;
