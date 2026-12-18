import { boostedHeroDamage, BASE_HERO_COMBAT, type HeroAttackBoost, type HeroAttackBoostSource } from "./HeroDance";
import { XUCHAO as C, XUCHAO_DEVOUR, XUCHAO_FIELD_SUMMON, type XuchaoNight } from "../config/XuchaoHeroConfig";
import { HERO } from "../config/HeroConfig";
import { HERO_FIELD } from "../config/HeroTeamConfig";
import { NIGHT_PACE } from "../config/RuleConfig";
import { ENEMIES, RULE } from "./GameConfig";
import type { Enemy } from "./BattleSimulation";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import type { FieldActor, FieldContact, FieldOrder } from "./HeroScheduler";
import { HERO_SKILLS, xuchaoBuffBonus, type HeroSkillClock } from "../config/HeroSkillConfig";
import type { HeroTarget } from "./HeroSortie";
import { appearanceSeed } from "./EnemySeed";
import { SeededRandom } from "./SeededRandom";
import { zhaoAirborne } from "./DeliverySortie";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";

type Body = { position: RoadPoint; direction: WalkDirection; motion: "idle" | "walk" | "attack"; motionSeconds: number; walkDistance: number };
type Windup = { start: number; hit: number; finish: number; seq: number; aim: RoadPoint; boost?: HeroAttackBoost };
export type RoundWave = { origin: RoadPoint; aim: RoadPoint; direction: WalkDirection; seq: number; start: number; contact: number; boost?: HeroAttackBoost };
export type XuchaoHit = { type: "xuchaoHit"; source: "wave" | "summon"; swallowed: boolean; slam: boolean; at: RoadPoint;
    hurt: Enemy[]; tick: number; direction: WalkDirection };

const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const ticks = (seconds: number) => Math.round(seconds / RULE.step);
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const live = (target: HeroTarget, tick: number) => target.enemy.hp > 0 && !zhaoAirborne(target.enemy, tick);
const bodyAt = (position: RoadPoint): Body => ({ position, direction: "UP", motion: "idle", motionSeconds: 0, walkDistance: 0 });

/** 两个身体共用召唤和强化生命周期，分别持有移动、动作、接触时刻和攻击冷却。 */
export class XuchaoSortie {
    basicOnly = false;
    teamBoost?: HeroAttackBoostSource;
    fieldMoveScale = 1;
    readonly owner = bodyAt({ ...HERO.restPoint });
    readonly summon = bodyAt({ x: HERO.restPoint.x + C.summon.offset, y: HERO.restPoint.y });
    readonly summonFieldActor: FieldActor;
    projectile: RoundWave | null = null;
    fieldReadyAt = 0;
    buffUntil = 0;
    private attack: Windup | null = null;
    private summonAttack: (Windup & { slam: boolean }) | null = null;
    private summonReadyAt = 0;
    private devourReadyAt = 0;
    private summonAt?: number;
    private readonly rally?: RoadPoint;
    private readonly arrivalTicks: number;
    private readonly buffRandom: SeededRandom;
    private readonly devourRandom: SeededRandom;

    constructor(readonly damage: number, private readonly summonConfig: XuchaoNight, private readonly road: BattleRoad, seed: number, day: number,
        private readonly movement = 1, private readonly skillClock?: HeroSkillClock, pace: number = NIGHT_PACE.normal,
        private readonly percentDevour = false, private readonly uniformWalkSpeed?: number) {
        this.buffRandom = new SeededRandom(appearanceSeed(C.buff.randomDomain, seed, day));
        this.devourRandom = new SeededRandom(appearanceSeed(C.summon.randomDomain, seed, day));
        const sortie = this;
        this.summonFieldActor = {
            position: this.summon.position, damage: summonConfig.summonDamage, fieldMoveScale: 1,
            get fieldSpeed() { return (uniformWalkSpeed ?? C.summon.walkSpeed * movement) * this.fieldMoveScale!; },
            get fieldReadyAt() { return sortie.summonReadyAt; },
            get fieldSkillReadyAt() { return sortie.devourReadyAt; },
            fieldBusy(tick) { return sortie.summonAttack !== null && tick < sortie.summonAttack.finish; },
            fieldImpactDelay(tick) { return ticks(C.summon.windup / sortie.summonAttackSpeed(tick)) * RULE.step; },
            fieldContact(tick) {
                const attack = sortie.summonAttack;
                if (attack && attack.hit >= tick) return { seq: attack.seq, tick: attack.hit,
                    origin: sortie.summon.position, range: C.summon.reach * (attack.boost?.range ?? 1), damage: boostedHeroDamage(summonConfig.summonDamage, attack.boost ?? BASE_HERO_COMBAT) };
            },
            fieldTacticalDamage: (_enemy, tick, boost) => this.summonPunchDamage(tick, boost),
            fieldTacticalContact(tick) {
                const contact = this.fieldContact(tick);
                if (contact) contact.damage = sortie.summonPunchDamage(contact.tick, sortie.summonAttack?.boost ?? BASE_HERO_COMBAT);
                return contact;
            },
        };
        this.arrivalTicks = ticks(C.summon.fieldArrival.seconds * pace);
        if (summonConfig.arrival === XUCHAO_FIELD_SUMMON) {
            const y = road.endY - HERO_FIELD.watchDepth;
            const { left, right } = road.roadFootprintBounds(y, footprint);
            this.rally = { x: (left + right) / 2, y };
        }
    }

