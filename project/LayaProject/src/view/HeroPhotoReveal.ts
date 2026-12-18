import type { HeroDrawCue } from "../config/AudioConfig";
import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import type { GameState, HeroChoice } from "../game/GameState";
import { heroInfoUnlocked } from "../game/HeroCollection";
import type { GameLayout } from "./GameLayout";
import { drawTintedFrame, SpriteFrames } from "./SpriteFrames";
import { SummerPhoto } from "./SummerPhoto";
import { SUMMER_FRIENDS } from "./config/SummerShotConfig";

// 正式解锁和预览沿用原分镜秒数。wide 是合照停稳、允许点按的时刻，原有淡出时长从点按起算。
const SHOT = { cue: 1.06, focused: 1.48, pullBack: 1.82, wide: 2.53, fade: .23 };
// 集齐时先让玩家读完个人宣言。点击后用前台秒数控制题字停顿，末句显完才重新接受点击。
const REUNION = { pause: 1.08, ready: 1.55 };
// 末位英雄首合和村牌回放共同回应开场问话，不因重温改变显影进度。
export const REUNION_LINES = ["那年照相，咱们还嫌挤。", "这一次，谁也不嫌挤了。", "智卓，你看，兄弟们都回来了。"] as const;
export function revealReunionLines(lines: Laya.Text[], elapsed: number) {
    lines[0].alpha = ease(elapsed, SHOT.fade, .57);
    lines[1].alpha = ease(elapsed, .48, .82);
    lines[2].alpha = ease(elapsed, REUNION.pause, REUNION.ready);
    return elapsed >= REUNION.ready;
}

// 每位老友对开场问话的回应。按语气分两行，第二行在镜头拉回时以暖金色强调。
export const DECLARATIONS: Record<HeroChoice, readonly [string, string]> = {
    "Hero:zhizhuo": ["兄弟们，村口我先守着。", "等你们回来，咱们再挤一回！"],
    "Hero:delivery": ["跑了这么多年，最熟的还是回村这条路。", "智卓，我回来了！"],
    "Hero:songlei": ["智卓，手都抖成这样了，还说不累？", "听大夫的，今晚换我守。"],
    "Hero:zhaoliang": ["智卓，听见这轮子声了吗？", "往旁边挪挪，我还坐你边上。"],
    "Hero:ernan": ["那年逃荒，是这儿给了我一个家。", "如今，换我来守这个家！"],
    "Hero:zhaiyi": ["小时候，你们总把我护在身后。", "智卓，这回你站我身后！"],
    "Hero:erbai": ["智卓，这事儿我得跟你说道说道。", "大伙儿的家，凭啥你一个人扛？"],
    "Hero:xuchao": ["智卓，回头看看！", "你喊了我一个，回来了俩！"],
    "Hero:longlong": ["智卓，咱们一定得赢。", "我还想看全村人，再跳一次舞！"],
    "Hero:zhoubo": ["智卓，要是我变了模样，你别怕。", "护着你的，还是当年那个我。"],
    "Hero:mingbo": ["智卓，这回我把全部家当都押上了。", "我押咱们赢！"],
    "Hero:mengzhaoyi": ["智卓，咱俩可说好了。", "明早那第一声鸡叫，得一起听！"],
    "Hero:handa": ["智卓，往后不用再怕天黑了。", "越是黑夜，我越能护你周全！"],
    "Hero:maguocheng": ["报告村长，保安队长马国成归队！", "您这班岗，站得够久了。"],
    "Hero:caodazhuang": ["智卓，把腰杆挺直了！", "咱哥俩的腰，跳舞能弯，认输可不行！"],
    "Hero:erjie": ["智卓，还记得谁教你攥拳头吗？", "这回换二姐站你前头！"],
    "Hero:sibeier": ["这些年，我一直祈祷你平安。", "后来我想，还是回来陪你吧。"]
};
function ease(time: number, from: number, to: number) {
    const u = Math.max(0, Math.min(1, (time - from) / (to - from)));
    return u * u * (3 - 2 * u);
}

/** 演出只读取已提交的英雄代数，不改变收集、寿命和上阵规则。 */
export class HeroPhotoReveal {
    readonly node = new Laya.Sprite();
    private elapsed = 0;
    private readyTouch: number | null = null;
    private fadeElapsed?: number;
    private height = 0;
    private photoY = 0;
    private scale = 1;
    private desk = this.node.addChild(new Laya.Sprite());
    private vignette = this.node.addChild(new Laya.Sprite());
    private camera = this.node.addChild(new Laya.Sprite());
    private paper = this.camera.addChild(new SummerPhoto(this.art, { state: this.state, id: this.id }));
    private focus = SUMMER_FRIENDS[this.id];
    private sun = this.paper.addChild(new Laya.Sprite());
    private sweep = this.paper.addChild(new Laya.Sprite());
    private shine = this.sweep.addChild(new Laya.Sprite());
    private sparks = this.paper.addChild(new Laya.Sprite());
    private caption = this.node.addChild(new Laya.Sprite());
    private personal = this.caption.addChild(new Laya.Sprite());
    private first: Laya.Text;
    private second: Laya.Text;
    private reunion?: Laya.Text[];
    private reunionElapsed?: number;
    private prompt = this.caption.addChild(new Laya.Text());

