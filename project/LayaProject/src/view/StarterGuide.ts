import { HERO } from "../config/HeroConfig";
import { StoragePort } from "../storage/SaveStore";
import { GameLayout } from "./GameLayout";
import { SpriteFrames } from "./SpriteFrames";
import { UiWidgets } from "./UiWidgets";
import { C } from "./UiTheme";
import { guideText, STARTER_LESSONS } from "./config/StarterGuideConfig";

/** 轨迹接口保留原来的读写方式，正式入口由独立引导档适配此键。 */
const KEY = "daidai_village.starter_guide";
/** 720 宽的村长气泡。上下间距含指角和金光；正文按实际行高撑开。 */
const CARD = { width: 676, gap: 32, inset: 24, bodySize: 32, titleHeight: 48, actionHeight: 82, actionWidth: 204,
    actionGap: 10, coinHeight: 42, coinFont: 30, edge: "#703512", cream: "#fff3ce" } as const;
/** 弱提示沿用原前台 8 秒阅读时间，动画另用视觉时钟，面板中不消耗阅读时间。 */
const READING_SECONDS = 8;
const SPOT = { shade: "rgba(0,0,0,0.42)", inset: 8 };

/** 奶油纸和名牌上的成对嫩叶。叶脉沿尖端延伸，图形仅在排版时生成。 */
function leaves(g: Laya.Graphics, x: number, y: number, side: number) {
    for (const [dx, dy, fill] of [[36, -5, "#7cad22"], [21, -32, "#adcf28"]] as const) {
        const a = dx * side, b = dy * side;
        g.drawPoly(x, y, [0,0, a*.3+b*.26,dy*.3-dx*.26, a*.6+b*.23,dy*.6-dx*.23, a,dy,
            a*.6-b*.21,dy*.6+dx*.21, a*.32-b*.2,dy*.32+dx*.2], fill, "#534315", 2.5);
        g.drawLine(x, y, x+a*.71, y+dy*.71, "#e4ed70", 2);
    }
}

/** 强弱引导共用头像、名牌和正文。只有提示卡有确认行，强引导在正文上方显示步骤。 */
class GuideDialogue {
    private readonly paper = new Laya.Sprite();
    private readonly pointer = new Laya.Sprite();
    private readonly figure: Laya.Sprite;
    private readonly eyelids = new Laya.Sprite();
    private readonly badge = new Laya.Sprite();
    private readonly name: Laya.Text;
    private readonly title: Laya.Text;
    private readonly body: Laya.Text;
    private elapsed = 0;
    private portraitY = 0;
    private tipOffset?: number;

    constructor(private parent: Laya.Sprite, private ui: UiWidgets, opening: boolean) {
        const size = opening ? 152 : 192;
        const x = size + 34, w = CARD.width - x - 32;
        for (const node of [this.paper, this.pointer]) {
            parent.addChild(node);
            node.mouseEnabled = false;
        }
        this.pointer.name = "GuidePointer";
        this.figure = ui.image(parent, HERO.portrait, 18, 0, size);
        this.figure.name = "GuidePortrait";
        // 眼镜内侧的小闭眼线，以现役 144 方形头像坐标为准，随头像一同缩放。
        this.figure.addChild(this.eyelids);
        this.eyelids.mouseEnabled = this.eyelids.visible = false;
        this.eyelids.scale(size / 144, size / 144);
        for (const cx of [57, 87]) {
            this.eyelids.graphics.drawRoundRect(cx-5, 78, 10, 11, 2,2,4,4, "#e7b198");
            this.eyelids.graphics.drawLine(cx-6, 84, cx+6, 84, "#522014", 3);
        }
        parent.addChild(this.badge);
        this.badge.mouseEnabled = false;
        const g = this.badge.graphics, width = size + 12;
        leaves(g, 13, 28, -1);
        leaves(g, width-13, 28, 1);
        g.drawRoundRect(0, 0, width, 52, 23,23,21,21, "#a2380f", CARD.edge, 4);
        g.drawRoundRect(3, 2, width-6, 42, 20,20,16,16, "#d95a22", "#ffae56", 2);
        g.drawCircle(13, 12, 3.5, "#fff0bc");
        this.name = ui.label(parent, HERO.name, 12, 0, width, opening ? 28 : 34, "#fff4d4", true, 48);
        this.name.name = "GuideName";
        this.name.align = "center"; this.name.wordWrap = false;
        this.name.stroke = 3; this.name.strokeColor = "#782d0e";
        this.title = ui.label(parent, "", x, 0, w, 35, "#984514", true, CARD.titleHeight);
        this.title.name = "GuideTitle";
        this.title.align = "center";
        this.body = ui.label(parent, "", x, 0, w, CARD.bodySize, "#4c2b1b", true);
        this.body.name = opening ? "OpeningGuideBody" : "ZhizhuoGuideBody";
        this.body.align = "center"; this.body.valign = "top"; this.body.html = true;
    }

