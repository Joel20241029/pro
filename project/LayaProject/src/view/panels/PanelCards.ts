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
    // 只给实际出现的项目占位。小头像用于识别尚未揭晓名字的英雄。
    const top = 112, portrait = 68, gap = 8, detailHeight = 80, coinHeight = 44, quantityHeight = 38;
    const portraitSpace = spend.image ? portrait + gap : 0, detailSpace = spend.detail ? detailHeight + gap : 0;
    const starHeight = 36, starWidth = 106, starSpace = spend.starChange ? starHeight + gap : 0;
    const detailY = top + portraitSpace + starSpace;
    const coinY = detailY + detailSpace;
    const quantityY = coinY + (coins > 0 ? coinHeight + gap : 0);
    const footer = quantityY + (spend.quantity ? quantityHeight : 0) + 22;
    const box = ctx.modal(spend.title, "", false, { width, height: footer + UI.action.pairHeight + UI.action.bottom });
    if (spend.image) cardArt(ctx, box, spend.image, (width - portrait) / 2, top, portrait, portrait, C.petal, spend.avatarOnly);
    if (spend.starChange) {
        const y = top + portraitSpace, center = width / 2;
        ctx.ui.starRank(box, spend.starChange[0], center - 20 - starWidth, y, starWidth, starHeight, C.ink, 26);
        ctx.ui.label(box, "→", center - 20, y, 40, 26, C.muted, true, starHeight).align = "center";
        ctx.ui.starRank(box, spend.starChange[1], center + 20, y, starWidth, starHeight, C.green, 26);
    }
    if (spend.detail) {
        const text = ctx.ui.label(box, spend.detail, UI.inset, detailY, width - 2 * UI.inset, 28, C.ink, true, detailHeight);
        text.align = "center"; text.valign = "middle";
    }
    if (coins > 0) ctx.ui.iconValue(box, "icon_coin", amount(coins, true), UI.inset, coinY, width - 2 * UI.inset, coinHeight,
        s.coins < coins ? C.red : C.ink, 31);
    if (spend.quantity) ctx.ui.label(box, spend.quantity, UI.inset, quantityY, width - 2 * UI.inset, 26, C.muted, true, quantityHeight).align = "center";
    ctx.ui.button(box, "取消", 61, footer, 180, () => p.back ? ctx.open(p.back, true) : ctx.close(), C.muted, UI.action.pairHeight);
    const ready = s.phase === "DAY" && !actionHintsBlocked(ctx.game) && s.coins >= coins;
    const confirm = ctx.ui.button(box, spend.actionText, 263, footer, 262, spend.commit, C.gold, UI.action.pairHeight, ready);
    if (ready && spend.showBadge) ctx.ui.actionBadge(confirm, "SpendConfirmActionHint");
}

export function residentCardText(ctx: PanelContext, node: Laya.Sprite, value: string, x: number, y: number,
    width: number, height: number, size: number, color = C.ink, bold = false) {
    const label = ctx.ui.label(node, value, x, y, width, size, color, bold, height);
    label.wordWrap = false;
    label.overflow = Laya.Text.SHRINK;
    label.valign = "middle";
    return label;
}
