import { HERO } from "../config/HeroConfig";
import { RULE } from "../config/RuleConfig";
import { SIBEIER as C } from "../config/SibeierHeroConfig";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import { appearanceSeed } from "./EnemySeed";
import type { HeroChoice } from "./GameState";
import { BASE_HERO_COMBAT } from "./HeroDance";
import type { HeroFieldDirector } from "./HeroFieldDirector";
import type { FieldActor, FieldOrder } from "./HeroScheduler";
import type { HeroTarget, HeroSortie } from "./HeroSortie";
import type { CaodazhuangSortie } from "./CaodazhuangSortie";
import type { DeliverySortie } from "./DeliverySortie";
import type { ErbaiSortie } from "./ErbaiSortie";
import type { ErnanSortie } from "./ErnanSortie";
import type { HandaSortie } from "./HandaSortie";
import type { LonglongSortie } from "./LonglongSortie";
import type { ErjieSortie } from "./ErjieSortie";
import type { MaguochengSortie } from "./MaguochengSortie";
import type { MengzhaoyiSortie } from "./MengzhaoyiSortie";
import type { MingboSortie } from "./MingboSortie";
import { SeededRandom } from "./SeededRandom";
import type { XuchaoSortie } from "./XuchaoSortie";
import type { ZhaiyiSortie } from "./ZhaiyiSortie";
import type { ZhouboSortie } from "./ZhouboSortie";

type Ally = Exclude<HeroChoice, typeof C.actorId>;
type Action = "prayer" | "copy";
type Cast = { action: Action; target: Ally; start: number; release: number; end: number };
type Companion = FieldActor & (HeroSortie | DeliverySortie | ErnanSortie | ErbaiSortie | ZhaiyiSortie | XuchaoSortie |
    LonglongSortie | ZhouboSortie | MingboSortie | HandaSortie | MengzhaoyiSortie | CaodazhuangSortie | MaguochengSortie | ErjieSortie);
export type SibeierCopy = { id: Ally; actor: Companion; born: number; until: number };
export type SibeierHit = { type: "sibeierHit"; tick: number; at: RoadPoint; hurt: Enemy[] };
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };

export class SibeierSortie implements FieldActor {
    readonly position = { ...HERO.restPoint } as RoadPoint;
    readonly fieldReadyAt = Infinity;
    readonly damage = 0;
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | Action = "idle";
    fieldMoveScale = 1;
    walkDistance = 0;
    enteredAt?: number;
    cast?: Cast;
    blessing?: { id: Ally; actor: FieldActor; from: number; until: number };
    copy?: SibeierCopy;
    private readonly allies = new Map<Ally, FieldActor>();
    private readonly ready = { prayer: 0, copy: 0 };
    private readonly random: Record<Action, SeededRandom>;
    private stopUntil = 0;
    private routeIndex = 0;

    constructor(private readonly road: BattleRoad, seed: number, day: number, private readonly pace: number,
        private readonly speed: number, private readonly createCopy: (id: Ally) => Companion, private readonly durationBonus?: Record<string, number>) {
        this.random = { prayer: new SeededRandom(appearanceSeed(C.prayerSeed, seed, day)),
            copy: new SeededRandom(appearanceSeed(C.copySeed, seed, day)) };
    }

    private ticks(seconds: number) { return Math.round(seconds * this.pace / RULE.step); }
    get fieldSpeed() { return this.speed * this.fieldMoveScale; }
    fieldBusy(tick: number) { return !!this.cast && tick < this.cast.end; }
    fieldContact(): undefined { return undefined; }

    /** 已有舞蹈、图腾、空投先计算。祈祷只套在队员本人的出手快照上，独立召唤物保留之前的加成。 */
    registerAlly(id: Ally, actor: FieldActor) {
        this.allies.set(id, actor);
        const previous = actor.teamBoost ?? actor.dance;
        actor.teamBoost = { at: tick => {
            const base = previous?.at(tick) ?? BASE_HERO_COMBAT;
            const p = this.blessing;
            if (!p || p.id !== id || tick < p.from || tick >= p.until) return base;
            return { ...base, beforePrayer: base, damage: base.damage * C.prayer.damage,
                attackSpeed: base.attackSpeed * C.prayer.attackSpeed };
        } };
    }

    dismissHero(id: HeroChoice) {
        if (id === C.actorId || this.cast?.target === id) this.cast = undefined;
        if (id === C.actorId || this.copy?.id === id) this.copy = undefined;
        if (id === C.actorId || this.blessing?.id === id) this.blessing = undefined;
    }

    fieldPatrolAt(tick: number): RoadPoint {
        if (tick < this.stopUntil) return this.position;
        const route = C.patrol, i = this.routeIndex;
        const y = this.road.pointAt(this.road.length - route.depths[i]).y;
        const { left, right } = this.road.roadFootprintBounds(y, footprint);
        const x = (left + right) / 2 + route.offsets[i] * (right - left);
        if (Math.hypot(x - this.position.x, y - this.position.y) <= .01) {
            this.stopUntil = tick + this.ticks(route.pause);
            this.routeIndex = (i + 1) % route.depths.length;
            return this.position;
        }
        return { x, y };
    }