    constructor(private art: SpriteFrames, private state: GameState, private id: HeroChoice,
        private sound?: (cue: HeroDrawCue | null) => void, preview?: boolean) {
        this.node.name = "HeroPhotoReveal";
        this.node.stackingRoot = true;
        this.node.zIndex = 10;
        this.node.mouseEnabled = true;
        // 只有停稳后新按下的手指能关闭合照。提前按住再松开、退场中连点都不触发返回。
        this.node.on(Laya.Event.MOUSE_DOWN, this, (event: Laya.Event) => {
            if (this.node.visible && this.prompt.visible && this.fadeElapsed === undefined)
                this.readyTouch = event.touchId;
        });
        this.node.on(Laya.Event.MOUSE_OUT, this, () => { this.readyTouch = null; });
        this.node.on(Laya.Event.CLICK, this, (event: Laya.Event) => {
            event.stopPropagation();
            if (!this.node.visible || this.readyTouch === null || this.readyTouch !== event.touchId) return;
            this.readyTouch = null;
            if (this.reunion && this.reunionElapsed === undefined) {
                this.reunionElapsed = 0;
                this.prompt.visible = false;
                return;
            }
            this.fadeElapsed = 0;
        });
        const frame = (sprite: Laya.Sprite, name: string, w: number, h: number, x = 0, y = 0) =>
            drawTintedFrame(sprite.graphics, art.get("prologue_" + name), x - w / 2, y - h / 2, w, h, "#ffffff");
        frame(this.desk, "desk", 720, 1280);
        frame(this.vignette, "shade", 720, 1280);
        frame(this.camera, "shadow", 980, 763, 7, 18);
        const { x, y } = this.focus;
        frame(this.sun, "sun", 460, 460, x, y);
        this.sweep.pos(-410, -298);
        this.sweep.scrollRect = new Laya.Rectangle(0, 0, 820, 545);
        // 开场横扫整张相纸的反光上下没有羽化。人物局部扫光用同图集的径向柔光，避免推近时显出矩形边。
        frame(this.shine, "sun", 92, 267);
        this.shine.rotation = 16;
        const title = this.personal.addChild(new Laya.Text());
        title.text = HERO_CARD_ROSTER.find(hero => hero.actorId === this.id)!.name;
        title.fontSize = 39;
        title.bold = true;
        title.color = "#ffe4a8";
        title.strokeColor = "#54210c";
        title.stroke = 4;
        title.align = title.valign = "center";
        title.size(600, 70);
        title.pos(-300, -35);
        const line = (parent: Laya.Sprite, text: string, y: number, accent: boolean) => {
            const label = parent.addChild(new Laya.Text());
            label.text = text;
            label.fontSize = accent ? 32 : 30;
            label.bold = accent;
            label.color = accent ? "#ffe19a" : "#fff5de";
            label.strokeColor = "#391909";
            label.stroke = 3;
            label.align = label.valign = "center";
            label.size(672, 46);
            label.pos(-336, y);
            return label;
        };
        const [first, second] = DECLARATIONS[id];
        this.first = line(this.personal, first, 38, false);
        this.second = line(this.personal, second, 86, true);
        // 正式演出仅由首合成功触发，和照片一样按历代解锁记录计算，寿终不会丢失席位。
        if (!preview && HERO_CARD_ROSTER.every(hero => heroInfoUnlocked(state, hero.actorId))) {
            this.reunion = [
                line(this.caption, REUNION_LINES[0], -24, false),
                line(this.caption, REUNION_LINES[1], 26, false),
                line(this.caption, REUNION_LINES[2], 86, true)
            ];
            for (const label of this.reunion) label.alpha = 0;
        }
        this.prompt.text = "轻点继续";
        this.prompt.fontSize = 28;
        this.prompt.color = "#fff0d0";
        this.prompt.strokeColor = "#381b0f";
        this.prompt.stroke = 3;
        this.prompt.align = this.prompt.valign = "center";
        this.prompt.size(360, 52);
        this.prompt.pos(-180, 164);
        this.prompt.alpha = .8;
        this.prompt.visible = false;
        const end = title.textWidth / 2 + 24;
        for (const side of [-1, 1]) {
            const g = this.personal.graphics;
            g.drawPoly(side * end, 0, [0,-6,4,0,0,6,-4,0], "#ffd990");
            g.drawLine(side * (end + 10), 0, side * (end + 64), 0, "#f4be77", 2);
        }
    }
    resize(layout: GameLayout) {
        this.readyTouch = null;
        this.height = layout.height;
        this.scale = Math.min(1, (layout.safeBottom - layout.safeTop) / 1100);
        // 合照中心到提示底边共 326 + 216，另给底部留 24；短屏整体上移，避免挤压行距。
        this.photoY = Math.min(this.height * .435, layout.safeBottom - 566 * this.scale);
        this.node.size(720, this.height);
        this.node.hitArea = new Laya.Rectangle(0, 0, 720, this.height);
        this.desk.pos(360, this.height / 2);
        this.vignette.pos(360, this.height / 2);
        this.vignette.scale(1, this.height / 1280);
        this.paint();
    }
    advance(delta: number) {
        if (this.fadeElapsed !== undefined) {
            this.fadeElapsed += delta;
            this.node.alpha = 1 - ease(this.fadeElapsed, 0, SHOT.fade);
            return this.fadeElapsed >= SHOT.fade;
        }
        if (this.reunionElapsed !== undefined) {
            if (this.reunionElapsed < REUNION.ready) {
                this.reunionElapsed = Math.min(REUNION.ready, this.reunionElapsed + delta);
                this.paint();
            }
            return false;
        }
        if (this.elapsed >= SHOT.wide) return false;
        const before = this.elapsed;
        this.elapsed = Math.min(SHOT.wide, this.elapsed + delta);
        if (before < SHOT.cue && this.elapsed >= SHOT.cue) this.sound?.("reveal");
        this.paint();
        return false;
    }
    private paint() {
        const t = this.elapsed, { x, y } = this.focus;
        const enter = ease(t, 0, .33), pull = ease(t, SHOT.pullBack, SHOT.wide);
        const close = ease(t, .31, 1.05) - pull;
        const reveal = ease(t, .72, SHOT.focused);
        const zoom = this.scale * (.74 + .97 * close - .10 * (1 - enter));
        const light = ease(t, .6, 1.04) - ease(t, 1.08, 1.75);
        this.prompt.visible = t >= SHOT.wide;
        this.desk.scale(1 + .08 * close, this.height / 1280 * (1 + .08 * close));
        this.camera.alpha = enter;
        this.camera.scale(zoom, zoom);
        this.camera.rotation = -3.4 * (1 - close) - 4 * (1 - enter);
        // 两侧人物保留一点环境，避免把相纸大半推到屏幕外。拉远后回到同一中心锚点。
        this.camera.pos(360 - x * zoom * .8 * close, this.photoY + (1 - enter) * 98 - y * zoom * .87 * close);
        this.paper.developing.alpha = reveal;
        this.sun.alpha = light;
        this.shine.pos(410 + x - 182 + 364 * ease(t, .63, 1.51), 298 + y);
        this.shine.alpha = .9 * light;
        this.caption.alpha = ease(t, SHOT.pullBack, 2.12);
        this.first.alpha = ease(t, 2, 2.33);
        this.second.alpha = ease(t, 2.2, SHOT.wide);
        this.caption.scale(this.scale, this.scale);
        this.caption.pos(360, this.photoY + (326 + 20 * (1 - pull)) * this.scale);
        if (this.reunion && this.reunionElapsed !== undefined) {
            const u = this.reunionElapsed;
            this.personal.alpha = 1 - ease(u, 0, SHOT.fade);
            // 原光斑绘在人物坐标，放大后移回相纸中心，不随最后一位英雄的位置偏移。
            this.sun.pos(-2 * x, -2 * y);
            this.sun.scale(2, 2);
            this.sun.alpha = .32 * (ease(u, 0, .4) - ease(u, .4, 1));
            this.prompt.visible = revealReunionLines(this.reunion, u);
        }
        const g = this.sparks.graphics;
        g.clear();
        const glitter = this.art.get("prologue_spark");
        for (let i = 0; i < 14; i++) {
            const u = ease(t, .89 + i % 4 * .075, 1.78 + i % 3 * .14);
            if (u <= 0 || u >= 1) continue;
            const angle = i * 2.4, r = 38 + 64 * u;
            const px = x + Math.cos(angle) * r, py = y + Math.sin(angle) * r * .79 - 21 * u;
            const a = Math.sin(u * Math.PI), size = a * (i % 3 === 0 ? 11 : 5);
            g.drawTexture(glitter, px - 14, py - 14, 28, 28, null, a);
            const d = size * .21;
            g.drawPoly(px, py, [0,-size,d,-d,size*.76,0,d,d,0,size,-d,d,-size*.76,0,-d,-d], "#fff2b1");
        }
    }
}
