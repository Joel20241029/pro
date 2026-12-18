import { ERJIE } from "../config/ErjieHeroConfig";
import { CAODAZHUANG } from "../config/CaodazhuangHeroConfig";
import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
import { HANDA } from "../config/HandaHeroConfig";
import { MENGZHAOYI } from "../config/MengzhaoyiHeroConfig";
import { MINGBO, MINGBO_CONTACT_SECONDS } from "../config/MingboHeroConfig";
import { ZHOUBO } from "../config/ZhouboHeroConfig";
import { LONGLONG } from "../config/LonglongHeroConfig";
import { HERO_TEAM, HERO_FIELD } from "../config/HeroTeamConfig";
import { WAVE_RHYTHM, heroCombatMode, heroPressureAction, straightHeroEffects, type WaveRhythm } from "../config/DefenseConfig";
import { HERO, SONGLEI } from "../config/HeroConfig";
import { DELIVERY_HERO as DELIVERY } from "../config/DeliveryHeroConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import { ERNAN } from "../config/ErnanHeroConfig";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { XUCHAO } from "../config/XuchaoHeroConfig";
import { ERBAI, erbaiTargets } from "../config/ErbaiHeroConfig";
import type { erbaiHeavySwing } from "../config/HeroSkillConfig";
import { ENEMIES, RULE } from "./GameConfig";
import { enemyPoint, type BattleRoad, type RoadPoint } from "./BattleRoad";
import type { HeroAttackBoost, HeroAttackBoostSource, HeroDance } from "./HeroDance";
import type { Enemy } from "./BattleSimulation";
import type { HeroChoice } from "./GameState";
import type { HeroTarget } from "./HeroSortie";
import { deliveryEnemySlow, zhaoAirborne } from "./DeliverySortie";
import { spiced } from "./ErnanSortie";

export interface FieldOrder {
    at: RoadPoint;
    /** 飞吻命中后站定，取消未出手动作；已离手的攻击仍由原演员结算。 */
    charmed?: true;
    target?: HeroTarget;
    aim?: RoadPoint;
    /** 特殊场按松手时的实际运动阶段重算旭勇落点，不改变旧场或其他英雄的瞄准方式。 */
    deliveryLanding?: RoadPoint;
    travel?: boolean;
    /** 从村内步行重新入场。保持投射物结算，暂缓触发该英雄的新技能。 */
    returningFromTeleport?: true;
    retreat?: boolean;
    steady?: boolean;
}

export interface FieldContact {
    seq: number; tick: number; point?: RoadPoint; origin?: RoadPoint; range?: number;
    facing?: RoadPoint; sweep?: number; damage?: number; boost?: HeroAttackBoost; release?: number;
}
export interface FieldActor {
    /** 四辈儿分身只走原职业普攻路径，独立实例不触发额外技能。 */
    basicOnly?: boolean;
    /** 辅助使用巡走目标，不参与抢怪或预占伤害。 */
    fieldPatrolAt?(tick: number): RoadPoint;
    /** 变身和登场尚未完成时不能复制。 */
    canCopyBasic?(tick: number): boolean;
    /** 战前快照锁定形态的英雄可以显式声明本场是远程。 */
    fieldRanged?: boolean;
    /** 马国成与曹大壮按本场规则冻结的起手和接触距离，调度预判和演员出手共用。 */
    readonly fieldReach?: { windup: number; hit: number };
    position: RoadPoint;
    damage: number;
    fieldSpeed: number;
    fieldMoveScale?: number;
    fieldReadyAt: number;
    dance?: HeroDance;
    teamBoost?: HeroAttackBoostSource;
    /** 常驻支援技能在调度前推进，状态有变化时立即重排攻击。 */
    advanceSupport?(tick: number, charmed?: boolean): boolean;
    fieldContact(tick: number): FieldContact | undefined;
    fieldBusy(tick: number): boolean;
    /** 首次可能接触的实际战斗秒。旧调度仍使用原来的估算。 */
    fieldImpactDelay?(tick: number): number;
    rules?: { range: number; radius: number; splashTargets: number; splashRatio?: number; delay?: number };
    auraRadius?: number;
    auraRangeAt?(tick: number): number;
    fieldErbaiHeavy?: ReturnType<typeof erbaiHeavySwing>;
    singleParalysis?: boolean;
    /** 加急纸袋的落点必定溅射，离手后不再依赖直击目标。 */
    deliveryExpress?: boolean;
    /** 可选的穿门后抵达点，例如旭勇须骑到路肩才能下车。 */
    fieldArrivalAt?: RoadPoint;
    // 只读战斗数据供 V5 使用。旧调度继续使用 fieldContact 和原有评分。
    fieldSkillReadyAt?: number;
    readonly fieldTotemWave?: { from: RoadPoint; targets: readonly number[]; contact: number };
    inTotem?(kind: "buff", at: RoadPoint, tick: number): boolean;
    readonly fieldCanCopy?: boolean;
    fieldReleaseDelay?: number;
    fieldTacticalDamage?(enemy: Enemy, tick: number, boost: HeroAttackBoost, ratio?: number): number;
    fieldTacticalContact?(tick: number): FieldContact | undefined;
    fieldTeamContacts?(tick: number): readonly FieldContact[];
    fieldAim?(enemy: Enemy, at: RoadPoint, slow: number): RoadPoint;
    fieldWhirl?: { starts: number | null; pulse: number; duration: number; radius: number; hitEnemies?: ReadonlySet<number> };
    fieldAuraState?: { period: number; elapsed(seq: number): number; damage(enemy: Enemy, pulses: number, tick: number): number };
}
type Phase = "waiting" | "entering" | "active" | "retreating" | "resting";
type Member = { id: HeroChoice; actor: FieldActor; slot: number; phase: Phase; until: number;
    fightTicks: number; restTicks: number; target?: number;
    pursuit?: { option: Option; until: number; initiallyInReach: boolean }; };
