import { paintActorShadow } from "./HeroGroundShadow";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { AnchoredTip } from "./AnchoredTip";
import { SPEECH } from "./config/VillagerSpeechConfig";
import { PATROL, PATROL_ACTOR_FRAMES, PATROL_SPIN_ACTOR_FRAME, PATROL_SPIN_TWIN } from "../config/PatrolConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { appearanceSeed, APPEARANCE_DOMAIN } from "../game/EnemySeed";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import type { GameSession } from "../game/GameSession";
import { PatrolRapidView } from "./PatrolRapidView";
import { patrolGroundPosition, PATROL_WAITING_SPREAD, PatrolThrowCue } from "./PatrolThrowCue";
import type { WorldItem } from "./WorldInteraction";
import type { GroundPoint } from "./VillageScene";
import { WORLD_ART } from "./config/WorldArtConfig";
import { C } from "./UiTheme";

/** 淡紫儿双人与英雄共用站姿可见高度。城门读数按同一高度预留净空。 */
export const PATROL_ACTOR_HEIGHT = WORLD_ART.villageActor.standingHeight;
// 沿用村民气泡高度与字体。长句扩宽，蓄力时在箭头侧面留出阅读空间。
const TIPS = { hint: "按住任一人往下拉，松手发射", call: PATROL.spin.name, width: 340, side: 147, callWidth: 194 } as const;
/** 蓄力的前半弧度内收回旋转站位，避免刚开始拖动时人物横跳。 */
const SPREAD_BLEND_ANGLE = .5;

export class PatrolVisuals {
    private readonly mudPlane = new Laya.Sprite();
    private readonly mudDisc = this.mudPlane.addChild(new Laya.Sprite());
    private nodes: { root: Laya.Sprite; body: Laya.Sprite; shadow: Laya.Sprite; focus: Laya.Sprite }[] = [];
    private cue: PatrolThrowCue;
    private rapidView?: PatrolRapidView;
    private hint?: AnchoredTip;
    private call?: AnchoredTip;
    private tipBattle: BattleSimulation | null = null;
    private callActor: number | undefined;
    private tipTime = 0;
    private hintBounds?: Laya.Rectangle;
    private callBounds?: Laya.Rectangle;
    constructor(private world: Laya.Sprite, private art: SpriteFrames, private game: GameSession) {
        this.cue = new PatrolThrowCue(world, game, art);
        this.mudPlane.name = "PatrolSpinGround";
        this.mudPlane.visible = this.mudPlane.mouseEnabled = this.mudDisc.mouseEnabled = false;
        this.world.addChild(this.mudPlane);
    }
    get hasLanding() { return this.cue.impact !== null || this.cue.hasRapidWords; }
    get launchAngle() { return this.cue.orbitAngle; }
    destroy() {
        this.cue.dispose();
        this.mudPlane.destroy(true);
        this.rapidView?.root.destroy(true);
        this.hint?.hide(); this.hint?.removeSelf();
        this.call?.hide(); this.call?.removeSelf();
    }