    setSummonDamage(value: number) {
        this.summonConfig.summonDamage = value;
        this.summonFieldActor.damage = this.summonConfig.summonDamage;
    }
    get position() { return this.owner.position; }
    get fieldSpeed() { return (this.uniformWalkSpeed ?? C.walkSpeed * this.movement) * this.fieldMoveScale; }
    get fieldReleaseDelay() { return ticks(C.wave.windup); }
    fieldImpactDelay() { return (ticks(C.wave.windup) + ticks(C.wave.flight)) * RULE.step; }

    get usesFieldSummon() { return !!this.rally; }
    /** 图腾选点需避开将要出现的召唤物，演出开始后改读实际脚点。 */
    get summonSite() {
        return this.rally && this.summonAt === undefined ? this.summonArrivalPoint(this.rally) : this.summon.position;
    }

    private summonArrivalPoint(at: RoadPoint) {
        const { right } = this.road.roadFootprintBounds(at.y, footprint);
        const direction = right - at.x >= C.summon.fieldArrival.sideGap ? 1 : -1;
        return { x: at.x + direction * C.summon.fieldArrival.sideGap, y: at.y };
    }

    /** 只读当前挥锤的时刻与动作，强化和团队加速后仍以同一战斗步为准。 */
    get summonContactTick() { return this.summonAttack?.hit; }
    get summonSlam() { return this.summonAttack?.slam === true; }
    canCopyBasic(tick: number) { return this.spawnProgress(tick) >= 1; }
    spawnProgress(tick: number) {
        if (this.basicOnly) return 1;
        const start = this.rally ? this.summonAt : 0;
        const duration = this.rally ? this.arrivalTicks : ticks(C.summon.spawnSeconds);
        return start === undefined ? 0 : Math.min(1, Math.max(0, (tick - start) / duration));
    }
    fieldBusy(tick: number) {
        return this.usesFieldSummon && this.spawnProgress(tick) < 1 || this.attack !== null && tick < this.attack.finish;
    }
    fieldContact(tick: number): FieldContact | undefined {
        const wave = this.projectile;
        if (wave && wave.contact >= tick) return { seq: wave.seq, tick: wave.contact, point: wave.aim, range: C.wave.contactRadius * (wave.boost?.range ?? 1),
            damage: boostedHeroDamage(this.damage, wave.boost ?? BASE_HERO_COMBAT) };
    }

    fieldTacticalContact(tick: number): FieldContact | undefined {
        const released = this.fieldContact(tick);
        if (released) return released;
        const action = this.attack;
        if (!action || tick > action.hit) return;
        const boost = action.boost ?? BASE_HERO_COMBAT;
        return { seq: action.seq, release: action.hit, tick: action.hit + ticks(C.wave.flight), point: action.aim,
            range: C.wave.contactRadius * boost.range, damage: boostedHeroDamage(this.damage, boost) };
    }