    /** 在本步移动、索敌前判定释放。控制与传送先结算，尚未生效才取消，不消耗本轮冷却。 */
    release(tick: number, director: HeroFieldDirector, held: (id: HeroChoice) => boolean) {
        if (this.blessing && tick >= this.blessing.until) this.blessing = undefined;
        const cast = this.cast;
        if (!cast) return;
        if (tick >= cast.end || !director.entered(C.actorId) || held(C.actorId)) {
            this.cast = undefined;
            return;
        }
        if (tick !== cast.release) return;
        const { action, target } = cast;
        const actor = this.allies.get(target)!;
        if (!director.entered(target) || held(target) || action === "copy" && actor.canCopyBasic && !actor.canCopyBasic(tick)) {
            this.cast = undefined;
            return;
        }
        this.ready[action] = cast.start + this.ticks(C[action].interval);
        const until = tick + this.ticks(C[action].duration * (1 + (this.durationBonus?.[action] || 0) / 100));
        if (action === "prayer") {
            this.blessing = { id: target, actor, from: tick, until };
        } else {
            const twin = this.createCopy(target);
            twin.basicOnly = true;
            const { x, y } = actor.position;
            const { left, right } = this.road.roadFootprintBounds(y, footprint);
            const gap = right - x > x - left ? C.patrol.copyGap : -C.patrol.copyGap;
            Object.assign(twin.position, { x: Math.min(right, Math.max(left, x + gap)), y });
            this.copy = { id: target, actor: twin, born: tick, until };
        }
    }

    advance(tick: number, order: FieldOrder | undefined, director: HeroFieldDirector, held: (id: HeroChoice) => boolean) {
        this.motion = "idle";
        if (!order || order.charmed) return;
        if (this.cast) {
            this.motion = this.cast.action;
            return;
        }
        if (!order.travel) {
            if (this.enteredAt === undefined) {
                this.enteredAt = tick;
                this.ready.prayer = tick + this.ticks(C.prayer.first);
                this.ready.copy = tick + this.ticks(C.copy.first);
            }
            // 复制在同一拍优先。暂时没有能普攻的队友时，仍可为在场队友祈祷。
            for (const action of ["copy", "prayer"] as const) {
                if (tick < this.ready[action]) continue;
                const eligible = [...this.allies].filter(([id, actor]) => director.entered(id) && !held(id) &&
                    (action === "prayer" || !actor.canCopyBasic || actor.canCopyBasic(tick)));
                if (eligible.length) {
                    const [target, actor] = eligible[this.random[action].range(eligible.length)];
                    const spec = C[action];
                    this.cast = { action, target, start: tick, release: tick + this.ticks(spec.release), end: tick + this.ticks(spec.pose) };
                    this.direction = walkDirection(actor.position.x - this.position.x, actor.position.y - this.position.y, this.direction);
                    this.motion = action;
                    return;
                }
            }
        }
        const dx = order.at.x - this.position.x, dy = order.at.y - this.position.y;
        const gap = Math.hypot(dx, dy);
        if (gap <= .01) return;
        const step = Math.min(1, this.fieldSpeed * RULE.step / gap);
        const y = this.position.y + dy * step;
        let x = this.position.x + dx * step;
        if (y <= this.road.endY) {
            const { left, right } = this.road.roadFootprintBounds(y, footprint);
            x = Math.max(left, Math.min(right, x));
        }
        if (x === this.position.x && y === this.position.y) return;
        this.direction = walkDirection(x - this.position.x, y - this.position.y, this.direction);
        this.walkDistance += Math.hypot(x - this.position.x, y - this.position.y);
        Object.assign(this.position, { x, y });
        this.motion = "walk";
    }

    advanceCopy(tick: number, targets: readonly HeroTarget[], director: HeroFieldDirector): SibeierHit[] {
        const copy = this.copy;
        if (!copy) return [];
        const { actor, id } = copy;
        // 时限到只取消未出手攻击。各职业仍按原轨迹结算在途弹体，不把命中演出挂到本尊。
        const expired = tick >= copy.until;
        const order: FieldOrder = expired ? { at: actor.position, charmed: true } :
            director.copyOrder(id, actor, targets, tick);
        const result = actor.advance(tick, targets, order);
        const hits: SibeierHit[] = [];
        for (const event of Array.isArray(result) ? result : result ? [result] : []) {
            if ("hurt" in event && event.hurt.length) hits.push({ type: "sibeierHit", at: event.at, hurt: event.hurt, tick });
        }
        if (expired && !actor.fieldContact(tick)) this.copy = undefined;
        return hits;
    }
}
