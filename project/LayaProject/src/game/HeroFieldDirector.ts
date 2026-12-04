import { WAVE_RHYTHM, heroCombatMode, heroPressureAction, straightHeroEffects, type WaveRhythm } from "../config/DefenseConfig";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { HERO_FIELD, HERO_TACTICS, HERO_TEAM } from "../config/HeroTeamConfig";
import { DELIVERY_HERO as DELIVERY } from "../config/DeliveryHeroConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import { ERNAN } from "../config/ErnanHeroConfig";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { ERBAI } from "../config/ErbaiHeroConfig";
import { XUCHAO } from "../config/XuchaoHeroConfig";
import { ENEMIES, RULE } from "./GameConfig";
import { fieldProfile, type FieldActor, type FieldOrder } from "./HeroScheduler";
import { fieldThreat, type FieldThreat } from "./FieldThreat";
import { zhaoAirborne } from "./DeliverySortie";
import { spiced } from "./ErnanSortie";
import type { BattleRoad, RoadPoint } from "./BattleRoad";
import type { HeroTarget } from "./HeroSortie";
import type { HeroChoice } from "./GameState";

type UnitId = HeroChoice | typeof XUCHAO.summon.actorId;
type Member = { id: UnitId; actor: FieldActor; slot: number; phase: "waiting" | "entering" | "active";
    lastTaskAt?: number; previousFoot?: RoadPoint; travel?: RoadPoint };
type Intent = { seq: number; at: RoadPoint; hitTick: number; damage: number; score: number; until: number; rescue: boolean };
type Frame = { tick: number; targets: readonly HeroTarget[]; thawAt: number; protectedThrough: number; gate: number;
    gateDamage(target: HeroTarget): number; towerCoverage(target: HeroTarget): number };

/** 优先选择器。生命周期和已出手动作优先，救援可抢占走位，最后回到各自的守望点。 */
const FIELD_TREE = ["arrival", "committedAction", "rescue", "pursuit", "role", "watch"] as const;
const ticks = (seconds: number) => Math.ceil(seconds / RULE.step - 1e-9);
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const footprint = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const isRear = (id: UnitId) => id === DELIVERY.actorId || id === ZHAO.actorId || id === XUCHAO.actorId;
const isPair = (id: UnitId) => id === XUCHAO.actorId || id === XUCHAO.summon.actorId;

export class HeroFieldDirector {
    readonly stable = true;
    private readonly members: Member[];
    private readonly mouth: RoadPoint;
    private readonly action: NonNullable<ReturnType<typeof heroPressureAction>>;
    private readonly effects: NonNullable<ReturnType<typeof straightHeroEffects>>;
    private readonly warningTicks: number;
    private readonly intents = new Map<UnitId, Intent>();
    private threats = new Map<number, FieldThreat>();
    private nextPlan = 0;
    private urgency = "";
    private availability = "";
    private companionSide = 1;

    constructor(private readonly road: BattleRoad, roster: readonly [HeroChoice, FieldActor][], pace: number, rhythm?: WaveRhythm) {
        const mode = heroCombatMode(rhythm ?? WAVE_RHYTHM.heroPressure);
        this.action = heroPressureAction(mode)!;
        this.effects = straightHeroEffects(mode)!;
        this.warningTicks = ticks(HERO_TACTICS.gateWarningSeconds * pace);
        this.mouth = road.pointAt(road.length);
        this.members = roster.map(([id, actor], slot) => ({ id, actor, slot, phase: "waiting" }));
    }

    visible(id: UnitId) { return this.members.some(m => m.id === id && (m.slot === 0 || m.phase !== "waiting")); }
    /** V4 新夜常驻场上，轮休只由旧调度处理。 */
    resting(_id: HeroChoice) { return false; }
    get atGate() { return this.members.some(m => m.phase === "entering" && Math.abs(m.actor.position.y - HERO.gateY) <= HERO.gateTriggerDistance); }

    /** 召唤结束后加入场上队伍。用出生侧作为固定侧，走位途中不反复交换。 */
    joinCompanion(actor: FieldActor) {
        if (this.members.some(m => m.id === XUCHAO.summon.actorId)) return;
        const owner = this.members.find(m => m.id === XUCHAO.actorId)!;
        this.companionSide = actor.position.x < owner.actor.position.x ? -1 : 1;
        this.members.push({ id: XUCHAO.summon.actorId, actor, slot: this.members.length, phase: "active" });
        this.nextPlan = 0;
    }

