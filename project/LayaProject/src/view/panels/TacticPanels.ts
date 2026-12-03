import { KING_MERCY, KING_MERCY_TACTIC, TACTIC_SLOTS, tacticDefinition, tacticEffects } from "../../config/TacticConfig";
import { GameState } from "../../game/GameState";
import { mercyOffering, slotUnavailableReason } from "../../game/Tactics";
import { actionHintsBlocked } from "../ActionHints";
import { C, UI } from "../UiTheme";
import { TACTIC_UI as V } from "../config/TacticUiConfig";
import { drawTacticOverview } from "./TacticLoadoutPanels";
import { Panel, PanelContext } from "./PanelContext";

export function drawMercyConfirm(ctx: PanelContext, s: GameState) {
    const v = V.mercy, contentWidth = v.width - 2 * v.inset, cost = mercyOffering(s);
    const tactic = tacticDefinition(KING_MERCY_TACTIC), iconSize = 104, portraitSpace = iconSize + 15, footerY = v.footerY + portraitSpace;
    const height = footerY + UI.action.pairHeight + UI.action.bottom;
    const box = ctx.modal(tactic.name, "", false, { width: v.width, height });
    const portrait = new Laya.Sprite(); portrait.pos((v.width - iconSize) / 2, v.questionY); box.addChild(portrait);
    ctx.art.panel(portrait, "panel_portrait_frame", iconSize, iconSize);
    ctx.ui.image(portrait, tactic.icon, 7, 7, iconSize - 14);
    ctx.ui.label(box, "请木匠现在赶来修门？", v.inset, v.questionY + portraitSpace, contentWidth, 28, C.cream, true, 40).align = "center";
    ctx.ui.label(box, `支付余额的 ${tacticEffects(s.wave?.rhythm).mercy.offeringPercent}%。木匠清走眼前的怪，并修满城门。`, v.inset, v.effectY + portraitSpace, contentWidth, 26, C.cream, false, 48).align = "center";
    ctx.ui.iconValue(box, "icon_coin", `最低余额 ${KING_MERCY.minimumCoins}`, v.inset, v.effectY + portraitSpace + 48, contentWidth, v.effectH - 48, C.cream, 23);
    const materials = new Laya.Sprite(), cell = contentWidth, readoutY = (v.costH - v.readoutH) / 2;
    materials.pos(v.inset, v.costY + portraitSpace); box.addChild(materials);
    ctx.art.panel(materials, "panel_card", contentWidth, v.costH);
    ctx.ui.iconValue(materials, "icon_coin", cost.coins ? `−${cost.coins}` : "0", 0, readoutY, cell, v.readoutH,
        cost.reason ? C.red : C.ink, 29);
    if (cost.reason) ctx.ui.costReason(box, cost.reason, v.inset, v.reasonY + portraitSpace, contentWidth, 32, 24);
    ctx.ui.button(box, "暂缓", v.cancelX, footerY, v.cancelW, () => ctx.close(), C.muted, UI.action.pairHeight);
    ctx.ui.button(box, "确认修门", v.confirmX, footerY, v.confirmW,
        () => ctx.game.confirmMercy(), C.gold, UI.action.pairHeight, cost.reason === null);
}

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
        const benefit = "守夜可多带一个战技";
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
