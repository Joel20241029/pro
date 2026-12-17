import { TACTIC_SLOTS, type TacticDefinition, tacticDefinition } from "../config/TacticConfig";
import { GameState } from "./GameState";
import { requireRule, spend } from "./VillageStateOps";

export function equippedTactics(s: GameState) { return [s.tactics.equipped, ...(s.tactics.extraSlots ?? [])]; }
/** 特批只给不同且实际装配的战技。已解锁但还空着的槽位不能计入。 */
export function hasPermitPair(s: GameState) {
    return new Set(equippedTactics(s).filter(id => id !== null)).size >= 2;
}

/** 主战技和特批战技按效果分别读写剩余步。主槽到期时由战斗将仍生效的副槽移到主槽。 */
export type ExtraCast = { tactic: TacticDefinition; bellTicks: number };
export function tacticClock(battle: { tactic?: TacticDefinition; bellTicks: number; extraCast?: ExtraCast }, effect: TacticDefinition["effect"]) {
    if (battle.tactic?.effect === effect) return battle;
    if (battle.extraCast?.tactic.effect === effect) return battle.extraCast;
}

/** 读实时余额，确认面板与提交共用同一修门报价。 */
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
/** 只推荐能马上用上的扩槽，已有空位先装配。玩家主动购买仍按 slotUnavailableReason 校验。 */
export function nextTacticSlotReady(s: GameState) {
    const equipped = equippedTactics(s);
    return !equipped.includes(null) && slotUnavailableReason(s, equipped.length) === null &&
        s.tactics.learned.some(id => !equipped.includes(id));
}