    advance(tick: number, targets: readonly HeroTarget[], order: FieldOrder, summonOrder?: FieldOrder): XuchaoHit[] {
        if (this.spawnProgress(tick) < 1) {
            if (order.charmed) {
                this.owner.motion = "idle";
                this.owner.motionSeconds = 0;
                return [];
            }
            if (this.rally && this.summonAt === undefined) {
                // 调度仍负责穿门。越过门口后走到既有的门外接战纵深，再站定开始演出。
                this.move(this.owner, order.travel ? order.at : this.rally, this.fieldSpeed);
                if (this.owner.motion === "idle" && distance(this.position, this.rally) < .01) {
                    const at = this.summonArrivalPoint(this.position);
                    this.owner.direction = at.x > this.position.x ? "RIGHT" : "LEFT";
                    this.summon.direction = "DOWN";
                    Object.assign(this.summon.position, at);
                    // 步进结束后先渲染零比例，两人等演出整段播完才恢复索敌。
                    this.summonAt = tick + 1;
                }
            }
            return [];
        }
        const hits: XuchaoHit[] = [];
        const wave = this.projectile;
        if (wave && tick >= wave.contact) {
            this.projectile = null;
            const hit = targets.find(t => t.enemy.seq === wave.seq && live(t, tick) && distance(t.at, wave.aim) <= C.wave.contactRadius * (wave.boost?.range ?? 1));
            if (hit) {
                hit.enemy.hp -= boostedHeroDamage(this.damage, wave.boost ?? BASE_HERO_COMBAT);
                hits.push(this.feedback("wave", hit, tick));
            }
        }

        const action = this.attack;
        if (order.charmed) {
            this.attack = null;
            this.owner.motion = "idle";
            this.owner.motionSeconds = 0;
        } else if (action && tick < action.finish) {
            this.owner.motionSeconds = (tick - action.start) * RULE.step;
            if (tick === action.hit) {
                // 与音符、飞蛋一样记住离手朝向，收招后转身不改变在途能量波的起点。
                this.projectile = { origin: { ...this.position }, aim: action.aim, direction: this.owner.direction, seq: action.seq,
                    start: tick, contact: tick + ticks(C.wave.flight), ...(action.boost ? { boost: action.boost } : {}) };
                const launchTarget = !this.skillClock || targets.some(target => target.enemy.seq === action.seq && live(target, tick));
                const chance = this.skillClock ? HERO_SKILLS.xuchao.buffChance : C.buff.chance;
                if (!this.basicOnly && launchTarget && this.buffRandom.range(100) < chance)
                    this.buffUntil = tick + (this.skillClock ? this.skillClock(HERO_SKILLS.xuchao.buffDuration) : ticks(C.buff.seconds));
            }
        } else {
            this.attack = null;
            this.move(this.owner, order.at, this.fieldSpeed);
            const target = order.target;
            const boost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
            if (target && live(target, tick) && tick >= this.fieldReadyAt && distance(this.position, target.at) <= C.wave.range * boost.range) {
                this.attack = this.start(this.owner, target, tick, C.wave.windup, C.wave.pose, order.aim ?? target.at, boost);
                this.fieldReadyAt = tick + ticks(C.wave.interval / boost.attackSpeed);
            }
        }

        if (this.basicOnly) return hits;
        const summonHit = this.advanceSummon(tick, targets, order, summonOrder);
        if (summonHit) hits.push(summonHit);
        return hits;
    }

    private advanceSummon(tick: number, targets: readonly HeroTarget[], order: FieldOrder, directed?: FieldOrder) {
        const attack = this.summonAttack;
        if (attack && tick < attack.finish) {
            // 分开映射前摇与收锤，避免加速取整后提前砸地或跳过命中格。
            this.summon.motionSeconds = tick < attack.hit
                ? (tick - attack.start) / (attack.hit - attack.start) * C.summon.windup
                : C.summon.windup + (tick - attack.hit) / (attack.finish - attack.hit) * (C.summon.pose - C.summon.windup);
            if (tick !== attack.hit) return null;
            const boost = attack.boost ?? BASE_HERO_COMBAT;
            const target = targets.find(t => t.enemy.seq === attack.seq && live(t, tick) &&
                distance(this.summon.position, t.at) <= C.summon.reach * boost.range);
            if (!target) return null;
            const { enemy } = target;
            // 已死目标不会二次计数。首领只结算单锤。
            const devour = XUCHAO_DEVOUR[this.summonConfig.rules];
            const devoured = this.rollDevour(enemy, tick, this.devourRandom);
            attack.slam = devoured;
            if (devoured) {
                // 直接吞掉是退场，不把剩余生命转成共享伤害。百分比旧规则仍按实际扣血计。
                if (!this.percentDevour && enemy.groupStartHp !== undefined) enemy.groupStartHp -= enemy.hp;
                enemy.hp = this.percentDevour
                    ? Math.max(0, enemy.hp - Math.floor(enemy.maxHp * HERO_SKILLS.xuchao.devourHpPercent / 100)) : 0;
                this.devourReadyAt = tick + (this.skillClock ? this.skillClock(HERO_SKILLS.xuchao.devourCooldown) : ticks(devour.cooldown));
            } else {
                enemy.hp -= this.summonPunchDamage(tick, boost);
            }
            return this.feedback("summon", target, tick, devoured);
        }

        this.summonAttack = null;
        const reachScale = this.teamBoost?.at(tick).range ?? 1;
        if (directed) {
            this.move(this.summon, directed.at, this.summonFieldActor.fieldSpeed);
            const target = directed.target;
            if (target && live(target, tick) && distance(this.summon.position, target.at) <= C.summon.reach * reachScale)
                this.startSummonStrike(tick, target);
            return null;
        }
        const follow = { x: this.position.x + C.summon.offset, y: this.position.y };
        let nearest: HeroTarget | undefined;
        let reach = Infinity;
        if (!order.travel && !order.retreat && this.position.y <= this.road.endY) for (const target of targets) {
            if (!live(target, tick) || distance(this.position, target.at) > C.summon.leash * reachScale) continue;
            const gap = distance(this.summon.position, target.at);
            if (gap < reach || gap === reach && target.enemy.seq < nearest!.enemy.seq) { nearest = target; reach = gap; }
        }
        if (!nearest || reach > C.summon.reach * reachScale) {
            this.move(this.summon, nearest?.at ?? follow, this.summonFieldActor.fieldSpeed);
            return null;
        }

        this.summon.motion = "idle";
        this.startSummonStrike(tick, nearest);
        return null;
    }

