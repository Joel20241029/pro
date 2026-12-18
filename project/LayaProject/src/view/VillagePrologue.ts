import { MUSIC } from "../config/AudioConfig";
import type { GameSession } from "../game/GameSession";
import type { WechatMusic } from "../platform/WechatMusic";
import type { GameLayout } from "./GameLayout";
import { drawTintedFrame, SpriteFrames } from "./SpriteFrames";
import { SummerPhoto } from "./SummerPhoto";
import { SUMMER_GRIPS, SUMMER_LINES } from "./config/SummerShotConfig";

const { sin, cos, min, max, PI } = Math;
function ease(time: number, from: number, to: number) {
    const u = max(0, min(1, (time - from) / (to - from)));
    return u * u * (3 - 2 * u);
}

/** 那年夏天。只有当前场景的前台时钟推进镜头，课桌上的手势同时启动单次配乐。 */
export class VillagePrologue {
    readonly node = new Laya.Sprite();
    private elapsed = 0;
    private waiting = true;
    private breath = 0;
    private height = 0;
    private scale = 1;
    private camera = this.layer(this.node);
    private desk = this.picture(this.camera, "desk");
    private sun = this.picture(this.camera, "sun");
    private shadow = this.picture(this.camera, "shadow");
    private arms = this.layer(this.camera);
    private paper = this.camera.addChild(new SummerPhoto(this.art));
    private reflection = this.layer(this.paper);
    private shine = this.picture(this.reflection, "shine");
    private fingers = this.layer(this.camera);
    private hands = [false, true].map(() => SUMMER_GRIPS.map((_, i) => ({
        shade: this.picture(this.arms, "arm_" + i, "#230400"),
        arm: this.picture(this.arms, "arm_" + i),
        thumb: this.picture(this.fingers, "thumb_" + i)
    })));
    private tear = this.picture(this.camera, "bead");
    private drops = Array.from({ length: 4 }, () => this.picture(this.camera, "spark"));
    private shade = this.picture(this.node, "shade");
    private fire = this.picture(this.node, "fire");
    private last = this.picture(this.node, "last");
    private specks = this.layer(this.node);
    private lines = SUMMER_LINES.map((_, i) => this.picture(this.node, "line_" + i));
    private fade = this.layer(this.node);
    private prompt = this.picture(this.node, "tap");
    private resume = new Laya.Text();