type Option = { target: HeroTarget; at: RoadPoint; aim: RoadPoint; score: number; };
const ticks = (seconds: number) => Math.round(seconds / RULE.step);
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);
export function fieldProfile(id: HeroChoice, actor: FieldActor, action: NonNullable<ReturnType<typeof heroPressureAction>>,
    heroEffects: NonNullable<ReturnType<typeof straightHeroEffects>>) {
    if (id === DELIVERY.actorId) return { windup: actor.rules!.range, hit: actor.rules!.range,
        delay: DELIVERY.windupSeconds + DELIVERY.flightSeconds, radius: actor.rules!.radius, count: actor.rules!.splashTargets, sweep: -1 };
    if (id === ZHAO.actorId) return { windup: actor.rules!.range, hit: actor.rules!.range,
        delay: ZHAO.windupSeconds + ZHAO.flightSeconds, radius: action.zhaoSplashRadius, count: action.zhaoSplashTargets, sweep: -1 };
    if (id === ZHOUBO.actorId) return { windup: actor.rules!.range, hit: actor.rules!.range,
        delay: actor.rules!.delay!, radius: actor.rules!.radius, count: actor.rules!.splashTargets, sweep: -1 };
    if (id === LONGLONG.actorId) return { windup: LONGLONG.note.range, hit: LONGLONG.note.range,
        delay: LONGLONG.note.windup + LONGLONG.note.flight, radius: 0, count: 0, sweep: -1 };
    if (id === CAODAZHUANG.actorId) return { ...actor.fieldReach!,
        delay: actor.fieldImpactDelay!(0), radius: 0, count: 0, sweep: -1 };
    if (id === MENGZHAOYI.actorId) return { windup: MENGZHAOYI.shot.range, hit: MENGZHAOYI.shot.range,
        delay: actor.fieldImpactDelay!(0), radius: 0, count: 0, sweep: -1 };
    if (id === XUCHAO.actorId) return { windup: XUCHAO.wave.range, hit: XUCHAO.wave.range,
        delay: XUCHAO.wave.windup + XUCHAO.wave.flight, radius: 0, count: 0, sweep: -1 };
    if (id === ERNAN.actorId) return { windup: ERNAN.windupRange * action.noodleReach, hit: ERNAN.hitRange * action.noodleReach,
        delay: ERNAN.contactSeconds, radius: 0, count: action.noodleSplashTargets, sweep: ERNAN.sweepCos };
    if (id === ZHAIYI.actorId) return { windup: ZHAIYI.windupRange * action.zhaiyiReach, hit: ZHAIYI.hitRange * action.zhaiyiReach,
        delay: ZHAIYI.contactSeconds, radius: actor.auraRadius!, count: Infinity, sweep: -1 };
    if (id === ERBAI.actorId) return { windup: ERBAI.windupRange * action.erbaiReach, hit: ERBAI.hitRange * action.erbaiReach,
        delay: ERBAI.contactSeconds,
        radius: 0, count: ERBAI.crowdTargets - 1, sweep: ERBAI.sweepCos };
    if (id === HANDA.actorId) return { windup: actor.rules!.range, hit: actor.rules!.range,
        delay: actor.fieldImpactDelay!(0), radius: 0, count: 0, sweep: actor.fieldRanged ? -1 : HANDA.night.sweep };
    if (id === ERJIE.actorId) return { windup: ERJIE.strike.windupRange, hit: ERJIE.strike.hitRange,
        delay: actor.fieldImpactDelay!(0), radius: 0, count: 0, sweep: ERJIE.strike.sweep };
    if (id === MAGUOCHENG.actorId) return { ...actor.fieldReach!,
        delay: actor.fieldImpactDelay!(0), radius: 0, count: 0, sweep: MAGUOCHENG.strike.sweep };
    if (id === MINGBO.actorId) return { windup: MINGBO.strike.windupRange, hit: MINGBO.strike.hitRange,
        delay: MINGBO_CONTACT_SECONDS, radius: 0, count: 0, sweep: MINGBO.strike.sweep };
    const melee = id === SONGLEI.actorId ? SONGLEI : HERO;
    const interval = id === SONGLEI.actorId ? SONGLEI.interval * action.electricInterval : HERO.duel.interval * heroEffects.bottleInterval;
    return { windup: melee.windupRange * action.meleeReach, hit: melee.hitRange * action.meleeReach,
        delay: Math.ceil(ticks(interval) * HERO.strikeFrames[0] / HERO.attackFrames) * RULE.step,
        radius: 0, count: actor.singleParalysis ? 0 : action.meleeSideTargets, sweep: HERO.sweepCos };
}

