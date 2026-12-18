import { boostedHeroDamage, BASE_HERO_COMBAT, type HeroAttackBoost, type HeroAttackBoostSource } from "./HeroDance";
import type { FieldContact, FieldOrder } from "./HeroScheduler";
import { ZHAIYI as C } from "../config/ZhaiyiHeroConfig";
import { HERO_SKILLS, type HeroSkillClock } from "../config/HeroSkillConfig";
import { HERO } from "../config/HeroConfig";
import { heroBaseDamage } from "../config/HeroTeamConfig";
import { ENEMIES } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import { heroPressureAction, straightHeroDamage, straightHeroEffects, usesSustainedCombat, type HeroCombatMode, type WaveRhythm } from "../config/DefenseConfig";
import { legacyRoad, type BattleRoad, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import type { GameState } from "./GameState";
import type { HeroTarget } from "./HeroSortie";
import type { HeroTour } from "./HeroTeam";
import { appearanceSeed } from "./EnemySeed";
import { enemyPower } from "./Growth";
import { waveDifficulty } from "./WaveDifficulty";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";

type Phase = "sortie" | "returning" | "resting";
export type ZhaiyiHit = { type: "zhaiyiHit"; at: RoadPoint; hurt: Enemy[]; tick: number; direction: WalkDirection; weakened: boolean };
export type ZhaiyiAura = { type: "zhaiyiAura"; at: RoadPoint; hurt: Enemy[]; boosted?: true };

const FOOTPRINT = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const ticks = (seconds: number) => Math.round(seconds / RULE.step);
// 独立随机域保持战前存档的回放可复现，不推进敌阵和村庄随机数。
const WEAKNESS_SEED = 0x5a484149;
/** 强化光环独立于下砸虚弱，使用有目标的战斗步重演。 */
const AURA_BOOST_SEED = 0x5a484142;

export function zhaiyiDamage(day: number, rhythm?: WaveRhythm) {
    if (usesSustainedCombat(rhythm)) return heroBaseDamage(C.actorId, rhythm);
    return Math.floor(C.damage * (rhythm === undefined ? enemyPower(day) : waveDifficulty(day, rhythm).health) *
        straightHeroDamage(day, rhythm));
}

export function zhaiyiRecruitmentReason(state: GameState) {
    if (state.zhaiyiUnlocked) return `${C.name}已加入`;
    if (state.completed < C.recruitment.waves) return `守住 ${C.recruitment.waves} 波后可招募`;
    return state.coins < C.recruitment.coins ? "尔币不足" : null;
}

/** 原有百分比技能读取出生时的 maxHp，只有当前血量的上限受减益限制。 */
export function effectiveEnemyMaxHp(enemy: Enemy, tick: number) {
    if (!enemy.zhaiyiWeakness || tick >= enemy.zhaiyiWeakness.until) return enemy.maxHp;
    const percent = enemy.zhaiyiWeakness.percent ?? (ENEMIES[enemy.kind].boss ? C.weakness.bossPercent : C.weakness.percent);
    return Math.max(1, Math.floor(enemy.maxHp * (100 - percent) / 100));
}

export class ZhaiyiSortie {
    // 无尽空投仅在本波生效，普通闯关保持原值。
    auraBonus = 0;
    teamBoost?: HeroAttackBoostSource;
    fieldMoveScale = 1;
    walkDistance = 0;
    private attackBoost: HeroAttackBoost = BASE_HERO_COMBAT;
    readonly position: RoadPoint = { ...HERO.restPoint };
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" = "idle";
    motionSeconds = 0;
    phase: Phase = "sortie";
    private started: boolean;
    private phaseEndsAt: number;
    private readonly fightTicks: number;
    private attackAt: number | null = null;
    private nextAttackAt = 0;
    private targetSeq = 0;
    private readonly auraContacts = new Map<number, number>();

    private readonly action;
    private readonly baseAuraRadius: number;
    private nextAuraRollAt = 0;
    private auraBoostedUntil = 0;
    private auraTick = 0;
    private auraSuppressed = false;

    constructor(readonly damage: number, private readonly team?: HeroTour, private readonly road: BattleRoad = legacyRoad,
        private readonly intense: HeroCombatMode = false, fightScale = 1, private readonly movement = 1,
        private readonly skillClock?: HeroSkillClock) {
        this.started = !team;
        this.action = heroPressureAction(intense);
        this.baseAuraRadius = C.aura.radius * (this.action?.zhaiyiAuraRadius ?? 1);
        this.fightTicks = ticks((team?.fightSeconds ?? C.tour.fightSeconds) * fightScale);
        this.phaseEndsAt = this.fightTicks;
    }

    get ready() { return this.started; }
    private fieldAura = true;
    get auraActive() { return !this.auraSuppressed && this.fieldAura && this.ready && this.phase !== "resting" && this.position.y <= this.road.endY; }
    get auraBoosted() { return this.auraTick < this.auraBoostedUntil; }
    auraRangeAt(tick: number) {
        return (tick < this.auraBoostedUntil ? HERO_SKILLS.zhaiyi.auraRadius : this.baseAuraRadius) * (1 + this.auraBonus / 100) *
            (this.teamBoost?.at(tick).range ?? 1);
    }
    get auraRadius() { return this.auraRangeAt(this.auraTick); }
    get fieldAuraState() {
        const skill = HERO_SKILLS.zhaiyi, clock = this.skillClock;
        if (!clock) return;
        return {
            period: clock(skill.auraRollInterval), elapsed: (seq: number) => this.auraContacts.get(seq) ?? 0,
            damage: (enemy: Enemy, pulses: number, tick: number) => {
                const percent = skill.auraDamagePercent * (tick < this.auraBoostedUntil ? 1 + skill.auraDamageBonus / 100 : 1);
                const amount = boostedHeroDamage(enemy.maxHp * percent / 100, this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT);
                return Math.floor(pulses * amount) - Math.floor((pulses - 1) * amount);
            },
        };
    }
    isAuraContact(seq: number) { return this.auraActive && this.auraContacts.has(seq); }

    get fieldSpeed() { return C.walkSpeed * this.movement * this.fieldMoveScale; }
    get fieldReadyAt() { return this.nextAttackAt; }
    fieldBusy(tick: number) { return this.attackAt !== null && tick < this.attackAt + ticks(C.poseSeconds); }
    fieldContact(tick: number): FieldContact | undefined {
        if (this.attackAt === null) return;
        const at = this.attackAt + ticks(C.contactSeconds);
        if (at >= tick) return { seq: this.targetSeq, tick: at, origin: this.position, range: C.hitRange * (this.action?.zhaiyiReach ?? 1) * this.attackBoost.range, damage: boostedHeroDamage(this.damage, this.attackBoost) };
    }

    advance(tick: number, targets: readonly HeroTarget[], order?: FieldOrder): ZhaiyiHit | null {
        if (order?.charmed) {
            this.attackAt = null;
            this.motionSeconds = 0;
            this.motion = "idle";
            return null;
        }
        if (order) { this.started = true; this.fieldAura = !order.retreat && !order.travel; }
        if (!this.started || this.phase === "resting") {
            if (tick < (!this.started ? this.team!.firstTick : this.phaseEndsAt) ||
                this.team && !this.team.rotation.allow("depart", tick)) return null;
            this.started = true;
            this.phase = "sortie";
            this.phaseEndsAt = tick + this.fightTicks;
        }
        if (this.phase === "sortie" && this.attackAt !== null) {
            const elapsed = tick - this.attackAt;
            if (elapsed < ticks(C.poseSeconds)) {
                this.motionSeconds = elapsed * RULE.step;
                return elapsed === ticks(C.contactSeconds) ? this.strike(tick, targets) : null;
            }
            this.attackAt = null;
        }
        if (!order && this.phase === "sortie" && tick >= this.phaseEndsAt) {
            if (!this.team || this.team.rotation.allow("return", tick)) this.phase = "returning";
            else { this.motion = "idle"; return null; }
        }
        if (this.phase === "returning") {
            const goal = this.position.y < this.road.endY ? this.road.pointAt(this.road.length) : HERO.restPoint;
            if (this.move(goal) && goal === HERO.restPoint) {
                this.motion = "idle";
                if (!this.team || this.team.rotation.allow("rest", tick)) {
                    this.phase = "resting";
                    this.phaseEndsAt = tick + ticks(this.team?.restSeconds ?? C.tour.restSeconds);
                }
            }
            return null;
        }
        if (!order && this.position.y > this.road.endY) { this.move(this.road.pointAt(this.road.length)); return null; }
        if (order && (this.position.x !== order.at.x || this.position.y !== order.at.y)) {
            this.move(order.at);
            return null;
        }
        let closest: HeroTarget | undefined, distance = Infinity;
        for (const target of order ? order.target ? [order.target] : [] : targets) {
            if (target.enemy.hp <= 0) continue;
            const d = Math.hypot(target.at.x - this.position.x, target.at.y - this.position.y);
            if (d < distance) { closest = target; distance = d; }
        }
        if (closest && distance > C.windupRange * (this.action?.zhaiyiReach ?? 1) * (this.teamBoost?.at(tick).range ?? 1)) { this.move(closest.at); return null; }
        this.motion = "idle";
        if (!closest || tick < this.nextAttackAt) return null;
        this.direction = walkDirection(closest.at.x - this.position.x, closest.at.y - this.position.y, this.direction);
        this.targetSeq = closest.enemy.seq;
        this.attackAt = tick;
        this.attackBoost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
        this.nextAttackAt = tick + ticks(C.intervalSeconds * (this.action?.zhaiyiInterval ?? 1) / this.attackBoost.attackSpeed);
        this.motion = "attack";
        this.motionSeconds = 0;
        return null;
    }

    pulseAura(targets: readonly HeroTarget[], tick = 0, charmed = false): ZhaiyiAura | null {
        this.auraTick = tick;
        this.auraSuppressed = charmed;
        if (!this.auraActive) { this.auraContacts.clear(); return null; }
        const inside = new Set<number>(), hurt: Enemy[] = [];
        const skill = HERO_SKILLS.zhaiyi, clock = this.skillClock;
        let boosted = false;
        if (clock && tick >= this.nextAuraRollAt) {
            const nearby = targets.find(({ enemy, at }) => enemy.hp > 0 &&
                Math.hypot(at.x - this.position.x, at.y - this.position.y) <= this.baseAuraRadius * (1 + this.auraBonus / 100) * (this.teamBoost?.at(tick).range ?? 1));
            if (nearby) {
                const { enemy } = nearby;
                boosted = appearanceSeed(AURA_BOOST_SEED, enemy.appearanceSeed, enemy.seq, tick) % 100 < skill.auraChance;
                if (boosted) {
                    this.auraBoostedUntil = tick + clock(skill.auraDuration);
                    this.nextAuraRollAt = this.auraBoostedUntil + clock(skill.auraCooldown);
                } else this.nextAuraRollAt = tick + clock(skill.auraRollInterval);
            }
        }
        const interval = clock ? clock(skill.auraRollInterval) : ticks(C.aura.seconds * (straightHeroEffects(this.intense)?.auraCadence ?? 1));
        const percent = clock ? skill.auraDamagePercent * (this.auraBoosted ? 1 + skill.auraDamageBonus / 100 : 1)
            : straightHeroEffects(this.intense)?.auraPercent ?? C.aura.percent;
        for (const { enemy, at } of targets) {
            if (enemy.hp <= 0 || Math.hypot(at.x - this.position.x, at.y - this.position.y) > this.auraRadius) continue;
            inside.add(enemy.seq);
            const elapsed = (this.auraContacts.get(enemy.seq) ?? 0) + 1;
            this.auraContacts.set(enemy.seq, elapsed);
            if (elapsed % interval !== 0) continue;
            // 按累计百分比取整，让小数伤害在后续跳伤补齐。
            const pulses = elapsed / interval, amount = boostedHeroDamage(enemy.maxHp * percent / 100, this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT);
            const damage = Math.floor(pulses * amount) - Math.floor((pulses - 1) * amount);
            if (damage) { enemy.hp -= damage; hurt.push({ ...enemy }); }
        }
        for (const seq of this.auraContacts.keys()) if (!inside.has(seq)) this.auraContacts.delete(seq);
        return hurt.length || boosted ? { type: "zhaiyiAura", at: { ...this.position }, hurt, ...(boosted ? { boosted: true } : {}) } : null;
    }

    private strike(tick: number, targets: readonly HeroTarget[]): ZhaiyiHit {
        const { x, y } = this.position;
        const target = targets.find(({ enemy, at }) => enemy.seq === this.targetSeq && enemy.hp > 0 &&
            Math.hypot(at.x - x, at.y - y) <= C.hitRange * (this.action?.zhaiyiReach ?? 1) * this.attackBoost.range);
        const event: ZhaiyiHit = { type: "zhaiyiHit", at: { x, y }, hurt: [], tick, direction: this.direction, weakened: false };
        if (!target) return event;
        const enemy = target.enemy;
        enemy.hp -= boostedHeroDamage(this.damage, this.attackBoost);
        const skill = HERO_SKILLS.zhaiyi;
        const chance = this.skillClock ? skill.weaknessChance : straightHeroEffects(this.intense)?.weaknessChance ?? C.weakness.chancePercent;
        if (enemy.hp > 0 && appearanceSeed(WEAKNESS_SEED, enemy.appearanceSeed, enemy.seq, tick) % 100 < chance) {
            enemy.zhaiyiWeakness = this.skillClock ? { until: tick + this.skillClock(skill.weaknessDuration),
                percent: ENEMIES[enemy.kind].boss ? C.weakness.bossPercent : skill.weaknessPercent }
                : { until: tick + ticks(C.weakness.seconds) };
            const capped = Math.min(enemy.hp, effectiveEnemyMaxHp(enemy, tick));
            if (enemy.groupStartHp !== undefined) enemy.groupStartHp -= enemy.hp - capped;
            enemy.hp = capped;
            event.weakened = true;
        }
        event.hurt.push({ ...enemy });
        return event;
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
        this.walkDistance += Math.hypot(this.position.x - before.x, this.position.y - before.y);
        this.direction = walkDirection(this.position.x - before.x, this.position.y - before.y, this.direction);
        this.motion = "walk";
        return reached;
    }
}
