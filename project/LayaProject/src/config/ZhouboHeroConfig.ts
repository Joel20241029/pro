/** V4 百分比伤害的一星成长基准。沿用原英雄整数攻击成长，后续调比例不改该基准。 */
export const ZHOUBO_ATTACK_REFERENCE = 120;

/** 晚期卡池英雄。升级后的攻击值会随新夜快照冻结。 */
export const ZHOUBO = {
    actorId: "Hero:zhoubo",
    name: "尿皇·周博",
    givenName: "周博",
    spritePrefix: "hero_zhoubo",
    demonPrefix: "hero_zhoubo_demon",
    portrait: "hero_zhoubo_down_idle",
    attackName: "暗影球",
    lore: "周博守村时总有话说。谁也不知道他什么时候会收起那副老实相，变成振翅的大恶魔。",
    recruitment: { waves: 24 },
    // 星级成长沿用原攻击公式，V4 仅用该数值计算暗影球的比例成长。
    damage: ZHOUBO_ATTACK_REFERENCE,
    shot: { range: 205, interval: 2.4, windup: .35, pose: .75 },
    speech: ["现在看着挺太平。", "我站这儿就行。", "门口怎么又热闹了？", "我刚才说到哪儿了？"],
} as const;

/** 变身的共用规则。抽签、灼烧按常速实秒换算为固定战斗步，变身延续到当夜结束。 */
export const ZHOUBO_DEMON = {
    rule: "ZHOUBO_DEMON_V6",
    name: "大恶魔",
    // 新夜每个有效常速秒独立抽取 4%，约 30 次有 71% 变身。旧夜仍由对应版本决定。
    chancePercent: 4,
    rollSeconds: 1,
    burnSeconds: 1,
    // 角翼成形的短演出占用一次动作，期间可燃烧，之后才可起手攻击。
    transformSeconds: .60,
    // 独立域：周博的抽签不会推进世界、出怪或其他英雄的随机流。
    randomDomain: 0x5a484f55,
} as const;

export type DemonRules = {
    readonly chancePercent: number;
    readonly radius: number;
    readonly flight: number;
    readonly burnPermille: { readonly common: number; readonly boss: number };
    readonly shotPermille?: { readonly common: number; readonly boss: number };
    readonly attackAuraBonusPercent?: number;
};

// V1 到 V3 续打仍按快照中的点数命中，灼烧以这一档最大生命千分比重演。
const LEGACY_BURN = { common: 31, boss: 14 } as const;
// 首领单列以保留撞门压力。暗影球比例按一星定档，灼烧比例适用于整个变身期间。
// V1 至 V5 保存的是技能版本号，通过该版本固定原 2% 抽签，保证中断续打时的变身步不变。
const LEGACY_CHANCE_PERCENT = 2;
const PERCENT_DEMON = { chancePercent: LEGACY_CHANCE_PERCENT, radius: 86, flight: .40, shotPermille: { common: 300, boss: 120 }, burnPermille: { common: 60, boss: 30 } } as const;
// V5 开始普通形态提供全场 10% 攻击加成，变身当步结束，V6 只改变抽签概率。
const SUPPORT_DEMON = { ...PERCENT_DEMON, attackAuraBonusPercent: 10 } as const;
/** 半径用地图逻辑像素，飞行用战斗秒。V4 暗影球和全场灼烧按各目标最大生命的千分比结算。 */
export const ZHOUBO_DEMON_RULES = {
    ZHOUBO_DEMON_V1: { chancePercent: LEGACY_CHANCE_PERCENT, radius: 64, flight: .50, burnPermille: LEGACY_BURN },
    ZHOUBO_DEMON_V2: { chancePercent: LEGACY_CHANCE_PERCENT, radius: 86, flight: .50, burnPermille: LEGACY_BURN },
    ZHOUBO_DEMON_V3: { chancePercent: LEGACY_CHANCE_PERCENT, radius: 86, flight: .40, burnPermille: LEGACY_BURN },
    ZHOUBO_DEMON_V4: PERCENT_DEMON,
    ZHOUBO_DEMON_V5: SUPPORT_DEMON,
    [ZHOUBO_DEMON.rule]: { ...SUPPORT_DEMON, chancePercent: ZHOUBO_DEMON.chancePercent },
} as const satisfies Record<string, DemonRules>;
export type ZhouboDemonRule = keyof typeof ZHOUBO_DEMON_RULES;

/** 仅独立变身试战使用。沿用周博的首个常速秒判定和变身演出，每次进入试战从普通形态开始。 */
export const ZHOUBO_TRANSFORM_TRIAL_CHANCE = 100;
