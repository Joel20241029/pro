import { HERO } from "../config/HeroConfig";
import { ZHOUBO as C, ZHOUBO_ATTACK_REFERENCE, ZHOUBO_DEMON as DEMON, type DemonRules } from "../config/ZhouboHeroConfig";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";
import type { Enemy } from "./BattleSimulation";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import { zhaoAirborne } from "./DeliverySortie";
import { appearanceSeed } from "./EnemySeed";
import { ENEMIES, RULE } from "./GameConfig";
import { BASE_HERO_COMBAT, boostedHeroDamage, type HeroAttackBoost, type HeroDance } from "./HeroDance";
import type { FieldActor, FieldContact, FieldOrder } from "./HeroScheduler";
import type { HeroTarget } from "./HeroSortie";
import { SeededRandom } from "./SeededRandom";

type ShotDamage = { damage: number; boost?: never } | { damage?: never; boost: HeroAttackBoost };
type Windup = { start: number; release: number; finish: number; seq: number; aim: RoadPoint; radius: number } & ShotDamage;
type ShadowBall = { origin: RoadPoint; aim: RoadPoint; direction: WalkDirection; seq: number;
    thrown: number; contact: number; radius: number } & ShotDamage;
export type ZhouboHit = { type: "zhouboHit"; at: RoadPoint; hurt: Enemy[]; tick: number; radius: number };
export type ZhouboBurn = { type: "zhouboBurn"; hurt: Enemy[]; tick: number };

const ticks = (seconds: number) => Math.round(seconds / RULE.step);
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
export class ZhouboSortie implements FieldActor {
    readonly position = { ...HERO.restPoint };
    readonly transformTicks: number;
    teamBoost?: FieldActor["teamBoost"];
    readonly rules: { range: number; radius: number; splashTargets: number; delay: number };
    readonly fieldTacticalDamage?: FieldActor["fieldTacticalDamage"];
    readonly advanceSupport?: FieldActor["advanceSupport"];
    private readonly flightTicks: number;
    private readonly rollTicks: number;
    private readonly burnTicks: number;
    private readonly random: SeededRandom;
    private nextRoll?: number;
    private windup: Windup | null = null;
    enteredAt: number | null = null;
    transformedAt: number | null = null;
    burnAt: number | null = null;
    fieldReadyAt = 0;
    fieldMoveScale = 1;
    walkDistance = 0;
    get fieldSpeed() { return this.baseFieldSpeed * this.fieldMoveScale; }
    direction: WalkDirection = "DOWN";
    motion: "idle" | "walk" | "attack" = "idle";
    motionTicks = 0;
    ball: ShadowBall | null = null;

    addTransformChance(amount: number) { this.chancePercent += amount; }
    constructor(readonly damage: number, private readonly road: BattleRoad, seed: number, day: number,
        pace: number, private readonly baseFieldSpeed: number, private readonly demonRules: DemonRules, readonly dance?: HeroDance,
        private chancePercent: number = demonRules.chancePercent) {
        this.flightTicks = ticks(demonRules.flight);
        this.rules = { range: C.shot.range, radius: demonRules.radius, splashTargets: Infinity,
            delay: (ticks(C.shot.windup) + this.flightTicks) * RULE.step };
        const permille = demonRules.shotPermille;
        if (permille) this.fieldTacticalDamage = (enemy, _tick, boost) => {
            const rate = ENEMIES[enemy.kind].boss ? permille.boss : permille.common;
            return Math.floor(boostedHeroDamage(enemy.maxHp * rate, boost) * this.damage / (1000 * ZHOUBO_ATTACK_REFERENCE));
        };
        this.random = new SeededRandom(appearanceSeed(DEMON.randomDomain, seed, day));
        this.rollTicks = ticks(DEMON.rollSeconds * pace);
        this.burnTicks = ticks(DEMON.burnSeconds * pace);
        this.transformTicks = ticks(DEMON.transformSeconds * pace);
        if (demonRules.attackAuraBonusPercent !== undefined) this.advanceSupport = (tick, charmed) => {
            this.advanceTransformation(tick, charmed);
            return tick === this.enteredAt || tick === this.transformedAt;
        };
    }

    fieldImpactDelay() { return this.rules.delay; }
    burnDamage(enemy: Enemy) {
        const rates = this.demonRules.burnPermille;
        return Math.floor(enemy.maxHp * (ENEMIES[enemy.kind].boss ? rates.boss : rates.common) / 1000);
    }
    canCopyBasic(tick: number) { return this.transformedAt !== null && tick >= this.transformedAt + this.transformTicks; }
    fieldBusy(tick: number) {
        return this.transformedAt === null || tick < this.transformedAt + this.transformTicks ||
            !!this.windup && tick < this.windup.finish;
    }
    fieldContact(tick: number): FieldContact | undefined {
        if (this.ball && tick <= this.ball.contact)
            return { seq: this.ball.seq, tick: this.ball.contact, point: this.ball.aim, range: this.ball.radius,
                ...(this.ball.boost ? { boost: this.ball.boost } : { damage: this.ball.damage }) };
        const shot = this.windup;
        if (shot && tick <= shot.release)
            return { seq: shot.seq, tick: shot.release + this.flightTicks, point: shot.aim, range: shot.radius,
                ...(shot.boost ? { boost: shot.boost } : { damage: shot.damage }) };
    }

