import { XUYONG_EXPRESS as EVENT } from "../config/XuyongExpressConfig";
import type { BattleSimulation } from "../game/BattleSimulation";
import type { ExpressDrop } from "../game/XuyongExpressDrops";
import { projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import { HUD, LAYOUT } from "./config/HudConfig";
import { C } from "./UiTheme";
import type { UiWidgets } from "./UiWidgets";

/** 实际表现秒。餐盒落定后停一秒，再飞向暂存栏并闪光。 */
const MOTION = { size: 66, settle: .20, hold: 1, fly: .53, flash: .26 } as const;
const FLIGHT_START = MOTION.settle + MOTION.hold;
const ARRIVAL = FLIGHT_START + MOTION.fly;
type Pickup = { drop: ExpressDrop; art: Laya.Sprite; elapsed: number };

export class XuyongExpressPickup {
    readonly layer = new Laya.Sprite();
    private readonly counter = new Laya.Sprite();
    private readonly count: Laya.Text;
    private readonly trail = new Laya.Sprite();
    private readonly flash = new Laya.Sprite();
    private battle: BattleSimulation | null = null;
    private readonly shown = new Set<number>();
    private readonly pickups = new Map<number, Pickup>();
    private arrived = 0;

    constructor(private ui: UiWidgets) {
        this.layer.name = "ExpressPickupLayer";
        this.layer.visible = false;
        this.layer.mouseEnabled = this.trail.mouseEnabled = this.counter.mouseEnabled = this.flash.mouseEnabled = false;
        this.layer.addChild(this.trail);
        this.layer.addChild(this.counter.size(134, 50));
        this.counter.name = "ExpressOrderCounter";
        this.counter.graphics.drawRoundRect(0, 0, 134, 50, 14, 14, 14, 14, "#e8f2d4", "#567b4c", 2);
        ui.image(this.counter, EVENT.meal, 6, 5, 40);
        this.count = ui.label(this.counter, "", 51, 0, 78, 24, C.green, true, 50);
        this.flash.name = "ExpressPickupLanding";
        this.flash.zIndex = 1;
        this.layer.addChild(this.flash);
    }

    advance(layout: GameLayout, battle: BattleSimulation | null, showing: boolean, seconds: number) {
        if (battle !== this.battle) {
            for (const { art } of this.pickups.values()) art.destroy(true);
            this.battle = battle;
            this.pickups.clear();
            this.shown.clear();
            this.arrived = 0;
        }
        const drops = battle?.expressDrops;
        this.layer.visible = !!(showing && drops?.drops.size && battle?.outcome !== "LOSE");
        if (!battle || !drops || !this.layer.visible) return false;
        const size = MOTION.size;
        const railLeft = LAYOUT.width - layout.rightInset - HUD.activity.right - HUD.activity.size;
        const target = { x: railLeft - this.counter.width + 16, y: layout.rightControlsY + 25 };
        this.counter.pos(target.x - 26, target.y - 25);
        this.trail.graphics.clear();
        this.flash.graphics.clear();
        let flare = Infinity;
        for (const drop of drops.drops.values()) {
            if (this.shown.has(drop.seq)) continue;
            this.shown.add(drop.seq);
            const art = this.layer.addChild(new Laya.Sprite().size(size, size).pivot(size / 2, size / 2));
            art.name = `ExpressPickup:${drop.seq}`;
            art.mouseEnabled = false;
            art.graphics.drawEllipse(size / 2, size - 11, 27, 9, "#8f683f", "#d8ee95", 3);
            this.ui.image(art, EVENT.meal, 6, 0, size - 12);
            this.pickups.set(drop.seq, { drop, art, elapsed: 0 });
        }
        for (const [seq, pickup] of this.pickups) {
            const { art, drop } = pickup;
            const before = pickup.elapsed;
            pickup.elapsed += seconds;
            const ground = projectBattlePoint(layout, drop.at);
            const x = Math.max(size / 2, Math.min(LAYOUT.width - size / 2, ground.x));
            const y = Math.max(layout.safeTop + size, ground.y - size / 2);
            if (pickup.elapsed < FLIGHT_START) {
                const t = Math.min(1, pickup.elapsed / MOTION.settle);
                art.pos(x, y - 28 * (1 - t * t));
                continue;
            }
            if (before < ARRIVAL && pickup.elapsed >= ARRIVAL) this.arrived++;
            const ratio = Math.min(1, (pickup.elapsed - FLIGHT_START) / MOTION.fly);
            const py = (u: number) => y + (target.y - y) * u - Math.sin(Math.PI * u) * 62;
            art.pos(x + (target.x - x) * ratio, py(ratio));
            const scale = 1 + .18 * Math.sin(Math.PI * ratio) - .52 * ratio ** 3;
            art.scale(scale, scale);
            art.visible = ratio < 1;
            if (ratio < 1) {
                for (let i = 5; i >= 1; i--) {
                    const u = Math.max(0, ratio - i * .035);
                    const next = Math.max(0, ratio - (i - 1) * .035);
                    if (next === u) continue;
                    this.trail.graphics.drawLine(x + (target.x - x) * u, py(u), x + (target.x - x) * next, py(next),
                        i > 2 ? "#bce5a2" : "#fff0b7", 2 * (6 - i));
                }
            } else if (pickup.elapsed < ARRIVAL + MOTION.flash) {
                flare = Math.min(flare, pickup.elapsed - ARRIVAL);
            } else {
                art.destroy(true);
                this.pickups.delete(seq);
            }
        }
        this.count.text = `暂存 ${this.arrived}`;
        if (flare < MOTION.flash) {
            const t = flare / MOTION.flash, ray = 10 + 12 * (1 - t);
            this.flash.pos(target.x, target.y).alpha = (1 - t) ** 2;
            this.flash.graphics.drawCircle(0, 0, 20 + 12 * t, "rgba(255,221,129,.28)", "#ffecaa", 3);
            this.flash.graphics.drawLine(-ray, 0, ray, 0, "#fff7bf", 3);
            this.flash.graphics.drawLine(0, -ray, 0, ray, "#fff7bf", 3);
        }
        return this.pickups.size > 0;
    }
}
