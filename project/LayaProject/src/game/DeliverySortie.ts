import { boostedHeroDamage, BASE_HERO_COMBAT, type HeroAttackBoost, type HeroAttackBoostSource } from "./HeroDance";
import { walkDirection } from "../view/VillagerAppearance";
import type { FieldContact, FieldOrder } from "./HeroScheduler";
import { HERO_TUNING, ZHAO, ZHAO_SLOW_RETURN, ZHAO_OUTLET_RETURN, type ZhaoReturnMode } from "../config/ZhaoHeroConfig";
import { heroBaseDamage } from "../config/HeroTeamConfig";
import { ENEMIES } from "../config/EnemyConfig";
import { DELIVERY_EXPRESS, DELIVERY_HERO as C, DELIVERY_PATROL_HUNT, DELIVERY_ROAD_CENTER_PARKING, type DeliveryParkingRule } from "../config/DeliveryHeroConfig";
import { RULE } from "../config/RuleConfig";
import { WAVE_RHYTHM, heroPressureAction, straightHeroDamage, straightHeroEffects, usesSustainedCombat, type HeroCombatMode, type WaveRhythm } from "../config/DefenseConfig";
import type { Enemy } from "./BattleSimulation";
import type { HeroTarget } from "./HeroSortie";
import { enemyPoint, legacyRoad, type BattleRoad, type RoadPoint } from "./BattleRoad";
import { enemyPower } from "./Growth";
import { HERO } from "../config/HeroConfig";
import { HERO_SKILLS, type HeroSkillClock } from "../config/HeroSkillConfig";
import { waveDifficulty } from "./WaveDifficulty";
import type { GameState } from "./GameState";
import { appearanceSeed } from "./EnemySeed";
import type { HeroTour } from "./HeroTeam";

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
type Phase = "ridingOut" | "fighting" | "walkingBack" | "ridingBack" | "resting";
type Side = -1 | 1;
export type DeliveryFlight = { at: RoadPoint; from: RoadPoint; seq: number; start: number; landing: number; direction: Direction; boost?: HeroAttackBoost };
export type DeliveryEvent =
    { type: "deliveryThrow"; flight: DeliveryFlight } |
    { type: "deliveryHit"; at: RoadPoint; hurt: Enemy[]; direction: Direction; radius: number; rush?: true; express?: true };

export type ZhaoEvent =
    { type: "zhaoLaunch"; flight: DeliveryFlight } |
    { type: "zhaoHit"; at: RoadPoint; hurt: Enemy[]; tick: number } |
    { type: "zhaoFall"; at: RoadPoint; hurt: Enemy[]; tick: number };

export function zhaoAirborne(enemy: Enemy, tick: number) {
    return !!enemy.zhaoLift && tick < enemy.zhaoLift.until;
}

/** 起飞和下降保持道路进度，只有中间的高处平移阶段推进。旧胜负快照沿用整段平移。 */
export function zhaoReturnProgress(lift: NonNullable<Enemy["zhaoLift"]>, tick: number) {
    const { route, start, until } = lift;
    const travelStart = route!.stages?.riseEnd ?? start;
    const travelEnd = route!.stages?.descentAt ?? until;
    const t = Math.max(0, Math.min(1, (tick - travelStart) / (travelEnd - travelStart)));
    const eased = t * t * (3 - 2 * t);
    return route!.from + (route!.to - route!.from) * eased;
}

const ticks = (seconds: number) => Math.ceil(seconds / RULE.step);
/** 车位与村门内侧转弯点分开，先横移再通过中央门洞。 */
const home = C.garage, turn = HERO.restPoint;
const P = C.patrol;
const HUNT = C.hunt;
/** 本地选敌只用战斗步做抽样，读回同一夜仍可复演，不影响村庄随机状态。 */
const HUNT_DIRECTION_SEED = 0x44544854;
/** 升空使用独立随机域，读回同一夜时由敌人与战斗步复演。 */
const ZHAO_LIFT_SEED = 0x5a48414f;
/** 加急爆包用自己的随机域，不推进普通投掷、选路或刷怪的随机数。 */
const DELIVERY_RUSH_SEED = 0x44525553;

