import { HERO } from "../config/HeroConfig";
import { LONGLONG as C } from "../config/LonglongHeroConfig";
import { walkDirection, type WalkDirection } from "../view/WalkDirection";
import type { Enemy } from "./BattleSimulation";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import { zhaoAirborne } from "./DeliverySortie";
import { appearanceSeed } from "./EnemySeed";
import { RULE } from "./GameConfig";
import { BASE_HERO_COMBAT, boostedHeroDamage, type HeroAttackBoost, type HeroAttackBoostSource, type HeroDance } from "./HeroDance";
import type { FieldActor, FieldContact, FieldOrder } from "./HeroScheduler";
import type { HeroTarget } from "./HeroSortie";
import { SeededRandom } from "./SeededRandom";

type LonglongAttack = { start: number; release: number; finish: number; seq: number; aim: RoadPoint; damage?: number };
export type LonglongNote = { origin: RoadPoint; aim: RoadPoint; direction: WalkDirection; seq: number; thrown: number; contact: number; damage?: number };
/** 舞步音符不占用普通投掷。锁定序号与出手伤害，aim 每步更新为该怪物当前的脚点。 */
type DanceNote = { seq: number; origin: RoadPoint; aim: RoadPoint; thrown: number; contact: number; damage: number; side: -1 | 1 };
export type LonglongHit = { type: "longlongHit"; at: RoadPoint; hurt: Enemy[]; tick: number; danceSide?: -1 | 1 };

const ticks = (seconds: number) => Math.round(seconds / RULE.step);
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const live = (target: HeroTarget, tick: number) => target.enemy.hp > 0 && !zhaoAirborne(target.enemy, tick);

export class LonglongSortie implements FieldActor {
    // 无尽空投仅在本波生效，普通闯关保持原值。
    danceBonus = 0; endlessSpeed = 1; endlessReach = 1;
    readonly position = { ...HERO.restPoint };
    private readonly baseFieldSpeed: number;
    fieldMoveScale = 1;
    walkDistance = 0;
    get fieldSpeed() { return this.baseFieldSpeed * this.fieldMoveScale; }
    basicOnly = false;
    teamBoost?: HeroAttackBoostSource;
    fieldReadyAt = 0;
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" | "dance" = "idle";
    motionSeconds = 0;
    note: LonglongNote | null = null;
    danceNote: DanceNote | null = null;
    private attack: LonglongAttack | null = null;
    private readonly random: SeededRandom;

    constructor(readonly damage: number, private readonly road: BattleRoad, readonly dance: HeroDance,
        seed: number, day: number, movement: number) {
        this.baseFieldSpeed = this.dance.rules.walkSpeed * movement;
        this.random = new SeededRandom(appearanceSeed(this.dance.rules.randomDomain, seed, day));
    }

    fieldImpactDelay() { return (ticks(C.note.windup / this.endlessSpeed) + ticks(C.note.flight)) * RULE.step; }
    fieldBusy(tick: number) { return this.dance.active(tick) || !!this.attack && tick < this.attack.finish; }
    fieldContact(tick: number): FieldContact | undefined {
        // 追踪弹没有固定落点，调度器按目标序号预留伤害，避免把移动中的敌人误判为脱靶。
        if (this.danceNote && tick <= this.danceNote.contact)
            return { seq: this.danceNote.seq, tick: this.danceNote.contact, damage: this.danceNote.damage };
        if (this.note && tick <= this.note.contact)
            return { seq: this.note.seq, tick: this.note.contact, point: this.note.aim, range: C.note.contactRadius, damage: this.note.damage ?? this.damage };
        if (this.attack && tick < this.attack.release)
            return { seq: this.attack.seq, tick: this.attack.release + ticks(C.note.flight),
                point: this.attack.aim, range: C.note.contactRadius, damage: this.attack.damage ?? this.damage };
    }

    fieldTacticalContact(tick: number): FieldContact | undefined {
        const contact = this.fieldContact(tick);
        if (contact) return contact;
        if (this.attack?.release === tick) return { seq: this.attack.seq, tick: tick + ticks(C.note.flight),
            point: this.attack.aim, range: C.note.contactRadius, damage: this.attack.damage ?? this.damage };
    }

