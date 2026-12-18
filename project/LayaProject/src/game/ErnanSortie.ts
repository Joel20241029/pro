import { boostedHeroDamage, BASE_HERO_COMBAT, type HeroAttackBoost, type HeroAttackBoostSource } from "./HeroDance";
import { walkDirection } from "../view/WalkDirection";
import type { FieldContact, FieldOrder } from "./HeroScheduler";
import { ERNAN as C } from "../config/ErnanHeroConfig";
import { HERO_SKILLS, type HeroSkillClock } from "../config/HeroSkillConfig";
import { HERO } from "../config/HeroConfig";
import { heroBaseDamage } from "../config/HeroTeamConfig";
import { heroPressureAction, straightHeroDamage, straightHeroEffects, usesSustainedCombat, type HeroCombatMode, type WaveRhythm } from "../config/DefenseConfig";
import { RULE } from "../config/RuleConfig";
import { legacyRoad, type BattleRoad, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import type { GameState } from "./GameState";
import type { HeroTarget } from "./HeroSortie";
import type { HeroDeparture } from "./HeroTeam";
import { appearanceSeed } from "./EnemySeed";
import { enemyPower } from "./Growth";
import { waveDifficulty } from "./WaveDifficulty";

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
export type ErnanHit = { type: "ernanHit"; at: RoadPoint; hurt: Enemy[]; tick: number; direction: Direction; spiceApplied?: true };

/** 加辣单独抽样，同一个战前存档重演时不消耗敌阵或村庄随机数。 */
const SPICE_SEED = 0x45524e41;
const FOOTPRINT = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const ticks = (seconds: number) => Math.round(seconds / RULE.step);

export function ernanDamage(day: number, rhythm?: WaveRhythm) {
    if (usesSustainedCombat(rhythm)) return heroBaseDamage(C.actorId, rhythm);
    return Math.floor(C.damage * (rhythm === undefined ? enemyPower(day) : waveDifficulty(day, rhythm).health) *
        straightHeroDamage(day, rhythm));
}

export function ernanRecruitmentReason(state: GameState) {
    if (state.ernanUnlocked) return `${C.name}已加入`;
    if (state.completed < C.recruitment.waves) return `守住 ${C.recruitment.waves} 波后可招募`;
    return state.coins < C.recruitment.coins ? "尔币不足" : null;
}

export function spiced(enemy: Enemy, tick: number) {
    return enemy.ernanSpiceUntil !== undefined && tick < enemy.ernanSpiceUntil;
}

/** 二楠只有进路、索敌和出手，没有回门或休息阶段。 */
export class ErnanSortie {
    // 无尽空投仅在本波生效，普通闯关保持原值。
    spiceBonus = 0;
    basicOnly = false;
    teamBoost?: HeroAttackBoostSource;
    fieldMoveScale = 1;
    private attackBoost: HeroAttackBoost = BASE_HERO_COMBAT;
    readonly position: RoadPoint = { ...HERO.restPoint };
    direction: Direction = "UP";
    motion: "idle" | "walk" | "attack" = "idle";
    motionSeconds = 0;
    walkDistance = 0;
    private attackAt: number | null = null;
    private nextAttackAt = 0;
    private primary = 0;
    private facing: RoadPoint = { x: 0, y: -1 };
    private started: boolean;
    private readonly action;

    constructor(readonly damage: number, private readonly team?: HeroDeparture, private readonly road: BattleRoad = legacyRoad,
        private readonly intense: HeroCombatMode = false, private readonly movement = 1, private readonly skillClock?: HeroSkillClock) {
        this.started = team === undefined;
        this.action = heroPressureAction(intense);
    }

    get ready() { return this.started; }
    get fieldSpeed() { return C.walkSpeed * this.movement * this.fieldMoveScale; }
    get fieldReadyAt() { return this.nextAttackAt; }
    fieldBusy(tick: number) { return this.attackAt !== null && tick < this.attackAt + ticks(C.poseSeconds); }
    fieldContact(tick: number): FieldContact | undefined {
        if (this.attackAt === null) return;
        const at = this.attackAt + ticks(C.contactSeconds);
        if (at >= tick) return { seq: this.primary, tick: at, origin: this.position, range: C.hitRange * (this.action?.noodleReach ?? 1) * this.attackBoost.range, damage: boostedHeroDamage(this.damage, this.attackBoost), facing: this.facing, sweep: C.sweepCos };
    }

    advance(tick: number, targets: readonly HeroTarget[], order?: FieldOrder): ErnanHit | null {
        if (order?.charmed) {
            this.attackAt = null;
            this.motionSeconds = 0;
            this.motion = "idle";
            return null;
        }
        if (order) this.started = true;
        if (!this.started) {
            if (tick < this.team!.firstTick || !this.team!.rotation.allow("depart", tick)) return null;
            this.started = true;
        }
        if (!order && this.position.y > this.road.endY) {
            this.move(this.road.pointAt(this.road.length));
            return null;
        }
        if (this.attackAt !== null) {
            const elapsed = tick - this.attackAt;
            if (elapsed < ticks(C.poseSeconds)) {
                this.motionSeconds = elapsed * RULE.step;
                return elapsed === ticks(C.contactSeconds) ? this.strike(tick, targets) : null;
            }
            this.attackAt = null;
        }
        if (order && (this.position.x !== order.at.x || this.position.y !== order.at.y)) {
            this.move(order.at, order.steady);
            return null;
        }
        const nearest = this.nearby(order ? order.target ? [order.target] : [] : targets)[0];
        if (nearest && nearest.distance > C.windupRange * (this.action?.noodleReach ?? 1) * (this.teamBoost?.at(tick).range ?? 1)) {
            this.move(nearest.target.at);
            return null;
        }
        this.motion = "idle";
        if (nearest && tick >= this.nextAttackAt) {
            const { x, y } = order?.aim ?? nearest.target.at;
            const dx = x - this.position.x, dy = y - this.position.y;
            this.face(dx, dy);
            const distance = Math.hypot(dx, dy);
            if (distance > 0) this.facing = { x: dx / distance, y: dy / distance };
            this.primary = nearest.target.enemy.seq;
            this.attackAt = tick;
            this.attackBoost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
            this.nextAttackAt = tick + ticks(C.intervalSeconds * (this.action?.noodleInterval ?? 1) / this.attackBoost.attackSpeed);
            this.motion = "attack";
            this.motionSeconds = 0;
        }
        return null;
    }

    private nearby(targets: readonly HeroTarget[]) {
        return targets.filter(target => target.enemy.hp > 0).map(target => ({
            target, distance: Math.hypot(target.at.x - this.position.x, target.at.y - this.position.y)
        })).sort((a, b) => a.distance - b.distance || a.target.enemy.seq - b.target.enemy.seq);
    }

    private strike(tick: number, targets: readonly HeroTarget[]): ErnanHit {
        const near = this.nearby(targets).filter(({ target, distance }) =>
            distance <= C.hitRange * (this.action?.noodleReach ?? 1) * this.attackBoost.range && this.facing.x * (target.at.x - this.position.x)
                + this.facing.y * (target.at.y - this.position.y) >= distance * C.sweepCos);
        const primary = near.find(({ target }) => target.enemy.seq === this.primary) ?? near[0];
        if (!primary) return { type: "ernanHit", at: { ...this.position }, hurt: [], tick, direction: this.direction };
        const hits = [primary, ...near.filter(h => h !== primary).slice(0, this.action?.noodleSplashTargets ?? C.splashTargets)];
        const tuned = straightHeroEffects(this.intense);
        const skill = HERO_SKILLS.ernan;
        const spiceMultiplier = this.skillClock ? 1 + skill.damageBonus / 100 : tuned?.spiceMultiplier ?? C.spice.multiplier;
        const spiceChance = this.skillClock ? skill.chance : tuned?.spiceChance ?? C.spice.chancePercent;
        const hurt = hits.map(({ target: { enemy } }, index) => {
            enemy.hp -= Math.max(1, Math.floor(boostedHeroDamage(this.damage, this.attackBoost) * (index ? (this.action?.noodleSplashRatio ?? C.splashRatio) : 1)
                * (spiced(enemy, tick) ? spiceMultiplier : 1)));
            return enemy;
        });
        const victim = primary.target.enemy;
        const spiceCandidates = (this.skillClock ? hurt : [victim]).filter(enemy => enemy.hp > 0);
        const applied = !this.basicOnly && spiceCandidates.length > 0 && appearanceSeed(SPICE_SEED, victim.appearanceSeed, victim.seq, tick) % 100 < spiceChance;
        if (applied) {
            const until = tick + (this.skillClock ? this.skillClock(skill.duration * (1 + this.spiceBonus / 100)) : ticks(C.spice.seconds));
            for (const enemy of spiceCandidates.slice(0, this.skillClock ? skill.targets : 1)) enemy.ernanSpiceUntil = until;
        }
        return { type: "ernanHit", at: { ...this.position }, hurt: hurt.map(enemy => ({ ...enemy })), tick, direction: this.direction,
            ...(applied && this.skillClock ? { spiceApplied: true } : {}) };
    }

    private move(goal: RoadPoint, steady = false) {
        const dx = goal.x - this.position.x, dy = goal.y - this.position.y;
        const distance = Math.hypot(dx, dy);
        if (distance === 0) return;
        const scale = Math.min(1, this.fieldSpeed * RULE.step / distance);
        const previous = { ...this.position };
        this.position.x += dx * scale;
        this.position.y += dy * scale;
        if (this.position.y <= this.road.endY) {
            const { left, right } = this.road.roadFootprintBounds(this.position.y, FOOTPRINT);
            this.position.x = Math.max(left, Math.min(right, this.position.x));
        }
        this.walkDistance += Math.hypot(this.position.x - previous.x, this.position.y - previous.y);
        if (steady) this.direction = walkDirection(this.position.x - previous.x, this.position.y - previous.y, this.direction);
        else this.face(this.position.x - previous.x, this.position.y - previous.y);
        this.motion = "walk";
    }

    private face(dx: number, dy: number) {
        if (dx !== 0 || dy !== 0)
            this.direction = Math.abs(dx) > Math.abs(dy) ? dx < 0 ? "LEFT" : "RIGHT" : dy < 0 ? "UP" : "DOWN";
    }
}
