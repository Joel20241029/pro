import { BATTLE_BALANCE } from "./BattleBalanceConfig";

export type TowerKind = "ARROW" | "STONE" | "SLOW" | "PIERCE" | "PEA" | "STARFRUIT" | "POPCORN";
/** 普通爆米花弹按累计五次直击爆花。首击挂粒，hits 只计后续直击，调高会延后爆花。时限按常速秒，半径按地图单位，弹花伤害取挂粒首击的比例。 */
export const POPCORN = { seconds: 3, hits: 4, radius: 160, targets: 3, damageShare: .6 } as const;
/** 杨桃定稿。3 秒内每 0.3 常速秒跳一次，半径用战斗坐标，伤害取直击结算值的 25%。
 * 触发和两轮上限由全场共用。飞行用模拟秒与既有弹道同步，独立种子使命中可重演。
 */
export const STARFRUIT_WHEEL = { chance: 20, chanceScale: 100, maxActive: 2, pulseSeconds: .3, pulses: 10,
    radius: 85, damageShare: .25, flightSeconds: .40, seedDomain: 0x53544652 } as const;
/** 石炮塔可保存的装饰旗样式。仅改变地图外观，使用固定 ID 便于旧村继续读档。 */
export const TOWER_FLAGS = ["briefs", "bra", "sock"] as const;
export type TowerFlag = typeof TOWER_FLAGS[number];
/** 统一石炮塔以弹种区分战斗行为。旧塔型 ID 继续标识已装弹种，保留夜战与存档引用。 */
export const TOWER_AMMO = {
    ARROW: { name: "樱桃弹", icon: "cannon_ammo_cherry", effect: "单体快攻" },
    STONE: { name: "核桃弹", icon: "cannon_ammo_walnut", effect: "命中时溅射周围敌人" },
    SLOW: { name: "秋葵弹", icon: "cannon_ammo_okra", effect: "命中后使周围敌人减速" },
    PIERCE: { name: "春笋弹", icon: "cannon_ammo_bamboo", effect: "直线贯穿，最多命中 3 只" },
    PEA: { name: "豌豆弹", icon: "cannon_ammo_pea", effect: "每枚单体伤害，有概率连发 3 枚" },
    STARFRUIT: { name: "杨桃弹", icon: "cannon_ammo_starfruit", effect: `命中有 ${STARFRUIT_WHEEL.chance}% 概率落地旋转，持续攻击附近怪物` },
    POPCORN: { name: "爆米花弹", icon: "cannon_ammo_popcorn", effect: `再中 ${POPCORN.hits} 发弹开，最多打 ${POPCORN.targets} 只` }
} as const;
/** 新开守村采用确认的少量固定附伤。每枚实弹在常态倍率后加一次；旧场续战和重来沿用旧规则。 */
export const TOWER_AMMO_HIT_BONUS = {
    rule: "ammo-hit-bonus-v1",
    damage: { ARROW: 1, STONE: 2, SLOW: 1, PIERCE: 2, PEA: 1, STARFRUIT: 0, POPCORN: 1 }
} as const;
/** 开村的两座炮塔按塔位顺序预装免费弹种。其他新建塔一律装第一种。 */
export const STARTER_AMMO = ["ARROW", "STONE"] as const;
export const PAID_AMMO = ["PEA", "SLOW", "PIERCE", "STARFRUIT", "POPCORN"] as const;
export type PaidAmmo = typeof PAID_AMMO[number];
export function isPaidAmmo(kind: TowerKind | null): kind is PaidAmmo {
    return PAID_AMMO.some(ammo => ammo === kind);
}
/** 场次按村庄及弹种计。补给一组 10 场，旧买断档每种赠送两组。调整后影响新补给和未迁移旧档。 */
export const AMMO_SUPPLY = { pack: 10, legacy: 20 } as const;
/** 同一弹种全村共用等级；从 1 级起每级额外提供 5% 的基础伤害，加法累计。 */
export const AMMO_DAMAGE_PER_LEVEL = .05;
/** 新建石炮塔费用由建造、提示和任务预算共用。 */
export const TOWER_BUILD_COINS = BATTLE_BALANCE.economy.buildTower;
export const TOWERS = {
    ARROW: { damage: 12, interval: .8, range: 175, splash: 0 },
    STONE: { damage: 22, interval: 1.6, range: 165, splash: 70 },
    SLOW: { damage: 4, interval: 1.5, range: 160, splash: 60 },
    // 春笋上市统一采用已确认的一级数值，原三弹继续由历史波次各自选表。
    PIERCE: BATTLE_BALANCE.tower.ammo.PIERCE,
    PEA: BATTLE_BALANCE.tower.ammo.PEA,
    STARFRUIT: BATTLE_BALANCE.tower.ammo.STARFRUIT,
    POPCORN: BATTLE_BALANCE.tower.ammo.POPCORN
} as const;
/** 春笋定稿规则。宽和距离均为战斗参考坐标，伤害倍率按同一发的贯穿次序应用。 */
export const BAMBOO_PIERCE = { halfWidth: 20, afterFirst: 100, damage: [1, .65, .40] } as const;
/** 每轮豌豆共用一次抽签。间隔按常速实际秒换算成固定逻辑步；后续弹的间隔不读取表现时钟。 */
export const PEA_BURST = { chance: 20, chanceScale: 100, rounds: 3, normalSeconds: .10, seedDomain: 0x50454142 } as const;
/** 新开夜战在旧最终生命上额外加 30%，每过一夜多 1 个百分点，第 71 夜到 200%。试算只调整生命。 */
export const REINFORCED_NIGHT = { initialHealthPercent: 130, healthPercentPerNight: 1, maximumHealthPercent: 200 } as const;
/** 720×1280 的固定逻辑路径/塔位，首版地图配置；改变坐标会影响射程和到门时间。 */
export const PATH = [{ x: 360, y: 230 }, { x: 360, y: 350 }, { x: 250, y: 435 }, { x: 470, y: 550 }, { x: 360, y: 655 }, { x: 360, y: 760 }];
/** 1.0.155 及此前的村庄存档只有五个塔位，读档时只为这一长度补第六位。 */
export const LEGACY_TOWER_SLOT_COUNT = 5;
/** 正常战场高度的塔位基准。新塔追加在末尾，前五位的存档编号和索敌坐标不动。 */
export const PADS: readonly { x: number; y: number }[] = [
    { x: 236, y: 356 }, { x: 543, y: 314 }, { x: 212, y: 624 }, { x: 401, y: 526 }, { x: 547, y: 716 }, { x: 311, y: 690 }
];
/** 已发存档保留原先的生命倍率、出怪窗口与撞门规则。词缀仍由新旧波次共用。 */
export const WAVE = {
    // 固定增援沿用三人一组，纳入新波次的总人数。
    density: 3,
    // 多怪围攻用模拟得出的单体生命与撞门倍率。第九夜后混合怪群更密，因此再降低小怪生命。
    ordinaryHealthStageDay: 9,
    ordinaryHealth: [70, 62],
    ordinaryGateScale: .78,
    // 已生成的旧波次持有原生命倍率。用该快照识别原场上上限与撞门伤害，读档时原样回放。
    legacyOrdinaryHealth: [100, 106],
    // 保护前24波，每12波再加1名，最多4名。补充快怪、厚甲和野猪，和原队列共用上场节奏。
    qualityPressure: { after: 24, step: 12, max: 4, kinds: ["enemy_runner", "enemy_armored", "enemy_boar"] },
    // 1.0.35：新波次限制在 28～42 个战斗秒。首夜留出二次施放时间，密集后期收紧。
    spawnWindowTicks: { minimum: 560, maximum: 840 },
    affixStartDay: 7, affixes: ["NONE", "FAST", "STURDY", "GROUP"], groupSize: 3,
    // 结队保留组间停顿，组内间隔向均匀出怪靠近，减少连续三只叠在同一点。
    groupStagger: .90
} as const;
/** 波次规则随已排计划保存，旧双波难度保留原曲线和时间。 */
export const WAVE_RHYTHM = { paired: "PAIR_V1", nightly: "NIGHT_V1", extended: "NIGHT_V2", fixed: "NIGHT_V3", straight: "NIGHT_V4",
    heroPressure: "NIGHT_V5", wallApproach: "NIGHT_V6", slowSiege: "NIGHT_V7", sustainedCombat: "NIGHT_V8",
    highHealth: "NIGHT_V9", doubleHealth: "NIGHT_V10", increasedHealth: "NIGHT_V11", rebalanced: "NIGHT_V12", cardTuned: "NIGHT_V13" } as const;
