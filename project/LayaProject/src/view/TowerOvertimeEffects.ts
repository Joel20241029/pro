import { tacticClock } from "../game/Tactics";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation } from "../game/BattleSimulation";
import type { BuildingVisuals } from "./BuildingVisuals";
import type { WorldItem } from "./WorldInteraction";

/** 发条蒸汽的时长按常速游玩秒换算到战斗步，偏移以武器基座的编辑器像素为基准。
 * 对应确认稿的起手、间歇排气和熄火三段。调整只影响粒子，不参与攻速或冷却计算。
 */
const ART = {
    scale: 1.36, firstPulse: .70, interval: .68, stagger: .037,
    closeSeconds: .49, gearSeconds: .46, sparks: 9, depth: .001,
    steam: "#f6f5dc", shade: "#b9cdb4", seam: "#778c7a", highlight: "#fffdee",
    copper: "#efba5e", gold: "#ffe39c", edge: "#865738", glint: "#fff6ca"
} as const;

type TowerHost = { node: Laya.Sprite; visual: BuildingVisuals };
type Particles = { root: Laya.Sprite; clouds: Laya.Sprite[]; sparks: Laya.Sprite[]; gear: Laya.Sprite; flash: Laya.Sprite };
type Vent = { delay: number; life: number; size: number; x: number; y: number; direction: number };

/** 炮座两侧排气。一大一小的云团错开出生，反侧轻吐，保持炮口可读。 */
const OPEN_VENTS: readonly Vent[] = [
    { delay: .085, life: .62, size: 1.24, x: 16, y: -9, direction: 1 },
    { delay: .139, life: .47, size: .89, x: 15, y: -5, direction: 1 },
    { delay: .064, life: .40, size: .78, x: 12, y: -2, direction: -1 }
];
const WORK_VENTS: readonly Vent[] = [
    { delay: .025, life: .55, size: 1.11, x: 16, y: -9, direction: 1 },
    { delay: .097, life: .47, size: .78, x: 15, y: -5, direction: 1 },
    { delay: .129, life: .40, size: .66, x: 12, y: -2, direction: -1 }
];
const CLOSE_VENTS: readonly Vent[] = [
    { delay: .028, life: .46, size: .76, x: 17, y: -9, direction: 1 }
];

/** 确认稿的手绘蒸汽轮廓。Laya 3.4 的 DrawPath 只支持直线和 arcTo，预先把二次曲线取样成多边形。 */
function steamOutline() {
    const edges = [
        [-13, 4, -13, 0], [-13, -2, -10, -3], [-11, -7, -8, -7],
        [-6, -9, -4, -7], [-3, -11, 0, -10.5], [4, -11, 5, -8],
        [8, -9, 10, -6], [12, -5, 10, -3], [14, -2, 14, 0],
        [14, 4, 10, 5], [8, 6, 6, 5], [4, 8, 0, 8], [-2, 8, -4, 6], [-7, 7, -9, 4]
    ];
    let x = -9, y = 4;
    const points = [x, y];
    for (const [cx, cy, endX, endY] of edges) {
        for (let step = 1; step <= 4; step++) {
            const t = step / 4, u = 1 - t;
            points.push(u * u * x + 2 * u * t * cx + t * t * endX, u * u * y + 2 * u * t * cy + t * t * endY);
        }
        x = endX; y = endY;
    }
    return points;
}
const STEAM_OUTLINE = steamOutline();

function ease(value: number) {
    return 1 - (1 - value) ** 2.4;
}
function smooth(value: number) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
}
/** 确认稿内铜屑的长短、方向略有不同。相位可重算，不消耗战斗随机数。 */
function variation(key: number, salt: number) {
    const value = Math.sin(key * 128.1 + salt * 308.9) * 48473.143;
    return value - Math.floor(value);
}

/** 世界坐标中每座塔独用一组非交互节点，只在首次启用时绘制几何。 */
export class TowerOvertimeEffects {
    private readonly pools: Particles[] = [];
    private battle: BattleSimulation | null = null;
    private endsAt = -Infinity;
    private startsAt = -Infinity;

    constructor(private readonly world: Laya.Sprite) {}