    constructor(private art: SpriteFrames, private game: GameSession, private music: WechatMusic) {
        this.node.name = "VillagePrologue";
        this.node.stackingRoot = true;
        this.node.zIndex = 10;
        this.node.mouseEnabled = true;
        this.node.on(Laya.Event.CLICK, this, (e: Laya.Event) => {
            e.stopPropagation();
            if (this.unavailable || !this.needsTap) return;
            this.game.resume("WAIT_RESUME");
            this.waiting = false;
            this.music.interact();
            this.paint();
        });
        this.resume.text = "轻点继续";
        this.resume.fontSize = 32;
        this.resume.align = "center";
        this.resume.color = "#fff0d0";
        this.resume.stroke = 4;
        this.resume.strokeColor = "#381b0f";
        this.resume.width = 720;
        this.node.addChild(this.resume);
        this.reflection.scrollRect = new Laya.Rectangle(0, 0, 860, 631);
        this.reflection.pos(-430, -315);
        this.music.setEnabled(this.game.state!.settings.music);
        this.music.setPrologue(true);
    }
    private layer(parent: Laya.Sprite) {
        const sprite = new Laya.Sprite();
        sprite.mouseEnabled = false;
        parent.addChild(sprite);
        return sprite;
    }
    private picture(parent: Laya.Sprite, id: string, color = "#ffffff") {
        const sprite = this.layer(parent), texture = this.art.get("prologue_" + id);
        // 对应 runtime-texture-sizes 的 75% 交付档，保持手指、相纸和显影层的原设计坐标。
        const sample = /^(soft_|mist_|arm_|thumb_|scenery_fog$)/.test(id) ? .75 : 1;
        const w = texture.sourceWidth / sample, h = texture.sourceHeight / sample;
        drawTintedFrame(sprite.graphics, texture, -w / 2, -h / 2, w, h, color);
        sprite.name = id;
        return sprite;
    }
    private get unavailable() {
        const pauses = this.game.pauses;
        return pauses.has("BACKGROUND") || pauses.has("DISABLED") || pauses.has("ASSETS");
    }
    private get needsTap() {
        return this.waiting || this.game.pauses.has("WAIT_RESUME") || this.music.prologuePaused;
    }
    resize(layout: GameLayout) {
        const h = this.height = layout.height;
        this.scale = min(1, h / 1280);
        this.node.size(720, h);
        this.node.hitArea = new Laya.Rectangle(0, 0, 720, h);
        this.node.graphics.clear();
        this.node.graphics.drawRect(0, 0, 720, h, "#271006");
        this.fade.graphics.clear();
        this.fade.graphics.drawRect(0, 0, 720, h, "#110603");
        for (const layer of [this.shade, this.fire, this.last]) {
            layer.pos(360, h / 2);
            layer.scale(5, h / 256);
        }
        const promptY = min(h * .76, layout.safeBottom - 64);
        this.prompt.pos(360, promptY);
        this.resume.pos(0, promptY - 18);
        this.desk.pos(0, h * 118 / 1280);
        this.desk.scale(724 / 540, (h + 4) / 960);
        this.paint();
    }
    advance(seconds: number) {
        if (this.unavailable) return false;
        if (this.needsTap) {
            this.breath += seconds;
            this.prompt.alpha = .82 + .18 * cos(this.breath * 2.6);
            this.resume.visible = !this.waiting;
            return false;
        }
        this.elapsed += seconds;
        if (this.elapsed >= MUSIC.prologue.seconds) {
            this.music.setPrologue(false);
            return true;
        }
        this.paint();
        return false;
    }
    private paint() {
        const t = this.elapsed, h = this.height, scale = this.scale;
        const approach = ease(t, 3.9, 12.6), close = ease(t, 14.55, 22.7);
        const zoom = 1 + .30 * approach + .093 * close;
        this.camera.pos(360, 522 * h / 1280 - (84 * approach + 5 * close) * scale);
        this.camera.scale(zoom, zoom);
        this.camera.rotation = (approach * .011 + close * .012) * 180 / PI;
        this.sun.pos(-155 + 45 * cos(t * .56), (-342 + 17 * sin(t * .55)) * h / 1280);
        this.sun.scale(5.94, 5.94);
        this.sun.alpha = .52 + .18 * sin(t * .8);
        this.placePhoto(t, scale);
        const fire = ease(t, 13.3, 14.9) * (1 - ease(t, 16.8, 18.5));
        const last = ease(t, 16.92, 21.3);
        this.fire.alpha = fire * (.96 + .04 * sin(t * 7));
        this.last.alpha = last;
        this.dust(t, fire, last);
        SUMMER_LINES.forEach(([start, end, y], i) => {
            const line = this.lines[i];
            line.visible = t > start && t < end;
            if (!line.visible) return;
            const appear = ease(t, start, start + .65), leave = ease(t, end - (end > 20 ? .94 : .49), end);
            line.alpha = appear * (1 - leave);
            line.pos(360, h * .72 + (y - 921.6 + 18 * (1 - appear) - 10 * leave) * scale);
            line.scale(scale, scale);
        });
        this.prompt.visible = this.waiting;
        this.resume.visible = !this.waiting && this.needsTap;
        this.fade.alpha = ease(t, 22.61, 23.94);
    }
    private placePhoto(t: number, scale: number) {
        const enter = ease(t, .045, 1.585), raise = ease(t, 1.25, 1.85);
        const land = ease(t, 1.9, 2.96), settle = ease(t, 2.96, 3.17);
        const wobble = sin(t * 4.6) * (1 - land);
        const w = 544 - 84 * land - 18 * (1 - enter) + wobble * 1.3 + settle * 1.1;
        const h = w * 916 / 1240 * (.925 + .075 * land - .2 * (1 - enter));
        const x = (-38 + 37 * enter + 5 * raise + 2.2 * wobble - 5 * land) * scale;
        const y = (1 - enter) * this.height * 928 / 1280 + (27 * enter - 10 * raise - 19 * land + 2 * settle + 2 * wobble) * scale;
        const angle = -10 + 3 * enter + 2.8 * land + .68 * raise + .68 * wobble - .29 * settle;
        const rad = angle * PI / 180, c = cos(rad) * scale, s = sin(rad) * scale;
        this.shadow.pos(x + (2 + 23 * (1 - land)) * scale, y + (6 + 52 * (1 - land)) * scale);
        this.shadow.rotation = angle;
        this.shadow.scale(w * scale / 156, h * scale / 116);
        this.shadow.alpha = .57 + .31 * land;
        this.paper.pos(x, y);
        this.paper.rotation = angle;
        this.paper.scale(w * scale / 868, h * scale / 641);
        this.paper.mist.alpha = 1 - .61 * ease(t, 1.18, 3.53) - .39 * ease(t, 4.1, 9.78)
            + .18 * ease(t, 13.45, 15) - .18 * ease(t, 17.2, 20.78);
        this.shine.pos(-434 + 1722 * ease(t, 1.35, 3.25) + sin(t) * 17, 315);
        this.shine.scale(3.5, 4);
        // 左手先松开，右手多停留一拍。两层按同一个虎口定位，切换指型时手腕不漂移。
        this.arms.visible = this.fingers.visible = t < 5.31;
        if (this.arms.visible) this.hands.forEach((frames, i) => {
            const side = i ? -1 : 1, u = t - (i ? 3.81 : 2.69);
            const pose = u < .23 ? 0 : u < .43 ? 1 : 2;
            frames.forEach(({ arm, thumb, shade }, n) => {
                arm.visible = thumb.visible = shade.visible = u <= 1.5 && n === pose;
            });
            if (u > 1.5) return;
            const [width, cx, cy, k] = SUMMER_GRIPS[pose];
            const lift = ease(u, 0, .46), out = ease(u, .08, .84), down = ease(u, .36, 1.49);
            const slide = ease(t, 2.55, i ? 3.57 : 3.07);
            const dx = -side * (w / 2 + slide * (i ? 14 : 6) + out * 81);
            const dy = h * (i ? .221 : .233) + slide * (i ? 15 : 5) + 3 * lift + 21 * out;
            const sx = x + dx * c - dy * s - side * down * 180 * scale;
            const sy = y + dx * s + dy * c + down * 356 * scale;
            const size = w / 461 * .926 * k * (1 + .086 * down) * scale;
            const { arm, thumb, shade } = frames[pose];
            for (const part of [shade, arm, thumb]) {
                part.pivot((cx - width / 2) / 2, (cy - 627) / 2);
                part.pos(sx, sy);
                part.scale(side * size, size);
                part.rotation = angle + side * (.49 + .022 * lift + .061 * down) * 180 / PI;
            }
            shade.alpha = .24;
            shade.pos(sx + 6, sy + 6 + 12 * (1 - land) + 4 * lift);
        });
        // 想再挤一回时，泪珠落在相纸上，随后与相纸一起推近。
        const u = t - 11.82, fall = ease(u, -.19, 0), bounce = ease(u, 0, .11) - ease(u, .11, .41);
        const tx = x + 54 * c - 149 * s, ty = y + 54 * s + 149 * c;
        this.tear.pos(tx - 14 * (1 - fall), ty - 65 * (1 - fall));
        this.tear.alpha = fall * (1 - .8 * ease(u, 1.2, 7.6));
        this.tear.rotation = angle - 9.17;
        this.tear.scale((1 + .48 * bounce + .65 * (1 - fall)) * scale / 2, (1 - .14 * bounce + 1.55 * (1 - fall)) * scale / 2);
        this.drops.forEach((drop, i) => {
            drop.visible = u > 0 && u < .65;
            const r = 10 + 14 * ease(u, 0, .39), a = i * PI / 2 + .71;
            drop.pos(tx + r * cos(a), ty + r * sin(a) * .46 - 11 * sin(ease(u, .02, .4) * PI));
            drop.scale(.42, .42);
            drop.alpha = 1 - ease(u, .07, .65);
        });
    }
    private dust(t: number, fire: number, last: number) {
        const g = this.specks.graphics, spark = this.art.get("prologue_spark");
        g.clear();
        // 与分镜稿相同的固定尘埃分布，切后台、旋转屏幕与重绘都不会重新随机。
        let seed = 9782;
        const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
        for (let i = 0; i < 36; i++) {
            const x0 = random() * 850 - 65, y0 = random() * 1500, phase = random() * 6.283, size = random(), rate = random();
            const k = t * (.28 + rate * .46) + phase;
            const y = (y0 + 1600 - t * (8 + 20 * rate) - max(0, t - 13.2) * 44 * ease(t, 13.2, 14.6)) % 1600 - 130;
            const x = x0 + sin(k) * 19 + sin(t * .23 + phase) * 49;
            if (y < 0 || y > 1294 || x < 0 || x > 720) continue;
            const sun = max(0, 1 - (x + y * .57) / 790), down = ease(y, 678, 1120);
            const alpha = min(1, (.66 + .34 * cos(k * 2.28)) * (.18 + sun * .9 + down * (fire * .8 + last * .28)));
            const r = (.52 + 1.55 * size) * 4.4, dy = r * (.85 + 1.1 * fire * down);
            g.drawTexture(spark, x - r, y * this.height / 1280 - dy, r * 2, dy * 2, null, alpha, fire > .4 && y > 750 ? "#ffa245" : "#ffffff");
        }
    }
}
