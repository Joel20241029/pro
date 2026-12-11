import { MAGUOCHENG } from "../config/MaguochengHeroConfig";
import { HANDA } from "../config/HandaHeroConfig";
import { MENGZHAOYI } from "../config/MengzhaoyiHeroConfig";
import { MINGBO } from "../config/MingboHeroConfig";
import { ZHOUBO } from "../config/ZhouboHeroConfig";
import { DELIVERY_HERO as DELIVERY } from "../config/DeliveryHeroConfig";
import { ERBAI } from "../config/ErbaiHeroConfig";
import { ERNAN } from "../config/ErnanHeroConfig";
import { HERO, SONGLEI, ZHIZHUO_WHIRL } from "../config/HeroConfig";
import { HERO_SKILLS } from "../config/HeroSkillConfig";
import { HERO_FIELD, HERO_SKILL_TACTICS } from "../config/HeroTeamConfig";
import { LONGLONG } from "../config/LonglongHeroConfig";
import { XUCHAO } from "../config/XuchaoHeroConfig";
import { ZHAIYI } from "../config/ZhaiyiHeroConfig";
import { ZHAO } from "../config/ZhaoHeroConfig";
import type { heroPressureAction } from "../config/DefenseConfig";
import type { RoadPoint } from "./BattleRoad";
import { deliveryEnemySlow, zhaoAirborne } from "./DeliverySortie";
import { ENEMIES, RULE } from "./GameConfig";
import type { FieldThreat } from "./FieldThreat";
import type { HeroChoice } from "./GameState";
import { BASE_HERO_COMBAT, boostedHeroDamage, type HeroAttackBoost } from "./HeroDance";
import type { FieldActor, FieldContact } from "./HeroScheduler";

export type FieldUnit = HeroChoice | typeof XUCHAO.summon.actorId;
export type FieldAttack = { windup: number; hit: number; delay: number; radius: number; count: number; sweep: number };
export type FieldImpact = { seq: number; tick: number; damage: number };
type AttackAssessment = { aim: RoadPoint; hits: FieldImpact[]; bonus: number };
type AttackShape = { radius: number; count: number; range: number; facing?: RoadPoint; sweep?: number };
type TimedImpact = FieldImpact & { source: number };

// 顺序与 BattleSimulation 同一步的英雄、战技、撞门一致。
const actors = [HERO.actorId, SONGLEI.actorId, ERNAN.actorId, ERBAI.actorId, ZHAIYI.actorId,
    DELIVERY.actorId, ZHAO.actorId, XUCHAO.actorId, XUCHAO.summon.actorId, LONGLONG.actorId, ZHOUBO.actorId, MINGBO.actorId, MENGZHAOYI.actorId, HANDA.actorId, MAGUOCHENG.actorId] as const;
const playerSkill = actors.length;
const gate = playerSkill + 1;
const skillTactics = HERO_SKILL_TACTICS;
const distance = (a: RoadPoint, b: RoadPoint) => Math.hypot(a.x - b.x, a.y - b.y);

export class FieldDamageSchedule {
    private readonly byEnemy = new Map<number, TimedImpact[]>();
    private first = Infinity;

    elapsed(tick: number) { return tick > this.first; }

    reserve(id: FieldUnit | "player", hits: readonly FieldImpact[]) {
        const source = id === "player" ? playerSkill : actors.indexOf(id);
        for (const hit of hits) {
            this.first = Math.min(this.first, hit.tick);
            const existing = this.byEnemy.get(hit.seq);
            const impact = { ...hit, source };
            if (existing) existing.push(impact);
            else this.byEnemy.set(hit.seq, [impact]);
        }
    }

    remaining(threat: FieldThreat, tick: number, id?: FieldUnit) {
        const order = id ? actors.indexOf(id) : gate;
        let health = threat.target.enemy.hp;
        for (const hit of this.byEnemy.get(threat.target.enemy.seq) ?? []) {
            if (hit.tick < tick || hit.tick === tick && hit.source < order) health -= hit.damage;
        }
        return Math.max(0, health);
    }
}

/** 短期站位收益和固定动作的可验证接触。概率收益留在 bonus，永远不进伤害预约。 */
export class HeroFieldTactics {
    readonly damage = new FieldDamageSchedule();
    private readonly positions = new Map<number, Map<number, RoadPoint>>();
    private enemies: readonly FieldThreat[];