    get textCenter() { return this.body.x + this.body.width / 2; }

    layout(copy: string, stage?: string, coins?: string) {
        const { width, inset, titleHeight, actionHeight, actionGap, coinHeight, coinFont } = CARD;
        this.elapsed = 0;
        this.title.visible = !!stage;
        if (stage) this.title.text = stage;
        this.body.text = guideText(copy);
        this.body.height = Math.ceil(this.body.textHeight) + 4;
        const heading = stage ? titleHeight + 5 : 0;
        const rows = heading + this.body.height + (coins ? coinHeight + actionGap : 0) + (stage ? 0 : actionHeight + actionGap);
        const height = Math.max(this.figure.height + 44, 2 * inset + rows + 22);
        this.parent.size(width, height);
        this.title.y = Math.floor((height - rows + 16) / 2);
        this.body.y = this.title.y + heading;
        const textEnd = this.body.y + this.body.height + actionGap;
        if (coins) this.ui.iconValue(this.parent, "icon_coin", coins, this.body.x, textEnd, this.body.width, coinHeight, C.green, coinFont);
        this.portraitY = (height - this.figure.height - 42) / 2;
        this.figure.y = this.portraitY;
        this.name.y = this.portraitY + this.figure.height - 10;
        this.badge.pos(this.name.x, this.name.y);
        const g = this.paper.graphics, h = height - 28;
        g.clear();
        g.drawRoundRect(1, 26, width-2, h, 76,84,70,84, "#713315", "#512309", 4);
        g.drawRoundRect(3, 23, width-6, h-3, 76,82,68,82, "#f1ad50", "#9e531d", 3);
        g.drawRoundRect(8, 27, width-16, h-15, 72,78,64,78, "#ffe2a1", "#fffbe4", 4);
        g.drawRoundRect(13, 33, width-26, h-29, 68,72,60,72, CARD.cream);
        leaves(g, width-55, 31, 1);
        leaves(g, width-53, height-13, 1);
        this.pointer.visible = false;
        return textEnd + (coins ? coinHeight + actionGap : 0);
    }

    clearPointer() { this.pointer.visible = false; }

    pointAt(center: number, top: number, bottom: number) {
        const card = this.parent, above = card.y + card.height <= top;
        const gap = above ? top - card.y - card.height : card.y - bottom;
        this.pointer.visible = gap >= 22;
        if (!this.pointer.visible) return;
        const x = Math.max(78, Math.min(card.width - 78, center - card.x));
        const overPortrait = !above && x < this.figure.x + this.figure.width;
        this.pointer.pos(x, above ? card.height - 3 : overPortrait ? this.portraitY + 4 : 24);
        this.pointer.scaleY = above ? 1 : -1;
        // 边缘按钮的中心在圆角以外，根部留在纸面，尖端单独对齐。避免整块斜切后指角缩短或指反。
        const offset = Math.round(center - card.x - x);
        if (offset === this.tipOffset) return;
        this.tipOffset = offset;
        const tail = this.pointer.graphics;
        tail.clear();
        tail.drawPoly(0, 0, [-23,-4, offset,21, 23,-4], "#efae52");
        tail.drawLines(0, 0, [-23,-2, offset,21, 23,-2], CARD.edge, 4);
        tail.drawPoly(0, 0, [-22,-10, offset*.75,13, 22,-10], CARD.cream);
    }

