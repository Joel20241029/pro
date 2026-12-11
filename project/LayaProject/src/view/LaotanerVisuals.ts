import { ENEMIES } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import { LAOTANER } from "../config/TacticConfig";
import type { RoadPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import { drawLandingDust, LANDING_DUST_SECONDS } from "./LandingDust";
import type { SpriteFrames } from "./SpriteFrames";
import { WalkAnimation } from "./WalkAnimation";
import type { WorldItem } from "./WorldInteraction";
import { WORLD_ART } from "./config/WorldArtConfig";

/** 确认 GIF 用比日间成人略小的背影。扬尘半径仅改变美术，伤害范围由冲锋规则决定。 */
const LOOK = { heightScale: .82, appearSeconds: .12, jumpSeconds: .23, jumpHeight: 15, dust: 37, bossDust: 47 } as const;
/** 确认稿中的浅金召唤地圈，从城门前向外散开，只用于施放起手。 */
const RALLY = { lead: .13, duration: .88, fadeStart: .50, ringLife: .58, gap: .11, rings: 4 } as const;
type Impact = { at: RoadPoint; started: number; radius: number };

export class LaotanerVisuals {
    private readonly units: { root: Laya.Sprite; body: Laya.Sprite }[] = [];
    private readonly dustNodes: { back: Laya.Sprite; front: Laya.Sprite }[] = [];
    private rally?: Laya.Sprite;
    private impacts: Impact[] = [];
    private battle: BattleSimulation | null = null;
    private charge?: NonNullable<BattleSimulation["laotaner"]>;
    private readonly walk: WalkAnimation;

    constructor(private readonly world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.walk = new WalkAnimation(art);
    }

    get hasImpact() { return this.impacts.length > 0; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time: number): WorldItem[] {
        if (this.battle !== battle) { this.battle = battle; this.impacts = []; }
        const charge = battle?.outcome ? undefined : battle?.laotaner ?? undefined;
        if (this.charge !== charge) { this.charge = charge; this.walk.reset(); }
        this.units.forEach(({ root }) => root.visible = false);
        for (const { back, front } of this.dustNodes) back.visible = front.visible = false;
        if (this.rally) this.rally.visible = false;
        if (!battle) return [];

        this.impacts = this.impacts.filter(impact => time - impact.started < LANDING_DUST_SECONDS);
        for (const event of events) if (event.type === "laotanerHit")
            this.impacts.push({ at: event.at, started: time, radius: ENEMIES[event.hurt[0].kind].boss ? LOOK.bossDust : LOOK.dust });

        const depth: WorldItem[] = [], tick = battle.tick - 1;
        if (charge) {
            const age = (tick + 1 - charge.startTick) * RULE.step / battle.normalPace + RALLY.lead;
            if (age < RALLY.duration) {
                if (!this.rally) {
                    this.rally = this.world.addChild(new Laya.Sprite());
                    this.rally.name = "LaotanerRally";
                    this.rally.mouseEnabled = false;
                }
                const ring = this.rally, point = battle.road.pointAt(battle.road.length - LAOTANER.gateInset);
                const at = projectBattlePoint(layout, point), scale = battleActorScale(layout, point.y);
                ring.graphics.clear();
                ring.pos(at.x, at.y).scale(scale, scale);
                ring.visible = true;
                const fade = 1 - Math.max(0, (age - RALLY.fadeStart) / (RALLY.duration - RALLY.fadeStart));
                for (let i = 0; i < RALLY.rings; i++) {
                    const life = (age - i * RALLY.gap) / RALLY.ringLife;
                    if (life <= 0 || life >= 1) continue;
                    const spread = life * life * (3 - 2 * life), alpha = fade * (1 - life);
                    const width = 19 + 68 * spread, height = 7 + 16 * spread;
                    ring.graphics.drawEllipse(0, -4, width, height, null, `rgba(255,236,162,${.66 * alpha})`, 3);
                    ring.graphics.drawEllipse(0, -3, width, height, null, `rgba(223,166,85,${.34 * alpha})`, 1);
                }
                depth.push({ id: ring.name, y: at.y - 24, node: ring, ground: true });
            }
        }
        if (this.art.ready("village")) for (const runner of charge?.runners ?? []) {
            if (runner.finished || tick < runner.start) continue;
            if (!this.units[runner.index]) {
                const root = this.world.addChild(new Laya.Sprite());
                root.name = `Laotaner:${runner.index}`;
                root.mouseEnabled = false;
                const shadow = root.addChild(new Laya.Sprite());
                shadow.graphics.drawEllipse(0, 1, 13, 5, "rgba(56,34,33,0.30)", null, 0);
                const body = root.addChild(new Laya.Sprite());
                body.mouseEnabled = shadow.mouseEnabled = false;
                this.units[runner.index] = { root, body };
            }
            const { root, body } = this.units[runner.index];
            const at = projectBattlePoint(layout, runner.position), scale = battleActorScale(layout, runner.position.y);
            const model = (runner.index + Math.floor(runner.index / LAOTANER.lanes.length)) % 2 ? "red" : "blue";
            const clipId = this.art.walk(model, "UP").clip, clip = this.art.animation(clipId);
            const width = this.art.widthForVisibleHeight(clip.restFrame, WORLD_ART.villageActor.standingHeight * LOOK.heightScale);
            const elapsed = (tick + 1 - runner.start) * RULE.step / battle.normalPace;
            const distance = battle.road.length - runner.progress;
            const frame = this.walk.frameAt(root.name, { ...at, direction: "UP", walking: true,
                travel: { distance, cycleDistance: width * clip.stridePixels / clip.canvas.w } }, clipId, width, layout, time);
            this.art.applyFrame(body, frame, width);
            body.pos(0, -LOOK.jumpHeight * Math.sin(Math.PI * Math.min(1, elapsed / LOOK.jumpSeconds)));
            root.pos(at.x, at.y).scale(scale, scale);
            root.alpha = Math.min(1, elapsed / LOOK.appearSeconds);
            root.visible = true;
            depth.push({ id: root.name, y: at.y, node: root });
        }

        this.impacts.forEach((impact, index) => {
            if (!this.dustNodes[index]) {
                const back = this.world.addChild(new Laya.Sprite()), front = this.world.addChild(new Laya.Sprite());
                back.name = `LaotanerDustBack:${index}`; front.name = `LaotanerDustFront:${index}`;
                back.mouseEnabled = front.mouseEnabled = false;
                this.dustNodes[index] = { back, front };
            }
            const { back, front } = this.dustNodes[index];
            back.graphics.clear(); front.graphics.clear(); front.visible = true;
            drawLandingDust(layout, back, front.graphics, impact.at, (time - impact.started) / LANDING_DUST_SECONDS, impact.radius, false);
            const y = layout.worldY(impact.at.y);
            depth.push({ id: back.name, y: y - LOOK.bossDust, node: back, ground: true },
                { id: front.name, y: y + LOOK.bossDust, node: front, ground: true });
        });
        return depth;
    }
}
