/** 白天通过功能菜单游玩。每局以固定尔币费用开机，按三只独立滚轮的中线结算。 */
export const LAOHU521 = {
    title: "521",
    unlockWaves: 1,
    /** 三连规则下每局期望返还 0.992 尔币，取最近整数为开机费。 */
    price: 1,
    symbols: ["bra", "socks", "shorts", "slippers", "erbai"],
    /** 新开局写入标记，已经结算的历史回执一直按当时的奖励显示。 */
    rewardRule: "TRIPLES_ONLY_V1",
    /** 五种图案等概率。中排三个一样才派奖，二百三连沿用原来的 60 尔币。 */
    reward: { distinct: 0, pair: 0, triple: 16, jackpot: 60 }
} as const;
export type LaohuSymbol = typeof LAOHU521.symbols[number];
