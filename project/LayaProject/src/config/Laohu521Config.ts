import { ERBAI } from "./ErbaiHeroConfig";

/** 白天通过功能菜单游玩。每局以固定尔币费用开机，按三只独立滚轮的中线结算。 */
export const LAOHU521 = {
    title: "521",
    /** 守住第 5 波后开放，避开首波好友榜和第 6 波每日任务的解锁。入口、开机和每日弹出共用。 */
    unlockWaves: 5,
    /** 附加英雄卡上线后的开机费。原三连尔币期望仍为每局 0.992。 */
    price: 2,
    symbols: ["bra", "socks", "shorts", "slippers", "erbai"],
    /** V1 回执只记录已结算的尔币，V2 另外记录本局是否掉卡。 */
    previousRewardRule: "TRIPLES_ONLY_V1",
    rewardRule: "TRIPLES_WITH_HERO_CARD_V2",
    /** 用户确认的二百三连附加奖励。其他连线不参与这次判定。 */
    bonus: { hero: ERBAI.actorId, chance: 60, count: 1 },
    /** 五种图案等概率。中排三个一样才派奖，二百三连沿用原来的 60 尔币。 */
    reward: { distinct: 0, pair: 0, triple: 16, jackpot: 60 }
} as const;
export type LaohuSymbol = typeof LAOHU521.symbols[number];