export function fieldTour(id: HeroChoice, team: boolean, scale: number) {
    // 常驻调度，进场后守到本场结束。
    if (id === ZHOUBO.actorId || id === MINGBO.actorId || id === ERJIE.actorId || id === MAGUOCHENG.actorId || id === MENGZHAOYI.actorId ||
        id === HANDA.actorId || id === CAODAZHUANG.actorId) return { fightSeconds: Infinity, restSeconds: 0 };
    if (id === ERNAN.actorId) return { fightSeconds: HERO_FIELD.ernanFight, restSeconds: HERO_FIELD.ernanRest };
    const solo = id === DELIVERY.actorId ? DELIVERY.solo : id === ZHAO.actorId ? ZHAO :
        id === ZHAIYI.actorId ? ZHAIYI.tour : id === ERBAI.actorId ? ERBAI.tour : id === XUCHAO.actorId ? XUCHAO.tour : id === LONGLONG.actorId ? LONGLONG.tour :
        { fightSeconds: HERO.extendedSortieSeconds, restSeconds: HERO.restSeconds };
    const base = team ? HERO_TEAM.profiles[id] : solo;
    return { fightSeconds: base.fightSeconds * scale, restSeconds: base.restSeconds };
}

/** 每夜独立的选位与轮换。预测用于调度，伤害继续由英雄在接触帧结算。 */
export class HeroScheduler {
    private readonly members: Member[];
    private readonly mouth: RoadPoint;
    private lastRest = -Infinity;
    private lastResume = -Infinity;
    private readonly action: NonNullable<ReturnType<typeof heroPressureAction>>;
    private readonly heroEffects: NonNullable<ReturnType<typeof straightHeroEffects>>;