export type WaveRhythm = typeof WAVE_RHYTHM[keyof typeof WAVE_RHYTHM];

/** 新村和白天待开波次使用的规则。已开战的波次保留快照里的版本。 */
export const CURRENT_WAVE_RHYTHM = WAVE_RHYTHM.cardTuned;

/** 卡牌战斗沿用 V12 的地图、波次生成和档位框架，分别读取当前或历史数值。 */
export function usesBalancedCombat(rhythm: unknown) {
    return rhythm === WAVE_RHYTHM.rebalanced || rhythm === WAVE_RHYTHM.cardTuned;
}

/** 固定常速的守夜试算值，只用于新排的 NIGHT_V3；旧存档已排的一夜沿用原战斗属性。
 * 首夜灰牙按原始生命先乘 1.35，再按波次取整为 35 血；其余小怪降血、降撞门伤害，补偿三塔射频降低。
 * 移速包括首领，首领血量和撞门规则独立。首夜沿用原入场窗口，第六夜起拉长至原来的 1.4 倍。
 */
export const FIXED_NIGHT = {
    towerFireRate: .60, enemySpeed: 1.15, raiderHealth: 1.35, otherOrdinaryHealth: .65,
    ordinaryGateDamage: .75, fullWindowDay: 6, fullWindowScale: 1.4
} as const;

