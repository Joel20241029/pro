import { HERO } from "../config/HeroConfig";
import { StoragePort } from "../storage/SaveStore";
import { GameLayout } from "./GameLayout";
import { SpriteFrames } from "./SpriteFrames";
import { UiWidgets } from "./UiWidgets";
import { C, UI } from "./UiTheme";
import { STARTER_LESSONS } from "./config/StarterGuideConfig";

/** 轨迹接口保留原来的读写方式，正式入口由独立引导档适配此键。 */
const KEY = "daidai_village.starter_guide";
/** 720 逻辑宽度下的提示卡，底部与守夜按钮错开。显示时间按前台帧推进。 */
const CARD = { width: 600, inset: 20, portrait: 70, gap: 16, seconds: 8, actionHeight: 54 };
/** 42% 纯黑仍保留地图细节。逻辑像素留白与金边只影响显示，点击沿用原入口。 */
const SPOT = { shade: "rgba(0,0,0,0.42)", edge: "#ffe29d", inset: 8, line: 3 };

/** 地图入口和面板内入口共用挖空遮罩；绘制层由调用方保持点击穿透。 */
export function drawGuideSpotlight(g: Laya.Graphics, width: number, height: number, left: number, top: number, right: number, bottom: number) {
    g.clear();
    g.drawRect(0, 0, width, top, SPOT.shade);
    g.drawRect(0, bottom, width, height - bottom, SPOT.shade);
    g.drawRect(0, top, left, bottom - top, SPOT.shade);
    g.drawRect(right, top, width - right, bottom - top, SPOT.shade);
    g.drawRect(left, top, right - left, bottom - top, null, SPOT.edge, SPOT.line);
}

export class StarterGuide {
    readonly node = new Laya.Sprite();
    readonly spotlight = new Laya.Sprite();
    private topLeft = new Laya.Point();
    private bottomRight = new Laya.Point();
    private cutout = "";
    private seen: number | null = null;
    private activeWave = 0;
    private instruction?: string;
    private remaining = 0;

    constructor(private storage: StoragePort, private art: SpriteFrames, private ui: UiWidgets,
        private lessons: readonly { text: string }[] = STARTER_LESSONS, private key = KEY) {
        this.node.name = "ZhizhuoStarterGuide";
        this.node.mouseEnabled = true;
        this.node.mouseThrough = true;
        this.node.visible = false;
        this.spotlight.name = "ZhizhuoSpotlight";
        this.spotlight.mouseEnabled = false;
        this.spotlight.visible = false;
    }

    hide() {
        if (!this.node.visible) return;
        this.node.visible = false;
        this.spotlight.visible = false;
        this.node.destroyChildren();
        this.activeWave = 0;
    }

    /** 新村的分功能存档已清除，下一次提示需要重新读取查看状态。 */
    resetProgress() {
        this.hide();
        this.seen = null;
        this.instruction = undefined;
    }

    syncProgress() { this.seen = null; }
    get completed() { return this.readSeen() >= this.lessons.length; }

    /** 每个可点击步骤沿用同一卡片。动作成功由 GameSession 记录，关闭提示不记完成。 */
    follow(copy: string | undefined, layout: GameLayout, target?: Laya.Sprite) {
        const instruction = this.completed ? undefined : copy;
        if (this.instruction !== instruction) {
            this.hide();
            this.instruction = instruction;
            if (instruction) this.show(1, instruction);
        }
        if (this.node.visible) this.layoutCard(layout, target);
    }

    /** 已主动打开功能，也视为读完该单步提示。 */
    finish() {
        if (this.seen !== this.lessons.length) this.saveSeen(this.lessons.length);
        this.hide();
    }

    /** 一次补一条，活跃步骤仍由展示时钟推进，避免同一帧推进多条。 */
    nextEligible(through: number) {
        const next = this.activeWave || this.readSeen() + 1;
        return next <= Math.min(through, this.lessons.length) ? next : null;
    }

    tick(wave: number | null, layout: GameLayout, seconds: number, target?: Laya.Sprite) {
        if (wave === null || wave < 1 || wave > this.lessons.length) { this.hide(); return; }
        if (this.activeWave !== wave) this.hide();
        if (wave > this.readSeen()) this.show(wave);
        if (!this.node.visible) return;
        this.layoutCard(layout, target);
        this.remaining -= seconds;
        if (this.remaining <= 0) this.hide();
    }

