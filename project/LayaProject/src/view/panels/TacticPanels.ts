import { TACTIC_SLOTS } from "../../config/TacticConfig";
import { GameState } from "../../game/GameState";
import { slotUnavailableReason } from "../../game/Tactics";
import { actionHintsBlocked } from "../ActionHints";
import { C, UI } from "../UiTheme";
import { TACTIC_UI as V } from "../config/TacticUiConfig";
import { drawTacticOverview } from "./TacticLoadoutPanels";
import { Panel, PanelContext } from "./PanelContext";

export function drawTacticPanel(ctx: PanelContext, s: GameState, p: Panel, available: number) {
    if (p.type === "tactics") return drawTacticOverview(ctx, s, p, available);
    if (p.type === "tacticSlotUnlock") {
        const index = p.index!, cost = TACTIC_SLOTS[index - 1], reason = slotUnavailableReason(s, index);
        const v = V.unlock, contentWidth = v.width - 2 * UI.inset, iconSize = 84, portraitSpace = iconSize + 14;
        const footerY = v.footerY + portraitSpace;
        const box = ctx.modal(`解锁第 ${index + 1} 槽`, "", false,
            { width: v.width, height: footerY + UI.action.pairHeight + UI.action.bottom });
        const portrait = new Laya.Sprite(); portrait.pos((v.width - iconSize) / 2, v.conditionY); box.addChild(portrait);
        ctx.art.panel(portrait, "panel_portrait_frame", iconSize, iconSize);
        ctx.ui.image(portrait, "icon_slot_lock", 12, 12, iconSize - 24);
        const benefit = "守村可多带一个战技";
        ctx.ui.label(box, benefit, UI.inset, v.conditionY + portraitSpace, contentWidth, 27, C.cream, true, 42).align = "center";
        ctx.ui.label(box, `守住 ${cost.unlockWaves} 波后可解锁`, UI.inset, v.conditionY + portraitSpace + 42, contentWidth, 24, C.cream, false, 36).align = "center";
        const materials = new Laya.Sprite();
        materials.pos(UI.inset, v.costY + portraitSpace); box.addChild(materials);
        ctx.art.panel(materials, "panel_card", contentWidth, 46);
        ctx.ui.coinCost(materials, s, cost, 90, 7, 310, 32);
        if (reason) ctx.ui.costReason(box, reason, UI.inset, v.reasonY + portraitSpace, contentWidth, 34, 24);
        ctx.ui.button(box, "取消", v.cancelX, footerY, v.cancelW, () => ctx.open(p.back!, true), C.muted, UI.action.pairHeight);
        const canUnlock = !actionHintsBlocked(ctx.game) && !reason;
        const confirm = ctx.ui.button(box, "确认解锁", v.confirmX, footerY, v.confirmW, () => {
            if (ctx.current !== p) return;
            p.pendingSlotUnlock = index;
            ctx.send({ type: "TACTIC_UNLOCK_SLOT", slot: index });
        }, C.gold, UI.action.pairHeight, canUnlock);
        if (canUnlock) ctx.ui.actionBadge(confirm, "TacticSlotUnlockHint");
        return;
    }
}
