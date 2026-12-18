import { HERO_CARD_ROSTER } from "../config/HeroCardConfig";
import { HANDA } from "../config/HandaHeroConfig";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
import { MINGBO } from "../config/MingboHeroConfig";
import { RULE } from "../config/RuleConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import { ZHOUBO } from "../config/ZhouboHeroConfig";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import type { SibeierCopy } from "../game/SibeierSortie";
import { WORLD_ART } from "./config/WorldArtConfig";
import type { GameLayout } from "./GameLayout";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { applyHeroFrame, heroBodyAppearance, projectHeroPoint } from "./HeroWorldAppearance";
import type { SpriteFrames } from "./SpriteFrames";
import { displayedHeroDistance } from "../game/HeroWalkStep";
import { heroWalkTravel, heroWheelFrame, WalkAnimation } from "./WalkAnimation";
import { ZHAO_WHEEL_PHASES } from "./ZhaoVisuals";
import type { WorldItem } from "./WorldInteraction";
import { ZHOUBO_DEMON_SCALE } from "./ZhouboVisuals";
import { ZhaiyiSlam } from "./ZhaiyiVisuals";

/** 只绘制分身本身和已经出手的普攻，不注册第二套村民交互、气泡或职业技能。 */
export class SibeierCopyVisuals {
    private readonly body = new Laya.Sprite();
    private readonly shadow = new Laya.Sprite();
    private readonly walk = new WalkAnimation(this.art);
    private readonly slam = new ZhaiyiSlam();
    private copy?: SibeierCopy;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.body.name = "SibeierDouble";
        this.shadow.name = "SibeierDoubleShadow";
        for (const node of [this.body, this.shadow]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    update(copy: SibeierCopy | undefined, tick: number, layout: GameLayout, depth: WorldItem[]) {
        if (this.copy !== copy) {
            this.copy = copy;
            this.walk.reset();
            this.slam.reset();
        }
        this.body.visible = this.shadow.visible = !!copy && tick < copy.until;
        if (!this.body.visible) return;
        const { actor, id } = copy!;
        const at = projectHeroPoint(layout, actor.position);
        const { size } = heroBodyAppearance(layout, at.y, actor.position);
        const pose = "owner" in actor ? actor.owner : "main" in actor ? actor.main : actor;
        const direction = pose.direction, left = direction === "LEFT", heading = left ? "right" : direction.toLowerCase();
        const model = HERO_CARD_ROSTER.find(row => row.actorId === id)!;
        const prefix = id === ZHOUBO.actorId ? ZHOUBO.demonPrefix : model.spritePrefix;
        const root = prefix + "_" + heading;
        const height = WORLD_ART.heroStandingHeight * (id === ZHOUBO.actorId ? ZHOUBO_DEMON_SCALE : 1);
        let width = this.art.widthForVisibleHeight(prefix + "_down_idle", height);
        const walking = "motion" in pose ? pose.motion === "walk" : pose.walking;
        let frame: string;
        let lift = 0;
        if (id === ZHAO.actorId && "flight" in actor && "walking" in actor) {
            const phase = heroWheelFrame(displayedHeroDistance(pose), ZHAO_WHEEL_PHASES);
            frame = heading === "right" ? root + "_roll_0" + phase : root + "_idle";
            if (heading === "right" && actor.attackAt !== null && tick > actor.attackAt)
                frame = root + "_attack_0" + (actor.flight ? 2 + Number(tick > actor.flight.start) : 1);
        } else if ("main" in actor && !actor.ranged) {
            const age = actor.attackAge(actor.main, tick);
            const hover = [0, 1, 2, 1][Math.floor(tick * RULE.step * 6) % 4];
            frame = prefix + "_pink_" + heading + (age >= 0 ? "_rush" : "_hover_" + hover);
        } else {
            const travel = heroWalkTravel(pose);
            frame = this.walk.frameAt(this.body.name, { ...at, direction, walking, travel },
                root + "_walk", width * size, layout, tick * RULE.step);
            if ("walking" in actor && actor.attackAt !== null) {
                const clip = this.art.animation(root + "_attack"), f = actor.flight, release = clip.contactFrame!;
                const index = f ? release + Math.floor((tick - f.start) * (clip.frameIds.length - release) / (f.landing - f.start)) :
                    Math.min(release - 1, Math.floor((tick - actor.attackAt) * release / actor.fieldReleaseDelay));
                frame = clip.frameIds[Math.min(index, clip.frameIds.length - 1)];
            } else if ("main" in actor && actor.main.attack) {
                const age = actor.attackAge(actor.main, tick) * RULE.step;
                frame = this.art.animation(root + "_throw").frameIds[age < HANDA.day.windup ? 0 :
                    1 + Math.min(2, Math.floor(3 * (age - HANDA.day.windup) / (HANDA.day.pose - HANDA.day.windup)))];
            } else if (id === ZHAIYI.actorId && "motionSeconds" in pose && "motion" in pose) {
                const slam = this.slam.sample(this.art, root, tick, pose.motion, pose.motionSeconds);
                if (slam) {
                    frame = slam.frame;
                    lift = slam.lift * size;
                }
            } else if (id === SONGLEI.actorId && "motionSeconds" in pose && "motion" in pose && pose.motion === "attack") {
                frame = this.art.frameId(root + "_single_attack", pose.motionSeconds);
            } else if ("punchFrame" in pose) {
                if (pose.motion === "attack") frame = pose.punchFrame < 0 ? root + "_idle" : this.art.animation(root + "_attack").frameIds[pose.punchFrame];
            } else if ("motion" in pose && pose.motion === "attack") {
                const clip = this.art.animation(root + "_attack");
                if (id === HERO.actorId) width *= clip.canvas.w / this.art.animation(root + "_walk").canvas.w;
                let index: number;
                if ("attackFrame" in actor) index = actor.attackFrame;
                else if ("motionStep" in pose) index = MINGBO.strike.frameStartSteps.reduce<number>((k, t, i) => pose.motionStep >= t ? i : k, 0);
                else if ("motionTicks" in pose) {
                    const release = "poseTicks" in pose ? pose.fieldReleaseDelay : Math.round(ZHOUBO.shot.windup / RULE.step);
                    const end = "poseTicks" in pose ? pose.poseTicks : Math.round(ZHOUBO.shot.pose / RULE.step);
                    const hit = clip.contactFrame!;
                    index = pose.motionTicks < release ? Math.floor(pose.motionTicks * hit / release) :
                        hit + Math.floor((pose.motionTicks - release) * (clip.frameIds.length - hit) / (end - release));
                } else if (id === MAGUOCHENG.actorId) {
                    const strike = MAGUOCHENG.strike;
                    index = strike.frameOrder[strike.frames.reduce<number>((k, t, i) => pose.motionSeconds >= t ? i : k, 0)];
                } else index = Math.floor(pose.motionSeconds * clip.fps);
                frame = clip.frameIds[Math.min(index, clip.frameIds.length - 1)];
            }
        }
        applyHeroFrame(this.art, this.body, frame, width, size, left);
        this.body.pos(at.x, at.y - lift);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, left, lift);
        depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .02, ground: true },
            { id: this.body.name, node: this.body, y: at.y });
        return { at, height: height * size };
    }
}
