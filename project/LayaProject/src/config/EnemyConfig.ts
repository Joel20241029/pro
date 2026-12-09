export type EnemyKind = "enemy_raider" | "enemy_runner" | "enemy_armored" | "enemy_boar" | "enemy_disruptor" | "enemy_chief" | "enemy_commander" | "enemy_wolfking" | "enemy_tuskking" | "enemy_shaman";
export interface EnemyDefinition {
    name: string; brief: string; hp: number; speed: number; gate: number; cost: number; weight: number; unlock: number;
    boss: boolean; summon: boolean; disrupt: boolean;
}
/** doc/tech/28 已确认5小怪+5首领。旧单位数值保持；野猪为3预算厚血撞门单位。
 * 首领统一12预算，每12夜轮换：以原匪首及4次召唤的综合压力为参照，分别突出速度、撞门和集火。
 * brief 是战前列表的定位提示，与实际能力一致，颜色和饰物不赋予额外属性。
 * summon/disrupt 复用原有能力，无新战斗机制。改动数值须跑300夜模拟并升级配置版本。
 */
export const ENEMIES: Record<EnemyKind, EnemyDefinition> = {
    enemy_raider: { name: "田埂史莱姆", brief: "基础来敌", hp: 36, speed: 36, gate: 8, cost: 1, weight: 6, unlock: 1, boss: false, summon: false, disrupt: false },
    enemy_runner: { name: "跃露蛙", brief: "短跳快速突进", hp: 24, speed: 70, gate: 6, cost: 2, weight: 3, unlock: 2, boss: false, summon: false, disrupt: false },
    enemy_armored: { name: "泥壳田螺", brief: "厚血贴地慢行", hp: 160, speed: 22, gate: 18, cost: 5, weight: 2, unlock: 4, boss: false, summon: false, disrupt: false },
    enemy_boar: { name: "撞头芋", brief: "蓄力后沿路冲锋一次", hp: 100, speed: 28, gate: 14, cost: 3, weight: 2, unlock: 6, boss: false, summon: false, disrupt: false },
    enemy_disruptor: { name: "苔角巫医", brief: "扰乱攻速", hp: 96, speed: 28, gate: 12, cost: 4, weight: 1, unlock: 7, boss: false, summon: false, disrupt: true },
    enemy_chief: { name: "裂岩食人魔", brief: "召唤援兵", hp: 480, speed: 18, gate: 40, cost: 12, weight: 0, unlock: 12, boss: true, summon: true, disrupt: false },
    enemy_commander: { name: "黑铁督军", brief: "缓步压阵", hp: 430, speed: 17, gate: 40, cost: 12, weight: 0, unlock: 12, boss: true, summon: false, disrupt: false },
    enemy_wolfking: { name: "霜脊狼王", brief: "迅疾突袭", hp: 340, speed: 34, gate: 30, cost: 12, weight: 0, unlock: 12, boss: true, summon: false, disrupt: false },
    enemy_tuskking: { name: "熔牙巨兽", brief: "厚血重撞", hp: 720, speed: 14, gate: 50, cost: 12, weight: 0, unlock: 12, boss: true, summon: false, disrupt: false },
    enemy_shaman: { name: "古木祭司", brief: "扰乱攻速", hp: 480, speed: 18, gate: 35, cost: 12, weight: 0, unlock: 12, boss: true, summon: false, disrupt: true }
};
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
} as const satisfies Record<EnemyKind, Pick<EnemyDefinition, "speed" | "gate">>;
/** 固定移速按上版的 120% 取值，单位是每实际秒的地图位移。所有入场怪和首领援军共用。 */
export const QUICK_ENEMY_SPEED = {
    enemy_raider: 83.7, enemy_runner: 162.756, enemy_armored: 51.156, enemy_boar: 65.1, enemy_disruptor: 65.1,
    enemy_chief: 41.856, enemy_commander: 39.528, enemy_wolfking: 79.056, enemy_tuskking: 32.556, enemy_shaman: 41.856
} as const satisfies Record<EnemyKind, number>;
/** 用户指定的新夜移速为上版的 80%。只缩放入场速度，旧快照的速度表和单次撞门伤害共用原值。 */
export const REDUCED_ENEMY_MOVEMENT = { rule: "REDUCED_ENEMY_MOVEMENT_V1", speedScale: .8 } as const;
/** 撞头芋沿用原冲锋快照标记和波次编号。新夜走过六成路程后预警约0.7秒，短冲抵消大部分停步时间。
 * 秒数按常速实秒换算，倍率只作用于冲锋位移，冰弹等减速、基础移速与撞门伤害沿用本夜口径。 */
export const LIZARD_CHARGE = { rule: "LIZARD_CHARGE_V1", kind: "enemy_boar", startFraction: .6,
    windupSeconds: .7, dashSeconds: .55, dashSpeedScale: 2.4 } as const;
/** 铁鬃、野猪和巫医沿用重型小怪的逐波生命成长。此分类仅作用于初始血量。 */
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
    } satisfies Record<EnemyKind, number>
} as const;

function endlessHealthMultiplier(wave: number) {
    let multiplier = 1, from = 1;
    for (const [to, growth] of ENDLESS_ENEMY_HEALTH.bands) {
        multiplier *= growth ** Math.max(0, Math.min(wave, to) - from);
        from = to;
    }
    return multiplier * Math.max(1, wave / from) ** ENDLESS_ENEMY_HEALTH.endlessPower;
}

export function endlessEnemyMaxHp(kind: EnemyKind, wave: number, affixHealth: number) {
    const debut = ENEMIES[kind].boss ? (BOSS_ROTATION.indexOf(kind) + 1) * BOSS_INTERVAL_NIGHTS : ENEMIES[kind].unlock;
    const growth = endlessHealthMultiplier(wave) / endlessHealthMultiplier(debut);
    return Math.round(ENDLESS_ENEMY_HEALTH.debutHp[kind] * growth * affixHealth);
}
