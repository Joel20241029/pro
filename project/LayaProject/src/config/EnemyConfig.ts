export type WaveEnemyKind = "enemy_raider" | "enemy_runner" | "enemy_armored" | "enemy_boar" | "enemy_disruptor" | "enemy_chief" | "enemy_commander" | "enemy_wolfking" | "enemy_tuskking" | "enemy_shaman";
/** 仅由南楼大叔扔出。与自然波次的来敌使用同一命中体系，但拥有自己的立绘、动作和落点。 */
export const BUTTON_RABBIT_KIND = "enemy_button_rabbit";
/** 狗不理包子按确认稿使用独立名额，属性取同波史莱姆。改距离会影响停步点，改秒数会同步改变出手与投影节奏。
 * 两投与贴门合计至多损失 4 耐久，按普通史莱姆一次撞门的预算设计。 */
export const GOUBULI = {
    kind: "enemy_goubuli", base: "enemy_raider", hp: .8, speed: .85, gate: 1,
    targets: [{ progress: .35, damage: 1 }, { progress: .70, damage: 2 }],
    windup: .76, recovery: .46, flight: .8, close: .9,
    // 以十二波首领周期分档。各档在最小到最大数量之间等概率抽取，后期不再增加。
    bands: [{ from: 13, min: 1, max: 1 }, { from: 25, min: 1, max: 2 },
        { from: 49, min: 2, max: 2 }, { from: 73, min: 2, max: 3 }]
} as const;
export type EnemyKind = WaveEnemyKind | typeof BUTTON_RABBIT_KIND | typeof GOUBULI.kind;
export interface EnemyDefinition {
    name: string; brief: string; hp: number; speed: number; gate: number; cost: number; weight: number; unlock: number;
    boss: boolean; summon: boolean; disrupt: boolean;
}
/** 第 7 波的迷絮蒲沿用旧敌种键，供出怪快照、原有扰阵和塔顶蒲絮表现共用。改键会使已有守夜无法读取。 */
export const CATTAIL_KIND = "enemy_disruptor" satisfies EnemyKind;
/** 泥壳田螺在新开防守中首次遇到可嘲讽的炮塔时发动。每只最多选两座，名额用完或失效后不补选。 */
export const SNAIL_TAUNT = { kind: "enemy_armored", rule: "SNAIL_TAUNT_V1", maxTowers: 2 } as const;
/** 竹蜻蜓定稿。新开非特殊波从第 9 波起按原始出场序号独立抽取 10%，
 * 只对下列五种小怪生效。半血存活时一次性坠地，停步为常速实秒，调整会影响抵门时间。 */
export const BAMBOO_COPTER = {
    rule: "BAMBOO_COPTER_V1", firstWave: 9, chance: 10, percentBase: 100, healthFraction: .5, stopSeconds: .6,
    kinds: ["enemy_raider", "enemy_runner", SNAIL_TAUNT.kind, "enemy_boar", CATTAIL_KIND]
} as const;
/** 跃露蛙是自然来敌的移速基准。纽扣兔共用这一敌种的基础属性口径，战斗中再应用独立生命比例。 */
const FAST_RUNNER = { name: "跃露蛙", brief: "短跳快速突进", hp: 24, speed: 70, gate: 6, cost: 2, weight: 3, unlock: 2, boss: false, summon: false, disrupt: false };
/** 狗不理包子占用一个史莱姆名额，静态图鉴与战斗都以该单位为基准。 */
const SLIME = { name: "田埂史莱姆", brief: "基础来敌", hp: 36, speed: 36, gate: 8, cost: 1, weight: 6, unlock: 1, boss: false, summon: false, disrupt: false };
/** doc/tech/28 的原始5小怪+5首领。旧单位数值保持；野猪为3预算厚血撞门单位。
 * 首领统一12预算，每12夜轮换：以原匪首及4次召唤的综合压力为参照，分别突出速度、撞门和集火。
 * brief 是战前列表的定位提示，与实际能力一致，颜色和饰物不赋予额外属性。
 * summon/disrupt 复用原有能力，无新战斗机制。改动数值须跑300夜模拟并升级配置版本。
 */