    private summonAttackSpeed(tick: number) {
        const ownSpeed = tick >= this.buffUntil ? 1 : this.skillClock ? 1 + xuchaoBuffBonus(this.summonConfig.rules) / 100 : C.buff.speed;
        const boost = this.teamBoost?.at(tick);
        return ownSpeed * (boost?.beforePrayer ?? boost ?? BASE_HERO_COMBAT).attackSpeed;
    }

    private summonPunchDamage(tick: number, boost: HeroAttackBoost) {
        const buffDamage = this.skillClock ? 1 + xuchaoBuffBonus(this.summonConfig.rules) / 100 : C.buff.damage;
        return Math.floor(boostedHeroDamage(this.summonConfig.summonDamage, boost) * (tick < this.buffUntil ? buffDamage : 1));
    }

    private rollDevour(enemy: Enemy, tick: number, random: SeededRandom) {
        const chance = this.skillClock ? HERO_SKILLS.xuchao.devourChance : XUCHAO_DEVOUR[this.summonConfig.rules].chance;
        return !ENEMIES[enemy.kind].boss && tick >= this.devourReadyAt && random.range(100) < chance;
    }

    private startSummonStrike(tick: number, target: HeroTarget) {
        if (tick < this.summonReadyAt) return;
        const speed = this.summonAttackSpeed(tick);
        const boost: HeroAttackBoost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
        const strike = this.start(this.summon, target, tick, C.summon.windup / speed, C.summon.pose / speed, target.at, boost.beforePrayer ?? boost);
        // 用独立吞噬流的副本选起手画面。只有命中仍在范围内的活目标时才消费原流。
        const slam = this.rollDevour(target.enemy, strike.hit, new SeededRandom(this.devourRandom.state));
        this.summonAttack = { ...strike, slam };
        this.summonReadyAt = tick + ticks(C.summon.interval / speed);
    }

    private start(body: Body, enemy: HeroTarget, tick: number, windup: number, pose: number, aim: RoadPoint, boost: HeroAttackBoost): Windup {
        body.direction = walkDirection(aim.x - body.position.x, aim.y - body.position.y, body.direction);
        body.motion = "attack";
        body.motionSeconds = 0;
        return { start: tick, hit: tick + ticks(windup), finish: tick + ticks(pose), seq: enemy.enemy.seq, aim: { ...aim }, ...(boost === BASE_HERO_COMBAT ? {} : { boost }) };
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
        const moved = Math.hypot(x - p.x, y - p.y);
        if (moved < .01) return;
        body.walkDistance += moved;
        body.direction = walkDirection(x - p.x, y - p.y, body.direction);
        p.x = x;
        p.y = y;
        body.motion = "walk";
    }

    private feedback(source: XuchaoHit["source"], target: HeroTarget, tick: number, slam = false): XuchaoHit {
        const body = source === "wave" ? this.owner : this.summon;
        return { type: "xuchaoHit", source, slam, swallowed: slam && !this.percentDevour,
            at: { ...target.at }, hurt: [{ ...target.enemy }], tick, direction: body.direction };
    }
}
