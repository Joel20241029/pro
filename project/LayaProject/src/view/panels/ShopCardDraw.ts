import { CARD_DRAW, type DrawCount } from "../../config/CardDrawConfig";
import { HERO_CARD_ROSTER } from "../../config/HeroCardConfig";
import { PATROL_MODE } from "../../config/PatrolConfig";
import { TACTICS } from "../../config/TacticConfig";
import { cardDrawQuote, cardDrawSerial, openingDrawPending } from "../../game/CardDraw";
import type { GameState } from "../../game/GameState";
import { heroCardId, heroDiscovered, heroInfoUnlocked } from "../../game/HeroCollection";
import { patrolSkillStars } from "../../game/PatrolSkills";
import { actionHintsBlocked } from "../ActionHints";
import { replayButtonPress } from "../ButtonFeedback";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import { cardDrawArt, drawCardImage } from "./CardDrawCards";
import { unknownCardArt } from "./PanelCards";
import type { Panel, PanelContext, ShopCatalogPage } from "./PanelContext";

/** 通用商品在上方。按钮第二行显示实际支付，余额靠右，窄屏沿用商城滚动区。 */
const OFFER = { height: 220, gap: 12, inset: 17, buttonHeight: 96, priceY: 50, priceHeight: 33, balanceWidth: 228 } as const;
/** 只滚动卡片网格，页签与抽卡按钮在短屏上也保留在视口内。 */
const CATALOG = { columns: 3, gap: 12, cellHeight: 148, headerHeight: 42, tabHeight: 48 } as const;
/** 卡册分组和抽卡结果使用相同的三种卡片分类。 */
const CATALOG_PAGES: ReadonlyArray<{ id: ShopCatalogPage; title: string; cards: readonly string[] }> = [
    { id: "heroes", title: "英雄", cards: HERO_CARD_ROSTER.map(card => card.actorId) },
    { id: "patrol", title: "淡紫儿技能", cards: Object.values(PATROL_MODE) },
    { id: "tactics", title: "战技", cards: TACTICS.map(tactic => tactic.id) },
];

export function shopDrawReady(s: GameState) {
    const opening = openingDrawPending(s);
    return CARD_DRAW.sizes.some(size => cardDrawQuote(s, size, opening && size === CARD_DRAW.single).ready);
}

