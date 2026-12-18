import { HANDA as C, handaBraDamage } from "../config/HandaHeroConfig";
import { HERO } from "../config/HeroConfig";
import { RULE } from "../config/RuleConfig";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import { BASE_HERO_COMBAT, boostedHeroDamage, type HeroAttackBoost, type HeroAttackBoostSource } from "./HeroDance";
import type { FieldActor, FieldContact, FieldOrder } from "./HeroScheduler";
import type { HeroFieldDirector } from "./HeroFieldDirector";
import type { HeroTarget } from "./HeroSortie";
import { zhaoAirborne } from "./DeliverySortie";

type Attack = { start: number; seq: number; point: RoadPoint; damage: number; boost: HeroAttackBoost };
type Pawn = { position: RoadPoint; direction: WalkDirection; ready: number; attack: Attack | null };
export type HandaCopy = Pawn & { readonly id: number; readonly born: number; readonly expires: number };
export type HandaFlight = Attack & { direction: WalkDirection; from: RoadPoint; release: number; contact: number };
export type HandaHit = { type: "handaHit"; at: RoadPoint; hurt: Enemy[]; tick: number; copyId?: number };

const ticks = (seconds: number) => Math.round(seconds / RULE.step);
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };

/** 已开战的地图光照固定形态。分身按真实最终一击生成，沿同一时钟依出生顺序推进。 */
export class HandaSortie implements FieldActor {
    readonly main: Pawn & { walking: boolean; walkDistance: number } = {
        position: { ...HERO.restPoint }, direction: "UP", ready: 0, attack: null, walking: false, walkDistance: 0
    };
    readonly copies: HandaCopy[] = [];
    private readonly copyClaims = new Map<number, number>();
    damage: number;
    readonly rules: { range: number; radius: number; splashTargets: number };
    readonly fieldArrivalAt?: RoadPoint;
    basicOnly = false;
    canCopyBasic(tick: number) { return this.ranged || this.transformAt !== null && !this.transforming(tick); }
    teamBoost?: HeroAttackBoostSource;
    copySupply?: HeroAttackBoostSource;
    fieldMoveScale = 1;
    flight: HandaFlight | null = null;
    transformAt: number | null = null;
    private nextCopy = 1;
    private readonly copyLifetime: number;
    private copyDamage: number;
    setNightDamage(value: number) {
        this.damage = this.ranged ? handaBraDamage(value) : value;
        this.copyDamage = Math.floor(value * C.copy.damageRatio);
    }

    constructor(nightDamage: number, readonly ranged: boolean, private readonly road: BattleRoad,
        private readonly walkSpeed: number, normalPace: number) {
        this.damage = ranged ? handaBraDamage(nightDamage) : nightDamage;
        this.rules = { range: ranged ? C.day.range : C.night.rushRange, radius: 0, splashTargets: 0 };
        if (!ranged) this.fieldArrivalAt = road.pointAt(road.length - C.night.transformDepth);
        this.copyLifetime = ticks(C.copy.seconds * normalPace);
        this.copyDamage = Math.floor(nightDamage * C.copy.damageRatio);
    }

    get fieldRanged() { return this.ranged; }
    get fieldCanCopy() { return !this.ranged && this.copies.length < C.copy.limit; }
    get position() { return this.main.position; }
    get fieldSpeed() { return this.walkSpeed * (this.ranged ? 1 : C.night.movementScale) * this.fieldMoveScale; }
    get fieldReadyAt() { return this.main.ready; }
    set fieldReadyAt(tick: number) { this.main.ready = tick; }
    get fieldReleaseDelay() { return this.ranged ? ticks(C.day.windup) : 0; }
    fieldImpactDelay() { return this.ranged ? (ticks(C.day.windup) + ticks(C.day.flight)) * RULE.step : C.night.windup; }
    transforming(tick: number) { return this.transformAt !== null && tick < this.transformAt + ticks(C.night.transform); }
    fieldBusy(tick: number) { return this.transforming(tick) || this.attackAge(this.main, tick) >= 0; }
    attackAge(pawn: Pawn, tick: number) {
        if (!pawn.attack) return -1;
        const age = tick - pawn.attack.start;
        return age < ticks(this.ranged ? C.day.pose : C.night.pose) ? age : -1;
    }

