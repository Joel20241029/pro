import { TACTIC_SLOTS } from "../../config/TacticConfig";
import { GameState } from "../../game/GameState";
import { nextTacticSlotReady, slotUnavailableReason } from "../../game/Tactics";
import { actionHintsBlocked } from "../ActionHints";
import { C, UI } from "../UiTheme";
import { TACTIC_UI as V } from "../config/TacticUiConfig";
import { drawTacticOverview } from "./TacticLoadoutPanels";
import { Panel, PanelContext } from "./PanelContext";

export function drawTacticPanel(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    if (p.type === "tactics") return drawTacticOverview(ctx, s, p, available);
    if (p.type === "tacticSlotUnlock") {
        const index = p.index!, cost = TACTIC_SLOTS[index - 1], reason = slotUnavailableReason(s, index);
        const recommended = !reason && nextTacticSlotReady(s);
        const v = V.unlock, contentWidth = v.width - 2 * UI.inset, footerY = v.footerY;
        const box = ctx.modal(`解锁第 ${index + 1} 槽`, "", false,
            { width: v.width, height: footerY + UI.action.pairHeight + UI.action.bottom });
        ctx.ui.label(box, !reason && !recommended ? "可稍后解锁，空槽不会自动获得战技" : "守村可多带一个战技", UI.inset, v.conditionY, contentWidth, 27, C.cream, true, 42).align = "center";
        ctx.ui.iconValue(box, "icon_coin", String(cost.coins), UI.inset, v.costY - 10, contentWidth, 42,
            s.coins < cost.coins ? C.red : C.timber, 27);
        if (reason) ctx.ui.costReason(box, reason, UI.inset, v.reasonY - 6, contentWidth, 34, 24);
        ctx.ui.button(box, "取消", v.cancelX, footerY, v.cancelW, () => ctx.open(p.back!, true), C.muted, UI.action.pairHeight);
        const canUnlock = !actionHintsBlocked(ctx.game) && !reason;
        const confirm = ctx.ui.button(box, "确认解锁", v.confirmX, footerY, v.confirmW, () => {
            if (ctx.current !== p) return;
            p.pendingSlotUnlock = index;
            ctx.send({ type: "TACTIC_UNLOCK_SLOT", slot: index });
        }, C.gold, UI.action.pairHeight, canUnlock);
        if (canUnlock && recommended) ctx.ui.actionBadge(confirm, "TacticSlotUnlockHint");
        return;
    }
}
