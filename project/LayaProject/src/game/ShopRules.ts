import { featureUnlocked } from "../config/DailyTaskConfig";
import { BATTLE_LIGHTING, naturalBattleLighting } from "./EnemySeed";
import { ENVELOPE, HORN, INCENSE, HANDA_NIGHT, PAGER, battleItemUnlock, ITEMS, ItemId, SHOP_PRODUCTS } from "../config/ShopConfig";
import { SPECIAL_NIGHTS, type SpecialId } from "../config/SpecialNightConfig";
import type { TaskKind } from "../config/DailyTaskConfig";
import { activeDailyTasks, favorTargets } from "./DailyTaskState";
import { populationCounts } from "./Population";
import { capacity } from "./VillageQueries";
import { incenseDay } from "./SpecialWave";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { GameState } from "./GameState";
import { gateCapacity } from "./Growth";

export function shopOffer(state: GameState, id: ItemId) {
    const product = SHOP_PRODUCTS.find(item => item.id === id);
    if (!product || state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "shop"))
        throw new Error("当前无法购买此商品");
    const unlock = battleItemUnlock(id);
    if (unlock !== undefined && state.completed < unlock)
        throw new Error(`守住第 ${unlock} 波后可购买${id === PAGER.id ? " BP 机" : ITEMS[id].name}`);
    return { product, affordable: state.coins >= product.coins };
}

export function gateKitUnavailable(state: GameState) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return "备战时才可在背包使用";
    return state.gate >= gateCapacity(state) ? "城门已完好" : null;
}

export type VillageItemUse = { id: typeof HORN.id } | { id: typeof HANDA_NIGHT.id } |
    { id: typeof INCENSE.id; special: SpecialId; day: number } |
    { id: typeof ENVELOPE.id; kind: TaskKind; date: string };

/** 背包角标、按钮和实际使用前共用同一套条件。 */
export function villageItemUnavailable(state: GameState, id: VillageItemUse["id"], date: string) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return "备战时才可在背包使用";
    if (id === HANDA_NIGHT.id) {
        if (state.handaNightReady) return "已生效，下次守村必为夜晚";
        return naturalBattleLighting(state) === BATTLE_LIGHTING.night ? "下次守村本来就是夜晚，无需使用" : null;
    }
    if (id === HORN.id) return populationCounts(state).total >= capacity(state) ? "村里住满了，请先扩建民居" : null;
    if (id === INCENSE.id) return state.reservedSpecial
        ? `已预约第 ${incenseDay(state)} 波 · ${SPECIAL_NIGHTS[state.reservedSpecial].name}` : null;
    if (!featureUnlocked(state.legacy.bestNight, "dailyTasks")) return "解锁每日任务后可使用";
    const day = activeDailyTasks(state, date);
    if (day?.tasks.some(task => task.favor)) return "今天已经托过二百了";
    return day && favorTargets(day).length ? null : "今日暂无可以改条件的任务";
}

export function heroEssenceTargets(state: GameState) {
    if (state.phase !== "DAY" || !featureUnlocked(state.legacy.bestNight, "backpack")) return [];
    return HERO_CARD_ROSTER.filter(hero => state.heroCards?.living[hero.actorId]);
}
