import type { GameState } from "../../game/GameState";
import { actionHintsBlocked } from "../ActionHints";
import { C, UI } from "../UiTheme";
import { drawCardImage } from "./CardDrawCards";
import { amount } from "../ViewText";
import type { Panel, PanelContext } from "./PanelContext";

/** 纯色卡片中的插画衬底，尺寸用逻辑像素。留足描边，不改变图片或交互热区。 */
export function cardArt(ctx: PanelContext, parent: Laya.Sprite, image: string, x: number, y: number, width: number, height = width, tint = C.petal, headOnly = false) {
    const radius = Math.min(33, width * .24, height * .24);
    parent.graphics.drawRoundRect(x + 3, y + 3, width - 6, height - 6, radius, radius, radius, radius, tint, C.trim, 1.5);
    return drawCardImage(ctx, parent, image, x + 5, y + 5, width - 10, height - 10, headOnly);
}

/** 首次获得卡片前的统一问号，卡册、名册和技能管理共用。 */
export function unknownCardArt(ctx: PanelContext, parent: Laya.Sprite, x: number, y: number, width: number, height: number) {
    const radius = Math.min(24, width * .23);
    parent.graphics.drawRoundRect(x, y, width, height, radius, radius, radius, radius, C.blueArt, C.trim, 1.5);
    const size = Math.min(width, height) * .6;
    ctx.ui.image(parent, "icon_question", x + (width - size) / 2, y + (height - size) / 2, size);
}

/** 详情栏目和正文分区，沿用面板已有的标签控件。 */
export const DETAIL_TABS = { height: 48, gap: 10 } as const;
export function detailTabs(ctx: PanelContext, parent: Laya.Sprite, labels: readonly string[], active: number,
    x: number, y: number, width: number, choose: (index: number) => void) {
    const { height, gap } = DETAIL_TABS, tabWidth = (width - gap * (labels.length - 1)) / labels.length;
    labels.forEach((label, index) => {
        ctx.ui.tabButton(parent, label, x + index * (tabWidth + gap), y, tabWidth, height, active === index,
            () => { if (index !== active) choose(index); });
    });
}

export function drawSpendConfirm(ctx: PanelContext, s: GameState, p: Panel) {
    const spend = p.spend!, width = 586, coins = spend.coins ?? 0;
    const artY = 118, artSize = 150, wordsY = 278, materialY = spend.detail ? 357 : wordsY;
    const materialHeight = coins > 0 ? 112 : 0;
    const quantityY = materialY + materialHeight;
    const footer = quantityY + (spend.quantity ? 63 : 25);
    const box = ctx.modal(spend.title, "", false, { width, height: footer + UI.action.pairHeight + UI.action.bottom });
    cardArt(ctx, box, spend.image, (width - artSize) / 2, artY, artSize, artSize, C.petal, spend.avatarOnly);
    if (spend.detail) {
        const text = ctx.ui.label(box, spend.detail, 34, wordsY, width - 68, 28, C.ink, true, 67);
        text.align = "center"; text.valign = "middle";
    }
    if (coins > 0) {
        const tileWidth = 320;
        const tile = box.addChild(new Laya.Sprite()).pos((width - tileWidth) / 2, materialY).size(tileWidth, 106);
        ctx.art.panel(tile, "panel_card", tileWidth, 106);
        ctx.ui.image(tile, "icon_coin", (tileWidth - 43) / 2, 10, 43);
        const value = ctx.ui.label(tile, amount(coins, true), 18, 54, tileWidth - 36, 35, s.coins < coins ? C.red : C.ink, true, 38);
        value.align = "center"; value.wordWrap = false; value.overflow = Laya.Text.SHRINK;
    }
    if (spend.quantity)
        ctx.ui.label(box, spend.quantity, 34, quantityY + 3, width - 68, 26, C.muted, true, 44).align = "center";
    ctx.ui.button(box, "取消", 61, footer, 180, () => p.back ? ctx.open(p.back, true) : ctx.close(), C.muted, UI.action.pairHeight);
    const ready = s.phase === "DAY" && !actionHintsBlocked(ctx.game) && s.coins >= coins;
    const confirm = ctx.ui.button(box, spend.actionText, 263, footer, 262, spend.commit, C.gold, UI.action.pairHeight, ready);
    if (ready && spend.showBadge) ctx.ui.actionBadge(confirm, "SpendConfirmActionHint");
}