    advance(delta: number, halo: Laya.Sprite, opacity = 1) {
        this.elapsed += delta;
        const t = Math.min(1, this.elapsed / .22), rise = 1 - t;
        const scale = 1 - .065 * rise * rise + .018 * Math.sin(t * Math.PI);
        this.paper.scale(scale, scale).pos((1-scale)*this.parent.width/2, (1-scale)*this.parent.height/2);
        this.parent.alpha = (.65 + .35*t) * opacity;
        this.figure.y = this.portraitY + 16 * rise * rise;
        this.eyelids.visible = this.elapsed % 3.6 > 3.48;
        halo.alpha = (.85 + .15 * Math.cos(this.elapsed * 5)) * opacity;
    }
}

/** 优先整张卡放在热点外。空间紧时先让出边距，再使用热点上下较宽的一侧。 */
function guideCardBeside(layout: GameLayout, height: number, top: number, bottom: number) {
    const last = layout.safeBottom - height, above = top - height;
    if (above - CARD.gap >= layout.safeTop) return above - CARD.gap;
    if (bottom + CARD.gap <= last) return bottom + CARD.gap;
    if (above >= layout.safeTop) return layout.safeTop;
    if (bottom <= last) return last;
    return top - layout.safeTop >= layout.safeBottom - bottom ? layout.safeTop : last;
}

/** 仅在热点换位时重画遮罩，光圈以独立节点呼吸，点击区域仍由原控件决定。 */
function drawGuideSpotlight(g: Laya.Graphics, halo: Laya.Graphics, width: number, height: number,
    left: number, top: number, right: number, bottom: number, round: boolean) {
    g.clear();
    halo.clear();
    const w = right-left, h = bottom-top;
    g.drawRect(0, 0, width, top, SPOT.shade);
    g.drawRect(0, bottom, width, height - bottom, SPOT.shade);
    g.drawRect(0, top, left, h, SPOT.shade);
    g.drawRect(right, top, width - right, h, SPOT.shade);
    const radius = Math.min(w/2, h/2, round ? Infinity : 21);
    // 按圆弧补齐四个角，避免圆钮周围露出一个亮方块。
    for (const dx of [-1,1]) for (const dy of [-1,1]) {
        const arc = [0,0];
        for (let i=0; i<=12; i++) {
            const angle = i * Math.PI / 24;
            arc.push(dx*radius*(1-Math.cos(angle)), dy*radius*(1-Math.sin(angle)));
        }
        g.drawPoly(dx>0 ? left : right, dy>0 ? top : bottom, arc, SPOT.shade);
    }
    for (const [stroke, weight] of [["rgba(255,167,0,.20)", 17], ["rgba(255,188,10,.48)", 9], ["#ffdb49", 5], ["#fffbd5", 2.5]] as const) {
        if (round) halo.drawCircle(left+w/2, top+h/2, radius, null, stroke, weight);
        else halo.drawRoundRect(left,top,w,h,radius,radius,radius,radius,null,stroke,weight);
    }
    for (const dir of [-1,1]) {
        const x = left + w/2 + dir * (w/2 - radius*.29), y = top + h/2 + dir * (h/2 - radius*.29);
        halo.drawPoly(x,y,[0,-14,3,-3,11,0,3,3,0,14,-3,3,-11,0,-3,-3],"#fffce1","#ffca39",1.5);
    }
}

export class StarterGuide {
    readonly node = new Laya.Sprite();
    readonly spotlight = new Laya.Sprite();
    private readonly halo = this.spotlight.addChild(new Laya.Sprite());
    private dialogue?: GuideDialogue;
    private topLeft = new Laya.Point();
    private bottomRight = new Laya.Point();
    private cutout = "";
    private seen: number | null = null;
    private activeWave = 0;
    private instruction?: string;
    private remaining = 0;

    constructor(private storage: StoragePort, _art: SpriteFrames, private ui: UiWidgets,
        private lessons: readonly { text: string; coins?: string }[] = STARTER_LESSONS, private key = KEY) {
        this.node.name = "ZhizhuoStarterGuide";
        this.node.mouseEnabled = true;
        this.node.mouseThrough = true;
        this.node.visible = false;
        this.halo.mouseEnabled = false;
        this.spotlight.name = "ZhizhuoSpotlight";
        this.spotlight.mouseEnabled = false;
        this.spotlight.visible = false;
    }

