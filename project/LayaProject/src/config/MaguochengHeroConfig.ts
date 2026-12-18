import { MINGBO } from "./MingboHeroConfig";

/** 明波同档的单体近战。伤害字段为两拳合计，合成和升星沿用通用英雄规则。 */
export const MAGUOCHENG = {
    actorId: "Hero:maguocheng",
    name: "保安队长·马国成",
    portrait: "maguocheng_portrait",
    spritePrefix: "hero_maguocheng",
    attackName: "双拳连打",
    lore: "保安队长马国成守着文明里村的门。平时空手出两拳，遇到扎堆闯门的，就揪住打头的往地上一坐。",
    recruitment: MINGBO.recruitment,
    damage: MINGBO.damage,
    strike: {
        // V3 按新双拳动作收短距离（地图单位）。起手 40，接触和抓取另留 12 的移动余量，不缩小落地冲击。
        windupRange: 40, hitRange: 52,
        sweep: MINGBO.strike.sweep, interval: MINGBO.strike.interval,
        // 按已确认的动作秒数取样。接触由相同阶段表驱动，避免画面与伤害错拍。
        frames: [0, .16, .26, .38, .55],
        // 双拳只用四张整帧，中间的换手复用起手姿势，接触时点仍为 .16 与 .38。
        frameOrder: [0, 1, 0, 2, 3], contacts: [.16, .38], end: .74,
    },
    slam: {
        // 新场冻结规则；倍率以一整套双拳伤害为基准，距离用地图单位，时长用常速实秒。
        rule: "MAGUOCHENG_COMBAT_V3", followsTarget: true, chance: 15, cooldown: 5, radius: 126,
        primaryDamage: 2, splashDamage: 1, stun: 1.7, bossStun: .4,
        name: "腾空坐摔", speech: "田文镜，我x你马！",
        // 各阶段来自坐摔审片，落地时才结算。随机域独立于其余英雄和世界随机。
        grab: .19, pushOff: .25, rise: .31, fall: .655, land: 1, recover: 1.18, end: 1.46,
        randomDomain: 0x4d474353,
    },
} as const;

/** 已开战的 1.1.0090 快照按旧落点、时间、范围和眩晕重演。新开防守采用审定 GIF 的节拍和范围。 */
export const MAGUOCHENG_SLAM_RULES = {
    // V2 与 V3 都在抓取后跟随目标落地，只有 V1 停在原位。
    MAGUOCHENG_COMBAT_V2: { ...MAGUOCHENG.slam, rule: "MAGUOCHENG_COMBAT_V2" },
    MAGUOCHENG_COMBAT_V1: { ...MAGUOCHENG.slam, rule: "MAGUOCHENG_COMBAT_V1", followsTarget: false, radius: 90, stun: 1,
        rise: .34, fall: .65, land: .87, recover: 1.08, end: 1.38 },
    [MAGUOCHENG.slam.rule]: MAGUOCHENG.slam
} as const;
// V1/V2 的拳距沿用当时明波的 46/64。旧夜调度、复制体和真实扣血取同一组数值。
export const MAGUOCHENG_LEGACY_REACH = { windup: MINGBO.strike.windupRange, hit: MINGBO.strike.hitRange } as const;
export type MaguochengCombatRule = keyof typeof MAGUOCHENG_SLAM_RULES;
