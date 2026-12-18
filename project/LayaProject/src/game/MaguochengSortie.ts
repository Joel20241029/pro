import { MAGUOCHENG, MAGUOCHENG_LEGACY_REACH, MAGUOCHENG_SLAM_RULES, type MaguochengCombatRule } from "../config/MaguochengHeroConfig";
import { HERO } from "../config/HeroConfig";
import { RULE } from "../config/RuleConfig";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";
import { enemyPoint, type BattleRoad, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import { zhaoAirborne } from "./DeliverySortie";
import { appearanceSeed } from "./EnemySeed";
import { ENEMIES } from "./GameConfig";
import { BASE_HERO_COMBAT, boostedHeroDamage, type HeroAttackBoostSource } from "./HeroDance";
import type { FieldActor, FieldContact, FieldOrder } from "./HeroScheduler";
import type { HeroTarget } from "./HeroSortie";
import { SeededRandom } from "./SeededRandom";

const { strike } = MAGUOCHENG;
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
type Attack = { start: number; seq: number; facing: RoadPoint; range: number; damage: number; special: boolean; landing?: { from: RoadPoint; to: RoadPoint } };
export type MaguochengHit = { type: "maguochengHit"; at: RoadPoint; hurt: Enemy[]; tick: number; direction: WalkDirection; slam: boolean; expanded?: true };

/** 独立控制截止步，不占用宋磊的麻痹次数。 */
export function maguochengStopped(enemy: Enemy, tick: number) {
    return enemy.maguochengHeld === true || tick < (enemy.maguochengStunnedUntil ?? 0);
}

export class MaguochengSortie implements FieldActor {
    // 无尽空投仅在本波生效，普通闯关保持原值。
    slamBonus = 0; endlessSpeed = 1;
    readonly position: RoadPoint = { ...HERO.restPoint };
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" | "slam" = "idle";
    motionSeconds = 0;
    fieldReadyAt = 0;
    fieldMoveScale = 1;
    walkDistance = 0;
    basicOnly = false;
    teamBoost?: HeroAttackBoostSource;
    private skillReadyAt = 0;
    private attack: Attack | null = null;
    private grabbed: Enemy | null = null;
    private readonly random: SeededRandom;

    constructor(readonly damage: number, private readonly road: BattleRoad, seed: number, day: number,
        private readonly baseSpeed: number, private readonly normalPace: number, rule: MaguochengCombatRule = MAGUOCHENG.slam.rule) {
        this.slam = MAGUOCHENG_SLAM_RULES[rule];
        this.fieldReach = rule === MAGUOCHENG.slam.rule ?
            { windup: strike.windupRange, hit: strike.hitRange } : MAGUOCHENG_LEGACY_REACH;
        this.random = new SeededRandom(appearanceSeed(this.slam.randomDomain, seed, day));
    }

    readonly fieldReach: { windup: number; hit: number };
    readonly slam: (typeof MAGUOCHENG_SLAM_RULES)[MaguochengCombatRule];
    get fieldSpeed() { return this.baseSpeed * this.fieldMoveScale; }
    get heldTarget() { return this.grabbed; }
    get fieldSkillReadyAt() { return this.skillReadyAt; }
    private ticks(seconds: number) { return Math.round(seconds * this.normalPace / RULE.step); }
    // 普攻两次命中和动作共用时钟。坐摔的抓取、腾空、落地走原技能时钟。
    private punchTicks(seconds: number) { return this.ticks(seconds / this.endlessSpeed); }
    fieldImpactDelay() { return this.punchTicks(strike.contacts[0]) * RULE.step; }
    fieldBusy(tick: number) {
        return this.attack !== null && tick < this.attack.start + (this.attack.special ? this.ticks(this.slam.end) : this.punchTicks(strike.end));
    }
    fieldContact(tick: number): FieldContact | undefined {
        const attack = this.attack;
        if (!attack) return;
        const at = (attack.special ? [this.slam.land] : strike.contacts).map(seconds => attack.start + (attack.special ? this.ticks(seconds) : this.punchTicks(seconds)))
            .find(contact => contact >= tick);
        if (at === undefined || attack.special && !this.grabbed) return;
        return { seq: attack.seq, tick: at, origin: this.position, facing: attack.facing,
            range: attack.range, sweep: strike.sweep, damage: attack.special ? attack.damage * this.slam.primaryDamage : Math.ceil(attack.damage / 2) };
    }

    /** 只预约尚未结算的拳头，奇数伤害与 advance 一致，前拳向上取整、后拳向下取整。 */
    fieldTeamContacts(tick: number): readonly FieldContact[] {
        const attack = this.attack;
        if (!attack) return [];
        if (attack.special) {
            const slam = this.fieldContact(tick);
            return slam ? [slam] : [];
        }
        return strike.contacts.map((seconds, i) => ({
            seq: attack.seq, tick: attack.start + this.punchTicks(seconds), origin: this.position, facing: attack.facing,
            range: attack.range, sweep: strike.sweep, damage: i === 0 ? Math.ceil(attack.damage / 2) : Math.floor(attack.damage / 2)
        })).filter(hit => hit.tick >= tick);
    }

    advance(tick: number, targets: readonly HeroTarget[], order: FieldOrder | undefined): MaguochengHit | null {
        if (!order || order.charmed || order.returningFromTeleport) {
            this.release();
            this.attack = null;
            this.motion = "idle";
            this.motionSeconds = 0;
            if (!order || order.charmed) return null;
        }
        const attack = this.attack;
        if (attack && this.fieldBusy(tick)) {
            const step = tick - attack.start;
            this.motionSeconds = step * RULE.step / this.normalPace * (attack.special ? 1 : this.endlessSpeed);
            if (attack.special) return this.updateSlam(attack, step, tick, targets);
            const hit = strike.contacts.findIndex(seconds => this.punchTicks(seconds) === step);
            if (hit < 0) return null;
            const victim = this.targetInReach(attack, targets, tick);
            if (!victim) return null;
            victim.hp -= hit === 0 ? Math.ceil(attack.damage / 2) : Math.floor(attack.damage / 2);
            return { type: "maguochengHit", at: { ...this.position }, hurt: [{ ...victim }], tick, direction: this.direction, slam: false };
        }
        this.attack = null;
        this.motion = "idle";
        this.motionSeconds = 0;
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
        const target = order.target, boost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
        if (!target || tick < this.fieldReadyAt || target.enemy.hp <= 0 || zhaoAirborne(target.enemy, tick) ||
            Math.hypot(target.at.x - this.position.x, target.at.y - this.position.y) > this.fieldReach.windup * boost.range) return null;
        const aim = order.aim ?? target.at;
        const ax = aim.x - this.position.x, ay = aim.y - this.position.y, length = Math.hypot(ax, ay);
        const special = !this.basicOnly && !ENEMIES[target.enemy.kind].boss && tick >= this.skillReadyAt && this.random.range(100) < this.slam.chance + this.slamBonus;
        this.direction = walkDirection(ax, ay, this.direction);
        this.motion = special ? "slam" : "attack";
        this.attack = { start: tick, seq: target.enemy.seq, facing: length ? { x: ax / length, y: ay / length } : { x: 0, y: -1 },
            range: this.fieldReach.hit * boost.range, damage: Math.max(2, Math.floor(boostedHeroDamage(this.damage, boost))), special };
        if (special) this.skillReadyAt = tick + this.ticks(this.slam.cooldown);
        this.fieldReadyAt = tick + Math.max(special ? this.ticks(this.slam.end) : this.punchTicks(strike.end), Math.round(strike.interval / (RULE.step * boost.attackSpeed)));
        return null;
    }

    private updateSlam(attack: Attack, step: number, tick: number, targets: readonly HeroTarget[]): MaguochengHit | null {
        if (step === this.ticks(this.slam.grab)) {
            this.grabbed = this.targetInReach(attack, targets, tick) ?? null;
            if (this.grabbed) {
                this.grabbed.maguochengHeld = true;
                if (this.slam.followsTarget) {
                    // 跟随真实目标脚点；落点限制在同一道路，避免松手时怪物跳回原路线。
                    const target = enemyPoint(this.grabbed);
                    const limits = this.road.roadFootprintBounds(target.y, footprint);
                    attack.landing = { from: { ...this.position },
                        to: { x: Math.max(limits.left, Math.min(limits.right, target.x)), y: target.y } };
                }
            }
        }
        const liftOff = this.ticks(this.slam.rise), landAt = this.ticks(this.slam.land);
        if (attack.landing && step >= liftOff && step <= landAt) {
            const t = (step - liftOff) / (landAt - liftOff);
            const eased = t * t * (3 - 2 * t);
            const { from, to } = attack.landing;
            this.position.y = from.y + (to.y - from.y) * eased;
            this.position.x = from.x + (to.x - from.x) * eased;
            if (this.position.y <= this.road.endY) {
                const bounds = this.road.roadFootprintBounds(this.position.y, footprint);
                this.position.x = Math.max(bounds.left, Math.min(bounds.right, this.position.x));
            }
        }
        if (step !== landAt || !this.grabbed) return null;
        const primary = this.grabbed, at = attack.landing ? { ...this.position } : enemyPoint(primary), hurt: Enemy[] = [];
        this.release();
        for (const { enemy, at: point } of [{ enemy: primary, at }, ...targets]) {
            if (enemy.hp <= 0 || zhaoAirborne(enemy, tick) || Math.hypot(point.x - at.x, point.y - at.y) > this.slam.radius ||
                hurt.some(entry => entry.seq === enemy.seq)) continue;
            enemy.hp -= attack.damage * (enemy === primary ? this.slam.primaryDamage : this.slam.splashDamage);
            const stun = this.ticks(ENEMIES[enemy.kind].boss ? this.slam.bossStun : this.slam.stun);
            enemy.maguochengStunnedUntil = Math.max(enemy.maguochengStunnedUntil ?? 0, tick + stun);
            hurt.push({ ...enemy });
        }
        return { type: "maguochengHit", at, hurt, tick, direction: this.direction, slam: true, ...(attack.landing ? { expanded: true } as const : {}) };
    }

    release() {
        if (this.grabbed) delete this.grabbed.maguochengHeld;
        this.grabbed = null;
    }

    private targetInReach(attack: Attack, targets: readonly HeroTarget[], tick: number) {
        const target = targets.find(({ enemy }) => enemy.seq === attack.seq && enemy.hp > 0 && !zhaoAirborne(enemy, tick));
        if (!target) return;
        const dx = target.at.x - this.position.x, dy = target.at.y - this.position.y, distance = Math.hypot(dx, dy);
        if (distance <= attack.range && dx * attack.facing.x + dy * attack.facing.y >= distance * strike.sweep) return target.enemy;
    }
}
