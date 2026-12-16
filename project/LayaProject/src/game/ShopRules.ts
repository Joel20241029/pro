import { featureUnlocked } from "../config/DailyTaskConfig";
import { AIRDROP } from "../config/AirdropConfig";
import { PAGER, ItemId, SHOP_PRODUCTS } from "../config/ShopConfig";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { GameState } from "./GameState";
import { gateCapacity } from "./Growth";

export function shopOffer(state: GameState, id: ItemId) {
    const product = SHOP_PRODUCTS.find(item => item.id === id);
    if (!product || state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "shop"))
        throw new Error("当前无法购买此商品");
    if (id === PAGER.id && state.completed < AIRDROP.unlockWaves)
        throw new Error(`守住第 ${AIRDROP.unlockWaves} 波后可购买 BP 机`);
    return { product, affordable: state.coins >= product.coins };
}

export function gateKitUnavailable(state: GameState) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return "备战时才可在背包使用";
    return state.gate >= gateCapacity(state) ? "城门已完好" : null;
}

export function heroEssenceTargets(state: GameState) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return [];
    return HERO_CARD_ROSTER.filter(hero => state.heroCards?.living[hero.actorId]);
}
