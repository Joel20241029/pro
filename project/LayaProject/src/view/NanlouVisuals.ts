import type { WorldItem } from "./WorldInteraction";
import { paintActorShadow } from "./HeroGroundShadow";
import { BUTTON_RABBIT_KIND, NANLOU_BOSS } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation, Enemy } from "../game/BattleSimulation";
import type { NanlouToss } from "../game/NanlouToss";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import { ENEMY_LOOKS } from "./config/EnemyVisualConfig";

/** 独立透明帧的手点相对脚底偏移。制作帧为320×360，按同一比例转为96单位画布。 */
const HAND = { grab: [-7.13, -40.56], windup: [-9.87, -39.74], release: [-16.45, -36.46] } as const;
const V = { hang: 31, arc: 53, open: .25, grab: .61, releaseHold: .115 } as const;
type Pose = "idle" | "open" | "grab" | "windup" | "release" | "recover";

function bossPose(enemy: Enemy, toss: NanlouToss): Pose | undefined {
    const cast = enemy.nanlou?.cast;
    if (!cast) return enemy.nanlou && enemy.walkDistance === 0 ? "idle" : undefined;
    const age = cast.elapsed;
    if (age <= toss.windup) return age < toss.windup * V.open ? "open" : age < toss.windup * V.grab ? "grab" : "windup";
    const since = age - toss.windup;
    if (since < toss.stagger * .55 || since > toss.stagger && since < toss.stagger + toss.windup * V.releaseHold) return "release";
    return since <= toss.stagger ? "windup" : "recover";
}

export function nanlouActionPose(enemy: Enemy, battle: BattleSimulation, toss: NanlouToss) {
    if (enemy.nanlou) {
        const pose = bossPose(enemy, toss);
        if (pose) return { body: `enemy_nanlou_${pose}` };
    }
    if (enemy.kind === BUTTON_RABBIT_KIND && battle.tick <= enemy.rabbitLandingThrough!) {
        const age = (battle.tick - 1 - enemy.born) * RULE.step / battle.normalPace;
        return { body: age < NANLOU_BOSS.land ? "enemy_rabbit_land" : "enemy_rabbit_bounce" };
    }
}

/** 手持图和飞行图各自使用布偶纹理。出手后的图层只读取固定步记录的位置和时钟。 */
export class NanlouVisuals {
    private readonly held = new Laya.Sprite();
    private readonly air = Array.from({ length: NANLOU_BOSS.maxRabbits }, () => new Laya.Sprite());
    private readonly shadows = this.air.map(() => new Laya.Sprite());
    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.held.name = "NanlouHeldRabbit";
        this.air.forEach((node, i) => node.name = `NanlouRabbitFlight:${i}`);
        this.shadows.forEach((node, i) => node.name = `NanlouRabbitShadow:${i}`);
        for (const node of [this.held, ...this.air, ...this.shadows]) {
            node.visible = false;
            node.mouseEnabled = false;
            world.addChild(node);
        }
    }

    clear() {
        this.held.visible = false;
        this.air.forEach(node => node.visible = false);
        this.shadows.forEach(node => node.visible = false);
    }

    hold(enemy: Enemy, toss: NanlouToss, host: Laya.Sprite) {
        const pose = bossPose(enemy, toss);
        if (enemy.hp <= 0 || pose !== "grab" && pose !== "windup") return;
        const point = HAND[pose];
        const scale = host.scaleY / (ENEMY_LOOKS[NANLOU_BOSS.kind].size / 96);
        const node = this.held;
        this.art.applyFrame(node, "enemy_rabbit_hold", ENEMY_LOOKS[BUTTON_RABBIT_KIND].size);
        node.scale(scale, scale).pos(host.x + point[0] * host.scaleX, host.y + point[1] * host.scaleY + V.hang * scale);
        node.visible = true;
        return { id: node.name, y: host.y + .01, node };
    }

    flights(toss: NanlouToss, tick: number, layout: GameLayout) {
        const depth: WorldItem[] = [];
        toss.flights.forEach((flight, i) => {
            const t = Math.max(0, Math.min(1, (tick - flight.start) / (flight.landing - flight.start)));
            const a = projectBattlePoint(layout, flight.from), b = projectBattlePoint(layout, flight.to);
            const fromScale = battleActorScale(layout, flight.from.y);
            const fromUnit = ENEMY_LOOKS[NANLOU_BOSS.kind].size / 96 * fromScale;
            const fromX = a.x + HAND.release[0] * fromUnit;
            const fromY = a.y + HAND.release[1] * fromUnit + V.hang * fromScale;
            const size = fromScale + (battleActorScale(layout, flight.to.y) - fromScale) * t;
            const node = this.air[i];
            this.art.applyFrame(node, "enemy_rabbit_flight", ENEMY_LOOKS[BUTTON_RABBIT_KIND].size);
            node.pos(fromX + (b.x - fromX) * t, fromY + (b.y - fromY) * t - 4 * V.arc * t * (1 - t) * size).scale(size, size);
            node.visible = true;
            const shadow = this.shadows[i], groundY = a.y + (b.y - a.y) * t;
            shadow.visible = true;
            shadow.pos(node.x, groundY);
            paintActorShadow(shadow, this.art, "enemy_rabbit_flight", ENEMY_LOOKS[BUTTON_RABBIT_KIND].size * size,
                false, groundY - node.y);
            depth.push({ id: shadow.name, y: groundY - .01, node: shadow, ground: true },
                { id: node.name, y: groundY + .02, node });
        });
        return depth;
    }
}