    constructor(private tick: number, private enemiesBySeq: ReadonlyMap<number, FieldThreat>, private readonly pace: number,
        private readonly action: NonNullable<ReturnType<typeof heroPressureAction>>,
        private readonly towerHits?: (threat: FieldThreat, from: number, through: number) => number,
        private readonly handaRanged = false) {
        this.enemies = [...enemiesBySeq.values()];
    }

    refresh(tick: number, threats: ReadonlyMap<number, FieldThreat>) {
        this.tick = tick;
        this.enemiesBySeq = threats;
        this.enemies = [...threats.values()];
        this.positions.clear();
    }

    ordinaryCandidates(nearGate: readonly FieldThreat[], middle: number, minimumY: number) {
        const sides: [FieldThreat[], FieldThreat[]] = [[], []];
        const groups = new Map<string, FieldThreat[]>();
        const already = new Set(nearGate);
        for (const threat of this.enemies) {
            const { x, y } = threat.target.at;
            if (y < minimumY) continue;
            const side = sides[Number(x >= middle)];
            if (!already.has(threat)) side.push(threat);
            const bin = `${Math.floor((x - middle) / skillTactics.crowdBin + .5)},${Math.floor(y / skillTactics.crowdBin)}`;
            const same = groups.get(bin);
            if (same) same.push(threat);
            else groups.set(bin, [threat]);
        }
        const groupCenters = [...groups.values()].filter(group => group.length > 1)
            .sort((a, b) => b.length - a.length || a[0].gateTick - b[0].gateTick)
            .slice(0, skillTactics.crowdCandidates).map(group => group[Math.floor(group.length / 2)]);
        const lateral = sides.map(side => side.sort((a, b) => a.gateTick - b.gateTick || a.target.enemy.seq - b.target.enemy.seq)
            .slice(0, skillTactics.sideCandidates));
        return [...new Set([...nearGate, ...lateral[0], ...lateral[1], ...groupCenters])];
    }

    private rangedAtGate(id: FieldUnit) { return id === DELIVERY.actorId || id === ZHAO.actorId || id === HANDA.actorId && this.handaRanged; }

    viable(threat: FieldThreat, tick: number, id: FieldUnit) {
        return threat.target.enemy.hp > 0 && (this.rangedAtGate(id) ? tick < threat.gateTick : tick <= threat.gateTick)
            && !zhaoAirborne(threat.target.enemy, tick) && (id !== SONGLEI.actorId || tick >= (threat.target.enemy.paralyzedUntil ?? 0));
    }

    specialThreat(threat: FieldThreat, tick: number) {
        const enemy = threat.target.enemy, kind = ENEMIES[enemy.kind];
        const originalReinforcement = kind.summon && !enemy.nanlou ? RULE.summonTicks[enemy.summoned] : undefined;
        const reinforcement = enemy.nanlou?.nextRelease ?? (originalReinforcement === undefined ? undefined : enemy.born + originalReinforcement);
        const soon = reinforcement !== undefined && reinforcement <= tick + this.skillTicks(HERO_SKILLS.songlei.duration);
        const nearTower = kind.disrupt && (this.towerHits?.(threat, tick, tick + this.skillTicks(HERO_SKILLS.ernan.duration)) ?? 0) > 0;
        return Number(soon) + Number(nearTower);
    }

    assess(id: FieldUnit, actor: FieldActor, threat: FieldThreat, at: RoadPoint,
        start: number, attack: FieldAttack, keepFoot: boolean, evaluateRole = true): AttackAssessment | undefined {
        const contact = start + attack.delay, enemy = threat.target.enemy;
        if ((!actor.deliveryExpress && !this.viable(threat, contact, id)) || distance(this.at(threat, start), at) > attack.windup) return;
        const boost = (actor.teamBoost ?? actor.dance)?.at(start) ?? BASE_HERO_COMBAT;
        const aim = this.at(threat, contact);
        let center = aim;
        const release = start + (actor.fieldReleaseDelay ?? 0);
        if (this.rangedAtGate(id)) {
            const releaseAt = this.at(threat, release);
            if (!this.viable(threat, release, id) || distance(releaseAt, at) > attack.windup || !this.damage.remaining(threat, release, id)) return;
            if (id === DELIVERY.actorId && actor.fieldAim) center = this.deliveryAim(actor, threat, release);
        }
        if (id === XUCHAO.actorId && !this.damage.remaining(threat, release, id)) return;
        const shape = this.shape(id, at, aim, attack);
        if (shape.range && !shape.radius && !this.inShape(at, aim, shape)) return;
        const damage = actor.fieldTacticalDamage?.(enemy, contact, boost) ?? boostedHeroDamage(actor.damage, boost);
        const hits = this.impacts(id, actor, threat, at, center, contact, damage, shape, boost.range, boost);
        if (!hits.length) return;
        const bonus = evaluateRole ? this.roleBonus(id, actor, threat, at, center, contact, damage, shape, hits, keepFoot) : 0;
        return { aim, hits, bonus };
    }

