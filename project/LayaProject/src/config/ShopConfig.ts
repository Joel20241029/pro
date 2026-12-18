import { AIRDROP } from "./AirdropConfig";
import { AMMO_SUPPLY, POPCORN, STARFRUIT_WHEEL, TOWER_AMMO, type PaidAmmo } from "./DefenseConfig";
import { BATTLE_BALANCE } from "./BattleBalanceConfig";

/** 老六的 BP 机，守村准备时可选一件。售价按单次金伞定为 15，调整影响购买和扣款。 */
export const PAGER = { id: "airdrop_pager", coins: 15 } as const;
/** 战斗道具以单个物品 ID 进场。每场只有一格，每次携带一件。 */
export type BattleItemId = typeof PAGER.id | typeof REWIND.id | typeof PERMIT.id | typeof XUCHAO_CALL.id;

/** 龙龙的旧磁带。守住第 12 波后每盘 20 尔币。倒带距离占全路的比例，巨型怪按首领计算。
 * 时间按常速秒，准备、倒放、收尾共用战斗时钟，改变时间会同步影响位移、预判、图像和音效。 */
export const REWIND = {
    id: "rewind_tape", coins: 20, unlockWaves: 12,
    ordinary: .30, boss: .10, windup: .3, reverse: 1.5, release: .4
} as const;

/** 四辈儿的特批条。守住 18 波后每张 20 尔币，商城、备战与快照共用门槛。
 * 双章间隔及提示时长按常速实秒设计，只控制画面与按章声音，不改变战技时间。 */
export const PERMIT = {
    id: "father_permit", coins: 20, unlockWaves: 18,
    lore: "村长只批了一张条子。四辈儿捧着经书念了几句，变成了两张。他推推黑框眼镜，说：「神的旨意。」",
    stampGap: .19, noticeSeconds: 1.55, line: "感谢 father！又批了一张！"
} as const;

/** 徐超的召唤。第36胜后每次60，按定稿独立选取候补，种子域不影响免费补给。
 * 飞行员与宝箱沿用老六的出场时长。支援时长按常速秒，只有落地才开始计算。
 * 落点在第二、三排之间，偏右给免费箱留出操作区。调整会改变初次索敌和走位。 */
export const XUCHAO_CALL = {
    id: "xuchao_call", coins: 60, unlockWaves: 36, seconds: 60, seedDomain: 0x5843414c,
    landingProgress: .70, sideOffset: 72,
    lore: "村长问徐超，这回召唤要耗多少法力？徐超掏出对讲机说，别管法力了，先给老六结下油钱。"
} as const;

/** 商店页签、红点、购买和备战共用每件道具的开放门槛。 */
export function battleItemUnlock(id: string) {
    if (id === PAGER.id) return AIRDROP.unlockWaves;
    if (id === REWIND.id) return REWIND.unlockWaves;
    if (id === PERMIT.id) return PERMIT.unlockWaves;
    if (id === XUCHAO_CALL.id) return XUCHAO_CALL.unlockWaves;
}

/** 白天背包道具与商店共用的单件价格。按招工约八夜回本、早期特殊场加奖及一次改任务定价。
 * 改价只影响之后的购买，库存和每日任务按稳定 ID 结算。 */
export const HORN = { id: "village_horn", coins: 24, lore: "智卓在村口喊包吃包住。等人背着行李来了，才补了一句，今晚就上班！" } as const;
export const INCENSE = { id: "monster_incense", coins: 12, lore: "徐超点香原想找回失散的召唤物。村外应了一声，来的却是一整支旅游团。" } as const;
export const ENVELOPE = { id: "favor_envelope", coins: 18, lore: "二百拍着胸脯说，条件我去谈，村还得你自己守。" } as const;

/** 韩达夜里不是人。按确认的单场夜景定价 10 尔币，改价只影响商城购买，任务和库存共用此 ID。 */
export const HANDA_NIGHT = { id: "handa_night", coins: 10, lore: "韩达说自己晚上脾气好。村民问他好在哪儿，他说，天一黑就好打架。" } as const;

