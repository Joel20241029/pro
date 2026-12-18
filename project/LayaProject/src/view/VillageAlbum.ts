import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import type { GameState, HeroChoice } from "../game/GameState";
import { heroInfoUnlocked } from "../game/HeroCollection";
import type { GameLayout } from "./GameLayout";
import { DECLARATIONS, REUNION_LINES, revealReunionLines } from "./HeroPhotoReveal";
import { SummerPhoto } from "./SummerPhoto";
import { drawTintedFrame, SpriteFrames } from "./SpriteFrames";
import { UiWidgets } from "./UiWidgets";
import { C } from "./UiTheme";
import { SUMMER_FRIENDS } from "./config/SummerShotConfig";
import { WORLD_ART } from "./config/WorldArtConfig";
import { VILLAGE_FENCE } from "./config/VillageSceneConfig";
import type { layoutVillage } from "./VillageScene";

// 村牌下有 56 逻辑像素空隙。相框在两根石柱间居中，微光每七秒经过一次，独立于静态缩略图。
const FRAME = { width: 74, height: 52, period: 7, sweep: .74 } as const;
// 只供玩家主动翻看照片时使用。按已归来人数选题字，未归来的位置不透露身份。
const WAITING = ["老友还在回家的路上。", "再等等，一定会回来的。", "智卓一直留着这个位置。", "也许明天就能重逢了。"];
const MEMORIES = [
    [1, "村口的灯亮着，我等你们回来。"], [4, "终于，又有人陪我守夜了。"],
    [8, "村子里，渐渐有了当年的热闹。"], [12, "那些熟悉的笑声，一个个都回来了。"]
] as const;

export class VillagePhotoFrame {
    readonly node = new Laya.Sprite();
    private mount = this.node.addChild(new Laya.Sprite());
    private glint = this.node.addChild(new Laya.Sprite());
    private elapsed = 0;
    private faces = "";

    constructor(private art: SpriteFrames, ui: UiWidgets, open: () => void) {
        const sign = WORLD_ART.villageSign;
        this.node.name = "VillagePhotoSign";
        this.node.size(sign.width, sign.height + sign.fenceGap);
        this.node.pivot(sign.width / 2, this.node.height);
        this.node.visible = false;
        ui.bindClick(this.node, open);
        const { width: w, height: h } = FRAME;
        this.mount.pos((sign.width - w) / 2, sign.height + 2);
        this.mount.mouseEnabled = this.glint.mouseEnabled = false;
        const g = this.mount.graphics;
        g.drawRect(0, 3, w, h, "#492313");
        g.drawRect(0, 0, w, h, "#874217", "#461b0c", 2);
        g.drawPoly(1, 1, [0,0,w-2,0,w-6,4,4,4,4,h-6,0,h-2], "#cd8036");
        g.drawLine(3, h-3, w-3, h-3, "#af6321", 1);
        g.drawLine(2, 1, w-3, 1, "#f9c46a", 1);
        for (const x of [9, w - 9]) {
            g.drawLine(x, -4, x, 3, "#643412", 4);
            g.drawCircle(x, 2, 1.7, "#ffdd88");
        }
        this.glint.visible = false;
        this.glint.graphics.drawPoly(0, 0, [0,-9,2,-2,8,0,2,2,0,9,-2,2,-8,0,-2,-2], "#fff6b7");
    }
    sync(state: GameState, scene: ReturnType<typeof layoutVillage>) {
        const rail = scene.props.find(p => p.id === VILLAGE_FENCE.west)!;
        this.node.pos(rail.displayX, rail.y).scale(rail.displayScale, rail.displayScale);
        const faces = HERO_CARD_ROSTER.filter(h => heroInfoUnlocked(state, h.actorId));
        const key = faces.map(h => h.actorId).join(",");
        if (key === this.faces && this.mount.numChildren) return;
        this.faces = key;
        this.mount.destroyChildren();
        const gold = faces.length === HERO_CARD_ROSTER.length;
        const print = this.mount.addChild(new Laya.Sprite());
        print.graphics.drawRect(4, 4, 66, 44, "#ffedbf", gold ? "#ffdb52" : "#57280e", gold ? 3 : 1);
        const photo = print.addChild(new SummerPhoto(this.art, { state }));
        photo.pos(FRAME.width / 2, FRAME.height / 2);
        photo.scale(.074, .068);
        // 仅缓存小画幅，不缓存大图或动态微光。变更解锁名单时才重建拼片。
        print.cacheAs = "bitmap";
    }
    advance(delta: number) {
        this.elapsed = (this.elapsed + delta) % FRAME.period;
        const u = this.elapsed / FRAME.sweep;
        this.glint.visible = u < 1;
        if (this.glint.visible) {
            this.glint.pos(this.mount.x + 4 + (FRAME.width - 8) * u, this.mount.y + 1);
            this.glint.alpha = Math.sin(Math.PI * u);
        }
    }
}

