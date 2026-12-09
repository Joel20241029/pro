import { battleActorScale, battleCircleArc, drawBattleCircle, projectBattlePoint, unprojectBattlePoint } from "./BattleProjection";
import { RULE } from "../config/RuleConfig";
import { TIMED_BLAST } from "../config/TacticConfig";
import { type RoadPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { GameSession } from "../game/GameSession";
import { GameLayout } from "./GameLayout";
import { LAYOUT } from "./config/HudConfig";
import { SpriteFrames } from "./SpriteFrames";
import { UiWidgets } from "./UiWidgets";

/** 波纹用实时时钟，倒数用可暂停的战斗时钟。304 是原版泻火在路面爆点的逻辑宽度基准。 */
const V = { segments: 48, shell: 50, impactSize: 304, burstSeconds: .48, blinkSeconds: .6, blinkCount: 2 } as const;

export class TimedBlastVisuals {
    readonly node = new Laya.Sprite();
    private readonly area = new Laya.Rectangle();
    private readonly pointer = new Laya.Point();
    private marker?: Laya.Sprite;
    private impact?: Laya.Sprite;
    private currentBattle: BattleSimulation | null = null;
    private preview: RoadPoint | null | undefined;
    private burst: { at: RoadPoint; start: number } | null = null;

    constructor(private game: GameSession, private art: SpriteFrames, private ui: UiWidgets, private layout: GameLayout) {
        this.node.name = "TimedBlastGround";
        this.node.mouseEnabled = false;
        this.node.hitArea = this.area;
        this.node.on(Laya.Event.MOUSE_DOWN, this, this.move);
        this.node.on(Laya.Event.MOUSE_MOVE, this, this.move);
        this.ui.bindClick(this.node, event => {
            if (this.game.blastAiming) this.game.placeBlast(this.roadPoint(event));
        });
    }

    private roadPoint(event: Laya.Event): RoadPoint {
        const p = this.node.globalToLocal(this.pointer.setTo(event.stageX, event.stageY));
        return unprojectBattlePoint(this.layout, p);
    }

    private move(event: Laya.Event) {
        if (!this.game.blastAiming) return;
        const at = this.roadPoint(event);
        this.preview = this.game.battle?.road.onBattleRoad(at) ? at : null;
    }

    // 瞄准、倒数和落地共用圆心与屏幕半径；点击仍反投影到地图以提交真实落点。
    private circle(at: RoadPoint, radius: number, line: string, fill: string | null, fraction = 1) {
        const graphics = this.node.graphics;
        if (fill) drawBattleCircle(graphics, this.layout, at, radius, fill, line, 2);
        else graphics.drawLines(0, 0, battleCircleArc(this.layout, at, radius, V.segments, -Math.PI / 2, fraction * Math.PI * 2), line, 3);
    }

    update(layout: GameLayout, battle: BattleSimulation | null, events: CombatFeedback[], time: number, panelOpen: boolean) {
        this.layout = layout;
        if (this.currentBattle !== battle) {
            this.currentBattle = battle;
            this.burst = null;
            this.preview = undefined;
        }
        for (const event of events) if (event.type === "blast") this.burst = { at: event.at, start: time };
        const aiming = !panelOpen && this.game.blastAiming;
        this.node.mouseEnabled = aiming;
        this.area.setTo(0, layout.mapTop, LAYOUT.width, layout.gateY - layout.mapTop);
        this.node.graphics.clear();
        if (this.marker) this.marker.visible = false;
        if (this.impact) this.impact.visible = false;
        if (!aiming) this.preview = undefined;

        const spec = battle?.tacticNumbers.blast ?? TIMED_BLAST;
        const planted = battle && !battle.outcome ? battle.blastAt : null;
        const at = planted ?? (aiming && battle ? this.preview === undefined ? battle.road.pointAt(battle.road.length / 2) : this.preview : null);
        if (at) {
            const remaining = planted ? battle!.bellTicks * RULE.step : spec.delaySeconds;
            const flash = remaining < V.blinkSeconds && Math.floor(remaining / V.blinkSeconds * V.blinkCount * 2) % 2 === 0;
            this.circle(at, spec.radius, "#ffce78", flash ? "rgba(255,111,25,0.23)" : "rgba(255,174,58,0.11)");
            if (planted) {
                this.circle(at, spec.radius, "#fff1ad", null, 1 - remaining / spec.delaySeconds);
                this.marker ??= this.ui.image(this.node, TIMED_BLAST.icon, 0, 0, V.shell);
                this.marker.name = "TimedBlastShell";
                const foot = projectBattlePoint(layout, at), scale = battleActorScale(layout, at.y);
                this.marker.scale(scale, scale).pos(foot.x - V.shell * scale / 2, foot.y - V.shell * scale * .8);
                this.marker.alpha = flash ? .6 : 1;
                this.marker.visible = true;
            }
        }
        if (!this.burst) return;
        const age = time - this.burst.start;
        if (age >= V.burstSeconds) { this.burst = null; return; }
        const progress = age / V.burstSeconds, hit = this.burst.at;
        this.node.graphics.save();
        this.node.graphics.alpha(1 - progress);
        this.circle(hit, spec.radius * (.22 + .78 * (1 - (1 - progress) ** 2)), "#ff9b35", "rgba(255,123,30,0.18)");
        this.node.graphics.restore();
        if (!this.art.ready("night")) return;
        this.impact ??= new Laya.Sprite();
        if (!this.impact.parent) { this.impact.name = "TimedBlastImpact"; this.impact.mouseEnabled = false; this.node.addChild(this.impact); }
        this.art.applyFrame(this.impact, this.art.frameId("fx_impact_stone", age), V.impactSize * (.65 + progress * .4) * battleActorScale(layout, hit.y));
        const foot = projectBattlePoint(layout, hit);
        this.impact.pos(foot.x, foot.y);
        this.impact.alpha = 1 - progress ** 2;
        this.impact.visible = true;
    }
}
