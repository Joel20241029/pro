import { XUCHAO as C, XUCHAO_DEVOUR, type XuchaoNight } from "../config/XuchaoHeroConfig";
import { HERO } from "../config/HeroConfig";
import { ENEMIES, RULE } from "./GameConfig";
import type { Enemy } from "./BattleSimulation";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import type { FieldContact, FieldOrder } from "./HeroScheduler";
import type { HeroTarget } from "./HeroSortie";
import { appearanceSeed } from "./EnemySeed";
import { SeededRandom } from "./SeededRandom";
import { zhaoAirborne } from "./DeliverySortie";
import { walkDirection, type WalkDirection } from "../view/VillagerAppearance";

type Body = { position: RoadPoint; direction: WalkDirection; motion: "idle" | "walk" | "attack"; motionSeconds: number };
type Windup = { start: number; hit: number; finish: number; seq: number; aim: RoadPoint };
export type RoundWave = { origin: RoadPoint; aim: RoadPoint; seq: number; start: number; contact: number };
export type XuchaoHit = { type: "xuchaoHit"; source: "wave" | "summon"; swallowed: boolean; at: RoadPoint;
    hurt: Enemy[]; tick: number; direction: WalkDirection };

const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const ticks = (seconds: number) => Math.round(seconds / RULE.step);
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const live = (target: HeroTarget, tick: number) => target.enemy.hp > 0 && !zhaoAirborne(target.enemy, tick);
const bodyAt = (position: RoadPoint): Body => ({ position, direction: "UP", motion: "idle", motionSeconds: 0 });

/** 一位调度成员和一名独立近战同伴。步时钟、命中和专用随机流都在战斗模型内。 */
export class XuchaoSortie {
    readonly owner = bodyAt({ ...HERO.restPoint });
    readonly summon = bodyAt({ x: HERO.restPoint.x + C.summon.offset, y: HERO.restPoint.y });
    projectile: RoundWave | null = null;
    fieldReadyAt = 0;
    buffUntil = 0;
    private attack: Windup | null = null;
    private summonAttack: Windup | null = null;
    private summonReadyAt = 0;
    private devourReadyAt = 0;
    private readonly buffRandom: SeededRandom;
    private readonly devourRandom: SeededRandom;

    constructor(readonly damage: number, private readonly rules: XuchaoNight, private readonly road: BattleRoad, seed: number, day: number,
        private readonly movement = 1) {
        this.buffRandom = new SeededRandom(appearanceSeed(C.buff.randomDomain, seed, day));
        this.devourRandom = new SeededRandom(appearanceSeed(C.summon.randomDomain, seed, day));
    }

    get position() { return this.owner.position; }
    get fieldSpeed() { return C.walkSpeed * this.movement; }

    spawnProgress(tick: number) { return Math.min(1, tick / ticks(C.summon.spawnSeconds)); }
    fieldBusy(tick: number) { return this.attack !== null && tick < this.attack.finish; }
    fieldContact(tick: number): FieldContact | undefined {
        const wave = this.projectile;
        if (wave && wave.contact >= tick) return { seq: wave.seq, tick: wave.contact, point: wave.aim };
    }

    advance(tick: number, targets: readonly HeroTarget[], order: FieldOrder): XuchaoHit[] {
        if (this.spawnProgress(tick) < 1) return [];
        const hits: XuchaoHit[] = [];
        const wave = this.projectile;
        if (wave && tick >= wave.contact) {
            this.projectile = null;
            const hit = targets.find(t => t.enemy.seq === wave.seq && live(t, tick) && distance(t.at, wave.aim) <= C.wave.contactRadius);
            if (hit) {
                hit.enemy.hp -= this.damage;
                hits.push(this.feedback("wave", hit, tick));
            }
        }

        const action = this.attack;
        if (action && tick < action.finish) {
            this.owner.motionSeconds = (tick - action.start) * RULE.step;
            if (tick === action.hit) {
                this.projectile = { origin: { ...this.position }, aim: action.aim, seq: action.seq,
                    start: tick, contact: tick + ticks(C.wave.flight) };
                if (this.buffRandom.range(100) < C.buff.chance) this.buffUntil = tick + ticks(C.buff.seconds);
            }
        } else {
            this.attack = null;
            this.move(this.owner, order.at, this.fieldSpeed);
            const target = order.target;
            if (target && live(target, tick) && tick >= this.fieldReadyAt && distance(this.position, target.at) <= C.wave.range) {
                this.attack = this.start(this.owner, target, tick, C.wave.windup, C.wave.pose, order.aim ?? target.at);
                this.fieldReadyAt = tick + ticks(C.wave.interval);
            }
        }

        const summonHit = this.advanceSummon(tick, targets, order);
        if (summonHit) hits.push(summonHit);
        return hits;
    }