    reserveContact(id: FieldUnit, actor: FieldActor, threat: FieldThreat | undefined, hit: FieldContact) {
        const position = hit.origin ?? actor.position;
        let point = hit.point;
        if (hit.release !== undefined) {
            if (!threat || !this.viable(threat, hit.release, id) || !this.damage.remaining(threat, hit.release, id)) return;
            if (this.rangedAtGate(id) && actor.rules && distance(position, this.at(threat, hit.release)) > actor.rules.range * (hit.boost?.range ?? 1)) return;
            if (id === DELIVERY.actorId && actor.fieldAim) point = this.deliveryAim(actor, threat, hit.release);
        }
        if (id === DELIVERY.actorId && point && actor.rules && hit.range) {
            const scale = hit.range / DELIVERY.directTolerance;
            const shape = { radius: actor.rules.radius * scale, count: actor.rules.splashTargets, range: 0 };
            this.damage.reserve(id, this.impacts(id, actor, threat, position, point, hit.tick, hit.damage ?? actor.damage, shape, scale));
            return;
        }
        if (id === ZHOUBO.actorId && point && hit.range) {
            this.damage.reserve(id, this.impacts(id, actor, threat, position, point, hit.tick,
                hit.damage ?? actor.damage, { radius: hit.range, count: Infinity, range: 0 }, 1, hit.boost));
            return;
        }
        if (!threat || !this.viable(threat, hit.tick, id)) return;
        const aim = this.at(threat, hit.tick);
        if (point && distance(aim, point) > (hit.range ?? DELIVERY.directTolerance)) return;
        const range = hit.range ?? 0;
        const scale = id === ZHAO.actorId && range ? range / DELIVERY.directTolerance : 1;
        const count = id === ZHAO.actorId ? this.action.zhaoSplashTargets : id === ERNAN.actorId ? this.action.noodleSplashTargets :
            id === ERBAI.actorId ? (actor.audience?.targets ?? 1) - 1 : id === HERO.actorId ? this.action.meleeSideTargets : 0;
        const shape = { radius: id === ZHAO.actorId ? this.action.zhaoSplashRadius * scale : 0, count,
            range: this.rangedAtGate(id) ? 0 : range, facing: hit.facing, sweep: hit.sweep };
        if (hit.origin && !this.rangedAtGate(id) && !this.inShape(position, aim, shape)) return;
        this.damage.reserve(id, this.impacts(id, actor, threat, position, aim, hit.tick, hit.damage ?? actor.damage, shape, scale, hit.boost));
    }

    private deliveryAim(actor: FieldActor, threat: FieldThreat, release: number) {
        const enemy = threat.target.enemy, defenseSlow = release < this.tick + enemy.slowTicks ? enemy.slow : 0;
        const slow = Math.max(defenseSlow, deliveryEnemySlow(enemy, release), (actor.teamBoost ?? actor.dance)?.at(release).enemySlow ?? 0);
        return actor.fieldAim!({ ...enemy, progress: threat.progressAt(release) }, this.at(threat, release), slow);
    }

