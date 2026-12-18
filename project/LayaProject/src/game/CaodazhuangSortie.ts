import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { HERO } from "../config/HeroConfig";
import { RULE } from "../config/RuleConfig";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import { zhaoAirborne } from "./DeliverySortie";
import { appearanceSeed } from "./EnemySeed";
import { BASE_HERO_COMBAT, boostedHeroDamage, type HeroAttackBoostSource } from "./HeroDance";
import type { FieldActor, FieldContact, FieldOrder } from "./HeroScheduler";
import type { HeroTarget } from "./HeroSortie";
import { SeededRandom } from "./SeededRandom";

const { shot, burst } = CAODAZHUANG;
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const live = (t: HeroTarget, tick: number) => t.enemy.hp > 0 && !t.enemy.maguochengHeld && !zhaoAirborne(t.enemy, tick);
type Attack = { start: number; seq: number; damage: number };
export type CaodazhuangShot = {
    kind: "normal" | "burst" | "split"; branch?: number; seq: number; damage: number;
    origin: RoadPoint; aim: RoadPoint; direction: WalkDirection; thrown: number; contact: number;
};
export type CaodazhuangHit = {
    type: "caodazhuangHit"; kind: CaodazhuangShot["kind"]; at: RoadPoint; hurt: Enemy[]; tick: number;
};

export class CaodazhuangSortie implements FieldActor {
    // 无尽空投仅在本波生效，普通闯关保持原值。
    burstBonus = 0;
    readonly position: RoadPoint = { ...HERO.restPoint };
    readonly projectiles: CaodazhuangShot[] = [];
    readonly fieldReach: { windup: number; hit: number };
    readonly fieldReleaseDelay: number;
    fieldMoveScale = 1;
    walkDistance = 0;
    fieldReadyAt = 0;
    teamBoost?: HeroAttackBoostSource;
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" = "idle";
    motionSeconds = 0;
    attackFrame = 0;
    burstStartedAt = -Infinity;
    burstEndsAt = -Infinity;
    depletedAt = -Infinity;
    lastSpendAt = -Infinity;
    coinsSpent = 0;
    private readonly random: SeededRandom;
    private attack: Attack | null = null;
    private burstTarget?: number;
    private burstShots = 0;

    constructor(readonly damage: number, private readonly road: BattleRoad, seed: number, day: number,
        private readonly baseSpeed: number, private readonly pace: number, private readonly openingCoins: number,
        rule: typeof CAODAZHUANG.rule | typeof CAODAZHUANG.legacy.rule = CAODAZHUANG.rule) {
        const range = rule === CAODAZHUANG.rule ? shot.range : CAODAZHUANG.legacy.range;
        this.fieldReach = { windup: range, hit: range };
        this.random = new SeededRandom(appearanceSeed(burst.randomDomain, seed, day));
        this.fieldReleaseDelay = this.ticks(shot.windup);
    }

    private ticks(seconds: number) { return Math.round(seconds * this.pace / RULE.step); }
    get fieldSpeed() { return this.baseSpeed * this.fieldMoveScale; }
    get fieldSkillReadyAt() {
        return this.coinsSpent < this.openingCoins ? this.burstEndsAt + this.ticks(burst.cooldown) : Infinity;
    }
    burstSecondsLeft(tick: number) { return Math.max(0, this.burstEndsAt - Math.max(this.burstStartedAt, tick)) * RULE.step / this.pace; }
    fieldImpactDelay() { return (this.fieldReleaseDelay + this.ticks(shot.flight)) * RULE.step; }
    fieldBusy(tick: number) {
        return tick < this.burstEndsAt || !!this.attack && tick < this.attack.start + this.ticks(shot.pose);
    }
    fieldContact(tick: number): FieldContact | undefined { return this.fieldTeamContacts(tick)[0]; }
    fieldTeamContacts(tick: number): FieldContact[] {
        // 飞行时间长于连发间隔，同时保留多颗在途腰子；未出手的连发不预占伤害。
        const hits: FieldContact[] = this.projectiles.filter(p => p.contact >= tick)
            .map(p => ({ seq: p.seq, tick: p.contact, damage: p.damage }));
        const attack = this.attack;
        if (attack && tick <= attack.start + this.fieldReleaseDelay) {
            const release = attack.start + this.fieldReleaseDelay;
            hits.push({ seq: attack.seq, release, tick: release + this.ticks(shot.flight), damage: attack.damage });
        }
        return hits;
    }

    advance(tick: number, targets: readonly HeroTarget[], order?: FieldOrder): CaodazhuangHit[] {
        const canFire = !!order && !order.charmed && !order.returningFromTeleport && !order.travel;
        const hits = this.resolveShots(tick, targets, canFire);
        this.motion = "idle";
        this.motionSeconds = this.attackFrame = 0;
        if (!canFire) this.attack = null;
        if (!order || order.charmed) return hits;
        if (canFire && tick >= this.burstStartedAt && tick < this.burstEndsAt) {
            this.volley(tick, targets);
            return hits;
        }
        if (this.attack && tick < this.attack.start + this.ticks(shot.pose)) {
            const elapsed = tick - this.attack.start;
            this.motion = "attack";
            this.motionSeconds = elapsed * RULE.step / this.pace;
            this.attackFrame = elapsed < this.ticks(shot.draw) ? 0 : elapsed < this.fieldReleaseDelay ? 1 :
                elapsed < this.ticks(shot.recover) ? 2 : 3;
            if (elapsed === this.fieldReleaseDelay) {
                const target = targets.find(t => t.enemy.seq === this.attack!.seq && live(t, tick));
                if (target) this.fire(tick, target, "normal", this.attack.damage);
            }
            return hits;
        }
        this.attack = null;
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
        if (!canFire || tick < this.fieldReadyAt || !target || !live(target, tick)) return hits;
        const boost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
        if (distance(this.position, target.at) > this.fieldReach.windup * boost.range) return hits;
        const aim = order.aim ?? target.at;
        this.direction = walkDirection(aim.x - this.position.x, aim.y - this.position.y, this.direction);
        this.motion = "attack";
        this.attack = { start: tick, seq: target.enemy.seq, damage: Math.floor(boostedHeroDamage(this.damage, boost)) };
        this.fieldReadyAt = tick + Math.max(this.ticks(shot.pose), Math.round(shot.interval / boost.attackSpeed / RULE.step));
        return hits;
    }