/** 直道夜的炮塔覆盖及火力。加射程用于覆盖中央，增加射频与单发用于补偿直道缩短的输出窗口。 */
export const STRAIGHT_NIGHT = {
    towerFireRate: .90, towerDamage: 1.25, towerRangeBonus: 60,
    heroDamage: 1.25, patrolDamage: 1.25,
    // 只增强直道夜中现有的英雄招式。倍率提升输出，控制概率单独可调，保留原有控制时间。
    heroEffects: { bottleInterval: .88, bottleBossBoost: 1.12, deliveryExtraTargets: 2, deliverySplashRatio: .70,
        paralysisChance: 45, liftChance: 48, fallRatio: .38, spiceChance: 34, spiceMultiplier: 1.23,
        auraPercent: 1.25, auraCadence: .8, weaknessChance: 32 },
    // 前期给双塔留出窗口；之后压缩到达节奏、逐步提升加怪比例与分批数。
    earlyCountScale: 1.25, fullCountScale: 1.42, firstDenseDay: 13, fullDenseDay: 48,
    earlyWindowScale: .93, fullWindowScale: .76, firstBossWindowScale: 1.08, earlyBatches: 3, denseBatches: 4,
    // 批间空档只占总入场时间的一小部分，批内首半段加快，突出怪群涌入。
    pauseShare: .10, frontLoad: .70,
} as const;

/** NIGHT_V5 的阶段节点依次为夜数、怪数、普通怪血量、首领血量、入场窗口、相对直道英雄伤害。
 * 保留开局和首领首秀的容错。第 24 夜起逐步兑现怪群和英雄强度，旧夜继续使用 NIGHT_V4。
 */
export const HERO_PRESSURE = {
    curve: [[1, 1.05, 1.04, 1, 1, 1.65], [12, 1.1, 1.08, 1, 1.10, 2.35],
        [24, 1.28, 1.20, 1.10, 1.22, 3.4], [60, 1.35, 1.27, 1.12, 1.27, 4.1]] as const,
    heroEffects: { ...STRAIGHT_NIGHT.heroEffects, bottleInterval: .76, bottleBossBoost: 1.22,
        deliveryExtraTargets: 4, deliverySplashRatio: .82, paralysisChance: 68, liftChance: 73, fallRatio: .58,
        spiceChance: 64, spiceMultiplier: 1.40, auraPercent: 2.3, auraCadence: .68, weaknessChance: 58 },
    // 短手职业扩大可处理目标和接近窗口，保留首领处理、主目标控制及二百人数差各自的规则。
    action: { meleeReach: 1.25, meleeSideTargets: 2, meleeSideDamage: .55, electricInterval: .8,
        deliveryRadius: 1.25, deliveryInterval: .83, zhaoInterval: .80, zhaoSplashRadius: 88, zhaoSplashTargets: 2, zhaoSplashDamage: .55,
        noodleReach: 1.16, noodleInterval: .77, noodleSplashTargets: 4, noodleSplashRatio: .62,
        zhaiyiReach: 1.25, zhaiyiAuraRadius: 1.4, zhaiyiInterval: .82, erbaiReach: 1.24, sortieScale: 1.18 },
} as const;