    constructor(private readonly road: BattleRoad, roster: readonly [HeroChoice, FieldActor][], scale: number,
        readonly stable = false, private readonly continuous = false, rhythm?: WaveRhythm) {
        const mode = heroCombatMode(rhythm ?? WAVE_RHYTHM.heroPressure);
        this.action = heroPressureAction(mode)!;
        this.heroEffects = straightHeroEffects(mode)!;
        this.mouth = road.pointAt(road.length);
        this.members = roster.map(([id, actor], slot) => {
            const tour = fieldTour(id, roster.length > 1, scale);
            return { id, actor, slot, phase: "waiting", until: ticks(slot * HERO_TEAM.entrySeconds),
                fightTicks: ticks(tour.fightSeconds), restTicks: ticks(tour.restSeconds) };
        });
    }
    visible(id: HeroChoice) { return this.members.some(m => m.id === id && (m.phase !== "waiting" || m.slot === 0)); }
    entered(id: HeroChoice) { return this.members.some(m => m.id === id && m.phase !== "waiting" && m.phase !== "entering"); }
    resting(id: HeroChoice) { return this.members.some(m => m.id === id && m.phase === "resting"); }
    order(id: HeroChoice, tick: number, targets: readonly HeroTarget[], towerCoverage: (target: HeroTarget) => number, frozen: boolean): FieldOrder | undefined {
        const m = this.members.find(member => member.id === id)!;
        const here = m.actor.position;
        if (m.phase === "waiting") {
            if (tick < m.until) return;
            m.phase = "entering";
        }
        if (m.phase === "entering") {
            if (distance(here, this.mouth) > .01) {
                const at = Math.abs(here.x - this.mouth.x) > .01 && here.y > HERO.gateY
                    ? { x: this.mouth.x, y: here.y } : this.mouth;
                return { at, travel: true };
            }
            m.phase = "active";
            m.until = Infinity;
        }
        if (m.phase === "active" && tick >= m.until) {
            m.target = undefined;
            m.pursuit = undefined;
            if (!m.actor.fieldBusy(tick) && tick - this.lastRest >= ticks(HERO_TEAM.separationSeconds)) {
                m.phase = "retreating";
                this.lastRest = tick;
            } else return { at: here };
        }
        const offsets = this.stable ? HERO_FIELD.roadRearOffsets : HERO_FIELD.rearOffsets;
        const depth = this.stable ? HERO_FIELD.roadRearDepth : HERO_FIELD.rearDepth;
        const rear = { x: this.mouth.x + offsets[m.slot], y: this.road.endY + depth };
        if (m.phase === "retreating") {
            if (distance(here, rear) > .01) return { at: here.y < rear.y ? { x: here.x, y: rear.y } : rear, travel: true, retreat: true };
            m.phase = "resting";
            m.until = tick + m.restTicks;
        }
        if (m.phase === "resting") {
            if (tick < m.until || tick - this.lastResume < ticks(HERO_TEAM.separationSeconds)) return { at: rear, retreat: true };
            m.phase = "active";
            m.until = Infinity;
            this.lastResume = tick;
        }
        if (m.actor.fieldBusy(tick)) return { at: here };
        const prior = this.stable ? this.committedMove(m, tick, targets, frozen) : undefined;
        const best = prior ?? this.choose(m, tick, targets, towerCoverage, frozen);
        if (this.stable && !prior) m.pursuit = best && {
            option: best, until: tick + ticks(HERO_FIELD.moveCommitSeconds),
            initiallyInReach: distance(here, best.target.at) <= fieldProfile(id, m.actor, this.action, this.heroEffects).windup
        };
        if (!best) {
            m.target = undefined;
            const hold = { x: this.mouth.x + HERO_FIELD.watchOffsets[m.slot], y: this.road.endY - HERO_FIELD.watchDepth };
            return { at: here.y > this.road.endY && Math.abs(here.x - hold.x) > .01 ? { x: hold.x, y: here.y } : hold };
        }
        m.target = best.target.enemy.seq;
        const inPlace = distance(here, best.at) < .01;
        if (!this.continuous && inPlace && tick >= m.actor.fieldReadyAt && m.until === Infinity) m.until = tick + m.fightTicks;
        const safeApproach = here.y > this.road.endY && Math.abs(here.x - best.at.x) > .01;
        return { at: safeApproach ? { x: best.at.x, y: here.y } : best.at, target: inPlace ? best.target : undefined, aim: best.aim };
    }

