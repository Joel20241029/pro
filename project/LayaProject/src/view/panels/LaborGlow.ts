import type { UiWidgets } from "../UiWidgets";

// 第四版领取按钮的动效轨道。单位为 720 逻辑像素，起始相位和寿命以整轮为 1。
// 两侧星芒的横向位移避开中央文字，尘点最远到按钮上方 7 像素。
const PERIOD = 2.4;
const SPARKS = ["resident_panel_star", "resident_panel_flare", "resident_panel_dust"] as const;
type Spark = [x: number, y: number, dx: number, dy: number, scale: number, delay: number, life: number, texture: number];
const width = 294, height = 98;
const tracks: Spark[] = [
    [35, 69, 7, -47, .73, .32, .46, 0], [54, 55, -5, -45, .42, .16, .33, 0],
    [width - 37, 68, -5, -44, .72, .18, .44, 0], [width - 50, 73, 7, -43, .47, .82, .35, 0],
    [14, 52, -14, -52, .72, .25, .44, 1], [width - 17, 38, 13, -53, .77, .34, .40, 1],
    [width - 6, 89, 13, -40, .46, .11, .40, 1], [11, 84, -21, -45, .47, .72, .38, 1],
    [40, 24, -1, -37, .49, .07, .33, 1], [width - 51, 21, 5, -37, .56, .86, .35, 1],
    [76, 17, -4, -29, .38, .42, .27, 1], [width - 82, 16, 7, -28, .43, .18, .29, 1],
    [40, 62, -16, -34, .5, .85, .3, 0], [width - 24, 61, 2, -30, .41, .58, .34, 0],
    [103, 85, 3, -15, .29, .87, .31, 0], [width - 76, 82, 7, -18, .35, .55, .33, 0]
];
for (let i = 0; i < 18; i++) {
    const right = i % 2 === 0, top = i % 3 === 1;
    const inset = top ? 18 + (i * 13) % 79 : 9 + (i * 11) % 49;
    tracks.push([right ? width - inset : inset, top ? 21 : 54 + i * 9 % 36, (right ? 1 : -1) * (6 + i % 11),
        -26 - i * 7 % 29, .42 + .14 * (i % 4), (i * .618 + .2) % 1, .26 + .047 * (i % 5), 2]);
}

/** 光效跟随按钮按压，复用图集纹理和定长粒子池，不注册定时器。 */
export class LaborGlow {
    private beam: Laya.Sprite;
    private motes: Laya.Sprite[];
    private elapsed = 0;

    constructor(ui: UiWidgets, face: Laya.Sprite) {
        const layer = ui.image(face, "resident_panel_gloss", 0, 0, width, height, false);
        const clipped = layer.addChild(new Laya.Sprite());
        const mask = new Laya.Sprite();
        mask.graphics.drawRoundRect(5, 5, width - 10, height - 16, 20, 20, 20, 20, "#fff");
        clipped.mask = mask;
        this.beam = ui.image(clipped, "resident_panel_beam", -128, 0, 128, height, false);
        this.motes = tracks.map(track => {
            const kind = track[7], size = kind === 2 ? 18 : 52;
            const particle = ui.image(layer, SPARKS[kind], 0, 0, size, size, false);
            particle.pivot(size / 2, size / 2);
            return particle;
        });
        this.advance(0);
    }

    advance(seconds: number) {
        if (this.beam.destroyed) return;
        this.elapsed = (this.elapsed + seconds) % PERIOD;
        const time = (this.elapsed / PERIOD + .23) % 1;
        const sweep = Math.min(1, Math.max(0, (time - .11) / .46));
        this.beam.x = -128 + sweep * (width + 145);
        this.beam.visible = sweep > 0 && sweep < 1;
        this.beam.alpha = .57 * Math.sin(Math.PI * sweep);
        for (let i = 0; i < tracks.length; i++) {
            const [x, y, dx, dy, scale, delay, life, kind] = tracks[i], node = this.motes[i];
            const t = ((time - delay + 1) % 1) / life;
            node.visible = t < 1;
            if (!node.visible) continue;
            const pulse = Math.sin(Math.PI * t), travel = t * (1.55 - .55 * t), side = i % 2 ? 1 : -1;
            node.pos(x + dx * travel + side * Math.sin(t * 5 + i * 2) * 2.9, y + Math.max(-7 - y, dy) * travel);
            const size = scale * (.29 + pulse * .86);
            node.scale(size, size);
            node.rotation = side * ((t - .49) * 46 + 4);
            node.alpha = Math.min(1, pulse * 1.75) * (kind === 2 ? .87 : 1);
        }
    }
}
