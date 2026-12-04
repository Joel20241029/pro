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

/** 地图入口和面板内入口共用挖空遮罩，触摸由各自的引导层处理。 */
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
    follow(copy: string | undefined, layout: GameLayout, target?: Laya.Sprite, acknowledge?: () => void) {
        const instruction = this.completed ? undefined : copy;
        if (this.instruction !== instruction) {
            this.hide();
            this.instruction = instruction;
            if (instruction) this.show(1, instruction, acknowledge);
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

    private show(wave: number, instruction?: string, acknowledge?: () => void) {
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
        this.ui.button(this.node, "知道了", width - inset - 146, actionTop, 146, () => {
            acknowledge?.();
            this.hide();
        }, C.green, actionHeight);
        this.node.size(width, height);
        this.activeWave = wave;
        this.remaining = CARD.seconds;
        this.node.visible = true;
        if (instruction === undefined) this.saveSeen(wave);
    }
}

/** 强引导默认只代理当前按钮，选人时把一个名单视口交给原生触摸。 */
export class OpeningGuide extends Laya.Sprite {
    private shade = new Laya.Sprite();
    private tap = new Laya.Sprite();
    private fullScreen = new Laya.Rectangle();
    private listArea?: Laya.HitArea;
    private listInput = false;
    private note = new Laya.Sprite();
    private text: Laya.Text;
    private target?: Laya.Sprite;
    private activate?: () => void;
    private pressed = new Set<number>();
    private cutout = "";

    constructor(art: SpriteFrames, ui: UiWidgets) {
        super();
        this.name = "OpeningGuide";
        this.mouseEnabled = true;
        this.stackingRoot = true;
        this.visible = false;
        this.shade.mouseEnabled = false;
        this.addChild(this.shade);
        this.hitArea = this.fullScreen;
        this.tap.name = "OpeningGuideTarget";
        this.tap.hitArea = new Laya.Rectangle();
        this.tap.mouseEnabled = true;
        this.addChild(this.tap);
        const { width, inset, portrait, gap } = CARD;
        const textX = inset + portrait + gap;
        this.note.name = "OpeningGuideNote";
        this.note.mouseEnabled = false;
        this.note.size(width, 112);
        art.panel(this.note, "panel_card_fern", this.note.width, this.note.height);
        ui.image(this.note, HERO.portrait, inset, inset, portrait);
        ui.label(this.note, HERO.name, textX, 9, width - textX - inset, 25, C.timber, true, 36);
        this.text = ui.label(this.note, "", textX, 45, width - textX - inset, 26, C.ink, false, 60);
        this.text.overflow = Laya.Text.SHRINK;
        this.addChild(this.note);
        // 名单从罩内拖到罩外时，ScrollList 仍需收到 stage 上的松手事件来结束拖动。
        for (const type of [Laya.Event.MOUSE_DOWN, Laya.Event.MOUSE_UP, Laya.Event.CLICK, Laya.Event.DOUBLE_CLICK, Laya.Event.MOUSE_WHEEL])
            this.on(type, this, (event: Laya.Event) => {
                if (!this.listInput || type !== Laya.Event.MOUSE_UP) event.stopPropagation();
            });
        this.tap.on(Laya.Event.MOUSE_DOWN, this, (event: Laya.Event) => {
            this.pressed.add(event.touchId);
            if (!this.activate) this.target?.event(Laya.Event.MOUSE_DOWN, event);
        });
        this.tap.on(Laya.Event.MOUSE_UP, this, (event: Laya.Event) => {
            if (!this.activate && this.pressed.has(event.touchId)) this.target?.event(Laya.Event.MOUSE_UP, event);
        });
        this.tap.on(Laya.Event.MOUSE_OUT, this, (event: Laya.Event) => {
            if (this.pressed.delete(event.touchId) && !this.activate) this.target?.event(Laya.Event.MOUSE_OUT, event);
        });
        this.tap.on(Laya.Event.CLICK, this, (event: Laya.Event) => {
            event.stopPropagation();
            if (!this.pressed.delete(event.touchId) || !this.target?.mouseEnabled || this.target.destroyed) return;
            if (this.activate) this.activate();
            else this.target.event(Laya.Event.CLICK, event);
        });
    }

    hide() {
        this.visible = false;
        this.pressed.clear();
        this.target = this.activate = undefined;
    }

    show(layout: GameLayout, copy = "", target?: Laya.Sprite, interaction?: { activate?: () => void; listViewport?: boolean }) {
        const root = this.parent as Laya.Sprite;
        this.visible = true;
        this.size(root.width, root.height);
        this.fullScreen.setTo(0, 0, root.width, root.height);
        if (target !== this.target) {
            for (const touchId of this.pressed) Laya.InputManager.cancelClick(touchId);
            if (!this.activate) this.target?.event(Laya.Event.MOUSE_OUT);
            this.pressed.clear();
        }
        this.target = target;
        this.activate = interaction?.activate;
        let left = 0, top = 0, right = 0, bottom = 0;
        if (target) {
            const area = target.hitArea;
            const rect = area instanceof Laya.Rectangle ? area : new Laya.Rectangle(0, 0, target.width, target.height);
            const a = root.globalToLocal(target.localToGlobal(new Laya.Point(rect.x, rect.y)));
            const b = root.globalToLocal(target.localToGlobal(new Laya.Point(rect.x + rect.width, rect.y + rect.height)));
            left = Math.max(0, Math.min(a.x, b.x)); top = Math.max(0, Math.min(a.y, b.y));
            right = Math.min(root.width, Math.max(a.x, b.x)); bottom = Math.min(root.height, Math.max(a.y, b.y));
            for (let parent = target.parent; parent instanceof Laya.Sprite && parent !== root; parent = parent.parent) {
                const clip = parent.scrollRect;
                if (!clip) continue;
                const start = root.globalToLocal(parent.localToGlobal(new Laya.Point(clip.x, clip.y)));
                const end = root.globalToLocal(parent.localToGlobal(new Laya.Point(clip.right, clip.bottom)));
                left = Math.max(left, start.x); top = Math.max(top, start.y);
                right = Math.min(right, end.x); bottom = Math.min(bottom, end.y);
            }
        }
        const open = !!target && right > left && bottom > top;
        this.listInput = open && !!interaction?.listViewport;
        const cutout = [root.width, root.height, left, top, right, bottom, open, this.listInput].join(",");
        if (cutout !== this.cutout) {
            this.cutout = cutout;
            const graphics = this.shade.graphics;
            if (open) {
                drawGuideSpotlight(graphics, root.width, root.height, left, top, right, bottom);
                this.tap.pos(left, top).size(right - left, bottom - top);
                (this.tap.hitArea as Laya.Rectangle).setTo(0, 0, this.tap.width, this.tap.height);
            } else {
                graphics.clear();
                graphics.drawRect(0, 0, root.width, root.height, SPOT.shade);
            }
            this.hitArea = this.fullScreen;
            if (this.listInput) {
                // 只有名单的实际裁剪区走原生触摸，保留列表的拖动和取消误点规则。
                const area = this.listArea ??= new Laya.HitArea();
                area.hit.clear(); area.hit.drawRect(0, 0, root.width, root.height, SPOT.shade);
                area.unHit.clear(); area.unHit.drawRect(left, top, right - left, bottom - top, SPOT.shade);
                this.hitArea = area;
            }
            this.tap.visible = open && !this.listInput;
        }
        this.note.visible = !!copy;
        if (!copy) return;
        if (this.text.text !== copy) this.text.text = copy;
        const lastRow = layout.safeBottom - this.note.height;
        const aboveTarget = top - this.note.height - CARD.gap;
        const familyAction = target?.name === "button:迎接孩子" || target?.name === "button:安排成家";
        const heroCombine = target?.name === "HeroCombineAction";
        const details = familyAction || heroCombine || target?.name === "CardDrawDone" ? target.parent as Laya.Sprite : undefined;
        const belowDetails = details ? root.globalToLocal(details.localToGlobal(new Laya.Point(0, details.height))).y + CARD.gap : layout.safeBottom;
        const aboveDetails = details ? root.globalToLocal(details.localToGlobal(new Laya.Point())).y - this.note.height - CARD.gap : -Infinity;
        // 说明优先放在卡片之外，保留人选、头像、材料和费用的可见空间。
        const y = belowDetails <= lastRow ? belowDetails : aboveDetails >= layout.safeTop ? aboveDetails
            : familyAction || heroCombine ? layout.safeTop : !open ? lastRow
                : aboveTarget >= layout.safeTop ? aboveTarget : Math.min(lastRow, bottom + CARD.gap);
        this.note.pos((root.width - this.note.width) / 2, y);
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