    private advanceDanceNote(tick: number, targets: readonly HeroTarget[], order: FieldOrder): LonglongHit | null {
        const beat = this.dance.beat;
        if (!beat || this.basicOnly) return null;
        // 离手后独立结算，目标死亡、被抬走或退出可攻击列表时消散，不能转打或再次抽舞蹈。
        const note = this.danceNote;
        if (note) {
            const target = targets.find(t => t.enemy.seq === note.seq && live(t, tick));
            if (target && tick < note.contact) {
                note.aim = target.at;
                return null;
            }
            this.danceNote = null;
            if (target) {
                target.enemy.hp -= note.damage;
                return { type: "longlongHit", at: target.at, hurt: [{ ...target.enemy }], tick, danceSide: note.side };
            }
        }
        if (order.charmed || order.returningFromTeleport || !this.dance.active(tick)) return null;
        const elapsed = tick - this.dance.startsAt - beat.first;
        if (elapsed < 0 || elapsed % beat.interval !== 0) return null;
        const boost = this.teamBoost?.at(tick) ?? this.dance.at(tick);
        const range = C.note.range * boost.range;
        let selected: HeroTarget | undefined;
        for (const target of targets) {
            if (!live(target, tick) || distance(this.position, target.at) > range) continue;
            const enemy = target.enemy;
            if (!selected || enemy.progress > selected.enemy.progress ||
                (enemy.progress === selected.enemy.progress && enemy.seq < selected.enemy.seq)) selected = target;
        }
        if (selected) this.danceNote = {
            seq: selected.enemy.seq, origin: { ...this.position }, aim: selected.at, thrown: tick, contact: tick + beat.flight,
            damage: Math.floor(boostedHeroDamage(this.damage, boost) * beat.damagePercent / 100),
            side: elapsed / beat.interval % 2 === 0 ? -1 : 1,
        };
        return null;
    }

    advance(tick: number, targets: readonly HeroTarget[], order: FieldOrder): LonglongHit | null {
        let event = this.advanceDanceNote(tick, targets, order);
        if (this.note && tick >= this.note.contact) {
            const note = this.note;
            this.note = null;
            const target = targets.find(t => t.enemy.seq === note.seq && live(t, tick) && distance(t.at, note.aim) <= C.note.contactRadius);
            if (target) {
                target.enemy.hp -= note.damage ?? this.damage;
                event = { type: "longlongHit", at: target.at, hurt: [{ ...target.enemy }], tick };
                if (!this.basicOnly && !order.charmed && !order.returningFromTeleport && !this.dance.active(tick) && this.random.range(100) < this.dance.rules.chance + this.danceBonus)
                    this.dance.startAfterHit(tick);
            }
        }
        if (order.charmed) {
            this.attack = null;
            this.motion = "idle";
            this.motionSeconds = 0;
            return event;
        }
        if (!order.returningFromTeleport && this.dance.active(tick)) {
            this.attack = null;
            this.motion = "dance";
            this.motionSeconds = (tick - this.dance.startsAt) * RULE.step;
            return event;
        }
        if (this.attack && tick < this.attack.finish) {
            this.motionSeconds = (tick - this.attack.start) * RULE.step * this.endlessSpeed;
            if (tick === this.attack.release) this.note = { origin: { ...this.position }, aim: this.attack.aim,
                direction: this.direction, seq: this.attack.seq, thrown: tick, contact: tick + ticks(C.note.flight),
                ...(this.attack.damage === undefined ? {} : { damage: this.attack.damage }) };
            return event;
        }
        this.attack = null;
        this.motion = "idle";
        this.motionSeconds = 0;
        const dx = order.at.x - this.position.x, dy = order.at.y - this.position.y, gap = Math.hypot(dx, dy);
        if (gap > .01) {
            const fraction = Math.min(1, this.fieldSpeed * RULE.step / gap);
            const y = this.position.y + dy * fraction;
            let x = this.position.x + dx * fraction;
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
        if (tick >= this.fieldReadyAt && target && live(target, tick) && distance(this.position, target.at) <= C.note.range * this.endlessReach) {
            const aim = { ...(order.aim ?? target.at) };
            this.direction = walkDirection(aim.x - this.position.x, aim.y - this.position.y, this.direction);
            this.motion = "attack";
            const boost: HeroAttackBoost = this.teamBoost?.at(tick) ?? BASE_HERO_COMBAT;
            const damage = Math.floor(boostedHeroDamage(this.damage, boost));
            this.attack = {
                start: tick, release: tick + ticks(C.note.windup / this.endlessSpeed), finish: tick + ticks(C.note.pose / this.endlessSpeed), seq: target.enemy.seq, aim,
                ...(damage === this.damage ? {} : { damage }) };
            this.fieldReadyAt = tick + Math.max(ticks(C.note.flight), ticks(C.note.interval / this.endlessSpeed / (boost.beforePrayer ? boost.attackSpeed / boost.beforePrayer.attackSpeed : 1) /
                (boost.totemAttackSpeed ?? 1) / (1 + (boost.airdrop?.speed ?? 0) / 100)));
        }
        return event;
    }
}
