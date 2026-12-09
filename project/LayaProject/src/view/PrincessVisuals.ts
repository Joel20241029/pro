import { PRINCESS_BOSS } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation, Enemy } from "../game/BattleSimulation";
import type { HeroChoice } from "../game/GameState";
import type { PrincessCharm } from "../game/PrincessCharm";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { GameLayout } from "./GameLayout";
import type { SpriteFrames } from "./SpriteFrames";
import { ENEMY_LOOKS } from "./config/EnemyVisualConfig";

const POSES = ["idle", "windup", "pucker", "release", "follow", "recover"] as const;
/** 嘴部挂点来自192画布，飞行弧度、红唇和命中帧按战斗实秒显示。 */
const ART = { mouthX: (92 - 96) / 192, mouthY: (60 - 172) / 192, arc: 34,
    badge: 37, badgeGap: 14, flight: 32, hit: 44, hitFrames: 5, hitSeconds: .24 };

export function princessActionPose(enemy: Enemy, charm: PrincessCharm) {
    const age = enemy.princess?.elapsed;
    if (age === undefined) return enemy.princess && !enemy.walkDistance ? { body: "enemy_princess_cast_idle" } : undefined;
    const slot = charm.poseEnds.findIndex(end => Math.max(0, age - 1) < end);
    return { body: "enemy_princess_cast_" + POSES[Math.max(0, slot)] };
}

export class PrincessVisuals {
    private readonly nodes = new Map<string, Laya.Sprite>();
    private readonly bounds = new Laya.Rectangle();
    private readonly point = new Laya.Point();

    constructor(private readonly world: Laya.Sprite, private readonly art: SpriteFrames) {}

    clear() { for (const node of this.nodes.values()) node.visible = false; }

    update(battle: BattleSimulation, charm: PrincessCharm, layout: GameLayout, bodies: readonly Laya.Sprite[]) {
        const tick = battle.tick - 1;
        const portions: Array<{ id: string; node: Laya.Sprite; y: number }> = [];
        for (const body of bodies) {
            if (!body.visible) continue;
            const id = body.name as HeroChoice, mark = charm.mark(id, tick);
            const flight = charm.flights.find(air => air.hero === id);
            if (!mark && !flight) continue;
            const bounds = body.getGraphicBounds(false, this.bounds);
            const head = body.localToGlobal(this.point.setTo(bounds.x + bounds.width / 2, bounds.y), false, this.world);
            if (flight) {
                const from = projectBattlePoint(layout, flight.origin);
                const size = ENEMY_LOOKS[PRINCESS_BOSS.kind].size * battleActorScale(layout, flight.origin.y);
                const t = Math.max(0, Math.min(1, (tick - flight.start) / (flight.landing - flight.start)));
                const left = from.x + ART.mouthX * size, top = from.y + ART.mouthY * size;
                const node = this.show("PrincessKiss:" + id, "fx_princess_kiss", ART.flight);
                node.pos(left + (head.x - left) * t, top + (head.y - top) * t - ART.arc * 4 * t * (1 - t));
                portions.push({ id: node.name, node, y: from.y + (body.y - from.y) * t + .02 });
            }
            if (mark) {
                const badge = this.show("PrincessCharm:" + id, "fx_princess_charm", ART.badge);
                badge.pos(head.x, head.y - ART.badgeGap);
                portions.push({ id: badge.name, node: badge, y: Infinity });
                const age = (tick - mark.hit) * RULE.step / battle.normalPace;
                const frame = Math.floor(age / ART.hitSeconds * ART.hitFrames);
                if (frame >= 0 && frame < ART.hitFrames) {
                    const burst = this.show("PrincessHit:" + id, "fx_princess_hit_0" + frame, ART.hit);
                    burst.pos(head.x, head.y - ART.badgeGap);
                    portions.push({ id: burst.name, node: burst, y: Infinity });
                }
            }
        }
        return portions;
    }

    private show(key: string, frame: string, size: number) {
        let node = this.nodes.get(key);
        if (!node) {
            node = this.world.addChild(new Laya.Sprite());
            node.name = key;
            node.mouseEnabled = false;
            this.nodes.set(key, node);
        }
        this.art.applyFrame(node, frame, size);
        node.visible = true;
        return node;
    }
}