/** 道具 ID 用于独立背包存档。下架时只移除 SHOP_PRODUCTS 中的引用，保留已有道具定义。 */
export const ITEMS = {
    [HANDA_NIGHT.id]: { name: "韩达夜里不是人", description: "下次守村必为夜晚，韩达出战时变身。原本是夜晚时不消耗。", icon: "icon_handa_night" },
    [HORN.id]: { name: "智卓的大喇叭", description: "招来 1 名成年劳动力，立即入住。需要 1 张空床。", icon: "icon_village_horn" },
    [INCENSE.id]: { name: "徐超的引怪香", description: "两种特殊守村选一种，预约下一次符合条件的波次。", icon: "icon_monster_incense" },
    [ENVELOPE.id]: { name: "二百的关系红包", description: "把一项未完成的每日任务改为再守住 1 波，奖励不变。每天限 1 次。", icon: "icon_favor_envelope" },
    [PAGER.id]: { name: "老六的 BP 机", description: `点竹匾呼叫金伞，落地前点箱。\n${AIRDROP.frenzy.tip} · ${AIRDROP.frenzy.seconds} 秒。`, icon: "icon_airdrop_pager" },
    [REWIND.id]: { name: "龙龙的旧磁带", description: `点竹匾倒带，场上小怪后退全程的 ${REWIND.ordinary * 100}%。\n首领和巨型怪后退 ${REWIND.boss * 100}%，生命不变。`, icon: "icon_rewind" },
    [PERMIT.id]: { name: "四辈儿的特批条", description: "战技生效时点竹匾，再放另一招。\n两招同时生效，第二招成功才用掉。", icon: "icon_father_permit" },
    [XUCHAO_CALL.id]: { name: "徐超的召唤", description: `随机空投一名在世候补英雄。点箱即落地，未点自动开箱，落地后支援 ${XUCHAO_CALL.seconds} 秒。`, icon: "icon_xuchao_call" },
    ice_ammo: { name: TOWER_AMMO.SLOW.name, description: `爆开黏液减速。每组可供全村石炮塔使用 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.SLOW.icon },
    bamboo_ammo: { name: TOWER_AMMO.PIERCE.name, description: `直线贯穿最多 3 只怪物。每组可用 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.PIERCE.icon },
    pea_ammo: { name: TOWER_AMMO.PEA.name, description: `每轮有 20% 概率连发 3 枚。每组可用 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.PEA.icon },
    popcorn_ammo: { name: TOWER_AMMO.POPCORN.name, description: `命中挂玉米，${POPCORN.seconds} 秒内再中 ${POPCORN.hits} 发塔弹或被击倒，爆花弹向附近最多 ${POPCORN.targets} 只怪。每组 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.POPCORN.icon },
    starfruit_ammo: { name: TOWER_AMMO.STARFRUIT.name, description: `命中有 ${STARFRUIT_WHEEL.chance}% 概率落下杨桃轮，转 ${STARFRUIT_WHEEL.pulseSeconds * STARFRUIT_WHEEL.pulses} 秒，每 ${STARFRUIT_WHEEL.pulseSeconds} 秒攻击附近怪物。全村最多同时 ${STARFRUIT_WHEEL.maxActive} 个，每组 ${AMMO_SUPPLY.pack} 场。`, icon: TOWER_AMMO.STARFRUIT.icon },
    gate_kit: { name: "修门工具", description: "使用后修复一次城门耐久", icon: "icon_build" },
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
export const SHOP_PRODUCTS: readonly { readonly id: ItemId; readonly coins: number; readonly ammo?: PaidAmmo; readonly lore?: string }[] = [HANDA_NIGHT, INCENSE, ENVELOPE, HORN, LIANG_ESSENCE, PAGER, REWIND, PERMIT, XUCHAO_CALL, ICE_AMMO_OFFER, BAMBOO_AMMO_OFFER, PEA_AMMO_OFFER, STARFRUIT_AMMO_OFFER, POPCORN_AMMO_OFFER];
