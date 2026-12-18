import { battleLootItem } from "../config/BattleLootConfig";
import type { BattleLootDrop } from "../game/BattleLoot";
import type { BattleSimulation } from "../game/BattleSimulation";
import { projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import { LAYOUT } from "./config/HudConfig";
import { C } from "./UiTheme";
import type { UiWidgets } from "./UiWidgets";

/** 实际表现秒。落定后停足一秒，飞行带尾迹，到账点只亮一次。 */
const PICKUP = { land: .18, hold: 1, fly: .53, flash: .30, tail: .16, samples: 10, size: 58,
    flightLift: 136, stagger: .12, staggerWindow: .6, nameWidth: 224, nameHeight: 34, nameGap: 8,
    bagWidth: 142, bagHeight: 54, bagIcon: 38, bagInset: 8 } as const;
const FLIGHT_START = PICKUP.land + PICKUP.hold, ARRIVAL = FLIGHT_START + PICKUP.fly;
type Point = { x: number; y: number };
interface Pickup { drop: BattleLootDrop; node: Laya.Sprite; tag: Laya.Sprite; shadow: Laya.Sprite; elapsed: number; }

export class BattleLootPresentation {
    readonly layer = new Laya.Sprite();
    private readonly trail = new Laya.Sprite();
    private readonly bag = new Laya.Sprite();
    private readonly flash = new Laya.Sprite();
    private readonly bagCount: Laya.Text;
    private battle: BattleSimulation | null = null;
    private picked = 0;
    private seen = 0;
    private pickups: Pickup[] = [];

    constructor(private ui: UiWidgets) {
        this.layer.name = "BattleLootLayer";
        this.trail.name = "BattleLootTrail";
        this.bag.name = "BattleLootBag";
        this.flash.name = "BattleLootLanding";
        for (const node of [this.layer, this.trail, this.bag, this.flash]) node.mouseEnabled = false;
        this.layer.addChild(this.trail);
        const { bagWidth, bagHeight, bagInset, bagIcon } = PICKUP;
        this.bag.size(bagWidth, bagHeight);
        this.bag.graphics.drawRoundRect(0, 0, bagWidth, bagHeight, 15, 15, 15, 15, C.cream, C.outline, 2);
        this.ui.image(this.bag, "icon_backpack", bagInset, bagInset, bagIcon).name = "BattleLootBagIcon";
        this.bagCount = this.ui.label(this.bag, "", bagIcon + bagInset + 6, 0, bagWidth - bagIcon - 2 * bagInset, 22, C.timber, true, bagHeight);
        this.layer.addChild(this.bag);
        this.layer.addChild(this.flash);
        this.layer.visible = false;
    }

    advance(layout: GameLayout, battle: BattleSimulation | null, showing: boolean, seconds: number) {
        if (this.battle !== battle) {
            for (const pickup of this.pickups) this.remove(pickup);
            this.pickups = [];
            this.battle = battle;
            this.seen = this.picked = 0;
        }
        const drops = battle?.loot?.drops;
        this.layer.visible = !!(showing && drops?.length && battle.outcome !== "LOSE");
        if (!this.layer.visible) return false;

        const first = this.seen;
        // 群杀时压缩同一批的登场间隔，每件仍走完整的停留和飞行，避免结算等待随件数线性增长。
        const stagger = Math.min(PICKUP.stagger, PICKUP.staggerWindow / Math.max(1, drops.length - first - 1));
        for (; this.seen < drops.length; this.seen++) this.spawn(drops[this.seen], -(this.seen - first) * stagger);
        this.bag.pos(layout.resourcesX, layout.leftControlsY);
        const target = { x: this.bag.x + PICKUP.bagInset + PICKUP.bagIcon / 2, y: this.bag.y + PICKUP.bagHeight / 2 };
        const safeTop = layout.safeTop + 8, topOfTravel = safeTop + PICKUP.size * .65;
        this.trail.graphics.clear();
        this.flash.graphics.clear();
        let flare = Infinity;
        for (const pickup of this.pickups) {
            const before = pickup.elapsed;
            pickup.elapsed += seconds;
            const age = pickup.elapsed;
            if (before < ARRIVAL && age >= ARRIVAL) this.picked++;
            if (age >= ARRIVAL + PICKUP.flash) continue;

            const ground = projectBattlePoint(layout, pickup.drop.at), flightAge = age - FLIGHT_START;
            const restingY = Math.max(topOfTravel, ground.y - PICKUP.size * .46);
            pickup.node.visible = age >= 0 && age < ARRIVAL;
            pickup.tag.visible = age >= PICKUP.land && flightAge < 0;
            pickup.shadow.visible = age >= 0 && flightAge < 0;
            if (flightAge < 0) {
                const t = Math.min(1, Math.max(0, age) / PICKUP.land);
                const y = Math.max(topOfTravel, restingY - 42 * (1 - t * t));
                pickup.node.pos(ground.x, y).scale(1 - .11 * Math.sin(Math.PI * t), 1 + .11 * Math.sin(Math.PI * t));
                pickup.shadow.pos(ground.x, ground.y).alpha = .15 + .55 * t;
                const edge = PICKUP.nameWidth / 2 + 8;
                const above = y - PICKUP.size / 2 - PICKUP.nameHeight - PICKUP.nameGap;
                const tagY = above >= safeTop ? above : Math.max(y + PICKUP.size / 2, ground.y) + PICKUP.nameGap;
                pickup.tag.pos(Math.max(edge, Math.min(LAYOUT.width - edge, ground.x)), tagY);
            } else {
                const start = { x: ground.x, y: restingY };
                const lift = Math.min(PICKUP.flightLift, Math.max(0, Math.min(start.y, target.y) - topOfTravel));
                const u = Math.min(1, flightAge / PICKUP.fly);
                const head = this.path(start, target, u, lift);
                const scale = 1 + .28 * Math.sin(Math.PI * u) - .72 * u ** 3;
                pickup.node.pos(head.x, head.y).scale(scale, scale);
                this.drawTrail(start, target, flightAge, lift);
                if (age >= ARRIVAL) flare = Math.min(flare, age - ARRIVAL);
            }
        }
        this.pickups = this.pickups.filter(pickup => {
            if (pickup.elapsed < ARRIVAL + PICKUP.flash) return true;
            this.remove(pickup);
            return false;
        });
        this.bagCount.text = battle.base.endless?.flow ? "已拾取" : `暂存 ${this.picked}`;
        if (battle.base.endless?.flow && !this.pickups.length) this.layer.visible = false;
        if (flare < PICKUP.flash) {
            const t = flare / PICKUP.flash, radius = 18 + 19 * t, ray = 7 + 18 * (1 - t);
            this.flash.pos(target.x, target.y).alpha = (1 - t) ** 2;
            this.flash.graphics.drawCircle(0, 0, radius, "rgba(255,220,111,.24)", "#ffe592", 3);
            this.flash.graphics.drawLine(-ray, 0, ray, 0, "#fff7bf", 3);
            this.flash.graphics.drawLine(0, -ray, 0, ray, "#fff7bf", 3);
        }
        return this.pickups.length > 0;
    }

    private spawn(drop: BattleLootDrop, elapsed: number) {
        const item = battleLootItem(drop.id)!;
        const shadow = this.layer.addChild(new Laya.Sprite());
        shadow.graphics.drawEllipse(0, 0, 22, 7, "rgba(74,48,26,.46)", null, 0);
        const node = this.ui.image(this.layer, item.icon, 0, 0, PICKUP.size).pivot(PICKUP.size / 2, PICKUP.size / 2);
        node.name = `BattleLoot:${drop.id}`;
        const tag = this.layer.addChild(new Laya.Sprite()).size(PICKUP.nameWidth, PICKUP.nameHeight).pivot(PICKUP.nameWidth / 2, 0);
        const width = Math.min(PICKUP.nameWidth, 32 + item.name.length * 22), left = (PICKUP.nameWidth - width) / 2;
        tag.graphics.drawRoundRect(left, 0, width, PICKUP.nameHeight, 12, 12, 12, 12, C.cream, C.trim, 2);
        const label = this.ui.label(tag, item.name, left + 5, 0, width - 10, 22, C.ink, true, PICKUP.nameHeight);
        label.align = "center"; label.wordWrap = false;
        this.pickups.push({ drop, node, tag, shadow, elapsed });
        this.layer.setChildIndex(this.flash, this.layer.numChildren - 1);
    }

    private path(start: Point, target: Point, u: number, height: number) {
        const t = u * u * (3 - 2 * u), lift = 4 * t * (1 - t);
        return { x: start.x + (target.x - start.x) * t + 54 * lift,
            y: start.y + (target.y - start.y) * t - height * lift };
    }

    private drawTrail(start: Point, target: Point, age: number, lift: number) {
        const g = this.trail.graphics, { samples, tail, fly } = PICKUP;
        for (let i = samples; i > 0; i--) {
            const fade = 1 - (i - 1) / samples;
            const from = Math.max(0, age - tail * i / samples), to = Math.min(fly, age - tail * (i - 1) / samples);
            if (from >= to) continue;
            const a = this.path(start, target, from / fly, lift), b = this.path(start, target, to / fly, lift);
            g.drawLine(a.x, a.y, b.x, b.y, `rgba(240,152,49,${.78 * fade})`, 17 * fade + 1);
            g.drawLine(a.x, a.y, b.x, b.y, `rgba(255,240,162,${.98 * fade})`, 8 * fade + 1);
            if (i % 3 === 0) g.drawCircle(a.x, a.y - 6 - i, 1 + 2 * fade, `rgba(255,230,129,${fade})`);
        }
    }

    private remove(pickup: Pickup) {
        pickup.node.destroy(true);
        pickup.tag.destroy(true);
        pickup.shadow.destroy(true);
    }
}