    private committedMove(m: Member, tick: number, targets: readonly HeroTarget[], frozen: boolean) {
        const task = m.pursuit, here = m.actor.position;
        if (!task || tick >= task.until || distance(here, task.option.at) <= HERO_FIELD.nearWaypoint) return;
        const available = (t: HeroTarget) => t.enemy.hp > 0 && t.enemy.progress < this.road.length &&
            !zhaoAirborne(t.enemy, tick) && (m.id !== SONGLEI.actorId || (t.enemy.paralyzedUntil ?? 0) <= tick);
        const target = targets.find(t => t.enemy.seq === task.option.target.enemy.seq && available(t));
        if (!target) return;
        const p = fieldProfile(m.id, m.actor, this.action, this.heroEffects);
        if (!task.initiallyInReach && distance(here, target.at) <= p.windup && tick >= m.actor.fieldReadyAt) return;
        const timeToWall = (t: HeroTarget) => {
            const speed = t.enemy.speed * (1 - Math.max(t.enemy.slowTicks > 0 ? t.enemy.slow : 0, deliveryEnemySlow(t.enemy, tick)));
            return (this.road.length - t.enemy.progress) / speed + Math.max(0, (t.enemy.paralyzedUntil ?? tick) - tick) * RULE.step;
        };
        if (!frozen && here.y <= this.road.endY && tick >= m.actor.fieldReadyAt && targets.some(t => {
            if (t === target || !available(t) || (t.enemy.paralyzedUntil ?? 0) > tick || distance(here, t.at) > p.windup) return false;
            const deadline = timeToWall(t);
            return deadline > p.delay && deadline - p.delay < HERO_FIELD.urgentWindow && deadline < timeToWall(target);
        })) return;
        return { ...task.option, target };
    }