/** NIGHT_V6 让怪群走到更深的位置。按同塔、同阵容、同种子试算确定倍率。
 * 速度覆盖首领与召唤物，英雄倍率只作用于基础攻击。普通怪额外生命在中期达到峰值，随防线压力上升逐步退坡。
 */
export const WALL_APPROACH = {
    enemySpeed: .90, heroDamage: .74,
    ordinaryHealth: [[1, 1.20], [8, 1.24], [24, 1.27], [36, 1.07], [60, 1.02]],
} as const;

/** V7 在现有守夜数值上拉长接战。移速覆盖全部怪物，额外生命只用于普通怪。 */
export const SLOW_SIEGE = {
    enemySpeed: .78, arrivalWindow: 1.08,
    ordinaryHealth: [[1, 1.15], [8, 1.15], [12, 1.21], [24, 1.21], [30, 1.20]],
} as const;

/** V8 普通怪生命以 V7 的整数生命为基准。前期加血，第 24 夜及第 36 夜附近
 * 给固定攻击阵容留出守门余量，第 30 夜仍保留加血，后期随塔的成长收窄调整。
 */
const SUSTAINED_COMBAT_HEALTH = [
    [1, 1.04], [2, 1.04], [8, 1.02], [12, 1.03], [24, .94],
    [30, 1.04], [36, .87], [48, .95], [60, .92],
] as const;

/** V9 按已确认的 50% 提升 V8 取整后的最大生命，普通怪、首领及召唤物共用。 */
export const HIGH_HEALTH_NIGHT_SCALE = 1.5;

/** V10 将 V9 已取整的最大生命翻倍，覆盖所有敌种及召唤物。 */
export const DOUBLE_HEALTH_NIGHT_SCALE = 2;

/** 按本轮确认，V11 在 V10 最大生命上再加 50%，普通怪、首领和召唤物共用。 */
export const INCREASED_HEALTH_NIGHT_SCALE = 1.5;

export function usesSustainedCombat(rhythm?: WaveRhythm) {
    return rhythm === WAVE_RHYTHM.sustainedCombat || rhythm === WAVE_RHYTHM.highHealth ||
        rhythm === WAVE_RHYTHM.doubleHealth || rhythm === WAVE_RHYTHM.increasedHealth || usesBalancedCombat(rhythm);
}

export function usesSlowSiege(rhythm?: WaveRhythm) {
    return rhythm === WAVE_RHYTHM.slowSiege || usesSustainedCombat(rhythm);
}

export function usesWallApproach(rhythm?: WaveRhythm) {
    return rhythm === WAVE_RHYTHM.wallApproach || usesSlowSiege(rhythm);
}

/** 与战斗、详情和存档回放共用同一规则。旧模式可继续传入原布尔参数。 */
export type HeroCombatMode = boolean | typeof WAVE_RHYTHM.heroPressure | typeof WAVE_RHYTHM.rebalanced | typeof WAVE_RHYTHM.cardTuned;
export function usesHeroPressure(rhythm?: WaveRhythm) {
    return rhythm === WAVE_RHYTHM.heroPressure || usesWallApproach(rhythm);
}
export function isStraightNight(rhythm?: WaveRhythm) {
    return rhythm === WAVE_RHYTHM.straight || usesHeroPressure(rhythm);
}
export function heroCombatMode(rhythm?: WaveRhythm): HeroCombatMode {
    return rhythm === WAVE_RHYTHM.rebalanced || rhythm === WAVE_RHYTHM.cardTuned ? rhythm : usesHeroPressure(rhythm) ? WAVE_RHYTHM.heroPressure : isStraightNight(rhythm);
}
export function straightHeroEffects(mode: HeroCombatMode) {
    if (mode === WAVE_RHYTHM.cardTuned) return CARD_HERO_EFFECTS;
    if (mode === WAVE_RHYTHM.rebalanced) return REBALANCED_HERO_EFFECTS;
    return mode === WAVE_RHYTHM.heroPressure ? HERO_PRESSURE.heroEffects : mode ? STRAIGHT_NIGHT.heroEffects : undefined;
}
/** 单体、群攻和控制各自调幅。接触帧与索敌流程继续沿用现有英雄动作。 */
const REBALANCED_HERO_EFFECTS = { ...HERO_PRESSURE.heroEffects, bottleInterval: .72, bottleBossBoost: 1.21,
    deliverySplashRatio: .76, paralysisChance: 61, liftChance: 57, fallRatio: .53, spiceChance: 56, spiceMultiplier: 1.34,
    auraPercent: 2.15, auraCadence: .72, weaknessChance: 55 };