    hide() {
        if (!this.node.visible) return;
        this.node.visible = false;
        this.spotlight.visible = false;
        this.node.destroyChildren();
        this.dialogue = undefined;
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

    /** 每个可点击步骤沿用同一卡片，确认和成功操作都沿用该功能的引导记录。 */
    follow(copy: string | undefined, layout: GameLayout, target?: Laya.Sprite, seconds = 0, visualDelta = seconds) {
        const instruction = this.completed ? undefined : copy;
        if (this.instruction !== instruction) {
            this.hide();
            this.instruction = instruction;
            if (instruction) this.show(1, instruction);
        }
        if (!this.node.visible) return;
        this.layoutCard(layout, target);
        // 主界面到时仅收起，不代替操作或主动跳过。指向面板内按钮时沿用原来的跟随方式。
        this.dialogue!.advance(visualDelta, this.halo, Math.min(1, this.remaining / .18));
        this.remaining -= seconds;
        if (this.remaining <= 0) this.hide();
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
        if (!this.node.visible && wave > this.readSeen()) this.show(wave);
        if (!this.node.visible) return;
        this.layoutCard(layout, target);
        this.dialogue!.advance(seconds, this.halo, Math.min(1, this.remaining / .18));
        this.remaining -= seconds;
        // 只在可阅读的展示时长走完或主动确认时记为已读，提前离开下次仍可看到。
        if (this.remaining <= 0) { this.saveSeen(wave); this.hide(); }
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
        const x = (root.width - this.node.width) / 2;
        const last = layout.safeBottom - this.node.height;
        const y = Math.max(layout.safeTop, Math.min(last, layout.footerTop - this.node.height - CARD.gap));
        this.node.pos(x, y);
        this.spotlight.visible = false;
        if (!target?.visible) return this.dialogue!.clearPointer();
        target.localToGlobal(this.topLeft.setTo(0, 0), false, root);
        target.localToGlobal(this.bottomRight.setTo(target.width, target.height), false, root);
        const left = Math.max(0, this.topLeft.x - SPOT.inset), top = Math.max(0, this.topLeft.y - SPOT.inset);
        const right = Math.min(root.width, this.bottomRight.x + SPOT.inset), bottom = Math.min(root.height, this.bottomRight.y + SPOT.inset);
        if (right <= left || bottom <= top) return this.dialogue!.clearPointer();
        // 额外槽提示和首次装配都要让出按钮上方的战技名与效果。
        const aboveAction = target.name.startsWith("TacticEquip:") ? top - 84 : top;
        this.node.y = guideCardBeside(layout, this.node.height, aboveAction, bottom);
        this.dialogue!.pointAt((left+right)/2, top, bottom);
        this.spotlight.visible = true;
        const round = target.name === "button:开始守村";
        const bounds = [root.width, root.height, left, top, right, bottom, round].join(",");
        if (bounds === this.cutout) return;
        this.cutout = bounds;
        drawGuideSpotlight(this.spotlight.graphics, this.halo.graphics, root.width, root.height, left, top, right, bottom, round);
    }

    private saveSeen(wave: number) {
        this.seen = wave;
        try { this.storage.write(this.key, String(wave)); }
        catch (error) { console.warn("[智卓引导] 无法保存查看记录", error); }
    }

    private show(wave: number, instruction?: string) {
        const { actionWidth, actionHeight } = CARD;
        this.dialogue = new GuideDialogue(this.node, this.ui, false);
        const lesson = this.lessons[wave-1];
        const actionTop = this.dialogue.layout(instruction ?? lesson.text, undefined, lesson.coins);
        const actionX = this.dialogue.textCenter - actionWidth / 2;
        const button = this.ui.button(this.node, "知道了", actionX, actionTop, actionWidth, () => {
            if (wave > this.readSeen()) this.saveSeen(wave);
            this.hide();
        }, C.green, actionHeight);
        const face = button.getChildByName("buttonFace") as Laya.Sprite;
        const g = face.graphics;
        g.clear();
        g.drawRoundRect(3,6,198,72,36,36,36,36,"#57890d","#335101",3);
        g.drawRoundRect(6,7,192,62,31,31,31,31,"#74b20e","#b4dc42",3);
        g.drawRoundRect(22,10,160,21,12,12,10,10,"#92c729");
        g.drawCircle(25,23,5,"#edffa6");
        const text = face.getChildByName("buttonText") as Laya.Text;
        text.fontSize = 35; text.color = "#fff5d5"; text.strokeColor = "#365e08"; text.stroke = 3;
        this.activeWave = wave;
        this.remaining = READING_SECONDS;
        this.node.visible = true;
    }
}

/** 强引导默认只代理当前按钮，选人时把一个名单视口交给原生触摸。 */
export class OpeningGuide extends Laya.Sprite {
    private shade = new Laya.Sprite();
    private halo = this.shade.addChild(new Laya.Sprite());
    private tap = new Laya.Sprite();
    private fullScreen = new Laya.Rectangle();
    private listArea?: Laya.HitArea;
    private listInput = false;
    private note = new Laya.Sprite();
    private dialogue: GuideDialogue;
    private copy = "";
    private target?: Laya.Sprite;
    private activate?: () => void;
    private pressed = new Set<number>();
    private cutout = "";

