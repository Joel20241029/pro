import { HERO_CARD_ROSTER } from "./HeroCardConfig";

/** 已开打的 V1 战斗按原击杀节点续接。新战斗使用 BATTLE_LOOT。 */
export const BATTLE_LOOT_V1 = {
    rule: "BATTLE_LOOT_V1",
    earlyLastWave: 10,
    earlyKills: [12, 28], lateKills: [16, 40],
    bonusKill: 42, bonusPercent: 30
} as const;

export const BATTLE_LOOT = {
    // 新开战斗从 V6 起加入已解锁的二姐。英雄总数影响按种子抽取的名称，不改变掉率和单价。
    rule: "BATTLE_LOOT_V6",
    // 每只实际击杀的怪物独立抽取。前十波平均出场 78.8 只，全部击杀时预计 2.36 件。
    killPercent: 3,
    // 每件同价，掉落物的名称和图案只用于展示。
    saleCoins: 4,
    // 掉落抽签独立于出怪、英雄技能和村庄随机流；同一波重来可复现。
    seedDomain: 0x4c4f4f54
} as const;

/** V2 的随机流沿用旧英雄名单，增加韩达只影响 V3 新开战。 */
export const BATTLE_LOOT_V2 = "BATTLE_LOOT_V2" as const;
/** V3 战前快照可抽到韩达，固定沿用加入大壮前的名单。 */
export const BATTLE_LOOT_V3 = "BATTLE_LOOT_V3" as const;
/** V4 已开场的名单截止曹大壮，重放不加入四辈儿。 */
export const BATTLE_LOOT_V4 = "BATTLE_LOOT_V4" as const;
/** 已开场的 V5 抽取到四辈儿为止，不改变旧快照的种子结果。 */
export const BATTLE_LOOT_V5 = "BATTLE_LOOT_V5" as const;
export type BattleLootRule = typeof BATTLE_LOOT_V5 | typeof BATTLE_LOOT_V4 | typeof BATTLE_LOOT_V1.rule | typeof BATTLE_LOOT_V2 | typeof BATTLE_LOOT_V3 | typeof BATTLE_LOOT.rule;

export function isBattleLootRule(rule: unknown): rule is BattleLootRule {
    return rule === BATTLE_LOOT.rule || rule === BATTLE_LOOT_V5 || rule === BATTLE_LOOT_V4 || rule === BATTLE_LOOT_V3 || rule === BATTLE_LOOT_V2 || rule === BATTLE_LOOT_V1.rule;
}

export const BATTLE_LOOT_ITEMS = {
    boxers: "四角裤", chili: "小辣椒", bra: "胸罩", wig: "假发",
    stockings: "丝袜", heels: "高跟鞋", leather_pants: "皮裤", eye_mask: "眼罩",
    chrysanthemum: "菊花", tissue: "卫生纸", quail_eggs: "鹌鹑蛋"
} as const;

export function battleLootItem(id: string) {
    const [heroId, item, extra] = id.split("/");
    const hero = HERO_CARD_ROSTER.find(entry => entry.actorId === heroId);
    if (!hero || extra !== undefined || !Object.prototype.hasOwnProperty.call(BATTLE_LOOT_ITEMS, item)) return undefined;
    const name = "givenName" in hero ? hero.givenName : hero.name.split("·").pop()!;
    return { name: `${name}的${BATTLE_LOOT_ITEMS[item as keyof typeof BATTLE_LOOT_ITEMS]}`, icon: `loot_${item}` };
}
