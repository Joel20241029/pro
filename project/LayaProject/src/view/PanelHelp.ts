import { C, UI } from "./UiTheme";
import { SpriteFrames } from "./SpriteFrames";
import { UiWidgets } from "./UiWidgets";
import { ScrollList } from "./ScrollList";

/** 问号只解释当前面板。遮罩留在面板内，关闭后保留原滚动和操作状态。 */
export type PanelHelpText = string | readonly {
    title: string;
    body: string;
    coinAmounts?: readonly [string] | readonly [string, string];
    rewards?: readonly [string, string];
}[];
export function attachPanelHelp(box: Laya.Sprite, body: PanelHelpText, art: SpriteFrames, ui: UiWidgets,
    x: number, centerY: number, size: number, aboveArtwork: boolean) {
    const toggle = ui.button(box, "?", x, centerY - size / 2, size, () => {
        const shield = new Laya.Sprite();
        shield.name = "PanelHelp";
        if (aboveArtwork) shield.zOrder = 2;
        shield.size(box.width, box.height);
        shield.mouseEnabled = true; shield.mouseThrough = false;
        shield.graphics.drawRect(18, 17, box.width - 36, box.height - 34, "rgba(28,36,25,.66)");
        box.addChild(shield);
        const card = new Laya.Sprite(), width = Math.min(548, box.width - 70);
        shield.addChild(card);
        const inset = 30, top = 88, bottom = 32, maxHeight = box.height - 48;
        const contentWidth = width - inset * 2, content = new Laya.Sprite();
        const sections = typeof body === "string" ? [{ title: "", body }] : body;
        let contentHeight = 0;
        for (const [i, section] of sections.entries()) {
            if (i && (section.title || section.body)) contentHeight += 17;
            if (section.title) {
                ui.label(content, section.title, 0, contentHeight, contentWidth - UI.scrollGutter, 25, C.green, true, 34);
                contentHeight += 38;
            }
            if (section.body) {
                const text = ui.label(content, section.body, 0, contentHeight, contentWidth - UI.scrollGutter, 28, C.ink, false, maxHeight);
                text.height = Math.ceil(text.textHeight) + 4;
                contentHeight += text.height;
            }
            const amounts = section.rewards ?? section.coinAmounts;
            if (amounts) {
                const coinRow = 42;
                const width = contentWidth - UI.scrollGutter;
                if (section.rewards) {
                    const half = width / 2;
                    section.rewards.forEach((reward, column) =>
                        ui.iconValue(content, "icon_coin", reward, column * half, contentHeight, half, coinRow, C.green, 26));
                } else if (amounts.length === 2)
                    ui.coinPair(content, amounts, 0, contentHeight, width, coinRow, 26);
                else ui.iconValue(content, "icon_coin", amounts[0], 0, contentHeight, width, coinRow, C.ink, 26, "left");
                contentHeight += coinRow;
            }
        }
        const height = Math.min(maxHeight, Math.max(188, top + contentHeight + bottom));
        art.panel(card, "panel_card", width, height);
        card.pos((box.width - width) / 2, (box.height - height) / 2);
        if (top + contentHeight + bottom > height) {
            const list = new ScrollList(contentWidth, height - top - bottom, contentHeight);
            list.pos(inset, top);
            card.addChild(list);
            list.content.addChild(content);
        } else card.addChild(content.pos(inset, top));
        const heading = ui.label(card, "说明", 74, 20, width - 148, 33, C.ink, true, 52);
        heading.name = "PanelHelpHeading";
        heading.align = "center";
        heading.y += heading.height / 2 - ui.glyphInk(heading).center;
        const helpCloseSize = 52;
        ui.button(card, "×", width - 70, 46 - helpCloseSize / 2, helpCloseSize,
            () => shield.destroy(true), C.red, helpCloseSize);
    }, C.gold, size);
    toggle.name = "PanelHelpButton";
    if (aboveArtwork) toggle.zOrder = 1;
    return toggle;
}
