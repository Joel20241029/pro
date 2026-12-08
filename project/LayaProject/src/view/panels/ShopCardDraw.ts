import { CARD_DRAW, type DrawCount } from "../../config/CardDrawConfig";
import { HERO_CARD_ROSTER } from "../../config/HeroCardConfig";
import { PATROL_MODE } from "../../config/PatrolConfig";
import { TACTICS } from "../../config/TacticConfig";
import { cardDrawQuote, cardDrawSerial, openingDrawPending } from "../../game/CardDraw";
import type { GameState } from "../../game/GameState";
import { heroCardId, heroDiscovered, heroInfoUnlocked } from "../../game/HeroCollection";
import { patrolSkillStars } from "../../game/PatrolSkills";
import { actionHintsBlocked } from "../ActionHints";
import { ScrollList } from "../ScrollList";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import { cardDrawArt, drawCardImage } from "./CardDrawCards";
import { SHOP_DRAW_TAB } from "./CardDrawNavigation";
import { unknownCardArt } from "./PanelCards";
import type { Panel, PanelContext } from "./PanelContext";

/** 通用商品在上方。按钮第二行显示实际支付，余额靠右，窄屏沿用商城滚动区。 */
const OFFER = { height: 220, gap: 12, inset: 17, buttonHeight: 96, priceY: 50, priceHeight: 33, balanceWidth: 228 } as const;
const CATALOG = { columns: 3, gap: 12, cellHeight: 148, headerHeight: 56 } as const;
const CARDS = [...HERO_CARD_ROSTER.map(card => card.actorId), PATROL_MODE.spin, PATROL_MODE.rapid, ...TACTICS.map(tactic => tactic.id)];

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
    const width = UI.contentWidth - UI.scrollGutter, catalogTop = OFFER.height + CATALOG.headerHeight;
    const step = CATALOG.cellHeight + CATALOG.gap;
    const contentHeight = catalogTop + Math.ceil(CARDS.length / CATALOG.columns) * step - CATALOG.gap;
    const offsets = p.shopScroll ??= [];
    const list = new ScrollList(UI.contentWidth, box.height - top - bottom, contentHeight,
        offsets[SHOP_DRAW_TAB], offset => offsets[SHOP_DRAW_TAB] = offset);
    box.addChild(list).pos(UI.inset, top);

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
    const offer = list.content.addChild(new Laya.Sprite()).size(width, OFFER.height);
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

    const known = CARDS.map(id => heroCardId(id) ? heroDiscovered(s, id)
        : id === PATROL_MODE.spin || id === PATROL_MODE.rapid ? patrolSkillStars(s, id) > 0 : s.tactics.learned.includes(id));
    ctx.ui.label(list.content, "卡册", 12, OFFER.height + 8, 115, 31, C.ink, true, 43);
    const summary = `已发现 ${known.filter(Boolean).length} / ${CARDS.length}`;
    ctx.ui.label(list.content, summary, 126, OFFER.height + 9, width - 138, 24, C.muted, false, 42).align = "right";
    const cellWidth = (width - CATALOG.gap * (CATALOG.columns - 1)) / CATALOG.columns;
    CARDS.forEach((id, index) => {
        const row = Math.floor(index / CATALOG.columns), column = index % CATALOG.columns;
        const cell = list.content.addChild(new Laya.Sprite()).size(cellWidth, CATALOG.cellHeight)
            .pos(column * (cellWidth + CATALOG.gap), catalogTop + row * step);
        cell.name = known[index] ? `CardCatalog:${id}` : `CardCatalog:unknown:${index}`;
        ctx.art.panel(cell, "panel_card", cell.width, cell.height);
        if (!known[index]) {
            unknownCardArt(ctx, cell, 38, 19, cell.width - 76, cell.height - 38);
            return;
        }
        const art = cardDrawArt(s, id);
        const details = heroCardId(id) && heroInfoUnlocked(s, id);
        drawCardImage(ctx, cell, art.portrait, (cellWidth - 71) / 2, 7, 71, 64, art.headOnly);
        const title = ctx.ui.label(cell, art.name, 7, 72, cellWidth - 14, 24, C.ink, true, 31);
        title.align = "center"; title.wordWrap = false; title.overflow = Laya.Text.SHRINK;
        ctx.ui.label(cell, details ? "英雄资料 ›" : art.category, 7, 107, cellWidth - 14, 22, C.muted, false, 35).align = "center";
        if (details && active) ctx.ui.bindClick(cell, () => {
            if (ctx.current === p && ctx.game.state === s && !actionHintsBlocked(ctx.game))
                ctx.open({ type: "heroCommittee", id, back: p }, true);
        });
    });
}