function roadside(road: BattleRoad, y: number, side: Side | 0): RoadPoint {
    const { left, right } = road.roadFootprintBounds(y, { halfWidth: 0, back: 0, front: 0 });
    return { x: side < 0 ? left - P.shoulder : side > 0 ? right + P.shoulder : (left + right) / 2, y };
}

function huntLane(road: BattleRoad, y: number, side: Side | 0): RoadPoint {
    const { left, right } = road.roadFootprintBounds(y, { halfWidth: 0, back: 0, front: 0 });
    const spread = Math.min(1, (road.endY - y) / HUNT.gateMergeDistance);
    return { x: (left + right) / 2 + (right - left) * HUNT.laneOffset * spread * side, y };
}

export function deliveryEnemySlow(enemy: Pick<Enemy, "deliverySlowUntil" | "deliveryRushSlowUntil">, tick: number) {
    if (tick < (enemy.deliveryRushSlowUntil ?? 0)) return HERO_SKILLS.delivery.slowPercent / 100;
    return enemy.deliverySlowUntil !== undefined && tick < enemy.deliverySlowUntil ? P.slow : 0;
}

export function deliveryDamage(day: number, rhythm: WaveRhythm | undefined, solo = true, balanced = true) {
    if (usesSustainedCombat(rhythm)) return heroBaseDamage(C.actorId, rhythm);
    return Math.floor((solo ? (balanced ? HERO_TUNING.delivery : C.solo.damage) : C.damage) *
        (rhythm === undefined ? enemyPower(day) : waveDifficulty(day, rhythm).health) * straightHeroDamage(day, rhythm));
}

export function zhaoDamage(day: number, rhythm: WaveRhythm | undefined) {
    if (usesSustainedCombat(rhythm)) return heroBaseDamage(ZHAO.actorId, rhythm);
    return Math.floor(ZHAO.damage * (rhythm === undefined ? enemyPower(day) : waveDifficulty(day, rhythm).health) *
        straightHeroDamage(day, rhythm));
}

export function zhaoRecruitmentReason(state: GameState) {
    const { waves, coins } = ZHAO.recruitment;
    if (state.zhaoUnlocked) return `${ZHAO.name}已加入`;
    if (state.completed < waves) return `守住 ${waves} 波后可招募`;
    if (state.coins < coins) return "尔币不足";
    return null;
}

/** 同一招募条件供村委会按钮和事务提交前复核。 */
export function deliveryRecruitmentReason(state: GameState) {
    const { waves, coins } = C.recruitment;
    if (state.deliveryUnlocked) return `${C.name}已加入`;
    if (state.completed < waves) return `守住 ${waves} 波后可招募`;
    if (state.coins < coins) return "尔币不足";
    return null;
}

export class DeliverySortie {
    teamBoost?: HeroAttackBoostSource;
    fieldMoveScale = 1;
    private attackBoost: HeroAttackBoost = BASE_HERO_COMBAT;
    readonly position: RoadPoint;
    private parkedAt: RoadPoint;
    private parkedForNight = false;
    private readonly mouth: RoadPoint;
    private readonly roadHead: RoadPoint;
    private side: Side = -1;
    private chosen = false;
    private merged = false;
    private lap = 0;
    private nextLook = 0;
    private footGoal = 0;
    walking = false;
    walkDistance = 0;
    phase: Phase = "ridingOut";
    direction: Direction = "UP";
    private phaseAt = 0;
    attackAt: number | null = null;
    flight: DeliveryFlight | null = null;
    private nextAttack = 0;
    private aimedEnemy: number | null = null;
    private readonly start: RoadPoint;
    private lastThrowDirection?: Direction;

    readonly rules: { fightSeconds: number; restSeconds: number; range: number; intervalSeconds: number;
        radius: number; splashTargets: number; splashRatio: number };
    readonly roaming: boolean;
    readonly hunting: boolean;
    private started: boolean;
    private readonly flightTime: number;
    private rushReadyAt = 0;

