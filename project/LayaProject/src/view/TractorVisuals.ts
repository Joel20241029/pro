import { TRACTOR_BOSS } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import { STRAIGHT_PADS } from "../config/StraightRoadConfig";
import { enemyPoint } from "../game/BattleRoad";
import type { BattleSimulation, Enemy } from "../game/BattleSimulation";
import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import type { BuildingVisuals } from "./BuildingVisuals";
import type { EnemyActionPose } from "./EnemyVisuals";
import type { GameLayout } from "./GameLayout";
import { ENEMY_LOOKS } from "./config/EnemyVisualConfig";
import type { WorldItem } from "./WorldInteraction";

/** 幅度按移动设备上确认的正面车身比例。胎纹由原生顺序按路程取帧，震动只改变横向位置。 */
const ART = {
    revStep: 5, jitter: .80, smokeSeconds: .42, exhaust: { x: .18, y: -.54 },
    ringSeconds: .58, badgeRoof: 15, gateSide: .18, minScale: .75, maxScale: 1.25,
    ink: "#62392a", amber: "#f0b76c", edge: "#ffedb2",
} as const;
type Host = { node: Laya.Sprite; visual: BuildingVisuals };

export function tractorActionPose(enemy: Enemy): EnemyActionPose | undefined {
    if (!enemy.tractor) return;
    const age = Math.max(0, (enemy.tractor.elapsed ?? 0) - 1);
    return { art: TRACTOR_BOSS.art, bodyShift: Math.sin(age / ART.revStep * Math.PI * 2) * ART.jitter };
}

/** 地面震波、排气与两种状态标记独立分层。所有外观按固定战斗步更新。 */
export class TractorVisuals {
    private readonly pulse = new Laya.Sprite();
    private readonly smoke = new Laya.Sprite();
    private readonly gate = new Laya.Sprite();
    private readonly towers = STRAIGHT_PADS.map(() => new Laya.Sprite());
    private readonly point = new Laya.Point();
    private readonly nodes: Laya.Sprite[];

    constructor(private readonly world: Laya.Sprite) {
        this.pulse.name = "TractorRumblePulse";
        this.smoke.name = "TractorExhaust";
        this.gate.name = "TractorGateHold";
        this.nodes = [this.pulse, this.smoke, this.gate, ...this.towers];
        for (const node of this.nodes) {
            node.visible = node.mouseEnabled = false;
            this.world.addChild(node);
        }
        const g = this.gate.graphics;
        g.drawPoly(0, 0, [-11, -9, 8, -9, 11, -1, 0, 10, -11, -1], ART.ink, ART.edge, 1.5);
        g.drawLines(0, 0, [2, -8, -2, -2, 3, 0, -1, 7], ART.amber, 3);
        this.towers.forEach((tower, index) => {
            tower.name = "TractorTowerDamage:" + index;
            tower.graphics.drawCircle(0, 0, 13, ART.ink, ART.edge, 1.3);
            tower.graphics.drawPoly(0, -2, [-7, 1, -6, -3, -3, -6, 1, -5, -2, 1], ART.amber);
            tower.graphics.drawPoly(0, -2, [3, -5, 7, -3, 7, 1, 1, 1], ART.amber);
            tower.graphics.drawLines(0, 2, [-4, 2, 0, 6, 4, 2], ART.edge, 2.25);
        });
    }

    update(battle: BattleSimulation, layout: GameLayout, towers: readonly Host[], gate: Host) {
        for (const node of this.nodes) node.visible = false;
        const depth: WorldItem[] = [];
        const rumble = battle?.tractorRumble;
        if (!rumble || battle.outcome) return depth;
        const tick = battle.tick - 1;
        const tractor = battle.enemies.find(enemy => enemy.tractor && enemy.hp > 0);
        const wind = tractor?.tractor?.elapsed;
        if (wind !== undefined) {
            const origin = enemyPoint(tractor);
            const at = projectBattlePoint(layout, origin);
            const size = ENEMY_LOOKS[TRACTOR_BOSS.art].size * battleActorScale(layout, origin.y);
            this.smoke.pos(at.x + size * ART.exhaust.x, at.y + size * ART.exhaust.y);
            const phase = (wind * RULE.step / battle.normalPace) / ART.smokeSeconds;
            this.smoke.graphics.clear();
            for (let i = 0; i < 3; i++) {
                const a = (phase + i / 3) % 1, radius = (3.5 + 4 * a) * size / 160;
                this.smoke.graphics.drawCircle(3 + 7 * a, -38 * a, radius, `rgba(209,179,150,${.65 * (1 - a)})`);
            }
            this.smoke.visible = true;
            depth.push({ id: this.smoke.name, node: this.smoke, y: at.y + .03 });
        }
        const effect = rumble.at(tick);
        if (!effect) return depth;
        const age = (tick - effect.start) * RULE.step / battle.normalPace;
        if (age < ART.ringSeconds) {
            const progress = age / ART.ringSeconds;
            const origin = projectBattlePoint(layout, effect.origin);
            const pad = 22 + progress * 154;
            const g = this.pulse.graphics, alpha = (1 - progress) * .85;
            g.clear();
            g.drawLines(0, 0, [-pad, 2, -.63 * pad, -2, -.42 * pad, 3, -.19 * pad, 0,
                0, 6, .23 * pad, 0, .43 * pad, 4, .66 * pad, -3, pad, 2],
                `rgba(254,191,108,${alpha})`, 4);
            g.drawEllipse(0, 0, pad * .96, 4 + progress * 16, null,
                `rgba(250,218,155,${alpha * .5})`, 1.5);
            this.pulse.pos(origin.x, origin.y + 44 * progress);
            this.pulse.visible = true;
            depth.push({ id: this.pulse.name, node: this.pulse, y: this.pulse.y - .03 });
        }
        for (const [index, host] of towers.entries()) {
            const tower = battle.base.towers[index], node = this.towers[index];
            if (!node || !tower?.kind || !tower.operator || !host.node.visible) continue;
            this.badge(node, host);
            depth.push({ id: node.name, node, y: host.node.y + .003 });
        }
        if (effect.withheld > 0 && gate.node.visible) {
            this.badge(this.gate, gate, ART.gateSide);
            depth.push({ id: this.gate.name, node: this.gate, y: gate.node.y + .004 });
        }
        return depth;
    }

    private badge(mark: Laya.Sprite, host: Host, side = .5) {
        const { node, bounds } = host.visual.bodyRegion();
        const left = node.localToGlobal(this.point.setTo(bounds.x, bounds.y), false, this.world).x;
        const right = node.localToGlobal(this.point.setTo(bounds.x + bounds.width, bounds.y), false, this.world);
        const width = right.x - left;
        const scale = Math.max(ART.minScale, Math.min(ART.maxScale, Math.abs(width) / 84));
        mark.pos(left + side * width, right.y - ART.badgeRoof * scale);
        mark.scale(scale, scale);
        mark.visible = true;
    }
}