    private advanceSummon(tick: number, targets: readonly HeroTarget[], order: FieldOrder) {
        const attack = this.summonAttack;
        if (attack && tick < attack.finish) {
            this.summon.motionSeconds = (tick - attack.start) / (attack.finish - attack.start) * C.summon.pose;
            if (tick !== attack.hit) return null;
            const target = targets.find(t => t.enemy.seq === attack.seq && live(t, tick) &&
                distance(this.summon.position, t.at) <= C.summon.reach);
            if (!target) return null;
            const { enemy } = target;
            // 已死目标不会二次计数。Boss 只结算普通拳击。
            const devour = XUCHAO_DEVOUR[this.rules.rules];
            const swallowed = !ENEMIES[enemy.kind].boss && tick >= this.devourReadyAt &&
                this.devourRandom.range(100) < devour.chance;
            if (swallowed) {
                enemy.hp = 0;
                this.devourReadyAt = tick + ticks(devour.cooldown);
            } else enemy.hp -= Math.floor(this.rules.summonDamage * (tick < this.buffUntil ? C.buff.damage : 1));
            return this.feedback("summon", target, tick, swallowed);
        }

        this.summonAttack = null;
        const follow = { x: this.position.x + C.summon.offset, y: this.position.y };
        let nearest: HeroTarget | undefined;
        let reach = Infinity;
        if (!order.travel && !order.retreat && this.position.y <= this.road.endY) for (const target of targets) {
            if (!live(target, tick) || distance(this.position, target.at) > C.summon.leash) continue;
            const gap = distance(this.summon.position, target.at);
            if (gap < reach || gap === reach && target.enemy.seq < nearest!.enemy.seq) { nearest = target; reach = gap; }
        }
        if (!nearest || reach > C.summon.reach) {
            this.move(this.summon, nearest?.at ?? follow, C.summon.walkSpeed * this.movement);
            return null;
        }

        this.summon.motion = "idle";
        if (tick >= this.summonReadyAt) {
            const speed = tick < this.buffUntil ? C.buff.speed : 1;
            this.summonAttack = this.start(this.summon, nearest, tick, C.summon.windup / speed, C.summon.pose / speed, nearest.at);
            this.summonReadyAt = tick + ticks(C.summon.interval / speed);
        }
        return null;
    }

    private start(body: Body, enemy: HeroTarget, tick: number, windup: number, pose: number, aim: RoadPoint): Windup {
        body.direction = walkDirection(aim.x - body.position.x, aim.y - body.position.y, body.direction);
        body.motion = "attack";
        body.motionSeconds = 0;
        return { start: tick, hit: tick + ticks(windup), finish: tick + ticks(pose), seq: enemy.enemy.seq, aim: { ...aim } };
    }

    private move(body: Body, goal: RoadPoint, speed: number) {
        const { position: p } = body;
        const dx = goal.x - p.x, dy = goal.y - p.y, gap = Math.hypot(dx, dy);
        body.motion = "idle";
        if (gap < .01) return;
        const fraction = Math.min(1, speed * RULE.step / gap);
        const y = p.y + dy * fraction;
        let x = p.x + dx * fraction;
        if (y <= this.road.endY) {
            const { left, right } = this.road.roadFootprintBounds(y, footprint);
            x = Math.max(left, Math.min(right, x));
        }
        if (Math.hypot(x - p.x, y - p.y) < .01) return;
        body.direction = walkDirection(x - p.x, y - p.y, body.direction);
        p.x = x;
        p.y = y;
        body.motion = "walk";
    }

    private feedback(source: XuchaoHit["source"], target: HeroTarget, tick: number, swallowed = false): XuchaoHit {
        const body = source === "wave" ? this.owner : this.summon;
        return { type: "xuchaoHit", source, swallowed, at: { ...target.at }, hurt: [{ ...target.enemy }], tick, direction: body.direction };
    }
}
