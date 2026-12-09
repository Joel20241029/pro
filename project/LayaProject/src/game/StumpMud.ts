import { STUMP_BOSS } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import { enemyPoint, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";

export type StumpCast = { nextAt: number; round: number; elapsed?: number; stoppedThrough?: number };
type MudSplash = Readonly<{ origin: RoadPoint; round: number; starts: number; lands: number; expires: number }>;

/** 泥浆只记录固定步的出手和消退，不参与单位、触控、战技或胜负判定。 */
export class StumpMud {
    readonly poseEnds: readonly number[];
    private readonly windup: number;
    private readonly first: number;
    private readonly interval: number;
    private readonly flight: number;
    private readonly fade: number;
    private splash?: MudSplash;

    constructor(pace: number) {
        const ticks = (seconds: number) => Math.round(seconds * pace / RULE.step);
        let elapsed = 0;
        this.poseEnds = STUMP_BOSS.poseSeconds.map(seconds => ticks(elapsed += seconds));
        this.windup = this.poseEnds[STUMP_BOSS.releaseFrame - 1];
        this.first = ticks(STUMP_BOSS.firstRelease);
        this.interval = ticks(STUMP_BOSS.interval);
        this.flight = ticks(STUMP_BOSS.flight);
        this.fade = ticks(STUMP_BOSS.fade);
    }

    bossAt(tick: number): StumpCast { return { nextAt: tick + this.first - this.windup, round: 0 }; }

    at(tick: number) {
        const splash = this.splash;
        return splash && tick >= splash.starts && tick < splash.expires ? splash : undefined;
    }

    step(enemy: Enemy, tick: number, stopped: boolean) {
        const state = enemy.stump!;
        if (state.elapsed === undefined) {
            if (stopped || tick < state.nextAt) return false;
            state.elapsed = 0;
            state.nextAt = tick + this.interval;
        }
        const end = this.poseEnds[this.poseEnds.length - 1];
        if (state.elapsed >= end) {
            delete state.elapsed;
            delete state.stoppedThrough;
            state.round++;
            return false;
        }
        state.stoppedThrough = tick + end - state.elapsed;
        if (stopped) {
            state.nextAt++;
            return true;
        }
        if (state.elapsed === this.windup) {
            const lands = tick + this.flight;
            this.splash = { origin: enemyPoint(enemy), round: state.round, starts: tick, lands, expires: lands + this.fade };
        }
        state.elapsed++;
        return true;
    }
}