    prepare(frame: Frame) {
        const { tick } = frame;
        for (const m of this.members) {
            if (m.phase === "waiting" && tick >= ticks(m.slot * HERO_TEAM.entrySeconds)) m.phase = "entering";
            if (m.phase === "entering" && distance(m.actor.position, this.mouth) <= .01) m.phase = "active";
            const here = m.actor.position;
            if (m.previousFoot && distance(here, m.previousFoot) > .01)
                m.travel = { x: here.x - m.previousFoot.x, y: here.y - m.previousFoot.y };
            m.previousFoot = { ...here };
        }
        this.threats = new Map();
        const urgent: FieldThreat[] = [];
        for (const target of frame.targets) {
            const { enemy } = target;
            if (enemy.hp <= 0 || enemy.progress >= this.road.length || zhaoAirborne(enemy, tick)) continue;
            const threat = fieldThreat(this.road, target, tick, frame.thawAt, frame.gateDamage(target));
            this.threats.set(enemy.seq, threat);
            if (threat.gateTick <= tick + this.warningTicks && threat.gateTick > frame.protectedThrough) urgent.push(threat);
        }
        const dangerOrder = (a: FieldThreat, b: FieldThreat) =>
            Number(b.gateDamage >= frame.gate) - Number(a.gateDamage >= frame.gate) || a.gateTick - b.gateTick ||
            b.gateDamage - a.gateDamage || a.target.enemy.seq - b.target.enemy.seq;
        urgent.sort(dangerOrder);
        const urgency = urgent.slice(0, HERO_FIELD.candidates).map(t => `${t.target.enemy.seq}/${Number(t.gateDamage >= frame.gate)}`).join(",");
        const active = this.members.filter(m => m.phase === "active" && !m.actor.fieldBusy(tick));
        const availability = active.map(m => m.id).join(",");
        if (tick < this.nextPlan && this.urgency === urgency && this.availability === availability &&
            [...this.intents.values()].every(intent => this.threats.has(intent.seq))) return;

        this.nextPlan = tick + ticks(HERO_TACTICS.planSeconds);
        this.urgency = urgency;
        this.availability = availability;
        const previous = new Map(this.intents);
        this.intents.clear();
        const booked = this.bookedDamage(tick);
        const candidates = [...this.threats.values()].sort(dangerOrder).slice(0, HERO_FIELD.candidates);
        const urgentCandidates = urgent.slice(0, HERO_FIELD.candidates);
        const deferred = new Set(urgentCandidates.map(t => t.target.enemy.seq));
        const rescued = new Set<number>();

        for (let count = 0; count < HERO_TACTICS.rescueLimit; count++) {
            let selected: { member: Member; intent: Intent; score: number } | undefined;
            // 危险相近时先处理能确定打死的漏怪。后一位优先补另一侧，避免扎堆追打一只厚血怪。
            for (const threat of urgentCandidates) {
                const remaining = threat.target.enemy.hp - (booked.get(threat.target.enemy.seq) ?? 0);
                if (remaining <= 0) continue;
                for (const member of active) {
                    if (this.intents.has(member.id)) continue;
                    const prior = previous.get(member.id);
                    const intent = prior?.rescue && prior.seq === threat.target.enemy.seq && tick < prior.until
                        ? this.place(member, threat, frame, remaining, true, prior, prior.at) ??
                            this.place(member, threat, frame, remaining, true, prior)
                        : this.place(member, threat, frame, remaining, true, prior);
                    if (!intent) continue;
                    const { lethalRescue } = HERO_TACTICS.scores;
                    const score = intent.score + (threat.gateDamage >= frame.gate ? lethalRescue * 3 : 0) +
                        Math.min(1, intent.damage / remaining) * lethalRescue + 1 - (threat.gateTick - tick) / this.warningTicks -
                        (rescued.has(intent.seq) ? lethalRescue / 2 : 0);
                    if (!selected || score > selected.score) selected = { member, intent, score };
                }
            }
            if (!selected) break;
            const { member, intent } = selected;
            rescued.add(intent.seq);
            this.assign(member, intent, tick);
            booked.set(intent.seq, (booked.get(intent.seq) ?? 0) + intent.damage);
        }

        for (const member of active) {
            if (this.intents.has(member.id)) continue;
            let best: Intent | undefined;
            const prior = previous.get(member.id);
            const committed = prior && !prior.rescue && tick < prior.until && !deferred.has(prior.seq) &&
                distance(member.actor.position, prior.at) > HERO_FIELD.nearWaypoint ? this.threats.get(prior.seq) : undefined;
            if (committed) {
                const remaining = committed.target.enemy.hp - (booked.get(prior!.seq) ?? 0);
                if (remaining > 0) best = this.place(member, committed, frame, remaining, false, prior, prior!.at);
            }
            if (!best) for (const threat of candidates) {
                const { enemy } = threat.target, remaining = enemy.hp - (booked.get(enemy.seq) ?? 0);
                if (remaining <= 0) continue;
                // 调走的救援位已达上限时，余下英雄仍可在原位补刀。
                const option = this.place(member, threat, frame, remaining, false, prior,
                    deferred.has(enemy.seq) ? member.actor.position : undefined);
                if (option && (!best || option.score > best.score)) best = option;
            }
            if (!best) continue;
            this.assign(member, best, tick);
            booked.set(best.seq, (booked.get(best.seq) ?? 0) + best.damage);
        }
    }