    private readSeen() {
        if (this.seen === null) {
            this.seen = 0;
            try {
                const seen = Number(this.storage.read(this.key));
                if (Number.isInteger(seen) && seen >= 0 && seen <= this.lessons.length) this.seen = seen;
            } catch (error) { console.warn("[智卓引导] 无法读取查看记录", error); }
        }
        return this.seen;
    }

    private layoutCard(layout: GameLayout, target?: Laya.Sprite) {
        const root = this.node.parent as Laya.Sprite;
        const x = (root.width - this.node.width) / 2, y = layout.footerTop - this.node.height - CARD.gap;
        this.node.pos(x, y);
        this.spotlight.visible = false;
        if (!target?.visible) return;
        target.localToGlobal(this.topLeft.setTo(0, 0), false, root);
        target.localToGlobal(this.bottomRight.setTo(target.width, target.height), false, root);
        const left = Math.max(0, this.topLeft.x - SPOT.inset), top = Math.max(0, this.topLeft.y - SPOT.inset);
        const right = Math.min(root.width, this.bottomRight.x + SPOT.inset), bottom = Math.min(root.height, this.bottomRight.y + SPOT.inset);
        if (right <= left || bottom <= top) return;
        if (x < right && x + this.node.width > left && y < bottom && y + this.node.height > top) {
            const above = top - CARD.gap - this.node.height;
            const below = bottom + CARD.gap;
            this.node.y = above >= layout.safeTop ? above : Math.min(below, layout.safeBottom - this.node.height);
        }
        this.spotlight.visible = true;
        const bounds = [root.width, root.height, left, top, right, bottom].join(",");
        if (bounds === this.cutout) return;
        this.cutout = bounds;
        drawGuideSpotlight(this.spotlight.graphics, root.width, root.height, left, top, right, bottom);
    }

    private saveSeen(wave: number) {
        this.seen = wave;
        try { this.storage.write(this.key, String(wave)); }
        catch (error) { console.warn("[智卓引导] 无法保存查看记录", error); }
    }

    private show(wave: number, instruction?: string) {
        const lesson = this.lessons[wave - 1], { width, inset, portrait, gap, actionHeight } = CARD;
        const paper = new Laya.Sprite();
        paper.mouseEnabled = false;
        this.node.addChild(paper);
        this.ui.image(this.node, HERO.portrait, inset, inset, portrait);
        const textX = inset + portrait + gap, textWidth = width - textX - inset;
        this.ui.label(this.node, HERO.name, textX, 12, textWidth, 29, C.timber, true, 40);
        const text = this.ui.label(this.node, instruction ?? lesson.text, textX, 56, textWidth, 27, C.ink, false, 200);
        text.height = Math.ceil(text.textHeight) + 4;
        const actionTop = Math.max(inset + portrait, text.y + text.height) + gap;
        const height = actionTop + actionHeight + UI.action.bottom;
        this.art.panel(paper, "panel_card", width, height);
        this.ui.button(this.node, "跳过引导", inset, actionTop, 166, () => {
            this.saveSeen(this.lessons.length);
            this.hide();
        }, C.muted, actionHeight);
        this.ui.button(this.node, "知道了", width - inset - 146, actionTop, 146, () => this.hide(), C.green, actionHeight);
        this.node.size(width, height);
        this.activeWave = wave;
        this.remaining = CARD.seconds;
        this.node.visible = true;
        if (instruction === undefined) this.saveSeen(wave);
    }
}

/** 新村准备阶段的单目标遮罩。绘制与拦截分别使用相同的四个矩形。 */
export class OpeningGuide extends Laya.Sprite {
    private shade = new Laya.Sprite();
    private note = new Laya.Sprite();
    private text: Laya.Text;
    private blockers = Array.from({ length: 4 }, () => new Laya.Sprite());
    private cutout = "";

