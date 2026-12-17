import { projectBattlePoint } from "./BattleProjection";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { RULE } from "../game/GameConfig";
import type { BuildingVisuals } from "./BuildingVisuals";
import type { GameLayout } from "./GameLayout";
import { SHIELD_VISUAL as V } from "./config/ShieldVisualConfig";

type Hit = { sparks: Laya.Sprite[]; at: number; x: number; y: number };
const easeOut = (t: number) => 1 - (1 - t) ** 3;

/** 门前与门后使用独立排序根。所有光点在创建时绘制一次，战斗中只更新变换与透明度。 */
export class GateShieldEffects {
    private readonly back = new Laya.Sprite();
    private readonly front = new Laya.Sprite();
    private readonly pivot = new Laya.Point();
    private readonly drift: Laya.Sprite[];
    private readonly wisps: Laya.Sprite[];
    private readonly hits: Hit[];
    private battle: BattleSimulation | null = null;
    private active = false;
    private startedAt = -Infinity;
    private endedAt = -Infinity;
    private nextHit = 0;

    constructor(world: Laya.Sprite) {
        this.back.name = "GateShieldBack";
        this.front.name = "GateShieldFront";
        for (const root of [this.back, this.front]) {
            root.visible = root.mouseEnabled = false;
            root.stackingRoot = true;
            world.addChild(root);
        }
        this.drift = Array.from({ length: V.streams * V.streamLength }, (_, i) => {
            const trail = i % V.streamLength;
            return this.particle(this.front, `ShieldDrift:${i}`, trail === 0 ? V.gold : V.amber, 7.1 - trail * 1.36, trail === 0, trail === 0);
        });
        this.wisps = Array.from({ length: V.wispsCount }, (_, i) =>
            this.particle(this.back, `ShieldWisp:${i}`, i % 4 === 0 ? V.jade : V.gold, 2.9 + i % 3 * .42, false));
        this.hits = Array.from({ length: V.hitPool }, (_, hit) => ({
            at: -Infinity, x: 0, y: 0,
            sparks: Array.from({ length: V.sparksPerHit }, (_, i) =>
                this.particle(this.front, `ShieldSpark:${hit}:${i}`, i % 4 === 3 ? V.jade : V.gold, i === 0 ? 7.8 : 4.2 + i % 3 * .68,
                    i !== 0, i === 0))
        }));
    }

    private particle(root: Laya.Sprite, name: string, color: string, radius: number, tapered: boolean, bright = false) {
        const node = root.addChild(new Laya.Sprite());
        node.name = name;
        node.visible = node.mouseEnabled = false;
        const tail = radius * (tapered ? 3.7 : 1.4);
        if (bright) node.graphics.drawPoly(0, 0, [0, -radius * 1.76, radius * 1.43, 0, 0, tail * 1.10, -radius * 1.43, 0], V.halo);
        node.graphics.drawPoly(0, 0, [0, -radius * 1.45, radius, 0, 0, tail, -radius, 0], color);
        if (bright) node.graphics.drawPoly(0, 0, [0, -radius * 1.15, radius * .58, 0, 0, radius * 1.05, -radius * .58, 0], V.glint);
        return node;
    }

    reset() {
        this.battle = null;
        this.active = false;
        this.startedAt = this.endedAt = -Infinity;
        this.nextHit = 0;
        this.hide();
        for (const hit of this.hits) hit.at = -Infinity;
    }

    private hide() {
        this.back.visible = this.front.visible = false;
        for (const node of this.drift) node.visible = false;
        for (const node of this.wisps) node.visible = false;
        for (const hit of this.hits) for (const spark of hit.sparks) spark.visible = false;
    }

    update(battle: BattleSimulation | null, gate: { node: Laya.Sprite; visual: BuildingVisuals } | null,
        layout: GameLayout, events: readonly CombatFeedback[]) {
        if (battle !== this.battle) {
            this.reset();
            this.battle = battle;
        }
        if (!battle || battle.outcome) {
            if (this.battle) this.reset();
            return [];
        }
        // 用逻辑步换算常速秒，减速和暂停时粒子随战场时钟同步。
        const now = battle.tick * RULE.step / battle.normalPace;
        const active = battle.gateProtected;
        if (!this.active && active) this.startedAt = now;
        if (this.active && !active) this.endedAt = now;
        this.active = active;
        for (const event of events) {
            if ((event.type !== "gate" && event.type !== "bunGate") || !event.shielded) continue;
            const hit = this.hits[this.nextHit++ % this.hits.length];
            hit.at = now; hit.x = event.x; hit.y = event.y;
        }
        const closing = active ? 0 : Math.min(1, (now - this.endedAt) / V.fadeSeconds);
        const drawDrift = active || closing < 1;
        if (!gate || !drawDrift && !this.hits.some(hit => now - hit.at < V.hitSeconds)) {
            if (this.front.visible) this.hide();
            return [];
        }

        const { node, bounds } = gate.visual.bodyRegion();
        const first = node.localToGlobal(this.pivot.setTo(bounds.x, bounds.y), false, this.back.parent as Laya.Sprite);
        const left = first.x, top = first.y;
        const last = node.localToGlobal(this.pivot.setTo(bounds.x + bounds.width, bounds.y + bounds.height), false, this.back.parent as Laya.Sprite);
        const x = (left + last.x) / 2, y = last.y - V.footGap;
        const radius = (last.x - left) * V.widthScale / 2;
        const compact = layout.gateY - layout.mapTop < V.compactBattleHeight;
        const height = (last.y - top) * (compact ? V.compactHeightScale : V.heightScale);
        this.back.pos(x, y);
        this.front.pos(x, y);
        this.back.visible = drawDrift;
        this.front.visible = true;
        this.drawDrift(now - this.startedAt, closing, radius, height);
        for (const [index, hit] of this.hits.entries()) this.drawHit(hit, index, now, layout, x, y, height);
        return [{ id: this.back.name, y: gate.node.y - .001, node: this.back },
            { id: this.front.name, y: gate.node.y + .001, node: this.front }];
    }

