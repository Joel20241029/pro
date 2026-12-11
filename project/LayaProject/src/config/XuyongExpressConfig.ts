import { DELIVERY_HERO } from "./DeliveryHeroConfig";

/** 本村第 15 波胜利后开放。掉落规则随新开防守冻结，活动与普通杂物分别判定。 */
export const XUYONG_EXPRESS = {
    title: "旭勇宅急送", unlockWaves: 15,
    dropRule: "XUYONG_EXPRESS_V1", killDropPercent: 2, seedDomain: 0x58595044,
    // 终场保留短暂拾取时间，覆盖最后一击掉落；拾完立即结算。
    winPickupSeconds: 1.6,
    // 沿用主面板确认的五单一轮。小费与订单扣除、大奖与轮次复位分别原子入档。
    tipCoins: 6, ordersPerBonus: 5, bonusCoins: 25,
    bonus: { hero: DELIVERY_HERO.actorId, percent: 50, count: 1 },
    meal: "express_mealbox"
} as const;
