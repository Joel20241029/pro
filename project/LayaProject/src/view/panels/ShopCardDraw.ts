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
import { drawShopStall, shopBalance } from "./ShopStall";
import { rosterText, rosterTile, ROSTER_VIEW } from "./HeroRosterArt";
import { unknownCardArt } from "./PanelCards";
import type { Panel, PanelContext, ShopCatalogPage } from "./PanelContext";

/** 抽数与价格分两行，按钮和分类固定，卡册按名册的列距滚动。 */
const OFFER = { gap: 12, inset: 17, buttonHeight: 101, priceY: 49, priceHeight: 40 } as const;
const CATALOG = { columns: ROSTER_VIEW.columns, gap: 14, cellHeight: 166, headerHeight: 80, tabHeight: 54 } as const;
/** 卡册分组和抽卡结果使用相同的三种卡片分类。 */
const CATALOG_PAGES: ReadonlyArray<{ id: ShopCatalogPage; title: string; cards: readonly string[] }> = [
    { id: "heroes", title: "英雄", cards: HERO_CARD_ROSTER.map(card => card.actorId) },
    { id: "patrol", title: "淡紫儿技能", cards: [PATROL_MODE.spin] },
    { id: "tactics", title: "战技", cards: TACTICS.map(tactic => tactic.id) },
];

export function shopDrawReady(s: GameState) {
    const opening = openingDrawPending(s);
    return CARD_DRAW.sizes.some(size => cardDrawQuote(s, size, opening && size === CARD_DRAW.single).ready);
}

export function drawShopCardOffers(ctx: PanelContext, s: GameState, p: Panel, box: Laya.Sprite, top: number, bottom: number) {
    const width = UI.contentWidth;
    const purchase = (size: DrawCount, starter: boolean) => {
        const quote = cardDrawQuote(s, size, starter);
        if (ctx.current !== p || ctx.game.state !== s || actionHintsBlocked(ctx.game) || !quote.ready) return;
        const after = cardDrawSerial(s);
        ctx.confirmSpend({
            title: CARD_DRAW.labels[size],
            actionText: "确认抽卡",
            icon: "hero_egg_machine", benefit: starter ? "首抽奖励" : `随机抽取 ${size} 张卡`,
            detail: starter ? "获得英雄卡、战技\n和淡紫儿技能" : undefined,
            coins: quote.coins
        }, () => {
            const live = ctx.game.state!;
            const latest = cardDrawQuote(live, size, starter);
            if (!latest.ready || latest.coins !== quote.coins || cardDrawSerial(live) !== after) return;
            const result: Panel = { type: "heroDraw", back: p, heroDrawMotion: { after } };
            ctx.open(result);
            if (ctx.current === result) ctx.send({ type: "DRAW_CARDS", size, starter, previousSerial: after });
        });
    };
    const active = !actionHintsBlocked(ctx.game), opening = openingDrawPending(s);
    const stageEnd = drawShopStall(ctx, p, box, "draw", top, { icon: "hero_egg_machine", name: CARD_DRAW.name });
    const offer = box.addChild(new Laya.Sprite()).pos(UI.inset, stageEnd + 17).size(width, OFFER.buttonHeight);
    offer.name = "CardOffer";
    const actionWidth = (width - OFFER.gap * (CARD_DRAW.sizes.length - 1)) / CARD_DRAW.sizes.length;
    CARD_DRAW.sizes.forEach((size, i) => {
        const starter = opening && size === CARD_DRAW.single;
        const quote = cardDrawQuote(s, size, starter);
        const enabled = active && quote.ready;
        const button = ctx.ui.button(offer, CARD_DRAW.labels[size], i * (actionWidth + OFFER.gap), 0,
            actionWidth, () => purchase(size, starter), C.gold, OFFER.buttonHeight, enabled);
        button.name = `CardDrawBuy:${size}`;
        const face = button.getChildByName("buttonFace") as Laya.Sprite;
        const title = face.getChildByName("buttonText") as Laya.Text;
        title.height = OFFER.priceY - title.y;
        const priceColor = enabled ? C.ink : C.muted, innerWidth = actionWidth - 2 * OFFER.inset;
        ctx.ui.iconValue(face, "icon_coin", amount(quote.coins), OFFER.inset, OFFER.priceY, innerWidth, OFFER.priceHeight, priceColor, 26);
    });

    const catalog = p.shopCatalog ??= { page: "heroes", scroll: {} };
    const { page } = catalog;
    const { cards } = CATALOG_PAGES.find(entry => entry.id === page)!;
    const known = cards.map(id => heroCardId(id) ? heroDiscovered(s, id)
        : id === PATROL_MODE.spin ? patrolSkillStars(s, id) > 0 : s.tactics.learned.includes(id));
    const headerY = offer.y + offer.height, tabsY = headerY + CATALOG.headerHeight;
    const summary = `已发现 ${known.filter(Boolean).length} / ${cards.length}`;
    rosterText(ctx, box, "卡册", UI.inset, headerY + 40, 86, 33, C.ink, "left");
    rosterText(ctx, box, summary, 123, headerY + 40, 278, 25, C.muted, "left").name = "CardCatalogSummary";
    shopBalance(ctx, box, s.coins, headerY + 40);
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
    const columns = patrol ? 1 : CATALOG.columns;
    const listY = tabsY + CATALOG.tabHeight + 18, viewport = box.height - listY - bottom;
    const cellHeight = patrol ? Math.min(214, viewport) : CATALOG.cellHeight;
    const step = cellHeight + CATALOG.gap;
    const contentHeight = Math.ceil(cards.length / columns) * step - CATALOG.gap;
    const list = new ScrollList(width + UI.scrollGutter, viewport, contentHeight,
        catalog.scroll[page], offset => catalog.scroll[page] = offset);
    list.name = "CardCatalogList";
    box.addChild(list).pos(UI.inset, listY);
    const cellWidth = patrol ? width : ROSTER_VIEW.tileWidth;
    cards.forEach((id, index) => {
        const row = Math.floor(index / columns), column = index % columns;
        const cell = list.content.addChild(new Laya.Sprite()).size(cellWidth, cellHeight)
            .pos(column * (cellWidth + CATALOG.gap), row * step);
        cell.name = known[index] ? `CardCatalog:${id}` : `CardCatalog:unknown:${index}`;
        if (!known[index] || page !== "heroes") ctx.art.panel(cell, "panel_card", cell.width, cell.height);
        if (!known[index]) {
            const cover = patrol ? Math.min(145, cellHeight - 38) : cell.width - 76;
            unknownCardArt(ctx, cell, (cellWidth - cover) / 2, 19, cover, cellHeight - 38);
            return;
        }
        const art = cardDrawArt(s, id);
        const details = heroCardId(id) && heroInfoUnlocked(s, id);
        if (page === "heroes") {
            rosterTile(ctx, cell, false, false, HERO_CARD_ROSTER[index], details);
        } else {
            const size = patrol ? cellHeight - 62 : 111;
            drawCardImage(ctx, cell, art.portrait, (cellWidth - size) / 2, 10, size, size, art.headOnly);
        }
        rosterText(ctx, cell, details ? `${art.name} ›` : art.name, 5, cellHeight - (patrol ? 29 : 21),
            cellWidth - 10, patrol ? 29 : 23);
        if (details && active) ctx.ui.bindClick(cell, () => {
            if (ctx.current === p && ctx.game.state === s && !actionHintsBlocked(ctx.game))
                ctx.open({ type: "heroCommittee", id, back: p }, true);
        });
    });
}
