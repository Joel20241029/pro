/** 新夜用 V2。V1 保留给体验版 1.0.224 已保存的守夜，确保续接时吞噬结果一致。 */
export const XUCHAO_LEGACY_RULES = "XUCHAO_V1" as const;
export const XUCHAO_RULES = "XUCHAO_V2" as const;

/** 每次成功吞噬后的锁定时间，单位为战斗秒。V2 缩短触发间隔，概率和首领免疫沿用原规则。 */
export const XUCHAO_DEVOUR_COOLDOWN = { [XUCHAO_LEGACY_RULES]: 30, [XUCHAO_RULES]: 5 } as const;
export type XuchaoNight = { rules: keyof typeof XUCHAO_DEVOUR_COOLDOWN; summonDamage: number };

export function isXuchaoRules(rules: unknown): rules is XuchaoNight["rules"] {
    return rules === XUCHAO_LEGACY_RULES || rules === XUCHAO_RULES;
}

/** 24 波卡池的单席召唤师。以下时长使用战斗秒，数值随新夜规则冻结。 */
export const XUCHAO = {
    actorId: "Hero:xuchao",
    name: "召唤师·点徐超",
    givenName: "点徐超",
    spritePrefix: "hero_xuchao",
    portrait: "hero_xuchao_down_idle",
    attackName: "能量波",
    recruitment: { waves: 24 },
    lore: "点徐超曾是文明里村第一召唤师。相传他一声令下，便有无数黑暗生物为他而战。后来他沉迷酒色，昔日的召唤物纷纷解契离去。如今，只剩「他」还与徐超生死相随。",
    damage: 6,
    walkSpeed: 112,
    // 远程站位比贴身英雄宽。一次推掌只对目标结算一个能量波。
    wave: { range: 215, contactRadius: 44, interval: 2.4, windup: .35, flight: .55, pose: .75 },
    // 发射时抽取强化。重复触发刷新，独立于吞噬抽签。
    buff: { chance: 20, speed: 1.25, damage: 1.25, seconds: 4.5, randomDomain: 0x58554246 },
    tour: { fightSeconds: 54, restSeconds: 10 },
    summon: {
        name: "特浪·普", spritePrefix: "hero_telang", damage: 48, heightScale: 1.2,
        // 与召唤师共用席位；放大结束后才走动。120% 的外观大小只影响表现。
        spawnSeconds: 1.2, walkSpeed: 155, offset: 28, leash: 270,
        reach: 65, interval: 2.4, windup: .30, pose: .70,
        // 有效接触时仅对仍存活的普通怪判定。详情展示当前开夜规则的间隔。
        devourChance: 3, devourCooldown: XUCHAO_DEVOUR_COOLDOWN[XUCHAO_RULES], randomDomain: 0x544c4456
    }
} as const;