    order(id: UnitId, tick: number): FieldOrder | undefined {
        const m = this.members.find(unit => unit.id === id);
        if (!m) return;
        const here = m.actor.position, intent = this.intents.get(id);
        for (const node of FIELD_TREE) {
            switch (node) {
                case "arrival":
                    if (m.phase === "waiting") return;
                    if (m.phase === "entering") return { at: here.y > HERO.gateY && Math.abs(here.x - this.mouth.x) > .01
                        ? { x: this.mouth.x, y: here.y } : this.mouth, travel: true, steady: true };
                    break;
                case "committedAction":
                    if (m.actor.fieldBusy(tick)) return { at: here, steady: true };
                    break;
                case "rescue":
                    if (intent?.rescue) return this.follow(m, intent, tick);
                    break;
                case "pursuit":
                    if (intent && tick < intent.until) return this.follow(m, intent, tick);
                    break;
                case "role":
                    if (intent) return this.follow(m, intent, tick);
                    break;
                case "watch":
                    return { at: m.lastTaskAt !== undefined && tick - m.lastTaskAt < ticks(HERO_TACTICS.regroupSeconds)
                        ? here : this.watch(m), steady: true };
            }
        }
    }

    private assign(member: Member, intent: Intent, tick: number) {
        this.intents.set(member.id, intent);
        member.lastTaskAt = tick;
    }

    private attack(m: Member, tick: number) {
        const profile = m.id === XUCHAO.summon.actorId
            ? { windup: XUCHAO.summon.reach, hit: XUCHAO.summon.reach, delay: XUCHAO.summon.windup, radius: 0, count: 0, sweep: -1 }
            : fieldProfile(m.id, m.actor, this.action, this.effects);
        return { ...profile, delay: ticks(m.actor.fieldImpactDelay?.(tick) ?? profile.delay) };
    }

    private follow(m: Member, intent: Intent, tick: number): FieldOrder {
        const { seq, at } = intent;
        const threat = this.threats.get(seq), here = m.actor.position;
        if (!threat || threat.target.enemy.hp <= 0 || zhaoAirborne(threat.target.enemy, tick)) return { at: here, steady: true };
        const moving = distance(here, at) > .01;
        const p = this.attack(m, tick), hit = tick + p.delay;
        const aim = threat.at(hit);
        if (tick < m.actor.fieldReadyAt || hit >= threat.gateTick || distance(here, threat.target.at) > p.windup ||
            !isRear(m.id) && distance(here, aim) > p.hit || !this.canAttack(m.id, threat, tick))
            return { at, steady: true };
        // 能提早接触时用当前位置出手。群攻仍可为覆盖更多目标走完一个短拦截段。
        if (moving && !intent.rescue && p.count && intent.hitTick - hit <= ticks(HERO_TACTICS.planSeconds) &&
            this.coverage(m, threat, at, threat.at(intent.hitTick), intent.hitTick, p) > this.coverage(m, threat, here, aim, hit, p))
            return { at, steady: true };
        return { at: here, target: threat.target, aim, steady: true };
    }

    private canAttack(id: UnitId, threat: FieldThreat, tick: number) {
        return id !== SONGLEI.actorId || tick >= (threat.target.enemy.paralyzedUntil ?? 0);
    }