    private drawDrift(elapsed: number, closing: number, radius: number, height: number) {
        const cast = easeOut(Math.min(1, Math.max(0, elapsed / V.castSeconds)));
        const wind = elapsed * Math.PI * 2 / V.orbitSeconds;
        const fade = (1 - closing) ** 1.35;
        for (let i = 0; i < this.drift.length; i++) {
            const point = this.drift[i];
            point.visible = fade > 0;
            if (!point.visible) continue;
            const stream = Math.floor(i / V.streamLength), trail = i % V.streamLength;
            const angle = Math.PI / 2 + wind + stream * Math.PI * 2 / V.streams * cast - trail * .095;
            const side = Math.cos(angle), rise = Math.sin(angle);
            const shimmer = Math.sin(wind * .72 + i * 1.5);
            // 略方的环路贴合外侧门柱，最低处仍在门槛上方。收尾只让零散光点向外飘。
            const spread = (.55 + .45 * cast) * (1 + closing * .12);
            point.pos(Math.sign(side) * Math.abs(side) ** .8 * radius * spread + shimmer * 1.7,
                (-.57 + Math.sign(rise) * Math.abs(rise) ** .78 * .48) * height * (.43 + cast * .57) - closing * (10 + trail * 3));
            const size = (trail === 0 ? 1.04 : .94) + shimmer * .06;
            point.scale(size, size);
            point.rotation = 90 + Math.atan2(side * height * .48, -rise * radius) * 180 / Math.PI;
            point.alpha = fade * (.55 + cast * .45) * (1 - trail * .14) * (.96 + shimmer * .04);
        }
        for (let i = 0; i < this.wisps.length; i++) {
            const dot = this.wisps[i];
            dot.visible = fade > 0 && cast > .20;
            if (!dot.visible) continue;
            const angle = wind * .74 + i * Math.PI * 2 / this.wisps.length;
            const shimmer = (1 + Math.sin(wind * .85 + i * 1.7)) / 2;
            dot.pos(Math.cos(angle) * radius * (1.08 + .04 * (i % 3)), (-.56 + Math.sin(angle) * .52) * height - closing * (11 + i));
            dot.alpha = fade * cast * (.42 + shimmer * .29);
            dot.scale(.91 + shimmer * .15, .91 + shimmer * .15);
        }
    }

    private drawHit(hit: Hit, index: number, now: number, layout: GameLayout, x: number, y: number, height: number) {
        const age = (now - hit.at) / V.hitSeconds;
        if (age < 0 || age >= 1) {
            for (const spark of hit.sparks) spark.visible = false;
            return;
        }
        const at = projectBattlePoint(layout, hit);
        const originX = at.x - x, originY = Math.max(-height, Math.min(-5, at.y - y - 14));
        const fade = (1 - age) ** 1.22, travel = easeOut(age);
        for (let i = 0; i < hit.sparks.length; i++) {
            const spark = hit.sparks[i];
            spark.visible = true;
            if (i === 0) {
                spark.pos(originX, originY).scale(1.85 - age, 1.85 - age);
                spark.alpha = fade;
                continue;
            }
            const angle = Math.PI * (.08 + .84 * (i - .5) / (hit.sparks.length - 1));
            const speed = .6 + (i * 3 + index) % 5 * .13;
            spark.pos(originX + Math.cos(angle) * V.hitSpread * travel * speed,
                originY - Math.sin(angle) * V.hitLift * travel * speed + age ** 2 * 7);
            spark.rotation = 90 - angle * 180 / Math.PI;
            spark.scale(1 - age * .5, .85 + travel * .24);
            spark.alpha = fade * (.68 + i % 3 * .13);
        }
    }
}
