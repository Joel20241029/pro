import { CAODAZHUANG_RELEASE } from "./CaodazhuangVisuals";
import { ZHAO } from "../config/ZhaoHeroConfig";
import { RULE } from "../config/RuleConfig";
import { SIBEIER as C } from "../config/SibeierHeroConfig";
import type { RoadPoint } from "../game/BattleRoad";
import type { BattleSimulation } from "../game/BattleSimulation";
import type { SibeierCopy } from "../game/SibeierSortie";
import type { AnchoredTip } from "./AnchoredTip";
import { projectBattlePoint } from "./BattleProjection";
import { WORLD_ART } from "./config/WorldArtConfig";
import type { GameLayout } from "./GameLayout";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import { applyHeroFrame, heroAttachedScale, heroBodyAppearance, heroGateOpacity, projectHeroPoint } from "./HeroWorldAppearance";
import { SibeierCopyVisuals } from "./SibeierCopyVisuals";
import type { SpriteFrames } from "./SpriteFrames";
import { heroWalkTravel, WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";

// 白天经村中空地绕行，夜间位置统一取战斗脚点。
const STROLL = [{ x: 368, y: 902 }, { x: 416, y: 958 }, { x: 349, y: 999 }, { x: 306, y: 936 }] as const;
// 母稿为六格透明特效。蓝色书页的地面接触点位于每格下部，金色光环以中心定位。
const PORTAL = [.8, .792, .792, .833, .833, .833] as const;
const clamp = (value: number) => Math.max(0, Math.min(1, value));

export class SibeierVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly walk = new WalkAnimation(this.art, WORLD_ART.villageActor.walkCycleSeconds);
    private readonly shadow = new Laya.Sprite();
    private readonly rear = new Laya.Sprite();
    private readonly front = new Laya.Sprite();
    private readonly bounds = new Laya.Rectangle();
    private readonly double: SibeierCopyVisuals;
    private battle: BattleSimulation | null = null;
    private recovery?: { clip: string; pose: number; since: number };
    private speakingAt = -Infinity;
    private speechAge = 0;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames, private readonly tip: AnchoredTip) {
        this.body.name = C.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:sibeier";
        this.rear.name = "SibeierPages";
        this.front.name = "SibeierPrayer";
        for (const node of [this.shadow, this.rear, this.body, this.front]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
        this.double = new SibeierCopyVisuals(world, art);
    }

    update(battle: BattleSimulation | null, layout: GameLayout, allies: readonly Laya.Sprite[], time = 0,
        day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.walk.reset();
            this.recovery = undefined;
            this.tip.hide();
            this.speakingAt = -Infinity;
        }
        for (const node of [this.front, this.rear]) if (node.visible) {
            node.graphics.clear();
            node.visible = false;
        }
        const hero = battle && battle.sibeier && battle.heroReady(C.actorId) && !battle.outcome && this.art.ready("night")
            ? battle.sibeier : null;
        const depth: WorldItem[] = [];
        const tick = battle ? battle.tick - 1 : 0, dt = battle ? RULE.step / battle.normalPace : 0;
        const opacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, hero?.position);
        this.body.visible = this.shadow.visible = (day || !!hero) && this.art.ready("village") && opacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        if (this.body.visible) {
            const direction = hero?.direction ?? this.stroll.direction;
            const left = direction === "LEFT", root = C.spritePrefix + "_" + (left ? "right" : direction.toLowerCase());
            const at = hero ? projectHeroPoint(layout, hero.position) : this.stroll.position(layout);
            const { frameScale, size } = heroBodyAppearance(layout, at.y, hero?.position);
            const width = this.art.widthForVisibleHeight(C.spritePrefix + "_down_idle", WORLD_ART.heroStandingHeight);
            // 起步和停步始终采过脚格，施法遮挡时同样登记停步，避免首个恢复帧跳过半步。
            const walking = hero ? hero.motion === "walk" : this.stroll.walking;
            let frame = this.walk.frameAt(C.actorId, { ...at, direction, walking, travel: heroWalkTravel(hero, this.stroll) },
                root + "_walk", width * frameScale, layout, hero ? tick * dt : time);
            if (hero?.cast) {
                const { action, start } = hero.cast, elapsed = tick - start;
                let pose = 0;
                for (const [seconds, index] of C[action].frames) if (elapsed >= Math.round(seconds / dt)) pose = index;
                const clip = root + (action === "copy" ? "_copy" : "_attack");
                frame = this.art.animation(clip).frameIds[pose];
                this.recovery = pose > 0 ? { clip, pose, since: tick } : undefined;
                const h = WORLD_ART.heroStandingHeight * size, age = elapsed * dt;
                if (action === "copy") {
                    const f = Math.min(5, Math.floor(age * 6));
                    this.place(this.rear, "fx_sibeier_portal_" + f, at.x, at.y, h * 1.36, .88, PORTAL[f]);
                    if (pose >= 3) this.place(this.front, "fx_sibeier_halo_0", at.x, at.y - 1.05*h, h * .82, .9);
                } else if (pose >= 2) {
                    const hand = left ? -.34 : direction === "RIGHT" ? .34 : direction === "DOWN" ? -.27 : .23;
                    this.place(this.front, "fx_sibeier_halo_" + Math.max(0, Math.min(5, Math.floor((age - .34) * 15))),
                        at.x + hand*h, at.y - .42*h, h * .39, 1);
                }
            } else if (hero && !walking && this.recovery && this.recovery.clip.startsWith(root + "_")) {
                // 魅惑打断悬书时按已到达的姿势收回。只收书，不续计施法、补发效果或占用新的行走。
                const { clip, pose, since } = this.recovery;
                const index = pose - Math.floor((tick - since) * dt / .05);
                if (index >= 0) frame = this.art.animation(clip).frameIds[index];
                else this.recovery = undefined;
            } else this.recovery = undefined;
            applyHeroFrame(this.art, this.body, frame, width, size, left);
            this.body.pos(at.x, at.y);
            drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, left);
            if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
            depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .02, ground: true },
                { id: C.actorId, node: this.body, y: at.y });
        } else this.walk.reset();

        const p = hero?.blessing;
        const target = p && allies.find(node => node.name === p.id && node.visible && node.alpha > 0);
        if (p && target) {
            const age = (tick - p.from) * dt;
            const h = WORLD_ART.heroStandingHeight * target.scaleY;
            const head = target.getGraphicBounds(false, this.bounds);
            const top = target.y + (head.y - target.pivotY) * target.scaleY;
            const glow = Math.min(1, (p.until - tick) * dt / .24);
            const entry = clamp(age / .34);
            const f = Math.min(3, Math.floor(age * 12));
            this.place(this.front, "fx_sibeier_halo_" + f, target.x, top - .19*h,
                h * (.91 - .36*entry + .025*Math.sin(age*8)), glow);
            if (age < C.prayer.tipSeconds) {
                if (this.speakingAt !== p.from || !this.tip.visible) {
                    this.speakingAt = p.from;
                    this.speechAge = 0;
                    this.tip.show(C.prayer.tip, () => {
                        const bounds = target.getGraphicBounds(false, this.bounds);
                        bounds.y -= WORLD_ART.heroStandingHeight * .39;
                        return { node: target, bounds };
                    });
                }
                this.tip.advance(age - this.speechAge);
                this.speechAge = age;
            } else this.tip.hide();
        } else this.tip.hide();

        const copy = hero?.copy;
        const double = this.double.update(copy, tick, layout, depth);
        if (copy) {
            this.projectile(copy, tick, layout);
            if (double) {
                const { at, height: h } = double;
                const age = (tick - copy.born) * dt, left = (copy.until - tick) * dt;
                const f = age < .48 ? Math.floor(age * 12) : left < .36 ? Math.min(5, 2 + Math.floor((.36-left)*12)) : 1;
                const flash = age < .48 || left < .36;
                this.place(this.rear, "fx_sibeier_portal_" + f, at.x, at.y + h*.04, h * (flash ? 1.68 : 1.14),
                    flash ? 1 : .76 + .12*Math.sin(age*7), PORTAL[f]);
                if (!flash) this.place(this.front, "fx_sibeier_portal_0", at.x, at.y - h*1.05, h*.84, .95, .8);
            }
        }
        if (this.rear.visible) depth.push({ id: this.rear.name, node: this.rear, y: Math.min(this.body.y, double?.at.y ?? this.body.y) - .03 });
        if (this.front.visible) depth.push({ id: this.front.name, node: this.front, y: Infinity });
        return depth;
    }

    private place(layer: Laya.Sprite, id: string, x: number, y: number, width: number, alpha: number, anchorY = .5) {
        const tex = this.art.get(id), height = width * tex.sourceHeight / tex.sourceWidth;
        layer.graphics.drawTexture(tex, x - width/2, y - anchorY*height, width, height, null, alpha);
        layer.visible = true;
    }

    private projectile(copy: SibeierCopy, tick: number, layout: GameLayout) {
        const a = copy.actor;
        const shot = "note" in a ? a.note : "egg" in a ? a.egg : "ball" in a ? a.ball : "projectile" in a ? a.projectile :
            "projectiles" in a ? a.projectiles[0] : "flight" in a ? a.flight : undefined;
        if (!shot) return;
        const origin = "origin" in shot ? shot.origin : shot.from;
        const from = projectHeroPoint(layout, origin);
        const to = projectBattlePoint(layout, "aim" in shot ? shot.aim : "at" in shot ? shot.at : shot.point);
        const start = "thrown" in shot ? shot.thrown : "release" in shot ? shot.release : shot.start;
        const u = clamp((tick-start) / (("landing" in shot ? shot.landing : shot.contact) - start));
        // 复制体也从弹弓叉口离手。其余职业保持原有起点和抛物线。
        const height = WORLD_ART.heroStandingHeight;
        if ("projectiles" in a) {
            const kidney = a.projectiles[0];
            const [dx, dy] = CAODAZHUANG_RELEASE[kidney.direction];
            const size = height * heroAttachedScale(layout, kidney.origin);
            from.x += dx * size;
            from.y += dy * size;
        } else from.y -= height * .46;
        const x = from.x + u*(to.x-from.x), y = from.y + u*(to.y - height*.46 - from.y) - height*Math.sin(u*Math.PI)*.32;
        const id = "egg" in a ? "fx_mengzhaoyi_egg" : "projectiles" in a ? "fx_caodazhuang_kidney" :
            "main" in a ? "fx_handa_bra" : "walking" in a && copy.id !== ZHAO.actorId ? "delivery_bag" : "fx_sibeier_portal_0";
        this.place(this.front, id, x, y, id === "fx_sibeier_portal_0" ? 76 : 30, 1);
    }
}