    constructor(_art: SpriteFrames, ui: UiWidgets) {
        super();
        this.name = "OpeningGuide";
        this.mouseEnabled = true;
        this.stackingRoot = true;
        this.visible = false;
        this.halo.mouseEnabled = this.shade.mouseEnabled = false;
        this.addChild(this.shade);
        this.hitArea = this.fullScreen;
        this.tap.name = "OpeningGuideTarget";
        this.tap.hitArea = new Laya.Rectangle();
        this.tap.mouseEnabled = true;
        this.addChild(this.tap);
        this.note.name = "OpeningGuideNote";
        this.note.mouseEnabled = false;
        this.dialogue = new GuideDialogue(this.note, ui, true);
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
        this.copy = "";
        this.pressed.clear();
        this.target = this.activate = undefined;
    }

    show(layout: GameLayout, copy = "", target?: Laya.Sprite, interaction?: { activate?: () => void; listViewport?: boolean; stage?: string }) {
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
            this.halo.visible = open;
            if (open) {
                drawGuideSpotlight(graphics, this.halo.graphics, root.width, root.height, left, top, right, bottom, false);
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
        if (this.copy !== copy) {
            this.copy = copy;
            this.dialogue.layout(copy, interaction?.stage);
        }
        const lastRow = layout.safeBottom - this.note.height;
        const roster = target?.name === "HeroCombineAction" || target?.name === "HeroLineupAction" || target?.name === "HeroRosterDone";
        const details = roster || target?.name === "CardDrawDone" ||
            target?.name === "button:确认抽卡" || target?.name === "button:确认合成" ? target.parent as Laya.Sprite : undefined;
        const belowDetails = details ? root.globalToLocal(details.localToGlobal(new Laya.Point(0, details.height))).y + CARD.gap : layout.safeBottom;
        const aboveDetails = details ? root.globalToLocal(details.localToGlobal(new Laya.Point())).y - this.note.height - CARD.gap : -Infinity;
        // 名册和战技卡册的固定操作栏上方都留出摘要。战技页下方空间足够时优先放到按钮下。
        const tactic = target?.name.startsWith("TacticEquip:");
        const aboveAction = roster || tactic ? top - 84 : top;
        const belowTactic = tactic && bottom + CARD.gap <= lastRow;
        // 首抽短屏无法整张避开时，借用标题区域，保留三项奖励和底部操作。
        const y = belowDetails >= layout.safeTop && belowDetails <= lastRow ? belowDetails
            : aboveDetails >= layout.safeTop && aboveDetails <= lastRow ? aboveDetails
            : target?.name === "CardDrawDone" ? layout.safeTop
            : belowTactic ? bottom + CARD.gap
            : open ? guideCardBeside(layout, this.note.height, aboveAction, bottom) : lastRow;
        this.note.pos((root.width - this.note.width) / 2, y);
        if (open) this.dialogue.pointAt((left+right)/2, top, bottom);
        else this.dialogue.clearPointer();
    }

    advance(delta: number) {
        if (this.note.visible) this.dialogue.advance(delta, this.halo);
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