    private bookedDamage(tick: number) {
        const booked = new Map<number, number>();
        for (const m of this.members) {
            if (m.phase !== "active") continue;
            const hit = m.actor.fieldContact(tick);
            const threat = hit && this.threats.get(hit.seq);
            if (!hit || !threat || hit.tick < tick || hit.tick >= threat.gateTick || !this.canAttack(m.id, threat, hit.tick)) continue;
            const at = threat.at(hit.tick);
            if (hit.origin && (distance(at, hit.origin) > hit.range! || hit.facing &&
                (at.x - hit.origin.x) * hit.facing.x + (at.y - hit.origin.y) * hit.facing.y < distance(at, hit.origin) * hit.sweep!)) continue;
            if (hit.point && distance(at, hit.point) > (m.id === XUCHAO.actorId ? XUCHAO.wave.contactRadius : DELIVERY.directTolerance)) continue;
            booked.set(hit.seq, (booked.get(hit.seq) ?? 0) + m.actor.damage);
        }
        return booked;
    }

    private place(m: Member, threat: FieldThreat, frame: Frame, remaining: number, rescue: boolean, previous?: Intent, fixed?: RoadPoint) {
        const { tick } = frame, { actor, id } = m, here = actor.position;
        const p = this.attack(m, tick), rear = isRear(id), target = threat.target;
        const projection = threat.at(Math.min(threat.gateTick - 1,
            tick + ticks(distance(here, target.at) / (actor.fieldSpeed + target.enemy.speed))));
        if (!rescue && projection.y < this.road.endY - this.road.length * HERO_FIELD.engagementDepth &&
            threat.gateTick - tick > ticks(HERO_FIELD.lookAhead)) return;
        const lead = p.windup * (rear ? HERO_FIELD.rangedLead : HERO_FIELD.meleeLead);
        const y = Math.min(this.road.endY, projection.y + lead);
        const x = projection.x, dx = p.windup * HERO_FIELD.sideLead;
        const side = this.preferredSide(m);
        const { left, right } = this.road.roadFootprintBounds(y, footprint);
        const points = [here, { x: x + side * dx, y }, { x: x - side * dx, y }, { x, y },
            { x: x + side * dx, y: Math.max(this.road.pointAt(0).y, Math.min(y, projection.y - lead)) }];
        if (rear) points.push({ x: side < 0 ? left : right, y }, { x: side < 0 ? right : left, y });
        if (previous && previous.seq === target.enemy.seq && tick < previous.until) points.unshift(previous.at);
        let best: Intent | undefined;
        const expectedGate = (threat.gateTick - tick) * RULE.step, boss = ENEMIES[target.enemy.kind].boss;
        const w = HERO_FIELD.priority, role = HERO_TACTICS.scores;
        for (const point of fixed ? [fixed] : points) {
            if (point === here && here.y > this.road.endY) continue;
            const at = point === here ? here : this.fit(point.x, point.y);
            const moveTicks = ticks(distance(here, at) / actor.fieldSpeed);
            const start = Math.max(tick + moveTicks, Math.ceil(actor.fieldReadyAt));
            const contact = start + (id === XUCHAO.summon.actorId ? this.attack(m, start).delay : p.delay);
            if (contact >= threat.gateTick || !this.canAttack(id, threat, start) ||
                distance(at, threat.at(start)) > p.windup) continue;
            const aim = threat.at(contact);
            if (!rear && distance(at, aim) > p.hit) continue;
            // 徐超的能量波和外卖有实际落点，发射顺序与攻击执行器保持一致。
            if (id === DELIVERY.actorId && distance(aim, threat.at(start + Math.round(p.delay * DELIVERY.lead))) > p.radius) continue;
            const coverage = this.coverage(m, threat, at, aim, contact, p);
            const damage = actor.damage;
            const time = (contact - tick) * RULE.step;
            const control = (id === SONGLEI.actorId || id === ZHAO.actorId) && remaining > damage &&
                (!boss || contact >= (target.enemy.hardControlReadyAt ?? 0));
            const travel = m.travel;
            const reversing = travel && moveTicks > 0 && (at.x - here.x) * travel.x + (at.y - here.y) * travel.y < 0;
            const score = (rescue ? -time * w.travel + Number(damage >= remaining) * w.damage :
                w.urgency / (1 + expectedGate) - time * w.travel + Math.min(1, damage / remaining) * w.damage) +
                (rescue ? Math.min(2, coverage) : coverage) * w.cover + Number(control) * role.controlOpportunity +
                (boss && id === HERO.actorId ? w.boss : 0) +
                (id === ERNAN.actorId && !spiced(target.enemy, tick) && remaining > damage ?
                    frame.towerCoverage({ enemy: target.enemy, at: aim }) * role.towerArea : 0) +
                (previous?.seq === target.enemy.seq ? w.stick : 0) +
                (previous && distance(previous.at, at) <= .01 && tick < previous.until ? w.stick : 0) -
                (reversing ? role.reverse * (rescue ? .3 : 1) : 0) -
                this.spacing(m, here, at) * (rescue ? role.spacing / 3 : role.spacing) -
                Number(isPair(id) && (at.x - x) * side < 0) * role.flank -
                Number(rear && here !== at && at.y < aim.y) * role.band;
            if (!best || score > best.score) best = { seq: target.enemy.seq, at: { ...at }, hitTick: contact, damage, score,
                until: previous && previous.seq === target.enemy.seq && distance(at, previous.at) <= .01 && previous.until > tick
                    ? previous.until : tick + ticks(HERO_FIELD.moveCommitSeconds), rescue };
        }
        return best;
    }