// 使用与显影镜头一致的母图坐标。相邻脸部中心最近约 106 像素，重叠处按最近中心选择。
export function albumFaceAt(x: number, y: number) {
    let nearest: HeroChoice | undefined, distance = 68 * 68;
    for (const {actorId} of HERO_CARD_ROSTER) {
        const face = SUMMER_FRIENDS[actorId];
        const d = (face.x - x) ** 2 + (face.y - y) ** 2;
        if (d < distance) { distance = d; nearest = actorId; }
    }
    return nearest;
}

/** 村口只读合照。独立镜头不写合成事件、上阵、存档或战斗随机流。 */
export class VillageAlbum {
    readonly node = new Laya.Sprite();
    private desk = this.node.addChild(new Laya.Sprite());
    private page = this.node.addChild(new Laya.Sprite());
    private viewport = this.page.addChild(new Laya.Sprite());
    private camera = this.viewport.addChild(new Laya.Sprite());
    private paper = this.camera.addChild(new SummerPhoto(this.art, { state: this.state }));
    private focus = this.paper.addChild(new Laya.Sprite());
    private captions = this.page.addChild(new Laya.Sprite());
    private back: Laya.Sprite;
    private replay?: Laya.Sprite;
    private selected?: HeroChoice;
    private zoom = 0;
    private target?: HeroChoice;
    private ending?: number;
    private lines: Laya.Text[] = [];
    private count = HERO_CARD_ROSTER.filter(h => heroInfoUnlocked(this.state, h.actorId)).length;
    private complete = this.count === HERO_CARD_ROSTER.length;

    constructor(private art: SpriteFrames, private ui: UiWidgets, private state: GameState,
        close: () => void, replay?: () => void) {
        this.node.name = "VillageAlbum";
        this.node.stackingRoot = true;
        this.node.zIndex = 9;
        this.node.mouseEnabled = true;
        for (const key of ["desk", "shade"])
            drawTintedFrame(this.desk.graphics, art.get("prologue_" + key), -360, -640, 720, 1280, "#ffffff");
        drawTintedFrame(this.camera.graphics, art.get("prologue_shadow"), -483, -363, 980, 763, "#ffffff");
        // 拉近边缘人物时裁在照片区内，保留标题和宣言的阅读空间。
        this.viewport.pos(-349, -352);
        this.viewport.scrollRect = new Laya.Rectangle(0, 0, 698, 540);
        this.camera.pos(349, 270);
        this.camera.scale(.76, .76);
        this.camera.rotation = -3;
        this.camera.hitArea = new Laya.Rectangle(-434, -321, 868, 642);
        this.ui.bindClick(this.camera, event => {
            if (this.ending !== undefined || this.zoom > 0 && !this.selected) return;
            if (this.selected) { this.overview(); return; }
            const at = this.paper.globalToLocal(new Laya.Point(event.stageX, event.stageY));
            const id = albumFaceAt(at.x, at.y);
            if (id) this.inspect(id);
        });
        const header = this.page.addChild(new Laya.Sprite()).size(620, 136).pos(-310, -493);
        this.ui.ribbon(header, "那年夏天", 76, "ui_pin_daisy");
        this.back = ui.button(this.page, "返回村庄", -118, 405, 236, () => {
            if (!this.back.visible) return;
            if (this.selected || this.ending !== undefined) this.overview();
            else close();
        }, C.gold);
        if (this.complete && replay) {
            this.replay = ui.button(this.page, "重温那年夏天", -145, 405, 290, replay, C.green);
        }
        this.overview();
    }

