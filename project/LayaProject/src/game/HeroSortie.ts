import { boostedHeroDamage, BASE_HERO_COMBAT, type HeroAttackBoost, type HeroAttackBoostSource } from "./HeroDance";
import { walkDirection } from "../view/WalkDirection";
import type { FieldContact, FieldOrder } from "./HeroScheduler";
import { HERO_TUNING } from "../config/ZhaoHeroConfig";
import { heroBaseDamage } from "../config/HeroTeamConfig";
import { cappedZhizhuoWhirl, ExtendedHeroSortie, HERO, SLOWER_HERO_SORTIE, SONGLEI, ZHIZHUO_WHIRL, ZhizhuoWhirlRules } from "../config/HeroConfig";
import { HERO_SKILLS, type HeroSkillClock } from "../config/HeroSkillConfig";
import { heroPressureAction, straightHeroDamage, straightHeroEffects, usesSustainedCombat, type HeroCombatMode, type WaveRhythm } from "../config/DefenseConfig";
import { ENEMIES } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import { legacyRoad, type BattleRoad, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import { enemyPower } from "./Growth";
import { waveDifficulty } from "./WaveDifficulty";
import { appearanceSeed } from "./EnemySeed";
import { SeededRandom } from "./SeededRandom";
import { zhaoAirborne } from "./DeliverySortie";
import type { GameState } from "./GameState";
import type { HeroTour } from "./HeroTeam";

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
type Phase = "sortie" | "returning" | "resting";
type Motion = "idle" | "walk" | "attack" | "whirl";
export type HeroTarget = { enemy: Enemy; at: RoadPoint };
export type HeroHit = { at: RoadPoint; hurt: Enemy[]; strike: 0 | 1; direction: Direction; electric?: true; electricChain?: RoadPoint[] };
export type ZhizhuoWhirlEvent = { type: "zhizhuoWhirl"; phase: "start" | "pulse"; at: RoadPoint; hurt: Enemy[]; tick: number };

const FOOTPRINT = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
/** 独立战斗随机域，同一夜读档重试可复演，调整抽样不影响村民或敌阵。 */
const PARALYSIS_SEED = 0x50415241;
/** 双瓶旋风只用自己的种子重演，每次完成有效挥击独立抽取。 */
const WHIRL_SEED = 0x57484952;
const DIRECTIONS: Record<Direction, RoadPoint> = {
    UP: { x: 0, y: -1 }, DOWN: { x: 0, y: 1 }, LEFT: { x: -1, y: 0 }, RIGHT: { x: 1, y: 0 }
};
/** 村委会预览与战斗快照共用单击伤害，保留已开打的旧夜成长算法。 */
export function heroStrikeDamage(day: number, rhythm: WaveRhythm | undefined, solo = true, electric = false, balanced = true) {
    if (usesSustainedCombat(rhythm)) return heroBaseDamage(electric ? SONGLEI.actorId : HERO.actorId, rhythm);
    return Math.floor((electric ? (balanced ? HERO_TUNING.electric : SONGLEI.damage) : solo ? (balanced ? HERO_TUNING.bottle : HERO.duel.bottleDamage) : HERO.bottleDamage) *
        (rhythm === undefined ? enemyPower(day) : waveDifficulty(day, rhythm).health) * straightHeroDamage(day, rhythm));
}

export function paralyzed(enemy: Enemy, tick: number) {
    return enemy.paralyzedUntil !== undefined && tick < enemy.paralyzedUntil;
}

/** 村委会与招募事务复用同一门槛。 */
export function songLeiRecruitmentReason(state: GameState) {
    const { waves, coins } = SONGLEI.recruitment;
    if (state.songLeiUnlocked) return `${SONGLEI.name}已加入`;
    if (state.completed < waves) return `守住 ${waves} 波后可招募`;
    if (state.coins < coins) return "尔币不足";
    return null;
}

/** Per-battle outing. Progress after the opening snapshot stays inside simulation, like the patrol. */
export class HeroSortie {
    basicOnly = false;
    teamBoost?: HeroAttackBoostSource;
    private attackBoost: HeroAttackBoost = BASE_HERO_COMBAT;
    readonly position: RoadPoint = { ...HERO.restPoint };
    direction: Direction = "UP";
    phase: Phase = "sortie";
    motion: Motion = "idle";
    motionSeconds = 0;
    /** 智卓、宋磊及其分身共用的步态里程。只计沿路实际走过的路程，传送、停招和转身不增加步数。 */
    walkDistance = 0;
    private phaseEndsAt: number;
    private readonly sortieTicks: number;
    private readonly restTicks: number;
    private readonly baseFieldSpeed: number;
    fieldMoveScale = 1;
    get fieldSpeed() { return this.baseFieldSpeed * this.fieldMoveScale; }
    private readonly returnSpeed: number;
    private readonly walkTempo: number;
    private readonly attackTicks: number;
    private readonly strikeTicks: number[];
    private readonly reach: number;
    private lockedTarget: number | null = null;
    private attackAt: number | null = null;
    private nextAttackAt = 0;
    private started: boolean;
    extendWhirl(scale: number) { if (this.whirl) this.whirl.radius *= scale; }
    addChainChance(amount: number) { this.chainChance += amount; }
    private readonly whirl?: { duration: number; pulse: number; cooldown: number; radius: number; rules: ZhizhuoWhirlRules;
        random: SeededRandom; hitEnemies?: Set<number> };
    private whirlAt: number | null = null;
    private whirlReadyAt = 0;
    private hitThisSwing = false;

    constructor(readonly damage: number, reinforced: boolean, extended?: ExtendedHeroSortie, private readonly solo = false,
        readonly actorId: typeof HERO.actorId | typeof SONGLEI.actorId = HERO.actorId, private readonly team?: HeroTour,
        private readonly road: BattleRoad = legacyRoad, private readonly intense: HeroCombatMode = false, fightScale = 1, movement?: number,
        whirl?: { radiusBonus?: number; pace: number; seed: number; day: number; rules: ZhizhuoWhirlRules },
        private readonly skillClock?: HeroSkillClock, private chainChance: number = HERO_SKILLS.songlei.chance,
        readonly singleParalysis = false, readonly singleStrike = false, uniformWalkSpeed?: number) {
        const pace = extended === SLOWER_HERO_SORTIE ? HERO.slowerPace : 1;
        const legacyMovement = (extended ? HERO.extendedMovementScale : reinforced ? HERO.movementScale : 1) * pace;
        const walk = movement === undefined ? HERO.walkSpeed * legacyMovement : HERO.steadyMovement.walk * movement;
        this.baseFieldSpeed = uniformWalkSpeed ?? (this.electric ? SONGLEI.walkSpeed * (movement ?? 1) : walk);
        this.returnSpeed = uniformWalkSpeed ?? (movement === undefined ? HERO.returnSpeed * legacyMovement : HERO.steadyMovement.return * movement);
        this.sortieTicks = Math.round((team?.fightSeconds ?? (extended ? HERO.extendedSortieSeconds : HERO.sortieSeconds)) * fightScale / RULE.step);
        this.restTicks = Math.round((team?.restSeconds ?? HERO.restSeconds) / RULE.step);
        this.phaseEndsAt = this.sortieTicks;
        this.started = team === undefined;
        this.walkTempo = movement !== undefined ? HERO.steadyMovement.walkTempo : extended ? HERO.extendedWalkTempo * pace : 1;
        const action = heroPressureAction(intense);
        this.reach = action?.meleeReach ?? 1;
        const paceOfAttack = this.electric ? (action?.electricInterval ?? 1)
            : (straightHeroEffects(intense)?.bottleInterval ?? 1);
        this.attackTicks = Math.round((this.electric ? SONGLEI.interval : solo ? HERO.duel.interval : HERO.attackSeconds) * paceOfAttack / RULE.step);
        const strikeFrames = singleStrike ? HERO.strikeFrames.slice(0, 1) : actorId === HERO.actorId && whirl
            ? HERO.strikeFrames.slice(0, ZHIZHUO_WHIRL.strikesPerSwing) : HERO.strikeFrames;
        this.strikeTicks = strikeFrames.map(frame => Math.ceil(this.attackTicks * frame / HERO.attackFrames));
        if (actorId === HERO.actorId && whirl) {
            const toSteps = (seconds: number) => Math.round(seconds * whirl.pace / RULE.step);
            const skill = skillClock ? HERO_SKILLS.zhizhuo : ZHIZHUO_WHIRL;
            const interval = skillClock ? 1 / HERO_SKILLS.zhizhuo.sweepsPerSecond : ZHIZHUO_WHIRL.pulseInterval;
            this.whirl = { duration: toSteps(skill.duration), pulse: toSteps(interval),
                cooldown: toSteps(skill.cooldown), rules: whirl.rules,
                radius: (whirl.rules === ZHIZHUO_WHIRL.rules ? ZHIZHUO_WHIRL.hitRadius :
                    whirl.rules === ZHIZHUO_WHIRL.closeRules ? ZHIZHUO_WHIRL.closeRadius : skill.radius) * (1 + (whirl.radiusBonus ?? 0) / 100),
                hitEnemies: cappedZhizhuoWhirl(whirl.rules) ? new Set() : undefined,
                random: new SeededRandom(appearanceSeed(WHIRL_SEED, whirl.seed, whirl.day)) };
        }
    }

    get electric() { return this.actorId === SONGLEI.actorId; }
    get ready() { return this.started; }

    secondsRemaining(tick: number) {
        return this.phase === "returning" ? 0 : Math.max(0, this.phaseEndsAt - tick) * RULE.step;
    }

    get fieldReadyAt() { return this.nextAttackAt; }
    get fieldSkillReadyAt() { return this.whirl ? this.whirlReadyAt : Infinity; }
    get fieldWhirl() {
        const whirl = this.whirl;
        if (whirl) return { starts: this.whirlAt, pulse: whirl.pulse, duration: whirl.duration, radius: whirl.radius, hitEnemies: whirl.hitEnemies };
    }
    fieldTacticalDamage(enemy: Enemy, _tick: number, boost: HeroAttackBoost, ratio = 1) {
        const tuned = straightHeroEffects(this.intense);
        const damage = !this.electric && this.solo && ENEMIES[enemy.kind].boss
            ? Math.floor(this.damage * HERO.duel.bossMultiplier * (tuned?.bottleBossBoost ?? 1)) : this.damage;
        return boostedHeroDamage(ratio === 1 ? damage : Math.floor(damage * ratio), boost) * (this.whirl ? ZHIZHUO_WHIRL.formerHitsPerSwing : 1);
    }
    get whirlRangeScale() { return this.teamBoost?.at(this.whirlTick).range ?? 1; }
    private whirlTick = 0;
    private get swingTicks() { return Math.round(this.attackTicks / this.attackBoost.attackSpeed); }
    private scaledStrikeTick(offset: number, speed: number) {
        return Math.ceil(offset / speed);
    }
    fieldImpactDelay(tick = 0) { return this.scaledStrikeTick(this.strikeTicks[0], this.teamBoost?.at(tick).attackSpeed ?? 1) * RULE.step; }
    fieldBusy(tick: number) {
        return this.whirlAt !== null || this.canRollWhirl(tick) || this.attackAt !== null && tick < this.attackAt + this.swingTicks;
    }
    fieldContact(tick: number): FieldContact | undefined {
        if (this.attackAt === null) return;
        const at = this.attackAt + (this.strikeTicks.map(offset => this.scaledStrikeTick(offset, this.attackBoost.attackSpeed)).find(offset => this.attackAt! + offset >= tick) ?? -1);
        if (at >= tick) return { seq: this.lockedTarget!, tick: at, origin: this.position, range: (this.electric ? SONGLEI.hitRange : HERO.hitRange) * this.reach * this.attackBoost.range, damage: boostedHeroDamage(this.damage, this.attackBoost), facing: DIRECTIONS[this.direction], sweep: HERO.sweepCos };
    }

    fieldTacticalContact(tick: number): FieldContact | undefined {
        const contact = this.fieldContact(tick);
        if (contact) return { ...contact, boost: this.attackBoost };
    }

    advance(tick: number, targets: readonly HeroTarget[], order?: FieldOrder): HeroHit | ZhizhuoWhirlEvent | null {
        if (order?.charmed) {
            this.attackAt = this.lockedTarget = null;
            if (this.whirlAt !== null) {
                this.whirlAt = null;
                this.whirlReadyAt = tick + this.whirl!.cooldown;
            }
            this.motion = "idle";
            this.motionSeconds = 0;
            return null;
        }
        if (order) this.started = true;
        if (!this.started) {
            if (tick < this.team!.firstTick || !this.team!.rotation.allow("depart", tick)) return null;
            this.started = true;
            this.phaseEndsAt = tick + this.sortieTicks;
        }
        if (this.phase === "resting") {
            if (tick < this.phaseEndsAt || this.team && !this.team.rotation.allow("depart", tick)) return null;
            this.phase = "sortie";
            this.phaseEndsAt = tick + this.sortieTicks;
            this.nextAttackAt = tick;
        }
        if (this.whirlAt !== null) return this.advanceWhirl(tick, targets);
        const whirlChance = this.skillClock ? HERO_SKILLS.zhizhuo.chance : ZHIZHUO_WHIRL.chance;
        if (!this.basicOnly && this.canRollWhirl(tick) && this.whirl!.random.range(100) < whirlChance) {
            this.attackAt = this.lockedTarget = null;
            this.whirl!.hitEnemies?.clear();
            this.whirlAt = this.whirlTick = tick;
            this.motion = "whirl";
            this.motionSeconds = 0;
            return { type: "zhizhuoWhirl", phase: "start", at: { ...this.position }, hurt: [], tick };
        }
        const returnDue = !order && this.phase === "sortie" && tick >= this.phaseEndsAt;
        const finishSwing = this.attackAt === null || tick >= this.attackAt + this.swingTicks;
        if (returnDue && (!this.team || finishSwing && this.team.rotation.allow("return", tick))) {
            this.phase = "returning";
            this.attackAt = null;
        }
        if (this.phase === "returning") {
            const destination = this.position.y < this.road.endY ? this.road.pointAt(this.road.length) : HERO.restPoint;
            if (this.move(destination, this.returnSpeed) && destination === HERO.restPoint) {
                if (!this.team || this.team.rotation.allow("rest", tick)) {
                    this.phase = "resting";
                    this.phaseEndsAt = tick + this.restTicks;
                }
                this.motion = "idle";
                this.motionSeconds = 0;
            }
            return null;
        }
        const speed = this.fieldSpeed;
        if (!order && this.position.y > this.road.endY) {
            this.move(this.road.pointAt(this.road.length), speed);
            return null;
        }
        if (this.attackAt !== null) {
            const elapsed = tick - this.attackAt;
            if (elapsed < this.swingTicks) {
                this.motionSeconds = elapsed * HERO.attackSeconds / this.swingTicks;
                const strike = this.strikeTicks.findIndex(offset => this.scaledStrikeTick(offset, this.attackBoost.attackSpeed) === elapsed);
                if (strike !== 0 && strike !== 1) return null;
                const hit = this.strike(tick, targets, strike);
                if (this.whirl && hit.hurt.length) this.hitThisSwing = true;
                return hit;
            }
            this.attackAt = null;
        }
        // 到期后可以收完当次挥击。若同伴刚开始回门，只站在原处等轮到自己。
        if (order && (this.position.x !== order.at.x || this.position.y !== order.at.y)) {
            this.move(order.at, order.retreat ? this.returnSpeed : speed, order.steady);
            return null;
        }
        const target = order ? order.target : returnDue ? undefined : this.electric ? this.closestToGate(tick, targets) : this.closest(targets);
        if (!target) {
            this.motion = "idle";
            this.motionSeconds = 0;
        } else if (Math.hypot(target.at.x - this.position.x, target.at.y - this.position.y) <= (this.electric ? SONGLEI.windupRange : HERO.windupRange) * this.reach * (this.teamBoost?.at(tick).range ?? 1)) {
            const aim = order?.aim ?? target.at;
            this.face(aim.x - this.position.x, aim.y - this.position.y);
            if (tick < this.nextAttackAt) {
                this.motion = "idle";
                this.motionSeconds = 0;
                return null;
            }
            this.attackBoost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
            this.attackAt = tick;
            this.hitThisSwing = false;
            this.lockedTarget = this.solo || this.electric ? target.enemy.seq : null;
            this.motion = "attack";
            this.motionSeconds = 0;
        } else {
            this.move(target.at, speed);
        }
        return null;
    }

    private canRollWhirl(tick: number) {
        return !!this.whirl && this.hitThisSwing && this.attackAt !== null &&
            tick === this.attackAt + this.swingTicks && tick >= this.whirlReadyAt;
    }

    private advanceWhirl(tick: number, targets: readonly HeroTarget[]): ZhizhuoWhirlEvent | null {
        const whirl = this.whirl!, elapsed = tick - this.whirlAt!;
        this.whirlTick = tick;
        const boost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
        this.motionSeconds = elapsed * RULE.step;
        // 终点先结算最后一圈命中，下一个模拟步才恢复追击或回村。
        if (elapsed >= whirl.duration) {
            this.whirlAt = null;
            this.whirlReadyAt = tick + whirl.cooldown;
        }
        if (elapsed % whirl.pulse !== 0) return null;
        const inRange = targets.filter(({ enemy }) => enemy.hp > 0 && !zhaoAirborne(enemy, tick))
            .map(({ enemy, at }) => ({ enemy, distance: Math.hypot(at.x - this.position.x, at.y - this.position.y) }))
            .filter(({ distance }) => distance <= whirl.radius * boost.range)
            .sort((a, b) => a.distance - b.distance || a.enemy.seq - b.enemy.seq);
        if (whirl.rules === ZHIZHUO_WHIRL.legacyRules) inRange.length = Math.min(inRange.length, ZHIZHUO_WHIRL.legacyTargets);
        const hitEnemies = whirl.hitEnemies;
        const chosen = hitEnemies ? inRange.filter(({ enemy }) => {
            if (hitEnemies.has(enemy.seq)) return true;
            if (hitEnemies.size >= ZHIZHUO_WHIRL.castTargets) return false;
            hitEnemies.add(enemy.seq);
            return true;
        }) : inRange;
        const hurt = chosen.map(({ enemy }) => {
            const boss = ENEMIES[enemy.kind].boss
                ? HERO.duel.bossMultiplier * (straightHeroEffects(this.intense)?.bottleBossBoost ?? 1) : 1;
            enemy.hp -= Math.floor(boostedHeroDamage(this.damage, boost) * ZHIZHUO_WHIRL.damageMultiplier * boss);
            return { ...enemy };
        });
        return { type: "zhizhuoWhirl", phase: "pulse", at: { ...this.position }, hurt, tick };
    }

    private closestToGate(tick: number, targets: readonly HeroTarget[]) {
        let best: HeroTarget | undefined;
        for (const target of targets) {
            const { enemy } = target;
            if (enemy.hp <= 0 || paralyzed(enemy, tick)) continue;
            if (!best || enemy.progress > best.enemy.progress ||
                enemy.progress === best.enemy.progress && enemy.seq < best.enemy.seq) best = target;
        }
        return best;
    }

    private closest(targets: readonly HeroTarget[]) {
        let best: HeroTarget | undefined;
        let bestDistance = Infinity;
        let bestIsBoss = false;
        for (const target of targets) {
            const { enemy, at } = target;
            if (enemy.hp <= 0) continue;
            const distance = Math.hypot(at.x - this.position.x, at.y - this.position.y);
            const boss = this.solo && distance <= HERO.windupRange && ENEMIES[enemy.kind].boss;
            if (boss !== bestIsBoss ? boss : distance < bestDistance || distance === bestDistance && best && enemy.seq < best.enemy.seq) {
                best = target;
                bestDistance = distance;
                bestIsBoss = boss;
            }
        }
        return best;
    }

    private strike(tick: number, targets: readonly HeroTarget[], strike: 0 | 1): HeroHit {
        const forward = DIRECTIONS[this.direction], near: { target: HeroTarget; distance: number }[] = [];
        const action = heroPressureAction(this.intense);
        const lockTarget = this.singleParalysis || !action && (this.solo || this.electric);
        for (const target of targets) {
            if (target.enemy.hp <= 0 || lockTarget && target.enemy.seq !== this.lockedTarget) continue;
            if (this.electric && paralyzed(target.enemy, tick)) continue;
            const dx = target.at.x - this.position.x, dy = target.at.y - this.position.y;
            const distance = Math.hypot(dx, dy);
            if (distance <= (this.electric ? SONGLEI.hitRange : HERO.hitRange) * this.reach * this.attackBoost.range && dx * forward.x + dy * forward.y >= distance * HERO.sweepCos)
                near.push({ target, distance });
        }
        near.sort((a, b) => a.distance - b.distance || a.target.enemy.seq - b.target.enemy.seq);
        const primary = near.find(hit => hit.target.enemy.seq === this.lockedTarget) ?? near[0];
        const chosen = action && primary && !this.singleParalysis ? [primary, ...near.filter(hit => hit !== primary).slice(0, action.meleeSideTargets)]
            : near.slice(0, this.solo || this.electric ? 1 : HERO.targetsPerBottle);
        const tuned = straightHeroEffects(this.intense);
        const hurt = chosen.map(({ target: { enemy } }, index) => {
            const boss = (this.solo || this.electric) && ENEMIES[enemy.kind].boss;
            enemy.hp -= this.fieldTacticalDamage(enemy, tick, this.attackBoost, action && index > 0 ? action.meleeSideDamage : 1);
            const chance = tuned?.paralysisChance ?? SONGLEI.paralysis.chancePercent;
            if (!this.basicOnly && !this.skillClock && this.electric && index === 0 && enemy.hp > 0 &&
                (!this.singleParalysis || enemy.paralyzedUntil === undefined) &&
                appearanceSeed(PARALYSIS_SEED, enemy.appearanceSeed, enemy.seq, tick, strike) % 100 < chance) {
                enemy.paralyzedUntil = tick + Math.round((boss ? SONGLEI.paralysis.bossSeconds : SONGLEI.paralysis.seconds) / RULE.step);
                this.nextAttackAt = this.attackAt! + this.swingTicks;
                this.attackAt = null;
            }
            return { ...enemy };
        });
        const electricChain = !this.basicOnly && this.electric && this.skillClock && chosen[0]
            ? this.chainParalysis(chosen[0].target, targets, tick, strike, this.skillClock) : undefined;
        if (electricChain) {
            // 麻痹发生在普通伤害之后，补齐事件中的状态供受击表现读取。
            hurt[0].paralyzedUntil = chosen[0].target.enemy.paralyzedUntil;
        }
        return this.electric ? { at: { ...this.position }, hurt, strike, direction: this.direction, electric: true, electricChain }
            : { at: { ...this.position }, hurt, strike, direction: this.direction };
    }

    private chainParalysis(primary: HeroTarget, targets: readonly HeroTarget[], tick: number, strike: number, clock: HeroSkillClock) {
        const { enemy, at } = primary;
        const skill = HERO_SKILLS.songlei, boss = ENEMIES[enemy.kind].boss;
        // 成功麻痹后的到期字段留在当前怪物身上，恢复移动后它仍可被普攻。
        if (enemy.hp <= 0 || zhaoAirborne(enemy, tick) || tick < (enemy.hardControlReadyAt ?? 0) ||
            this.singleParalysis && enemy.paralyzedUntil !== undefined ||
            appearanceSeed(PARALYSIS_SEED, enemy.appearanceSeed, enemy.seq, tick, strike) % 100 >= this.chainChance) return;
        enemy.paralyzedUntil = tick + clock(boss ? skill.bossDuration : skill.duration);
        if (boss) enemy.hardControlReadyAt = enemy.paralyzedUntil + clock(HERO_SKILLS.bossControlRecovery);
        if (this.singleParalysis) return [at];
        const chain = targets.filter(target => target.enemy !== enemy && target.enemy.hp > 0 && !ENEMIES[target.enemy.kind].boss &&
            !paralyzed(target.enemy, tick) && !zhaoAirborne(target.enemy, tick))
            .map(target => ({ target, distance: Math.hypot(target.at.x - at.x, target.at.y - at.y) }))
            .filter(target => target.distance <= skill.chainRadius * this.attackBoost.range)
            .sort((a, b) => a.distance - b.distance || a.target.enemy.seq - b.target.enemy.seq)
            .slice(0, skill.chainTargets);
        return [at, ...chain.map(({ target }) => {
            target.enemy.paralyzedUntil = tick + clock(skill.chainDuration);
            return target.at;
        })];
    }

    private move(goal: RoadPoint, speed: number, steady = false): boolean {
        const previous = { ...this.position };
        const dx = goal.x - previous.x, dy = goal.y - previous.y, distance = Math.hypot(dx, dy);
        const step = speed * RULE.step, reached = distance <= step;
        this.position.x = reached ? goal.x : previous.x + dx / distance * step;
        this.position.y = reached ? goal.y : previous.y + dy / distance * step;
        if (this.position.y <= this.road.endY) {
            const { left, right } = this.road.roadFootprintBounds(this.position.y, FOOTPRINT);
            this.position.x = Math.max(left, Math.min(right, this.position.x));
        }
        this.walkDistance += Math.hypot(this.position.x - previous.x, this.position.y - previous.y);
        if (steady) this.direction = walkDirection(this.position.x - previous.x, this.position.y - previous.y, this.direction);
        else this.face(this.position.x - previous.x, this.position.y - previous.y);
        this.motionSeconds = this.motion === "walk" ? this.motionSeconds + RULE.step * this.walkTempo : 0;
        this.motion = "walk";
        return reached;
    }

    private face(dx: number, dy: number) {
        if (dx === 0 && dy === 0) return;
        this.direction = Math.abs(dx) > Math.abs(dy) ? dx < 0 ? "LEFT" : "RIGHT" : dy < 0 ? "UP" : "DOWN";
    }
}
