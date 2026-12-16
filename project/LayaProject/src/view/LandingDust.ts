import { projectBattlePoint } from "./BattleProjection";
import type { RoadPoint } from "../game/BattleRoad";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import { LAYOUT } from "./config/HudConfig";

/** 延用淡紫儿与老坛儿的落地表现时钟，决定扬尘退场和最后一击的等待时间。 */
export const LANDING_DUST_SECONDS = .72;

// 定稿按 114 半径作画，以下位置、大小均为画稿像素。只缩放表现，不参与伤害和选敌。
// 每行依次为方向、起尘延迟、横移、扬高、纵深、大小、寿命、初始倾角。时间按总时长归一化。
// 首两团为左右主浪，老坛儿每层只用这一对，保留多人同时命中时的视野。
const REAR = [
    [-1, 0, 53, 72, -8, 1.13, .84, .71], [1, .04, 40, 104, -5, .94, .86, 1.25],
    [-1, .07, 94, 55, -5, .97, .89, .36], [1, 0, 84, 61, -8, 1.15, .95, .64],
    [1, .13, 124, 40, -4, .43, .79, .45], [-1, .14, 141, 34, -5, .48, .7, .12]
] as const;
const FRONT = [
    [-1, .015, 115, 26, 14, .89, .76, .13], [1, 0, 100, 37, 16, 1.06, .82, .26],
    [-1, .075, 66, 14, 33, .70, .56, .06], [1, .055, 82, 10, 32, .5, .66, .02],
    [-1, .14, 144, 45, 20, .38, .77, .05], [1, .125, 132, 23, 24, .44, .69, .08]
] as const;
// GIF 原稿以半径 114 的落点为基准，画布和轨迹同比缩放。仅影响特效显示。
const DUST_REFERENCE_RADIUS = 114;
const bound = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => 1 - (1 - bound(v)) ** 3;
const smooth = (v: number) => { const t = bound(v); return t * t * (3 - 2 * t); };

/** 每个落点独立持有前景和后景，随战场分包取图，节点和矩阵可供下一次碰撞复用。 */
export class LandingDust {
    readonly back = new Laya.Sprite();
    readonly front = new Laya.Sprite();
    private readonly clip = new Laya.Rectangle();
    private readonly transforms: Laya.Matrix[] = [];
    private used = 0;

    constructor(private readonly art: SpriteFrames) {
        this.front.mouseEnabled = this.back.mouseEnabled = false;
        this.front.visible = this.back.visible = false;
    }

    clear() {
        if (!this.back.visible) return;
        this.back.graphics.clear();
        this.front.graphics.clear();
        this.front.visible = this.back.visible = false;
        this.used = 0;
    }

    // drawTexture 持有矩阵直到 clear。每条笔触占一份，避免后画的泥屑改变前面的坐标。
    private stamp(g: Laya.Graphics, id: string, x: number, y: number, angle: number,
        sx: number, sy: number, alpha: number) {
        if (alpha < .01) return;
        const m = this.transforms[this.used++] ??= new Laya.Matrix();
        const c = Math.cos(angle), s = Math.sin(angle);
        m.setTo(c * sx, s * sx, -s * sy, c * sy, x, y);
        const tex = this.art.get(id), { pivot } = this.art.contentBounds(id);
        g.drawTexture(tex, -pivot.x, -pivot.y, tex.sourceWidth, tex.sourceHeight, m, alpha);
    }

