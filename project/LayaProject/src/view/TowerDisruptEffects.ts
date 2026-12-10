import { CATTAIL_KIND } from "../config/EnemyConfig";
import { STRAIGHT_PADS } from "../config/StraightRoadConfig";
import { enemyDisruptsTower, type BattleSimulation } from "../game/BattleSimulation";
import { RULE } from "../game/GameConfig";
import type { BuildingVisuals } from "./BuildingVisuals";

/** 塔顶蒲絮按塔身比例绘制，留出炮口和旗帜的空间。升浮周期以战斗秒计，只影响提示表现。 */
const FLUFF = { referenceWidth: 32, roofWidthFactor: .60, roofLift: 23, period: 1.1, rise: 10, drift: 8 } as const;
/** 一次嘲讽用短弹跳提醒，图标随后停在塔顶，直到这座塔解除嘲讽。 */
const TAUNT_MARK = { pulseSeconds: .42, lift: 27, separation: 17 } as const;

/** 每座塔复用蒲絮和嘲讽节点；与塔相邻排序，表现只读取战斗判定。 */
export class TowerDisruptEffects {
    private readonly point = new Laya.Point();
    private readonly effects = STRAIGHT_PADS.map((_, index) => {
        const cloud = new Laya.Sprite();
        cloud.name = `TowerDisrupt:${index}`;
        cloud.visible = false;
        cloud.mouseEnabled = false;
        cloud.graphics.drawEllipse(0, 2, 16, 5, "rgba(200,145,90,.68)", null, 0);
        cloud.graphics.drawEllipse(-7, -1, 8, 5, "rgba(255,232,180,.88)", null, 0);
        cloud.graphics.drawEllipse(0, -3, 8, 7, "rgba(255,242,209,.92)", null, 0);
        cloud.graphics.drawEllipse(8, 0, 7, 5, "rgba(255,234,188,.88)", null, 0);
        const seeds = Array.from({ length: 3 }, () => {
            const seed = new Laya.Sprite();
            seed.mouseEnabled = false;
            seed.graphics.drawEllipse(0, 0, 2.5, 1.4, "#fff4d5", "#b38759", .65);
            seed.graphics.drawLine(-1.5, .5, -3, 1.2, "#d5ac76", .8);
            cloud.addChild(seed);
            return seed;
        });
        const taunt = new Laya.Sprite();
        taunt.name = `TowerTaunt:${index}`;
        taunt.visible = taunt.mouseEnabled = false;
        taunt.graphics.drawRoundRect(-11, -14, 22, 25, 6, 6, 6, 6, "#f9cf72", "#764331", 2);
        taunt.graphics.drawLine(0, -8, 0, 0, "#874335", 3);
        taunt.graphics.drawCircle(0, 5, 1.8, "#874335");
        this.world.addChild(cloud); this.world.addChild(taunt);
        return { cloud, seeds, taunt };
    });

    constructor(private readonly world: Laya.Sprite) {}

    update(battle: BattleSimulation | null, towers: { node: Laya.Sprite; visual: BuildingVisuals }[]) {
        const depth: { id: string; y: number; node: Laya.Sprite }[] = [];
        for (const { cloud, taunt } of this.effects) cloud.visible = taunt.visible = false;
        if (!battle || battle.outcome) return depth;
        const cattails = battle.enemies.filter(enemy => enemy.kind === CATTAIL_KIND && enemy.hp > 0);
        const phase = battle.tick * RULE.step / FLUFF.period;
        battle.road.pads.forEach((pad, index) => {
            const tower = battle.base.towers[index], host = towers[index];
            if (!tower.kind || !tower.operator || !host?.node.visible) return;
            const drifting = cattails.some(enemy => enemyDisruptsTower(enemy, pad));
            const marked = battle.snailTauntAt(index);
            if (!drifting && !marked) return;
            const { cloud, seeds, taunt } = this.effects[index];
            const { node, bounds } = host.visual.bodyRegion();
            const leftX = node.localToGlobal(this.point.setTo(bounds.x, bounds.y), false, this.world).x;
            const right = node.localToGlobal(this.point.setTo(bounds.x + bounds.width, bounds.y), false, this.world);
            const scale = Math.abs(right.x - leftX) * FLUFF.roofWidthFactor / FLUFF.referenceWidth;
            const center = (leftX + right.x) / 2;
            const separation = drifting && marked ? TAUNT_MARK.separation * scale : 0;
            if (drifting) {
                cloud.pos(center - separation, right.y - FLUFF.roofLift * scale).scale(scale, scale);
                cloud.visible = true;
                cloud.alpha = .9 + .1 * Math.sin(phase * Math.PI * 2 + index);
                seeds.forEach((seed, i) => {
                    const age = (phase + i / seeds.length + index / this.effects.length) % 1;
                    seed.pos((i - 1) * 8 + FLUFF.drift * age, -3 - FLUFF.rise * age);
                    seed.alpha = Math.sin(Math.PI * age);
                });
                depth.push({ id: cloud.name, y: host.node.y + .002, node: cloud });
            }
            if (marked) {
                const progress = Math.min(1, (battle.tick - marked.startTick) * RULE.step / TAUNT_MARK.pulseSeconds);
                const pulse = Math.sin(progress * Math.PI), size = (.86 + .32 * pulse) * scale;
                taunt.pos(center + separation, right.y - (TAUNT_MARK.lift + pulse * 12) * scale).scale(size, size);
                taunt.visible = true;
                depth.push({ id: taunt.name, y: host.node.y + .003, node: taunt });
            }
        });
        return depth;
    }
}
