import { XUYONG_EXPRESS as EVENT } from "../config/XuyongExpressConfig";
import type { BattleSimulation } from "../game/BattleSimulation";
import type { GameSession } from "../game/GameSession";
import type { ExpressDrop } from "../game/XuyongExpressDrops";
import { projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import { HUD, LAYOUT } from "./config/HudConfig";
import { EXPRESS_GUIDE } from "./config/StarterGuideConfig";
import { C } from "./UiTheme";
import type { UiWidgets } from "./UiWidgets";

const MOTION = { size: 66, settle: .20, fly: .53, flash: .26 } as const;
/** 餐盒上方短提示，预留文字描边和屏幕边缘留白。 */
const PICKUP_HINT = { width: 164, height: 35, lift: 58, inset: 2 } as const;
type Pickup = { drop: ExpressDrop; art: Laya.Sprite; elapsed: number; flight?: number };

export class XuyongExpressPickup {
    readonly layer = new Laya.Sprite();
    private readonly counter = new Laya.Sprite();
    private readonly count: Laya.Text;
    private readonly hint: Laya.Text;
    private readonly trail = new Laya.Sprite();
    private battle: BattleSimulation | null = null;
    private readonly shown = new Set<number>();
    private readonly pickups = new Map<number, Pickup>();
    private arrived = 0;
    private firstPickup = false;

    constructor(private ui: UiWidgets, private game: GameSession) {
        this.layer.name = "ExpressPickupLayer";
        this.layer.visible = false;
        this.layer.mouseEnabled = this.layer.mouseThrough = true;
        this.trail.mouseEnabled = this.counter.mouseEnabled = false;
        this.layer.addChild(this.trail);
        this.layer.addChild(this.counter.size(134, 50));
        this.counter.name = "ExpressOrderCounter";
        this.counter.graphics.drawRoundRect(0, 0, 134, 50, 14, 14, 14, 14, "#e8f2d4", "#567b4c", 2);
        ui.image(this.counter, EVENT.meal, 6, 5, 40);
        this.count = ui.label(this.counter, "", 51, 0, 78, 24, C.green, true, 50);
        this.hint = ui.label(this.layer, EXPRESS_GUIDE.pickup, 0, 0, PICKUP_HINT.width, 24, "#fff6cf", true, PICKUP_HINT.height);
        this.hint.name = "ExpressPickupGuide";
        this.hint.mouseEnabled = false;
        this.hint.align = "center";
        this.hint.stroke = 3;
    }

    advance(layout: GameLayout, battle: BattleSimulation | null, showing: boolean, seconds: number) {
        if (battle !== this.battle) {
            for (const { art } of this.pickups.values()) art.destroy(true);
            this.battle = battle;
            this.pickups.clear();
            this.shown.clear();
            this.arrived = 0;
            this.firstPickup = false;
            if (battle?.expressDrops) {
                try { this.firstPickup = this.game.guides.get("expressPickup") === 0; }
                catch (error) { console.warn("[村庄引导] 无法读取拾取进度", error); }
            }
        }
        const drops = battle?.expressDrops;
        this.layer.visible = !!(showing && drops?.drops.size && battle?.outcome !== "LOSE");
        if (!battle || !drops || !this.layer.visible) return false;
        const canPick = this.game.state?.phase === "NIGHT" && !this.game.pauses.size && !this.game.saves.pending;
        const size = MOTION.size;
        const railLeft = LAYOUT.width - layout.rightInset - HUD.activity.right - HUD.activity.size;
        const target = { x: railLeft - this.counter.width + 16, y: layout.rightControlsY + 25 };
        this.counter.pos(target.x - 26, target.y - 25);
        this.hint.visible = false;
        this.trail.graphics.clear();
        let flying = false;
        for (const drop of drops.drops.values()) {
            if (this.shown.has(drop.seq)) continue;
            this.shown.add(drop.seq);
            const art = this.layer.addChild(new Laya.Sprite().size(size, size).pivot(size / 2, size / 2));
            art.name = `ExpressPickup:${drop.seq}`;
            art.hitArea = new Laya.Rectangle(-4, -4, size + 8, size + 8);
            art.graphics.drawEllipse(size / 2, size - 11, 27, 9, "#8f683f", "#d8ee95", 3);
            this.ui.image(art, EVENT.meal, 6, 0, size - 12);
            art.on(Laya.Event.CLICK, art, (event: Laya.Event) => {
                event.stopPropagation();
                this.game.pickExpressDrop(battle, drop.seq);
            });
            this.pickups.set(drop.seq, { drop, art, elapsed: 0 });
        }
        for (const [seq, pickup] of this.pickups) {
            const { art, drop } = pickup;
            pickup.elapsed += seconds;
            const ground = projectBattlePoint(layout, drop.at);
            const x = Math.max(size / 2, Math.min(LAYOUT.width - size / 2, ground.x));
            const y = Math.max(layout.safeTop + size, ground.y - size / 2);
            art.mouseEnabled = canPick && !drop.picked && pickup.elapsed >= MOTION.settle;
            if (!drop.picked) {
                const t = Math.min(1, pickup.elapsed / MOTION.settle);
                art.pos(x, y - 28 * (1 - t * t) - 2 * Math.sin(pickup.elapsed * 6));
                if (this.firstPickup && art.mouseEnabled && !drops.picked && !this.hint.visible) {
                    const { width, lift, inset } = PICKUP_HINT;
                    this.hint.pos(Math.max(inset, Math.min(LAYOUT.width - width - inset, x - width / 2)),
                        Math.max(layout.safeTop, art.y - lift));
                    this.hint.visible = true;
                }
                continue;
            }
            const before = pickup.flight ?? 0;
            pickup.flight = before + seconds;
            if (before < MOTION.fly && pickup.flight >= MOTION.fly) this.arrived++;
            flying = true;
            const ratio = Math.min(1, pickup.flight / MOTION.fly);
            const py = (u: number) => y + (target.y - y) * u - Math.sin(Math.PI * u) * 62;
            art.pos(x + (target.x - x) * ratio, py(ratio));
            const scale = 1 + .18 * Math.sin(Math.PI * ratio) - .52 * ratio ** 3;
            art.scale(scale, scale);
            art.visible = ratio < 1;
            if (ratio < 1) {
                for (let i = 5; i >= 1; i--) {
                    const u = Math.max(0, ratio - i * .035);
                    this.trail.graphics.drawCircle(x + (target.x - x) * u, py(u), 8 - i,
                        i > 2 ? "#bce5a2" : "#fff0b7");
                }
            } else if (pickup.flight < MOTION.fly + MOTION.flash) {
                const fade = (pickup.flight - MOTION.fly) / MOTION.flash;
                this.trail.graphics.drawCircle(target.x, target.y, 22 + fade * 10, null, "#f5e7a3", 3);
            } else {
                art.destroy(true);
                this.pickups.delete(seq);
            }
        }
        this.count.text = `暂存 ${this.arrived}`;
        return flying;
    }
}
