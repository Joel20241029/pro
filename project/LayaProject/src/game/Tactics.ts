import { KING_MERCY, TACTIC_SLOTS, tacticDefinition, tacticEffects } from "../config/TacticConfig";
import { GameState } from "./GameState";
import { requireRule, spend } from "./VillageStateOps";

export function equippedTactics(s: GameState) { return [s.tactics.equipped, ...(s.tactics.extraSlots ?? [])]; }
/** 读实时余额，确认面板与提交共用同一修门报价。 */
export function mercyOffering(s: Pick<GameState, "coins" | "wave">) {
    const spec = tacticEffects(s.wave?.rhythm).mercy;
    const coins = Math.max(spec.minimumCoins, Math.ceil(s.coins * spec.offeringPercent / 100));
    return { coins, reason: s.coins < coins ? `修门至少需要 ${KING_MERCY.minimumCoins} 尔币` : null };
}
/** 取得卡片才揭晓战技，列表与说明书共用。 */
export function tacticRevealed(s: GameState, id: string): boolean {
    return s.tactics.learned.includes(id);
}
/** 列表、详情、红点及提交共用的纯预检；不改状态、不抽随机数、不发起资源加载。 */
export function tacticUnavailableReason(s: GameState, id: string, slot?: number): string | null {
    tacticDefinition(id);
    if (s.phase !== "DAY") return "天亮后可更换";
    if (slot !== undefined && (!Number.isInteger(slot) || slot < 0 || slot >= equippedTactics(s).length)) return "请先解锁此槽位";
    if (!s.tactics.learned.includes(id)) return "请先抽到此战技";
    return equippedTactics(s).includes(id) ? "已携带" : null;
}
function materialsUnavailable(s: GameState, cost: { coins: number }) {
    return s.coins < cost.coins ? `还缺 ${cost.coins - s.coins} 尔币` : null;
}
export function applyTactic(s: GameState, id: string, slot = 0) {
    const reason = tacticUnavailableReason(s, id, slot);
    requireRule(reason === null, reason!);
    if (slot === 0) s.tactics.equipped = id;
    else s.tactics.extraSlots![slot - 1] = id;
}
export function slotUnavailableReason(s: GameState, slot: number): string | null {
    if (s.phase !== "DAY") return "天亮后可解锁战技槽";
    const cost = TACTIC_SLOTS[slot - 1];
    if (!cost || slot !== equippedTactics(s).length) return "请按顺序解锁战技槽";
    if (s.completed < cost.unlockWaves) return `还需守住 ${cost.unlockWaves - s.completed} 波`;
    return materialsUnavailable(s, cost);
}
export function unlockTacticSlot(s: GameState, slot: number) {
    const reason = slotUnavailableReason(s, slot);
    requireRule(reason === null, reason!);
    const cost = TACTIC_SLOTS[slot - 1];
    spend(s, cost.coins);
    (s.tactics.extraSlots ??= []).push(null);
}
/** 世界入口和槽位卡共用解锁资格，只有下一槽满足波数和费用才提醒。 */
export function nextTacticSlotReady(s: GameState) {
    return slotUnavailableReason(s, equippedTactics(s).length) === null;
}
