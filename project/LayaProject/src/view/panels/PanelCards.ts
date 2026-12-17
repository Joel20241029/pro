import type { GameState } from "../../game/GameState";
import { actionHintsBlocked } from "../ActionHints";
import { WORLD_ART } from "../config/WorldArtConfig";
import { C, UI } from "../UiTheme";
import { drawCardImage } from "./CardDrawCards";
import type { ConfirmMaterial, Panel, PanelContext, SpendDetails } from "./PanelContext";

/** 备战和失守共用村口取景、棕色边框与圆角裁切。场内单位各自绘制。 */
export function villageGateStage(ctx: PanelContext, parent: Laya.Sprite, x: number, y: number, height: number) {
    const width = UI.contentWidth, outside = parent.addChild(new Laya.Sprite()).size(width, height).pos(x, y);
    outside.graphics.drawRoundRect(0, 0, width, height, 23, 23, 23, 23, "#553624", "#795229", 2);
    const lawn = outside.addChild(new Laya.Sprite()).size(width - 8, height - 10).pos(4, 4);
    const mw = lawn.width, mh = lawn.height;
    const mask = new Laya.Sprite();
    mask.graphics.drawRoundRect(0, 0, mw, mh, 19, 19, 19, 19, "#ffffff");
    lawn.mask = mask;
    ctx.ui.image(lawn, WORLD_ART.terrain, 0, -589, 600, 1120, false);
    return { outside, lawn };
}

/** 波次横幅的星芒，按标题文字宽度让开中心。 */
export function waveTitleTrim(box: Laya.Sprite, offset: number) {
    const trim = box.addChild(new Laya.Sprite()).pos(box.width / 2, 57);
    trim.mouseEnabled = false;
    for (const sign of [-1, 1]) {
        trim.graphics.drawPoly(sign * offset, 0, [0, -10, 3, -3, 9, 0, 3, 3, 0, 10, -3, 3, -9, 0, -3, -3], "#ffe9a9");
        trim.graphics.drawPoly(sign * (offset + 14), 0, [0, -2, sign * 26, 0, 0, 2], "#ffe1a1");
    }
}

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

/** 单行按实际字形居中。描述另留多行区域，不与标题或按钮共用行高。 */
export function confirmLine(ctx: PanelContext, parent: Laya.Sprite, text: string, x: number, center: number,
    width: number, size: number, color = C.ink) {
    const label = residentCardText(ctx, parent, text, x, 0, width, 58, size, color, true);
    label.align = "center";
    label.y = center - ctx.ui.glyphInk(label).center;
    return label;
}

/** 复用塔身升级的双卡尺寸。购买页保留返回、关闭和传闻入口，额外宽度留给商品说明。 */
export function confirmLayout(ctx: PanelContext, s: GameState, title: string, cost: number | ConfirmMaterial,
    options: { notice?: string | null; note?: string; shop?: boolean; help?: string } = {}) {
    const { notice, note, shop, help } = options;
    const width = shop ? UI.panelWidth : 586, content = width - UI.inset * 2;
    const footer = 343 + (notice ? 40 : 0) + (note ? 40 : 0);
    const box = ctx.modal(title, "", !!shop, { width, height: footer + UI.action.pairHeight + UI.action.bottom }, help);
    const benefit = box.addChild(new Laya.Sprite()).pos(UI.inset, 117).size(content - 194 - 14, 198);
    const expense = box.addChild(new Laya.Sprite()).pos(width - UI.inset - 194, 117).size(194, 198);
    benefit.name = "ConfirmBenefit";
    expense.name = shop ? "ShopOfferPrice" : "ConfirmExpense";
    for (const card of [benefit, expense]) ctx.art.panel(card, "panel_card", card.width, card.height);
    if (note) confirmLine(ctx, box, note, UI.inset, 345, content, 25, C.muted);
    if (notice) ctx.ui.costReason(box, notice, UI.inset, footer - 54, content, 32, 23);
    if (typeof cost === "number") {
        const price = String(cost), shortage = cost > s.coins;
        // 五位起币图移到标题旁，金额独占一行，不缩写本次实际扣费。
        const wide = price.length >= 5, titleY = shortage ? 41 : 62, moneyY = shortage ? 98 : 125;
        confirmLine(ctx, expense, "消耗", wide ? 82 : 8, titleY, wide ? 70 : 178, wide ? 28 : 29, C.timber);
        const value = confirmLine(ctx, expense, price, 0, moneyY, wide ? 166 : 109, 46, shortage ? C.red : C.timber);
        value.width = Math.min(value.width, Math.ceil(value.textWidth) + 4);
        const coinSpace = wide ? 0 : 54, left = (expense.width - value.width - coinSpace) / 2;
        value.pos(left + coinSpace, moneyY - ctx.ui.glyphInk(value).center);
        const coin = wide ? ctx.ui.image(expense, "icon_coin", 42, titleY - 18, 36)
            : ctx.ui.image(expense, "icon_coin", left, moneyY - 23, 46);
        coin.name = "ConfirmCoin";
        if (shortage) confirmLine(ctx, expense, `还差 ${cost - s.coins}`, 8, 156, 178, 27, C.red);
    } else {
        confirmLine(ctx, expense, "消耗", 8, 36, 178, 28, C.timber);
        if (cost.avatarOnly) cardArt(ctx, expense, cost.image, 20, 62, 72, 72, C.petal, true);
        else ctx.ui.image(expense, cost.image, 20, 64, 68);
        confirmLine(ctx, expense, `×${cost.count}`, 94, 98, 83, 40, C.timber);
        confirmLine(ctx, expense, cost.name, 12, 159, 170, 25, C.muted);
    }
    return { box, benefit, footer };
}

/** 左卡上半区显示收益或星级变化，下半区为效果与限制。 */
export function confirmBenefit(ctx: PanelContext, card: Laya.Sprite,
    heading: SpendDetails["benefit"], detail?: string, icon?: string) {
    const center = card.width / 2, top = detail ? 48 : 99;
    if (typeof heading !== "string") {
        ctx.ui.starRank(card, heading[0], center - 126, top - 22, 106, 44, C.ink, 34);
        confirmLine(ctx, card, "→", center - 20, top, 40, 30, C.muted);
        ctx.ui.starRank(card, heading[1], center + 20, top - 22, 106, 44, C.green, 34);
    } else if (icon && !detail) {
        ctx.ui.image(card, icon, center - 44, 20, 88);
        confirmLine(ctx, card, heading, 16, 147, card.width - 32, 33, C.green);
    } else {
        if (icon) ctx.ui.image(card, icon, 22, 14, 68);
        const x = icon ? 96 : 16;
        confirmLine(ctx, card, heading, x, top, card.width - x - 16, 32, C.green);
    }
    if (detail) {
        card.graphics.drawLine(21, 94, card.width - 21, 94, "#e3c68d", 2);
        const text = ctx.ui.label(card, detail, 16, 100, card.width - 32, 26, C.ink, true, 84);
        // 明确分行的属性按整行缩放，避免百分号或单位独占一行。
        text.wordWrap = !detail.includes("\n");
        text.align = "center"; text.valign = "middle"; text.leading = 4; text.overflow = Laya.Text.SHRINK;
    }
}

export function drawSpendConfirm(ctx: PanelContext, s: GameState, p: Panel) {
    const spend = p.spend!, coins = spend.coins ?? 0;
    const { box, benefit, footer } = confirmLayout(ctx, s, spend.title, spend.material ?? spend.coins);
    confirmBenefit(ctx, benefit, spend.benefit, spend.detail, spend.icon);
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
