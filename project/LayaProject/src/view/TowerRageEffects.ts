import { tacticClock } from "../game/Tactics";
import { RULE } from "../config/RuleConfig";
import type { BattleSimulation } from "../game/BattleSimulation";
import { STRAIGHT_PADS } from "../config/StraightRoadConfig";
import type { BuildingVisuals } from "./BuildingVisuals";
import type { SpriteFrames } from "./SpriteFrames";
import type { WorldItem } from "./WorldInteraction";
import { RAGE_VISUAL as V } from "./config/RageVisualConfig";

type TowerHost = { node: Laya.Sprite; visual: BuildingVisuals };
type HeatLayers = {
    back: Laya.Sprite; front: Laya.Sprite; glow: Laya.Sprite;
    flames: Laya.Sprite[]; seams: Laya.Sprite[]; embers: Laya.Sprite[];
};

const clamp = (t: number) => Math.min(1, Math.max(0, t));

function effectNode(parent: Laya.Sprite, name: string) {
    const node = new Laya.Sprite();
    node.name = name;
    node.mouseEnabled = false;
    return parent.addChild(node);
}

/** 火舌共用以底部为原点的弯曲轮廓，每帧缩放、摆动，避免重建绘图命令。 */
const FLAME = [0, .04, -.34, 0, -.48, -.17, -.43, -.34, -.29, -.48, -.17, -.54,
    -.17, -.70, -.07, -.87, .11, -.98, .28, -1, .19, -.84, .22, -.70,
    .35, -.57, .38, -.45, .30, -.33, .48, -.37, .52, -.21, .43, -.07, .25, .02];

/** 炮管背后和塔身前缘都有火舌，砖缝贴在前层。 */
export class TowerRageEffects {
    private readonly pairs: HeatLayers[];
    private battle: BattleSimulation | null = null;
    private endsAt = -Infinity;
    private startsAt = -Infinity;

    constructor(world: Laya.Sprite, private readonly art: SpriteFrames) {
        this.pairs = STRAIGHT_PADS.map((_, index) => {
            const back = effectNode(world, `RageBack:${index}`), front = effectNode(world, `RageFront:${index}`);
            for (const node of [back, front]) {
                node.visible = false;
                node.stackingRoot = true;
            }

            const glow = effectNode(back, "ForgeGlow");
            glow.graphics.drawEllipse(0, 60, 53, 15, "rgba(221,87,36,.17)", null, 0);
            glow.graphics.drawEllipse(0, 62, 42, 10, "rgba(247,151,48,.25)", null, 0);
            glow.graphics.drawEllipse(0, 60, 30, 7, "rgba(255,205,102,.18)", null, 0);

            const flames = V.flames.map(({ behind, width, height }, i) => {
                const node = effectNode(behind ? back : front, `ForgeFlame:${i}`);
                for (const { width: w, height: h, color } of V.flameLayers) {
                    node.graphics.drawPoly(0, 0, FLAME.map((value, axis) => value * (axis % 2 ? height * h : width * w)), color);
                }
                return node;
            });

            const seams = V.seams.map(({ y, edge, gap }, i) => {
                const node = effectNode(front, `ForgeSeam:${i}`);
                for (const side of [-1, 1]) {
                    const line = [side * edge, y - 3, side * (edge - 6), y - 1, side * (gap + 5), y, side * gap, y + 1];
                    node.graphics.drawLines(0, 0, line, "#963a28", 3.7);
                    node.graphics.drawLines(0, 0, line, "#fa8037", 2.2);
                    node.graphics.drawLine(side * (edge - 8), y - 1, side * (gap + 2), y + .4, "#ffe29a", .9);
                }
                return node;
            });

            const embers = Array.from({ length: V.embers }, (_, i) => {
                const node = effectNode(front, `ForgeEmber:${i}`);
                node.graphics.drawPoly(0, 0, [0, -2.8, 1.4, -.7, .6, 1.4, -.8, 2.2, -1.4, 0], "#ffad4e", "#703824", .5);
                node.graphics.drawLine(0, -1.8, .2, .5, "#fff0bf", .7);
                return node;
            });
            return { back, front, glow, flames, seams, embers };
        });
    }

