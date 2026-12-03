import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import { HeroStroll } from "./HeroStroll";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import { drawHeroGroundShadow } from "./HeroGroundShadow";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

import { enemyPoint } from "../game/BattleRoad";

/** 白天沿村南空地行走，与二楠灶房路线分开。夜间足点由模拟给出。 */
const STROLL = [{ x: 336, y: 986 }, { x: 281, y: 960 }, { x: 315, y: 923 }] as const;
const CONTACT_VISIBLE_SECONDS = .13;
const LIVE_CONTACT_SECONDS = .05;

export class ZhaiyiVisuals {
    readonly body = new Laya.Sprite();
    readonly stroll = new HeroStroll(STROLL);
    private readonly walk: WalkAnimation;
    private readonly shadow = new Laya.Sprite();
    private readonly aura = new Laya.Sprite();
    private readonly marks = new Laya.Sprite();
    private battle: BattleSimulation | null = null;
    private contact: { event: Extract<CombatFeedback, { type: "zhaiyiHit" }>; at: number } | null = null;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art, WORLD_ART.villageActor.walkCycleSeconds);
        this.body.name = ZHAIYI.actorId;
        this.body.hitArea = new Laya.Rectangle();
        this.shadow.name = "HeroShadow:zhaiyi";
        this.shadow.graphics.drawEllipse(0, 1, 16, 5, "rgba(48,29,31,.38)", null, 0);
        this.aura.name = "ZhaiyiStenchAura";
        this.marks.name = "ZhaiyiWeaknessMarks";
        for (const node of [this.aura, this.shadow, this.body, this.marks]) {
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
        const hero = battle?.heroReady(ZHAIYI.actorId) ? battle.zhaiyi : null;
        if (this.contact && time - this.contact.at >= CONTACT_VISIBLE_SECONDS) this.contact = null;
        for (const event of events) if (event.type === "zhaiyiHit" && event.hurt.length)
            this.contact = { event, at: time };
        const active = hero && hero.phase !== "resting" && this.art.ready("night") && (!battle?.outcome || this.contact) ? hero : null;
        this.aura.visible = this.marks.visible = false;
        const depth: WorldItem[] = [];
        if (battle && !battle.outcome) {
            this.marks.graphics.clear();
            for (const enemy of battle.enemies) {
                if (enemy.hp <= 0 || !enemy.zhaiyiWeakness || battle.tick >= enemy.zhaiyiWeakness.until) continue;
                const at = enemyPoint(enemy), y = layout.worldY(at.y) - 31;
                this.marks.graphics.drawLines(at.x, y, [-6, -4, 0, 2, 6, -4], "#a1a645", 3);
                this.marks.visible = true;
            }
            if (this.marks.visible) depth.push({ id: this.marks.name, node: this.marks, y: layout.gateY });
        }
        this.body.visible = this.shadow.visible = (day || !!active) && this.art.ready("village");
        this.body.mouseEnabled = this.body.visible && day && pickable;
        if (!this.body.visible) {
            this.walk.reset();
            return depth;
        }
        const width = this.art.widthForVisibleHeight(ZHAIYI.spritePrefix + "_down_idle", WORLD_ART.villageActor.standingHeight);
        const contact = active && this.contact && (battle?.outcome || time - this.contact.at < LIVE_CONTACT_SECONDS) ? this.contact.event : undefined;
        const direction = contact?.direction ?? active?.direction ?? this.stroll.direction;
        const root = ZHAIYI.spritePrefix + "_" + direction.toLowerCase();
        const position = contact?.at ?? active?.position;
        const at = position ? { x: position.x, y: layout.worldY(position.y) } : this.stroll.position(layout);
        const walking = active ? !contact && active.motion === "walk" : this.stroll.walking;
        const walkFrame = this.walk.frameAt(ZHAIYI.actorId, { ...at, direction, walking }, root + "_walk", width, layout, time);
        const attack = active && (contact || active.motion === "attack");
        const frame = attack ? this.art.frameId(root + "_attack", contact ? ZHAIYI.contactSeconds : active.motionSeconds) : walkFrame;
        this.art.applyFrame(this.body, frame, width);
        this.body.pos(at.x, at.y);
        drawHeroGroundShadow(this.shadow, this.art, frame, at, width);
        if (day) this.body.getGraphicBounds(false, this.body.hitArea as Laya.Rectangle);
        if (active?.auraActive && !battle?.outcome) {
            const radius = active.auraRadius;
            const y = active.position.y, near = layout.worldY(y - radius), far = layout.worldY(y + radius);
            this.aura.visible = true;
            this.aura.graphics.clear();
            this.aura.graphics.drawEllipse(at.x, (near + far) / 2, radius, (far - near) / 2,
                "rgba(170,180,75,.12)", "rgba(143,151,52,.60)", 2);
            // 圈边短气纹只做淡淡的滚动，判定仍以战斗地图上的半径为准。
            for (const offset of [-.75, .64, .35]) {
                const x = at.x + radius * offset, base = at.y + offset * (far - near) / 4;
                const lean = Math.sin(time * 5 + offset * 6) * 4;
                this.aura.graphics.drawLines(x, base, [0, 0, -3, -6, 2 + lean, -12, lean, -19],
                    "rgba(134,146,56,.48)", 2);
            }
            depth.push({ id: this.aura.name, node: this.aura, y: at.y - .03, ground: true });
        }
        depth.push({ id: this.shadow.name, node: this.shadow, y: at.y - .01, ground: true },
            { id: this.body.name, node: this.body, y: at.y });
        return depth;
    }
}
