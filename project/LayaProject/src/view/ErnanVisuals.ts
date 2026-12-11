import { projectBattlePoint } from "./BattleProjection";
import { ERNAN } from "../config/ErnanHeroConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import { heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 二楠白天沿村南灶房附近走动。夜间足点由战斗模拟给出。 */
const STROLL = [{ x: 382, y: 984 }, { x: 422, y: 987 }, { x: 406, y: 940 }] as const;
const CONTACT_VISIBLE_SECONDS = .13;
const LIVE_CONTACT_SECONDS = .05;

export class ErnanVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly walk: WalkAnimation;
    private readonly shadow = new Laya.Sprite();
    private battle: BattleSimulation | null = null;
    private contact: { event: Extract<CombatFeedback, { type: "ernanHit" }>; at: number } | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = ERNAN.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:ernan";
        this.shadow.graphics.drawEllipse(0, 1, 16, 5, "rgba(48,29,31,.38)", null, 0);
        for (const node of [this.shadow, this.body]) {
            node.mouseEnabled = node.visible = false;
            world.addChild(node);
        }
    }

    get hasImpact() { return this.contact !== null; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[],
        time = 0, day = false, pickable = false): WorldItem[] {
        if (this.battle !== battle) {
            this.battle = battle;
            this.walk.reset();
            this.contact = null;
        }
        const hero = battle?.heroReady(ERNAN.actorId) ? battle.ernan : null;
        if (this.contact && time - this.contact.at >= CONTACT_VISIBLE_SECONDS) this.contact = null;
        for (const event of events) if (event.type === "ernanHit" && event.hurt.length)
            this.contact = { event, at: time };
        const active = hero && this.art.ready("night") && (!battle?.outcome || this.contact) ? hero : null;
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, active?.position);
        this.body.visible = this.shadow.visible = (day || !!active) && this.art.ready("village") && gateOpacity > 0;
        this.body.mouseEnabled = this.body.visible && day && pickable;
        if (!this.body.visible) {
            this.walk.reset();
            return [];
        }
        const width = this.art.widthForVisibleHeight(ERNAN.spritePrefix + "_down_idle", WORLD_ART.heroStandingHeight);
        const contact = active && this.contact && (battle?.outcome || time - this.contact.at < LIVE_CONTACT_SECONDS) ? this.contact.event : undefined;
        const direction = contact?.direction ?? active?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = ERNAN.spritePrefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const position = contact?.at ?? active?.position;
        const at = position ? projectBattlePoint(layout, position) : this.stroll.position(layout);
        const { frameScale: scale, multiplier, size } = heroBodyAppearance(layout, at.y, position);
        const walking = active ? !contact && active.motion === "walk" : this.stroll.walking;
        const walkFrame = this.walk.frameAt(ERNAN.actorId, { ...at, direction, walking }, root + "_walk", width, layout, time);
        const attack = active && (contact || active.motion === "attack");
        const frame = attack ? this.art.frameId(root + "_attack", contact ? ERNAN.contactSeconds : active.motionSeconds) : walkFrame;
        this.art.applyFrame(this.body, frame, width * scale);
        this.body.scaleX = mirror ? -multiplier : multiplier;
        this.body.scaleY = multiplier;
        this.body.pos(at.x, at.y);
        this.shadow.scale(size, size);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, mirror);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        return [{ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y }];
    }
}
