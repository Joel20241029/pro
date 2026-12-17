import { heroFullPortrait } from "../../config/HeroCardConfig";
import { HERO_TEAM } from "../../config/HeroTeamConfig";
import { C, UI } from "../UiTheme";
import { drawCardImage } from "./CardDrawCards";
import { villageGateStage } from "./PanelCards";
import type { PanelContext } from "./PanelContext";

/** 720 宽审阅稿的固定面板。名册和资料共享底栏基线，卡片只在中间两行的窗口内滚动。 */
export const ROSTER_VIEW = {
    width: UI.panelWidth, height: 1124, safeGap: 24, actions: 1029, button: 69,
    columns: 3, columnStep: 202, rowStep: 226, listTop: 457, visibleRows: 2,
    tileWidth: 188, tileHeight: 211, tileInset: 8
} as const;

/** 名册里混排小字号、星级数字和徽章，按实际字形对齐中线。 */
export function rosterText(ctx: PanelContext, parent: Laya.Sprite, text: string, x: number, center: number,
    width: number, size: number, color = C.ink, align: "center" | "left" | "right" = "center", bold = true) {
    const label = ctx.ui.label(parent, text, x, 0, width, size, color, bold, size + 14);
    label.align = align;
    label.fontSize = size;
    label.wordWrap = false;
    label.overflow = Laya.Text.SHRINK;
    label.y = center - ctx.ui.glyphInk(label).center;
    return label;
}

export function rosterLawn(ctx: PanelContext, box: Laya.Sprite, detail: boolean) {
    const height = detail ? 408 : 264;
    const { lawn } = villageGateStage(ctx, box, UI.inset, 116, height);
    const { ui } = ctx;
    ui.image(lawn, "building_palisade_stone", -40, 5, 302, 107);
    ui.image(lawn, "building_palisade_stone", 632, 5, 302, 107).scaleX = -1;
    ui.image(lawn, "gate_stone_closed", 219, -7, 154, 118);
    ui.image(lawn, "deco_gate_west_flowers", 155, 76, 77, 52);
    ui.image(lawn, "deco_gate_east_flowers", 353, 77, 77, 52);
    ui.image(lawn, "yard_branch", -25, -17, 203, 118);
    ui.image(lawn, "yard_wheat", 517, 67, 89, 69);
    ui.image(lawn, "yard_daisies", -12, 81, 87, 60);
    ui.image(lawn, "yard_sunflowers", -45, height - 108, 113, 111);
    ui.image(lawn, "yard_gold_blooms", 518, height - 74, 122, 70);
    ui.image(lawn, "yard_daisies", 517, height - 108, 98, 68);
    return lawn;
}

/** 村口队伍与资料页共用的深色名牌。 */
export function lineupPlate(ctx: PanelContext, parent: Laya.Sprite, x: number, y: number, width: number,
    title: string, bg: string, order?: number) {
    const plate = parent.addChild(new Laya.Sprite()).pos(x, y).size(width, 42);
    plate.graphics.drawRoundRect(0, 2, width, 42, 21, 21, 21, 21, "#6e4026");
    plate.graphics.drawRoundRect(0, 0, width, 42, 21, 21, 21, 21, bg, "#ffdc83", 2);
    if (order !== undefined) {
        plate.graphics.drawCircle(19, 20, 19, "#ffc761", "#804726", 2);
        rosterText(ctx, plate, String(order), 0, 20, 38, 23);
    }
    const left = order === undefined ? 4 : 38;
    rosterText(ctx, plate, title, left, 21, width - left - 6, 25, C.lightEdge);
}

export function lineupSlot(ctx: PanelContext, lawn: Laya.Sprite, index: number, name?: string) {
    const width = (lawn.width - 28) / HERO_TEAM.limit;
    const slot = lawn.addChild(new Laya.Sprite()).size(width, 240).pos(14 + index * width, 0);
    const cx = width / 2;
    slot.name = `HeroTeamSlot:${index + 1}`;
    ctx.ui.image(slot, "ground_tower_paving", cx - 82, 155, 164, 52);
    if (name) {
        lineupPlate(ctx, slot, cx - 69, 196, 138, name, "#4e3928", index + 1);
    } else {
        const plus = slot.addChild(new Laya.Sprite()).pos(cx, 115);
        plus.graphics.drawCircle(0, 1, 36, "#f9e5bb", "#76502e", 5);
        plus.graphics.drawCircle(0, -3, 33, "#fff8d8", "#c8ab6a", 2);
        plus.graphics.drawRoundRect(-19, -8, 38, 10, 3, 3, 3, 3, "#689244");
        plus.graphics.drawRoundRect(-5, -22, 10, 38, 3, 3, 3, 3, "#689244");
        lineupPlate(ctx, slot, cx - 68, 196, 136, "待上阵", "#6c5940");
    }
    return slot;
}

