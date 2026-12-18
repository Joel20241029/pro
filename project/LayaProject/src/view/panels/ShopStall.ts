import { heroFullPortrait } from "../../config/HeroCardConfig";
import { MINGBO } from "../../config/MingboHeroConfig";
import { C, UI } from "../UiTheme";
import { amount } from "../ViewText";
import { SHOP_PAGES } from "./CardDrawNavigation";
import { lineupPlate, rosterText } from "./HeroRosterArt";
import type { Panel, PanelContext } from "./PanelContext";

/** 以商城审阅稿的 600 宽柜台为基准，颜色按商品分类绑定，换页不影响商品配置。 */
const AWNINGS = {
    items: ["#e65e43", "#af3828"], battle: ["#ea9030", "#ae5522"],
    ammo: ["#4a9d73", "#2e6849"], draw: ["#5988ae", "#3e5387"]
} as const;

function rounded(layer: Laya.Sprite, x: number, y: number, w: number, h: number, radius: number,
    fill: string | null, line?: string, stroke = 0) {
    layer.graphics.drawRoundRect(x, y, w, h, radius, radius, radius, radius, fill, line, stroke);
}

export function shopBalance(ctx: PanelContext, box: Laya.Sprite, coins: number, center: number) {
    const balance = box.addChild(new Laya.Sprite()).size(210, 48).pos(424, center - 24);
    balance.name = "CardShopBalance";
    rosterText(ctx, balance, "余额", 0, 24, 60, 26, C.timber);
    ctx.ui.iconValue(balance, "icon_coin", amount(coins), 68, 0, 142, 48, C.timber, 30, "left");
}