    update(battle: BattleSimulation | null, layout: GameLayout, events: CombatFeedback[] = [], time = 0, blocked = false,
        booth?: GroundPoint): WorldItem[] {
        this.cue.update(layout, battle, events, time, blocked, booth);
        this.mudPlane.visible = false;
        const patrol = battle?.outcome ? null : battle?.patrol;
        for (const { root } of this.nodes) root.visible = false;
        const depth: WorldItem[] = [];
        if (this.tipBattle !== battle) {
            this.tipBattle = battle;
            this.callActor = undefined;
            this.rapidView?.hide();
            this.hint?.hide(); this.call?.hide();
        }
        const dt = Math.max(0, time - this.tipTime);
        this.tipTime = time;
        const rapid = patrol?.rapid;
        if (rapid && !battle?.outcome) {
            if (!this.art.ready("night")) return depth;
            if (!this.rapidView) {
                this.rapidView = new PatrolRapidView(this.art);
                this.rapidView.root.zIndex = 2;
                this.rapidView.root.stackingRoot = true;
                (this.world.parent as Laya.Sprite).addChild(this.rapidView.root);
            }
            this.rapidView.update(layout, rapid, this.cue.rapidAim, rapid.elapsedSeconds,
                !blocked && this.game.patrolRapidReady && !this.game.hasFiredPatrolRapid && !this.cue.rapidAim);
            return depth;
        }
        if (this.rapidView?.root.visible) this.rapidView.hide();
        if (!battle?.patrol) return depth;
        if (!this.nodes.length) for (let i = 0; i < PATROL.squad.maxActive; i++) {
            const root = new Laya.Sprite(), body = new Laya.Sprite(), shadow = new Laya.Sprite(), focus = new Laya.Sprite();
            root.name = `PatrolActor:${i}`;
            root.mouseEnabled = body.mouseEnabled = false;
            shadow.mouseEnabled = false;
            focus.name = "PatrolReadyHalo";
            focus.mouseEnabled = false;
            // 暖米色短边随两只鞋落在地面，保留中央缺口让石板和接地影透出。
            const track = [-30, 2, -20, -6, 20, -6, 30, 2, 20, 11, -20, 11];
            focus.graphics.drawPoly(0, 0, track, "rgba(246,229,187,.30)");
            for (const side of [-1, 1]) {
                const corner = [side * 16, -6, side * 23, -6, side * 32, 2, side * 22, 11, side * 7, 11];
                focus.graphics.drawLines(0, 1, corner, C.timber, 5);
                focus.graphics.drawLines(0, 0, corner, C.cream, 3);
            }
            root.addChild(shadow);
            root.addChild(focus);
            root.addChild(body);
            this.world.addChild(root);
            this.nodes.push({ root, body, shadow, focus });
        }
        const impact = this.cue.impact;
        const age = impact ? time - impact.started : 0;
        const landing = impact && age < .32 ? [{ index: impact.actor, at: impact.at, distance: 0,
            lift: 10 * Math.sin(Math.PI * Math.min(1, age / .32)), rotation: 52 }] : [];
        const spin = patrol?.spin;
        const angle = this.cue.orbitAngle;
        const pair = spin && angle !== null ? spin.actors.map((actor, i) => ({ ...actor, ...spin.orbit(i, angle) })) : spin?.actors;
        const waitingSpread = spin?.countdownEntry && !spin.solo && spin.canGather
            ? PATROL_WAITING_SPREAD * Math.max(0, 1 - Math.abs(angle ?? 0) / SPREAD_BLEND_ANGLE) : 0;
        const actors = [...(pair ?? patrol?.units ?? []), ...landing];
        const ready = !!spin?.canGather && !blocked && this.game.patrolDragReady && (!spin.countdownEntry || angle === null);
        if (spin && !blocked && this.art.ready("night") && (angle !== null || (ready && spin.countdownEntry))) {
            // 在圆面内旋转、再压成地面透视。按靠后的脚点排序，前后换位时泥痕都在鞋底下。
            const soloReady = spin.solo && angle === null;
            const center = projectBattlePoint(layout, soloReady ? spin.actors[0].at : spin.center);
            const radius = soloReady ? 35 : PATROL.spin.shoulder + waitingSpread + 24;
            const plane = this.mudPlane;
            plane.visible = true;
            plane.pos(center.x, center.y + 2).scale(radius / 114, (soloReady ? 12 : 20) / 114);
            if (!this.mudDisc.texture) this.art.applyFrame(this.mudDisc, "fx_spin_mud_ring", 296);
            this.mudDisc.rotation = (angle ?? 0) * .3 * 180 / Math.PI;
            depth.push({ id: plane.name, y: layout.worldY(spin.center.y - PATROL.spin.orbitDepth) - 1, node: plane, ground: true });
        }
        const sameAppearance = spin?.solo || spin?.fastFlight || battle.base.night?.patrolSpinEntry === PATROL_SPIN_TWIN;
        actors.forEach((unit, i) => {
            const { root, body, shadow, focus } = this.nodes[i];
            root.visible = true;
            focus.visible = ready && !spin?.countdownEntry;
            const onFoot = spin && i < spin.actors.length && (!spin.flying || !spin.solo && i === 0);
            const at = patrolGroundPosition(layout, unit.at, onFoot ? booth : undefined, onFoot ? waitingSpread : 0);
            const scale = battleActorScale(layout, unit.at.y);
            root.scale(scale, scale).pos(at.x, at.y);
            const seed = appearanceSeed(APPEARANCE_DOMAIN.patrol, battle.base.rng.world, battle.base.day, unit.index);
            const frame = sameAppearance ? PATROL_SPIN_ACTOR_FRAME : PATROL_ACTOR_FRAMES[seed % PATROL_ACTOR_FRAMES.length];
            const width = this.art.widthForVisibleHeight(frame, PATROL_ACTOR_HEIGHT);
            this.art.applyFrame(body, frame, width);
            body.pos(0, -("lift" in unit ? (unit.lift as number ?? 0) / scale : 0));
            paintActorShadow(shadow, this.art, frame, width, false, -body.y);
            body.rotation = "rotation" in unit ? unit.rotation as number ?? 0 : 0;
            body.scale(1, 1);
            depth.push({ id: root.name, y: root.y, node: root });
        });
        this.updateTips(spin, dt);
        return depth;
    }

