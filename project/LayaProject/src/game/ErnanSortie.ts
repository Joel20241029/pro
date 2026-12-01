import { ERNAN as C } from "../config/ErnanHeroConfig";
import { HERO } from "../config/HeroConfig";
import type { WaveRhythm } from "../config/DefenseConfig";
import { RULE } from "../config/RuleConfig";
import { PATH_LENGTH, pointAt, roadFootprintBounds, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import type { GameState } from "./GameState";
import type { HeroTarget } from "./HeroSortie";
import type { HeroDeparture } from "./HeroTeam";
import { appearanceSeed } from "./EnemySeed";
import { enemyPower } from "./Growth";
import { waveDifficulty } from "./WaveDifficulty";

type Direction = "UP" | "DOWN" | "LEFT" | "RIGHT";
export type ErnanHit = { type: "ernanHit"; at: RoadPoint; hurt: Enemy[]; tick: number; direction: Direction };

/** 加辣单独抽样，同一个战前存档重演时不消耗敌阵或村庄随机数。 */
const SPICE_SEED = 0x45524e41;
const MOUTH = pointAt(PATH_LENGTH);
const FOOTPRINT = { halfWidth: HERO.roadEdgeInset, back: 0, front: 0 };
const ticks = (seconds: number) => Math.round(seconds / RULE.step);

export function ernanDamage(day: number, rhythm?: WaveRhythm) {
    return Math.floor(C.damage * (rhythm === undefined ? enemyPower(day) : waveDifficulty(day, rhythm).health));
}

export function ernanRecruitmentReason(state: GameState) {
    if (state.ernanUnlocked) return `${C.name}已加入`;
    if (state.completed < C.recruitment.waves) return `守住 ${C.recruitment.waves} 波后可招募`;
    return state.coins < C.recruitment.coins ? "尔币不足" : null;
}

export function spiced(enemy: Enemy, tick: number) {
    return enemy.ernanSpiceUntil !== undefined && tick < enemy.ernanSpiceUntil;
}

/** 二楠只有进路、索敌和出手，没有回门或休息阶段。 */
export class ErnanSortie {
    readonly position: RoadPoint = { ...HERO.restPoint };
    direction: Direction = "UP";
    motion: "idle" | "walk" | "attack" = "idle";
    motionSeconds = 0;
    walkDistance = 0;
    private attackAt: number | null = null;
    private nextAttackAt = 0;
    private primary = 0;
    private facing: RoadPoint = { x: 0, y: -1 };
    private started: boolean;

    constructor(readonly damage: number, private readonly team?: HeroDeparture) {
        this.started = team === undefined;
    }

    get ready() { return this.started; }
    get atGate() { return this.ready && Math.abs(this.position.y - HERO.gateY) <= HERO.gateTriggerDistance; }

    advance(tick: number, targets: readonly HeroTarget[]): ErnanHit | null {
        if (!this.started) {
            if (tick < this.team!.firstTick || !this.team!.rotation.allow("depart", tick)) return null;
            this.started = true;
        }
        if (this.position.y > MOUTH.y) {
            this.move(MOUTH);
            return null;
        }
        if (this.attackAt !== null) {
            const elapsed = tick - this.attackAt;
            if (elapsed < ticks(C.poseSeconds)) {
                this.motionSeconds = elapsed * RULE.step;
                return elapsed === ticks(C.contactSeconds) ? this.strike(tick, targets) : null;
            }
            this.attackAt = null;
        }
        const nearest = this.nearby(targets)[0];
        if (nearest && nearest.distance > C.windupRange) {
            this.move(nearest.target.at);
            return null;
        }
        this.motion = "idle";
        if (nearest && tick >= this.nextAttackAt) {
            const { x, y } = nearest.target.at;
            const dx = x - this.position.x, dy = y - this.position.y;
            this.face(dx, dy);
            if (nearest.distance > 0) this.facing = { x: dx / nearest.distance, y: dy / nearest.distance };
            this.primary = nearest.target.enemy.seq;
            this.attackAt = tick;
            this.nextAttackAt = tick + ticks(C.intervalSeconds);
            this.motion = "attack";
            this.motionSeconds = 0;
        }
        return null;
    }

    private nearby(targets: readonly HeroTarget[]) {
        return targets.filter(target => target.enemy.hp > 0).map(target => ({
            target, distance: Math.hypot(target.at.x - this.position.x, target.at.y - this.position.y)
        })).sort((a, b) => a.distance - b.distance || a.target.enemy.seq - b.target.enemy.seq);
    }

    private strike(tick: number, targets: readonly HeroTarget[]): ErnanHit {
        const near = this.nearby(targets).filter(({ target, distance }) =>
            distance <= C.hitRange && this.facing.x * (target.at.x - this.position.x)
                + this.facing.y * (target.at.y - this.position.y) >= distance * C.sweepCos);
        const primary = near.find(({ target }) => target.enemy.seq === this.primary) ?? near[0];
        if (!primary) return { type: "ernanHit", at: { ...this.position }, hurt: [], tick, direction: this.direction };
        const hits = [primary, ...near.filter(h => h !== primary).slice(0, C.splashTargets)];
        const hurt = hits.map(({ target: { enemy } }, index) => {
            enemy.hp -= Math.max(1, Math.floor(this.damage * (index ? C.splashRatio : 1)
                * (spiced(enemy, tick) ? C.spice.multiplier : 1)));
            return enemy;
        });
        const victim = primary.target.enemy;
        if (victim.hp > 0 && appearanceSeed(SPICE_SEED, victim.appearanceSeed, victim.seq, tick) % 100 < C.spice.chancePercent)
            victim.ernanSpiceUntil = tick + ticks(C.spice.seconds);
        return { type: "ernanHit", at: { ...this.position }, hurt: hurt.map(enemy => ({ ...enemy })), tick, direction: this.direction };
    }

    private move(goal: RoadPoint) {
        const dx = goal.x - this.position.x, dy = goal.y - this.position.y;
        const distance = Math.hypot(dx, dy);
        if (distance === 0) return;
        const scale = Math.min(1, C.walkSpeed * RULE.step / distance);
        const previous = { ...this.position };
        this.position.x += dx * scale;
        this.position.y += dy * scale;
        if (this.position.y <= MOUTH.y) {
            const { left, right } = roadFootprintBounds(this.position.y, FOOTPRINT);
            this.position.x = Math.max(left, Math.min(right, this.position.x));
        }
        this.walkDistance += Math.hypot(this.position.x - previous.x, this.position.y - previous.y);
        this.face(this.position.x - previous.x, this.position.y - previous.y);
        this.motion = "walk";
    }

    private face(dx: number, dy: number) {
        if (dx !== 0 || dy !== 0)
            this.direction = Math.abs(dx) > Math.abs(dy) ? dx < 0 ? "LEFT" : "RIGHT" : dy < 0 ? "UP" : "DOWN";
    }
}