export const ENEMIES: Record<EnemyKind, EnemyDefinition> = {
    enemy_raider: SLIME,
    [GOUBULI.kind]: { ...SLIME, name: "狗不理包子", brief: "沿途投两次包子，城门扣 1、2 点",
        hp: Math.round(SLIME.hp * GOUBULI.hp), speed: SLIME.speed * GOUBULI.speed,
        gate: GOUBULI.gate, weight: 0, unlock: GOUBULI.bands[0].from },
    enemy_runner: FAST_RUNNER,
    [SNAIL_TAUNT.kind]: { name: "泥壳田螺", brief: "首次嘲讽最多两座防塔", hp: 160, speed: 22, gate: 18, cost: 5, weight: 2, unlock: 4, boss: false, summon: false, disrupt: false },
    enemy_boar: { name: "撞头芋", brief: "蓄力后沿路冲锋一次", hp: 100, speed: 28, gate: 14, cost: 3, weight: 2, unlock: 6, boss: false, summon: false, disrupt: false },
    [CATTAIL_KIND]: { name: "迷絮蒲", brief: "飘絮降低附近防塔攻速", hp: 96, speed: 28, gate: 12, cost: 4, weight: 1, unlock: 7, boss: false, summon: false, disrupt: true },
    enemy_chief: { name: "南楼大叔", brief: "停步从书包扔出分路的纽扣兔", hp: 480, speed: 18, gate: 40, cost: 12, weight: 0, unlock: 12, boss: true, summon: true, disrupt: false },
    enemy_commander: { name: "滨湖大耍", brief: "飞吻魅惑场上英雄，使其原地停战", hp: 430, speed: 17, gate: 40, cost: 12, weight: 0, unlock: 12, boss: true, summon: false, disrupt: false },
    enemy_wolfking: { name: "泥根桩", brief: "拔根扬泥，暂时遮住大部分画面和准星", hp: 340, speed: 34, gate: 30, cost: 12, weight: 0, unlock: 12, boss: true, summon: false, disrupt: false },
    enemy_tuskking: { name: "突突老田", brief: "厚血重撞", hp: 720, speed: 14, gate: 50, cost: 12, weight: 0, unlock: 12, boss: true, summon: false, disrupt: false },
    enemy_shaman: { name: "歪门脸", brief: "扰乱攻速", hp: 480, speed: 18, gate: 35, cost: 12, weight: 0, unlock: 12, boss: true, summon: false, disrupt: true },
    [BUTTON_RABBIT_KIND]: { ...FAST_RUNNER, name: "纽扣兔", brief: "落地后沿不同路线跑向村门", cost: 0, weight: 0, unlock: 12 }
};
/** 南楼大叔新夜规则。3,400 血来自第 12 波五种种子的试算。频率用常速实秒，落点用道路单位，按确认的左右分带轮换。近门保留至少 40 单位反应距离。 */
export const NANLOU_BOSS = {
    kind: "enemy_chief", rule: "NANLOU_THROW_V1", debutHp: 3400, walkSpeed: 18, gate: 20,
    firstRelease: 1.8, roundSeconds: 5.5, windup: 1.05, stagger: .24, recovery: .55, flight: .54,
    land: .12, bounce: .13, ahead: 58, gateRoom: 40, maxRabbits: 6, rabbitHealthRatio: .85,
    fastestOrdinary: "enemy_runner", lanes: [[-.30, .30], [-.30, 0], [0, .30]]
} as const;
/** 第24波首领的新夜规则。沿用原生命和撞门成长，按首领慢走标准设置移速。
 * 蓄势和收招时长来自批准的美术帧，停战延长到2.5常速秒；频率和停战只影响使用此快照的新夜。 */
export const PRINCESS_BOSS = {
    kind: "enemy_commander", rule: "PRINCESS_CHARM_V1", debutWave: 24, walkSpeed: 18,
    firstRelease: 1.8, interval: 7, windup: .555, flight: .70, stagger: .09, hold: 2.5,
    poseSeconds: [.170, .165, .220, .110, .150, .230],
    randomDomain: 0x43484d31
} as const;
/** 第36波首领沿用原生命及撞门成长。常速12单位/秒作为重根步态定标。
 * 扬泥首轮与轮间节奏按本夜规则冻结；飞行和淡出用同一战斗步计时。 */
