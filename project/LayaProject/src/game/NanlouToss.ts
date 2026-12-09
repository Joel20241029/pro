import { BUTTON_RABBIT_KIND, NANLOU_BOSS } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import { enemyPoint, type BattleRoad, type RoadPoint } from "./BattleRoad";
import { appearanceSeed, APPEARANCE_DOMAIN } from "./EnemySeed";
import type { Enemy } from "./BattleSimulation";

export interface NanlouCast {
    elapsed: number;
    released: number;
}

export interface NanlouBossState {
    nextRound: number;
    round: number;
    cast?: NanlouCast;
    nextRelease?: number;
    stoppedThrough?: number;
}

export interface RabbitFlight {
    id: number;
    from: RoadPoint;
    to: RoadPoint;
    progress: number;
    lane: number;
    start: number;
    landing: number;
    seed: number;
}

/** 固定步只处理出手、飞行和落地。空中布偶计入来敌，但直到落地才进入战斗实体列表。 */
export class NanlouToss {
    readonly windup: number;
    readonly stagger: number;
    readonly end: number;
    readonly settle: number;
    private readonly interval: number;
    private readonly first: number;
    private readonly flight: number;
    private serial = 0;
    private pending: RabbitFlight[] = [];

    constructor(pace: number, private readonly road: BattleRoad) {
        const ticks = (seconds: number) => Math.round(seconds * pace / RULE.step);
        this.windup = ticks(NANLOU_BOSS.windup);
        this.stagger = ticks(NANLOU_BOSS.stagger);
        this.end = this.windup + this.stagger + ticks(NANLOU_BOSS.recovery);
        this.interval = ticks(NANLOU_BOSS.roundSeconds);
        this.first = ticks(NANLOU_BOSS.firstRelease);
        this.flight = ticks(NANLOU_BOSS.flight);
        this.settle = ticks(NANLOU_BOSS.land + NANLOU_BOSS.bounce);
    }

    get flights(): readonly RabbitFlight[] { return this.pending; }

    bossAt(tick: number): NanlouBossState {
        return { nextRound: tick + this.first - this.windup, round: 0, nextRelease: tick + this.first };
    }

    land(tick: number, spawn: (flight: RabbitFlight) => void) {
        while (this.pending.length && this.pending[0].landing <= tick) spawn(this.pending.shift()!);
    }

    /** 同轮先预占两个名额；硬控冻结余下动作，先前离手的飞行物继续走自己的战斗时钟。 */
    step(enemy: Enemy, tick: number, stopped: boolean, enemies: readonly Enemy[]): boolean {
        const state = enemy.nanlou!;
        const lanePair = NANLOU_BOSS.lanes[state.round % NANLOU_BOSS.lanes.length];
        if (!state.cast) {
            const committed = this.pending.length + enemies.reduce((total, other) => {
                if (other.hp <= 0) return total;
                if (other.kind === BUTTON_RABBIT_KIND) return total + 1;
                return total + (other.nanlou?.cast ? lanePair.length - other.nanlou.cast.released : 0);
            }, 0);
            const eligible = this.road.length - enemy.progress > NANLOU_BOSS.gateRoom && committed + lanePair.length <= NANLOU_BOSS.maxRabbits;
            state.nextRelease = eligible ? Math.max(tick, state.nextRound) + this.windup : undefined;
            if (stopped || !eligible || tick < state.nextRound) return false;
            state.cast = { elapsed: 0, released: 0 };
            state.nextRound = tick + this.interval;
        }
        const cast = state.cast;
        if (cast.elapsed >= this.end) {
            delete state.cast;
            delete state.stoppedThrough;
            state.round++;
            state.nextRelease = state.nextRound + this.windup;
            return false;
        }
        state.stoppedThrough = tick + this.end - cast.elapsed;
        const next = this.windup + cast.released * this.stagger;
        if (stopped) state.nextRound++;
        else {
            if (cast.released < lanePair.length && cast.elapsed === next) {
                const lane = lanePair[cast.released];
                const progress = Math.min(enemy.progress + NANLOU_BOSS.ahead, this.road.length - NANLOU_BOSS.gateRoom);
                const from = enemyPoint(enemy);
                const to = enemyPoint({ ...enemy, kind: BUTTON_RABBIT_KIND, progress, roadLane: lane });
                const seed = appearanceSeed(APPEARANCE_DOMAIN.summon, enemy.appearanceSeed, state.round, cast.released);
                this.pending.push({ id: this.serial++, from, to, progress, lane, start: tick, landing: tick + this.flight, seed });
                cast.released++;
            }
            cast.elapsed++;
        }
        state.nextRelease = cast.released < lanePair.length
            ? tick + 1 + this.windup + cast.released * this.stagger - cast.elapsed
            : state.nextRound + this.windup;
        return true;
    }
}