    constructor(readonly damage: number, solo = true, patrol?: boolean | typeof DELIVERY_PATROL_HUNT,
        readonly gravity = false, private readonly returnMode?: ZhaoReturnMode, private readonly team?: HeroTour,
        private readonly road: BattleRoad = legacyRoad, private readonly intense: HeroCombatMode = false, fightScale = 1,
        private readonly parkOnce = false, private readonly movement = 1, private readonly skillClock?: HeroSkillClock,
        private readonly uniformWalkSpeed?: number, readonly deliveryExpress = false, parkingRule?: DeliveryParkingRule,
        startsAtGate = false) {
        this.mouth = road.pointAt(road.length);
        this.roadHead = road.pointAt(0);
        const stop = road.pointAt(road.length - C.parkingLead);
        if (parkingRule === DELIVERY_ROAD_CENTER_PARKING) this.parkedAt = stop;
        else {
            const edge = road.roadFootprintBounds(stop.y, { halfWidth: 0, back: 0, front: 0 });
            this.parkedAt = { x: edge.left - C.roadShoulder, y: stop.y };
        }
        if (parkingRule) this.fieldArrivalAt = this.parkedAt;
        const base = gravity ? { ...C.solo, ...ZHAO } : solo ? C.solo : C;
        const tuned = straightHeroEffects(intense), action = heroPressureAction(intense);
        const rules = tuned && !gravity ? { ...base, splashTargets: base.splashTargets + tuned.deliveryExtraTargets,
            splashRatio: tuned.deliverySplashRatio } : base;
        this.rules = { ...rules, intervalSeconds: rules.intervalSeconds * (action ? gravity ? action.zhaoInterval : action.deliveryInterval : 1),
            radius: rules.radius * (!gravity && action ? action.deliveryRadius : 1) * (deliveryExpress ? DELIVERY_EXPRESS.radiusScale : 1),
            fightSeconds: (team?.fightSeconds ?? rules.fightSeconds) * fightScale,
            restSeconds: team?.restSeconds ?? rules.restSeconds };
        this.start = startsAtGate ? this.mouth : gravity ? { x: turn.x, y: home.y } : home;
        this.position = { ...this.start };
        this.flightTime = gravity ? ZHAO.flightSeconds : intense === WAVE_RHYTHM.cardTuned ? C.cardFlightSeconds : C.flightSeconds;
        this.roaming = Boolean(patrol);
        this.hunting = patrol === DELIVERY_PATROL_HUNT;
        this.started = team === undefined;
    }

    get returnToSpawn() { return this.returnMode !== undefined; }
    get ready() { return this.started; }

    get parked(): Readonly<RoadPoint> { return this.parkedAt; }
    /** 车位贯穿整夜，供骑行调度和图腾选点共用。 */
    readonly fieldArrivalAt?: RoadPoint;
    get fixedParking(): Readonly<RoadPoint> | undefined { return this.parkedForNight ? this.parkedAt : undefined; }
    get needsTargets() {
        return this.phase === "fighting" || this.roaming && this.phase === "ridingOut" && !this.chosen;
    }

    get atGate() {
        return this.ready && this.phase !== "resting" && Math.abs(this.position.y - HERO.gateY) <= HERO.gateTriggerDistance &&
            (!this.roaming || Math.abs(this.position.x - turn.x) <= P.gateHalfWidth);
    }

    private enter(phase: Phase, tick: number) {
        this.phase = phase;
        this.phaseAt = tick;
        if (phase === "fighting") {
            this.nextAttack = tick;
            this.nextLook = tick;
            this.footGoal = this.parked.y;
        }
    }

    get fieldSpeed() { return (this.uniformWalkSpeed ?? (this.gravity ? P.rideSpeed : P.walkSpeed) * this.movement) * this.fieldMoveScale; }
    get fieldReadyAt() { return this.nextAttack; }
    get fieldSkillReadyAt() { return this.rushReadyAt; }
    get fieldReleaseDelay() { return ticks(this.gravity ? ZHAO.windupSeconds : C.windupSeconds); }
    fieldImpactDelay() { return (ticks(this.gravity ? ZHAO.windupSeconds : C.windupSeconds) + ticks(this.flightTime)) * RULE.step; }
    fieldBusy(_tick: number) { return this.attackAt !== null || this.flight !== null; }
    fieldContact(tick: number): FieldContact | undefined {
        const f = this.flight;
        if (f && f.landing >= tick) return { seq: f.seq, tick: f.landing, point: this.gravity ? undefined : f.at,
            range: C.directTolerance * (f.boost?.range ?? 1), damage: boostedHeroDamage(this.damage, f.boost ?? BASE_HERO_COMBAT) };
    }

