import { TACTIC_SLOTS } from "../../config/TacticConfig";
import { GameState } from "../../game/GameState";
import { nextTacticSlotReady, slotUnavailableReason } from "../../game/Tactics";
import { actionHintsBlocked } from "../ActionHints";
import { C, UI } from "../UiTheme";
import { confirmBenefit, confirmLayout } from "./PanelCards";
import { reasonBesideCost } from "../ViewText";
import { drawTacticOverview } from "./TacticLoadoutPanels";
import { Panel, PanelContext } from "./PanelContext";

export function drawTacticPanel(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    if (p.type === "tactics") return drawTacticOverview(ctx, s, p, available);
    if (p.type === "tacticSlotUnlock") {
        const index = p.index!, cost = TACTIC_SLOTS[index - 1], reason = slotUnavailableReason(s, index);
        const recommended = !reason && nextTacticSlotReady(s);
        const { box, benefit, footer } = confirmLayout(ctx, s, `解锁第 ${index + 1} 槽`, cost.coins, {
            notice: reasonBesideCost(reason), note: !reason && !recommended ? "可稍后解锁，空槽不会自动获得战技" : undefined
        });
        confirmBenefit(ctx, benefit, "战技槽 +1", "守村可多带一个战技", "icon_build_plus");
        ctx.ui.button(box, "取消", 69, footer, 170, () => ctx.open(p.back!, true), C.muted, UI.action.pairHeight);
        const canUnlock = !actionHintsBlocked(ctx.game) && !reason;
        const confirm = ctx.ui.button(box, "确认解锁", 263, footer, 254, () => {
            if (ctx.current !== p) return;
            p.pendingSlotUnlock = index;
            ctx.send({ type: "TACTIC_UNLOCK_SLOT", slot: index });
        }, C.gold, UI.action.pairHeight, canUnlock);
        if (canUnlock && recommended) ctx.ui.actionBadge(confirm, "TacticSlotUnlockHint");
        return;
    }
}