    reserveSustained(id: FieldUnit, actor: FieldActor) {
        const whirl = actor.fieldWhirl;
        if (whirl && whirl.starts !== null) {
            const elapsed = this.tick - whirl.starts, pulse = whirl.starts + Math.ceil(elapsed / whirl.pulse) * whirl.pulse;
            if (pulse > whirl.starts + whirl.duration) return;
            const boost = (actor.teamBoost ?? actor.dance)?.at(pulse) ?? BASE_HERO_COMBAT;
            const shape = { radius: whirl.radius * boost.range, range: 0, count: 0 };
            let open = ZHIZHUO_WHIRL.castTargets - (whirl.hitEnemies?.size ?? 0);
            const hits: FieldImpact[] = [];
            for (const threat of this.nearby(id, actor.position, shape, pulse)) {
                const enemy = threat.target.enemy;
                if (whirl.hitEnemies && !whirl.hitEnemies.has(enemy.seq) && open-- <= 0) continue;
                const bossScale = ENEMIES[enemy.kind].boss ? HERO.duel.bossMultiplier : 1;
                hits.push({ seq: enemy.seq, tick: pulse, damage: Math.floor(boostedHeroDamage(actor.damage, boost) * ZHIZHUO_WHIRL.damageMultiplier * bossScale) });
            }
            this.damage.reserve(id, hits);
        }
        const aura = actor.fieldAuraState;
        if (!aura || !actor.fieldBusy(this.tick)) return;
        const range = actor.auraRangeAt?.(this.tick) ?? 0;
        for (const target of this.nearby(id, actor.position, { radius: range, range: 0, count: 0 }, this.tick)) {
            const enemy = target.target.enemy, elapsed = aura.elapsed(enemy.seq) + 1;
            if (elapsed % aura.period === 0) this.damage.reserve(id, [{ seq: enemy.seq, tick: this.tick,
                damage: aura.damage(enemy, elapsed / aura.period, this.tick) }]);
        }
    }

    auraValue(id: FieldUnit, actor: FieldActor, origin: RoadPoint, tick: number, keepFoot: boolean) {
        const aura = actor.fieldAuraState;
        if (!aura) return 0;
        let value = 0;
        for (const other of this.enemies) {
            const seq = other.target.enemy.seq;
            const elapsed = keepFoot ? aura.elapsed(seq) : 0;
            const first = tick + aura.period - elapsed % aura.period;
            for (let i = 0; i < skillTactics.pulseSamples; i++) {
                const pulse = first + i * aura.period, range = actor.auraRangeAt?.(pulse) ?? 0;
                if (!this.viable(other, pulse, id) || distance(origin, this.at(other, pulse)) > range ||
                    distance(origin, this.at(other, Math.max(tick, pulse - aura.period))) > range) break;
                const amount = aura.damage(other.target.enemy, Math.floor(elapsed / aura.period) + 1 + i, pulse);
                value += Math.min(this.damage.remaining(other, pulse, id), amount) / Math.max(1, actor.damage);
            }
        }
        return Math.min(HERO_FIELD.candidates, value);
    }