    private label(text: string, y: number, size: number, gold = false, parent = this.captions) {
        const label = this.ui.label(parent, text, -340, y, 680, size, gold ? "#ffe19a" : "#fff5de", gold, 58);
        label.align = "center";
        label.strokeColor = "#391909";
        label.stroke = 3;
        label.wordWrap = false;
        label.overflow = Laya.Text.SHRINK;
        return label;
    }
    private overview() {
        this.selected = undefined;
        this.ending = undefined;
        this.lines = [];
        this.captions.destroyChildren();
        const copy = !this.count ? "老兄弟们，还能再聚一回吗？" : this.complete ? "那年嫌挤的地方，今天一个人也没少。" :
            MEMORIES.find(([max]) => this.count <= max)?.[1] ?? "再挤一挤，还有老友没回来呢。";
        this.label("已归来  " + this.count + " / " + HERO_CARD_ROSTER.length + " 人", 193, 36, true);
        this.label(copy, 255, 30);
        this.label("轻点照片中的老友，重温归村宣言", 323, 25).alpha = .84;
        this.controls(false);
    }
    private controls(detail: boolean) {
        const both = !detail && !!this.replay;
        this.back.visible = true;
        this.back.x = both ? 35 : -118;
        const face = this.back.getChildByName("buttonFace") as Laya.Sprite;
        (face.getChildByName("buttonText") as Laya.Text).text = detail ? "回看合照" : "返回村庄";
        if (this.replay) {
            this.replay.visible = both;
            this.replay.x = -280;
        }
    }
    private inspect(id: HeroChoice) {
        this.selected = id;
        this.captions.destroyChildren();
        this.controls(true);
        if (!heroInfoUnlocked(this.state, id)) {
            this.label(WAITING[Math.floor(Math.random() * WAITING.length)], 224, 32, true);
            this.label("轻点照片回到合照", 303, 26);
            return;
        }
        this.target = id;
        const g = this.focus.graphics;
        g.clear();
        g.drawRect(-410, -298, 820, 546, "rgba(35,13,0,0.32)");
        drawTintedFrame(g, this.art.get("prologue_friend_" + SUMMER_FRIENDS[id].key), -434, -320.5, 868, 641, "#ffffff");
        this.label(HERO_CARD_ROSTER.find(h => h.actorId === id)!.name, 193, 36, true);
        this.label(DECLARATIONS[id][0], 247, 30);
        this.label(DECLARATIONS[id][1], 295, 32, true);
        if (!this.state.heroCards!.living[id])
            this.label("有些人离开了，却从未走出这张照片。", 346, 25);
    }
    showReunion() {
        this.ending = 0;
        this.captions.destroyChildren();
        this.controls(true);
        this.back.visible = false;
        this.lines = REUNION_LINES.map((text, index) => this.label(text, 197 + index * 59, index === 2 ? 34 : 30, index === 2));
        for (const line of this.lines) line.alpha = 0;
    }
    resize(layout: GameLayout) {
        const scale = Math.min(1, (layout.safeBottom - layout.safeTop) / 1010);
        this.node.size(720, layout.height);
        this.node.hitArea = new Laya.Rectangle(0, 0, 720, layout.height);
        this.desk.pos(360, layout.height / 2).scale(1, layout.height / 1280);
        this.page.pos(360, (layout.safeTop + layout.safeBottom) / 2).scale(scale, scale);
    }
    advance(delta: number) {
        if (this.ending !== undefined && !this.back.visible) {
            this.ending += delta;
            this.back.visible = revealReunionLines(this.lines, this.ending);
        }
        if (!this.target || this.zoom === (this.selected ? 1 : 0)) return;
        const face = SUMMER_FRIENDS[this.target];
        this.zoom = Math.max(0, Math.min(1, this.zoom + (this.selected ? 1 : -1) * delta / .3));
        const t = this.zoom * this.zoom * (3 - 2 * this.zoom);
        // 近景只取相纸内部，限制边缘人物的偏移，避免下沿手写题字被裁成半行。
        const scale = .76 + .70 * t;
        const x = Math.max(-226, Math.min(226, -face.x * scale));
        const y = Math.max(-70, Math.min(136, -face.y * scale));
        this.camera.scale(scale, scale);
        this.camera.rotation = -3 * (1 - t);
        this.camera.pos(349 + x * t, 270 + y * t);
        this.focus.alpha = t;
        if (!this.zoom) this.target = undefined;
    }
}