const REBALANCED_HERO_ACTION = { ...HERO_PRESSURE.action, meleeReach: 1.28, meleeSideDamage: .57, electricInterval: .78,
    deliveryInterval: .87, zhaoInterval: .84, zhaoSplashDamage: .50, noodleInterval: .75, noodleSplashRatio: .60,
    zhaiyiInterval: .79, erbaiReach: 1.25 };
/** V13 按逐项对照调整出手、触发和覆盖。旧夜的动作、概率与倍率仍由 V12 常量决定。 */
const CARD_HERO_EFFECTS = { ...REBALANCED_HERO_EFFECTS, bottleInterval: .64, bottleBossBoost: 1.26,
    deliverySplashRatio: .69, paralysisChance: 45, liftChance: 40, fallRatio: .44,
    spiceChance: 69, spiceMultiplier: 1.43, auraPercent: 2.48, auraCadence: .68, weaknessChance: 68 };
const CARD_HERO_ACTION = { ...REBALANCED_HERO_ACTION, meleeReach: 1.42, meleeSideDamage: .62, electricInterval: .89,
    deliveryInterval: .94, zhaoInterval: .94, zhaoSplashDamage: .43, noodleInterval: .66, noodleSplashRatio: .65,
    zhaiyiInterval: .72, zhaiyiAuraRadius: 1.22, erbaiReach: 1.54 };

export function heroPressureAction(mode: HeroCombatMode) {
    if (mode === WAVE_RHYTHM.cardTuned) return CARD_HERO_ACTION;
    return mode === WAVE_RHYTHM.rebalanced ? REBALANCED_HERO_ACTION :
        mode === WAVE_RHYTHM.heroPressure ? HERO_PRESSURE.action : undefined;
}
export function heroPressureScales(day: number) {
    const curve = HERO_PRESSURE.curve;
    const interval = curve.findIndex(node => node[0] >= day);
    const right = interval < 0 ? curve[curve.length - 1] : curve[interval];
    const left = interval <= 0 ? right : curve[interval - 1];
    const t = left === right ? 0 : (day - left[0]) / (right[0] - left[0]);
    return { count: left[1] + (right[1] - left[1]) * t, health: left[2] + (right[2] - left[2]) * t,
        boss: left[3] + (right[3] - left[3]) * t, window: left[4] + (right[4] - left[4]) * t,
        hero: left[5] + (right[5] - left[5]) * t };
}
export function straightHeroDamage(day: number, rhythm?: WaveRhythm) {
    return isStraightNight(rhythm) ? STRAIGHT_NIGHT.heroDamage *
        (usesHeroPressure(rhythm) ? heroPressureScales(day).hero : 1) *
        (usesWallApproach(rhythm) ? WALL_APPROACH.heroDamage : 1) : 1;
}

export function wallApproachHealth(day: number) { return scaleOnNight(day, WALL_APPROACH.ordinaryHealth); }
export function slowSiegeHealth(day: number) { return scaleOnNight(day, SLOW_SIEGE.ordinaryHealth); }
export function sustainedCombatHealth(day: number) { return scaleOnNight(day, SUSTAINED_COMBAT_HEALTH); }