    private create(index: number): Particles {
        const root = new Laya.Sprite();
        root.name = `TowerOvertime:${index}`;
        root.mouseEnabled = false;
        root.stackingRoot = true;
        this.world.addChild(root);
        const flash = root.addChild(new Laya.Sprite());
        flash.name = "VentGlow";
        flash.mouseEnabled = false;
        flash.graphics.drawEllipse(0, 0, 21, 15, "rgba(224,151,72,.21)", null, 0);
        flash.graphics.drawEllipse(0, 0, 14, 10, "rgba(255,211,125,.38)", null, 0);
        flash.graphics.drawEllipse(0, 0, 7, 5, "rgba(255,242,202,.62)", null, 0);
        const clouds = WORK_VENTS.map((_, i) => {
            const node = root.addChild(new Laya.Sprite());
            node.name = `Steam:${i}`;
            node.mouseEnabled = false;
            node.graphics.drawPoly(.7, 1.2, STEAM_OUTLINE, "rgba(49,76,71,.21)");
            node.graphics.drawPoly(0, 0, STEAM_OUTLINE, ART.steam, ART.seam, .75);
            node.graphics.drawPoly(0, 0, [-10, 1, -7, 3, -4, 2, -2, 4, 2, 5, 5, 3, 8, 4, 11, 2, 9, 5, 6, 5, 3, 7, 0, 7, -4, 5, -7, 5],
                ART.shade);
            node.graphics.drawLines(0, 0, [-9, -2, -8, -4, -6, -5, -4.6, -4.4], ART.highlight, .9);
            node.graphics.drawLines(0, 0, [-3, -6, -1, -8, 1, -8.4, 2.6, -7.5], ART.highlight, .9);
            return node;
        });
        const sparks = Array.from({ length: ART.sparks }, (_, i) => {
            const node = root.addChild(new Laya.Sprite());
            node.name = `Copper:${i}`;
            node.mouseEnabled = false;
            node.graphics.drawPoly(0, 0, [0, -2, 1.6, -.4, .8, 2.1, 0, 8, -.9, 1.9, -1.5, -.3],
                i % 3 === 0 ? ART.copper : ART.gold, ART.edge, .55);
            node.graphics.drawLine(0, -1, 0, 1.8, ART.glint, .8);
            return node;
        });
        const gear = root.addChild(new Laya.Sprite());
        gear.name = "CopperGear";
        gear.mouseEnabled = false;
        const brass = gear.graphics;
        brass.drawCircle(0, 0, 5.6, null, ART.edge, 4.9);
        brass.drawCircle(0, 0, 5.6, null, ART.copper, 3.3);
        for (let i = 0; i < 8; i++) {
            const angle = i * Math.PI / 4, dx = Math.cos(angle), dy = Math.sin(angle);
            brass.drawPoly(0, 0, [6 * dx - 1.5 * dy, 6 * dy + 1.5 * dx, 8.7 * dx - 1.2 * dy, 8.7 * dy + 1.2 * dx,
                8.7 * dx + 1.2 * dy, 8.7 * dy - 1.2 * dx, 6 * dx + 1.5 * dy, 6 * dy - 1.5 * dx], ART.copper, ART.edge, .65);
        }
        brass.drawLines(0, 0, [-5.2, -1.8, -4.2, -3.7, -2.4, -5.1, .3, -5.4], ART.glint, .9);
        return { root, clouds, sparks, gear, flash };
    }

    update(battle: BattleSimulation | null, towers: readonly TowerHost[], facing: readonly number[]) {
        for (const particles of this.pools) if (particles) particles.root.visible = false;
        const depth: WorldItem[] = [];
        if (battle !== this.battle) { this.battle = battle; this.endsAt = -Infinity; }
        if (!battle || battle.outcome) { this.endsAt = -Infinity; return depth; }

        const remaining = tacticClock(battle, "ATTACK_SPEED");
        const active = !!remaining?.bellTicks;
        const stepSeconds = RULE.step / battle.normalPace;
        // 真实剩余步决定起手与结束，重绘或续接时不会从头播放。暂停不推进任何相位。
        if (active) {
            this.endsAt = battle.tick + remaining.bellTicks;
            this.startsAt = this.endsAt - remaining.tactic!.ticks;
        }
        const finishAge = (battle.tick - this.endsAt) * stepSeconds;
        if (!active && (finishAge < 0 || finishAge >= ART.closeSeconds)) return depth;
        const age = (Math.min(this.endsAt, battle.tick) - this.startsAt) * stepSeconds;
        battle.base.towers.forEach((tower, index) => {
            const host = towers[index];
            if (!battle.road.pads[index] || !tower.kind || !host?.node.visible) return;
            const particles = this.pools[index] ?? (this.pools[index] = this.create(index));
            const at = host.visual.weaponAnchor(), scale = at.scale * ART.scale;
            particles.root.pos(at.x, at.y).scale(scale, scale);
            this.animate(particles, index, -facing[index], age, active ? -1 : finishAge);
            particles.root.visible = true;
            depth.push({ id: particles.root.name, y: host.node.y + ART.depth, node: particles.root });
        });
        return depth;
    }