/** 主景只使用村庄分包已有图。动画跟随面板刷新和切页，关闭后不保留全局计时器。 */
export function drawShopStall(ctx: PanelContext, panel: Panel, box: Laya.Sprite, page: typeof SHOP_PAGES[number],
    top: number, item: { icon: string; name: string }) {
    const { ui } = ctx;
    const battle = page === "battle", draw = page === "draw";
    const h = battle ? 314 : draw ? 277 : 260;
    const frame = box.addChild(new Laya.Sprite()).pos(UI.inset, top).size(UI.contentWidth, h + 10);
    frame.name = "ShopStall";
    frame.mouseEnabled = false;
    rounded(frame, 0, 0, 600, h + 10, 22, "#754322", "#8a5d33", 2);
    const yard = frame.addChild(new Laya.Sprite()).pos(4, 4).size(592, h);
    const mask = new Laya.Sprite();
    rounded(mask, 0, 0, 592, h, 18, "#fff");
    yard.mask = mask;
    ui.image(yard, "resident_panel_lawn", 0, 0, 592, h, false);
    ui.image(yard, "yard_peach", -31, -24, 130, 259);
    ui.image(yard, "yard_peach", 626, -14, 138, 276).scaleX = -1;
    for (const x of [-20, 121, 336, 478]) ui.image(yard, "building_palisade_stone", x, 90, 156, 56);
    ui.image(yard, "yard_sunflowers", -6, h - 146, 110, 107);
    ui.image(yard, "yard_gold_blooms", 461, h - 134, 145, 79);
    ui.image(yard, "yard_daisies", 461, h - 160, 111, 76);

    const canopy = yard.addChild(new Laya.Sprite());
    for (const x of [18, 548]) {
        rounded(canopy, x, 8, 25, h - 22, 4, "#ad5b27", "#683c20", 4);
        rounded(canopy, x + 4, 8, 7, h - 22, 3, "#ea9441");
        rounded(canopy, x - 4, 61, 33, 11, 3, "#efb351", "#7c471f", 2);
        canopy.graphics.drawCircle(x + 12, 73, 6, "#a96228", "#6f3620", 2);
    }
    const [cloth, edge] = AWNINGS[page];
    for (let i = 0; i < 11; i++) {
        const x = i * 54 - 1, stripe = i % 2 === 0;
        rounded(canopy, x, -38, 54, 92, 24, stripe ? edge : "#dba462", "#6b341c", 3);
        rounded(canopy, x + 1, -38, 52, 84, 23, stripe ? cloth : "#fff1bd");
        rounded(canopy, x + 5, 2, 44, 7, 3, stripe ? "#ffefd44d" : "#ffffff9f");
        rounded(canopy, x + 8, 22, 5, 10, 2, stripe ? "#fff6da66" : "#fffdec");
        canopy.graphics.drawCircle(x + 17, 36, 3, stripe ? "#fff6da55" : "#fffdec");
    }

    let merchant: Laya.Sprite | undefined;
    const cards: Laya.Sprite[] = [];
    const merchantY = h - (battle ? 235 : 201);
    if (draw) {
        for (const side of [-1, 1]) {
            const card = yard.addChild(new Laya.Sprite()).pos(296 + side * 149, 143);
            card.rotation = side * 11;
            rounded(card, -53, -65, 106, 131, 13, "#ffd273", "#794430", 4);
            rounded(card, -47, -60, 94, 119, 11, side === 1 ? "#6587ad" : "#81a954", "#fff3ae", 3);
            rounded(card, -40, -53, 80, 105, 8, null, "#fff1b5", 2);
            ui.image(card, "icon_question", -31, -34, 62);
            cards.push(card);
        }
    } else {
        merchant = ui.image(yard, heroFullPortrait(MINGBO), 53, merchantY, 171, battle ? 221 : 181);
        if (battle) ui.image(yard, "chicken_streak_chest_open", 427, h - 175, 118, 127);
        else if (page === "ammo") ui.image(yard, "cannon_portrait", 426, h - 184, 122, 148);
        else ui.image(yard, "resident_panel_pile", 428, h - 165, 127, 120);
    }

    const table = yard.addChild(new Laya.Sprite()).pos(0, h - 78);
    rounded(table, -8, 0, 610, 80, 8, "#b7682d", "#693216", 4);
    for (let i = 0; i < 7; i++) {
        rounded(table, -3 + i * 86, 26, 84, 54, 4, i % 2 ? "#c37b38" : "#ce8644", "#8f4729", 3);
        table.graphics.drawCircle(i * 86 + 12, 44, 4, "#8e4622");
    }
    rounded(table, -10, 0, 612, 30, 8, "#f0a44c", "#783519", 4);
    rounded(table, -5, 3, 603, 8, 4, "#ffd279");
    rounded(table, -5, 20, 603, 7, 3, "#c47836");
    for (const x of [46, 125, 460, 543]) {
        table.graphics.drawLines(x, 62, [-25, 0, -11, -2, 5, 1, 12, 0, 20, 1], "#99482088", 2);
        table.graphics.drawEllipse(x + 2, 45, 8, 3, null, "#9f512670", 2);
    }
    ui.image(yard, "prologue_spark", 150, h - 265, 292, 258);
    const size = draw ? 147 : battle ? 175 : 129, cx = draw ? 296 : 309, center = h - 71 - size / 2;
    const shadow = yard.addChild(new Laya.Sprite()).pos(cx, h - 67);
    shadow.graphics.drawEllipse(0, 0, size * .46, 10, "#713a1a90", null, 0);
    const display = yard.addChild(new Laya.Sprite()).pos(cx, center);
    display.name = "ShopDisplay";
    ui.image(display, item.icon, -size / 2, -size / 2, size);
    const stars = [[-92, -51, 11], [-61, -135, 8], [74, -123, 15], [96, -65, 7], [-89, -104, 5], [66, -39, 6]]
        .map(([x, y, r]) => {
            const star = yard.addChild(new Laya.Sprite()).pos(cx + x, h - 61 + y);
            star.graphics.drawPoly(0, 0, [0, -r, r * .24, -r * .23, r * .8, 0, r * .24, r * .23,
                0, r, -r * .24, r * .23, -r * .8, 0, -r * .24, -r * .23], "#fffed4", "#efac32", 1);
            return star;
        });
    lineupPlate(ctx, yard, 176, h - 54, 240, item.name, "#61412b");
    let time = 0;
    panel.shopPreview = seconds => {
        time += seconds;
        const wave = Math.sin(time * 2.6);
        if (merchant) merchant.y = merchantY + Math.sin(time * 2) * 2;
        for (let i = 0; i < cards.length; i++) cards[i].y = 143 + (i ? wave : -wave) * 5;
        display.y = center + wave * 4;
        if (draw) display.rotation = wave * 2;
        const scale = 1 - .18 * Math.pow(1 - Math.min(1, time / .18), 3);
        display.scale(scale, scale);
        shadow.scaleX = 1 + wave * .08;
        for (let i = 0; i < stars.length; i++) stars[i].alpha = .56 + .44 * Math.sin(time * 3 + i * 2);
    };
    panel.shopPreview(0);
    return top + frame.height;
}

