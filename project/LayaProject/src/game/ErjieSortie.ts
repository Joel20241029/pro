import { ENEMIES } from "../config/EnemyConfig";
import { ERJIE } from "../config/ErjieHeroConfig";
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

const { strike, uppercut } = ERJIE;
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
type Attack = { start: number; seq: number; facing: RoadPoint; range: number; damage: number; special: boolean; };
export type ErjieHit = { type: "erjieHit"; at: RoadPoint; hurt: Enemy[]; tick: number; direction: WalkDirection; uppercut: boolean };

export class ErjieSortie implements FieldActor {
    // 无尽空投仅在本波生效，普通闯关保持原值。
    uppercutBonus = 0; endlessSpeed = 1;
    readonly position: RoadPoint = { ...HERO.restPoint };
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" | "uppercut" = "idle";
    private boxingStep = 0;
    // 画面用与伤害相同的整数模拟步，攻速变化不影响拳套交接和起跳时刻。
    get punchFrame() {
        return strike.contacts.findIndex((contact, i) => this.boxingStep >= this.punchTicks(contact) &&
            this.boxingStep < this.punchTicks(strike.retract[i]));
    }
    get jumpPhase() {
        const start = this.ticks(uppercut.rise);
        return (this.boxingStep - start) / (this.ticks(uppercut.land) - start);
    }
    fieldReadyAt = 0;
    fieldMoveScale = 1;
    walkDistance = 0;
    basicOnly = false;
    teamBoost?: HeroAttackBoostSource;
    private skillReadyAt = 0;
    private attack: Attack | null = null;
    private readonly random: SeededRandom;

    constructor(readonly damage: number, private readonly road: BattleRoad, seed: number, day: number,
        private readonly baseSpeed: number, private readonly normalPace: number, readonly groupLift: boolean) {
        this.random = new SeededRandom(appearanceSeed(uppercut.randomDomain, seed, day));
    }

    get fieldSpeed() { return this.baseSpeed * this.fieldMoveScale; }
    get fieldSkillReadyAt() { return this.skillReadyAt; }
    private ticks(seconds: number) { return Math.round(seconds * this.normalPace / RULE.step); }
    // 普攻两次命中和动作共用时钟。升拳蓄力、腾空和落地走原技能时钟。
    private punchTicks(seconds: number) { return this.ticks(seconds / this.endlessSpeed); }
    fieldImpactDelay() { return this.punchTicks(strike.contacts[0]) * RULE.step; }
    fieldBusy(tick: number) {
        return this.attack !== null && tick < this.attack.start + (this.attack.special ? this.ticks(uppercut.end) : this.punchTicks(strike.end));
    }
    fieldContact(tick: number): FieldContact | undefined {
        const attack = this.attack;
        if (!attack) return;
        const at = (attack.special ? [uppercut.rise] : strike.contacts).map(seconds => attack.start + (attack.special ? this.ticks(seconds) : this.punchTicks(seconds)))
            .find(contact => contact >= tick);
        if (at === undefined) return;
        return { seq: attack.seq, tick: at, origin: this.position, facing: attack.facing,
            range: attack.range, sweep: strike.sweep, damage: attack.special ? attack.damage * uppercut.primaryDamage : Math.ceil(attack.damage / 2) };
    }

    /** 只预约尚未结算的拳头，奇数伤害与 advance 一致，前拳向上取整、后拳向下取整。 */
    fieldTeamContacts(tick: number): readonly FieldContact[] {
        const attack = this.attack;
        if (!attack) return [];
        if (attack.special) {
            const uppercut = this.fieldContact(tick);
            return uppercut ? [uppercut] : [];
        }
        return strike.contacts.map((seconds, i) => ({
            seq: attack.seq, tick: attack.start + this.punchTicks(seconds), origin: this.position, facing: attack.facing,
            range: attack.range, sweep: strike.sweep, damage: i === 0 ? Math.ceil(attack.damage / 2) : Math.floor(attack.damage / 2)
        })).filter(hit => hit.tick >= tick);
    }

