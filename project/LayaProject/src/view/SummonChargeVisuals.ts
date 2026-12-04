import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { SUMMON_CHARGE } from "../config/TacticConfig";
import { enemyPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import { walkDirection, WalkDirection } from "./VillagerAppearance";
import { WalkAnimation } from "./WalkAnimation";
import { FEEDBACK } from "./config/FeedbackConfig";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 冲锋村民按普通成人的站姿定标，进场只淡入。单位为逻辑像素和表现秒。 */
const V = { fadeDistance: 48, aftermath: .32, endFade: .22 } as const;
/** 按冲锋队列编号交替使用两套成年外观。 */
const MODELS = ["blue", "red"] as const;
type Hit = Extract<CombatFeedback, { type: "summon" }>;
type Depth = { id: string; y: number; node: Laya.Sprite };
interface Actor {
    root: Laya.Sprite; dust: Laya.Sprite; body: Laya.Sprite; direction: WalkDirection;
    model: typeof MODELS[number]; width: number;
}
interface Impact { node: Laya.Sprite; hit: Hit | null; seenAt: number; }

/** 冲锋队复用普通成人的四向行走图集。逻辑退场即时发生，短光效可在结算后继续播放。 */
export class SummonChargeVisuals {
    private battle: BattleSimulation | null = null;
    private actors: Actor[] = [];
    private impacts: Impact[] = [];
    private ring: Laya.Sprite | null = null;
    private walk: WalkAnimation;
    private endedAt: number | null = null;
    constructor(private world: Laya.Sprite, private art: SpriteFrames) { this.walk = new WalkAnimation(art); }

    reset() {
        this.battle = null;
        this.endedAt = null;
        this.walk = new WalkAnimation(this.art);
        if (this.ring) this.ring.visible = false;
        for (const actor of this.actors) { actor.root.visible = false; actor.direction = "UP"; }
        for (const impact of this.impacts) { impact.node.visible = false; impact.hit = null; }
    }

    private sprite(name: string, parent = this.world) {
        const node = new Laya.Sprite(); node.name = name; node.visible = false; node.mouseEnabled = false;
        parent.addChild(node);
        return node;
    }

    update(battle: BattleSimulation | null, layout: GameLayout, events: CombatFeedback[], clock: number): Depth[] {
        if (battle !== this.battle) { this.reset(); this.battle = battle; }
        const rush = battle?.summonCharge;
        if (!rush || !this.art.ready("village")) return [];
        if (!this.ring) {
            this.ring = this.sprite("SummonGateRing");
            const widths = MODELS.map(model => this.art.widthForVisibleHeight(
                this.art.animation(this.art.walk(model, "DOWN").clip).restFrame, WORLD_ART.villageActor.standingHeight));
            for (let i = 0; i < SUMMON_CHARGE.count; i++) {
                const root = this.sprite(`SummonedVillager:${i}`);
                root.stackingRoot = true;
                const dust = this.sprite("SummonDust", root), body = this.sprite("SummonBody", root);
                dust.visible = body.visible = true;
                const modelIndex = i % MODELS.length;
                this.actors.push({ root, dust, body, direction: "UP", model: MODELS[modelIndex], width: widths[modelIndex] });
                this.impacts.push({ node: this.sprite(`SummonImpact:${i}`), hit: null, seenAt: 0 });
            }
        }
        const depth: Depth[] = [];
        const gathering = rush.gathered < 1;
        if (battle.outcome && this.endedAt === null) this.endedAt = clock;
        const ending = this.endedAt === null ? 1 : Math.max(0, 1 - (clock - this.endedAt) / V.endFade);
        const ring = this.ring, line = rush.villagers[0];
        ring.visible = gathering && ending > 0;
        if (ring.visible) {
            const t = rush.gathered, w = 30 + 42 * t;
            const at = projectBattlePoint(layout, { x: line.at.x, y: line.at.y - 12 });
            const scale = battleActorScale(layout, line.at.y);
            ring.scale(scale, scale).pos(at.x, at.y);
            ring.alpha = Math.sin((.12 + .87 * t) * Math.PI) * ending;
            ring.graphics.clear();
            ring.graphics.drawEllipse(0, 0, w, w * .48, "rgba(244,175,56,0.21)", "#ffdb83", 3);
            ring.graphics.drawEllipse(0, 0, w * .75, w * .35, null, "#fff1b6", 1);
            depth.push({ id: ring.name, y: ring.y - 31, node: ring });
        }
        for (const unit of rush.villagers) {
            const actor = this.actors[unit.index], { root, body, dust, model, width } = actor;
            root.visible = !unit.retired && ending > 0;
            if (!root.visible) continue;
            const at = projectBattlePoint(layout, unit.at), scale = battleActorScale(layout, unit.at.y);
            root.scale(scale, scale).pos(at.x, at.y);
            root.alpha = ending * Math.min(1, unit.progress / V.fadeDistance) * (.3 + .7 * Math.min(1, rush.gathered * 2.8));
            const dx = unit.at.x - unit.from.x, dy = unit.at.y - unit.from.y;
            actor.direction = walkDirection(dx, dy, actor.direction);
            const { clip, mirror } = this.art.walk(model, actor.direction);
            const frame = this.walk.frameAt(root.name, {
                x: unit.at.x, y: root.y, direction: actor.direction, walking: unit.distance > 0
            }, clip, width, layout);
            this.art.applyFrame(body, frame, width);
            body.scale(mirror ? -1 : 1, 1);
            dust.graphics.clear();
            dust.graphics.drawEllipse(0, 1, width * .23, width * .09, "rgba(64,45,24,0.28)", null, 0);
            if (unit.distance > 0) {
                const t = (unit.distance / 29 + unit.index * .23) % 1;
                dust.graphics.drawEllipse(-dx * (.45 + t), -dy * (.45 + t), 8 + 7 * t, 3 + 4 * t,
                    `rgba(235,197,129,${.25 * (1 - t)})`, null, 0);
            }
            depth.push({ id: root.name, y: root.y, node: root });
        }
        for (const event of events) if (event.type === "summon") {
            const impact = this.impacts[event.index];
            impact.hit = event; impact.seenAt = clock;
        }
        for (const impact of this.impacts) {
            const { node, hit } = impact, t = (clock - impact.seenAt) / V.aftermath;
            node.visible = hit !== null && t < 1;
            if (!node.visible || !hit) continue;
            const enemy = enemyPoint(hit.enemy), x = (hit.at.x + enemy.x) / 2, y = (hit.at.y + enemy.y) / 2;
            const at = projectBattlePoint(layout, { x, y }), scale = FEEDBACK.impactScale * battleActorScale(layout, y);
            node.pos(at.x, at.y);
            node.scale(scale, scale);
            node.alpha = 1 - t;
            node.graphics.clear();
            const spread = 1 - (1 - t) * (1 - t);
            node.graphics.drawEllipse(0, 0, 10 + 35 * spread, 5 + 15 * spread, "rgba(255,183,66,0.22)", "#ffd487", 4 - t * 3);
            if (t < .34) {
                node.graphics.drawCircle(0, -8, 13 + 12 * spread, "#fff1af");
                node.graphics.drawCircle(0, -8, 6 + 8 * spread, "#fff9d9");
                node.graphics.drawEllipse(0, 0, 20 + 24 * spread, 7 + 10 * spread, null, "#fff4ce", 2);
            }
            const turn = Math.atan2(hit.dy, hit.dx);
            for (let i = 0; i < 5; i++) {
                const angle = turn + i * Math.PI * 2 / 5, length = 13 + (22 + i * 3) * spread;
                node.graphics.drawCircle(Math.cos(angle) * length, Math.sin(angle) * length * .6 - t * 13, 3 - 2 * t, i % 2 ? "#fff2c3" : "#eca54a");
            }
            depth.push({ id: node.name, y: Math.max(layout.worldY(enemy.y), layout.worldY(hit.at.y)) + .1, node });
        }
        return depth;
    }
}