    fieldTacticalContact(tick: number): FieldContact | undefined {
        const released = this.fieldContact(tick);
        if (released) return released;
        if (this.attackAt === null || this.aimedEnemy === null) return;
        const release = this.attackAt + this.fieldReleaseDelay;
        if (tick <= release) return { seq: this.aimedEnemy, release, tick: release + ticks(this.flightTime), origin: this.position,
            range: C.directTolerance * this.attackBoost.range, damage: boostedHeroDamage(this.damage, this.attackBoost), boost: this.attackBoost };
    }

    fieldAim(enemy: HeroTarget["enemy"], at: RoadPoint, slow: number): RoadPoint {
        const aheadProgress = Math.min(this.road.length, enemy.progress + enemy.speed * this.flightTime * C.lead * (1 - slow));
        if (this.roaming) return enemyPoint({ ...enemy, progress: aheadProgress });
        const ahead = this.road.pointAt(aheadProgress), now = this.road.pointAt(enemy.progress);
        return { x: at.x + ahead.x - now.x, y: at.y + ahead.y - now.y };
    }

    advance(tick: number, candidates: readonly HeroTarget[], order?: FieldOrder): DeliveryEvent | ZhaoEvent | null {
        if (order?.charmed) {
            this.walking = false;
            this.attackAt = null;
            if (!this.flight || tick < this.flight.landing) return null;
            const flight = this.flight;
            this.flight = null;
            return this.land(flight, this.gravity ? candidates.filter(({ enemy }) => !zhaoAirborne(enemy, tick)) : candidates, tick);
        }
        if (order) {
            this.started = true;
            if (!this.fieldBusy(tick)) {
                const before = { ...this.position };
                // 第一条步行指令到来时，车留在大王尚未迈步的下车点。
                if (this.parkOnce && !this.parkedForNight && !order.travel) {
                    this.parkedAt = before;
                    this.parkedForNight = true;
                }
                const riding = order.travel && !order.returningFromTeleport && !this.parkedForNight;
                this.phase = riding ? order.retreat ? "ridingBack" : "ridingOut" : "fighting";
                this.walking = false;
                if (this.position.x !== order.at.x || this.position.y !== order.at.y) {
                    this.move(order.at, riding || this.gravity ? P.rideSpeed : P.walkSpeed, order.steady);
                    this.walkDistance += Math.hypot(this.position.x - before.x, this.position.y - before.y);
                    this.walking = true;
                    return null;
                }
                if (order.retreat && !this.parkedForNight) this.parkedAt = { ...this.position };
                if (!order.target || tick < this.nextAttack || !this.inReach(order.target, this.teamBoost?.at(tick).range ?? 1)) return null;
                if (!this.parkedForNight) this.parkedAt = { ...this.position };
            }
        }
        if (!this.started) {
            if (tick < this.team!.firstTick || !this.team!.rotation.allow("depart", tick)) return null;
            this.started = true;
            this.phaseAt = tick;
        }
        const targets = this.gravity ? candidates.filter(({ enemy }) => !zhaoAirborne(enemy, tick)) : candidates;
        const windup = this.gravity ? ZHAO.windupSeconds : C.windupSeconds;
        const flightTime = this.flightTime;
        this.walking = false;
        if (this.flight && tick >= this.flight.landing) {
            const flight = this.flight;
            this.flight = null;
            return this.land(flight, targets, tick);
        }
        const elapsed = tick - this.phaseAt;
        switch (this.phase) {
            case "resting":
                if (elapsed >= ticks(this.rules.restSeconds) && (!this.team || this.team.rotation.allow("depart", tick))) {
                    this.chosen = this.merged = false;
                    if (this.hunting) this.side = this.side === -1 ? 1 : -1;
                    this.enter("ridingOut", tick);
                }
                break;
            case "ridingOut": {
                if (this.position.y === turn.y && this.position.x !== turn.x) this.ride(turn);
                else if (this.position.y > this.mouth.y) this.ride(this.mouth);
                else if (this.hunting) {
                    if (targets.some(t => this.inReach(t))) {
                        this.parkedAt = { ...this.position };
                        this.enter("fighting", tick);
                    } else this.followRoad(this.roadHead.y, this.side, P.rideSpeed);
                } else {
                    if (this.roaming && !this.chosen) this.chooseParking(targets);
                    if (this.roaming && this.position.y !== this.parked.y) this.followRoad(this.parked.y, 0, P.rideSpeed);
                    else if (this.ride(this.parked)) this.enter("fighting", tick);
                }
                break;
            }
            case "fighting": {
                if (!order && elapsed >= ticks(this.rules.fightSeconds)) {
                    this.attackAt = null;
                    if (!this.team || this.team.rotation.allow("return", tick))
                        this.enter(this.roaming && !this.gravity ? "walkingBack" : "ridingBack", tick);
                    break;
                }
                if (this.flight) break;
                if (!order && this.hunting && this.position.y !== this.footGoal) {
                    this.walk(this.footGoal);
                    break;
                }
                if (this.attackAt === null) {
                    if (tick >= this.nextAttack && (order || elapsed + ticks(windup) + ticks(flightTime) < ticks(this.rules.fightSeconds))) {
                        const target = order ? order.target : this.hunting ? this.huntTarget(targets, tick) : this.target(targets);
                        if (target) {
                            this.face(target.at.x - this.position.x, target.at.y - this.position.y);
                            this.aimedEnemy = target.enemy.seq;
                            this.attackAt = tick;
                            this.attackBoost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
                            break;
                        }
                    }
                    if (order) break;
                    if (this.hunting) {
                        if (!targets.some(t => this.inReach(t))) this.walk(this.roadHead.y);
                        this.footGoal = this.position.y;
                    } else if (this.roaming) this.reposition(tick, targets);
                } else if (tick >= this.attackAt + ticks(windup)) {
                    const target = order ? targets.find(t => t.enemy.seq === this.aimedEnemy && this.inReach(t, this.attackBoost.range)) : this.hunting
                        ? targets.find(t => t.enemy.seq === this.aimedEnemy && this.inReach(t)) ?? this.huntTarget(targets, tick)
                        : this.target(targets);
                    this.nextAttack = this.attackAt + ticks(this.rules.intervalSeconds / this.attackBoost.attackSpeed);
                    if (!target) { this.attackAt = null; break; }
                    // 目标继续按落点实时计算，持袋到松手沿用起手时的朝向。
                    this.lastThrowDirection = this.facing(target.at.x - this.position.x, target.at.y - this.position.y);
                    const slow = Math.max(target.enemy.slowTicks > 0 ? target.enemy.slow : 0, deliveryEnemySlow(target.enemy, tick), this.teamBoost?.at(tick).enemySlow ?? 0);
                    const at = order?.deliveryLanding ?? this.fieldAim(target.enemy, target.at, slow);
                    this.flight = { at, from: { ...this.position }, seq: target.enemy.seq, start: tick,
                        landing: tick + ticks(flightTime), direction: this.direction,
                        ...(this.attackBoost === BASE_HERO_COMBAT ? {} : { boost: this.attackBoost }) };
                    return { type: this.gravity ? "zhaoLaunch" : "deliveryThrow", flight: this.flight };
                }
                break;
            }
            case "walkingBack":
                if (this.walk(this.parked.y)) this.enter("ridingBack", tick);
                break;
            case "ridingBack": {
                const returnSide = this.hunting ? this.side === -1 ? 1 : -1 : 0;
                if (this.roaming && !this.merged) {
                    const lane = this.hunting ? huntLane(this.road, this.parked.y, returnSide) : roadside(this.road, this.parked.y, returnSide);
                    this.merged = this.ride(lane);
                    break;
                }
                if (this.roaming && this.position.y < this.mouth.y) {
                    this.followRoad(this.mouth.y, returnSide, P.rideSpeed);
                    break;
                }
                const destination = this.position.y < this.mouth.y ? this.mouth : this.position.y < turn.y ? turn : this.start;
                if (this.ride(destination) && destination === this.start && (!this.team || this.team.rotation.allow("rest", tick)))
                    this.enter("resting", tick);
                break;
            }
        }
        return null;
    }