    attackAuraBonusAt(tick: number) {
        return this.enteredAt !== null && tick >= this.enteredAt && (this.transformedAt === null || tick < this.transformedAt)
            ? this.demonRules.attackAuraBonusPercent ?? 0 : 0;
    }

    private advanceTransformation(tick: number, charmed = false) {
        if (this.enteredAt === null) {
            this.enteredAt = tick;
            this.nextRoll = tick + this.rollTicks;
        }
        if (this.transformedAt === null && tick === this.nextRoll) {
            this.nextRoll += this.rollTicks;
            if (!charmed && this.random.range(100) < this.chancePercent) {
                this.transformedAt = tick;
                this.burnAt = tick + this.burnTicks;
            }
        }
    }

    advance(tick: number, targets: readonly HeroTarget[], order: FieldOrder): ZhouboHit | null {
        if (this.transformedAt === null) {
            this.advanceTransformation(tick, order.charmed || order.returningFromTeleport);
            if (order.returningFromTeleport) this.walkField(order.at);
            else if (this.motion === "walk") this.motion = "idle";
            return null;
        }
        let hit: ZhouboHit | null = null;
        if (this.ball && tick >= this.ball.contact) {
            const ball = this.ball;
            this.ball = null;
            const hurt: Enemy[] = [];
            for (const { enemy, at } of targets) {
                if (enemy.hp <= 0 || zhaoAirborne(enemy, tick) || distance(at, ball.aim) > ball.radius) continue;
                const damage = ball.boost ? this.fieldTacticalDamage!(enemy, tick, ball.boost) : ball.damage;
                if (!damage) continue;
                enemy.hp -= damage;
                hurt.push({ ...enemy });
            }
            hit = { type: "zhouboHit", at: ball.aim, hurt, tick, radius: ball.radius };
        }
        if (!order.charmed && this.fieldBusy(tick)) {
            const shot = this.windup;
            if (shot) {
                this.motionTicks = tick - shot.start;
                if (tick === shot.release) this.ball = {
                    origin: { ...this.position }, aim: shot.aim, direction: this.direction, seq: shot.seq,
                    thrown: tick, contact: tick + this.flightTicks, radius: shot.radius,
                    ...(shot.boost ? { boost: shot.boost } : { damage: shot.damage })
                };
            }
            return hit;
        }
        this.windup = null;
        this.motion = "idle";
        this.motionTicks = 0;
        if (order.charmed) return hit;
        this.walkField(order.at);
        const target = order.target;
        const boost = (this.teamBoost ?? this.dance)?.at(tick) ?? BASE_HERO_COMBAT;
        if (target && !this.ball && tick >= this.fieldReadyAt && target.enemy.hp > 0 &&
            !zhaoAirborne(target.enemy, tick) && distance(this.position, target.at) <= this.rules.range * boost.range) {
            const aim = { ...(order.aim ?? target.at) };
            this.direction = walkDirection(aim.x - this.position.x, aim.y - this.position.y, this.direction);
            this.motion = "attack";
            this.windup = { start: tick, release: tick + ticks(C.shot.windup), finish: tick + ticks(C.shot.pose),
                seq: target.enemy.seq, aim, radius: this.rules.radius * boost.range,
                ...(this.fieldTacticalDamage ? { boost } : { damage: Math.floor(boostedHeroDamage(this.damage, boost)) }) };
            this.fieldReadyAt = tick + ticks(C.shot.interval / boost.attackSpeed);
        }
        return hit;
    }

    private walkField(at: RoadPoint) {
        const gap = distance(this.position, at);
        if (gap <= .01) return;
        const fraction = Math.min(1, this.fieldSpeed * RULE.step / gap);
        const y = this.position.y + (at.y - this.position.y) * fraction;
        let x = this.position.x + (at.x - this.position.x) * fraction;
        if (y <= this.road.endY) {
            const { left, right } = this.road.roadFootprintBounds(y, footprint);
            x = Math.max(left, Math.min(right, x));
        }
        this.direction = walkDirection(x - this.position.x, y - this.position.y, this.direction);
        this.walkDistance += Math.hypot(x - this.position.x, y - this.position.y);
        Object.assign(this.position, { x, y });
        this.motion = "walk";
    }

    burn(tick: number, enemies: readonly Enemy[], canHit: (enemy: Enemy) => boolean, charmed = false): ZhouboBurn | null {
        if (tick !== this.burnAt) return null;
        this.burnAt += this.burnTicks;
        if (charmed) return null;
        const hurt: Enemy[] = [];
        for (const enemy of enemies) {
            if (!canHit(enemy)) continue;
            const damage = this.burnDamage(enemy);
            if (!damage) continue;
            enemy.hp -= damage;
            hurt.push({ ...enemy });
        }
        return hurt.length ? { type: "zhouboBurn", hurt, tick } : null;
    }
}
