import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { ERBAI } from "../config/ErbaiHeroConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { ErbaiHit } from "../game/ErbaiSortie";
import { villageActorScale, type GameLayout } from "./GameLayout";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 白天沿中央南侧空地巡村。箭头用头顶基线定位，避开挥棒时变化的外接框。 */
const STROLL = [{ x: 399, y: 974 }, { x: 371, y: 949 }, { x: 423, y: 905 }] as const;
const MARK_HEIGHT = WORLD_ART.villageActor.standingHeight + 21;
// 接触格只在画面上短暂锁定，下一棒仍按模拟的真实节拍运行。
const CONTACT = { live: .05, settle: .14 };

export class ErbaiVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly walk: WalkAnimation;
    private readonly shadow = new Laya.Sprite();
    private readonly up = new Laya.Sprite();
    private readonly down = new Laya.Sprite();
    private battle: BattleSimulation | null = null;
    private contact: { event: ErbaiHit; at: number } | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = ERBAI.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:erbai";
        this.shadow.graphics.drawEllipse(0, 1, 16, 5, "rgba(48,29,31,.38)", null, 0);
        this.up.name = "ErbaiAudienceUp";
        this.down.name = "ErbaiAudienceDown";
        this.up.graphics.drawPoly(0, 0, [0, -11, 11, 0, 5, 0, 5, 9, -5, 9, -5, 0, -11, 0], "#8ed256", "#304926", 2.4);
        this.down.graphics.drawPoly(0, 0, [0, 11, 11, 0, 5, 0, 5, -9, -5, -9, -5, 0, -11, 0], "#f48673", "#62312e", 2.4);
        for (const node of [this.up, this.down]) {
            node.visible = node.mouseEnabled = false;
            this.body.addChild(node);
        }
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
        if (this.contact && time - this.contact.at >= CONTACT.settle) this.contact = null;
        for (const event of events) if (event.type === "erbaiHit" && event.hurt.length)
            this.contact = { event, at: time };
        const hero = battle?.heroReady(ERBAI.actorId) ? battle.erbai : null;
        const active = hero && hero.phase !== "resting" && this.art.ready("night") && (!battle?.outcome || this.contact) ? hero : null;
        this.body.visible = this.shadow.visible = (day || !!active) && this.art.ready("village");
        this.body.mouseEnabled = this.body.visible && day && pickable;
        const fighting = !!active && !battle?.outcome && !battle?.scheduler?.resting(ERBAI.actorId);
        this.up.visible = fighting && active.audience.difference > 0;
        this.down.visible = fighting && active.audience.difference < 0;
        if (!this.body.visible) {
            this.walk.reset();
            return [];
        }
        const width = this.art.widthForVisibleHeight(ERBAI.spritePrefix + "_down_idle", WORLD_ART.villageActor.standingHeight);
        const contact = active && this.contact && (battle?.outcome || time - this.contact.at < CONTACT.live) ? this.contact.event : undefined;
        const direction = contact?.direction ?? active?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = ERBAI.spritePrefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const position = contact?.at ?? active?.position;
        const at = position ? projectBattlePoint(layout, position) : this.stroll.position(layout);
        const scale = position ? battleActorScale(layout, position.y) : villageActorScale(layout, at.y);
        const walking = active ? !contact && active.motion === "walk" : this.stroll.walking;
        const walkFrame = this.walk.frameAt(ERBAI.actorId, { ...at, direction, walking }, root + "_walk", width, layout, time);
        const attack = active && (contact || active.motion === "attack");
        const frame = attack ? this.art.frameId(root + "_attack", contact ? ERBAI.contactSeconds : active.motionSeconds) : walkFrame;
        this.art.applyFrame(this.body, frame, width * scale);
        this.body.scaleX = mirror ? -1 : 1;
        this.body.pos(at.x, at.y);
        for (const mark of [this.up, this.down]) mark.pos(this.body.pivotX, this.body.pivotY - MARK_HEIGHT);
        this.shadow.scale(scale, scale);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width * scale, mirror);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        return [
            { id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y },
        ];
    }
}
