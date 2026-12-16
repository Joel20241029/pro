import { drawGroundCrack, GROUND_CRACK } from "./GroundCrack";
import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
import { NIGHT_PACE, RULE } from "../config/RuleConfig";
import { enemyPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { AnchoredTip } from "./AnchoredTip";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import { applyHeroFrame, heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

const { strike } = MAGUOCHENG;
/** 巡走使用中央建筑间空地，导航器仍校正建筑碰撞。抬升用逻辑画面像素。 */
const STROLL = [{ x: 348, y: 945 }, { x: 401, y: 949 }, { x: 404, y: 1000 }, { x: 350, y: 1005 }] as const;
/** 审定 GIF 使用更高的可见跃起、较大的对白和保留原地裂节拍。高度是屏幕逻辑像素。 */
const AIR_HEIGHT = { latest: 116, previous: 69 } as const;
// 坐摔对白在 720 宽逻辑画布上单行显示。加宽气泡给 36px 字号留出字距和内边距。
export const MAGUOCHENG_TIP = { width: 360, height: 64, font: 36, seconds: .88 } as const;
function liftAt(seconds: number, slam: NonNullable<BattleSimulation["maguocheng"]>["slam"]) {
    const latest = slam.rule === MAGUOCHENG.slam.rule;
    if (latest) {
        const span = Math.max(0, Math.min(1, (seconds - slam.rise) / (slam.land - slam.rise)));
        return Math.sin(Math.PI * span) ** .86 * AIR_HEIGHT.latest;
    }
    const span = seconds < slam.fall ? (seconds - slam.rise) / (slam.fall - slam.rise) : (slam.land - seconds) / (slam.land - slam.fall);
    return Math.sin(Math.max(0, Math.min(1, span)) * Math.PI / 2) * AIR_HEIGHT.previous;
}

export function maguochengCarryPose(battle: BattleSimulation, seq: number, layout: GameLayout) {
    const actor = battle.maguocheng, enemy = actor?.heldTarget;
    if (!enemy || enemy.seq !== seq) return;
    const { motionSeconds: s, position, slam } = actor;
    const anchor = projectBattlePoint(layout, position), foot = projectBattlePoint(layout, enemyPoint(enemy));
    const scale = heroBodyAppearance(layout, anchor.y, position).size;
    const mix = Math.max(0, Math.min(1, (s - slam.grab) / (slam.rise - slam.grab), (slam.land - s) / (slam.land - slam.fall)));
    const holdHeight = slam.rule === MAGUOCHENG.slam.rule ? 33 : 36;
    return { x: foot.x + (anchor.x - foot.x) * mix, y: foot.y + (anchor.y - foot.y) * mix,
        depth: anchor.y + (actor.direction === "UP" ? -.03 : .03),
        air: { lift: liftAt(s, slam) * scale + mix * holdHeight * scale, degrees: 0 } };
}

export class MaguochengVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly shadow = new Laya.Sprite();
    private readonly impactNode = new Laya.Sprite();
    private readonly walk: WalkAnimation;
    private readonly bounds = new Laya.Rectangle();
    private battle: BattleSimulation | null = null;
    private impact: { event: Extract<CombatFeedback, { type: "maguochengHit" }>; time: number } | null = null;
    private speaking = false;
    private lastSeconds = 0;
    private previousAttack = false;
    private recoverUntil = 0;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames, private readonly tip: AnchoredTip) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = MAGUOCHENG.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:maguocheng";
        this.impactNode.name = "MaguochengSlamImpact";
        for (const node of [this.shadow, this.body, this.impactNode]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    get hasImpact() { return this.impact !== null; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time = 0,
        day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.impact = null;
            this.previousAttack = false;
            this.recoverUntil = 0;
            this.speaking = false;
            this.tip.hide();
            this.walk.reset();
        }
        for (const event of events) if (event.type === "maguochengHit" && event.slam) this.impact = { event, time };
        if (this.impact && time - this.impact.time >= GROUND_CRACK.seconds) this.impact = null;
        const hero = battle?.heroReady(MAGUOCHENG.actorId) && !battle.outcome && this.art.ready("night") ? battle.maguocheng : null;
        const opacity = heroGateOpacity(layout, hero?.position);
        this.body.alpha = this.shadow.alpha = opacity;
        this.body.visible = this.shadow.visible = (day || !!hero) && this.art.ready("village") && opacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        const depth: WorldItem[] = [];
        if (this.body.visible) {
            const dir = hero?.direction ?? this.stroll.direction, mirror = dir === "LEFT";
            const side = (mirror ? "right" : dir.toLowerCase());
            const root = `${MAGUOCHENG.spritePrefix}_${side}`;
            const at = hero ? projectBattlePoint(layout, hero.position) : this.stroll.position(layout);
            const { frameScale, size } = heroBodyAppearance(layout, at.y, hero?.position);
            const width = this.art.widthForVisibleHeight(`${MAGUOCHENG.spritePrefix}_down_idle`, WORLD_ART.heroStandingHeight);
            const walking = hero ? hero.motion === "walk" : this.stroll.walking;
            const walkFrame = this.walk.frameAt(MAGUOCHENG.actorId, { ...at, direction: dir, walking }, root + "_walk", width * frameScale, layout,
                hero ? time / NIGHT_PACE.presentationRate : time);
            const seconds = hero?.motionSeconds ?? 0;
            const attack = hero?.motion === "attack", special = hero?.motion === "slam";
            const rounded = seconds + (battle ? RULE.step / battle.normalPace / 2 + 1e-6 : 0);
            const slam = hero?.slam;
            if (this.previousAttack && !attack && !special) this.recoverUntil = time + .08;
            this.previousAttack = attack;
            let frame = walking && time < this.recoverUntil ? root + "_settle" : walkFrame;
            if (attack) frame = this.art.animation(root + "_attack").frameIds[
                strike.frameOrder[strike.frames.reduce<number>((index, start, i) => rounded >= start ? i : index, 0)]];
            else if (special && slam) {
                if (rounded < slam.grab) frame = root + "_settle";
                else if (rounded < slam.pushOff) frame = root + "_slam_crouch";
                else if (rounded < slam.rise) frame = root + "_slam_rise";
                // 腾空、下落和落地停顿共用一张坐姿；LEFT 由右侧整帧镜像。
                else if (rounded < slam.recover) frame = root + "_slam_pose";
                else frame = root + "_slam_rise";
            }
            const lift = special && slam ? liftAt(rounded, slam) * size : 0;
            applyHeroFrame(this.art, this.body, frame, width, size, mirror);
            this.body.pos(at.x, at.y - lift);
            // 落地后仅给脚印一个短促扩张，随坐摔表演时钟复位，不改变击中时点。
            const landing = special && slam ? Math.sin(Math.PI * Math.max(0, Math.min(1, (seconds - slam.land) / .16))) : 0;
            drawHeroGroundShadow(this.shadow, this.art, root + "_idle", at, width * size, mirror, lift, frame, landing);
            if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true }, { id: this.body.name, node: this.body, y: at.y });
            if (special && slam && seconds < MAGUOCHENG_TIP.seconds) {
                if (!this.speaking) this.tip.show(slam.speech, () => ({ node: this.body, bounds: this.body.getGraphicBounds(false, this.bounds) }));
                this.tip.advance(this.speaking ? Math.max(0, seconds - this.lastSeconds) : seconds);
                this.speaking = true;
            } else this.hideTip();
            this.lastSeconds = seconds;
        } else {
            this.walk.reset();
            this.hideTip();
        }
        const fx = this.impactNode;
        fx.visible = !!this.impact;
        if (this.impact) {
            const at = this.impact.event.at, s = projectBattlePoint(layout, at);
            const age = Math.max(0, time - this.impact.time);
            const radius = this.impact.event.expanded ? MAGUOCHENG.slam.radius : this.battle!.maguocheng!.slam.radius;
            const edge = projectBattlePoint(layout, { x: at.x + radius, y: at.y });
            fx.graphics.clear();
            drawGroundCrack(fx.graphics, { x: 0, y: 0 }, this.impact.event.direction, age,
                Math.abs(edge.x - s.x), battleActorScale(layout, at.y));
            fx.pos(s.x, s.y);
            depth.push({ id: fx.name, node: fx, y: s.y - .04, ground: true });
        }
        return depth;
    }

    private hideTip() {
        this.speaking = false;
        this.tip.hide();
    }
}
