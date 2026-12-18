import { HERO } from "../config/HeroConfig";
import { MENGZHAOYI, MENGZHAOYI_TOTEM as T, type MengzhaoyiTotemKind, type MengzhaoyiTotemRule } from "../config/MengzhaoyiHeroConfig";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";
import type { Enemy } from "./BattleSimulation";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import { findTotemSite, type TotemOccupant } from "./BattleTotemPlacement";
import { zhaoAirborne } from "./DeliverySortie";
import { appearanceSeed } from "./EnemySeed";
import { ENEMIES, RULE } from "./GameConfig";
import { BASE_HERO_COMBAT, boostedHeroDamage, type HeroAttackBoostSource } from "./HeroDance";
import type { FieldActor, FieldContact, FieldOrder } from "./HeroScheduler";
import type { HeroTarget } from "./HeroSortie";
import { SeededRandom } from "./SeededRandom";

type EggAim = { seq: number; aim: RoadPoint; damage: number };
type Throw = EggAim & { start: number; release: number; finish: number };
export type EggFlight = EggAim & { origin: RoadPoint; direction: WalkDirection; thrown: number; contact: number };
export type Totem = { kind: MengzhaoyiTotemKind; at: RoadPoint; start: number; end: number };
export type TotemWave = { from: RoadPoint; aim: RoadPoint; start: number; contact: number; targets: number[] };
export type MengzhaoyiHit = { type: "mengzhaoyiHit"; at: RoadPoint; hurt: Enemy[]; tick: number; source: "egg" | "wave" };

const ticks = (seconds: number) => Math.round(seconds / RULE.step);
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const live = (target: HeroTarget, tick: number) => target.enemy.hp > 0 && !zhaoAirborne(target.enemy, tick);
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };

export class MengzhaoyiSortie implements FieldActor {
    // 无尽空投仅在本波生效，普通闯关保持原值。
    totemBonus = 0;
    readonly position = { ...HERO.restPoint };
    fieldMoveScale = 1;
    walkDistance = 0;
    fieldReadyAt = 0;
    basicOnly = false;
    teamBoost?: HeroAttackBoostSource;
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" = "idle";
    motionTicks = 0;
    egg: EggFlight | null = null;
    wave: TotemWave | null = null;
    totem: Totem | null = null;
    readonly fieldReleaseDelay: number;
    readonly poseTicks: number;
    private attack: Throw | null = null;
    private pendingTotem: MengzhaoyiTotemKind | null = null;
    private nextPulse = 0;
    private readonly random: SeededRandom;

    constructor(readonly damage: number, private readonly road: BattleRoad, seed: number, day: number,
        private readonly pace: number, private readonly baseFieldSpeed: number, private readonly totemRule: MengzhaoyiTotemRule = T.rule) {
        this.fieldReleaseDelay = this.realTicks(MENGZHAOYI.shot.windup);
        this.poseTicks = this.realTicks(MENGZHAOYI.shot.pose);
        this.random = new SeededRandom(appearanceSeed(T.randomDomain, seed, day));
    }

    get fieldSpeed() { return this.baseFieldSpeed * this.fieldMoveScale; }
    get searchesTotemSite() { return this.totemRule !== T.rule; }
    get awaitingTotemSite() { return this.pendingTotem !== null; }
    get reservesSummonSite() { return this.totemRule === T.placementRule; }
    fieldBusy(tick: number) { return this.attack !== null && tick < this.attack.finish; }
    fieldImpactDelay() { return (this.fieldReleaseDelay + ticks(MENGZHAOYI.shot.flight)) * RULE.step; }
    fieldContact(tick: number): FieldContact | undefined {
        const attack = this.egg ?? this.attack;
        if (!attack) return;
        const contact = "contact" in attack ? attack.contact : attack.release + ticks(MENGZHAOYI.shot.flight);
        if (tick <= contact) return { seq: attack.seq, tick: contact, point: attack.aim, range: MENGZHAOYI.shot.contactRadius, damage: attack.damage };
    }

    get fieldTotemWave() {
        return this.wave && this.totem && this.wave.contact < this.totem.end ? this.wave : undefined;
    }

    inTotem(kind: MengzhaoyiTotemKind, at: RoadPoint, tick: number) {
        const totem = this.totem;
        return !!totem && totem.kind === kind && tick >= totem.start && tick < totem.end && distance(totem.at, at) <= T.radius;
    }

    slowAt(enemy: Enemy, at: RoadPoint, tick: number) {
        return this.inTotem("slow", at, tick) ? (ENEMIES[enemy.kind].boss ? T.slow.boss : T.slow.ordinary) : 0;
    }

    placePendingTotem(tick: number, occupants: readonly TotemOccupant[]) {
        if (this.pendingTotem) {
            const at = findTotemSite(this.road, this.position, this.direction === "LEFT" ? 1 : -1,
                [{ at: this.position, large: false }, ...occupants], this.reservesSummonSite);
            if (at) {
                this.placeTotem(this.pendingTotem, at, tick);
                this.pendingTotem = null;
            }
        }
    }

