import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import { heroBodyAppearance, heroGateOpacity } from "./HeroWorldAppearance";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 白天沿村南空地行走，与二楠灶房路线分开。夜间足点由模拟给出。 */
const STROLL = [{ x: 336, y: 986 }, { x: 281, y: 960 }, { x: 315, y: 923 }] as const;
/** 原定稿的 200 像素母画布与 102 像素站姿定标，共用于翟毅所有世界动作。待机重绘的透明边不参与定标。 */
const WORLD_CANVAS_WIDTH = WORLD_ART.heroStandingHeight * (200 / 102);
const CONTACT_VISIBLE_SECONDS = .13;
const LIVE_CONTACT_SECONDS = .05;
const STENCH_ART = WORLD_ART.zhaiyiStench;
/** 对应审定小样的六团常驻雾和四团强化雾。前两项是半径内方向，末项是相位或出场延时。 */
const DRIFT_PUFFS = [[-.85, -.12, 0], [-.52, .49, .16], [-.29, -.62, .37],
    [.18, .73, .54], [.43, -.37, .68], [.86, .20, .80]] as const;
const SPREAD_PUFFS = [[-1, -.17, 0], [.87, -.31, .10], [.64, .46, .19], [-.59, .56, .27]] as const;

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
        const gateOpacity = this.body.alpha = this.shadow.alpha = heroGateOpacity(layout, active?.position);
        this.body.visible = this.shadow.visible = (day || !!active) && this.art.ready("village") && gateOpacity > 0;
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
        const { frameScale: scale, multiplier, size } = heroBodyAppearance(layout, at.y, position);
        const walking = active ? !contact && active.motion === "walk" : this.stroll.walking;
        const walkFrame = this.walk.frameAt(ZHAIYI.actorId, { ...at, direction, walking }, root + "_walk", width, layout, time);
        const attack = active && (contact || active.motion === "attack");
        const frame = attack ? this.art.frameId(root + "_attack", contact ? ZHAIYI.contactSeconds : active.motionSeconds) : walkFrame;
        this.art.applyFrame(this.body, frame, width * scale);
        this.body.scaleX = mirror ? -multiplier : multiplier;
        this.body.scaleY = multiplier;
        this.body.pos(at.x, at.y);
        this.shadow.scale(size, size);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width * size, mirror);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        if (active?.auraActive && !battle?.outcome) {
            const radius = active.auraRadius;
            const { x, y } = active.position;
            const anchor = projectBattlePoint(layout, active.position);
            const depthScale = battleActorScale(layout, y);
            const boost = active.auraBoosted;
            const texture = this.art.get(STENCH_ART.frame);
            const graphics = this.aura.graphics;
            this.aura.visible = true;
            graphics.clear();
            for (const [dx, dy, phase] of DRIFT_PUFFS) {
                const age = (time / STENCH_ART.driftSeconds + phase) % 1;
                const reach = .43 + .57 * age;
                const foot = projectBattlePoint(layout, { x: x + dx * radius * reach, y: y + dy * radius * reach });
                const width = (67 + 35 * age) * depthScale;
                const height = (48 + 18 * age) * depthScale;
                const alpha = (boost ? .76 : .64) * Math.min(1, age / .23, (1 - age) / .33);
                graphics.drawTexture(texture, foot.x - width / 2, foot.y - height / 2 - (6 + 19 * age) * depthScale,
                    width, height, undefined, alpha);
            }
            if (boost) for (const [dx, dy, delay] of SPREAD_PUFFS) {
                const age = (time - this.boostAt - delay) / STENCH_ART.spreadSeconds;
                if (age <= 0 || age >= 1) continue;
                const reach = 1 - (1 - age) ** 2;
                const foot = projectBattlePoint(layout, { x: x + dx * radius * (.23 + .77 * reach),
                    y: y + dy * radius * (.22 + .32 * reach) });
                const width = (92 + 44 * age) * depthScale;
                const height = (54 + 19 * age) * depthScale;
                const alpha = .86 * Math.min(1, age / .21, (1 - age) / .64);
                graphics.drawTexture(texture, foot.x - width / 2, foot.y - height / 2 - (8 + 15 * age) * depthScale,
                    width, height, undefined, alpha);
            }
            for (const side of [-1, 1]) {
                const age = (time / STENCH_ART.contactSeconds + (side === 1 ? .47 : 0)) % 1;
                const size = depthScale * (boost ? 1.18 : 1);
                const alpha = (boost ? .55 : .39) * Math.min(1, age / .19, (1 - age) / .37);
                graphics.drawCurves(anchor.x + side * 33 * size, anchor.y - (11 + 12 * age) * size,
                    [0, 0, -5 * size, -4 * size, 0, -9 * size, 5 * size, -13 * size, 0, -19 * size],
                    `rgba(171,196,115,${alpha})`, 1.6 * size);
            }
            depth.push({ id: this.aura.name, node: this.aura, y: anchor.y - .03, ground: true });
        }
        depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y });
        return depth;
    }
}