    private fire(tick: number, target: HeroTarget, kind: "normal" | "burst", damage: number) {
        this.projectiles.push({ kind, seq: target.enemy.seq, damage, origin: { ...this.position }, aim: target.at,
            direction: this.direction, thrown: tick, contact: tick + this.ticks(shot.flight) });
    }

    private resolveShots(tick: number, targets: readonly HeroTarget[], canFire: boolean) {
        const hits: CaodazhuangHit[] = [];
        for (let i = 0; i < this.projectiles.length;) {
            const p = this.projectiles[i];
            const target = targets.find(t => t.enemy.seq === p.seq && live(t, tick));
            if (target) p.aim = target.at;
            if (tick < p.contact) { i++; continue; }
            this.projectiles.splice(i, 1);
            if (!target) continue;
            target.enemy.hp -= p.damage;
            hits.push({ type: "caodazhuangHit", kind: p.kind, at: target.at, hurt: [{ ...target.enemy }], tick });
            if (p.kind === "normal" && canFire && tick >= this.fieldSkillReadyAt && this.random.range(100) < burst.chance + this.burstBonus) {
                // 开战余额为上限。演出长度按可买的主弹对数裁剪，空拍不续时、不花钱。
                const budget = Math.min(burst.maximum, (this.openingCoins - this.coinsSpent) * burst.shotsPerCoin);
                this.burstStartedAt = tick + 1;
                this.burstEndsAt = this.burstStartedAt + this.ticks(burst.seconds * budget / burst.maximum);
                this.fieldReadyAt = this.burstEndsAt;
                this.burstShots = 0;
                this.burstTarget = p.seq;
            }
            if (p.kind !== "burst") continue;
            const origin = target.at;
            const nearby = targets.filter(t => t.enemy.seq !== p.seq && live(t, tick) && distance(origin, t.at) <= burst.radius)
                .sort((a, b) => distance(origin, a.at) - distance(origin, b.at) || a.enemy.seq - b.enemy.seq);
            for (const [branch, other] of nearby.slice(0, burst.targets).entries()) {
                this.projectiles.push({ kind: "split", branch, seq: other.enemy.seq, damage: Math.floor(p.damage * burst.ratio),
                    origin, aim: other.at, direction: walkDirection(other.at.x - origin.x, other.at.y - origin.y, p.direction),
                    thrown: tick, contact: tick + this.ticks(burst.flights[branch]) });
            }
        }
        return hits;
    }

    private volley(tick: number, targets: readonly HeroTarget[]) {
        this.attack = null;
        this.motion = "attack";
        const elapsed = tick - this.burstStartedAt;
        this.motionSeconds = elapsed * RULE.step / this.pace;
        const period = this.ticks(burst.seconds / burst.maximum);
        const phase = elapsed % period - this.ticks(burst.firstRelease);
        // 上一发离手跨过了下一拍的起点，先把收势画完。空拍保持准备姿势。
        const recent = this.projectiles.some(p => p.kind === "burst" && tick - p.thrown < period - this.ticks(burst.draw));
        if (recent) this.attackFrame = (phase + period) % period < this.ticks(burst.recoil) ? 2 : 3;
        if (phase < -this.ticks(burst.draw) || phase > 0 || this.coinsSpent >= this.openingCoins || this.burstShots >= burst.maximum) return;
        const boost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
        const target = this.volleyTarget(tick, targets, this.fieldReach.windup * boost.range);
        if (!target) return;
        this.burstTarget = target.enemy.seq;
        this.direction = walkDirection(target.at.x - this.position.x, target.at.y - this.position.y, this.direction);
        this.attackFrame = phase < 0 ? 1 : 2;
        if (phase < 0) return;
        this.fire(tick, target, "burst", Math.floor(boostedHeroDamage(this.damage, boost)));
        if (++this.burstShots % burst.shotsPerCoin === 0) {
            this.coinsSpent++;
            this.lastSpendAt = tick;
            if (this.coinsSpent === this.openingCoins) this.depletedAt = this.burstEndsAt;
        }
    }

    private volleyTarget(tick: number, targets: readonly HeroTarget[], range: number) {
        // 飞行时间长于连发间隔。优先转向还需要伤害的怪物；同档保留锁定，其次救门。
        const arrival = tick + this.ticks(shot.flight);
        let target: HeroTarget | undefined, covered: HeroTarget | undefined;
        for (const candidate of targets) {
            if (!live(candidate, tick) || distance(this.position, candidate.at) > range) continue;
            const enemy = candidate.enemy;
            let remaining = enemy.hp;
            for (const p of this.projectiles) if (p.seq === enemy.seq && p.contact <= arrival) remaining -= p.damage;
            if (remaining > 0 && enemy.seq === this.burstTarget) return candidate;
            const current = (remaining > 0 ? target : covered)?.enemy;
            if (current && current.seq === this.burstTarget) continue;
            if (!current || enemy.seq === this.burstTarget || enemy.progress > current.progress ||
                enemy.progress === current.progress && enemy.seq < current.seq) {
                if (remaining > 0) target = candidate;
                else covered = candidate;
            }
        }
        return target ?? covered;
    }
}
