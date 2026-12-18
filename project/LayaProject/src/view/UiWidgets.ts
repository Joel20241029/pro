import { SpriteFrames } from "./SpriteFrames";
import { C, UI, PANEL_TEXT } from "./UiTheme";
import { drawUiGlyph } from "./UiGlyphs";
import { bindButtonClick } from "./ButtonFeedback";
import { coinReason, reasonBesideCost } from "./ViewText";
import { PATROL_SPIN_ACTOR_FRAME } from "../config/PatrolConfig";
import { HUD } from "./config/HudConfig";

export type CoinCost = { coins: number };
/** 同一套按钮/图文节点与触控约定；只绘制控件，不持有面板、存档或暂停状态。 */
export class UiWidgets {
    constructor(private art: SpriteFrames, private playClick: () => void) { }
    label(parent: Laya.Sprite, text: string, x: number, y: number, w: number, size: number = UI.body, color = C.ink, bold = false, h = 48): Laya.Text {
        const t = new Laya.Text();
        const onPanel = parent.name.startsWith("panel:") || parent.name.startsWith("guide:") || parent.name === "panelText";
        if (onPanel) {
            color = PANEL_TEXT[color] || color;
            for (const [ink, light] of Object.entries(PANEL_TEXT)) text = text.split(`color="${ink}"`).join(`color="${light}"`);
        }
        t.html = text.includes("<font ");
        t.text = text;
        t.font = "sans-serif";
        t.fontSize = Math.max(parent.name.startsWith("panel:") ? UI.body : UI.mapLabel, size);
        t.color = color;
        t.bold = bold;
        t.wordWrap = true;
        t.leading = 7;
        // 面板正文使用调用方的固定区或滚动区，避免长值穿过下一行。
        if (onPanel) t.overflow = Laya.Text.SHRINK;
        t.size(w, h);
        t.pos(x, y);
        const rgb = parseInt(color.slice(1), 16), light = ((rgb >> 16) * .299 + ((rgb >> 8) & 255) * .587 + (rgb & 255) * .114) > 165;
        // 高清纸面正文不描边；浅色按钮字仅留轻边，地图标签在各自调用处保留独立描边。
        t.stroke = light ? .6 : 0;
        t.strokeColor = light ? C.outline : C.lightEdge;
        t.valign = h <= 60 ? "middle" : "top";
        t.mouseEnabled = false;
        parent.addChild(t);
        return t;
    }
    image(parent: Laya.Sprite, id: string, x: number, y: number, w: number, h = w, fitContent = true) {
        const s = new Laya.Sprite();
        // 播放等通用符号用原生矢量；题材图标、头像、建筑统一读取高清图集。
        if (!drawUiGlyph(s, id, w, h)) {
            // 世界的软影/树冠点缀按原母画布配置，不能套用图标的可见框铺满规则。
            if (!fitContent) s.texture = this.art.get(id);
            else {
            const f = this.art.contentBounds(id), fit = Math.min(w / f.rect.w, h / f.rect.h);
            const content = new Laya.Sprite();
            content.texture = this.art.get(id);
            content.size(f.sourceSize.w * fit, f.sourceSize.h * fit);
            content.pos((w - f.rect.w * fit) / 2 - f.trimOffset.x * fit, (h - f.rect.h * fit) / 2 - f.trimOffset.y * fit);
            content.mouseEnabled = false; s.addChild(content);
            }
        }
        s.pos(x, y); s.size(w, h); s.mouseEnabled = false; parent.addChild(s); return s;
    }
    /** 云山飘带的文字中线在图高的 54%。题签、星饰和两侧操作各占独立区域。 */
    ribbon(parent: Laya.Sprite, title: string, centerY: number, pin: string, gold = false, controls = 0) {
        const w = parent.width, h = Math.min(136, w * .235);
        const top = centerY - h * .54;
        this.image(parent, gold ? "ui_crown_gold" : "ui_crown_blue", 0, top, w, h, false).name = "PanelRibbon";
        const size = Math.min(w * .132, 86);
        const pinX = w * .162;
        if (pin === "ui_pin_crate" || pin === "ui_pin_treasure") {
            // 两种箱子共用伞面和六根绳。在原稿 120×144 坐标内，箱盖分别压住绳尾 1、4 像素。
            const k = size / 144, wide = pin === "ui_pin_treasure";
            this.image(parent, "ui_pin_canopy", pinX - 60 * k, top, 120 * k, 83 * k, false).name = "SupplyCanopy";
            const boxWidth = wide ? 90 : 68;
            this.image(parent, pin, pinX - boxWidth * k / 2, top + (wide ? 79 : 82) * k,
                boxWidth * k, (wide ? 65 : 60) * k, false).name = "PanelPin";
        } else {
            this.image(parent, pin, pinX - size / 2, top + 1, size).name = "PanelPin";
        }
        const half = Math.min(.29 * w, w / 2 - controls - 8);
        const stars = title.replace(/<[^>]*>/g, "").length <= 8 && half > 124;
        const lane = half - (stars ? 39 : 0);
        const heading = this.label(parent, title, w / 2 - lane, 0, lane * 2, UI.title + 4, "#ffffff", true, 54);
        heading.name = "PanelHeaderTitle";
        heading.align = "center"; heading.valign = "middle"; heading.wordWrap = false;
        heading.stroke = 3; heading.strokeColor = gold ? "#a25814" : "#2352a3";
        heading.overflow = Laya.Text.SHRINK;
        heading.y = centerY - this.glyphInk(heading).center;
        if (stars) {
            const offset = Math.min(lane, heading.textWidth / 2) + 23;
            for (const side of [-1, 1]) this.image(parent, "ui_pin_star", w / 2 + side * offset - 15, centerY - 12, 30);
        }
        return heading;
    }
    /** 底栏、备战和训练共用双人旋转标志，按底栏 80×72 的图文留白等比绘制。 */
    patrolPair(parent: Laya.Sprite, x: number, y: number, width: number) {
        const mark = parent.addChild(new Laya.Sprite()).pos(x, y).size(80, 72).scale(width / 80, width / 80);
        mark.mouseEnabled = false;
        mark.name = "PatrolPair";
        mark.graphics.drawCircle(39, 37, 25, "#ffe4a6");
        mark.graphics.drawCurves(5, 42, [0, 0, 3, -18, 32, -25, 47, -29, 60, -21], "#db8726", 3);
        mark.graphics.drawCurves(7, 46, [0, 0, 12, 14, 42, 7, 61, 2, 64, -9], "#f6ab36", 3);
        this.image(mark, PATROL_SPIN_ACTOR_FRAME, 7, 13, 40, 45);
        this.image(mark, PATROL_SPIN_ACTOR_FRAME, 31, 14, 40, 45);
        return mark;
    }
    /** 先完成排版，再从实际绘制命令取字号和行位置。无字形边界的 Canvas 沿用该行中心。 */
    glyphInk(text: Laya.Text) {
        text.typeset?.();
        const draw = Laya.FillTextCmd && text.graphics.cmds?.find((command): command is Laya.FillTextCmd => command instanceof Laya.FillTextCmd);
        const fontSize = draw?.fontSize ?? text.fontSize;
        const center = draw ? draw.y + fontSize / 2 : text.height / 2;
        const ctx = Laya.Browser?.context;
        if (!ctx) return { center, height: fontSize };
        ctx.save();
        ctx.font = `${(draw?.bold ?? text.bold) ? "bold " : ""}${fontSize}px ${draw?.fontFamily ?? text.font}`;
        ctx.textBaseline = "middle";
        const ink = ctx.measureText(draw?.text ?? text.text.replace(/<[^>]+>/g, ""));
        ctx.restore();
        const height = ink.actualBoundingBoxAscent + ink.actualBoundingBoxDescent;
        return height > 0 ? { center: center + (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2, height }
            : { center, height: fontSize };
    }
    iconValue(parent: Laya.Sprite, id: string, value: string, x: number, y: number, width: number, height: number, color = C.ink, font = 28, align: "left" | "center" | "right" = "center", iconAfter = false) {
        const group = new Laya.Sprite(); group.name = `readout:${id}`; group.pos(x, y).size(width, height); parent.addChild(group);
        const text = this.label(group, value, 0, 0, width, font, color, true, height);
        text.name = "readoutText"; text.wordWrap = false; text.valign = "middle"; text.overflow = Laya.Text.SHRINK;
        text.fontSize = font;
        const gap = 8, size = Math.min(height - 4, Math.max(24, this.glyphInk(text).height + 4));
        const frame = this.art.contentBounds(id).rect;
        const iconWidth = Math.min(size * 1.35, size * frame.w / frame.h);
        const textWidth = Math.min(width - iconWidth - gap, Math.ceil(text.textWidth) + 4);
        const space = width - iconWidth - gap - textWidth;
        const left = align === "left" ? 0 : align === "right" ? space : space / 2;
        text.x = iconAfter ? left : left + iconWidth + gap; text.width = textWidth;
        const icon = this.image(group, id, iconAfter ? left + textWidth + gap : left,
            this.glyphInk(text).center - size / 2, iconWidth, size);
        icon.name = "readoutIcon";
        return icon;
    }
    /** 等级数字后使用守村结算的同一张星图。 */
    starRank(parent: Laya.Sprite, rank: number, x: number, y: number, width: number, height: number, color = C.ink, font = 24, align: "center" | "right" = "center") {
        return this.iconValue(parent, "icon_victory_star", String(rank), x, y, width, height, color, font, align, true);
    }
    /** 获得和扣除是两个独立图文项，各自保持币图与金额同一行。 */
    coinPair(parent: Laya.Sprite, values: readonly [string, string], x: number, y: number, width: number, height: number, font: number) {
        const half = width / 2;
        this.iconValue(parent, "icon_coin", values[0], x, y, half, height, C.green, font);
        this.iconValue(parent, "icon_coin", values[1], x + half, y, half, height, C.red, font);
    }
    coinCost(parent: Laya.Sprite, owned: CoinCost, cost: CoinCost, x: number, y: number, width: number, height: number) {
        return this.iconValue(parent, "icon_coin", String(cost.coins), x, y, width, height,
            owned.coins < cost.coins ? C.red : C.timber, 25, "left");
    }
    /** 有金额的原因使用与费用一致的币图，资格和时段原因照常用文字。 */
    costReason(parent: Laya.Sprite, reason: string, x: number, y: number, width: number, height: number, font: number) {
        const money = coinReason(reason);
        if (money) this.iconValue(parent, "icon_coin", money, x, y, width, height, C.red, font);
        else {
            const text = this.label(parent, reason, x, y, width, font, C.red, false, height);
            text.align = "center"; text.wordWrap = false; text.overflow = Laya.Text.SHRINK;
        }
    }
    /** 图标与文案共享按压面层；内容变化时仍以实际字宽居中，不依赖固定文字位置。 */
    buttonIcon(button: Laya.Sprite, id: string, size = 40) {
        const face = button.getChildByName("buttonFace") as Laya.Sprite;
        const icon = this.image(face, id, 0, (button.height - size) / 2, size);
        icon.name = "buttonIcon";
        this.alignButtonIcon(face);
    }
    alignButtonIcon(face: Laya.Sprite) {
        const text = face.getChildByName("buttonText") as Laya.Text;
        const icon = face.getChildByName("buttonIcon") as Laya.Sprite;
        if (!text || !icon) return;
        const width = (face.parent as Laya.Sprite).width, gap = 7;
        text.wordWrap = false; text.overflow = Laya.Text.SHRINK;
        const textWidth = Math.min(Math.ceil(text.textWidth) + 4, width - icon.width - gap - 2 * UI.frameText.compactX);
        const left = (width - icon.width - gap - textWidth) / 2;
        icon.x = left;
        text.x = left + icon.width + gap; text.width = textWidth;
        icon.y = text.y + this.glyphInk(text).center - icon.height / 2;
    }
    /** 操作提醒放在图文层上，按压时跟随按钮，尺寸由 HUD 和面板共用。 */
    actionBadge(button: Laya.Sprite, name: string, { size, inset }: { size: number; inset: number } = HUD.actionDot) {
        // 地图热点直接承载提醒，常规按钮仍随面层一起按压。
        const face = (button.getChildByName("buttonFace") || button) as Laya.Sprite;
        const badge = this.image(face, "icon_action_dot", button.width - inset - size / 2, inset - size / 2, size);
        badge.name = name;
        return badge;
    }
    /** 提醒归整张卡片，避免按钮动效带着红点走。 */
    cellActionBadge(cell: Laya.Sprite, name: string) {
        const { size, right, top } = UI.cellActionDot;
        this.image(cell, "icon_action_dot", cell.width - right - size, top, size).name = name;
    }
    /** 边框标记本页预览，勾和状态文案标记实际生效项。两者可同时出现。 */
    choiceState(row: Laya.Sprite, selected: boolean, applied?: string, locked = false, statusX = row.width - 132) {
        const face = row.getChildByName("buttonFace") as Laya.Sprite ?? row;
        if (selected) face.graphics.drawRoundRect(3, 3, row.width - 6, row.height - 6, 16, 16, 16, 16, null, C.selection, 3);
        if (applied === undefined && !locked) return;
        const copy = face.getChildByName("buttonText") as Laya.Text | null;
        if (copy && copy.x < statusX) copy.width = statusX - copy.x - 8;
        const y = (row.height - 40) / 2;
        if (locked) this.image(face, "icon_slot_lock", statusX, y + 7, 25);
        const badgeX = statusX + (locked ? 29 : 0);
        const badgeWidth = Math.min(locked ? 93 : 115, row.width - badgeX - UI.frameText.compactX);
        const badge = this.label(face, locked ? "未解锁" : "✓ " + applied, badgeX, y, badgeWidth,
            24, locked ? C.muted : C.green, true, 40);
        badge.valign = "middle"; badge.wordWrap = false; badge.overflow = Laya.Text.SHRINK;
    }
    tabButton(parent: Laya.Sprite, title: string, x: number, y: number, w: number, height: number, selected: boolean, action: () => void) {
        return this.button(parent, title, x, y, w, action, selected ? C.green : C.muted, height);
    }
    backButton(parent: Laya.Sprite, action: () => void, name = "PanelBack") {
        const button = this.button(parent, "", 30, 32, 54, action, C.muted, 54);
        button.name = name;
        this.image(button.getChildByName("buttonFace") as Laya.Sprite, "icon_back", 10, 10, 34);
        return button;
    }
    /** 候选名单的提交区在滚动区外，禁用原因和按钮共用一处。 */
    choiceAction(parent: Laya.Sprite, title: string, y: number, action: () => void, reason?: string, detail?: string) {
        const description = reason ?? detail;
        if (description) {
            const width = parent.width - 2 * UI.inset;
            if (coinReason(description)) this.costReason(parent, description, UI.inset, y - 38, width, 34, 23);
            else {
                const note = this.label(parent, description, UI.inset, y - 38, width, 23, C.muted, false, 34);
                note.align = "center"; note.wordWrap = false; note.overflow = Laya.Text.SHRINK;
            }
        }
        return this.centerButton(parent, title, y, action, C.gold, !reason, 310, 66);
    }
    /** 面板独立操作沿用原按钮的皮肤、红点与按压层。较长文案在可用宽度内自适应字号。 */
    centerButton(parent: Laya.Sprite, title: string, y: number, action: () => void, color = C.green, enabled = true,
        width: number = UI.action.width, height: number = UI.action.height) {
        const button = this.button(parent, title, (parent.width - width) / 2, y, width, action, color, height, enabled);
        const text = button.getChildByName("buttonFace").getChildByName("buttonText") as Laya.Text;
        text.wordWrap = false;
        text.overflow = Laya.Text.SHRINK;
        return button;
    }
    /** 有效点击保留原事件坐标，供民房交叠区域选择前景目标；取消点击和音效仍走同一入口。 */
    bindClick(target: Laya.Sprite, action: (event: Laya.Event) => void, face?: Laya.Sprite) {
        bindButtonClick(target, event => { this.playClick(); action(event); }, face);
    }
    button(parent: Laya.Sprite, title: string, x: number, y: number, w: number, action: () => void, color = C.green, h = 72, enabled = true, card: boolean | "panel_card_fern" | "panel_card_blue" = false) {
        const b = new Laya.Sprite();
        b.name = `button:${title}`;
        b.size(w, h);
        b.pos(x, y);
        const skin = !enabled ? "panel_button_disabled" : color === C.gold ? "panel_button_gold" : color === C.red ? "panel_button_red" : color === C.green ? "panel_button_fern" : "panel_button_green";
        // 底板、文字及调用方附加的图标共用面层，整体按压；外层点击区域始终固定。
        const face = new Laya.Sprite();
        face.name = "buttonFace";
        face.mouseEnabled = false;
        if (card) this.art.panel(face, enabled ? (card === true ? "panel_card" : card) : "panel_card_disabled", w, h);
        else this.art.panel(face, skin, w, h);
        b.addChild(face);
        if (title === "?") {
            const size = Math.min(w, h) * .55;
            this.image(face, "icon_question", (w - size) / 2, (h - size) / 2, size);
        } else if (title) {
            // 小型按钮使用紧凑字号，标准按钮保持原有阅读尺寸。
            const insetY = h < 48 ? UI.frameText.compactY : h <= 60 ? 9 : 14;
            const textColor = !enabled ? C.muted : color === C.red && !card ? "#ffffff" : C.ink;
            const t = this.label(face, title, 16, insetY, w - 32, h <= 60 ? 26 : UI.button, textColor, true, h - insetY * 2);
            if (h < 44) t.fontSize = 22;
            t.name = "buttonText";
            t.align = "center";
            t.valign = "middle";
            t.leading = 3;
            // 显式换行仍用于名单的两行内容，普通按钮文案按内框适配。
            t.wordWrap = false;
            t.overflow = Laya.Text.SHRINK;
            // 小尺寸关闭按钮只有一个符号，按实际边框留白；其余按钮正文不进入固定14px边缘。
            if (w < 80) {
                t.fontSize = 24;
                t.pos(UI.frameText.compactX, 8);
                t.size(w - 2 * UI.frameText.compactX, h - 16);
            }
            if (!title.includes("\n")) {
                // 厚底不计入内容中线，关闭符号也按实际字形定位。
                if (textColor === "#ffffff") { t.stroke = 2; t.strokeColor = "#962d21"; }
                t.y = Math.max(UI.frameText.compactY, Math.min(h - t.height - UI.frameText.compactY,
                    h / 2 - (card ? 0 : Math.min(3, h * .04)) - this.glyphInk(t).center));
            }
        }
        if (enabled)
            this.bindClick(b, action, face);
        parent.addChild(b);
        return b;
    }
}
