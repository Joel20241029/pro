import { battleActorScale, projectBattlePoint, battleScreenX, drawBattleRange } from "./BattleProjection";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { villageActorScale, type GameLayout } from "./GameLayout";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 白天沿村南空地行走，与二楠灶房路线分开。夜间足点由模拟给出。 */
const STROLL = [{ x: 336, y: 986 }, { x: 281, y: 960 }, { x: 315, y: 923 }] as const;
/** 原定稿的 200 像素母画布与 102 像素站姿定标，共用于翟毅所有世界动作。待机重绘的透明边不参与定标。 */
const WORLD_CANVAS_WIDTH = WORLD_ART.villageActor.standingHeight * (200 / 102);
const CONTACT_VISIBLE_SECONDS = .13;
const LIVE_CONTACT_SECONDS = .05;
/** 强化的外扩只用于提示状态切换，判定半径当步已由战斗模型生效。 */
const AURA_EXPAND_SECONDS = .34;

export class ZhaiyiVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly walk: WalkAnimation;
    private readonly shadow = new Laya.Sprite();
    private readonly aura = new Laya.Sprite();
    private battle: BattleSimulation | null = null;
    private boostAt = -Infinity;
    private contact: { event: Extract<CombatFeedback, { type: "zhaiyiHit" }>; at: number } | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = ZHAIYI.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:zhaiyi";
        this.shadow.graphics.drawEllipse(0, 1, 16, 5, "rgba(48,29,31,.38)", null, 0);
        this.aura.name = "ZhaiyiStenchAura";
        for (const node of [this.aura, this.shadow, this.body]) {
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
            this.boostAt = -Infinity;
        }
        const hero = battle?.heroReady(ZHAIYI.actorId) ? battle.zhaiyi : null;
        if (this.contact && time - this.contact.at >= CONTACT_VISIBLE_SECONDS) this.contact = null;
        for (const event of events) {
            if (event.type === "zhaiyiHit" && event.hurt.length) this.contact = { event, at: time };
            if (event.type === "zhaiyiAura" && event.boosted) this.boostAt = time;
        }
        const active = hero && hero.phase !== "resting" && this.art.ready("night") && (!battle?.outcome || this.contact) ? hero : null;
        this.aura.visible = false;
        const depth: WorldItem[] = [];
        this.body.visible = this.shadow.visible = (day || !!active) && this.art.ready("village");
        this.body.mouseEnabled = this.body.visible && day && pickable;
        if (!this.body.visible) {
            this.walk.reset();
            return depth;
        }
        const width = WORLD_CANVAS_WIDTH;
        const contact = active && this.contact && (battle?.outcome || time - this.contact.at < LIVE_CONTACT_SECONDS) ? this.contact.event : undefined;
        const direction = contact?.direction ?? active?.direction ?? this.stroll.direction;
        const mirror = direction === "LEFT";
        const root = ZHAIYI.spritePrefix + "_" + (mirror ? "right" : direction.toLowerCase());
        const position = contact?.at ?? active?.position;
        const at = position ? projectBattlePoint(layout, position) : this.stroll.position(layout);
        const scale = position ? battleActorScale(layout, position.y) : villageActorScale(layout, at.y);
        const walking = active ? !contact && active.motion === "walk" : this.stroll.walking;
        const walkFrame = this.walk.frameAt(ZHAIYI.actorId, { ...at, direction, walking }, root + "_walk", width, layout, time);
        const attack = active && (contact || active.motion === "attack");
        const frame = attack ? this.art.frameId(root + "_attack", contact ? ZHAIYI.contactSeconds : active.motionSeconds) : walkFrame;
        this.art.applyFrame(this.body, frame, width * scale);
        this.body.scaleX = mirror ? -1 : 1;
        this.body.pos(at.x, at.y);
        this.shadow.scale(scale, scale);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width * scale, mirror);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        if (active?.auraActive && !battle?.outcome) {
            const radius = active.auraRadius;
            const { x, y } = active.position;
            const near = layout.worldY(y - radius), far = layout.worldY(y + radius);
            this.aura.visible = true;
            this.aura.graphics.clear();
            drawBattleRange(this.aura.graphics, layout, active.position, radius,
                active.auraBoosted ? "rgba(168,192,66,.13)" : "rgba(170,180,75,.08)",
                active.auraBoosted ? "rgba(224,218,103,.72)" : "rgba(143,151,52,.55)", active.auraBoosted ? 2.6 : 1.6);
            const bloom = (time - this.boostAt) / AURA_EXPAND_SECONDS;
            if (active.auraBoosted && bloom < 1) {
                const spread = 1 - .42 * (1 - bloom) ** 2;
                drawBattleRange(this.aura.graphics, layout, active.position, radius * spread,
                    null, `rgba(222,238,111,${(1 - bloom) * .85})`, 2.3);
            }
            // 圈边短气纹只做淡淡的滚动，判定仍以战斗地图上的半径为准。
            for (const offset of [-.75, .64, .35]) {
                const base = layout.worldY(y) + offset * (far - near) / 4;
                const lean = Math.sin(time * 5 + offset * 6) * 4;
                this.aura.graphics.drawLines(battleScreenX(layout, x + radius * offset, layout.referenceY(base)), base, [0, 0, -3, -6, 2 + lean, -12, lean, -19],
                    "rgba(134,146,56,.48)", 2);
            }
            depth.push({ id: this.aura.name, node: this.aura, y: layout.worldY(y) - .03, ground: true });
        }
        depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y });
        return depth;
    }
}