    private animate(particles: Particles, index: number, side: number, age: number, finish: number) {
        const closing = finish >= 0, opening = !closing && age < ART.firstPulse;
        const firstBeat = ART.firstPulse + index * ART.stagger;
        const beat = Math.floor((age - firstBeat) / ART.interval);
        const phase = closing ? finish : opening ? age : age - firstBeat - Math.max(0, beat) * ART.interval;
        const vents = closing ? CLOSE_VENTS : opening ? OPEN_VENTS : WORK_VENTS;
        const key = index * 43 + (opening || closing ? 0 : Math.max(0, beat) * 37);

        particles.clouds.forEach((node, i) => {
            const vent = vents[i];
            const p = vent ? (phase - vent.delay) / vent.life : 1;
            node.visible = p > 0 && p < 1;
            if (!node.visible) return;
            const drift = ease(p), outside = side * vent.direction, size = (.27 + 1.10 * drift) * vent.size;
            node.pos(outside * (vent.x + (21 * drift - 11 * p * p + 3 * Math.sin(p * Math.PI)) * vent.size),
                vent.y - (15 * drift + 36 * p ** 1.46) * vent.size);
            node.scale(size, size * (.92 + .19 * p));
            node.rotation = outside * (-23 + p * (42 + (variation(key + i * 19, 1) - .5) * 32));
            node.alpha = smooth(p / .14) * (1 - smooth((p - .46) / .54)) * (vent.size > .8 ? .95 : .83);
        });

        const sparkCount = closing ? 4 : opening ? ART.sparks : 6;
        const force = closing ? .55 : opening ? 1.08 : .86;
        particles.sparks.forEach((node, i) => {
            const seed = key + i * 19, life = .23 + variation(seed, 1) * .22;
            const p = (phase - .020 * (i % 4) - (closing ? .03 : 0)) / life;
            node.visible = i < sparkCount && p > 0 && p < 1;
            if (!node.visible) return;
            const spread = (variation(seed, 3) - .28) * 1.62, rise = ease(p);
            const vx = side * Math.cos(spread) * (20 + variation(seed, 4) * 27) * force;
            const vy = (-.90 + Math.sin(spread) * .55) * (20 + variation(seed, 5) * 25) * force;
            const size = (1.36 + variation(seed, 6) * 1.22) * force * (1 - .26 * p);
            node.pos(side * (closing ? 18 : 16) + vx * rise, (closing ? -12 : -8) + vy * rise + 18 * p * p);
            node.rotation = Math.atan2(vy + 37 * p, vx) * 180 / Math.PI + 90;
            node.scale(size / 1.6, (.55 + variation(seed, 7)) * force * (1 - .53 * p));
            node.alpha = smooth(p / .13) * (1 - smooth((p - .35) / .65));
        });

        const gearPhase = (phase - (opening ? .035 : 0)) / ART.gearSeconds;
        const gear = particles.gear;
        gear.visible = (opening || closing) && gearPhase > 0 && gearPhase < 1;
        if (gear.visible) {
            const rise = ease(gearPhase), scale = closing ? .93 : 1.19;
            gear.pos(side * (14 + 11 * rise), -13 - 38 * rise + 7 * gearPhase * gearPhase).scale(scale, scale);
            gear.rotation = side * (18 + 224 * gearPhase);
            gear.alpha = smooth(gearPhase / .14) * (1 - smooth((gearPhase - .44) / .56));
        }

        const hot = phase / .24, flash = particles.flash;
        flash.visible = !closing && hot >= 0 && hot < 1;
        if (flash.visible) {
            flash.pos(side * 14, -7).scale(1 + hot * .26, 1 + hot * .26);
            flash.alpha = smooth(hot / .24) * (1 - smooth((hot - .30) / .70)) * (opening ? .96 : .62);
        }
    }
}