    private target(targets: readonly HeroTarget[]): HeroTarget | undefined {
        let nearest: HeroTarget | undefined, distance = Infinity;
        for (const t of targets) {
            if (t.enemy.hp <= 0 || t.enemy.progress >= this.road.length) continue;
            const d = Math.hypot(t.at.x - this.position.x, t.at.y - this.position.y);
            if (d <= this.rules.range && (d < distance || d === distance && nearest && t.enemy.seq < nearest.enemy.seq)) {
                nearest = t;
                distance = d;
            }
        }
        return nearest;
    }

    private inReach(t: HeroTarget, range = 1) {
        return t.enemy.hp > 0 && t.enemy.progress < this.road.length &&
            Math.hypot(t.at.x - this.position.x, t.at.y - this.position.y) <= this.rules.range * range;
    }

    private huntTarget(targets: readonly HeroTarget[], tick: number): HeroTarget | undefined {
        const passed: { target: HeroTarget; direction: Direction; distance: number }[] = [];
        const directions = new Map<Direction, { target: HeroTarget; distance: number }>();
        for (const target of targets) {
            if (!this.inReach(target)) continue;
            const dx = target.at.x - this.position.x, dy = target.at.y - this.position.y;
            const direction = this.facing(dx, dy), distance = Math.hypot(dx, dy);
            if (dy > 0) passed.push({ target, direction, distance });
            else {
                const current = directions.get(direction);
                if (!current || distance < current.distance || distance === current.distance && target.enemy.seq < current.target.enemy.seq)
                    directions.set(direction, { target, distance });
            }
        }
        if (passed.length) {
            passed.sort((a, b) => Number(a.direction === this.lastThrowDirection) - Number(b.direction === this.lastThrowDirection) ||
                a.distance - b.distance || a.target.enemy.seq - b.target.enemy.seq);
            return passed[0].target;
        }
        const options = [...directions.keys()].sort();
        if (options.length > 1 && this.lastThrowDirection) {
            const previous = options.indexOf(this.lastThrowDirection);
            if (previous >= 0) options.splice(previous, 1);
        }
        if (options.length) return directions.get(options[appearanceSeed(HUNT_DIRECTION_SEED, tick) % options.length])?.target;
    }