    fieldContact(tick: number): FieldContact | undefined {
        if (this.flight) return { seq: this.flight.seq, tick: this.flight.contact, point: this.flight.point,
            range: C.day.contactRadius * this.flight.boost.range, damage: this.flight.damage };
        const attack = this.main.attack;
        if (!attack) return;
        const release = attack.start + ticks(this.ranged ? C.day.windup : C.night.windup);
        if (tick > release) return;
        if (this.ranged) return { seq: attack.seq, tick: release + ticks(C.day.flight), origin: this.position,
            release, point: attack.point, range: C.day.contactRadius * attack.boost.range, damage: attack.damage, boost: attack.boost };
        const dashLeft = Math.min((C.night.rushRange - C.night.reach) * attack.boost.range,
            this.rushSpeed(attack) * (release - tick + 1) * RULE.step);
        return { seq: attack.seq, tick: release, origin: this.position, range: C.night.reach * attack.boost.range + dashLeft,
            damage: attack.damage, boost: attack.boost };
    }

    advance(tick: number, targets: readonly HeroTarget[], order: FieldOrder | undefined, team?: HeroFieldDirector) {
        this.main.walking = false;
        const live = targets.filter(t => t.enemy.hp > 0 && !zhaoAirborne(t.enemy, tick));
        const hits: HandaHit[] = [];
        if (this.flight && tick >= this.flight.contact) {
            const flight = this.flight;
            this.flight = null;
            const target = live.find(t => t.enemy.seq === flight.seq && distance(t.at, flight.point) <= C.day.contactRadius * flight.boost.range);
            if (target) hits.push(this.hit(target, flight.damage, tick));
        }
        for (let index = this.copies.length - 1; index >= 0; index--) {
            if (tick >= this.copies[index].expires) this.copies.splice(index, 1);
        }
        if (order && this.fieldArrivalAt && this.transformAt === null && distance(this.position, this.fieldArrivalAt) <= .01)
            this.transformAt = tick;
        if (this.attackAge(this.main, tick) < 0) this.main.attack = null;
        if (order?.charmed || order?.returningFromTeleport) this.main.attack = null;
        if (!this.transforming(tick) && !order?.charmed) {
            const attack = this.main.attack;
            if (attack && this.ranged && tick === attack.start + ticks(C.day.windup)) {
                if (live.some(t => t.enemy.seq === attack.seq && distance(t.at, this.position) <= C.day.range * attack.boost.range))
                    this.flight = { ...attack, direction: this.main.direction, from: { ...this.position },
                    release: tick, contact: tick + ticks(C.day.flight) };
            } else if (attack && !this.ranged) {
                const event = this.melee(this.main, live, tick);
                if (event) hits.push(event);
            } else if (!attack && order) {
                if (distance(this.position, order.at) > .01) this.walk(this.main, order.at);
                else if (!order.travel && order.target && (this.ranged || this.transformAt !== null))
                    this.start(this.main, order.target, order.aim ?? order.target.at, tick);
            }
        }
        if (team) {
            this.copyClaims.clear();
            for (const { attack } of this.copies) {
                if (attack && attack.start + ticks(C.night.windup) > tick)
                    this.copyClaims.set(attack.seq, (this.copyClaims.get(attack.seq) ?? 0) + attack.damage);
            }
        }
        for (const copy of this.copies) {
            if (tick <= copy.born) continue;
            if (this.attackAge(copy, tick) >= 0) {
                const event = this.melee(copy, live, tick, copy.id);
                if (event) hits.push(event);
                continue;
            }
            copy.attack = null;
            const target = team ? team.copyTarget(copy, tick, this.fieldSpeed, this.copyDamage, this.copyClaims) :
                live.filter(item => item.enemy.hp > 0).reduce<HeroTarget | undefined>((best, candidate) => {
                if (!best) return candidate;
                const delta = distance(copy.position, candidate.at) - distance(copy.position, best.at);
                return delta < 0 || delta === 0 && candidate.enemy.seq < best.enemy.seq ? candidate : best;
            }, undefined);
            if (!target) continue;
            if (distance(copy.position, target.at) > C.night.rushRange) this.walk(copy, target.at);
            else {
                const attack = this.start(copy, target, target.at, tick, true);
                if (team && attack) this.copyClaims.set(target.enemy.seq,
                    (this.copyClaims.get(target.enemy.seq) ?? 0) + attack.damage);
            }
        }
        return hits;
    }

