import { BOSS_INTERVAL_NIGHTS } from "../config/EnemyConfig";
import { specialPercent } from "../config/SpecialNightConfig";
import { NIGHT_VICTORY_GRADES, RESIDENTIAL, WIN_REWARD } from "../config/RuleConfig";
import { GameState, NightReward } from "./GameState";
import { gateCapacity } from "./Growth";
/** 村务只读查询与预检；不修改状态、不消耗随机数。 */
export function capacity(s: GameState) { return RESIDENTIAL.initialCapacity + (s.houses - 1) * RESIDENTIAL.capacityPerLevel; }
/** 星级、首领与特殊守村只使用战斗收益，人口支出不参与倍率。 */
export function economy(s: GameState): NightReward {
    if (s.night) return s.night.reward;
    const base = WIN_REWARD.base + WIN_REWARD.perWave * s.completed;
    const boss = s.day % BOSS_INTERVAL_NIGHTS === 0 ? Math.floor(base * WIN_REWARD.bossBonus) : 0;
    return { base, boss, total: base + boss };
}

/** 仅供胜利结算。评分与显示共用向下取整的耐久百分比，实发奖励按整尔币向下取整。 */
export function nightVictoryReward(s: GameState, gate: number, collected?: number) {
    const gatePercent = Math.min(100, Math.floor(100 * gate / gateCapacity(s)));
    const [three, two, one] = NIGHT_VICTORY_GRADES;
    const grade = gatePercent >= three.minGatePercent ? three : gatePercent >= two.minGatePercent ? two : one;
    const ordinary = economy(s);
    const bonus = Math.floor(ordinary.total * (grade.multiplier - 1));
    // 特殊场只按基础值单列，村民和星级不参与增幅。
    const id = s.wave?.special?.id;
    if (id === "RICH" && collected === undefined) throw Error("缺少本场钱袋实收");
    const pay = ordinary.base;
    const special = !id ? 0 : id === "RICH" ? Math.min(pay, collected!) : Math.floor(pay * specialPercent(id) / 100);
    return { ...ordinary, gatePercent, stars: grade.stars, multiplier: grade.multiplier, ordinaryTotal: ordinary.total + special,
        ...(id ? { special, moneyBags: id === "RICH" } : {}), bonus, total: ordinary.total + bonus + special };
}
