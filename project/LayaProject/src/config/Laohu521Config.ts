/** 白天通过功能菜单游玩。每局以固定尔币费用开机，按三只独立滚轮的中线结算。 */
export const LAOHU521 = {
    title: "521",
    unlockWaves: 1,
    /** 原奖励概率的每局期望返还为 11.04，取最接近的整数为开机价。 */
    price: 11,
    symbols: ["bra", "socks", "shorts", "slippers", "erbai"],
    /** 同一中线的三种组合与二百大奖。各图案等概率，奖励一律以尔币结算。 */
    reward: { distinct: 5, pair: 15, triple: 30, jackpot: 60 }
} as const;
export type LaohuSymbol = typeof LAOHU521.symbols[number];
