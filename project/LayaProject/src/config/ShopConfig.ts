import { AIRDROP } from "./AirdropConfig";
import { CARD_DRAW } from "./CardDrawConfig";
import { AMMO_SUPPLY, POPCORN, STARFRUIT_WHEEL, TOWER_AMMO, type PaidAmmo } from "./DefenseConfig";
import { BATTLE_BALANCE } from "./BattleBalanceConfig";

/** 老六的 BP 机，守村准备时可选一件。售价按单次金伞定为 15，调整影响购买和扣款。 */
export const PAGER = { id: "airdrop_pager", coins: 15 } as const;
/** 战斗道具以单个物品 ID 进场。每场只有一格，每次携带一件。 */
export type BattleItemId = typeof PAGER.id;

/** 道具 ID 用于独立背包存档。下架时只移除 SHOP_PRODUCTS 中的引用，保留已有道具定义。 */
export const ITEMS = {
    [PAGER.id]: { name: "老六的 BP 机", description: `点竹匾呼叫金伞，落地前点箱。\n${AIRDROP.frenzy.tip} · ${AIRDROP.frenzy.seconds} 秒。`, icon: "icon_airdrop_pager" },
    ice_ammo: { name: TOWER_AMMO.SLOW.name, description: `爆开黏液减速。每组可供全村石炮塔使用 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.SLOW.icon },
    bamboo_ammo: { name: TOWER_AMMO.PIERCE.name, description: `直线贯穿最多 3 只怪物。每组可用 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.PIERCE.icon },
    pea_ammo: { name: TOWER_AMMO.PEA.name, description: `每轮有 20% 概率连发 3 枚。每组可用 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.PEA.icon },
    popcorn_ammo: { name: TOWER_AMMO.POPCORN.name, description: `命中挂玉米，${POPCORN.seconds} 秒内再中 ${POPCORN.hits} 发塔弹或被击倒，爆花弹向附近最多 ${POPCORN.targets} 只怪。每组 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.POPCORN.icon },
    starfruit_ammo: { name: TOWER_AMMO.STARFRUIT.name, description: `命中有 ${STARFRUIT_WHEEL.chance}% 概率落下杨桃轮，转 ${STARFRUIT_WHEEL.pulseSeconds * STARFRUIT_WHEEL.pulses} 秒，每 ${STARFRUIT_WHEEL.pulseSeconds} 秒攻击附近怪物。全村最多同时 ${STARFRUIT_WHEEL.maxActive} 个，每组 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.STARFRUIT.icon },
    gate_kit: { name: "修门工具", description: "使用后修复一次城门耐久", icon: "icon_build" },
    [CARD_DRAW.ticketId]: { name: CARD_DRAW.name, description: "可抵扣商城一次抽卡", icon: "hero_egg_machine" },
    liang_essence: { name: "靓哥的精华", description: "给在世英雄延寿 5–20 天", icon: "icon_liang_essence" }
} as const;
export type ItemId = keyof typeof ITEMS;
export function itemDefinition(id: string) {
    return Object.prototype.hasOwnProperty.call(ITEMS, id) ? ITEMS[id as ItemId] : undefined;
}

/** 仅在世英雄可用，每次随机延寿 5–20 夜，不限次数。 */
export const LIANG_ESSENCE = {
    id: "liang_essence", coins: 115, minNights: 5, maxNights: 20,
    lore: "宇宙大帝靓哥身体不适，找宋大夫诊治。经过一夜翻云覆雨，两人无意间提取出一种能延年益寿的神秘物质。究竟如何萃取，至今仍是村里的谜团。",
    line: "靓哥，我好了"
} as const;

/** 每种弹药按独立售价补给，首次补给同时开放全村装配资格。 */
export const ICE_AMMO_OFFER = { id: "ice_ammo", ammo: "SLOW", coins: BATTLE_BALANCE.economy.ammoUnlock.SLOW } as const;
export const BAMBOO_AMMO_OFFER = { id: "bamboo_ammo", ammo: "PIERCE", coins: BATTLE_BALANCE.economy.ammoUnlock.PIERCE } as const;
export const PEA_AMMO_OFFER = { id: "pea_ammo", ammo: "PEA", coins: BATTLE_BALANCE.economy.ammoUnlock.PEA } as const;
export const STARFRUIT_AMMO_OFFER = { id: "starfruit_ammo", ammo: "STARFRUIT", coins: BATTLE_BALANCE.economy.ammoUnlock.STARFRUIT } as const;
/** 爆米花弹按春笋档定价，独立补给场次和升级。 */
export const POPCORN_AMMO_OFFER = { id: "popcorn_ammo", ammo: "POPCORN", coins: BATTLE_BALANCE.economy.ammoUnlock.POPCORN } as const;
/** 按商品上架顺序陈列，详情显示配置的传闻。道具下架后，背包仍按 ITEMS 识别。 */
export const SHOP_PRODUCTS: readonly { readonly id: ItemId; readonly coins: number; readonly ammo?: PaidAmmo; readonly lore?: string }[] = [LIANG_ESSENCE, PAGER, ICE_AMMO_OFFER, BAMBOO_AMMO_OFFER, PEA_AMMO_OFFER, STARFRUIT_AMMO_OFFER, POPCORN_AMMO_OFFER];