    advance(tick: number, targets: readonly HeroTarget[], order: FieldOrder | undefined): ErjieHit | null {
        if (!order || order.charmed || order.returningFromTeleport) {
            this.attack = null;
            this.motion = "idle";
            this.boxingStep = 0;
            if (!order || order.charmed) return null;
        }
        const attack = this.attack;
        if (attack && this.fieldBusy(tick)) {
            const step = tick - attack.start;
            this.boxingStep = step;
            if (attack.special) {
                if (step !== this.ticks(uppercut.rise)) return null;
                const victim = this.targetInReach(attack, targets, tick);
                if (!victim) return null;
                const center = targets.find(t => t.enemy === victim)!.at;
                const radius = this.groupLift ? uppercut.radius : ERJIE.legacy.radius;
                const hurt: Enemy[] = [];
                for (const { enemy, at } of targets) {
                    if (enemy.hp <= 0 || enemy.maguochengHeld || zhaoAirborne(enemy, tick) ||
                        Math.hypot(at.x - center.x, at.y - center.y) > radius) continue;
                    enemy.hp -= attack.damage * (enemy === victim ? uppercut.primaryDamage : uppercut.splashDamage);
                    if (this.groupLift && enemy.hp > 0) {
                        const duration = ENEMIES[enemy.kind].boss ? uppercut.bossLiftSeconds : uppercut.liftSeconds;
                        enemy.zhaoLift = { uppercut: true, start: tick, until: tick + this.ticks(duration), damage: 0 };
                        delete enemy.rewind;
                    }
                    hurt.push({ ...enemy });
                }
                return { type: "erjieHit", at: { ...center }, hurt, tick, direction: this.direction, uppercut: true };
            }
            const hit = strike.contacts.findIndex(seconds => this.punchTicks(seconds) === step);
            if (hit < 0) return null;
            const victim = this.targetInReach(attack, targets, tick);
            if (!victim) return null;
            victim.hp -= hit === 0 ? Math.ceil(attack.damage / 2) : Math.floor(attack.damage / 2);
            return { type: "erjieHit", at: { ...this.position }, hurt: [{ ...victim }], tick, direction: this.direction, uppercut: false };
        }
        this.attack = null;
        this.motion = "idle";
        this.boxingStep = 0;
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
            Math.hypot(target.at.x - this.position.x, target.at.y - this.position.y) > strike.windupRange * boost.range) return null;
        const aim = order.aim ?? target.at;
        const ax = aim.x - this.position.x, ay = aim.y - this.position.y, length = Math.hypot(ax, ay);
        const special = !this.basicOnly && tick >= this.skillReadyAt && this.random.range(100) < uppercut.chance + this.uppercutBonus;
        this.direction = walkDirection(ax, ay, this.direction);
        this.motion = special ? "uppercut" : "attack";
        this.attack = { start: tick, seq: target.enemy.seq, facing: length ? { x: ax / length, y: ay / length } : { x: 0, y: -1 },
            range: strike.hitRange * boost.range, damage: Math.max(2, Math.floor(boostedHeroDamage(this.damage, boost))), special };
        if (special && !this.groupLift) this.skillReadyAt = tick + this.ticks(ERJIE.legacy.cooldown);
        this.fieldReadyAt = tick + Math.max(special ? this.ticks(uppercut.end) : this.punchTicks(strike.end), Math.round(strike.interval / (RULE.step * boost.attackSpeed)));
        return null;
    }

    private targetInReach(attack: Attack, targets: readonly HeroTarget[], tick: number) {
        const target = targets.find(({ enemy }) => enemy.seq === attack.seq && enemy.hp > 0 && !enemy.maguochengHeld && !zhaoAirborne(enemy, tick));
        if (!target) return;
        const dx = target.at.x - this.position.x, dy = target.at.y - this.position.y, distance = Math.hypot(dx, dy);
        if (distance <= attack.range && dx * attack.facing.x + dy * attack.facing.y >= distance * strike.sweep) return target.enemy;
    }
}