    update(battle: BattleSimulation | null, towers: readonly TowerHost[]): WorldItem[] {
        for (const pair of this.pairs) pair.back.visible = pair.front.visible = false;
        if (battle !== this.battle) { this.battle = battle; this.endsAt = -Infinity; }
        if (!battle || battle.outcome || !this.art.ready("night")) {
            this.endsAt = -Infinity;
            return [];
        }

        const secondsPerStep = RULE.step / battle.normalPace;
        const remaining = tacticClock(battle, "ATTACK_DAMAGE");
        const active = !!remaining?.bellTicks;
        if (active) {
            this.endsAt = battle.tick + remaining.bellTicks;
            this.startsAt = this.endsAt - remaining.tactic!.ticks;
        }
        const after = (battle.tick - this.endsAt) * secondsPerStep;
        if (!active && (after < 0 || after >= V.fadeSeconds)) return [];

        // 用实际剩余步反推开招时刻。暂停与重绘停在同一相位，追帧直接落到该阶段。
        const age = (battle.tick - this.startsAt) * secondsPerStep;
        const warm = clamp(age / V.castSeconds);
        const heat = active ? .19 + .81 * warm * (2 - warm) : (1 - after / V.fadeSeconds) ** 1.4;
        const surge = active ? Math.sin(warm * Math.PI) : 0;
        const depth: WorldItem[] = [];
        battle.base.towers.forEach(({ kind }, i) => {
            const host = towers[i], pair = this.pairs[i];
            if (!pair || !host?.node.visible || !battle.road.pads[i] || !kind) return;
            const at = host.visual.weaponAnchor();
            // 炮架到塔足是编辑器中的 68 px。缩放取实际世界坐标，兼容近大远小和升级形变。
            const vertical = (host.node.y - at.y) / V.weaponToGround;
            for (const node of [pair.back, pair.front]) {
                node.pos(at.x, at.y).scale(at.scale, vertical);
                node.visible = true;
            }
            this.animate(pair, i, age, heat, surge);
            depth.push({ id: pair.back.name, y: host.node.y - V.depth, node: pair.back },
                { id: pair.front.name, y: host.node.y + V.depth, node: pair.front });
        });
        return depth;
    }

    private animate(pair: HeatLayers, index: number, age: number, heat: number, surge: number) {
        const pulse = age * V.flicker + index * 1.37;
        pair.glow.alpha = heat * (.63 + .26 * surge + .11 * Math.sin(pulse));
        pair.flames.forEach((node, i) => {
            const { x, y, behind } = V.flames[i];
            const phase = pulse + i * 1.63;
            const flicker = .89 + .11 * Math.sin(phase) + .045 * Math.sin(phase * 2.13);
            const tall = (.29 + .71 * heat + (behind ? .38 : .27) * surge) * flicker;
            node.pos(x + Math.sin(phase * .67) * 1.5, y);
            node.scale((.55 + .45 * heat) * (1 + .15 * surge), tall);
            node.rotation = (x < 0 ? -1 : 1) * (9 + 8 * Math.sin(phase * .71));
            node.alpha = heat;
        });
        pair.seams.forEach((node, i) => {
            // 升温从下部砖缝往炮架走，到期按剩余热量一起淡出。
            const ignition = clamp(heat * 1.7 - (pair.seams.length - 1 - i) * .27);
            node.alpha = ignition * heat * (.81 + .19 * Math.sin(pulse + i * 1.12));
        });
        pair.embers.forEach((node, i) => {
            const cycle = age * (.98 + i % 3 * .16) + i * .23 + index * .13;
            const rise = cycle - Math.floor(cycle), side = i % 2 ? 1 : -1;
            node.pos(side * (24 + i * 3 + rise * 12) + 5 * Math.sin(rise * 5 + i), 18 - rise * (55 + i * 4));
            node.rotation = side * (14 + 24 * rise);
            node.scale(.78 - .29 * rise, 1.14 - .36 * rise);
            node.alpha = heat * Math.sin(Math.PI * rise) * (.65 + .25 * surge);
        });
    }
}
