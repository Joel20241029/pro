import { ENEMIES } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import { LAOTANER } from "../config/TacticConfig";
import type { RoadPoint } from "../game/BattleRoad";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import { LandingDust, LANDING_DUST_SECONDS } from "./LandingDust";
import type { SpriteFrames } from "./SpriteFrames";
import type { WorldItem } from "./WorldInteraction";

/** 预演的四帧滚动按路程换帧。按确认尺寸将球和阴影放大两倍，换帧、碰撞和卡面不随显示倍率变化。 */
const LOOK = { frames: 4, displayScale: 2, diameter: 29, variation: 6, appearSeconds: .09, entryScale: .59,
    dust: 37, bossDust: 47, burstSeconds: .30, debrisSeconds: .52, chips: 8 } as const;
/** 确认稿中的浅金召唤地圈，从城门前向外散开，只用于施放起手。 */
const RALLY = { lead: .13, duration: .88, fadeStart: .50, ringLife: .58, gap: .11, rings: 4 } as const;
type Impact = { at: RoadPoint; started: number; radius: number };

export class LaotanerVisuals {
    private readonly units: { root: Laya.Sprite; body: Laya.Sprite; shadow: Laya.Sprite }[] = [];
    private readonly dustNodes: LandingDust[] = [];
    private readonly bursts: Laya.Sprite[] = [];
    private rally?: Laya.Sprite;
    private impacts: Impact[] = [];
    private battle: BattleSimulation | null = null;

    constructor(private readonly world: Laya.Sprite, private readonly art: SpriteFrames) {}

    get hasImpact() { return this.impacts.length > 0; }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time: number): WorldItem[] {
        if (this.battle !== battle) { this.battle = battle; this.impacts = []; }
        const charge = battle?.outcome ? undefined : battle?.laotaner ?? undefined;
        this.units.forEach(({ root }) => root.visible = false);
        for (const dust of this.dustNodes) dust.clear();
        for (const burst of this.bursts) burst.visible = false;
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
        if (this.art.ready("night") && this.art.ready("village")) for (const runner of charge?.runners ?? []) {
            if (runner.finished || tick < runner.start) continue;
            if (!this.units[runner.index]) {
                const root = this.world.addChild(new Laya.Sprite());
                root.name = `Laotaner:${runner.index}`;
                root.mouseEnabled = false;
                const shadow = root.addChild(new Laya.Sprite());
                const body = root.addChild(new Laya.Sprite());
                body.mouseEnabled = shadow.mouseEnabled = false;
                this.units[runner.index] = { root, body, shadow };
            }
            const { root, body, shadow } = this.units[runner.index];
            const at = projectBattlePoint(layout, runner.position), scale = battleActorScale(layout, runner.position.y);
            const elapsed = (tick + 1 - runner.start) * RULE.step / battle.normalPace;
            const distance = elapsed * LAOTANER.speed;
            const spread = Math.min(1, distance / LAOTANER.spreadDistance);
            const phase = Math.abs(runner.lane * 31 + runner.index * .37);
            const diameter = LOOK.diameter + LOOK.variation * (phase % 1);
            const turns = distance / (Math.PI * diameter);
            const frame = Math.floor(turns * LOOK.frames + phase) % LOOK.frames;
            this.art.applyFrame(body, `fx_dung_roll_${frame}`, diameter);
            body.pos(0, -Math.abs(Math.sin(turns * Math.PI * 2)));
            body.rotation = 9 * Math.sin(turns * 6 + phase);
            shadow.graphics.clear();
            shadow.graphics.drawEllipse(0, diameter * .42, diameter * .51, diameter * .16, "rgba(57,22,5,.35)", null, 0);
            const size = scale * LOOK.displayScale * (1 - (1 - LOOK.entryScale) * (1 - spread) ** 3);
            root.pos(at.x, at.y).scale(size, size);
            root.alpha = Math.min(1, elapsed / LOOK.appearSeconds);
            root.visible = true;
            depth.push({ id: root.name, y: at.y, node: root });
        }

        this.impacts.forEach((impact, index) => {
            if (!this.dustNodes[index]) {
                const dust = this.dustNodes[index] = new LandingDust(this.art);
                this.world.addChild(dust.back).name = `LaotanerDustBack:${index}`;
                this.world.addChild(dust.front).name = `LaotanerDustFront:${index}`;
            }
            const { back, front } = this.dustNodes[index];
            this.dustNodes[index].draw(layout, impact.at, (time - impact.started) / LANDING_DUST_SECONDS, impact.radius, false);
            const age = time - impact.started;
            if (age < LOOK.debrisSeconds && this.art.ready("night")) {
                if (!this.bursts[index]) {
                    const node = this.bursts[index] = this.world.addChild(new Laya.Sprite());
                    node.name = `DungBurst:${index}`;
                    node.mouseEnabled = false;
                }
                const burst = this.bursts[index], at = projectBattlePoint(layout, impact.at);
                const size = battleActorScale(layout, impact.at.y), t = age / LOOK.debrisSeconds;
                burst.visible = true;
                burst.pos(at.x, at.y + 12 * size).scale(size, size);
                const graphics = burst.graphics;
                graphics.clear();
                if (age < LOOK.burstSeconds) {
                    const life = age / LOOK.burstSeconds;
                    const width = 24 + 48 * (1 - (1 - life) ** 3);
                    graphics.drawTexture(this.art.get("fx_dung_burst"), -width / 2, -width / 2,
                        width, width, null, Math.min(1, (1 - life) * 2));
                }
                for (let i = 0; i < LOOK.chips; i++) {
                    const a = i * 2 * Math.PI / LOOK.chips - .32, distance = (27 + 13 * (i % 3)) * t;
                    graphics.drawCircle(Math.cos(a) * distance * 1.4, Math.sin(a) * distance - 50 * t + 72 * t * t,
                        2.2 * (1 - t * t), i % 3 === 0 ? "#ffcc37" : "#773613");
                }
                depth.push({ id: burst.name, y: at.y + LOOK.bossDust, node: burst });
            }
            const y = projectBattlePoint(layout, impact.at).y;
            depth.push({ id: back.name, y: y - LOOK.bossDust, node: back, ground: true },
                { id: front.name, y: y + LOOK.bossDust, node: front, ground: true });
        });
        return depth;
    }
}
