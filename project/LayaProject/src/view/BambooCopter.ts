import { BAMBOO_COPTER } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import type { Enemy } from "../game/BattleSimulation";
import type { SpriteFrames } from "./SpriteFrames";

/** 定稿 GIF 以 100 像素怪物原图为基准，4 秒一圈。各项依次为原图缩放、轴心横坐标、
 * 杆高、桨缩放、逐帧 [原步行动作编号, 头顶接点, 脚底]。改变帧表时需一起校正接点和平均吊高。 */
const FLIGHT = {
    enemy_raider:    { scale: 1.51, axis: 46, stem: 34, k: 1.03, frames: [[0,42,87],[5,40,87],[0,42,87],[2,46,87],[4,47,87],[0,42,87]] },
    enemy_runner:    { scale: 1.54, axis: 50, stem: 39, k: .98, frames: [[2,29,79],[3,25,73],[3,25,73],[2,29,79]] },
    enemy_armored:   { scale: 1.51, axis: 50, stem: 28, k: 1, frames: [[0,19,84],[1,19,84],[0,19,84],[3,18,85]] },
    enemy_boar:      { scale: 1.38, axis: 50, stem: 33, k: 1, frames: [[0,15,88],[1,18,89],[2,15,88],[3,17,88]] },
    enemy_disruptor: { scale: 1.33, axis: 50, stem: 29, k: .94, frames: [[0,11,86],[1,16,86],[2,12,86],[3,12,86]] }
} as const satisfies Record<typeof BAMBOO_COPTER.kinds[number], unknown>;
const CYCLE_SECONDS = 4;
const DEG = 180 / Math.PI;

/** 旋翼与身体共用战斗时钟和悬点。横移两次、浮动三次，身体轻摆带相差，保留预览里的惯性。 */
export function flightSample(i: number, u: number) {
    const kind = BAMBOO_COPTER.kinds[i], rig = FLIGHT[kind];
    const t = u * Math.PI * 2, phase = 3 * t + 1.85 * i;
    const idx = Math.floor((u * (kind === "enemy_runner" ? 4 : 3) + .17 * i) * rig.frames.length) % rig.frames.length;
    return { idx, x: 4.2 * Math.sin(2 * t + i * .69), bob: 7.5 * Math.sin(phase),
        radians: .053 * Math.sin(2 * t + i * 1.7) + .012 * Math.cos(phase), rotor: t * (7 + i % 2) + i * .66 };
}

export function copterActionPose(art: SpriteFrames, enemy: Enemy, tick: number, normalPace: number) {
    if (!enemy.copter) return;
    const i = BAMBOO_COPTER.kinds.findIndex(kind => kind === enemy.kind);
    if (i < 0) return;
    const kind = BAMBOO_COPTER.kinds[i], rig = FLIGHT[kind], layout = art.enemyLayouts[kind];
    const fall = enemy.copter === "air" ? undefined : enemy.copter;
    const age = Math.max(0, (fall?.fall ?? tick) - enemy.born) * RULE.step / normalPace;
    const pose = flightSample(i, age % CYCLE_SECONDS / CYCLE_SECONDS);
    const [index, top, bottom] = rig.frames[pose.idx], frame = layout.frames[index];
    const mean = rig.frames.reduce((sum, f) => sum + f[2] - f[1], 0) / rig.frames.length;
    const pixel = layout.canvas / 100, unit = pixel / rig.scale;
    const mountX = frame.x + rig.axis * pixel, mountY = frame.y + top * pixel;
    const drop = fall ? Math.min(1, Math.max(0, (tick - fall.fall) / (fall.resume - fall.fall))) : 0;
    // 前六成做自由落体，后四成小幅回弹。断桨脱离后继续旋转，落地平稳接回距离驱动的步行。
    const air = Math.max(0, 1 - (drop / .6) ** 2);
    const bounce = drop > .6 ? 4 * Math.sin((drop - .6) / .4 * Math.PI) : 0;
    const height = (31 - pose.bob) * unit + (mean - .14 * (mean - (bottom - top))) * pixel;
    const lift = (height + mountY - layout.foot.y) * air + bounce;
    const bodyShift = (layout.foot.x + pose.x * unit - mountX) * air;
    const copter = { mountX, mountY, unit, stem: rig.stem, k: rig.k, lift, drop,
        degrees: pose.radians * DEG * air, angle: pose.rotor + drop * Math.PI * 2 };
    return { body: drop < .6 ? frame.body : undefined, bodyShift, copter };
}

