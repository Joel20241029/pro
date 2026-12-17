import { battleActorScale, battleCircleArc, drawBattleCircle, projectBattlePoint, unprojectBattlePoint } from "./BattleProjection";
import { RULE } from "../config/RuleConfig";
import { tacticClock } from "../game/Tactics";
import { TIMED_BLAST } from "../config/TacticConfig";
import { type RoadPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { GameSession } from "../game/GameSession";
import { GameLayout } from "./GameLayout";
import { LAYOUT } from "./config/HudConfig";
import { SpriteFrames } from "./SpriteFrames";
import { UiWidgets } from "./UiWidgets";

/** 720 画布的预警线宽和炸弹图标。蘑菇云按判定圈直径显示，动画使用可暂停的表现秒。 */
const V = {
    segments: 72, shell: 148, shellAnchorY: .55, outline: 9, rim: 5, countdownInset: 12,
    clip: "fx_timed_blast_cloud", cloudRatio: .85, waveSeconds: .50, waveSweepSeconds: .25, blinkSeconds: .6, blinkCount: 2
} as const;

export class TimedBlastVisuals {
    readonly node = new Laya.Sprite();
    private readonly area = new Laya.Rectangle();
    private readonly pointer = new Laya.Point();
    private marker?: Laya.Sprite;
    private impact?: Laya.Sprite;
    private currentBattle: BattleSimulation | null = null;
    private preview: RoadPoint | null | undefined;
    private burst: { at: RoadPoint; start: number } | null = null;
    get hasImpact() { return this.burst !== null; }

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
    private circle(at: RoadPoint, radius: number, fill: string, bright: boolean) {
        drawBattleCircle(this.node.graphics, this.layout, at, radius, fill, "#803715", V.outline);
        drawBattleCircle(this.node.graphics, this.layout, at, radius, null, bright ? "#ffe083" : "#ffb43a", V.rim);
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
            const remaining = planted ? tacticClock(battle!, "TIMED_BLAST")!.bellTicks * RULE.step : spec.delaySeconds;
            const flash = remaining < V.blinkSeconds && Math.floor(remaining / V.blinkSeconds * V.blinkCount * 2) % 2 === 0;
            this.circle(at, spec.radius, flash ? "rgba(255,106,26,0.23)" : "rgba(232,108,35,0.14)", flash);
            if (planted) {
                const radius = spec.radius - V.countdownInset, fraction = Math.max(0, Math.min(1, 1 - remaining / spec.delaySeconds));
                drawBattleCircle(this.node.graphics, layout, at, radius, null, "rgba(127,57,29,0.50)", 2);
                if (fraction > 0) this.node.graphics.drawLines(0, 0,
                    battleCircleArc(layout, at, radius, V.segments, -Math.PI / 2, fraction * Math.PI * 2), "#fff1b2", 4);
                this.marker ??= this.ui.image(this.node, TIMED_BLAST.icon, 0, 0, V.shell);
                this.marker.name = "TimedBlastShell";
                const foot = projectBattlePoint(layout, at), scale = battleActorScale(layout, at.y);
                this.marker.scale(scale, scale).pos(foot.x - V.shell * scale / 2, foot.y - V.shell * scale * V.shellAnchorY);
                this.marker.alpha = flash ? .84 : 1;
                this.marker.visible = true;
            }
        }
        if (!this.burst || !this.art.ready("night")) return;
        const age = time - this.burst.start;
        const clip = this.art.animation(V.clip), seconds = clip.frameIds.length / clip.fps;
        if (age >= seconds) { this.burst = null; return; }
        const hit = this.burst.at;
        if (age < V.waveSeconds) {
            const wave = 1 - (1 - Math.min(1, age / V.waveSweepSeconds)) ** 2;
            this.node.graphics.save();
            this.node.graphics.alpha((1 - age / V.waveSeconds) ** 1.4);
            this.circle(hit, spec.radius, "rgba(255,120,30,0.13)", true);
            drawBattleCircle(this.node.graphics, layout, hit, spec.radius * (.12 + .88 * wave), null, "#ffd17a", 5 - 2 * wave);
            this.node.graphics.restore();
        }
        this.impact ??= new Laya.Sprite();
        if (!this.impact.parent) { this.impact.name = "TimedBlastImpact"; this.impact.mouseEnabled = false; this.node.addChild(this.impact); }
        this.art.applyFrame(this.impact, clip.frameIds[Math.floor(age * clip.fps)], spec.radius * 2 * V.cloudRatio);
        const foot = projectBattlePoint(layout, hit);
        this.impact.pos(foot.x, foot.y);
        this.impact.alpha = Math.min(1, (seconds - age) / (2 / clip.fps));
        this.impact.visible = true;
    }
}
