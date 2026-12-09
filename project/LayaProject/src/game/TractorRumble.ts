import { TRACTOR_BOSS } from "../config/EnemyConfig";
import { RULE } from "../config/RuleConfig";
import { enemyPoint, type RoadPoint } from "./BattleRoad";
import type { Enemy } from "./BattleSimulation";
import { appearanceSeed } from "./EnemySeed";
import { SeededRandom } from "./SeededRandom";

export type TractorCast = { nextAt: number; round: number; elapsed?: number; stoppedThrough?: number };
type Rumble = { origin: RoadPoint; start: number; end: number; withheld: number };
const C = TRACTOR_BOSS;

/** 发布后独立计时的震荡。暂扣不写入真实城门耐久。 */
export class TractorRumble {
    readonly windup: number;
    readonly recovery: number;
    private readonly first: number;
    private readonly interval: number;
    private readonly duration: number;
    private effect?: Rumble;

    constructor(pace: number, private readonly seed: number) {
        const ticks = (seconds: number) => Math.round(seconds * pace / RULE.step);
        this.first = ticks(C.firstCast);
        this.interval = ticks(C.interval);
        this.windup = ticks(C.windup);
        this.recovery = ticks(C.recovery);
        this.duration = ticks(C.duration);
    }

    bossAt(tick: number): TractorCast { return { nextAt: tick + this.first, round: 0 }; }

    at(tick: number) {
        const active = this.effect;
        return active && tick >= active.start && tick < active.end ? active : undefined;
    }

    step(enemy: Enemy, tick: number, stopped: boolean, gate: number, protectedGate: boolean) {
        const cast = enemy.tractor!;
        if (cast.elapsed === undefined) {
            if (stopped || tick < cast.nextAt) return false;
            cast.elapsed = 0;
            cast.nextAt = tick + this.interval;
        }
        const length = this.windup + this.recovery;
        if (cast.elapsed >= length) {
            delete cast.elapsed;
            delete cast.stoppedThrough;
            cast.round++;
            return false;
        }
        cast.stoppedThrough = tick + length - cast.elapsed;
        // 油门踩下之前受控时冻结蓄势；已发出的震荡按本夜战斗步继续。
        if (stopped && cast.elapsed <= this.windup) {
            cast.nextAt++;
            return true;
        }
        if (cast.elapsed === this.windup) {
            const random = new SeededRandom(appearanceSeed(C.randomDomain, this.seed, enemy.appearanceSeed, cast.round));
            const struck = random.range(100) < C.gateChance && !protectedGate;
            this.effect = { origin: enemyPoint(enemy), start: tick, end: tick + this.duration,
                withheld: struck ? Math.floor(gate * C.gateWithhold / 100) : 0 };
        }
        cast.elapsed++;
        return true;
    }
}