    private land(flight: DeliveryFlight, targets: readonly HeroTarget[], tick: number): DeliveryEvent | ZhaoEvent {
        const boost = flight.boost ?? BASE_HERO_COMBAT;
        const damage = boostedHeroDamage(this.damage, boost);
        this.attackAt = null;
        if (this.hunting) {
            const ahead = this.position.y - HUNT.stepAfterThrow;
            this.footGoal = ahead >= this.roadHead.y ? ahead : this.position.y + HUNT.stepAfterThrow;
        }
        if (this.gravity) {
            const direct = targets.find(({ enemy }) => enemy.seq === flight.seq && enemy.hp > 0 && enemy.progress < this.road.length);
            if (!direct) return { type: "zhaoHit", at: flight.at, hurt: [], tick };
            const { enemy, at } = direct;
            enemy.hp -= damage;
            const tuned = straightHeroEffects(this.intense), action = heroPressureAction(this.intense);
            const skill = HERO_SKILLS.zhao;
            const boss = ENEMIES[enemy.kind].boss;
            const chance = this.skillClock ? boss ? skill.bossChance : skill.chance : tuned?.liftChance ?? ZHAO.lift.chancePercent;
            const fallRatio = tuned?.fallRatio ?? ZHAO.lift.fallRatio;
            const lift = enemy.hp > 0 && (!(action || this.skillClock) || !zhaoAirborne(enemy, tick)) &&
                (!this.skillClock || !boss || tick >= (enemy.hardControlReadyAt ?? 0)) &&
                appearanceSeed(ZHAO_LIFT_SEED, enemy.appearanceSeed, enemy.seq, tick) % 100 < chance;
            if (lift) this.liftEnemy(enemy, tick, fallRatio, damage);
            const hurt = [{ ...enemy }];
            if (action) {
                const { zhaoSplashRadius, zhaoSplashTargets, zhaoSplashDamage } = action;
                const nearby = targets.filter(t => t.enemy !== enemy && t.enemy.hp > 0 && t.enemy.progress < this.road.length)
                    .map(t => ({ enemy: t.enemy, distance: Math.hypot(t.at.x - at.x, t.at.y - at.y) }))
                    .filter(t => t.distance <= zhaoSplashRadius * boost.range).sort((a, b) => a.distance - b.distance || a.enemy.seq - b.enemy.seq);
                let group = lift && !boss && this.skillClock ? skill.extraLiftTargets : 0;
                for (const { enemy: secondary } of nearby.slice(0, zhaoSplashTargets)) {
                    secondary.hp -= Math.floor(damage * zhaoSplashDamage);
                    if (group && secondary.hp > 0 && !ENEMIES[secondary.kind].boss && !zhaoAirborne(secondary, tick)) {
                        this.liftEnemy(secondary, tick, fallRatio, damage);
                        group--;
                    }
                    hurt.push({ ...secondary });
                }
            }
            return { type: "zhaoHit", at, hurt, tick };
        }
        const near = targets.filter(t => t.enemy.hp > 0 && (!this.roaming || t.enemy.progress < this.road.length)).map(target => ({
            target, distance: Math.hypot(target.at.x - flight.at.x, target.at.y - flight.at.y)
        }));
        const skill = HERO_SKILLS.delivery;
        const liveContact = !this.deliveryExpress && this.skillClock && tick >= this.rushReadyAt
            ? near.find(entry => entry.distance <= this.rules.radius * boost.range)?.target.enemy : undefined;
        const legacyRush = liveContact && appearanceSeed(DELIVERY_RUSH_SEED, liveContact.appearanceSeed, liveContact.seq, tick) % 100 < skill.chance;
        const rush = this.deliveryExpress || legacyRush;
        if (legacyRush) this.rushReadyAt = tick + this.skillClock!(skill.cooldown);
        const baseRadius = this.rules.radius * boost.range;
        const radius = legacyRush ? baseRadius * (100 + skill.radiusBonus) / 100 : baseRadius;
        const inside = near.filter(t => t.distance <= radius).sort((a, b) => a.distance - b.distance || a.target.enemy.seq - b.target.enemy.seq);
        const direct = inside.find(t => t.target.enemy.seq === flight.seq && t.distance <= C.directTolerance * boost.range);
        const hit = [...(direct ? [direct] : []), ...inside.filter(t => t !== direct).slice(0, this.rules.splashTargets)];
        const hurt = hit.map(t => {
            const enemy = t.target.enemy;
            enemy.hp -= t === direct ? damage : Math.max(1, Math.floor(damage * this.rules.splashRatio));
            // 落地在当步移动之后，因此从下一步起计足完整时长。
            if (this.roaming && enemy.hp > 0) enemy.deliverySlowUntil = flight.landing + 1 + ticks(P.slowSeconds);
            if (rush && enemy.hp > 0 && !ENEMIES[enemy.kind].boss)
                enemy.deliveryRushSlowUntil = tick + 1 + this.skillClock!(skill.duration);
            return { ...enemy };
        });
        return { type: "deliveryHit", at: flight.at, hurt, direction: flight.direction, radius,
            ...(rush ? { rush: true } : {}), ...(this.deliveryExpress ? { express: true } : {}) };
    }

