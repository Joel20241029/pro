import { featureUnlocked } from "../config/DailyTaskConfig";
import { ItemId, LIANG_ESSENCE, LIANG_INDULGENCE, PatrolItemId, SHOP_PRODUCTS } from "../config/ShopConfig";
import { PATROL_MODE } from "../config/PatrolConfig";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { GameState, isAvailableAdult } from "./GameState";
import { gateCapacity } from "./Growth";
import { patrolSpinStats } from "./PatrolRules";
import { patrolSkillStars } from "./PatrolSkills";

export function shopOffer(state: GameState, id: ItemId) {
    const product = SHOP_PRODUCTS.find(item => item.id === id);
    if (!product || state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "shop"))
        throw new Error("当前无法购买此商品");
    return { product, affordable: state.coins >= product.coins };
}

export function gateKitUnavailable(state: GameState) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return "白天才可在背包使用";
    return state.gate >= gateCapacity(state) ? "城门已完好" : null;
}

export function essenceTargets(state: GameState) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return [];
    return state.people.filter(p => isAvailableAdult(state, p) && (p.retirementDelayUses ?? 0) < LIANG_ESSENCE.maxUses);
}

export function heroEssenceTargets(state: GameState) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return [];
    return HERO_CARD_ROSTER.filter(hero => state.heroCards?.living[hero.actorId]);
}

export function patrolItemUnavailable(state: GameState, id: PatrolItemId) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return "白天才可在背包使用";
    if (!patrolSkillStars(state, PATROL_MODE.spin)) return "请先抽到淡紫儿飞速旋转";
    if (id === LIANG_INDULGENCE.id) return state.patrol.radiusReady ? "下次旋甩已扩大砸地范围" : null;
    if (state.patrol.rationReady) return "下次旋甩已获鼓舞";
    if (!Number.isSafeInteger(patrolSpinStats(state.patrol.level, undefined, true, state.wave?.rhythm,
        patrolSkillStars(state, PATROL_MODE.spin)).damage)) return "伤害已达安全范围";
    return null;
}

export function rewardDiceUnavailable(state: GameState) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return "白天才可在背包使用";
    return state.rewardDie === undefined ? null : "下场守夜的骰子点数已确定";
}
