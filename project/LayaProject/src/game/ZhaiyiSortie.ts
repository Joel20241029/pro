import { ZHAIYI as C } from "../config/ZhaiyiHeroConfig";
import { HERO } from "../config/HeroConfig";
import { ENEMIES } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import type { WaveRhythm } from "../config/DefenseConfig";
import { PATH_LENGTH, pointAt, roadFootprintBounds, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import type { GameState } from "./GameState";
import type { HeroTarget } from "./HeroSortie";
import type { HeroTour } from "./HeroTeam";
import { appearanceSeed } from "./EnemySeed";
import { enemyPower } from "./Growth";
import { waveDifficulty } from "./WaveDifficulty";
import { walkDirection, type WalkDirection } from "../view/VillagerAppearance";

type Phase = "sortie" | "returning" | "resting";
export type ZhaiyiHit = { type: "zhaiyiHit"; at: RoadPoint; hurt: Enemy[]; tick: number; direction: WalkDirection; weakened: boolean };
export type ZhaiyiAura = { type: "zhaiyiAura"; hurt: Enemy[] };

const MOUTH = pointAt(PATH_LENGTH);
const FOOTPRINT = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const ticks = (seconds: number) => Math.round(seconds / RULE.step);
// 独立随机域保持战前存档的回放可复现，不推进敌阵和村庄随机数。
const WEAKNESS_SEED = 0x5a484149;

export function zhaiyiDamage(day: number, rhythm?: WaveRhythm) {
    return Math.floor(C.damage * (rhythm === undefined ? enemyPower(day) : waveDifficulty(day, rhythm).health));
}

export function zhaiyiRecruitmentReason(state: GameState) {
    if (state.zhaiyiUnlocked) return `${C.name}已加入`;
    if (state.completed < C.recruitment.waves) return `守住 ${C.recruitment.waves} 波后可招募`;
    return state.coins < C.recruitment.coins ? "尔币不足" : null;
}

/** 原有百分比技能读取出生时的 maxHp，只有当前血量的上限受减益限制。 */
export function effectiveEnemyMaxHp(enemy: Enemy, tick: number) {
    if (!enemy.zhaiyiWeakness || tick >= enemy.zhaiyiWeakness.until) return enemy.maxHp;
    const percent = ENEMIES[enemy.kind].boss ? C.weakness.bossPercent : C.weakness.percent;
    return Math.max(1, Math.floor(enemy.maxHp * (100 - percent) / 100));
}

export class ZhaiyiSortie {
    readonly position: RoadPoint = { ...HERO.restPoint };
    direction: WalkDirection = "UP";
    motion: "idle" | "walk" | "attack" = "idle";
    motionSeconds = 0;
    phase: Phase = "sortie";
    private started: boolean;
    private phaseEndsAt: number;
    private attackAt: number | null = null;
    private nextAttackAt = 0;
    private targetSeq = 0;
    private readonly auraContacts = new Map<number, number>();

    constructor(readonly damage: number, private readonly team?: HeroTour) {
        this.started = !team;
        this.phaseEndsAt = ticks(C.tour.fightSeconds);
    }

    get ready() { return this.started; }
    get atGate() {
        return this.ready && this.phase !== "resting" && Math.abs(this.position.y - HERO.gateY) <= HERO.gateTriggerDistance;
    }
    get auraActive() { return this.ready && this.phase !== "resting" && this.position.y <= MOUTH.y; }

    advance(tick: number, targets: readonly HeroTarget[]): ZhaiyiHit | null {
        if (!this.started || this.phase === "resting") {
            if (tick < (!this.started ? this.team!.firstTick : this.phaseEndsAt) ||
                this.team && !this.team.rotation.allow("depart", tick)) return null;
            this.started = true;
            this.phase = "sortie";
            this.phaseEndsAt = tick + ticks(this.team?.fightSeconds ?? C.tour.fightSeconds);
        }
        if (this.phase === "sortie" && this.attackAt !== null) {
            const elapsed = tick - this.attackAt;
            if (elapsed < ticks(C.poseSeconds)) {
                this.motionSeconds = elapsed * RULE.step;
                return elapsed === ticks(C.contactSeconds) ? this.strike(tick, targets) : null;
            }
            this.attackAt = null;
        }
        if (this.phase === "sortie" && tick >= this.phaseEndsAt) {
            if (!this.team || this.team.rotation.allow("return", tick)) this.phase = "returning";
            else { this.motion = "idle"; return null; }
        }
        if (this.phase === "returning") {
            const goal = this.position.y < MOUTH.y ? MOUTH : HERO.restPoint;
            if (this.move(goal) && goal === HERO.restPoint) {
                this.motion = "idle";
                if (!this.team || this.team.rotation.allow("rest", tick)) {
                    this.phase = "resting";
                    this.phaseEndsAt = tick + ticks(this.team?.restSeconds ?? C.tour.restSeconds);
                }
            }
            return null;
        }
        if (this.position.y > MOUTH.y) { this.move(MOUTH); return null; }
        let closest: HeroTarget | undefined, distance = Infinity;
        for (const target of targets) {
            if (target.enemy.hp <= 0) continue;
            const d = Math.hypot(target.at.x - this.position.x, target.at.y - this.position.y);
            if (d < distance) { closest = target; distance = d; }
        }
        if (closest && distance > C.windupRange) { this.move(closest.at); return null; }
        this.motion = "idle";
        if (!closest || tick < this.nextAttackAt) return null;
        this.direction = walkDirection(closest.at.x - this.position.x, closest.at.y - this.position.y, this.direction);
        this.targetSeq = closest.enemy.seq;
        this.attackAt = tick;
        this.nextAttackAt = tick + ticks(C.intervalSeconds);
        this.motion = "attack";
        this.motionSeconds = 0;
        return null;
    }

    pulseAura(targets: readonly HeroTarget[]): ZhaiyiAura | null {
        if (!this.auraActive) { this.auraContacts.clear(); return null; }
        const inside = new Set<number>(), hurt: Enemy[] = [];
        const interval = ticks(C.aura.seconds);
        for (const { enemy, at } of targets) {
            if (enemy.hp <= 0 || Math.hypot(at.x - this.position.x, at.y - this.position.y) > C.aura.radius) continue;
            inside.add(enemy.seq);
            const elapsed = (this.auraContacts.get(enemy.seq) ?? 0) + 1;
            this.auraContacts.set(enemy.seq, elapsed);
            if (elapsed % interval !== 0) continue;
            // 按累计百分比取整，让小数伤害在后续跳伤补齐。
            const pulses = elapsed / interval, amount = enemy.maxHp * C.aura.percent / 100;
            const damage = Math.floor(pulses * amount) - Math.floor((pulses - 1) * amount);
            if (damage) { enemy.hp -= damage; hurt.push({ ...enemy }); }
        }
        for (const seq of this.auraContacts.keys()) if (!inside.has(seq)) this.auraContacts.delete(seq);
        return hurt.length ? { type: "zhaiyiAura", hurt } : null;
    }

    private strike(tick: number, targets: readonly HeroTarget[]): ZhaiyiHit {
        const { x, y } = this.position;
        const target = targets.find(({ enemy, at }) => enemy.seq === this.targetSeq && enemy.hp > 0 &&
            Math.hypot(at.x - x, at.y - y) <= C.hitRange);
        const event: ZhaiyiHit = { type: "zhaiyiHit", at: { x, y }, hurt: [], tick, direction: this.direction, weakened: false };
        if (!target) return event;
        const enemy = target.enemy;
        enemy.hp -= this.damage;
        if (enemy.hp > 0 && appearanceSeed(WEAKNESS_SEED, enemy.appearanceSeed, enemy.seq, tick) % 100 < C.weakness.chancePercent) {
            enemy.zhaiyiWeakness = { until: tick + ticks(C.weakness.seconds) };
            enemy.hp = Math.min(enemy.hp, effectiveEnemyMaxHp(enemy, tick));
            event.weakened = true;
        }
        event.hurt.push({ ...enemy });
        return event;
    }

    private move(goal: RoadPoint) {
        const before = { ...this.position };
        const dx = goal.x - before.x, dy = goal.y - before.y, distance = Math.hypot(dx, dy);
        const step = C.walkSpeed * RULE.step, reached = distance <= step;
        this.position.x = reached ? goal.x : before.x + dx / distance * step;
        this.position.y = reached ? goal.y : before.y + dy / distance * step;
        if (this.position.y <= MOUTH.y) {
            const { left, right } = roadFootprintBounds(this.position.y, FOOTPRINT);
            this.position.x = Math.max(left, Math.min(right, this.position.x));
        }
        this.direction = walkDirection(this.position.x - before.x, this.position.y - before.y, this.direction);
        this.motion = "walk";
        return reached;
    }
}
