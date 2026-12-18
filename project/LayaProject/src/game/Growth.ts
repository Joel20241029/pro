import { GROWTH, RESIDENTIAL, RULE } from "./GameConfig";
import { GameState } from "./GameState";

export type UpgradeKind = keyof typeof GROWTH.costs;
export interface UpgradeCost { coins: number; }
/** 规则、预览和存档校验共用成长计算。 */
export function levelPower(level: number) { const n = level - 1; return 1 + GROWTH.powerLinear * n + GROWTH.powerQuadratic * n * n; }
export function enemyPower(day: number) { return 1 + Math.max(0, day - GROWTH.enemyStartDay) / GROWTH.enemyLevelNights; }
export function gateCapacity(s: GameState) { return Math.ceil(RULE.gateMax * levelPower(s.gateLevel)) + (s.phase === "NIGHT" && s.endless?.boosts.capacity || 0); }
export function upgradeCost(kind: UpgradeKind, level: number): UpgradeCost {
    const [base, linear, quadratic] = GROWTH.costs[kind], n = level - 1;
    return { coins: base + linear * n + quadratic * n * n };
}
export function residentialCost(level: number): UpgradeCost {
    const n = level - 1;
    return { coins: RESIDENTIAL.coinsBase + RESIDENTIAL.coinsPerLevel * n };
}
export function repairCost(s: GameState) { return RULE.repairCost + GROWTH.repairCoinsPerLevel * (s.gateLevel - 1); }
/** 总价按补满所需的整次修复计算，末次封顶；用于面板报价和提交时重新结算。 */
export function gateRepairQuote(s: GameState) {
    const maximum = gateCapacity(s), perRepair = Math.ceil(maximum * GROWTH.repairFraction);
    const count = Math.ceil((maximum - s.gate) / perRepair);
    return { maximum, perRepair, count, fullCost: count * repairCost(s) };
}
export function upgradeUnavailableReason(s: GameState, cost: UpgradeCost): string | null {
    if (s.phase !== "DAY") return "请在备战时建设";
    if (!Number.isSafeInteger(cost.coins)) return "建设数值已达安全范围";
    if (s.coins < cost.coins) return `还缺 ${cost.coins - s.coins} 尔币`;
    return null;
}
export function residentialUpgradeReason(s: GameState) {
    if (!Number.isSafeInteger(residentialCost(s.houses + 1).coins)) return "建设数值已达安全范围";
    return upgradeUnavailableReason(s, residentialCost(s.houses));
}
