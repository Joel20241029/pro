/** 马桶彩蛋机沿用商城单抽定价，首抽和普通抽卡均按单价乘抽数扣除尔币。 */
export const CARD_DRAW = {
    single: 1,
    sizes: [1, 5, 10],
    price: 45,
    name: "马桶彩蛋机",
    labels: { 1: "单抽", 5: "五连", 10: "十连" }
} as const;
/** 已有存档的引导标记。首抽统一按商城单抽价格扣费。 */
export const PAID_OPENING_DRAW = "PAID_SINGLE" as const;
export type DrawCount = typeof CARD_DRAW.sizes[number];

/** 首张技能卡直接学会对应招式。同名卡升星，沿用递增的星级消耗。 */
export const PATROL_SKILL_CARDS = { initialStars: 1, starCardOffset: 1 } as const;