export const STUMP_BOSS = {
    kind: "enemy_wolfking", rule: "STUMP_MUD_V1", debutWave: 36, walkSpeed: 12,
    firstRelease: 2.4, interval: 8, flight: .35, fade: 3,
    poseSeconds: [.16, .27, .38, .12, .19, .25], releaseFrame: 3
} as const;
/** 第 60 波新增歪门脸规则。保留古木祭司位置的生命、预算与撞门伤害，新夜改用传送和慢速悬浮。
 * 首次点名、重复间隔、返家概率来自已确认的玩法。位置和距离使用地图单位，时长使用常速实秒。 */
export const FLOATFACE_BOSS = {
    kind: "enemy_shaman", art: "enemy_floatface", rule: "FLOATFACE_SHIFT_V1",
    brief: "点名传送一名英雄，可能将他送回村内", walkSpeed: 14,
    firstMark: 2.4, interval: 8, homeChance: 25, randomDomain: 0x46414345,
    poseSeconds: [.16, .46, .18, .10, .11, .14], releaseFrame: 3,
    vanishFrames: [.10, .125, .120, .075], arriveFrames: [.09, .11, .195, .175],
    // 村内沿中线退到石板路，再按正常步速穿门。路上取四个纵深、左右各一处和路心，避开脚点与图腾。
    homeDepth: 70, fieldDepth: [.28, .43, .59, .78], fieldLanes: [.21, .50, .79],
    shiftDistance: 76, actorClearance: 26
} as const;

/** 第 48 波突突老田沿用熔牙巨兽位置的血量、撞门和预算。秒数按常速实秒配置。
 * 油门的减伤、震门概率及暂扣额度按审核方案，百分比只影响本夜实际塔伤与有效城门耐久。 */
export const TRACTOR_BOSS = {
    kind: "enemy_tuskking", art: "enemy_tractor", rule: "TRACTOR_RUMBLE_V1",
    brief: "踩油门降低防塔伤害，有概率暂扣城门耐久",
    walkSpeed: 14, firstCast: 2.4, interval: 8, windup: .75, recovery: .32, duration: 4,
    towerReduction: 25, gateChance: 30, gateWithhold: 10, randomDomain: 0x54524143
} as const;

/** 美术随当前版本交付。首领行为仍由开战快照决定。 */
export function enemyArt(kind: EnemyKind) {
    if (kind === FLOATFACE_BOSS.kind) return FLOATFACE_BOSS.art;
    if (kind === TRACTOR_BOSS.kind) return TRACTOR_BOSS.art;
    return kind;
}

/** 敌情使用当前造型，技能说明和战斗快照一致。 */
export function enemyPreview(kind: EnemyKind, floatface: boolean, tractor = floatface, snailTaunt = true) {
    if (kind === FLOATFACE_BOSS.kind && floatface) return { ...ENEMIES[kind], art: FLOATFACE_BOSS.art, brief: FLOATFACE_BOSS.brief };
    if (kind === TRACTOR_BOSS.kind && tractor) return { ...ENEMIES[kind], art: TRACTOR_BOSS.art, brief: TRACTOR_BOSS.brief };
    if (kind === SNAIL_TAUNT.kind && !snailTaunt) return { ...ENEMIES[kind], art: kind, brief: "厚血贴地慢行" };
    return { ...ENEMIES[kind], art: enemyArt(kind) };
}
/** 新夜怪物的正常移速和单次撞门伤害。移速以地图单位/实际秒记录，按 1.0.230 首夜无词缀基础节奏减两成；撞门取各敌种开放波的既有伤害。用于全部新夜和首领召唤，旧夜仍按存档曲线。 */
export const FIXED_ENEMY_MOTION = {
    enemy_raider: { speed: 69.75, gate: 4 },
    enemy_runner: { speed: 135.63, gate: 3 },
    enemy_armored: { speed: 42.63, gate: 9 },
    enemy_boar: { speed: 54.25, gate: 7 },
    enemy_disruptor: { speed: 54.25, gate: 6 },
    enemy_chief: { speed: 34.88, gate: 37 },
    enemy_commander: { speed: 32.94, gate: 37 },
    enemy_wolfking: { speed: 65.88, gate: 28 },
    enemy_tuskking: { speed: 27.13, gate: 46 },
    enemy_shaman: { speed: 34.88, gate: 32 }
} as const satisfies Record<WaveEnemyKind, Pick<EnemyDefinition, "speed" | "gate">>;
/** 固定移速按上版的 120% 取值，单位是每实际秒的地图位移。所有入场怪和首领援军共用。 */
export const QUICK_ENEMY_SPEED = {
    enemy_raider: 83.7, enemy_runner: 162.756, enemy_armored: 51.156, enemy_boar: 65.1, enemy_disruptor: 65.1,
    enemy_chief: 41.856, enemy_commander: 39.528, enemy_wolfking: 79.056, enemy_tuskking: 32.556, enemy_shaman: 41.856
} as const satisfies Record<WaveEnemyKind, number>;
/** 用户指定的新夜移速为上版的 80%。只缩放入场速度，旧快照的速度表和单次撞门伤害共用原值。 */
export const REDUCED_ENEMY_MOVEMENT = { rule: "REDUCED_ENEMY_MOVEMENT_V1", speedScale: .8 } as const;
/** 撞头芋沿用原冲锋快照标记和波次编号。新夜走过六成路程后预警约0.7秒，短冲抵消大部分停步时间。
 * 秒数按常速实秒换算，倍率只作用于冲锋位移，冰弹等减速、基础移速与撞门伤害沿用本夜口径。 */
