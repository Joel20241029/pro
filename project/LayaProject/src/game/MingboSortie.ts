import { HERO } from "../config/HeroConfig";
import { MINGBO, MINGBO_CONTACT_SECONDS, MINGBO_CONTACT_STEPS, MINGBO_KILL_COINS_RULE, type MingboCoinRule } from "../config/MingboHeroConfig";
import { RULE } from "../config/RuleConfig";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";
import type { Enemy } from "./BattleSimulation";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import { zhaoAirborne } from "./DeliverySortie";
import { appearanceSeed } from "./EnemySeed";
import { BASE_HERO_COMBAT, boostedHeroDamage, type HeroAttackBoostSource } from "./HeroDance";
import type { FieldActor, FieldContact, FieldOrder } from "./HeroScheduler";
import type { HeroTarget } from "./HeroSortie";
import { SeededRandom } from "./SeededRandom";

type Attack = { start: number; seq: number; facing: RoadPoint; range: number; damage: number };
export type MingboHit = { type: "mingboHit"; at: RoadPoint; hurt: Enemy[]; tick: number; direction: WalkDirection; coins?: number };

const strike = MINGBO.strike;
const poseSteps = strike.poseSteps;
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };

/** 一次挥砍只在接触格结算。尔币随机流和待结算账目均归本场战斗所有。 */
export class MingboSortie implements FieldActor {
    // 无尽空投仅在本波生效，普通闯关保持原值。
    gainBonus = 0;
    readonly position = { ...HERO.restPoint };
    readonly coinChanges: number[] = [];
    basicOnly = false;
    teamBoost?: HeroAttackBoostSource;
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" = "idle";
    motionStep = 0;
    fieldReadyAt = 0;
    fieldMoveScale = 1;
    walkDistance = 0;
    get fieldSpeed() { return this.baseFieldSpeed * this.fieldMoveScale; }
    private attack: Attack | null = null;
    private readonly random: SeededRandom;

    constructor(readonly damage: number, private readonly road: BattleRoad, seed: number, day: number,
        private readonly baseFieldSpeed: number, private readonly coinRule: MingboCoinRule) {
        this.random = new SeededRandom(appearanceSeed(MINGBO.coins.randomDomain, seed, day));
    }

    fieldImpactDelay() { return MINGBO_CONTACT_SECONDS; }
    fieldBusy(tick: number) { return !!this.attack && tick < this.attack.start + poseSteps; }
    fieldContact(tick: number): FieldContact | undefined {
        const attack = this.attack;
        if (attack && tick <= attack.start + MINGBO_CONTACT_STEPS) return {
            seq: attack.seq, tick: attack.start + MINGBO_CONTACT_STEPS, origin: this.position,
            range: attack.range, facing: attack.facing, sweep: strike.sweep, damage: attack.damage
        };
    }

    advance(tick: number, targets: readonly HeroTarget[], order: FieldOrder): MingboHit | null {
        if (order.charmed) {
            this.attack = null;
            this.motionStep = 0;
            this.motion = "idle";
            return null;
        }
        const attack = this.attack;
        if (attack && this.fieldBusy(tick)) {
            this.motionStep = tick - attack.start;
            if (this.motionStep !== MINGBO_CONTACT_STEPS) return null;
            const target = targets.find(t => t.enemy.seq === attack.seq && t.enemy.hp > 0 && !zhaoAirborne(t.enemy, tick));
            if (!target) return null;
            const dx = target.at.x - this.position.x, dy = target.at.y - this.position.y, gap = Math.hypot(dx, dy);
            if (gap > attack.range || dx * attack.facing.x + dy * attack.facing.y < gap * strike.sweep) return null;
            target.enemy.hp -= attack.damage;
            const event: MingboHit = { type: "mingboHit", at: { ...this.position }, hurt: [{ ...target.enemy }], tick, direction: this.direction };
            if (this.basicOnly) return event;
            const rules = MINGBO.coins;
            const triggered = this.coinRule === MINGBO_KILL_COINS_RULE ? target.enemy.hp <= 0 : this.random.range(100) < rules.hitChance;
            if (triggered) {
                const gained = this.random.range(rules.gainChance + rules.lossChance) < rules.gainChance;
                const [min, max] = gained ? rules.gain : rules.loss;
                event.coins = (gained ? 1 : -1) * (min + this.random.range(max - min + 1));
                if (gained && this.gainBonus) event.coins = Math.ceil(event.coins * (1 + this.gainBonus / 100));
                this.coinChanges.push(event.coins);
            }
            return event;
        }
        this.attack = null;
        this.motion = "idle";
        this.motionStep = 0;
        const dx = order.at.x - this.position.x, dy = order.at.y - this.position.y, gap = Math.hypot(dx, dy);
        if (gap > 0) {
            const fraction = Math.min(1, this.fieldSpeed * RULE.step / gap);
            const y = this.position.y + dy * fraction;
            let x = this.position.x + dx * fraction;
            if (y <= this.road.endY) {
                const { left, right } = this.road.roadFootprintBounds(y, footprint);
                x = Math.max(left, Math.min(right, x));
            }
            if (x !== this.position.x || y !== this.position.y) {
                this.direction = walkDirection(x - this.position.x, y - this.position.y, this.direction);
                this.walkDistance += Math.hypot(x - this.position.x, y - this.position.y);
                Object.assign(this.position, { x, y });
                this.motion = "walk";
            }
            return null;
        }
        const target = order.target, boost = this.teamBoost?.at(tick);
        if (!target || tick < this.fieldReadyAt || target.enemy.hp <= 0 || zhaoAirborne(target.enemy, tick) ||
            Math.hypot(target.at.x - this.position.x, target.at.y - this.position.y) > strike.windupRange * (boost?.range ?? 1)) return null;
        const aim = order.aim ?? target.at;
        const ax = aim.x - this.position.x, ay = aim.y - this.position.y, length = Math.hypot(ax, ay);
        this.direction = walkDirection(ax, ay, this.direction);
        this.motion = "attack";
        this.attack = { start: tick, seq: target.enemy.seq, facing: length ? { x: ax / length, y: ay / length } : { x: 0, y: -1 },
            range: strike.hitRange * (boost?.range ?? 1), damage: Math.floor(boostedHeroDamage(this.damage, boost ?? BASE_HERO_COMBAT)) };
        this.fieldReadyAt = tick + Math.max(poseSteps, Math.round(strike.interval / (RULE.step * (boost?.attackSpeed ?? 1))));
        return null;
    }
}
