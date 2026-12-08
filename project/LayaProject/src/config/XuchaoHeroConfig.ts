/** V1 用于 1.0.224 已保存的守夜。 */
export const XUCHAO_LEGACY_RULES = "XUCHAO_V1" as const;
/** V2 用于 1.0.225–1.0.228 已保存的守夜。 */
export const XUCHAO_SHORT_COOLDOWN_RULES = "XUCHAO_V2" as const;
/** V3 保留 1.0.229 起的旧夜吞噬和同伴强化。 */
export const XUCHAO_PREVIOUS_RULES = "XUCHAO_V3" as const;
/** V4 在新开夜把特浪·普的强化攻速和伤害提升到两倍。 */
export const XUCHAO_RULES = "XUCHAO_V4" as const;
/** 战场召唤是独立的开夜快照，避免续接旧夜时改变两名角色的进场时序。 */
export const XUCHAO_FIELD_SUMMON = "FIELD_SUMMON_V1" as const;

/** 可吞噬目标的命中概率与成功后的锁定时间，分别以百分比和战斗秒计。旧行冻结，避免续接时改变击杀结果。 */
const STANDARD_DEVOUR = { chance: 30, cooldown: 5 } as const;
export const XUCHAO_DEVOUR = {
    [XUCHAO_LEGACY_RULES]: { chance: 3, cooldown: 30 },
    [XUCHAO_SHORT_COOLDOWN_RULES]: { chance: 3, cooldown: 5 },
    [XUCHAO_PREVIOUS_RULES]: STANDARD_DEVOUR,
    [XUCHAO_RULES]: STANDARD_DEVOUR
} as const;
export type XuchaoNight = { rules: keyof typeof XUCHAO_DEVOUR; summonDamage: number; arrival?: typeof XUCHAO_FIELD_SUMMON };

export function isXuchaoRules(rules: unknown): rules is XuchaoNight["rules"] {
    return typeof rules === "string" && Object.prototype.hasOwnProperty.call(XUCHAO_DEVOUR, rules);
}

/** 24 波卡池的单席召唤师。以下时长使用战斗秒，数值随新夜规则冻结。 */
export const XUCHAO = {
    actorId: "Hero:xuchao",
    name: "召唤师·徐超",
    givenName: "徐超",
    spritePrefix: "hero_xuchao",
    portrait: "hero_xuchao_down_idle",
    attackName: "能量波",
    recruitment: { waves: 24 },
    lore: "徐超曾是文明里村第一召唤师。相传他一声令下，便有无数黑暗生物为他而战。后来他沉迷酒色，昔日的召唤物纷纷解契离去。如今，只剩「他」还与徐超生死相随。",
    // 用户确认一级能量波 6→18。名册和新夜共用，已经开战的伤害由 heroAttack 快照保留。
    damage: 18,
    walkSpeed: 112,
    // 远程站位比贴身英雄宽。一次推掌只对目标结算一个能量波。
    wave: { range: 215, contactRadius: 44, interval: 2.4, windup: .35, flight: .55, pose: .75 },
    // 发射时抽取强化。重复触发刷新，独立于吞噬抽签。
    buff: { chance: 20, speed: 1.25, damage: 1.25, seconds: 4.5, randomDomain: 0x58554246 },
    tour: { fightSeconds: 54, restSeconds: 10 },
    summon: {
        // 只用于 V4 战场指令，编队、战报和存档仍使用徐超的英雄身份。
        actorId: "Companion:telang", name: "特浪·普", spritePrefix: "hero_telang", damage: 48,
        // 守夜实显尺寸按徐超站姿定标。用户确认原 120% 再等比放大 1.3 倍。
        heightScale: 1.56,
        // 旧夜使用开战即召唤的模拟时长。
        spawnSeconds: 1.2, walkSpeed: 155, offset: 28, leash: 270,
        // 战场停稳后展示 2 个实际秒。演出时拉开两人脚点，避免同一排的立绘互相遮住。
        fieldArrival: { seconds: 2, sideGap: 78 },
        reach: 65, interval: 2.4, windup: .30, pose: .70,
        // 吞噬使用独立随机流，以便按原守夜快照确定性续接。
        randomDomain: 0x544c4456
    }
} as const;