/** 商品卡的价格、余量和开放条件占不同位置。只负责画卡，交易入口固定在货架下方。 */
export function drawShopTile(ctx: PanelContext, tile: Laya.Sprite, item: { icon: string; name: string },
    card: { selected: boolean; battle: boolean; ammo: boolean; unlock?: number; stock?: number;
        remaining: number; price: number; affordable: boolean }) {
    const { selected, battle, ammo, unlock, stock, remaining, price, affordable } = card;
    const { width, height } = tile, locked = unlock !== undefined;
    const edge = selected ? "#c26f17" : locked ? "#aa9679" : "#ae8044";
    if (selected) rounded(tile, -4, -4, width + 8, height + 8, 23, "#ffcf46", "#ad5d1f", 3);
    rounded(tile, 0, 4, width, height - 4, 18, edge);
    rounded(tile, 0, 0, width, height - 5, 18, selected ? "#ffedac" : locked ? "#eae2c9" : C.cream, edge, 3);
    const artHeight = battle ? 138 : 106, w = width - 10;
    const port = tile.addChild(new Laya.Sprite()).pos(5, 5).size(w, artHeight);
    const mask = new Laya.Sprite();
    rounded(mask, 0, 0, w, artHeight, 13, "#fff");
    port.mask = mask;
    const tint = locked ? "#d5c8af" : selected ? "#ffc358" : ammo ? "#c5dcab" : battle ? "#c5d9e6" : "#f1d49a";
    port.graphics.drawRect(0, 0, w, artHeight, tint);
    for (let i = 0; i < 14; i++) {
        const a = i * Math.PI / 7, end = a + .2;
        port.graphics.drawPoly(w / 2, artHeight / 2, [0, 0, Math.sin(a) * 160, Math.cos(a) * 160,
            Math.sin(end) * 160, Math.cos(end) * 160], "#fff8ce66");
    }
    const size = artHeight - 12;
    ctx.ui.image(port, item.icon, (w - size) / 2, 6, size).alpha = locked ? .54 : 1;
    if (locked) ctx.ui.image(port, "icon_slot_lock", (w - 50) / 2, 46, 50);
    if (selected) {
        const mark = tile.addChild(new Laya.Sprite()).pos(width - 24, 23);
        mark.graphics.drawCircle(0, 0, 17, "#a95614", "#ffe399", 2);
        mark.graphics.drawLines(0, 0, [-8, 0, -2, 6, 9, -7], C.lightEdge, 4);
    }
    rosterText(ctx, tile, item.name, 7, artHeight + 27, width - 14, 25, locked ? C.muted : C.ink);
    if (battle && (locked || stock !== undefined))
        rosterText(ctx, tile, locked ? `守住第 ${unlock} 波` : `持有 ${amount(stock!)}`,
            6, artHeight + 66, width - 12, 24, locked ? C.muted : C.green);
    if (remaining) {
        rounded(tile, 25, height - 48, width - 50, 35, 17, "#5f813e");
        rosterText(ctx, tile, `剩余 ${remaining} 场`, 25, height - 31, width - 50, 23, C.lightEdge);
    } else {
        ctx.ui.iconValue(tile, "icon_coin", String(price), 10, height - (battle ? 61 : 51), width - 20, 42,
            locked ? C.muted : affordable ? C.timber : C.red, battle ? 30 : 26);
    }
}