    private updateTips(spin: NonNullable<BattleSimulation["patrol"]>["spin"] | undefined, dt: number) {
        const scene = this.world.parent as Laya.Sprite | null;
        if (!scene || !spin) {
            this.hint?.hide(); this.call?.hide();
            return;
        }
        const [first, second] = this.nodes;
        if (!spin.countdownEntry && spin.canGather && !this.game.hasLaunchedPatrol) {
            if (!this.hint) {
                this.hint = new AnchoredTip(this.art, TIPS.width, SPEECH.height, SPEECH.font, true, Infinity);
                this.hint.name = "PatrolLaunchHint";
                this.hint.zIndex = 4;
                this.hintBounds = new Laya.Rectangle();
                scene.addChild(this.hint);
            }
            const direction = this.cue.aimHorizontal;
            const x = direction === undefined ? 0 : direction > 0 ? -TIPS.side : TIPS.side;
            const height = Math.max(first.body.height * first.root.scaleY, second.body.height * second.root.scaleY);
            const bounds = this.hintBounds!;
            bounds.setTo((first.root.x + second.root.x) / 2 + x, Math.min(first.root.y, second.root.y) - height, 0, 0);
            if (!this.hint.visible) this.hint.show(TIPS.hint, () => ({ node: this.world, bounds }));
            this.hint.advance(dt);
        } else this.hint?.hide();

        const speaker = spin.flying ? spin.actors[0] : undefined;
        if (!speaker) { this.call?.hide(); return; }
        if (this.callActor !== speaker.index) {
            this.callActor = speaker.index;
            if (!this.call) {
                this.call = new AnchoredTip(this.art, TIPS.callWidth, SPEECH.height, SPEECH.font, true, SPEECH.seconds);
                this.call.name = "PatrolLaunchCall";
                this.call.zIndex = 4;
                this.callBounds = new Laya.Rectangle();
                scene.addChild(this.call);
            }
            const bounds = this.callBounds!;
            // 双人发射时留在地面的村民站在城门正下方，喊话靠外侧，避开耐久和脚下操作条。
            if (spin.countdownEntry && !spin.solo) {
                const side = first.root.x < PATROL.spin.map.width / 2 ? -1 : 1;
                bounds.setTo(side * TIPS.side / first.root.scaleX, -PATROL_ACTOR_HEIGHT * .32, 0, 0);
            } else bounds.setTo(0, -first.body.height, 0, 0);
            this.call.show(TIPS.call, () => ({ node: first.root, bounds }));
        }
        this.call?.advance(dt);
    }
}
