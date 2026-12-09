import { CATTAIL_KIND } from "../config/EnemyConfig";
import { STRAIGHT_PADS } from "../config/StraightRoadConfig";
import { enemyDisruptsTower, type BattleSimulation } from "../game/BattleSimulation";
import { RULE } from "../game/GameConfig";
import type { BuildingVisuals } from "./BuildingVisuals";

/** 塔顶蒲絮按塔身比例绘制，留出炮口和旗帜的空间。升浮周期以战斗秒计，只影响提示表现。 */
const FLUFF = { referenceWidth: 32, roofWidthFactor: .60, roofLift: 23, period: 1.1, rise: 10, drift: 8 } as const;

/** 每座塔只分配一团絮；与塔相邻排序，且不参与交互和战斗判定。 */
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
        this.world.addChild(cloud);
        return { cloud, seeds };
    });

    constructor(private readonly world: Laya.Sprite) {}

    update(battle: BattleSimulation | null, towers: { node: Laya.Sprite; visual: BuildingVisuals }[]) {
        const depth: { id: string; y: number; node: Laya.Sprite }[] = [];
        for (const { cloud } of this.effects) cloud.visible = false;
        if (!battle || battle.outcome) return depth;
        const cattails = battle.enemies.filter(enemy => enemy.kind === CATTAIL_KIND && enemy.hp > 0);
        if (!cattails.length) return depth;
        const phase = battle.tick * RULE.step / FLUFF.period;
        battle.road.pads.forEach((pad, index) => {
            const tower = battle.base.towers[index], host = towers[index];
            if (!tower.kind || !tower.operator || !host?.node.visible || !cattails.some(enemy => enemyDisruptsTower(enemy, pad))) return;
            const { cloud, seeds } = this.effects[index];
            const { node, bounds } = host.visual.bodyRegion();
            const leftX = node.localToGlobal(this.point.setTo(bounds.x, bounds.y), false, this.world).x;
            const right = node.localToGlobal(this.point.setTo(bounds.x + bounds.width, bounds.y), false, this.world);
            const scale = Math.abs(right.x - leftX) * FLUFF.roofWidthFactor / FLUFF.referenceWidth;
            cloud.pos((leftX + right.x) / 2, right.y - FLUFF.roofLift * scale).scale(scale, scale);
            cloud.visible = true;
            cloud.alpha = .9 + .1 * Math.sin(phase * Math.PI * 2 + index);
            seeds.forEach((seed, i) => {
                const age = (phase + i / seeds.length + index / this.effects.length) % 1;
                seed.pos((i - 1) * 8 + FLUFF.drift * age, -3 - FLUFF.rise * age);
                seed.alpha = Math.sin(Math.PI * age);
            });
            depth.push({ id: cloud.name, y: host.node.y + .002, node: cloud });
        });
        return depth;
    }
}
