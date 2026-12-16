import { ERBAI } from "./ErbaiHeroConfig";

/** 白天通过功能菜单游玩。每局以固定尔币费用开机，按三只独立滚轮的中线结算。 */
export const LAOHU521 = {
    title: "521",
    /** 守住第 5 波后开放，避开首波好友榜和第 6 波每日任务的解锁。入口、开机和每日弹出共用。 */
    unlockWaves: 5,
    /** 附加英雄卡上线后的开机费。原三连尔币期望仍为每局 0.992。 */
    price: 2,
    symbols: ["bra", "socks", "shorts", "slippers", "erbai"],
    /** 旧局仅三连返奖。V1 只记录已结算的尔币，V2 另记实际掉卡，读档时两版都不补发对子。 */
    previousRewardRule: "TRIPLES_ONLY_V1",
    triplesCardRule: "TRIPLES_WITH_HERO_CARD_V2",
    /** 按本次 521 规则，新局中排恰好两个相同也返奖。保存版本供重开面板时还原当局金额。 */
    rewardRule: "PAIRS_AND_TRIPLES_V3",
    /** 用户确认的二百三连附加奖励。其他连线不参与这次判定。 */
    bonus: { hero: ERBAI.actorId, chance: 60, count: 1 },
    /** 中排任意两格相同返 1 尔币，包含首尾。三连仅发原档奖励。五种图案独立等概率，每局平均返 1.472。 */
    reward: { distinct: 0, pair: 1, triple: 16, jackpot: 60 }
} as const;
export type LaohuSymbol = typeof LAOHU521.symbols[number];
