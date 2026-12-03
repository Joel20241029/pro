/** 商城通用彩蛋券。沿用旧券每张 45 尔币，三个档位按实际消耗的券数结算。 */
export const CARD_DRAW = {
    single: 1,
    sizes: [1, 5, 10],
    price: 45,
    name: "彩蛋券",
    labels: { 1: "单抽", 5: "五连", 10: "十连" }
} as const;
/** 新村从单抽扣费。未携带标记的旧村保留已存的首抽权益。 */
export const PAID_OPENING_DRAW = "PAID_SINGLE" as const;
export type DrawCount = typeof CARD_DRAW.sizes[number];

/** 首张技能卡直接学会对应招式。同名卡升星，沿用递增的星级消耗。 */
export const PATROL_SKILL_CARDS = { initialStars: 1, starCardOffset: 1 } as const;