    private start(pawn: Pawn, target: HeroTarget, point: RoadPoint, tick: number, copy = false) {
        const boost = (copy ? this.copySupply : this.teamBoost)?.at(tick) ?? BASE_HERO_COMBAT;
        if (tick < pawn.ready || target.enemy.hp <= 0 || zhaoAirborne(target.enemy, tick) ||
            distance(pawn.position, target.at) > this.rules.range * boost.range) return;
        const interval = copy ? C.copy.interval : this.ranged ? C.day.interval : C.night.interval;
        pawn.direction = walkDirection(point.x - pawn.position.x, point.y - pawn.position.y, pawn.direction);
        pawn.attack = { start: tick, seq: target.enemy.seq, point: { ...point }, boost,
            damage: Math.floor(boostedHeroDamage(copy ? this.copyDamage : this.damage, boost)) };
        pawn.ready = tick + Math.max(ticks(this.ranged ? C.day.pose : C.night.pose), ticks(interval / boost.attackSpeed));
        return pawn.attack;
    }

    private walk(pawn: Pawn, point: RoadPoint, speed = this.fieldSpeed) {
        const gap = distance(pawn.position, point);
        if (!gap) return;
        const part = Math.min(1, speed * RULE.step / gap);
        const y = pawn.position.y + (point.y - pawn.position.y) * part;
        let x = pawn.position.x + (point.x - pawn.position.x) * part;
        if (y <= this.road.endY) {
            const { left, right } = this.road.roadFootprintBounds(y, footprint);
            x = Math.max(left, Math.min(right, x));
        }
        pawn.direction = walkDirection(x - pawn.position.x, y - pawn.position.y, pawn.direction);
        // 仅记本体正常移动，冲刺和粉色小人的位移不参与换脚。
        if (pawn === this.main && !pawn.attack) {
            const moved = Math.hypot(x - pawn.position.x, y - pawn.position.y);
            this.main.walkDistance += moved;
            this.main.walking = moved > 0;
        }
        Object.assign(pawn.position, { x, y });
    }

    private rushSpeed(attack: Attack) {
        return this.fieldSpeed + (C.night.rushRange - C.night.reach) * attack.boost.range / C.night.windup;
    }

    private melee(pawn: Pawn, live: readonly HeroTarget[], tick: number, copyId?: number) {
        const attack = pawn.attack!;
        const age = tick - attack.start, contact = ticks(C.night.windup);
        if (age > contact) return;
        const target = live.find(t => t.enemy.seq === attack.seq && t.enemy.hp > 0);
        if (!target) return;
        const gap = distance(pawn.position, target.at);
        const reach = C.night.reach * attack.boost.range;
        // 冲刺只补到近战触点。受地形夹取或目标闪避后，仍按这一帧的实际距离判定。
        if (gap > reach) {
            const needed = (gap - reach) / gap;
            const step = (gap - reach) / Math.max(1, contact - age + 1);
            this.walk(pawn, { x: pawn.position.x + (target.at.x - pawn.position.x) * needed,
                y: pawn.position.y + (target.at.y - pawn.position.y) * needed }, Math.min(this.rushSpeed(attack), step / RULE.step));
        }
        if (age !== contact || distance(pawn.position, target.at) > reach + .01) return;
        pawn.direction = walkDirection(target.at.x - pawn.position.x, target.at.y - pawn.position.y, pawn.direction);
        return this.hit(target, attack.damage, tick, copyId);
    }

    private hit(target: HeroTarget, damage: number, tick: number, copyId?: number): HandaHit {
        target.enemy.hp -= damage;
        if (!this.basicOnly && !this.ranged && copyId === undefined && target.enemy.hp <= 0 && this.copies.length < C.copy.limit) {
            this.copies.push({ id: this.nextCopy++, born: tick, expires: tick + this.copyLifetime,
                position: { ...target.at }, direction: this.main.direction, ready: tick, attack: null });
        }
        return { type: "handaHit", at: { ...target.at }, tick, hurt: [{ ...target.enemy }],
            ...(copyId === undefined ? {} : { copyId }) };
    }
}
