/** 已开打的 V1 快照沿用原开箱、分光时长（常速秒），保留原战斗的首次受益时点。 */
export const AIRDROP_V1 = { rule: "VILLAGE_AIRDROP_1", open: .26, flight: .81 } as const;

/** 老六空投定稿。守住第六波后有出战英雄才开放。时长为战斗常速秒，间隔按飞入到下一次飞入计算。
 * 同波投放独立抽签，不消耗战斗或村庄随机数。影响重演的调整应另立规则号。
 */
export const AIRDROP = {
    rule: "VILLAGE_AIRDROP_2", seedDomain: 0x41495231, unlockWaves: 6,
    first: 8, gapMin: 15, gapMax: 22, carry: 1.4, fall: 3.8,
    // 首次教学等伞张开后减速。点击锁定本箱，开箱、分光后统一起效。
    guideDelay: .86, guideSpeed: .32,
    // 新战斗点击后 0.5 秒全队生效。光束与战斗共用开箱和飞行时间，不改变下落窗口或强化时长。
    open: .10, flight: .40,
    // 权重合计 100。三个属性分别是攻速、伤害、移速的增幅百分比，独立乘区，不缩短特殊技能冷却。
    supplies: [
        { name: "疯狂输出", weight: 30, speed: 30, damage: 0, movement: 0, seconds: 8, tip: "全员攻速 +30%", rare: false },
        { name: "力大无穷", weight: 30, speed: 0, damage: 35, movement: 0, seconds: 8, tip: "全员攻击 +35%", rare: false },
        { name: "脚底抹油", weight: 25, speed: 15, damage: 0, movement: 60, seconds: 8, tip: "全员移速 +60%  攻速 +15%", rare: false },
        { name: "全村狂暴", weight: 15, speed: 40, damage: 40, movement: 40, seconds: 10, tip: "全员攻速、攻击、移速 +40%", rare: true }
    ]
} as const;

export type AirdropRule = typeof AIRDROP.rule | typeof AIRDROP_V1.rule;
export function isAirdropRule(rule: unknown): rule is AirdropRule {
    return rule === AIRDROP.rule || rule === AIRDROP_V1.rule;
}