    private liftEnemy(enemy: Enemy, tick: number, fallRatio: number, damage: number) {
        const outlet = this.returnMode === ZHAO_OUTLET_RETURN;
        const timing = outlet || this.returnMode === ZHAO_SLOW_RETURN ? ZHAO.slowReturn : ZHAO.lift;
        const boss = ENEMIES[enemy.kind].boss;
        const liftTicks = this.skillClock
            ? this.skillClock(boss ? HERO_SKILLS.zhao.bossDuration : HERO_SKILLS.zhao.duration)
            : ticks(boss ? timing.bossSeconds : timing.seconds);
        const until = tick + 1 + liftTicks;
        enemy.zhaoLift = { start: tick, until, damage: Math.max(1, Math.floor(damage * fallRatio)) };
        if (outlet) {
            const stages = boss ? ZHAO.outletStages.boss : ZHAO.outletStages.ordinary;
            enemy.zhaoLift.route = { from: enemy.progress, to: 0,
                stages: { riseEnd: tick + ticks(stages.rise), descentAt: until - ticks(stages.fall) } };
        } else if (this.returnToSpawn && enemy.spawnProgress !== undefined) {
            enemy.zhaoLift.route = { from: enemy.progress, to: enemy.spawnProgress };
        }
        if (this.skillClock && boss) enemy.hardControlReadyAt = until + this.skillClock(HERO_SKILLS.bossControlRecovery);
    }

