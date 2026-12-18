import { ERJIE } from "../config/ErjieHeroConfig";
import { NIGHT_PACE } from "../config/RuleConfig";
import type { BattleSimulation } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import { HeroStroll } from "./HeroStroll";
import { applyHeroFrame, heroBodyAppearance, heroGateOpacity, projectHeroPoint } from "./HeroWorldAppearance";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation, heroWalkTravel } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

// 院内石径旁的巡走偏好。实际站点由 HeroStroll 与其他英雄共同避让。
const STROLL = [{ x: 262, y: 1009 }, { x: 316, y: 920 }, { x: 438, y: 920 }, { x: 382, y: 1009 }];
// 新升拳跃起约一身高，旧夜沿用原画的 49/185。投影始终留在地面。
const JUMP = { group: 1.05, legacy: 49 / 185 };

export class ErjieVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly shadow = new Laya.Sprite();
    private readonly walk: WalkAnimation;
    private battle: BattleSimulation | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = ERJIE.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:erjie";
        for (const node of [this.shadow, this.body]) {
            node.visible = node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    update(battle: BattleSimulation | null, layout: GameLayout, time = 0, day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.walk.reset();
        }
        const hero = battle?.heroReady(ERJIE.actorId) && !battle.outcome && this.art.ready("night") ? battle.erjie : null;
        const opacity = heroGateOpacity(layout, hero?.position);
        this.body.alpha = this.shadow.alpha = opacity;
        this.body.visible = this.shadow.visible = (day || !!hero) && this.art.ready("village") && opacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        if (!this.body.visible) {
            this.walk.reset();
            return [];
        }
        const direction = hero?.direction ?? this.stroll.direction, mirror = direction === "LEFT";
        const root = ERJIE.spritePrefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const at = hero ? projectHeroPoint(layout, hero.position) : this.stroll.position(layout);
        const { frameScale, size } = heroBodyAppearance(layout, at.y, hero?.position);
        const width = this.art.widthForVisibleHeight(ERJIE.spritePrefix + "_down_idle", WORLD_ART.heroStandingHeight);
        const walking = hero ? hero.motion === "walk" : this.stroll.walking;
        let frame = this.walk.frameAt(ERJIE.actorId, { ...at, direction, walking, travel: heroWalkTravel(hero, this.stroll) },
            root + "_walk", width * frameScale, layout, hero ? time / NIGHT_PACE.presentationRate : time);
        let lift = 0;
        if (hero?.motion === "attack") {
            const index = hero.punchFrame;
            frame = index < 0 ? root + "_idle" : this.art.animation(root + "_attack").frameIds[index];
        } else if (hero?.motion === "uppercut") {
            const phase = hero.jumpPhase;
            frame = this.art.animation(root + "_uppercut").frameIds[phase < 0 ? 0 : phase < 1 ? 1 : 2];
            if (phase > 0 && phase < 1) {
                const height = WORLD_ART.heroStandingHeight * size;
                const peak = hero.groupLift ? Math.min(height * JUMP.group, Math.max(0, at.y - height)) : height * JUMP.legacy;
                lift = 4 * phase * (1 - phase) * peak;
            }
        }
        applyHeroFrame(this.art, this.body, frame, width, size, mirror);
        this.body.pos(at.x, at.y - lift);
        drawHeroGroundShadow(this.shadow, this.art, root + "_idle", at, width * size, mirror, lift, frame);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        // 腾空时仍以地面脚点和怪物一起排序。
        const ground = at.y;
        return [{ id: this.shadow.name, node: this.shadow, y: ground - .01, ground: true },
            { id: this.body.name, node: this.body, y: ground }];
    }
}