type FlightPose = NonNullable<ReturnType<typeof copterActionPose>>["copter"];
/** 同一套竹竿、双桨、旋风线。每个敌人池位按需创建一次，无额外分包、纹理和独立计时器。 */
export class BambooCopter {
    readonly node = new Laya.Sprite();
    private blades = new Laya.Sprite();
    private angle = NaN;
    private stem = 0;

    constructor(body: Laya.Sprite) {
        this.node.name = "BambooCopter";
        this.node.mouseEnabled = this.blades.mouseEnabled = false;
        body.addChild(this.node);
        this.node.addChild(this.blades);
    }
    draw(p: FlightPose) {
        const { unit, stem, k, angle, drop } = p;
        const n = this.node;
        n.visible = drop < .6;
        if (!n.visible) return;
        n.scale(unit, unit);
        n.pos(p.mountX + 67 * drop * unit, p.mountY - Math.sin(drop * Math.PI) * 38 * unit);
        n.alpha = 1 - (drop / .6) ** 2;
        n.rotation = drop * 120;
        if (this.stem !== stem) {
            this.stem = stem;
            const g = n.graphics;
            g.clear();
            g.drawEllipse(0, 0, 10*k, 3.5*k, "rgba(112,59,25,.55)", null, 0);
            g.drawLine(0, 0, 0, -stem, "#68300e", 10*k);
            g.drawLine(0, 0, 0, -stem, "#e59421", 5.6*k);
            g.drawLine(-k, -1, -k, -stem+3, "#ffde7c", 2*k);
            g.drawEllipse(0, .4, 8.5*k, 3.4*k, "#73330c", null, 0);
            g.drawEllipse(0, -.45, 6.5*k, 2.2*k, "#ffbf43", null, 0);
            this.blades.pos(0, -stem).scale(k, k);
        }
        if (angle === this.angle) return;
        this.angle = angle;
        this.blades.rotation = Math.sin(angle) * .03 * DEG;
        const g = this.blades.graphics;
        g.clear();
        for (let j = 0; j < 2; j++) {
            const a = angle + j * Math.PI;
            for (let b = 0; b < 2; b++) {
                const arc: number[] = [];
                for (let s = 0; s <= 12; s++) {
                    const q = a - 1.8 + b * .36 + (1.55 - b * .5) * s / 12;
                    arc.push((72 - b*6) * Math.cos(q), (17 - b*3) * Math.sin(q));
                }
                g.drawLines(0, 0, arc, b ? "rgba(255,253,246,.81)" : "rgba(255,253,249,.96)", b ? 1.7 : 2.8);
            }
        }
        for (let j = 0; j < 2; j++) {
            const a = angle + j * Math.PI, x = Math.cos(a), y = Math.sin(a);
            const shape: number[] = [], light: number[] = [];
            for (let s = 0; s < 34; s++) {
                const q = s / 34 * Math.PI * 2, r = 35 + 31 * Math.cos(q), offset = (9 + 1.3 * Math.cos(q)) * Math.sin(q);
                shape.push(x*r - y*offset, y*r*.21 + x*offset*.71);
                light.push(x*r - y*offset*.75, y*r*.21 + x*offset*.53 - 1);
            }
            g.drawPoly(0, 0, shape, "#cb7316", "#73350b", 3);
            g.drawPoly(0, 0, light, "#ffbb3b");
            g.drawLine(19*x, 4*y-1, 55*x, 11.6*y-1, "#ffdf75", 2.2);
        }
        g.drawEllipse(0, 0, 9, 8, "#773b0a", null, 0);
        g.drawEllipse(0, -1, 7, 6, "#ef9820", null, 0);
        g.drawEllipse(0, -3, 6, 3, "#ffdf74", null, 0);
        g.drawEllipse(0, -3, 3, 1.7, "#fff1b1", null, 0);
    }
}
