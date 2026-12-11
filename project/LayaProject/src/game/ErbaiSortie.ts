import { boostedHeroDamage, BASE_HERO_COMBAT, type HeroAttackBoost, type HeroAttackBoostSource } from "./HeroDance";
import type { FieldContact, FieldOrder } from "./HeroScheduler";
import { ERBAI as C, ERBAI_COMBAT, type ErbaiCombatRule } from "../config/ErbaiHeroConfig";
import { erbaiHeavySwing, type HeroSkillClock } from "../config/HeroSkillConfig";
import { RULE } from "../config/RuleConfig";
import { HERO } from "../config/HeroConfig";
import { heroBaseDamage } from "../config/HeroTeamConfig";
import { WAVE_RHYTHM, straightHeroDamage, usesSustainedCombat, type WaveRhythm } from "../config/DefenseConfig";
import { type BattleRoad, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import type { GameState, Person } from "./GameState";
import type { HeroTarget } from "./HeroSortie";
import type { HeroTour } from "./HeroTeam";
import { enemyPower } from "./Growth";
import { waveDifficulty } from "./WaveDifficulty";
import { appearanceSeed } from "./EnemySeed";
import { walkDirection, type WalkDirection } from "../view/VillagerAppearance";

type Phase = "sortie" | "returning" | "resting";
export type ErbaiHit = { type: "erbaiHit"; at: RoadPoint; hurt: Enemy[]; tick: number; direction: WalkDirection; heavy?: true };
export type ErbaiSwing = { type: "erbaiSwing"; at: RoadPoint; tick: number; sequence: number };
const FOOTPRINT = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const EPSILON = 1e-7;
/** 重棒在命中步独立抽取，使用本地战斗随机域。 */
const HEAVY_SWING_SEED = 0x45524248;

/** 名册含在村的孩子、成年人和老人。按战前快照取净差。 */
export function erbaiAudience(people: readonly Person[], cardTuned = false, bounded = false) {
    const difference = people.reduce((net, person) => net + (person.sex === "FEMALE" ? 1 : -1), 0);
    if (bounded) {
        const { damagePerPerson, minimum, maximum, secondTargetDifference } = C.audience;
        return {
            difference,
            multiplier: Math.max(minimum, Math.min(maximum, 1 + difference * damagePerPerson)),
            targets: difference >= secondTargetDifference ? 2 : 1,
        };
    }
    const raw = difference > 0 ? difference : difference < 0 ? 1 / -difference : 1;
    return {
        difference,
        multiplier: cardTuned ? Math.sqrt(raw) : raw,
        targets: Math.max(1, difference),
    };
}

export function erbaiDamage(day: number, rhythm?: WaveRhythm) {
    if (usesSustainedCombat(rhythm)) return heroBaseDamage(C.actorId, rhythm);
    return Math.floor(C.damage * (rhythm === undefined ? enemyPower(day) : waveDifficulty(day, rhythm).health) *
        straightHeroDamage(day, rhythm));
}

/** 对已冻结的星级攻击应用当夜增益，保持旧档星级、快照和安全整数校验的口径。 */
export function erbaiCombatDamage(attack: number, rules?: ErbaiCombatRule) {
    return rules === ERBAI_COMBAT.rule ? Math.round(attack * ERBAI_COMBAT.damage / heroBaseDamage(C.actorId, WAVE_RHYTHM.cardTuned)) : attack;
}

export function erbaiRecruitmentReason(state: GameState) {
    if (state.erbaiUnlocked) return `${C.name}已加入`;
    if (state.completed < C.recruitment.waves) return `守住 ${C.recruitment.waves} 波后可招募`;
    return state.coins < C.recruitment.coins ? "尔币不足" : null;
}

export class ErbaiSortie {
    teamBoost?: HeroAttackBoostSource;
    fieldMoveScale = 1;
    private attackBoost: HeroAttackBoost = BASE_HERO_COMBAT;
    private heavyReadyAt = 0;
    readonly position: RoadPoint = { ...HERO.restPoint };
    readonly audience: ReturnType<typeof erbaiAudience>;
    readonly fieldErbaiHeavy: ReturnType<typeof erbaiHeavySwing>;
    readonly intervalTicks: number;
    readonly damage: number;
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" = "idle";
    motionSeconds = 0;
    /** 接触步的纯表现提示。目标离开范围时也记录该次挥棒，每次推进可交付多条。 */
    readonly swingCues: ErbaiSwing[] = [];
    private swingSequence = 0;
    phase: Phase = "sortie";
    private readonly fightTicks: number;
    private readonly restTicks: number;
    readonly poseSpeed: number;
    private started: boolean;
    private phaseEndsAt: number;
    private attackAt: number | null = null;
    private nextAttackAt = 0;
    private contactPending = false;
    private targetSeq = 0;
    private facing: RoadPoint = { x: 0, y: -1 };

    constructor(baseDamage: number, people: readonly Person[], private readonly road: BattleRoad,
        private readonly team?: HeroTour, fightScale = 1, private readonly reach = 1, intervalScale = 1, cardTuned = false,
        private readonly movement = 1, private readonly skillClock?: HeroSkillClock, boundedAudience = false,
        combatRule?: ErbaiCombatRule) {
        this.audience = erbaiAudience(people, cardTuned, boundedAudience);
        this.fieldErbaiHeavy = erbaiHeavySwing(combatRule);
        const damage = erbaiCombatDamage(baseDamage, combatRule) * this.audience.multiplier;
        this.damage = boundedAudience ? Math.round(damage) : damage;
        const attackSpeed = boundedAudience ? 1 : this.audience.multiplier;
        const cadence = combatRule === ERBAI_COMBAT.rule ? ERBAI_COMBAT.intervalScale : intervalScale;
        this.intervalTicks = C.intervalSeconds * cadence / (RULE.step * attackSpeed);
        // 男多时延长两下之间的等待。挥棒自身沿用自然的发力速度。
        this.poseSpeed = Math.max(1, attackSpeed);
        this.started = !team;
        this.fightTicks = Math.round((team?.fightSeconds ?? C.tour.fightSeconds) * fightScale / RULE.step);
        this.restTicks = Math.round((team?.restSeconds ?? C.tour.restSeconds) / RULE.step);
        this.phaseEndsAt = this.fightTicks;
    }

    get ready() { return this.started; }
    get atGate() {
        return this.ready && this.phase !== "resting" && Math.abs(this.position.y - HERO.gateY) <= HERO.gateTriggerDistance;
    }

    get fieldSpeed() { return C.walkSpeed * this.movement * this.fieldMoveScale; }
    get fieldReadyAt() { return this.nextAttackAt; }
    get fieldSkillReadyAt() { return this.heavyReadyAt; }
    fieldImpactDelay(tick: number) { return C.contactSeconds / (this.poseSpeed * (this.teamBoost?.at(tick).attackSpeed ?? 1)); }
    fieldBusy(tick: number) { return this.attackAt !== null && tick < this.attackAt + C.poseSeconds / (RULE.step * this.poseSpeed * this.attackBoost.attackSpeed); }
    fieldContact(tick: number): FieldContact | undefined {
        if (this.attackAt === null) return;
        const at = Math.ceil(this.attackAt + C.contactSeconds / (RULE.step * this.poseSpeed * this.attackBoost.attackSpeed) - EPSILON);
        if (at >= tick) return { seq: this.targetSeq, tick: at, origin: this.position, range: C.hitRange * this.reach * this.attackBoost.range, damage: boostedHeroDamage(this.damage, this.attackBoost), facing: this.facing, sweep: C.sweepCos };
    }

    advance(tick: number, targets: readonly HeroTarget[], order?: FieldOrder): ErbaiHit | null {
        if (order?.charmed) {
            this.attackAt = null;
            this.motionSeconds = 0;
            this.motion = "idle";
            return null;
        }
        this.swingCues.length = 0;
        if (order) this.started = true;
        if (!this.started || this.phase === "resting") {
            if (tick < (!this.started ? this.team!.firstTick : this.phaseEndsAt) ||
                this.team && !this.team.rotation.allow("depart", tick)) return null;
            this.started = true;
            this.phase = "sortie";
            this.phaseEndsAt = tick + this.fightTicks;
        }
        let hit: ErbaiHit | null = null;
        if (this.attackAt !== null) {
            hit = this.updateSwing(tick, targets);
            if (this.motionSeconds + EPSILON < C.poseSeconds) return hit;
            this.attackAt = null;
        }
        if (!order && this.phase === "sortie" && tick >= this.phaseEndsAt) {
            if (!this.team || this.team.rotation.allow("return", tick)) this.phase = "returning";
            else { this.motion = "idle"; return hit; }
        }
        if (this.phase === "returning") {
            const goal = this.position.y < this.road.endY ? this.road.pointAt(this.road.length) : HERO.restPoint;
            if (this.move(goal) && goal === HERO.restPoint) {
                this.motion = "idle";
                if (!this.team || this.team.rotation.allow("rest", tick)) {
                    this.phase = "resting";
                    this.phaseEndsAt = tick + this.restTicks;
                }
            }
            return hit;
        }
        if (!order && this.position.y > this.road.endY) { this.move(this.road.pointAt(this.road.length)); return hit; }
        if (order && (this.position.x !== order.at.x || this.position.y !== order.at.y)) {
            this.move(order.at);
            return hit;
        }

        const nearest = this.nearby(order ? order.target ? [order.target] : [] : targets)[0];
        if (nearest && nearest.distance > C.windupRange * this.reach * (this.teamBoost?.at(tick).range ?? 1)) { this.move(nearest.target.at); return hit; }
        this.motion = "idle";
        if (!nearest || tick + EPSILON < this.nextAttackAt) return hit;

        const { target, distance } = nearest;
        const aim = order?.aim ?? target.at;
        const dx = aim.x - this.position.x, dy = aim.y - this.position.y;
        this.direction = walkDirection(dx, dy, this.direction);
        const aimDistance = Math.hypot(dx, dy);
        if (aimDistance > 0) this.facing = { x: dx / aimDistance, y: dy / aimDistance };
        this.targetSeq = target.enemy.seq;
        // 目标持续可打时沿用小数节拍。错过整步则从本步起手，不补打丢失的攻击。
        this.attackAt = this.nextAttackAt > tick - 1 ? this.nextAttackAt : tick;
        this.attackBoost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
        this.nextAttackAt = this.attackAt + this.intervalTicks / this.attackBoost.attackSpeed;
        this.contactPending = true;
        this.motion = "attack";
        return this.updateSwing(tick, targets) ?? hit;
    }

    private updateSwing(tick: number, targets: readonly HeroTarget[]): ErbaiHit | null {
        this.motionSeconds = Math.max(0, (tick - this.attackAt!) * RULE.step * this.poseSpeed * this.attackBoost.attackSpeed);
        if (!this.contactPending || this.motionSeconds + EPSILON < C.contactSeconds) return null;
        this.contactPending = false;
        const { x, y } = this.position;
        this.swingCues.push({ type: "erbaiSwing", at: { x, y }, tick, sequence: ++this.swingSequence });
        const inReach = this.nearby(targets).filter(({ target, distance }) =>
            distance <= C.hitRange * this.reach * this.attackBoost.range && (target.at.x - x) * this.facing.x + (target.at.y - y) * this.facing.y >= distance * C.sweepCos);
        const primary = inReach.find(entry => entry.target.enemy.seq === this.targetSeq) ?? inReach[0];
        if (!primary) return null;
        const skill = this.fieldErbaiHeavy;
        const enemy = primary.target.enemy;
        const heavy = this.skillClock && tick >= this.heavyReadyAt &&
            appearanceSeed(HEAVY_SWING_SEED, enemy.appearanceSeed, enemy.seq, tick) % 100 < skill.chance;
        if (heavy) this.heavyReadyAt = tick + this.skillClock!(skill.cooldown);
        const capacity = heavy ? Math.max(this.audience.targets, skill.targets) : this.audience.targets;
        const damage = heavy ? this.damage * (100 + skill.damageBonus) / 100 : this.damage;
        const chosen = [primary, ...inReach.filter(entry => entry !== primary).slice(0, capacity - 1)];
        const hurt = chosen.map(({ target: { enemy } }) => {
            enemy.hp -= boostedHeroDamage(damage, this.attackBoost);
            return { ...enemy };
        });
        return { type: "erbaiHit", at: { x, y }, hurt, tick, direction: this.direction, ...(heavy ? { heavy: true } : {}) };
    }

    private nearby(targets: readonly HeroTarget[]) {
        return targets.filter(target => target.enemy.hp > 0).map(target => ({
            target, distance: Math.hypot(target.at.x - this.position.x, target.at.y - this.position.y),
        })).sort((a, b) => a.distance - b.distance || a.target.enemy.seq - b.target.enemy.seq);
    }

    private move(goal: RoadPoint) {
        const before = { ...this.position };
        const dx = goal.x - before.x, dy = goal.y - before.y, distance = Math.hypot(dx, dy);
        const step = this.fieldSpeed * RULE.step, reached = distance <= step;
        this.position.x = reached ? goal.x : before.x + dx / distance * step;
        this.position.y = reached ? goal.y : before.y + dy / distance * step;
        if (this.position.y <= this.road.endY) {
            const { left, right } = this.road.roadFootprintBounds(this.position.y, FOOTPRINT);
            this.position.x = Math.max(left, Math.min(right, this.position.x));
        }
        this.direction = walkDirection(this.position.x - before.x, this.position.y - before.y, this.direction);
        this.motion = "walk";
        return reached;
    }
}
