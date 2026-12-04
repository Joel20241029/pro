import type { HeroScheduler } from "../game/HeroScheduler";
import type { HeroChoice } from "../game/GameState";
import { C } from "./UiTheme";

/** 标记跟随当前整帧的可见上沿，站姿和载具用同一间距。 */
export class HeroRestBadges {
    private readonly badges = new Map<string, Laya.Sprite>();
    private readonly bounds = new Laya.Rectangle();
    private readonly head = new Laya.Point();

    constructor(private readonly world: Laya.Sprite) {}

    update(scheduler: Pick<HeroScheduler, "resting" | "stable"> | null, bodies: readonly Laya.Sprite[]) {
        for (const badge of this.badges.values()) badge.visible = false;
        if (!scheduler) return;
        for (const body of bodies) {
            if (!body.visible || !scheduler.resting(body.name as HeroChoice)) continue;
            const key = body.name + (scheduler.stable ? ":road" : "");
            let badge = this.badges.get(key);
            if (!badge) {
                badge = this.world.addChild(new Laya.Sprite());
                badge.name = "HeroRest:" + body.name;
                badge.mouseEnabled = false;
                badge.zIndex = 10000;
                const g = badge.graphics;
                const narrow = scheduler.stable;
                const width = narrow ? 74 : 100;
                const clock = narrow ? -25 : -33;
                g.drawRoundRect(-width / 2, -32, width, 30, 10, 10, 10, 10, C.cream, C.outline, 2);
                g.drawCircle(clock, -17, 8, C.gold, C.outline, 2);
                g.drawLine(clock - 5, -26, clock - 9, -22, C.outline, 2);
                g.drawLine(clock + 5, -26, clock + 9, -22, C.outline, 2);
                g.drawLine(clock, -21, clock, -17, C.outline, 2);
                g.drawLine(clock, -17, clock + 4, -15, C.outline, 2);
                const label = badge.addChild(new Laya.Text());
                label.text = "休息中";
                label.color = C.ink;
                label.fontSize = narrow ? 15 : 18;
                label.bold = true;
                label.pos(narrow ? -13 : -19, narrow ? -26 : -28);
                label.mouseEnabled = false;
                this.badges.set(key, badge);
            }
            const bounds = body.getGraphicBounds(false, this.bounds);
            const head = body.localToGlobal(this.head.setTo(bounds.x + bounds.width / 2, bounds.y), false, this.world);
            badge.pos(head.x, head.y - 6);
            badge.visible = true;
        }
    }
}