export function cardProgress(ctx: PanelContext, parent: Laya.Sprite, x: number, y: number, width: number,
    height: number, count: number, cost: number) {
    const bar = parent.addChild(new Laya.Sprite()).pos(x, y).size(width, height);
    const ready = count >= cost, r = height / 2;
    bar.name = "HeroCardProgress";
    bar.graphics.drawRoundRect(0, 0, width, height, r, r, r, r, "#6c4a36", "#f6d580", 2);
    const fill = Math.min(1, count / cost) * (width - 6);
    const radius = Math.min(r - 3, fill / 2);
    if (fill > 2) bar.graphics.drawRoundRect(3, 3, fill, height - 6, radius, radius, radius, radius, ready ? "#8cb940" : "#72ae65");
    const text = rosterText(ctx, bar, `${count} / ${cost}`, 4, r, width - 8, 23, C.lightEdge);
    text.stroke = 3;
    text.strokeColor = ready ? "#506e26" : C.ink;
}

/** 空位、未合成头像和已解锁半身像始终使用相同卡面。徽标留在脸部之外。 */
export function rosterTile(ctx: PanelContext, tile: Laya.Sprite, selected: boolean, deployed: boolean,
    hero: { spritePrefix: string; portrait: string } | undefined, unlocked: boolean, stars?: number) {
    const { width: w, height: h } = tile;
    const side = deployed ? "#567740" : "#b08249";
    if (selected) tile.graphics.drawRoundRect(-4, -4, w + 8, h + 8, 23, 23, 23, 23, "#ffd35a", "#b46218", 4);
    tile.graphics.drawRoundRect(0, 4, w, h - 4, 19, 19, 19, 19, selected ? "#bd701f" : side);
    tile.graphics.drawRoundRect(0, 0, w, h - 5, 19, 19, 19, 19, selected ? "#fff0bc" : C.cream, selected ? "#c37e21" : side, 3);
    const port = tile.addChild(new Laya.Sprite()).pos(5, 5).size(178, 127);
    port.mouseEnabled = false;
    const mask = new Laya.Sprite();
    mask.graphics.drawRoundRect(0, 0, port.width, port.height, 15, 15, 15, 15, "#fff");
    port.mask = mask;
    port.graphics.drawRect(0, 0, port.width, port.height, !hero ? "#e3d5b4" : deployed ? "#c3d995" : "#eed49e");
    for (let i = 0; i < 14; i++) {
        const a = i * Math.PI / 7, b = a + .2;
        port.graphics.drawPoly(89, 70, [0, 0, Math.sin(a) * 148, Math.cos(a) * 148, Math.sin(b) * 148, Math.cos(b) * 148], hero ? "#fff7cc55" : "#f5e5c666");
    }
    for (const [x, y] of [[24, 94], [152, 43]]) {
        port.graphics.drawPoly(x, y, [0,-7, 2,-2, 6,0, 2,2, 0,7, -2,2, -6,0, -2,-2], "#fff6c7");
    }
    if (!hero) {
        port.graphics.drawCircle(89, 63, 48, "#ddc8a0", "#bda077", 2);
        port.graphics.drawCircle(89, 63, 41, "#ebd7af", "#f8e6bf", 2);
        ctx.ui.image(port, "icon_question", 62, 36, 54);
        rosterText(ctx, tile, "尚未发现", 8, 166, 172, 25, "#92724b", "center", false);
        return;
    }
    if (unlocked) {
        const image = heroFullPortrait(hero), { rect } = ctx.art.contentBounds(image);
        const fit = Math.min(150 / rect.w, 188 / rect.h);
        ctx.ui.image(port, image, (port.width - rect.w * fit) / 2, 7, rect.w * fit, rect.h * fit);
    } else drawCardImage(ctx, port, hero.portrait, 14, 6, 150, 121, true);
    if (stars !== undefined) {
        const rank = tile.addChild(new Laya.Sprite()).pos(6, 8);
        rank.graphics.drawRoundRect(2, 0, 56, 32, 15, 15, 15, 15, "#66422a");
        ctx.ui.image(rank, "icon_victory_star", -2, -1, 35);
        rosterText(ctx, rank, String(stars), 29, 16, 28, 22, C.lightEdge);
    }
}

/** 用三条弧形旋臂标记智卓的双瓶旋风，其他人使用自己的技能头像。 */
export function whirlwindBadge(parent: Laya.Sprite) {
    const icon = parent.addChild(new Laya.Sprite()).pos(35, 24);
    icon.graphics.drawCircle(34, 34, 33, "#efc467", "#875132", 3);
    icon.graphics.drawCircle(34, 34, 26, "#9f4c2a");
    for (let i = 0; i < 3; i++) {
        const points: number[] = [];
        for (let k = 0; k <= 49; k++) {
            const t = (k <= 24 ? k : 49 - k) / 24, angle = i * Math.PI * 2 / 3 - .5 + t * 2.45;
            const radius = 27 - 14 * t - (k > 24 ? 12 * Math.pow(t, .72) : 0);
            points.push(Math.cos(angle) * radius, Math.sin(angle) * radius);
        }
        icon.graphics.drawPoly(34, 34, points, "#ffed9c");
    }
}