    private shape(id: FieldUnit, from: RoadPoint, aim: RoadPoint, attack: FieldAttack): AttackShape {
        if (id === DELIVERY.actorId || id === ZHAO.actorId || id === ZHOUBO.actorId)
            return { radius: attack.radius, count: attack.count, range: 0 };
        if (id === XUCHAO.actorId || id === LONGLONG.actorId || id === MENGZHAOYI.actorId || id === HANDA.actorId && this.handaRanged) return { radius: 0, count: 0, range: 0 };
        const dx = aim.x - from.x, dy = aim.y - from.y, length = distance(aim, from);
        if (!length || id === ZHAIYI.actorId || id === XUCHAO.summon.actorId)
            return { radius: 0, count: 0, range: attack.hit };
        const fourWay = id === HERO.actorId || id === SONGLEI.actorId;
        const facing = fourWay ? Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) }
            : { x: dx / length, y: dy / length };
        return { radius: 0, count: attack.count, range: attack.hit, facing, sweep: attack.sweep };
    }

    private impacts(id: FieldUnit, actor: FieldActor, primary: FieldThreat | undefined, origin: RoadPoint, center: RoadPoint, tick: number,
        damage: number, shape: AttackShape, scale: number, boost?: HeroAttackBoost) {
        const delivery = id === DELIVERY.actorId;
        const alive = primary && this.viable(primary, tick, id) && this.damage.remaining(primary, tick, id) > 0;
        const shadowBall = id === ZHOUBO.actorId;
        if (!delivery && !shadowBall && !alive) return [];
        const direct = alive && (id === MINGBO.actorId || id === MAGUOCHENG.actorId || id === HANDA.actorId && !this.handaRanged ? this.inShape(origin, this.at(primary, tick), shape) : shadowBall ? distance(this.at(primary, tick), center) <= shape.radius :
            !delivery || distance(this.at(primary, tick), center) <= Math.min(shape.radius, DELIVERY.directTolerance * scale));
        const splashRatio = delivery ? actor.rules?.splashRatio ?? DELIVERY.solo.splashRatio : id === ZHAO.actorId ? this.action.zhaoSplashDamage :
            id === ERNAN.actorId ? this.action.noodleSplashRatio : id === HERO.actorId ? this.action.meleeSideDamage : 1;
        const secondary = shape.count ? this.nearby(id, shape.radius ? center : origin, shape, tick)
            .filter(t => !direct || t !== primary).slice(0, shape.count) : [];
        const impacts = [...(direct ? [primary!] : []), ...secondary];
        return impacts.map((threat, index) => {
            const enemy = threat.target.enemy;
            const ratio = direct && index === 0 ? 1 : splashRatio;
            const spice = id === ERNAN.actorId && tick < (enemy.ernanSpiceUntil ?? 0) ? 1 + HERO_SKILLS.ernan.damageBonus / 100 : 1;
            const amount = boost && actor.fieldTacticalDamage ? actor.fieldTacticalDamage(enemy, tick, boost, ratio) : Math.floor(damage * ratio * spice);
            return { seq: enemy.seq, tick, damage: delivery || id === ERNAN.actorId ? Math.max(1, amount) : amount };
        });
    }

    private roleBonus(id: FieldUnit, actor: FieldActor, primary: FieldThreat, origin: RoadPoint, center: RoadPoint,
        tick: number, damage: number, shape: AttackShape, hits: readonly FieldImpact[], keepFoot: boolean) {
        const enemy = primary.target.enemy, boss = ENEMIES[enemy.kind].boss, skills = HERO_SKILLS;
        const remaining = this.damage.remaining(primary, tick, id) - (hits.find(hit => hit.seq === enemy.seq)?.damage ?? 0);
        switch (id) {
            case HERO.actorId: {
                const whirl = actor.fieldWhirl;
                if (!whirl || tick < (actor.fieldSkillReadyAt ?? Infinity)) return 0;
                const visited = new Set<number>();
                for (let i = 1; i <= skillTactics.pulseSamples; i++) {
                    const pulse = tick + Math.round(whirl.duration * i / skillTactics.pulseSamples);
                    const range = whirl.radius * ((actor.teamBoost ?? actor.dance)?.at(pulse).range ?? 1);
                    for (const other of this.nearby(id, origin, { radius: range, range: 0, count: 0 }, pulse))
                        visited.add(other.target.enemy.seq);
                }
                return skills.zhizhuo.chance / 100 * Math.min(ZHIZHUO_WHIRL.castTargets, visited.size);
            }
            case SONGLEI.actorId:
                return remaining > 0 && enemy.paralyzedUntil === undefined && tick >= (enemy.hardControlReadyAt ?? 0)
                    ? skills.songlei.chance / 100 * this.controlValue(primary, tick) : 0;
            case DELIVERY.actorId: {
                const confirmedSlow = hits.reduce((sum, hit) => {
                    const target = this.enemiesBySeq.get(hit.seq)?.target.enemy;
                    if (!target) return sum;
                    const slow = actor.deliveryExpress && !ENEMIES[target.kind].boss ? skills.delivery.slowPercent / 100 : DELIVERY.patrol.slow;
                    return sum + Math.max(0, slow - Math.max(deliveryEnemySlow(target, tick),
                        tick < this.tick + target.slowTicks ? target.slow : 0, (actor.teamBoost ?? actor.dance)?.at(tick).enemySlow ?? 0));
                }, 0);
                if (actor.deliveryExpress || tick < (actor.fieldSkillReadyAt ?? Infinity)) return confirmedSlow;
                const expanded = { ...shape, radius: shape.radius * (1 + skills.delivery.radiusBonus / 100) };
                const extra = Math.min(shape.count, this.nearby(id, center, expanded, tick).length) - Math.min(shape.count, hits.length);
                return confirmedSlow + skills.delivery.chance / 100 * (extra + Math.min(shape.count, hits.length) * skills.delivery.slowPercent / 100);
            }
            case ZHAO.actorId: {
                if (remaining <= 0 || boss && tick < (enemy.hardControlReadyAt ?? 0)) return 0;
                const displaced = this.controlValue(primary, tick) - (this.towerHits?.(primary, tick, primary.gateTick - 1) ?? 0) / skillTactics.usefulTowerHits;
                const others = boss ? [] : this.nearby(id, center, shape, tick).filter(t => t !== primary && !ENEMIES[t.target.enemy.kind].boss);
                const group = others.filter(t => hits.some(h => h.seq === t.target.enemy.seq && this.damage.remaining(t, tick, id) > h.damage))
                    .slice(0, skills.zhao.extraLiftTargets);
                return (boss ? skills.zhao.bossChance : skills.zhao.chance) / 100 *
                    (displaced + group.reduce((sum, t) => sum + this.controlValue(t, tick), 0));
            }
            case ERNAN.actorId: {
                const end = tick + this.skillTicks(skills.ernan.duration);
                const spiced = this.nearby(id, origin, shape, tick).filter(t => hits.some(hit => hit.seq === t.target.enemy.seq &&
                    hit.damage < this.damage.remaining(t, tick, id)));
                return spiced.slice(0, skills.ernan.targets).reduce((sum, t) => {
                    const fresh = Math.max(tick, t.target.enemy.ernanSpiceUntil ?? tick);
                    const useful = this.towerHits?.(t, fresh, end - 1) ?? 0;
                    return sum + useful * skills.ernan.chance * skills.ernan.damageBonus / 10000;
                }, 0);
            }
            case ZHAIYI.actorId: {
                const part = remaining > 0 && tick >= (enemy.zhaiyiWeakness?.until ?? 0) ? skills.zhaiyi.weaknessChance / 100 *
                    Math.min(1, remaining / Math.max(1, damage)) : 0;
                return part + this.auraValue(id, actor, origin, tick, keepFoot);
            }
            case ERBAI.actorId: {
                if (tick < (actor.fieldSkillReadyAt ?? Infinity)) return 0;
                const swing = actor.fieldErbaiHeavy ?? skills.erbai;
                const extra = Math.max(0, Math.min(swing.targets, this.nearby(id, origin, shape, tick).length) - hits.length);
                const damageRoom = Math.min(1, Math.max(0, remaining) / Math.max(1, damage));
                return swing.chance / 100 * (extra + damageRoom * swing.damageBonus / 100);
            }
            case XUCHAO.summon.actorId:
                return boss || tick < (actor.fieldSkillReadyAt ?? Infinity) ? 0 :
                    skills.xuchao.devourChance / 100 * Math.min(1, Math.max(0, remaining) / Math.max(1, damage));
            case XUCHAO.actorId:
                return skills.xuchao.buffChance / 100;
            case LONGLONG.actorId:
                return (actor.dance?.rules.chance ?? 0) / 100;
            case ZHOUBO.actorId:
            case MINGBO.actorId:
            case MAGUOCHENG.actorId:
            case HANDA.actorId:
                return 0;
        }
    }

    private controlValue(threat: FieldThreat, tick: number) {
        const enemy = threat.target.enemy, kind = ENEMIES[enemy.kind];
        const approaching = 1 / (1 + (threat.gateTick - tick) * RULE.step / this.pace);
        return approaching * (1 + this.specialThreat(threat, tick) + Number(kind.boss));
    }

    private skillTicks(seconds: number) { return Math.round(seconds * this.pace / RULE.step); }

    private nearby(id: FieldUnit, center: RoadPoint, shape: AttackShape, tick: number) {
        const nearby: { threat: FieldThreat; gap: number }[] = [];
        for (const threat of this.enemies) {
            if (!this.viable(threat, tick, id) || !this.damage.remaining(threat, tick, id)) continue;
            const at = this.at(threat, tick), gap = distance(at, center);
            if (gap <= (shape.radius || shape.range) && this.inShape(center, at, shape, gap)) nearby.push({ threat, gap });
        }
        return nearby.sort((a, b) => a.gap - b.gap || a.threat.target.enemy.seq - b.threat.target.enemy.seq).map(item => item.threat);
    }

    private inShape(origin: RoadPoint, at: RoadPoint, shape: AttackShape, gap = distance(origin, at)) {
        return gap <= (shape.radius || shape.range) && (!shape.facing ||
            (at.x - origin.x) * shape.facing.x + (at.y - origin.y) * shape.facing.y >= gap * shape.sweep!);
    }

    private at(threat: FieldThreat, tick: number) {
        let positions = this.positions.get(tick);
        if (!positions) this.positions.set(tick, positions = new Map());
        const seq = threat.target.enemy.seq;
        let at = positions.get(seq);
        if (!at) positions.set(seq, at = threat.at(tick));
        return at;
    }
}