    constructor(art: SpriteFrames, ui: UiWidgets) {
        super();
        this.name = "OpeningGuide";
        this.mouseEnabled = this.mouseThrough = true;
        this.stackingRoot = true;
        this.visible = false;
        this.shade.mouseEnabled = false;
        this.addChild(this.shade);
        for (const block of this.blockers) {
            block.mouseEnabled = true;
            this.addChild(block);
        }
        this.note.mouseEnabled = false;
        this.note.size(CARD.width, 112);
        art.panel(this.note, "panel_card_fern", this.note.width, this.note.height);
        this.text = ui.label(this.note, "", 26, 17, CARD.width - 52, 29, C.ink, true, 78);
        this.text.align = "center"; this.text.valign = "middle"; this.text.overflow = Laya.Text.SHRINK;
        this.addChild(this.note);
    }

    show(layout: GameLayout, copy: string, target?: Laya.Sprite) {
        const root = this.parent as Laya.Sprite;
        this.visible = true;
        this.size(root.width, root.height);
        let left = 0, top = 0, right = 0, bottom = 0;
        if (target) {
            const area = target.hitArea;
            const rect = area instanceof Laya.Rectangle ? area : new Laya.Rectangle(0, 0, target.width, target.height);
            const a = root.globalToLocal(target.localToGlobal(new Laya.Point(rect.x, rect.y)));
            const b = root.globalToLocal(target.localToGlobal(new Laya.Point(rect.x + rect.width, rect.y + rect.height)));
            left = Math.max(0, Math.floor(Math.min(a.x, b.x))); top = Math.max(0, Math.floor(Math.min(a.y, b.y)));
            right = Math.min(root.width, Math.ceil(Math.max(a.x, b.x))); bottom = Math.min(root.height, Math.ceil(Math.max(a.y, b.y)));
        }
        const cutout = [root.width, root.height, left, top, right, bottom, !!target].join(",");
        if (cutout !== this.cutout) {
            this.cutout = cutout;
            if (target) drawGuideSpotlight(this.shade.graphics, root.width, root.height, left, top, right, bottom);
            else this.shade.graphics.clear();
            const rects = [
                [0, 0, root.width, top], [0, bottom, root.width, root.height - bottom],
                [0, top, left, bottom - top], [right, top, root.width - right, bottom - top]
            ];
            rects.forEach(([x, y, w, h], index) => {
                const block = this.blockers[index];
                block.visible = !!target && w > 0 && h > 0;
                block.pos(x, y).size(w, h);
                block.hitArea = new Laya.Rectangle(0, 0, w, h);
            });
        }
        const above = top - this.note.height - CARD.gap;
        // 首抽结果需要完整露出三种卡片。优先把引导文字放到结果框外，点击仍只指向原按钮。
        const result = target?.name === "CardDrawDone" ? target.parent as Laya.Sprite : undefined;
        const belowResult = result
            ? root.globalToLocal(result.localToGlobal(new Laya.Point(0, result.height))).y + CARD.gap
            : layout.safeBottom;
        const y = belowResult + this.note.height <= layout.safeBottom ? belowResult
            : above >= layout.safeTop ? above
                : Math.min(layout.safeBottom - this.note.height, Math.max(layout.safeTop, bottom + CARD.gap));
        this.note.pos((root.width - this.note.width) / 2, y);
        this.note.visible = !!copy;
        if (this.text.text !== copy) this.text.text = copy;
    }
}

/** 结果、合成和装配重绘后重新定位实际按钮。 */
export function guideButton(node: Laya.Node, name: string | RegExp, requireButton = true): Laya.Sprite | undefined {
    if (node instanceof Laya.Sprite) {
        if (!node.visible) return undefined;
        if ((typeof name === "string" ? node.name === name : name.test(node.name)) && (!requireButton || node.mouseEnabled)) {
            const center = node.localToGlobal(new Laya.Point(node.width / 2, node.height / 2));
            let visible = true;
            for (let parent = node.parent; parent instanceof Laya.Sprite && visible; parent = parent.parent) {
                if (parent.scrollRect) {
                    const at = parent.globalToLocal(new Laya.Point(center.x, center.y));
                    visible = parent.scrollRect.contains(at.x, at.y);
                }
            }
            if (visible) return node;
        }
    }
    for (let i = node.numChildren - 1; i >= 0; i--) {
        const button = guideButton(node.getChildAt(i), name, requireButton);
        if (button) return button;
    }
    return undefined;
}