    private coverage(m: Member, chosen: FieldThreat, at: RoadPoint, aim: RoadPoint, time: number, p: ReturnType<HeroFieldDirector["attack"]>) {
        if (!p.count) return 0;
        const { id } = m, dx = aim.x - at.x, dy = aim.y - at.y;
        const four = id === HERO.actorId || id === SONGLEI.actorId, length = Math.hypot(dx, dy) || 1;
        const ux = four ? (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0) : dx / length;
        const uy = four ? (Math.abs(dx) > Math.abs(dy) ? 0 : Math.sign(dy)) : dy / length;
        const center = id === ZHAIYI.actorId ? at : aim;
        let count = 0;
        for (const other of this.threats.values()) {
            if (other === chosen || other.gateTick <= time) continue;
            const spot = other.at(time);
            const d = distance(spot, at);
            if (p.radius ? distance(spot, center) <= p.radius && (id !== ZHAIYI.actorId ||
                distance(other.at(time + ticks(this.effects.auraCadence)), center) <= p.radius) :
                d <= p.hit && (spot.x - at.x) * ux + (spot.y - at.y) * uy >= d * p.sweep) count++;
            if (count >= Math.min(p.count, HERO_FIELD.candidates)) break;
        }
        return count;
    }

    private preferredSide(m: Member) {
        if (isPair(m.id)) return m.id === XUCHAO.actorId ? -this.companionSide : this.companionSide;
        return m.slot === 1 ? 1 : -1;
    }

    private watch(m: Member) {
        const { rear, front, companion } = HERO_TACTICS.watchDepth;
        const depth = isRear(m.id) ? rear : m.id === XUCHAO.summon.actorId ? companion : front;
        const y = this.road.endY - HERO_FIELD.watchDepth * depth;
        const { left, right } = this.road.roadFootprintBounds(y, footprint);
        const offset = isPair(m.id) ? this.preferredSide(m) * Math.abs(HERO_TACTICS.formationOffsets[0]) : HERO_TACTICS.formationOffsets[m.slot];
        return { x: (left + right) / 2 + (right - left) * offset, y };
    }

    private fit(x: number, y: number) {
        const { left, right } = this.road.roadFootprintBounds(y, footprint);
        return { x: Math.max(left, Math.min(right, x)), y };
    }

    private spacing(m: Member, from: RoadPoint, to: RoadPoint) {
        const glide = (a: RoadPoint, b: RoadPoint, speed: number) => {
            const gap = distance(a, b), t = gap ? Math.min(1, speed * HERO_TACTICS.routeLookSeconds / gap) : 0;
            return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        };
        const next = glide(from, to, m.actor.fieldSpeed);
        let score = 0;
        for (const other of this.members) {
            if (other === m || other.phase !== "active") continue;
            const theirStart = other.actor.position, theirEnd = this.intents.get(other.id)?.at ?? theirStart;
            const theirNext = glide(theirStart, theirEnd, other.actor.fieldSpeed);
            const gap = HERO_TACTICS.companionGap * (isPair(m.id) && isPair(other.id) ? 1 : .5);
            const relative = { x: from.x - theirStart.x, y: from.y - theirStart.y };
            const dx = next.x - theirNext.x - relative.x, dy = next.y - theirNext.y - relative.y;
            const length = dx * dx + dy * dy;
            const t = length ? Math.max(.5, Math.min(1, -(relative.x * dx + relative.y * dy) / length)) : 1;
            const near = Math.hypot(relative.x + dx * t, relative.y + dy * t);
            score += Math.max(0, 1 - near / gap) + Math.max(0, 1 - distance(to, theirEnd) / gap);
        }
        return score;
    }
}