    private choose(m: Member, tick: number, targets: readonly HeroTarget[], towerCoverage: (target: HeroTarget) => number, frozen: boolean) {
        const { actor, id } = m, here = actor.position, p = fieldProfile(id, actor, this.action, this.heroEffects);
        const heroEffects = this.heroEffects;
        const ranged = id === DELIVERY.actorId || id === ZHAO.actorId || id === XUCHAO.actorId;
        const speed = (t: HeroTarget) => t.enemy.speed * (1 - Math.max(t.enemy.slowTicks > 0 ? t.enemy.slow : 0, deliveryEnemySlow(t.enemy, tick)));
        const stop = (t: HeroTarget) => Math.max(0, (t.enemy.paralyzedUntil ?? tick) - tick) * RULE.step;
        const seconds = (t: HeroTarget) => (frozen ? HERO_FIELD.lookAhead : 0) + stop(t) + (this.road.length - t.enemy.progress) / speed(t);
        const predict = (t: HeroTarget, time: number) => enemyPoint({ ...t.enemy, progress: Math.min(this.road.length,
            t.enemy.progress + (frozen ? 0 : speed(t) * Math.max(0, time - stop(t)))) });
        const live = targets.filter(t => t.enemy.hp > 0 && t.enemy.progress < this.road.length && !zhaoAirborne(t.enemy, tick));
        const candidates = live.filter(t => id !== SONGLEI.actorId || (t.enemy.paralyzedUntil ?? 0) <= tick)
            .sort((a, b) => seconds(a) - seconds(b) || a.enemy.seq - b.enemy.seq).slice(0, HERO_FIELD.candidates);
        let best: Option | undefined;
        for (const target of candidates) {
            const enemy = target.enemy, deadline = seconds(target);
            let booked = 0, assigned = 0;
            for (const other of this.members) {
                if (other === m || other.phase !== "active") continue;
                const contact = other.actor.fieldContact(tick);
                if (contact?.seq === enemy.seq && contact.tick >= tick && (contact.tick - tick) * RULE.step < deadline) {
                    const spot = predict(target, (contact.tick - tick) * RULE.step);
                    const origin = contact.origin;
                    const inRange = !origin || distance(origin, spot) <= contact.range!;
                    const facing = contact.facing;
                    const inSweep = !facing || (spot.x - origin!.x) * facing.x + (spot.y - origin!.y) * facing.y >=
                        distance(origin!, spot) * contact.sweep!;
                    if (inRange && inSweep && (!contact.point || distance(contact.point, spot) <=
                        (other.id === XUCHAO.actorId ? XUCHAO.wave.contactRadius : DELIVERY.directTolerance)))
                        booked += other.actor.damage;
                }
                if (other.target === enemy.seq && other.until > tick + ticks(HERO_FIELD.handoffWindow)) assigned++;
            }
            if (booked >= enemy.hp) continue;
            const intercept = predict(target, Math.min(deadline, distance(here, target.at) / (actor.fieldSpeed + speed(target))));
            const ahead = Math.min(this.road.endY, intercept.y + p.windup * (ranged ? HERO_FIELD.rangedLead : HERO_FIELD.meleeLead));
            if (ahead < this.road.endY - this.road.length * HERO_FIELD.engagementDepth && deadline > HERO_FIELD.lookAhead) continue;
            const edges = this.road.roadFootprintBounds(ahead, { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 });
            const side = target.at.x < this.mouth.x ? -1 : 1;
            const x = ranged ? (side < 0 ? edges.left : edges.right) : intercept.x +
                (assigned ? here.x < intercept.x ? -1 : 1 : side) * p.windup * HERO_FIELD.sideLead;
            const at = { x: Math.max(edges.left, Math.min(edges.right, x)), y: ahead };
            const options = here.y <= this.road.endY ? [here, at] : [at];
            for (const point of options) {
                const walk = distance(here, point) / actor.fieldSpeed;
                const start = Math.max(walk, (actor.fieldReadyAt - tick) * RULE.step);
                const hit = start + p.delay;
                const aim = predict(target, hit);
                if (hit > deadline || distance(point, predict(target, start)) > p.windup ||
                    !ranged && (distance(point, aim) > p.hit || point === here && distance(point, target.at) > p.windup)) continue;
                const dx = aim.x - point.x, dy = aim.y - point.y, length = Math.hypot(dx, dy) || 1;
                const four = id === HERO.actorId || id === SONGLEI.actorId;
                const ux = four ? (Math.abs(dx) > Math.abs(dy) ? Math.sign(dx) : 0) : dx / length;
                const uy = four ? (Math.abs(dx) > Math.abs(dy) ? 0 : Math.sign(dy)) : dy / length;
                const center = id === ZHAIYI.actorId ? point : id === DELIVERY.actorId
                    ? predict(target, start + DELIVERY.windupSeconds + DELIVERY.flightSeconds * DELIVERY.lead) : aim;
                let cover = 0;
                if (p.count) for (const secondary of live) {
                    if (secondary === target) continue;
                    const spot = predict(secondary, hit), d = distance(spot, point);
                    if (p.radius ? distance(spot, center) <= p.radius &&
                        (id !== ZHAIYI.actorId || distance(predict(secondary, hit + heroEffects.auraCadence * RULE.battleSpeed), center) <= p.radius)
                        : d <= p.hit && (spot.x - point.x) * ux + (spot.y - point.y) * uy >= d * p.sweep) cover++;
                }
                if (id === ERBAI.actorId) cover = erbaiTargets(cover + 1) - 1;
                const boss = ENEMIES[enemy.kind].boss;
                const damage = actor.damage * (id === HERO.actorId && boss ? HERO.duel.bossMultiplier * heroEffects.bottleBossBoost : 1);
                const control = id === ZHAO.actorId || id === SONGLEI.actorId && (!actor.singleParalysis || enemy.paralyzedUntil === undefined);
                const w = HERO_FIELD.priority;
                const handoff = this.members.some(other => other !== m && other.phase === "active" &&
                    other.until <= tick + ticks(HERO_FIELD.handoffWindow) && other.target === enemy.seq);
                const score = w.urgency / (1 + deadline) + Math.min(1, damage / (enemy.hp - booked)) * w.damage +
                    Math.min(p.count, cover) * w.cover - hit * w.travel -
                    (assigned && !boss && deadline > HERO_FIELD.supportDeadline ? w.claim : 0) +
                    (m.target === enemy.seq ? w.stick : 0) + (handoff ? w.stick : 0) +
                    (boss && (id === HERO.actorId || id === ZHAO.actorId) ? w.boss : 0) +
                    (control && deadline < HERO_FIELD.supportDeadline && enemy.hp > damage ? w.control : 0) +
                    (id === ERNAN.actorId && enemy.hp > damage && !spiced(enemy, tick) ? towerCoverage(target) * w.spice : 0);
                if (!best || score > best.score) best = { target, at: point, aim, score };
            }
        }
        return best;
    }
}
