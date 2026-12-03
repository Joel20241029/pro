import { HERO_SKILLS } from "../config/HeroSkillConfig";
import { NIGHT_PACE } from "../config/RuleConfig";
import type { BattleSimulation, CombatFeedback } from "../game/BattleSimulation";
import { enemyPoint, type RoadPoint } from "../game/BattleRoad";
import type { GameLayout } from "./GameLayout";
import type { WorldItem } from "./WorldInteraction";

type Impact = { at: RoadPoint; radius: number; color: string; from: number; chain?: readonly RoadPoint[] };
const LOOK = {
    electric: { radius: 27, color: "115,225,255" },
    rush: { color: "255,179,72" },
    lift: { radius: 63, color: "198,138,255" },
    fall: { radius: 29, color: "245,195,104" },
    spice: { radius: 62, color: "248,101,47" },
    weakness: { radius: 35, color: "191,226,91" },
    heavy: { radius: 75, color: "255,189,92" }
} as const;

/** 只为强化技能的命中绘制余波。同类效果复用一个图层，画面仍可看清角色和怪物。 */
export class HeroSkillEffects {
    private readonly node = new Laya.Sprite();
    private readonly impacts = new Map<string, Impact>();
    private battle: BattleSimulation | null = null;

    constructor(world: Laya.Sprite) {
        this.node.name = "HeroSkillImpacts";
        this.node.mouseEnabled = this.node.visible = false;
        world.addChild(this.node);
    }

    update(battle: BattleSimulation | null, layout: GameLayout, events: readonly CombatFeedback[], time: number): WorldItem[] {
        if (battle !== this.battle) {
            this.battle = battle;
            this.impacts.clear();
        }
        const g = this.node.graphics;
        g.clear();
        this.node.visible = false;
        if (!battle?.strengthenedHeroSkills) return [];
        for (const event of events) {
            if (event.type === "heroHit" && event.electricChain) {
                this.impacts.set("electric", { ...LOOK.electric, at: event.electricChain[0], from: time, chain: event.electricChain });
            } else if (event.type === "deliveryHit" && event.rush) {
                this.impacts.set("rush", { ...LOOK.rush, at: event.at, from: time, radius: event.radius });
            } else if (event.type === "zhaoHit" && event.hurt.some(enemy => enemy.zhaoLift?.start === event.tick)) {
                this.impacts.set("lift", { ...LOOK.lift, at: event.at, from: time });
            } else if (event.type === "zhaoFall") {
                this.impacts.set("fall", { ...LOOK.fall, at: event.at, from: time });
            } else if (event.type === "ernanHit" && event.spiceApplied) {
                this.impacts.set("spice", { ...LOOK.spice, at: enemyPoint(event.hurt[0]), from: time });
            } else if (event.type === "zhaiyiHit" && event.weakened) {
                this.impacts.set("weakness", { ...LOOK.weakness, at: enemyPoint(event.hurt[0]), from: time });
            } else if (event.type === "erbaiHit" && event.heavy) {
                this.impacts.set("heavy", { ...LOOK.heavy, at: enemyPoint(event.hurt[0]), from: time });
            }
        }
        const duration = HERO_SKILLS.impactDuration * NIGHT_PACE.presentationRate;
        let depth = 0;
        for (const [key, { at, radius, color, from, chain }] of this.impacts) {
            const progress = (time - from) / duration;
            if (progress >= 1) { this.impacts.delete(key); continue; }
            const y = layout.worldY(at.y);
            const span = radius * Math.min(1, .62 + progress * 2);
            const alpha = 1 - progress ** 2;
            const dy = (layout.worldY(at.y + span) - layout.worldY(at.y - span)) / 2;
            g.drawEllipse(at.x, y, span, dy, null, `rgba(${color},${alpha * .75})`, 3 * alpha);
            g.drawEllipse(at.x, y, span * .75, dy * .75, null, `rgba(${color},${alpha * .40})`, 2 * alpha);
            for (const target of chain?.slice(1) ?? []) {
                const dx = target.x - at.x, jump = layout.worldY(target.y) - y;
                g.drawLines(at.x, y - 27, [0, 0, dx * .3, jump * .3 - 8, dx * .55, jump * .55 + 7, dx, jump],
                    `rgba(${color},${alpha})`, 3 * alpha);
            }
            depth = Math.max(depth, y + dy);
        }
        this.node.visible = this.impacts.size > 0;
        return this.node.visible ? [{ id: this.node.name, node: this.node, y: depth }] : [];
    }
}
