/** 商城通用彩蛋券。沿用旧券每张 45 尔币，三个档位按实际消耗的券数结算。 */
export const CARD_DRAW = {
    // 共用彩蛋券物品 ID。任务按此 ID 向抽卡余额发券，与单抽抵扣使用同一库存。
    ticketId: "hero_invitation",
    single: 1,
    sizes: [1, 5, 10],
    price: 45,
    name: "彩蛋券",
    labels: { 1: "单抽", 5: "五连", 10: "十连" }
} as const;
/** 已有存档的引导标记。首抽统一按商城单抽价格扣费。 */
export const PAID_OPENING_DRAW = "PAID_SINGLE" as const;
export type DrawCount = typeof CARD_DRAW.sizes[number];

/** 首张技能卡直接学会对应招式。同名卡升星，沿用递增的星级消耗。 */
export const PATROL_SKILL_CARDS = { initialStars: 1, starCardOffset: 1 } as const;