    private chooseParking(targets: readonly HeroTarget[]) {
        const preferredSide: Side = this.lap % 2 ? 1 : -1;
        const lastY = this.parkedAt.y, lastSide = this.side;
        let best = -Infinity;
        for (const side of [preferredSide, -preferredSide] as Side[]) for (const y of P.stops) {
            // 连续出征换一处视野，固定怪阵下也会从相邻点重新接近。
            if (this.lap && y === lastY && side === lastSide) continue;
            const spot = roadside(this.road, y, side);
            let score = -(this.mouth.y - y) / P.parkingTravelWeight;
            for (const { enemy, at } of targets)
                if (enemy.hp > 0 && enemy.progress < this.road.length)
                    score += Math.max(0, 1 - Math.hypot(at.x - spot.x, at.y - spot.y) / this.rules.range);
            if (score > best) { best = score; this.parkedAt = spot; this.side = side; }
        }
        this.lap++;
        this.chosen = true;
    }

    private reposition(tick: number, targets: readonly HeroTarget[]) {
        if (tick >= this.nextLook) {
            this.nextLook = tick + ticks(P.scanSeconds);
            let sum = 0, weight = 0;
            for (const { at, enemy } of targets) {
                if (enemy.hp <= 0 || enemy.progress >= this.road.length) continue;
                const proximity = Math.max(0, 1 - Math.abs(this.position.y - at.y) / this.rules.range);
                sum += at.y * proximity;
                weight += proximity;
            }
            const min = Math.max(P.farY, this.parked.y - P.leash), max = Math.min(P.nearY, this.parked.y + P.leash);
            this.footGoal = weight ? Math.max(min, Math.min(max, Math.round(sum / weight))) : this.parked.y;
        }
        if (Math.abs(this.position.y - this.footGoal) >= P.stride / 2) this.walk(this.footGoal);
    }

    private walk(y: number) {
        const { x, y: before } = this.position;
        const returningToBike = this.hunting && this.phase === "walkingBack";
        const reached = returningToBike && before === y
            ? this.move(this.parked, P.walkSpeed)
            : this.followRoad(y, this.side, P.walkSpeed);
        const distance = Math.hypot(this.position.x - x, this.position.y - before);
        this.walking = distance > 0;
        this.walkDistance += distance;
        return reached && (!returningToBike || this.position.x === this.parked.x);
    }

    private followRoad(y: number, side: Side | 0, speed: number) {
        const delta = y - this.position.y;
        const stepY = Math.abs(delta) <= P.stride ? y : this.position.y + Math.sign(delta) * P.stride;
        const goal = this.hunting ? huntLane(this.road, stepY, side) : roadside(this.road, stepY, side);
        return this.move(goal, speed) && stepY === y;
    }

    private ride(goal: RoadPoint) {
        return this.move(goal, this.roaming ? P.rideSpeed : C.rideSpeed);
    }

    private move(goal: RoadPoint, speed: number, steady = false) {
        const dx = goal.x - this.position.x, dy = goal.y - this.position.y, distance = Math.hypot(dx, dy);
        const step = (this.uniformWalkSpeed ?? speed * this.movement) * RULE.step * this.fieldMoveScale;
        if (steady) this.direction = walkDirection(dx, dy, this.direction);
        else this.face(dx, dy);
        if (distance <= step) {
            Object.assign(this.position, goal);
            return true;
        }
        this.position.x += step * dx / distance;
        this.position.y += step * dy / distance;
        return false;
    }

    private facing(dx: number, dy: number): Direction {
        if (!dx && !dy) return this.direction;
        return Math.abs(dx) > Math.abs(dy) ? dx < 0 ? "LEFT" : "RIGHT" : dy < 0 ? "UP" : "DOWN";
    }
    private face(dx: number, dy: number) {
        this.direction = this.facing(dx, dy);
    }
}