export const LIZARD_CHARGE = { rule: "LIZARD_CHARGE_V1", kind: "enemy_boar", startFraction: .6,
    windupSeconds: .7, dashSeconds: .55, dashSpeedScale: 2.4 } as const;
/** 泥壳田螺、撞头芋和迷絮蒲沿用重型小怪的逐波生命成长。此分类仅作用于初始血量。 */
export const HEAVY_ORDINARY: ReadonlySet<EnemyKind> = new Set<EnemyKind>(["enemy_armored", "enemy_boar", "enemy_disruptor"]);
/** 延续原每 12 波一场的首领节奏；调整只影响之后生成的波次。 */
export const BOSS_INTERVAL_NIGHTS = 12;
/** 前 5 场依次展示全部首领，之后循环底型，外观单独组合。 */
export const BOSS_ROTATION: readonly EnemyKind[] = ["enemy_chief", "enemy_commander", "enemy_wolfking", "enemy_tuskking", "enemy_shaman"];

/** 新开的卡牌守夜按连续波数成长。中性首出血量取自 1.0.243，同种怪在登场后套用分段倍率。
 * 后半段降低单波增幅以匹配升级成本。120 波后按幂次延续，增幅随波数递减。
 * 如需再调此曲线，给后续新夜使用新规则标记，以便已开守夜按原参数续接。
 */
export const ENDLESS_ENEMY_HEALTH = {
    rule: "STAGED_GROWTH_V1",
    bands: [[12, 1.08], [24, 1.07], [60, 1.06], [120, 1.03]],
    endlessPower: 1.5,
    debutHp: {
        enemy_raider: 136, enemy_runner: 48, enemy_armored: 243, enemy_boar: 171, enemy_disruptor: 171,
        enemy_chief: 1610, enemy_commander: 2157, enemy_wolfking: 2300, enemy_tuskking: 6357, enemy_shaman: 5409
    } satisfies Record<WaveEnemyKind, number>
} as const;

function endlessHealthMultiplier(wave: number) {
    let multiplier = 1, from = 1;
    for (const [to, growth] of ENDLESS_ENEMY_HEALTH.bands) {
        multiplier *= growth ** Math.max(0, Math.min(wave, to) - from);
        from = to;
    }
    return multiplier * Math.max(1, wave / from) ** ENDLESS_ENEMY_HEALTH.endlessPower;
}

export function endlessEnemyMaxHp(kind: WaveEnemyKind, wave: number, affixHealth: number, debutHp: number = ENDLESS_ENEMY_HEALTH.debutHp[kind]) {
    const debut = ENEMIES[kind].boss ? (BOSS_ROTATION.indexOf(kind) + 1) * BOSS_INTERVAL_NIGHTS : ENEMIES[kind].unlock;
    const growth = endlessHealthMultiplier(wave) / endlessHealthMultiplier(debut);
    return Math.round(debutHp * growth * affixHealth);
}
