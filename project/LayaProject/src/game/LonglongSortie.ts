import { HERO } from "../config/HeroConfig";
import { LONGLONG as C } from "../config/LonglongHeroConfig";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";
import type { Enemy } from "./BattleSimulation";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import { zhaoAirborne } from "./DeliverySortie";
import { appearanceSeed } from "./EnemySeed";
import { RULE } from "./GameConfig";
import { BASE_HERO_COMBAT, boostedHeroDamage, type HeroAttackBoost, type HeroAttackBoostSource, type HeroDance } from "./HeroDance";
import type { FieldActor, FieldContact, FieldOrder } from "./HeroScheduler";
import type { HeroTarget } from "./HeroSortie";
import { SeededRandom } from "./SeededRandom";

type LonglongAttack = { start: number; release: number; finish: number; seq: number; aim: RoadPoint; damage?: number };
export type LonglongNote = { origin: RoadPoint; aim: RoadPoint; direction: WalkDirection; seq: number; thrown: number; contact: number; damage?: number };
export type LonglongHit = { type: "longlongHit"; at: RoadPoint; hurt: Enemy[]; tick: number };

const ticks = (seconds: number) => Math.round(seconds / RULE.step);
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const live = (target: HeroTarget, tick: number) => target.enemy.hp > 0 && !zhaoAirborne(target.enemy, tick);

export class LonglongSortie implements FieldActor {
    readonly position = { ...HERO.restPoint };
    private readonly baseFieldSpeed: number;
    fieldMoveScale = 1;
    walkDistance = 0;
    get fieldSpeed() { return this.baseFieldSpeed * this.fieldMoveScale; }
    basicOnly = false;
    teamBoost?: HeroAttackBoostSource;
    fieldReadyAt = 0;
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" | "dance" = "idle";
    motionSeconds = 0;
    note: LonglongNote | null = null;
    private attack: LonglongAttack | null = null;
    private readonly random: SeededRandom;

    constructor(readonly damage: number, private readonly road: BattleRoad, readonly dance: HeroDance,
        seed: number, day: number, movement: number) {
        this.baseFieldSpeed = this.dance.rules.walkSpeed * movement;
        this.random = new SeededRandom(appearanceSeed(this.dance.rules.randomDomain, seed, day));
    }

    fieldImpactDelay() { return (ticks(C.note.windup) + ticks(C.note.flight)) * RULE.step; }
    fieldBusy(tick: number) { return this.dance.active(tick) || !!this.attack && tick < this.attack.finish; }
    fieldContact(tick: number): FieldContact | undefined {
        if (this.note && tick <= this.note.contact)
            return { seq: this.note.seq, tick: this.note.contact, point: this.note.aim, range: C.note.contactRadius, damage: this.note.damage ?? this.damage };
        if (this.attack && tick < this.attack.release)
            return { seq: this.attack.seq, tick: this.attack.release + ticks(C.note.flight),
                point: this.attack.aim, range: C.note.contactRadius, damage: this.attack.damage ?? this.damage };
    }

    fieldTacticalContact(tick: number): FieldContact | undefined {
        const contact = this.fieldContact(tick);
        if (contact) return contact;
        if (this.attack?.release === tick) return { seq: this.attack.seq, tick: tick + ticks(C.note.flight),
            point: this.attack.aim, range: C.note.contactRadius, damage: this.attack.damage ?? this.damage };
    }

    advance(tick: number, targets: readonly HeroTarget[], order: FieldOrder): LonglongHit | null {
        let event: LonglongHit | null = null;
        if (this.note && tick >= this.note.contact) {
            const note = this.note;
            this.note = null;
            const target = targets.find(t => t.enemy.seq === note.seq && live(t, tick) && distance(t.at, note.aim) <= C.note.contactRadius);
            if (target) {
                target.enemy.hp -= note.damage ?? this.damage;
                event = { type: "longlongHit", at: target.at, hurt: [{ ...target.enemy }], tick };
                if (!this.basicOnly && !order.charmed && !order.returningFromTeleport && !this.dance.active(tick) && this.random.range(100) < this.dance.rules.chance)
                    this.dance.startAfterHit(tick);
            }
        }
        if (order.charmed) {
            this.attack = null;
            this.motion = "idle";
            this.motionSeconds = 0;
            return event;
        }
        if (!order.returningFromTeleport && this.dance.active(tick)) {
            this.attack = null;
            this.motion = "dance";
            this.motionSeconds = (tick - this.dance.startsAt) * RULE.step;
            return event;
        }
        if (this.attack && tick < this.attack.finish) {
            this.motionSeconds = (tick - this.attack.start) * RULE.step;
            if (tick === this.attack.release) this.note = { origin: { ...this.position }, aim: this.attack.aim,
                direction: this.direction, seq: this.attack.seq, thrown: tick, contact: tick + ticks(C.note.flight),
                ...(this.attack.damage === undefined ? {} : { damage: this.attack.damage }) };
            return event;
        }
        this.attack = null;
        this.motion = "idle";
        this.motionSeconds = 0;
        const dx = order.at.x - this.position.x, dy = order.at.y - this.position.y, gap = Math.hypot(dx, dy);
        if (gap > .01) {
            const fraction = Math.min(1, this.fieldSpeed * RULE.step / gap);
            const y = this.position.y + dy * fraction;
            let x = this.position.x + dx * fraction;
            if (y <= this.road.endY) {
                const { left, right } = this.road.roadFootprintBounds(y, footprint);
                x = Math.max(left, Math.min(right, x));
            }
            this.direction = walkDirection(x - this.position.x, y - this.position.y, this.direction);
            this.walkDistance += Math.hypot(x - this.position.x, y - this.position.y);
            Object.assign(this.position, { x, y });
            this.motion = "walk";
        }
        const target = order.target;
        if (tick >= this.fieldReadyAt && target && live(target, tick) && distance(this.position, target.at) <= C.note.range) {
            const aim = { ...(order.aim ?? target.at) };
            this.direction = walkDirection(aim.x - this.position.x, aim.y - this.position.y, this.direction);
            this.motion = "attack";
            const boost: HeroAttackBoost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
            const damage = Math.floor(boostedHeroDamage(this.damage, boost));
            this.attack = { start: tick, release: tick + ticks(C.note.windup), finish: tick + ticks(C.note.pose), seq: target.enemy.seq, aim,
                ...(damage === this.damage ? {} : { damage }) };
            this.fieldReadyAt = tick + ticks(C.note.interval / (boost.beforePrayer ? boost.attackSpeed / boost.beforePrayer.attackSpeed : 1) /
                (boost.totemAttackSpeed ?? 1) / (1 + (boost.airdrop?.speed ?? 0) / 100));
        }
        return event;
    }
}
