import { battleActorScale, projectBattlePoint } from "./BattleProjection";
import { HERO_SKILLS } from "../config/HeroSkillConfig";
import { NIGHT_PACE, RULE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { enemyPoint, type RoadPoint } from "../game/BattleRoad";
import type { GameLayout } from "./GameLayout";
import { heroAttachedScale } from "./HeroWorldAppearance";
import type { WalkDirection } from "./WalkDirection";
import type { WorldItem } from "./WorldInteraction";

type Impact = {
    kind: "electric" | "noodles" | "weakness" | "heavy";
    at: RoadPoint;
    from: number;
    direction?: WalkDirection;
    targets: readonly RoadPoint[];
};
const FACING = { UP: -Math.PI / 2, RIGHT: 0, DOWN: Math.PI / 2, LEFT: Math.PI };
/** 常速下的余波秒数。主击短而亮，碎片比主击晚退场。暂停和瞄准复用战斗画面时钟。 */
const TAIL = { electric: .28, noodles: .42, weakness: .32, heavy: .50 } as const;

/** 短命中特效使用一个复用层。持续状态由各自的英雄与怪物渲染器呈现。 */
export class HeroSkillEffects {
    private readonly node = new Laya.Sprite();
    private readonly impacts: Impact[] = [];
    private battle: BattleSimulation | null = null;

    constructor(world: Laya.Sprite) {
        this.node.name = "HeroSkillImpacts";
        this.node.mouseEnabled = this.node.visible = false;
        world.addChild(this.node);
    }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time: number): WorldItem[] {
        if (battle !== this.battle) {
            this.battle = battle;
            this.impacts.length = 0;
        }
        const g = this.node.graphics;
        g.clear();
        this.node.visible = false;
        if (!battle?.strengthenedHeroSkills) return [];
        const spiceTicks = Math.round(HERO_SKILLS.ernan.duration * battle.normalPace / RULE.step);
        for (const event of events) {
            if (event.type === "heroHit" && event.electricChain) {
                const [at, ...targets] = event.electricChain;
                this.impacts.push({ kind: "electric", at, from: time, targets });
            } else if (event.type === "ernanHit" && event.spiceApplied) {
                const targets = event.hurt.filter(enemy => enemy.hp > 0 && enemy.ernanSpiceUntil === event.tick + spiceTicks).map(enemyPoint);
                this.impacts.push({ kind: "noodles", at: event.at, from: time, direction: event.direction, targets });
            } else if (event.type === "zhaiyiHit" && event.weakened) {
                this.impacts.push({ kind: "weakness", at: enemyPoint(event.hurt[0]), from: time, targets: [] });
            } else if (event.type === "erbaiHit" && event.heavy) {
                this.impacts.push({ kind: "heavy", at: event.at, from: time, direction: event.direction,
                    targets: event.hurt.map(enemyPoint) });
            }
        }
        if (this.impacts.length > RULE.effectCap) this.impacts.splice(0, this.impacts.length - RULE.effectCap);
        let depth = 0;
        for (let i = this.impacts.length - 1; i >= 0; i--) {
            const impact = this.impacts[i];
            const t = (time - impact.from) / (TAIL[impact.kind] * NIGHT_PACE.presentationRate);
            if (t >= 1) { this.impacts.splice(i, 1); continue; }
            const { x, y: ground } = projectBattlePoint(layout, impact.at), scale = battleActorScale(layout, impact.at.y);
            depth = Math.max(depth, ground, ...impact.targets.map(at => projectBattlePoint(layout, at).y));
            const fade = 1 - t;
            if (impact.kind === "electric") {
                const flash = Math.max(0, 1 - t * 1.8);
                const bolt = [-8, -30, 6, -23, -2, -15, 9, -11, 1, -2].map(value => value * scale);
                g.drawLines(x, ground, bolt, `rgba(114,177,255,${flash * .8})`, 5 * flash);
                g.drawLines(x, ground, bolt, `rgba(242,253,255,${flash})`, 2 * flash);
                for (const target of impact.targets) {
                    const at = projectBattlePoint(layout, target), dx = at.x - x;
                    const dy = at.y - ground + 14 * (scale - battleActorScale(layout, target.y));
                    g.drawLines(x, ground - 14 * scale, [0, 0, dx * .31, dy * .31 - 7, dx * .62, dy * .62 + 4, dx, dy],
                        `rgba(175,226,255,${flash})`, 2);
                }
            } else if (impact.kind === "weakness") {
                const lift = (17 - 8 * t) * scale;
                g.drawLines(x, ground, [-12, -lift - 4, 0, -lift + 3, 12, -lift - 4],
                    `rgba(226,244,128,${fade})`, 2.8);
                g.drawEllipse(x, ground, 13 + 7 * t, 4, null, `rgba(151,175,66,${fade * .8})`, 2);
            } else {
                const heavy = impact.kind === "heavy", facing = FACING[impact.direction!];
                const bodyScale = heroAttachedScale(layout, impact.at);
                const arc: number[] = [], r = (heavy ? 40 : 31) * (1 + .5 * t) * bodyScale;
                const y = ground - (heavy ? 22 : 19) * bodyScale;
                for (let point = 0; point <= 8; point++) {
                    const angle = facing + (point / 8 - .5) * (heavy ? 2 : 1.65) + (t - .4) * .55;
                    arc.push(Math.cos(angle) * r, Math.sin(angle) * r * .67);
                }
                const fast = Math.max(0, 1 - t * 1.65);
                if (fast > 0) {
                    g.drawLines(x, y, arc, heavy ? `rgba(112,60,35,${fast})` : `rgba(189,99,46,${fast})`, heavy ? 7 : 6);
                    g.drawLines(x, y - 2, arc, `rgba(255,226,152,${fast})`, heavy ? 3.2 : 2.5);
                }
                for (const target of impact.targets) {
                    const at = projectBattlePoint(layout, target), feet = at.y;
                    const jump = Math.sin(Math.PI * t) * (heavy ? 13 : 17) * battleActorScale(layout, target.y);
                    if (heavy) {
                        g.drawEllipse(at.x, feet, 7 + t * 12, 3 + 2 * t, null, `rgba(246,188,98,${fade})`, 2);
                        for (const side of [-1, 1]) {
                            const dx = side * (7 + 17 * t);
                            g.drawPoly(at.x + dx, feet - jump, [-3, 2, 3, -3, 4, 1], `rgba(227,161,92,${fade})`);
                        }
                    } else {
                        g.drawLines(at.x, feet - 30 - jump, [2, -2, 5, -6, 8, -5], `rgba(128,178,86,${fade})`, 1.7);
                        g.drawPoly(at.x, feet - 30 - jump, [-6, 6, -1, 2, 2, -3, 6, -1, 3, 4, -2, 7],
                            `rgba(240,79,42,${fade})`);
                    }
                }
            }
        }
        this.node.visible = this.impacts.length > 0;
        return this.node.visible ? [{ id: this.node.name, node: this.node, y: depth + .05 }] : [];
    }
}