    draw(layout: GameLayout, at: RoadPoint, t: number, radius: number, full: boolean) {
        if (!this.art.ready("night")) return;
        const point = projectBattlePoint(layout, at), z = radius / DUST_REFERENCE_RADIUS;
        const x = point.x, y = point.y - layout.mapTop;
        this.clip.setTo(0, 0, LAYOUT.width, layout.footerTop - layout.mapTop);
        for (const node of [this.back, this.front]) {
            node.visible = true;
            node.pos(0, layout.mapTop);
            node.scrollRect = this.clip;
        }
        const back = this.back.graphics, front = this.front.graphics;
        const impulse = ease(t / .58), range = (20 + 110 * impulse) * z;
        if (full) {
            const flash = 1 - smooth((t - .09) / .35);
            this.stamp(back, "fx_spin_mud_dust_shade", x, y + 4 * z, 0, range / 40, range * .30 / 16,
                .65 * (1 - smooth((t - .2) / .6)));
            this.stamp(back, "fx_spin_mud_dust_arc_rear", x, y + 2 * z, 0, range / 104, range / 104, flash);
            this.stamp(front, "fx_spin_mud_dust_arc_front", x, y + 2 * z, 0, range / 104, range / 104, flash);
            // 贴地冲击先闪一下，随后由两翼土浪接替，避开中央受击动作。
            const burst = 1 - smooth((t - .035) / .20);
            if (burst > 0) for (let i = 0; i < 9; i++) {
                const a = -.21 - (i + 1) * .27;
                this.stamp(back, "fx_spin_mud_dust_glint", x + Math.cos(a) * range * .52, y + Math.sin(a) * range * .31, a,
                    z * (.42 + i % 4 * .19) * (.68 + impulse * .57) / .93, z * .8 / .93, burst);
            }
        }
        for (const jets of [REAR, FRONT]) {
            const g = jets === REAR ? back : front;
            const id = jets === REAR ? "fx_spin_mud_dust_rear" : "fx_spin_mud_dust_front";
            for (let i = 0; i < (full ? jets.length : 2); i++) {
                const [side, delay, distance, height, depth, size, life, incline] = jets[i];
                const v = (t - delay) / life;
                if (v <= 0 || v >= 1) continue;
                const u = 1 - (1 - v) ** 3.35;
                const px = x + z * (side * (7 + distance * u + v * v * 7) + 10 * v);
                const py = y + z * (depth * u - height * (.42 * u + .58 * v * v) - 3 * Math.sin(v * 2 * Math.PI));
                const scale = z * size * (.23 + .77 * ease(v / .36)) * (1 - .76 * smooth((v - .43) / .57));
                const alpha = (1 - smooth((v - .47) / .52)) * smooth(v / .06);
                const a = side * (-incline * (1 - v) + v * .13);
                // 卷云原稿以 1.5 倍绘制。初始扁平，抬起后翻卷，尾端分出小朵。
                const sx = side * scale * (1 - .21 * smooth(v / .7)), sy = scale * (.50 + .56 * smooth(v / .57));
                this.stamp(g, id, px, py, a, sx / 1.5, sy / 1.5, alpha);
                if (!full) continue;
                if (v > .27) {
                    const curl = smooth((v - .27) / .52);
                    const dx = (11 + 6 * curl) * sx, dy = (2 + 3 * curl) * sy;
                    this.stamp(g, "fx_spin_mud_dust_curl", px - dx * Math.cos(a) + dy * Math.sin(a),
                        py - dx * Math.sin(a) - dy * Math.cos(a), a, sx * curl / 1.5, sy * curl / 1.5, alpha * curl);
                }
                if (v > .24 && i % 3 !== 1) {
                    const m = (v - .24) / .76, flake = scale * (.17 + .12 * Math.sin(m * Math.PI)) / 1.5;
                    this.stamp(g, "fx_spin_mud_dust_front", px + z * side * (19 + 22 * m), py - z * (8 + m * 17),
                        -side * .14, side * flake, .81 * flake, alpha * smooth(m / .32));
                }
            }
        }
        if (!full) return;
        // 定稿的 15 块土屑各走一条抛物线，落地错峰。序号固定，不使用战斗随机数。
        for (let i = 0; i < 15; i++) {
            const side = i % 2 ? -1 : 1, v = (t - i % 3 * .026) / (.43 + i * 37 % 47 * .01);
            if (v < 0 || v >= 1) continue;
            const dx = side * (13 + (74 + i * 67 % 84) * (1 - (1 - v) ** 1.7));
            const dy = (i % 4 - 1) * 12 * v - (24 + i * 79 % 78) * 4 * v * (1 - v);
            const size = z * (i % 3 === 0 ? 5.5 : i % 3 === 1 ? 3.5 : 2.1) * (1 - .5 * v) / 9;
            this.stamp(front, "fx_spin_mud_dust_chip", x + z * dx, y + z * dy, side * (i * 2 + 6 * v), size, size,
                1 - smooth((v - .68) / .32));
        }
        for (let i = 0; i < 15; i++) {
            const a = 2.395 * i + .5, v = bound(t / (.37 + i % 5 * .094));
            const d = z * (60 + i * 7) * (1 - (1 - v) ** 2);
            if (v < 1) front.drawCircle(x + Math.cos(a) * d, y + Math.sin(a) * d * .36 - 15 * v * z,
                z * 2.9 * (1 - v), i % 3 ? "#ffeca6" : "#a54f22");
        }
    }
}