function scaleOnNight(day: number, points: readonly (readonly [number, number])[]) {
    for (let i = 1; i < points.length; i++) {
        const [end, to] = points[i];
        if (day > end) continue;
        const [start, from] = points[i - 1];
        return from + (to - from) * (day - start) / (end - start);
    }
    return points[points.length - 1][1];
}

/** 拉开塔列后的新夜。射程按弹种确定，延长驻场只影响在外计时。 */
export const EXPANDED_DEFENSE = {
    range: { ARROW: 255, STONE: 207, SLOW: 211, PIERCE: TOWERS.PIERCE.range, PEA: TOWERS.PEA.range, STARFRUIT: TOWERS.STARFRUIT.range, POPCORN: TOWERS.POPCORN.range },
    sortieScale: 1.8,
    // 首夜让轻怪能越过出口，按夜数平滑收紧增幅，防止后期密集波的血量叠加过高。首领不使用此表。
    healthByDay: [[1, 1.30], [12, 1.10], [30, 1.07], [60, 1.03]] as readonly (readonly [number, number])[],
} as const;

export function expandedOrdinaryHealth(day: number) {
    const points = EXPANDED_DEFENSE.healthByDay;
    for (let i = 1; i < points.length; i++) {
        const [endDay, endScale] = points[i];
        if (day > endDay) continue;
        const [startDay, startScale] = points[i - 1];
        return startScale + (endScale - startScale) * (day - startDay) / (endDay - startDay);
    }
    return points[points.length - 1][1];
}

/** 新节奏以原固定夜的生命、移动和基础压门计算作对照。 */
export function usesFixedNightStats(rhythm?: WaveRhythm) {
    return rhythm === WAVE_RHYTHM.fixed || isStraightNight(rhythm);
}

/** 每个原双波档拆成两次增量，保证前中期同一夜数的总强度接近此前。后期仍每夜加一名。
 * 初期保留已验证的首夜规模。血量、城门压力分别使用独立线性曲线，避免叠乘产生陡增。
 */
export const WAVE_PROGRESSION = {
    nightsPerBand: 2, initialCount: 51,
    earlyBands: 11, middleBands: 18, countPerBand: [6, 4, 1],
    ordinaryHealthPercent: 70, earlyHealth: .04, laterHealth: .06,
    // 前期混入的厚甲、野猪和干扰单位仍在成长，早夜使用较轻的体质，随升档自然达到完整强度。
    earlyHeavyHealth: .78, heavyHealthPerBand: .025,
    earlyGate: .025, laterGate: .04,
    speedPerBand: .01, speedBonusMax: .10, bossGrowthShare: .65,
    // 通用入场留白；大波次另按来敌数逐步拉开，批间停顿单独计算。
    windowTicksPerBand: 30, arrivalWindowScale: 1.15, batchSize: 252, joinTicks: 10,
    // NIGHT_V2 起将入场时点翻倍；NIGHT_V3 沿用这个基础窗口再逐夜拉开，已排旧波仍用各自节奏。
    extendedArrivalScale: 2,
    // 90 人以下保留原窗口，180 人起窗口额外加 25%，让重叠最明显的大波次先降密。
    denseArrival: { fromCount: 90, fullCount: 180, extraWindowScale: .25 },
    eliteFirstWeightPercent: 32, eliteWeightPerBand: 5, eliteWeightBonusMax: 12
} as const;

/** 保留老波次的密集出怪标记。新波次从显式 rhythm 字段识别。 */
export function isDenseWave(ordinaryHealthPercent: number) {
    return WAVE.ordinaryHealth.some(percent => percent === ordinaryHealthPercent);
}
/** 原 BattleSimulation 的词缀、天赋及减速参数，单位为倍率/逻辑距离/战斗步。
 * 保留原加法、乘法、取整与扣减顺序；本表只替代散落字面量，不改变战斗规则。
 */
export const COMBAT = {
    fastHealth: .9, sturdyHealth: 1.15, fastSpeed: 1.1, sturdySpeed: .9,
    // 五天赋方案：单个驻守者覆盖所有弹种。按开村双塔火力试算，防止首次换弹丢失加成。
    nimbleSpeed: .35, disruptRange: 190,
    strongDamage: .45,
    slowBase: .3, shotLifetimeTicks: 5
} as const;