export function drawShopCardOffers(ctx: PanelContext, s: GameState, p: Panel, box: Laya.Sprite, top: number, bottom: number) {
    const balance = new Laya.Sprite().pos(UI.inset + UI.contentWidth - OFFER.balanceWidth, top);
    balance.name = "CardShopBalance";
    box.addChild(balance);
    ctx.ui.iconValue(balance, "icon_coin", `余额 ${amount(s.coins)}`, 0, 0, OFFER.balanceWidth, 41, C.ink, 27);
    top += 48;
    const width = UI.contentWidth - UI.scrollGutter;

    const purchase = (size: DrawCount, starter: boolean) => {
        const quote = cardDrawQuote(s, size, starter);
        if (ctx.current !== p || ctx.game.state !== s || actionHintsBlocked(ctx.game) || !quote.ready) return;
        const after = cardDrawSerial(s);
        ctx.confirmSpend({
            title: CARD_DRAW.labels[size],
            actionText: "确认抽卡",
            image: "hero_egg_machine",
            detail: starter ? "首抽获得英雄卡、淡紫儿技能和战技" : `本次抽取 ${size} 张卡`,
            coins: quote.coins,
            quantity: quote.tickets ? `使用 ${quote.tickets} 张彩蛋券` : undefined
        }, () => {
            const live = ctx.game.state!;
            const latest = cardDrawQuote(live, size, starter);
            if (!latest.ready || latest.tickets !== quote.tickets || latest.coins !== quote.coins || cardDrawSerial(live) !== after) return;
            const result: Panel = { type: "heroDraw", back: p, heroDrawMotion: { after } };
            ctx.open(result);
            if (ctx.current === result) ctx.send({ type: "DRAW_CARDS", size, starter, previousSerial: after });
        });
    };
    const active = !actionHintsBlocked(ctx.game), opening = openingDrawPending(s);
    const offer = box.addChild(new Laya.Sprite()).pos(UI.inset, top).size(width, OFFER.height);
    offer.name = "CardOffer";
    ctx.art.panel(offer, "panel_card", width, OFFER.height);
    ctx.ui.image(offer, "hero_egg_machine", OFFER.inset, 10, 85, 90);
    ctx.ui.label(offer, CARD_DRAW.name, 114, 12, 233, 35, C.ink, true, 49);
    const note = opening ? "首抽获得三类开局卡片" : s.heroCards?.tickets ? `已有彩蛋券可抵扣 ${amount(s.heroCards.tickets)} 抽` : "确认后立即开奖";
    ctx.ui.label(offer, note, 114, 59, width - 130, 25, C.muted, false, 38).overflow = Laya.Text.SHRINK;
    const actionWidth = (width - OFFER.inset * 2 - OFFER.gap * (CARD_DRAW.sizes.length - 1)) / CARD_DRAW.sizes.length;
    CARD_DRAW.sizes.forEach((size, i) => {
        const starter = opening && size === CARD_DRAW.single;
        const quote = cardDrawQuote(s, size, starter);
        const enabled = active && quote.ready;
        const button = ctx.ui.button(offer, CARD_DRAW.labels[size], OFFER.inset + i * (actionWidth + OFFER.gap), 108,
            actionWidth, () => purchase(size, starter), C.gold, OFFER.buttonHeight, enabled);
        button.name = `CardDrawBuy:${size}`;
        const face = button.getChildByName("buttonFace") as Laya.Sprite;
        const title = face.getChildByName("buttonText") as Laya.Text;
        title.height = OFFER.priceY - title.y;
        const priceColor = enabled ? C.ink : C.muted, innerWidth = actionWidth - 2 * OFFER.inset;
        if (quote.coins) {
            const price = quote.tickets ? `${quote.coins} + ${quote.tickets} 张券` : amount(quote.coins);
            ctx.ui.iconValue(face, "icon_coin", price, OFFER.inset, OFFER.priceY, innerWidth, OFFER.priceHeight, priceColor, 22);
        } else {
            const price = `${quote.tickets} 张券`;
            ctx.ui.label(face, price, OFFER.inset, OFFER.priceY, innerWidth, 22, priceColor, true, OFFER.priceHeight).align = "center";
        }
    });

    const catalog = p.shopCatalog ??= { page: "heroes", scroll: {} };
    const { page } = catalog;
    const { cards } = CATALOG_PAGES.find(entry => entry.id === page)!;
    const known = cards.map(id => heroCardId(id) ? heroDiscovered(s, id)
        : id === PATROL_MODE.spin || id === PATROL_MODE.rapid ? patrolSkillStars(s, id) > 0 : s.tactics.learned.includes(id));
    const headerY = top + OFFER.height + CATALOG.gap, tabsY = headerY + CATALOG.headerHeight;
    ctx.ui.label(box, "卡册", UI.inset + 12, headerY, 115, 31, C.ink, true, CATALOG.headerHeight);
    const summary = `已发现 ${known.filter(Boolean).length} / ${cards.length}`;
    const summaryLabel = ctx.ui.label(box, summary, UI.inset + 126, headerY, width - 138, 24, C.muted, false, CATALOG.headerHeight);
    summaryLabel.name = "CardCatalogSummary";
    summaryLabel.align = "right";
    const tabWidth = (width - CATALOG.gap * (CATALOG_PAGES.length - 1)) / CATALOG_PAGES.length;
    CATALOG_PAGES.forEach(({ id, title }, index) => {
        const selected = page === id;
        const button = ctx.ui.tabButton(box, title, UI.inset + index * (tabWidth + CATALOG.gap), tabsY, tabWidth, CATALOG.tabHeight, selected, () => {
            if (ctx.current !== p || catalog.page === id) return;
            catalog.page = id;
            catalog.tabFeedback = true;
            ctx.refresh();
        });
        button.name = `CardCatalogTab:${id}`;
        if (selected && catalog.tabFeedback) { replayButtonPress(button); delete catalog.tabFeedback; }
    });
    const patrol = page === "patrol";
    const columns = patrol ? 2 : CATALOG.columns;
    const listY = tabsY + CATALOG.tabHeight + CATALOG.gap, viewport = box.height - listY - bottom;
    const cellHeight = patrol ? Math.max(104, Math.min(214, viewport)) : CATALOG.cellHeight;
    const step = cellHeight + CATALOG.gap;
    const contentHeight = Math.ceil(cards.length / columns) * step - CATALOG.gap;
    const fullRow = patrol && contentHeight <= viewport;
    // ScrollList always reserves a gutter. Keep the two cards aligned with the tabs when no scrollbar is needed.
    const list = new ScrollList(UI.contentWidth + (fullRow ? UI.scrollGutter : 0), viewport, contentHeight,
        catalog.scroll[page], offset => catalog.scroll[page] = offset);
    list.name = "CardCatalogList";
    box.addChild(list).pos(UI.inset, listY);
    const rowWidth = fullRow ? UI.contentWidth : width;
    const cellWidth = (rowWidth - CATALOG.gap * (columns - 1)) / columns;
    cards.forEach((id, index) => {
        const row = Math.floor(index / columns), column = index % columns;
        const cell = list.content.addChild(new Laya.Sprite()).size(cellWidth, cellHeight)
            .pos(column * (cellWidth + CATALOG.gap), row * step);
        cell.name = known[index] ? `CardCatalog:${id}` : `CardCatalog:unknown:${index}`;
        ctx.art.panel(cell, "panel_card", cell.width, cell.height);
        if (!known[index]) {
            const cover = patrol ? Math.min(145, cellHeight - 38) : cell.width - 76;
            unknownCardArt(ctx, cell, (cellWidth - cover) / 2, 19, cover, cellHeight - 38);
            return;
        }
        const art = cardDrawArt(s, id);
        const details = heroCardId(id) && heroInfoUnlocked(s, id);
        const artWidth = patrol ? 158 : 71, artHeight = patrol ? cellHeight - 62 : 64;
        drawCardImage(ctx, cell, art.portrait, (cellWidth - artWidth) / 2, patrol ? 12 : 7, artWidth, artHeight, art.headOnly);
        const title = ctx.ui.label(cell, art.name, 7, patrol ? cellHeight - 43 : details ? 72 : 83,
            cellWidth - 14, patrol ? 29 : 24, C.ink, true, 31);
        title.align = "center"; title.wordWrap = false; title.overflow = Laya.Text.SHRINK;
        if (details) ctx.ui.label(cell, "英雄资料 ›", 7, 107, cellWidth - 14, 22, C.muted, false, 35).align = "center";
        if (details && active) ctx.ui.bindClick(cell, () => {
            if (ctx.current === p && ctx.game.state === s && !actionHintsBlocked(ctx.game))
                ctx.open({ type: "heroCommittee", id, back: p }, true);
        });
    });
}