    advanceTotem(tick: number, targets: readonly HeroTarget[]): MengzhaoyiHit | null {
        const totem = this.totem;
        if (!totem || tick < totem.start) return null;
        if (tick >= totem.end) {
            this.totem = this.wave = null;
            return null;
        }
        if (totem.kind !== "wave") return null;
        if (this.wave && tick >= this.wave.contact) {
            const wave = this.wave;
            this.wave = null;
            const hurt = targets.filter(target => wave.targets.includes(target.enemy.seq) && live(target, tick)
                && distance(totem.at, target.at) <= T.wave.range).map(({ enemy }) => {
                enemy.hp -= Math.floor(this.damage * T.wave.damage);
                return { ...enemy };
            });
            if (hurt.length) return { type: "mengzhaoyiHit", at: wave.aim, hurt, tick, source: "wave" };
        }
        if (tick >= this.nextPulse) {
            this.nextPulse = tick + this.realTicks(T.wave.interval);
            const inRange = targets.filter(target => live(target, tick) && distance(totem.at, target.at) <= T.wave.range)
                .sort((a, b) => distance(totem.at, a.at) - distance(totem.at, b.at) || a.enemy.seq - b.enemy.seq);
            const first = inRange[0];
            if (!first) return null;
            const heading = Math.atan2(first.at.y - totem.at.y, first.at.x - totem.at.x);
            const selected = inRange.filter(({ at }) => {
                const dx = at.x - totem.at.x, dy = at.y - totem.at.y;
                return dx * Math.cos(heading) + dy * Math.sin(heading) >= 0 &&
                    Math.abs(dx * Math.sin(heading) - dy * Math.cos(heading)) <= MENGZHAOYI.shot.contactRadius;
            }).slice(0, T.wave.targets);
            this.wave = { from: totem.at, aim: { ...selected[selected.length - 1].at }, start: tick,
                contact: tick + ticks(MENGZHAOYI.shot.flight), targets: selected.map(({ enemy }) => enemy.seq) };
        }
        return null;
    }

    advance(tick: number, targets: readonly HeroTarget[], order?: FieldOrder): MengzhaoyiHit | null {
        let result: MengzhaoyiHit | null = null;
        if (this.egg && tick >= this.egg.contact) {
            const egg = this.egg;
            this.egg = null;
            const target = targets.find(t => t.enemy.seq === egg.seq && live(t, tick) &&
                distance(t.at, egg.aim) <= MENGZHAOYI.shot.contactRadius);
            if (target) {
                target.enemy.hp -= egg.damage;
                result = { type: "mengzhaoyiHit", at: target.at, hurt: [{ ...target.enemy }], tick, source: "egg" };
                if (!this.basicOnly && !order?.charmed && !order?.returningFromTeleport && !this.totem && !this.pendingTotem &&
                    this.random.range(100) < T.chance + this.totemBonus) this.plant(tick);
            }
        }
        if (!order?.charmed && this.attack && tick < this.attack.finish) {
            this.motionTicks = tick - this.attack.start;
            if (tick === this.attack.release)
                this.egg = { origin: { ...this.position }, aim: this.attack.aim, direction: this.direction, seq: this.attack.seq,
                    thrown: tick, contact: tick + ticks(MENGZHAOYI.shot.flight), damage: this.attack.damage };
            return result;
        }
        this.attack = null;
        this.motion = "idle";
        this.motionTicks = 0;
        if (!order || order.charmed) return result;
        const gap = distance(this.position, order.at);
        if (gap > .01) {
            const fraction = Math.min(1, this.fieldSpeed * RULE.step / gap);
            const y = this.position.y + (order.at.y - this.position.y) * fraction;
            let x = this.position.x + (order.at.x - this.position.x) * fraction;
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
        const boost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
        if (tick >= this.fieldReadyAt && !this.egg && target && live(target, tick) &&
            distance(this.position, target.at) <= MENGZHAOYI.shot.range * boost.range) {
            const aim = { ...(order.aim ?? target.at) };
            this.direction = walkDirection(aim.x - this.position.x, aim.y - this.position.y, this.direction);
            this.motion = "attack";
            this.attack = { start: tick, release: tick + this.fieldReleaseDelay, finish: tick + this.poseTicks,
                seq: target.enemy.seq, aim, damage: Math.floor(boostedHeroDamage(this.damage, boost)) };
            this.fieldReadyAt = tick + Math.max(this.poseTicks, ticks(MENGZHAOYI.shot.interval / boost.attackSpeed));
        }
        return result;
    }

    private plant(tick: number) {
        const kind = T.kinds[this.random.range(T.kinds.length)];
        if (this.searchesTotemSite) {
            // 保留这次命中的抽选，下一步能落地后才开始计算有效时间。
            this.pendingTotem = kind;
            return;
        }
        // V1 已开夜保留原脚边位置，确保历史结算和行动能重演。
        const x = this.position.x + (this.direction === "LEFT" ? 1 : -1) * footprint.halfWidth;
        this.placeTotem(kind, { x, y: this.position.y }, tick + 1);
    }

    private placeTotem(kind: MengzhaoyiTotemKind, at: RoadPoint, start: number) {
        this.totem = { at, kind, start, end: start + this.realTicks(T.seconds) };
        this.nextPulse = start + this.realTicks(T.wave.firstPulse);
    }

    private realTicks(seconds: number) { return ticks(seconds * this.pace); }
}
